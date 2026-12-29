import {mkdtemp,rm,readFile,stat,mkdir,writeFile,readdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {brotliDecompressSync} from 'node:zlib';
import {spawnSync} from 'node:child_process';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {resolve,join,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
const tmp=await mkdtemp(join(tmpdir(),'vost-browser-smoke-')),publicRoot=resolve('public');
let browser,server;
try{
 const npm=process.platform==='win32'?'npm.cmd':'npm';
 const install=spawnSync(npm,['install','--prefix',tmp,'--no-audit','--no-fund','--ignore-scripts','--save-exact','@sparticuz/chromium@131.0.1','puppeteer-core@23.10.4'],{stdio:'inherit',timeout:180000,shell:process.platform==='win32'});
 if(install.status!==0)throw Error('Browser smoke dependency installation failed');
 const require=createRequire(join(tmp,'package.json')),chromium=require('@sparticuz/chromium'),puppeteer=require('puppeteer-core');
 const types={'.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.wasm':'application/wasm','.html':'text/html','.txt':'text/plain'};
 server=createServer(async(req,res)=>{try{
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  res.setHeader('Content-Security-Policy',path==='/light-style-worker.js'?"default-src 'none'; script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'; connect-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'":"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: data:; connect-src 'self'; worker-src 'self'; object-src 'none'");
  if(path==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset="utf-8"><title>VOST model smoke</title>');return}
  const file=resolve(publicRoot,'.'+path);
  if(!file.startsWith(publicRoot+sep)||(await stat(file)).isDirectory()){res.writeHead(404);res.end();return}
  res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');res.end(await readFile(file));
 }catch{res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const libRoot=join(tmp,'chromium-libraries');await mkdir(libRoot,{recursive:true});
 const archive=join(tmp,'al2023.tar');await writeFile(archive,brotliDecompressSync(await readFile(join(tmp,'node_modules/@sparticuz/chromium/bin/al2023.tar.br'))));
 const unpack=spawnSync('tar',['-xf',archive,'-C',libRoot]);if(unpack.status!==0)throw Error('Chromium libraries could not be unpacked');
 const libs=[];async function findLibraries(path){const items=await readdir(path,{withFileTypes:true});if(items.some(x=>x.name.endsWith('.so')||x.name.includes('.so.')))libs.push(path);for(const x of items)if(x.isDirectory())await findLibraries(join(path,x.name))}await findLibraries(libRoot);
 const executablePath=await chromium.executablePath();const env={...process.env,LD_LIBRARY_PATH:[...libs,'/tmp','/tmp/al2023/lib',process.env.LD_LIBRARY_PATH||''].join(':')};
 browser=await puppeteer.launch({executablePath,env,headless:true,args:[...chromium.args,'--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'],defaultViewport:{width:640,height:480},timeout:60000});
 const page=await browser.newPage();page.setDefaultTimeout(90000);page.on('pageerror',e=>console.log('Browser smoke page error:',e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'domcontentloaded'});
 const results=await page.evaluate(async()=>{
  const results={},root='/ai-assets/light-v1/';
  await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;
  if(!navigator.serviceWorker.controller)await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('Service worker activation timeout')),10000);navigator.serviceWorker.addEventListener('controllerchange',()=>{clearTimeout(timeout);resolve()},{once:true})});
  await import('/light-cache.js');const cache=globalThis.VostLightCache;
  const bytes=async name=>new Uint8Array(await (await cache.get(root+name)).response.arrayBuffer());
  const audio=await import(root+'audio/audio_bundle.mjs'),af=await audio.FilesetResolver.forAudioTasks(location.origin+root+'audio/wasm');
  const classifier=await audio.AudioClassifier.createFromOptions(af,{baseOptions:{modelAssetBuffer:await bytes('yamnet.tflite'),delegate:'CPU'},maxResults:5});
  try{const sound=Float32Array.from({length:15600},(_,i)=>.15*Math.sin(2*Math.PI*440*i/16000));const r=classifier.classify(sound,16000);const categories=r.flatMap(x=>x.classifications.flatMap(y=>y.categories));if(!categories.length||categories.some(x=>!Number.isFinite(x.score)))throw Error('YAMNet returned invalid categories');results.yamnet=categories.map(x=>[x.categoryName,x.score])}finally{classifier.close()}
  const vision=await import(root+'vision/vision_bundle.mjs'),vf=await vision.FilesetResolver.forVisionTasks(location.origin+root+'vision/wasm'),canvas=document.createElement('canvas');canvas.width=canvas.height=256;const ctx=canvas.getContext('2d');ctx.fillStyle='#777';ctx.fillRect(0,0,256,256);
  const face=await vision.FaceLandmarker.createFromOptions(vf,{baseOptions:{modelAssetBuffer:await bytes('face.task'),delegate:'CPU'},runningMode:'IMAGE',numFaces:1,outputFaceBlendshapes:false,outputFacialTransformationMatrixes:false});
  try{const r=face.detect(canvas);if(!Array.isArray(r.faceLandmarks))throw Error('Invalid Face Landmarker response');results.face=r.faceLandmarks.length}finally{face.close()}
  const pose=await vision.PoseLandmarker.createFromOptions(vf,{baseOptions:{modelAssetBuffer:await bytes('pose.task'),delegate:'CPU'},runningMode:'IMAGE',numPoses:1,outputSegmentationMasks:false});
  try{const r=pose.detect(canvas);if(!Array.isArray(r.landmarks))throw Error('Invalid Pose Landmarker response');results.pose=r.landmarks.length}finally{pose.close()}
  const cached=await cache.get(root+'face.task');if(cached.source!=='cache'||!cached.stored)throw Error('Persistent model cache miss after first load');results.cache=cached.source;
  results.magenta=await new Promise((resolve,reject)=>{const worker=new Worker('/light-style-worker.js');const timer=setTimeout(()=>{worker.terminate();reject(Error('Magenta browser timeout'))},90000);worker.onmessage=({data})=>{if(data.type==='progress')return;clearTimeout(timer);worker.terminate();if(data.type==='error')reject(Error(data.message));else if(!data.pixels?.length)reject(Error('Empty stylization'));else resolve({backend:data.backend,width:data.width,height:data.height})};worker.onerror=e=>{clearTimeout(timer);worker.terminate();reject(Error(e.message||'Style worker error'))};const rgba=new Uint8ClampedArray(32*32*4).fill(100),style=new Uint8ClampedArray(128*128*4).fill(160);worker.postMessage({id:1,rgba,width:32,height:32,style,styleWidth:128,styleHeight:128,strength:1},[rgba.buffer,style.buffer])});
  return results;
 });
 assert.ok(results.yamnet.length);assert.equal(results.cache,'cache');assert.equal(results.magenta.width,32);
 console.log('Lightweight real Chromium inference passed',JSON.stringify(results));
}finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));await rm(tmp,{recursive:true,force:true})}

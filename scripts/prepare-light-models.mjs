import {mkdir,readFile,writeFile,mkdtemp,rm,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
const dir=resolve('public/ai-assets/light-v1');await mkdir(dir,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const git=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const manifest={};
const style='https://raw.githubusercontent.com/reiinakano/arbitrary-image-stylization-tfjs/5c93b212d7d3c7051a89a53667d2d5a61cd938b4/';
const mp='https://storage.googleapis.com/mediapipe-models/';
const specs=[
 ['docaligner.onnx','https://raw.githubusercontent.com/storrealbac/quadscan/ccd027e809e1c0a62a934cb3d60a040bef2f2dbf/models/lcnet100_h_e_bifpn_256_fp32.onnx',4767987,'adb199dbd16800cf9592ca08cd4a406f5d362b9d'],
 ['yunet.onnx','https://media.githubusercontent.com/media/opencv/opencv_zoo/48b10fa505aeb51fbd127fc60a5c660040e823b7/models/face_detection_yunet/face_detection_yunet_2023mar.onnx',232589,'8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4'],
 ['basic-pitch.onnx','https://raw.githubusercontent.com/spotify/basic-pitch/fa5997af0a8210982619003269994a1be25eddf3/basic_pitch/saved_models/icassp_2022/nmp.onnx',230444,'2c3c1d144bfa61ad236e92e169c13535c880469a12a047d4e73451f2c059a0ec'],
 ['yamnet.tflite',mp+'audio_classifier/yamnet/float32/1/yamnet.tflite',4126810,'4d8b4a53282dc83ef04e3e7dbc4fbc98082e34e44ed798e16c3a0cdd4c584faf'],
 ['face.task',mp+'face_landmarker/face_landmarker/float16/1/face_landmarker.task',3758596,'64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff'],
 ['pose.task',mp+'pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',5777746,'59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a'],
 ...[['style','saved_model_style_js',[['model.json',172186,'37e54423f06f345655a060d88a5aa51a6f3017df'],['group1-shard1of3',4194304,'851cf3efd89ee07c2e45470b274760cce757cc6d'],['group1-shard2of3',4194304,'de14193721673288d1596292528a80bb6758c6ef'],['group1-shard3of3',1155736,'dd36f71344c2f891af02a40c01ad00bdb56bb2e7']]],['transform','saved_model_transformer_separable_js',[['model.json',154509,'a72154dc0357def4cab448d5d756f2f1f9860b30'],['group1-shard1of1',2277720,'e82da2277a69508956b91c4450dc6713ff4343dc']]]].flatMap(([name,folder,files])=>files.map(([file,size,digest])=>[name+'/'+file,style+folder+'/'+file,size,digest]))
];
async function save(name,b){const p=join(dir,name);await mkdir(dirname(p),{recursive:true});await writeFile(p,b);manifest[name]={size:b.length,sha:sha(b)}}
for(const [name,url,size,digest] of specs){
 const valid=b=>b?.length===size&&(digest.length===40?git(b):sha(b))===digest;
 let bytes;try{bytes=await readFile(join(dir,name))}catch{}
 if(!valid(bytes)){let error;for(let i=0;i<3;i++){try{const r=await fetch(url,{signal:AbortSignal.timeout(90000)});if(!r.ok||Number(r.headers.get('content-length'))>size)throw Error('HTTP '+r.status);const b=Buffer.from(await r.arrayBuffer());if(!valid(b))throw Error('Asset checksum/length mismatch '+name);bytes=b;break}catch(e){error=e}}if(!valid(bytes))throw error}
 await save(name,bytes);console.log('Light model verified',name,size,sha(bytes))
}
async function vendor(pkg,version,folder,select){
 const tmp=await mkdtemp(join(tmpdir(),'vost-light-'));
 try{const npm=process.platform==='win32'?'npm.cmd':'npm';const info=JSON.parse(execFileSync(npm,['pack',pkg+'@'+version,'--ignore-scripts','--json','--pack-destination',tmp],{encoding:'utf8',maxBuffer:4000000,shell:process.platform==='win32'}))[0];
 const files=info.files.filter(x=>select(x.path)||/^licen[cs]e(?:\.\w+)?$/i.test(x.path));if(!files.length)throw Error('Missing npm assets '+pkg);
 execFileSync('tar',['-xzf',join(tmp,info.filename),'-C',tmp,...files.map(x=>'package/'+x.path)]);
 for(const x of files){const name=folder+'/'+x.path.replace(/^dist\//,'');await save(name,await readFile(join(tmp,'package',x.path)))}
 console.log('Local runtime',pkg,version,files.map(x=>x.path).join(','))
 }finally{await rm(tmp,{recursive:true,force:true})}
}
await vendor('@tensorflow/tfjs','4.22.0','tf',p=>p==='dist/tf.min.js');
await vendor('@tensorflow/tfjs-backend-wasm','4.22.0','tf-wasm',p=>/^dist\/(tf-backend-wasm\.min\.js|tfjs-backend-wasm(?:-simd|-threaded-simd)?\.wasm)$/.test(p));
await vendor('@mediapipe/tasks-vision','0.10.21','vision',p=>/^vision_bundle\.(?:mjs|js)$/.test(p)||/^wasm\/[^/]+\.(?:js|mjs|wasm)$/.test(p));
await vendor('@mediapipe/tasks-audio','0.10.21','audio',p=>/^audio_bundle\.(?:mjs|js)$/.test(p)||/^wasm\/[^/]+\.(?:js|mjs|wasm)$/.test(p));
await writeFile(join(dir,'manifest.json'),JSON.stringify(manifest));
await import('./smoke-light-models.mjs');

if(process.env.VERCEL_ENV==='preview'||process.env.VOST_BROWSER_SMOKE==='1')await import('./smoke-light-browser.mjs');

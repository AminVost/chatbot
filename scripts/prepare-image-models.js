import {mkdir,readFile,writeFile,mkdtemp,rm,copyFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
const dir=resolve('public/ai-assets'),version='1.22.0';
await mkdir(dir,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const specs=[
 ['u2netp.onnx','https://huggingface.co/edgetools/u2netp/resolve/25dee37/u2netp.onnx','309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8',4_000_000,5_000_000],
 ['realesrgan.onnx','https://huggingface.co/vlad-grig/realesr-general-x4v3-onnx/resolve/0e95d93/onnx/model.onnx','7b10e80021ec3e0ff35017ae5022791879d93a799b2e201e1010a37510202266',4_000_000,6_000_000],
 ['ssd-mobilenet.onnx','https://huggingface.co/onnxmodelzoo/ssd_mobilenet_v1_12-int8/resolve/929618539097dbeb779c13aed75dfe346d016d48/ssd_mobilenet_v1_12-int8.onnx','2b79e6a7fb1ec6a33f332b9b10d82d9de4b7b49dcd26b5946921bb356895c954',9_000_000,10_000_000]
];
async function fetchFile(url,max){let error;for(let i=0;i<3;i++){try{const r=await fetch(url,{signal:AbortSignal.timeout(90_000)});if(!r.ok)throw Error('HTTP '+r.status);const n=Number(r.headers.get('content-length'));if(n>max)throw Error('Asset too large');const b=Buffer.from(await r.arrayBuffer());if(b.length>max)throw Error('Asset too large');return b}catch(e){error=e;await new Promise(r=>setTimeout(r,500*(i+1)))}}throw error}
await Promise.all(specs.map(async ([name,url,digest,min,max])=>{
 // Model revisions and all downloaded weight hashes are pinned.
 const path=join(dir,name);let bytes;
 try{bytes=await readFile(path);if(!digest||sha(bytes)!==digest||bytes.length<min||bytes.length>max)bytes=null}catch{}
 if(!bytes){bytes=await fetchFile(url,max);if(bytes.length<min||(digest&&sha(bytes)!==digest))throw Error('Invalid model asset '+name);await writeFile(path,bytes)}
 console.log('AI model',name,bytes.length,'SHA256',sha(bytes));
}));
const runtimeFiles=['ort.wasm.min.mjs','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm'];
let installed=false;try{installed=(await readFile(join(dir,'runtime-version'),'utf8'))===version&&(await Promise.all(runtimeFiles.map(x=>stat(join(dir,x))))).every(x=>x.size>1000)}catch{}
if(!installed){const tmp=await mkdtemp(join(tmpdir(),'vost-ort-'));try{
 const npm=process.platform==='win32'?'npm.cmd':'npm';
 const raw=execFileSync(npm,['pack','onnxruntime-web@'+version,'--ignore-scripts','--json','--pack-destination',tmp],{encoding:'utf8',maxBuffer:2_000_000,shell:process.platform==='win32'});
 const info=JSON.parse(raw)[0];const archive=join(tmp,info.filename);const license=info.files.find(x=>/^licen[cs]e(\.\w+)?$/i.test(x.path))?.path;const archivePaths=runtimeFiles.map(x=>'package/dist/'+x);if(license)archivePaths.push('package/'+license);
 execFileSync('tar',['-xzf',archive,'-C',tmp,...archivePaths],{stdio:'inherit'});
 for(const file of runtimeFiles)await copyFile(join(tmp,'package/dist',file),join(dir,file));
 if(license)await copyFile(join(tmp,'package',license),join(dir,'ONNX-RUNTIME-LICENSE.txt'));else await writeFile(join(dir,'ONNX-RUNTIME-LICENSE.txt'),await fetchFile('https://raw.githubusercontent.com/microsoft/onnxruntime/v1.22.0/LICENSE',200_000));await writeFile(join(dir,'runtime-version'),version);
}finally{await rm(tmp,{recursive:true,force:true})}}
await Promise.all([
 ['APACHE-2.0.txt','https://www.apache.org/licenses/LICENSE-2.0.txt'],
 ['REAL-ESRGAN-LICENSE.txt','https://huggingface.co/vlad-grig/realesr-general-x4v3-onnx/resolve/0e95d93/LICENSE'],
 ['ONNX-MODEL-ZOO-LICENSE.txt','https://raw.githubusercontent.com/onnx/models/main/LICENSE']
].map(async([name,url])=>{await writeFile(join(dir,name),await fetchFile(url,200_000))}));
await writeFile(join(dir,'MODEL-CREDITS.txt'),`U²-NetP — Qin et al., Pattern Recognition 106 (2020), 107404; Apache-2.0; https://github.com/xuebinqin/U-2-Net; ONNX by rembg: https://github.com/danielgatis/rembg
Real-ESRGAN — Wang et al., ICCVW 2021; BSD-3-Clause; https://github.com/xinntao/Real-ESRGAN; browser export https://huggingface.co/vlad-grig/realesr-general-x4v3-onnx
SSD MobileNet V1 INT8 — ONNX Model Zoo, Intel contributors; https://huggingface.co/onnxmodelzoo/ssd_mobilenet_v1_12-int8; model card credits MIT, repository metadata Apache-2.0.
ONNX Runtime Web 1.22.0 — Microsoft, MIT; https://github.com/microsoft/onnxruntime\nFull license texts: APACHE-2.0.txt, REAL-ESRGAN-LICENSE.txt, ONNX-MODEL-ZOO-LICENSE.txt, ONNX-RUNTIME-LICENSE.txt
`);
console.log('AI image assets ready');

const avaRevision='188fd27c7df8a3672f06ccc172885916256b87e6';
const avaSpecs=[
 ['ava-g2p-encoder.onnx','g2p/g2p_encoder.onnx',3459754,'4552ee4941dd67ff3e4adb26e5c47787cd947b21'],
 ['ava-g2p-decoder.onnx','g2p/g2p_decoder.onnx',5305604,'29d7ef2f6c8ca944d9ad655625e1d194a3b757a2'],
 ['ava-lexicon.tsv','lexicon_en.tsv',3454357,'7d74d35e416140428fcab093aa37a43b0279548d'],
 ['tiny-ava-v2.onnx','tiny-ava-v2.onnx',36034045,'ae801508cd75ae8dae44c186a0c5c0af0f394e77']
];
function gitBlobHash(bytes){return createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')}
await Promise.all(avaSpecs.map(async([name,path,size,digest])=>{
 const target=join(dir,name);
 const valid=b=>b?.length===size&&gitBlobHash(b)===digest;
 let bytes;try{bytes=await readFile(target)}catch{}
 if(!valid(bytes)){bytes=await fetchFile('https://raw.githubusercontent.com/mallahyari/tiny-ava/'+avaRevision+'/demo/assets/'+path,size);if(!valid(bytes))throw Error('Invalid pinned Tiny-Ava asset '+name);await writeFile(target,bytes)}
 console.log('Tiny-Ava asset',name,size,'SHA256',sha(bytes));
}));

const voiceSpecs=[
 ['gtcrn.onnx','https://raw.githubusercontent.com/Xiaobin-Rong/gtcrn/502ebfab64da7c4a9af78dcb9c6ceef1ebb01c73/stream/onnx_models/gtcrn_simple.onnx',535190,'b4718df6228e7bdf1a8a435cf98f838636eb2fd331acabf86ba87c5192ebcb87'],
 ['silero-vad.onnx','https://raw.githubusercontent.com/snakers4/silero-vad/7e30209a3e901f9842f81b225f3e93d8199902b1/src/silero_vad/data/silero_vad.onnx',2327524,'1a153a22f4509e292a94e67d6f9b85e8deb25b4988682b7e174c65279d8788e3']
];
await Promise.all(voiceSpecs.map(async([name,url,size,digest])=>{
 const target=join(dir,name),valid=b=>b?.length===size&&sha(b)===digest;
 let bytes;try{bytes=await readFile(target)}catch{}
 if(!valid(bytes)){bytes=await fetchFile(url,size);if(!valid(bytes))throw Error('Invalid pinned voice model '+name);await writeFile(target,bytes)}
 console.log('Voice model',name,size,'SHA256',sha(bytes));
}));
await import('./smoke-voice-models.mjs');

if(process.env.VERCEL==='1'||process.env.VOST_SMOKE_LOMBALO==='1')await import('./run-lombalo-smoke.mjs');

await import('./prepare-advanced-models.mjs');

await import('./prepare-light-models.mjs');

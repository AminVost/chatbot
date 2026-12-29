import {scanDocument,faceBoxes,transcribeMusic,warpPage} from './light-inference.js';
let ort,session,loaded;
async function load(model,report){
 if(session&&loaded===model)return session;
 if(session)await session.release();session=null;
 await import(/* @vite-ignore */ new URL('/light-cache.js',self.location.origin).href);
 const asset=await VostLightCache.get(VostLightCache.ROOT+model);report(asset.source==='cache'?'cached':'download',.15);
 ort??=await import(/* @vite-ignore */ new URL('/ai-assets/ort.wasm.min.mjs',self.location.origin).href);
 ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;ort.env.wasm.wasmPaths=new URL('/ai-assets/',self.location.origin).href;
 report('initializing',.35);session=await ort.InferenceSession.create(new Uint8Array(await asset.response.arrayBuffer()),{executionProviders:['wasm'],graphOptimizationLevel:'all'});loaded=model;return session;
}
let queue=Promise.resolve();self.onmessage=({data})=>{queue=queue.catch(()=>{}).then(async()=>{const {id,op}=data,report=(stage,progress)=>postMessage({id,type:'progress',stage,progress});try{
 let result;
 if(op==='document'){const s=await load('docaligner.onnx',report);result={corners:await scanDocument(ort,s,data.rgba)}}
 else if(op==='warp'){const r=warpPage(data.rgba,data.width,data.height,data.corners);postMessage({id,type:'result',...r},[r.rgba.buffer]);return}
 else if(op==='faces'){const s=await load('yunet.onnx',report);result={boxes:await faceBoxes(ort,s,data.rgba)}}
 else if(op==='music'){const s=await load('basic-pitch.onnx',report);result={notes:await transcribeMusic(ort,s,data.pcm,p=>report('processing',p))}}
 else throw Error('Unsupported tool');
 postMessage({id,type:'result',...result})
 }catch(e){postMessage({id,type:'error',message:String(e.message||e).slice(0,400)})}})};

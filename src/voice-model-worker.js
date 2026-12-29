import {enhancePCM,detectSpeech} from './voice-inference.js';
let ort,gt,vad,queue=Promise.resolve();
async function load(kind,emit){
 await import(/* @vite-ignore */ new URL('/model-cache.js',self.location.origin).href);
 ort??=await import(/* @vite-ignore */ new URL('/ai-assets/ort.wasm.min.mjs',self.location.origin).href);
 ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;ort.env.wasm.wasmPaths=new URL('/ai-assets/',self.location.origin).href;
 const name=kind==='gt'?'gtcrn.onnx':'silero-vad.onnx';
 const asset=await globalThis.VostModelCache.client.get('/ai-assets/'+name);emit(asset.source==='cache'?'cached':'loading',.08);
 return ort.InferenceSession.create(new Uint8Array(await asset.response.arrayBuffer()),{executionProviders:['wasm'],graphOptimizationLevel:'all'});
}
self.onmessage=({data})=>{queue=queue.catch(()=>{}).then(async()=>{
 const {id,op,pcm,denoise=true,detect=true}=data;
 const emit=(stage,progress)=>postMessage({id,type:'progress',stage,progress});
 try{
  if(denoise&&!gt)gt=await load('gt',emit);
  if(detect&&!vad)vad=await load('vad',emit);
  if(op==='warm'){postMessage({id,type:'ready'});return}
  if(op!=='process'||!(pcm instanceof Int16Array)||pcm.length<1||pcm.length>90*16000)throw Error('Invalid audio input');
  let output=pcm;
  if(denoise){emit('denoise',.12);output=await enhancePCM(ort,gt,pcm,p=>emit('denoise',.12+p*.63))}
  let speech={spans:[],peak:0};
  if(detect){emit('vad',denoise ? .75 : .12);speech=await detectSpeech(ort,vad,output,p=>emit('vad',(denoise ? .75 : .12)+p*(denoise ? .24 : .86)))}
  postMessage({id,type:'result',pcm:output,...speech},[output.buffer]);
 }catch(e){postMessage({id,type:'error',message:String(e.message||e).slice(0,500)})}
})};

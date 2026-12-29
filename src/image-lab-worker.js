import {rgbPlanar,normalizedMask,alphaMask,tiles,tilePixels,pasteTile,detections} from './image-lab-core.js';
const status=(stage,progress)=>postMessage({type:'progress',stage,progress});
let ort,modelCache;
self.onmessage=async({data})=>{
 let session;try{
 const {kind,rgba,width,height,small,smallWidth,smallHeight,threshold}=data;
 status('loading',5);
 await import(/* @vite-ignore */ new URL('/model-cache.js',self.location.origin).href);
 modelCache??=globalThis.VostModelCache.client;
 ort??=await import(/* @vite-ignore */ new URL('/ai-assets/ort.wasm.min.mjs',self.location.origin).href);
 ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;ort.env.wasm.wasmPaths=new URL('/ai-assets/',self.location.origin).href;
 const file={remove:'u2netp.onnx',upscale:'realesrgan.onnx',detect:'ssd-mobilenet.onnx'}[kind];if(!file)throw Error('Unknown image model');
 const asset=await modelCache.get('/ai-assets/'+file);status(asset.source==='cache'?'cached':'loading',12);
 const bytes=new Uint8Array(await asset.response.arrayBuffer());
 session=await ort.InferenceSession.create(bytes,{executionProviders:['wasm'],graphOptimizationLevel:'all'});
 status('running',20);
 const run=async(values,type,dims)=>session.run({[session.inputNames[0]]:new ort.Tensor(type,values,dims)});
 if(kind==='remove'){
  const output=await run(rgbPlanar(small,true),'float32',[1,3,320,320]);const mask=normalizedMask(output[session.outputNames[0]].data);if(mask.length!==320*320)throw Error('Unexpected segmentation model output');
  const pixels=alphaMask(rgba,mask,320,320,width,height);postMessage({type:'result',pixels,width,height},[pixels.buffer]);
 }else if(kind==='upscale'){
  const w=width*4,h=height*4,pixels=new Uint8ClampedArray(w*h*4),parts=tiles(width,height);
  for(let i=0;i<parts.length;i++){const t=parts[i],input=tilePixels(rgba,width,t);const output=await run(rgbPlanar(input),'float32',[1,3,t.th,t.tw]);pasteTile(pixels,w,t,output[session.outputNames[0]].data);status('running',20+Math.round(75*(i+1)/parts.length))}
  postMessage({type:'result',pixels,width:w,height:h},[pixels.buffer]);
 }else{
  const rgb=new Uint8Array(smallWidth*smallHeight*3);for(let i=0;i<smallWidth*smallHeight;i++){rgb[i*3]=small[i*4];rgb[i*3+1]=small[i*4+1];rgb[i*3+2]=small[i*4+2]}
  const output=await run(rgb,'uint8',[1,smallHeight,smallWidth,3]);
  const get=prefix=>{const key=Object.keys(output).find(k=>k.split(':')[0]===prefix);if(!key)throw Error('Missing output '+prefix);return output[key].data};
  const items=detections(Number(get('num_detections')[0]),get('detection_boxes'),get('detection_scores'),get('detection_classes'),threshold);
  postMessage({type:'result',items});
 }
 }catch(e){postMessage({type:'error',message:String(e.message||e).slice(0,500)})}finally{try{await session?.release()}catch{}}
};

// Test each advertised candidate with synthetic inputs; never log tokens or outputs.
import {writeFile} from 'node:fs/promises';
import {NV_BASE,filterNvidiaModels,nvidiaPayload,openNvidia,nvidiaSse} from '../lib/nvidia.js';
import {routerStream} from '../lib/openrouter.js';
const key=process.env.NVIDIA_API_KEY;
const path=new URL('../lib/nvidia-health.js',import.meta.url);
if(!key){console.log('NVIDIA smoke: skipped (not configured)');await writeFile(path,'export default [];\n');process.exit(0)}
const headers={Authorization:'Bearer '+key};
const image='https://assets.ngc.nvidia.com/products/api-catalog/phi-3-5-vision/example1b.jpg';
const probe=async(m,vision=false)=>{
 try{
  const text=vision?'Describe the image in one short sentence.':'Reply with one word: OK.';
  const content=vision?[{type:'text',text},{type:'image_url',image_url:{url:image}}]:text;
  const stream=m.kind!=='safety';
  const p=nvidiaPayload({model:m.id,messages:[{role:'user',content}],stream,max_completion_tokens:1024,temperature:0.2});
  const signal=AbortSignal.timeout(45000);
  const r=await openNvidia(p,{key,signal});
  if(!r.ok){await r.body?.cancel();return {ok:false,status:r.status}}
  if(!stream){const data=await r.json();return {ok:Boolean(data?.choices?.[0]?.message?.content),status:r.status}}
  const normalized=(await nvidiaSse(r)).pipeThrough(routerStream());
  const output=await new Response(normalized).text();
  const ok=output.includes('data: [DONE]')&&output.split('\n').some(l=>{if(!l.startsWith('data: {'))return false;try{return JSON.parse(l.slice(6)).choices?.some(c=>typeof c.delta?.content==='string'&&c.delta.content.trim())}catch{return false}});
  return {ok,status:r.status};
 }catch(e){return {ok:false,status:e.name==='TimeoutError'?'timeout':'error'}}
};
try{
 const r=await fetch(NV_BASE+'/models',{headers,redirect:'error',signal:AbortSignal.timeout(15000)});
 console.log('NVIDIA catalog HTTP '+r.status);if(!r.ok)throw Error('catalog unavailable');
 const models=filterNvidiaModels((await r.json()).data);
 const results=[];let i=0;
 const worker=async()=>{while(i<models.length){const m=models[i++];const t=await probe(m);let v={ok:false,status:'not-tested'};if(t.ok&&m.kind==='vision')v=await probe(m,true);const result={id:m.id,text:t.ok,vision:v.ok};results.push(result);console.log('NVIDIA check '+m.id+' text='+t.status+'/'+t.ok+' vision='+v.status+'/'+v.ok)}};
 await Promise.all([worker(),worker(),worker()]);
 await writeFile(path,'export default '+JSON.stringify(results)+';\n');
 console.log('NVIDIA verified '+results.filter(m=>m.text).length+'/'+models.length+'; vision '+results.filter(m=>m.vision).length);
 if(!results.some(m=>m.text&&models.find(x=>x.id===m.id)?.kind!=='safety'))throw Error('no responsive chat model');
}catch(e){console.error('NVIDIA verification failed');process.exitCode=1}

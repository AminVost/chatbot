// Safe deployment smoke test: no credentials, prompt outputs or upstream errors are logged.
import {NV_BASE,filterNvidiaModels,nvidiaPayload} from '../lib/nvidia.js';
const key=process.env.NVIDIA_API_KEY;
if(!key){console.log('NVIDIA smoke: skipped (not configured)');process.exit(0)}
const headers={Authorization:'Bearer '+key,'Content-Type':'application/json'};
const request=async(url,options={})=>fetch(url,{...options,headers,redirect:'error',signal:AbortSignal.timeout(20000)});
try{
 const catalog=await request(NV_BASE+'/models');console.log('NVIDIA smoke catalog HTTP '+catalog.status);
 if(!catalog.ok)throw Error('catalog rejected');
 const models=filterNvidiaModels((await catalog.json()).data);
 console.log('NVIDIA smoke matched '+models.length+' models: '+models.map(m=>m.id).join(', '));
 const candidates=models.filter(m=>m.kind==='chat'||m.kind==='vision').sort((a,b)=>Number(/bolt|lightning/i.test(b.id))-Number(/bolt|lightning/i.test(a.id))).slice(0,4);
 let passed=0;
 for(const m of candidates){
  try{
   const r=await request(NV_BASE+'/chat/completions',{method:'POST',body:JSON.stringify({...nvidiaPayload({model:m.id,messages:[{role:'user',content:'Reply with the single word OK.'}],stream:false,temperature:0.2}),max_tokens:256})});
   const data=r.ok&&r.status===200?await r.json():null;const ok=Boolean(data?.choices?.some(c=>typeof c.message?.content==='string'&&c.message.content.trim()));
   console.log('NVIDIA smoke '+m.id+' HTTP '+r.status+' content='+ok);if(ok){passed++;break}
  }catch{console.log('NVIDIA smoke '+m.id+' request failed')}
 }
 if(!passed)throw Error('no successful chat response');
 console.log('NVIDIA smoke PASS');
}catch(e){console.error('NVIDIA smoke FAIL: '+(['catalog rejected','no successful chat response'].includes(e.message)?e.message:'network or response error'));process.exitCode=1}

import health from './nvidia-health.js';
import {nvidiaModels,nvidiaInfo} from './nvidia-shared.js';
export const NV_BASE='https://integrate.api.nvidia.com/v1';
const fail=(status,message)=>{throw Object.assign(Error(message),{status})};
export function filterNvidiaModels(data){
 if(!Array.isArray(data))return [];
 const available=new Set(data.filter(m=>m?.active!==false&&typeof m?.id==='string').map(m=>m.id));
 return nvidiaModels.filter(m=>available.has(m.upstream)).map(({upstream,...m})=>({...m,active:true}));
}
export function verifiedNvidiaModels(models,results=health){
 if(!Array.isArray(results))return models;
 const byId=new Map(results.map(x=>[x.id,x]));
 return models.flatMap(m=>{const r=byId.get(m.id);if(!r?.text)return [];return [{...m,kind:m.kind==='vision'&&!r.vision?'chat':m.kind,detail:'Free trial · verified '+(m.kind==='vision'&&r.vision?'text and image':'text')}]});
}
export function createNvidiaCatalog({fetcher=fetch,now=Date.now}={}){
 let cached=null,pending=null;
 return async key=>{
  if(!key)return [];
  if(cached?.key===key&&now()-cached.at<60000)return cached.models;
  if(pending?.key===key)return pending.promise;
  const promise=(async()=>{try{
   const r=await fetcher(NV_BASE+'/models',{headers:{Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(8000)});
   if(!r.ok)return null;const j=await r.json();if(!Array.isArray(j.data))return null;
   const models=verifiedNvidiaModels(filterNvidiaModels(j.data));cached={key,at:now(),models};return models;
  }catch{return null}})();
  pending={key,promise};try{return await promise}finally{if(pending?.promise===promise)pending=null}
 };
}
export const nvidiaCatalog=createNvidiaCatalog();
export async function requireNvidiaModel(id,key=process.env.NVIDIA_API_KEY){
 if(!nvidiaInfo(id))fail(400,'NVIDIA: free trial model not enabled');
 if(!key)fail(503,'NVIDIA: provider unavailable');
 const models=await nvidiaCatalog(key);if(models===null)fail(503,'NVIDIA: model catalog unavailable');
 const actual=models.find(m=>m.id===id);if(!actual)fail(400,'NVIDIA: model is not currently verified for this account');
 return actual;
}
export function nvidiaPayload(payload){
 const model=nvidiaInfo(payload.model);if(!model)fail(400,'NVIDIA: model not enabled');
 return {model:model.upstream,messages:payload.messages,stream:payload.stream===true,...(payload.stream?{max_tokens:payload.max_completion_tokens}:{}),...(payload.temperature===undefined?{}:{temperature:payload.temperature})};
}
export function nvidiaError(status){
 return status===429?'NVIDIA: rate limit or trial quota reached':status===401?'NVIDIA: credentials rejected':status===403?'NVIDIA: trial access denied':status===402?'NVIDIA: free access unavailable':status===404?'NVIDIA: model unavailable':status>=500?'NVIDIA: temporarily unavailable':'NVIDIA: request rejected ('+status+')';
}

const sleep=(ms,signal)=>new Promise((resolve,reject)=>{if(signal?.aborted)return reject(signal.reason);const onAbort=()=>{clearTimeout(timer);reject(signal.reason)};const timer=setTimeout(()=>{signal?.removeEventListener('abort',onAbort);resolve()},ms);signal?.addEventListener('abort',onAbort,{once:true})});
export async function openNvidia(payload,{key,signal,fetcher=fetch}={}){
 const headers={Authorization:'Bearer '+key,'Content-Type':'application/json',Accept:payload.stream?'text/event-stream':'application/json'};
 let r=await fetcher(NV_BASE+'/chat/completions',{method:'POST',headers,body:JSON.stringify(payload),redirect:'error',signal});
 let requestId;
 while(r.status===202){
  const headerId=r.headers.get('nvcf-reqid')||r.headers.get('x-request-id');
  let bodyId;try{const p=await r.json();bodyId=p.requestId}catch{}
  requestId=headerId||bodyId||requestId;
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(requestId||''))fail(502,'NVIDIA: pending response has no valid request ID');
  await sleep(1000,signal);
  r=await fetcher(NV_BASE+'/status/'+requestId,{method:'GET',headers,redirect:'error',signal});
 }
 return r;
}
export async function nvidiaSse(response){
 if(!response.body)fail(502,'NVIDIA: empty response');
 if((response.headers.get('content-type')||'').includes('text/event-stream'))return response.body;
 let data;try{data=await response.json()}catch{fail(502,'NVIDIA: invalid response format')}
 const c=data?.choices?.[0];if(!c||typeof c.message?.content!=='string')fail(502,'NVIDIA: no answer returned');
 return new Response('data: '+JSON.stringify({choices:[{delta:{content:c.message.content},finish_reason:c.finish_reason||'stop'}],usage:data.usage})+'\n\ndata: [DONE]\n\n').body;
}

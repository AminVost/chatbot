import {nvidiaModels,nvidiaInfo} from './nvidia-shared.js';
export const NV_BASE='https://integrate.api.nvidia.com/v1';
const fail=(status,message)=>{throw Object.assign(Error(message),{status})};
export function filterNvidiaModels(data){
 if(!Array.isArray(data))return [];
 const available=new Set(data.filter(m=>m?.active!==false&&typeof m?.id==='string').map(m=>m.id));
 return nvidiaModels.filter(m=>available.has(m.upstream)).map(({upstream,...m})=>({...m,active:true}));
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
   const models=filterNvidiaModels(j.data);cached={key,at:now(),models};return models;
  }catch{return null}})();
  pending={key,promise};try{return await promise}finally{if(pending?.promise===promise)pending=null}
 };
}
export const nvidiaCatalog=createNvidiaCatalog();
export async function requireNvidiaModel(id,key=process.env.NVIDIA_API_KEY){
 if(!nvidiaInfo(id))fail(400,'NVIDIA: free trial model not enabled');
 if(!key)fail(503,'NVIDIA: provider unavailable');
 const models=await nvidiaCatalog(key);if(models===null)fail(503,'NVIDIA: model catalog unavailable');
 if(!models.some(m=>m.id===id))fail(400,'NVIDIA: model unavailable for this account');
 return nvidiaInfo(id);
}
export function nvidiaPayload(payload){
 const model=nvidiaInfo(payload.model);if(!model)fail(400,'NVIDIA: model not enabled');
 return {model:model.upstream,messages:payload.messages,stream:payload.stream===true,...(payload.stream?{max_tokens:payload.max_completion_tokens}:{}),...(payload.temperature===undefined?{}:{temperature:payload.temperature})};
}
export function nvidiaError(status){
 return status===429?'NVIDIA: rate limit or trial quota reached':status===401?'NVIDIA: credentials rejected':status===403?'NVIDIA: trial access denied':status===402?'NVIDIA: free access unavailable':status===404?'NVIDIA: model unavailable':status>=500?'NVIDIA: temporarily unavailable':'NVIDIA: request rejected ('+status+')';
}

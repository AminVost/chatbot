import {isDlId,dlInfo} from '../lib/dl-shared.js';
import {openDl,dlError} from '../lib/dl.js';
import {executeNvidiaTool} from '../lib/nvidia-tools.js';
import {isNvidiaId,nvidiaInfo} from '../lib/nvidia-shared.js';
import {NV_BASE,requireNvidiaModel,nvidiaPayload,nvidiaError,openNvidia,nvidiaSse} from '../lib/nvidia.js';
import {AUDIO_MAX_BYTES,audioSelection} from '../lib/audio.js';
import {isRouterId} from '../lib/openrouter-shared.js';
import {OR_BASE,requireRouterModel,routerCatalog,openRouter,routerError,routerStream} from '../lib/openrouter.js';
import {reserveRouter,recordRouter} from '../lib/openrouter-usage.js';
import {jsonBody,safeProviderMessage} from '../lib/security.js';
import {sameOrigin} from '../lib/origins.js';
import {reserveRate} from '../lib/security-rate.js';
import {transcribeTinyASR} from '../lib/tinyasr.js';
import {issueLiveToken,verifyLiveToken,liveAudio} from '../lib/live-asr.js';
import {TINYASR_ID,LOMBALO_ID,isLocalASR} from '../lib/models.js';
import {modelCatalog,requireModel} from '../lib/model-catalog.js';
import { identity, reserve } from '../lib/account.js';
import { modelInfo, allowed, voices } from '../lib/models.js';
import {zaiModels,zaiInfo,zaiPayload,usageObserver,zaiError} from '../lib/providers.js';
import {reserveZai,recordZai} from '../lib/zai-usage.js';
import {openZai} from '../lib/zai-retry.js';
const BASE='https://api.groq.com/openai/v1',ZAI='https://api.z.ai/api/paas/v4';
function invalid(message){throw Object.assign(new Error(message),{status:400});}
export function prepare(body,routerModel=null,nvidiaModel=null){
 if(!body||typeof body!=='object'||Array.isArray(body))invalid('Invalid request');
 const {op,model}=body;
 if(op==='models')return {path:'/models',method:'GET'};
 if(typeof model!=='string'||(!isRouterId(model)&&!/^[a-zA-Z0-9_.\/-]{1,150}$/.test(model)))invalid('Invalid model');
 if(isDlId(model)&&(!dlInfo(model)||op!=='chat'))invalid('dl.new: unsupported model or operation');
 if(isNvidiaId(model)&&!nvidiaInfo(model))invalid('NVIDIA: free trial model not enabled');
 if(model.startsWith('zai/')&&!zaiInfo(model))invalid('Z.ai model not enabled (free models only)');
 if(model.startsWith('or/')&&(!isRouterId(model)||routerModel?.id!==model||op!=='chat'))invalid('OpenRouter: free chat model required');
 const info=routerModel||nvidiaModel||modelInfo(model);
 if(!allowed(info.kind,op))invalid('Model and operation are incompatible');
 if(op==='chat'||op==='safety'){
  if(!Array.isArray(body.messages)||!body.messages.length||body.messages.length>60)invalid('Invalid messages');
  const messages=body.messages.map(m=>{
   if(!m||typeof m!=='object'||!['user','assistant','system'].includes(m.role))invalid('Invalid role');
   if(typeof m.content==='string'&&m.content.length<=60000)return {role:m.role,content:m.content};
   if(op==='chat'&&info.kind==='vision'&&m.role==='user'&&Array.isArray(m.content)&&m.content.length<=4){
    return {role:m.role,content:m.content.map(p=>{
     if(!p||typeof p!=='object')invalid('Invalid content item');
     if(p.type==='text'&&typeof p.text==='string'&&p.text.length<=60000)return {type:'text',text:p.text};
     if(p.type==='image_url'&&typeof p.image_url?.url==='string'&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p.image_url.url)&&p.image_url.url.length<2800000)return {type:'image_url',image_url:{url:p.image_url.url}};
     invalid('Invalid image');
    })};
   }
   invalid('Invalid message content');
  });
  const payload={model,messages,stream:op==='chat'};
  if(op==='chat'){payload.max_completion_tokens=Math.trunc(Math.min(8192,Math.max(64,Number(body.maxTokens)||2048)));if(!model.includes('gpt-oss')&&!model.includes('compound'))payload.temperature=Math.min(1,Math.max(0,Number(body.temperature??0.7)||0));}
  return {path:'/chat/completions',payload};
 }
 if(op==='tts'){
  const list=model.includes('arabic')?voices.ar:voices.en;
  if(typeof body.input!=='string'||!body.input.trim()||body.input.length>200||!list.includes(body.voice))invalid('Invalid text or voice');
  return {path:'/audio/speech',payload:{model,input:body.input,voice:body.voice,response_format:'wav'}};
 }
 if(op==='stt'){
  if(typeof body.file!=='string'||body.file.length>Math.ceil(AUDIO_MAX_BYTES/3)*4||!body.file.length||body.file.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(body.file))invalid('Audio exceeds limit or invalid data');
  const bytes=Buffer.from(body.file,'base64');
  if(bytes.toString('base64')!==body.file)invalid('Invalid audio encoding');
  const file=audioSelection({name:body.filename,size:bytes.length,type:''});if(file.error)invalid('Unsupported audio format or file size');
  const f=new FormData();f.append('file',new Blob([bytes],{type:file.type}),file.filename);f.append('model',model);f.append('response_format','json');
  if(body.language&&/^[a-z]{2}$/.test(body.language))f.append('language',body.language);
  return {path:'/audio/transcriptions',form:f};
 }
 invalid('Unknown operation');
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'POST required'});
 if(!sameOrigin(req))return res.status(403).json({error:'Origin denied'});
 let orDay=null,orModel=null,zaiDay=null,zaiModel=null,zaiAttempts=0,zaiCode,stats={success:false,prompt:0,completion:0};
 try{
  const b=jsonBody(req,4100000);
  const user=await identity(req);
  if(b.op==='sttLiveStart'||b.op==='sttLiveChunk'){
   const secret=process.env.NEON_AUTH_COOKIE_SECRET;
   if(!secret)return res.status(503).json({error:'TinyASR unavailable'});
   if(b.op==='sttLiveStart'){
    if(b.language&&!['fa','en'].includes(b.language))invalid('TinyASR supports Persian and English only');
    const model=b.model??TINYASR_ID;if(!isLocalASR(model))invalid('Invalid dictation model');
    if(model===LOMBALO_ID&&b.language&&b.language!=='fa')invalid('Lombalo supports Persian only');
    const language=model===LOMBALO_ID?'fa':b.language||'';
    await reserveRate('tinyasr-live-start',user.id,60,3);
    await reserve(user,'stt',model);
    return res.status(200).json({token:issueLiveToken(user.id,language,secret,Date.now(),model)});
   }
   const session=verifyLiveToken(b.token,user.id,secret);
   const form=liveAudio(b);
   await reserveRate(b.final?'tinyasr-live-final':'tinyasr-live-preview',session.nonce,300,b.final?3:40);
   await reserveRate('tinyasr-live-user',user.id,60,30);
   await reserveRate('tinyasr-live-global','global',60,60);
   const disconnected=new AbortController();res.once('close',()=>disconnected.abort());
   const result=await transcribeTinyASR(form,session.language,req,AbortSignal.any([AbortSignal.timeout(105000),disconnected.signal]),session.model);
   return res.status(200).json(result);
  }
  if(b.op==='nvidiaTool'){
   if(!user.admin)return res.status(403).json({error:'NVIDIA trial is restricted to internal administrator evaluation'});
   if(!process.env.NVIDIA_API_KEY)return res.status(503).json({error:'NVIDIA: provider unavailable'});
   await reserveRate('nvidia-trial','global',60,20);
   const disconnected=new AbortController();res.once('close',()=>disconnected.abort());
   const result=await executeNvidiaTool({id:b.tool,input:b.input,key:process.env.NVIDIA_API_KEY,signal:AbortSignal.any([AbortSignal.timeout(55000),disconnected.signal])});
   return res.status(200).json(result);
  }if(!user.admin&&b.op==='chat')b.maxTokens=Math.min(Number(b.maxTokens)||1024,1024);const isOr=b.op!=='models'&&typeof b.model==='string'&&b.model.startsWith('or/');const orInfo=isOr?await requireRouterModel(b.model):null;const isDl=isDlId(b.model);if(isDl&&!user.admin)return res.status(403).json({error:'dl.new: personal administrator access only'});const isNv=isNvidiaId(b.model);if(isNv&&!user.admin)return res.status(403).json({error:'NVIDIA trial is restricted to internal administrator evaluation'});const nvInfo=isNv?await requireNvidiaModel(b.model):null;const p=prepare(b,orInfo,nvInfo);
  if(b.op==='models'){if(!user.admin)await reserveRate('catalog',user.id,60,60);return res.status(200).json({data:await modelCatalog({includeNvidia:user.admin,includeDl:user.admin})})}
  if(!user.admin)await reserveRate('generation',user.id,60,30);
  if(isNv){await reserveRate('nvidia-trial','global',60,20);}
  else if(isDl){if(!process.env.DL_API_KEY)return res.status(503).json({error:'dl.new: provider unavailable'});await reserveRate('dl-personal','global',60,10);}
  else if(!isOr)await requireModel(b.model);
  if(isLocalASR(b.model)){
   if(b.model===LOMBALO_ID&&b.language&&b.language!=='fa')invalid('Lombalo supports Persian only');
   if(b.language&&!['fa','en'].includes(b.language))invalid('TinyASR supports Persian and English only');
   await reserveRate('tinyasr','global',60,8);
   await reserve(user,b.op,b.model);
   const disconnected=new AbortController();res.once('close',()=>disconnected.abort());
   const result=await transcribeTinyASR(p.form,b.language,req,AbortSignal.any([AbortSignal.timeout(105000),disconnected.signal]),b.model,b.timestamps===true);
   return res.status(200).json(result);
  }
  const isZai=Boolean(zaiInfo(b.model));const key=isDl?process.env.DL_API_KEY:isNv?process.env.NVIDIA_API_KEY:isOr?process.env.OPENROUTER_API_KEY:isZai?process.env.ZAI_API_KEY:process.env.GROQ_API_KEY;if(!key)return res.status(503).json({error:'Provider unavailable'});
  await reserve(user,b.op,b.model||'');
  const headers={Authorization:'Bearer '+key};
  const disconnected=new AbortController();res.once('close',()=>disconnected.abort());
  const options={method:p.method||'POST',headers,redirect:'error',signal:AbortSignal.any([AbortSignal.timeout(55000),disconnected.signal])};
  if(p.form)options.body=p.form;else if(p.payload){headers['Content-Type']='application/json';options.body=JSON.stringify(p.payload);}
  let upstream;
  if(isDl){upstream=await openDl(p.payload,{key,signal:options.signal});}
  else if(isNv){
   try{upstream=await openNvidia(nvidiaPayload(p.payload),{key,signal:options.signal});}catch(e){if(e.status)throw e;console.warn('NVIDIA request failed',b.model,e.name);return res.status(e.name==='TimeoutError'?504:502).json({error:e.name==='TimeoutError'?'NVIDIA: model response timed out':'NVIDIA: connection failed'});}
  }else if(isOr){
   const opened=await openRouter({model:orInfo,payload:p.payload,models:await routerCatalog(key),signal:options.signal,reserveAttempt:reserveRouter,recordAttempt:(m,d,s)=>recordRouter(m,d,s).catch(()=>console.error('OpenRouter usage write failed')),fetchAttempt:(payload,signal)=>fetch(OR_BASE+'/chat/completions',{...options,signal,headers:{...headers,'HTTP-Referer':'https://ai.aminvost.ir','X-OpenRouter-Title':'VOST AI'},body:JSON.stringify(payload)})});upstream=opened.response;orDay=opened.day??null;orModel=opened.model;res.setHeader('X-Nava-Model',orModel);res.setHeader('X-Nava-Attempts',String(opened.attempts));
  }else if(isZai){
   const signal=options.signal;
   const opened=await openZai({model:b.model,signal,reserveAttempt:reserveZai,
    recordAttempt:(model,day,stats)=>recordZai(model,day,stats).catch(()=>console.error('Z.ai usage write failed')),
    fetchAttempt:(model,attemptSignal)=>fetch(ZAI+p.path,{...options,signal:attemptSignal,body:JSON.stringify(zaiPayload({...p.payload,model}))})});
   upstream=opened.response;zaiDay=opened.day??null;zaiModel=opened.model;zaiAttempts=opened.attempts;zaiCode=opened.code;
   res.setHeader('X-Nava-Model',zaiModel);res.setHeader('X-Nava-Attempts',String(zaiAttempts));
  }else upstream=await fetch(BASE+p.path,options);
  for(const h of ['x-ratelimit-limit-requests','x-ratelimit-remaining-requests','x-ratelimit-limit-tokens','x-ratelimit-remaining-tokens','retry-after']){const v=upstream.headers.get(h);if(v)res.setHeader(h,v);}
  if(!upstream.ok){let msg=(isZai?'Z.ai':'Groq')+' request failed';let code=zaiCode;if(!isZai&&!isOr&&!isNv&&!isDl)try{const e=await upstream.json();msg=e.error?.message||e.message||msg;code=e.error?.code??e.code;}catch{}if(isZai)msg=zaiError(upstream.status,code);if(isOr)msg=routerError(upstream.status);if(isDl)msg=dlError(upstream.status);if(isNv){msg=nvidiaError(upstream.status);console.warn('NVIDIA upstream status',b.model,upstream.status);}return res.status(upstream.status).json({error:safeProviderMessage(msg,[process.env.GROQ_API_KEY,process.env.ZAI_API_KEY,process.env.OPENROUTER_API_KEY,process.env.NVIDIA_API_KEY,process.env.DL_API_KEY])});}
  if(b.op==='chat'){
   const stream=isNv?(await nvidiaSse(upstream)).pipeThrough(routerStream()):(isOr||isDl)?upstream.body.pipeThrough(routerStream(isDl?'dl.new':'OpenRouter')):upstream.body;
   res.setHeader('Content-Type','text/event-stream; charset=utf-8');res.setHeader('X-Accel-Buffering','no');res.flushHeaders?.();
   const reader=stream.getReader(),observer=(isZai||isOr)?usageObserver():null;res.on('close',()=>reader.cancel().catch(()=>{}));
   try{let sent=0;while(true){const {done,value}=await reader.read();if(done)break;sent+=value.byteLength;if(sent>8_000_000){await reader.cancel();throw Error('Response too large')}observer?.push(value);if(!res.write(Buffer.from(value)))await new Promise(resolve=>{const done=()=>{res.off('drain',done);res.off('close',done);resolve()};res.once('drain',done);res.once('close',done);});}}catch{if(!res.destroyed)res.write('data: '+JSON.stringify({error:{message:'Stream interrupted'}})+'\n\n');}if(observer)stats=observer.finish();if(orDay){await recordRouter(orModel,orDay,stats).catch(()=>console.error('OpenRouter usage write failed'));orDay=null}if(zaiDay){await recordZai(zaiModel,zaiDay,stats).catch(()=>console.error('Z.ai usage write failed'));zaiDay=null}return res.end();
  }
  if(b.op==='tts'){const audio=Buffer.from(await upstream.arrayBuffer());if(audio.length<44||audio.subarray(0,4).toString()!=='RIFF'||audio.subarray(8,12).toString()!=='WAVE')return res.status(502).json({error:'Invalid WAV received from Groq'});res.setHeader('Content-Type','audio/wav');res.setHeader('Content-Length',audio.length);return res.end(audio);}
  return res.status(200).json(await upstream.json());
 }catch(e){if(!res.headersSent)return res.status(e.status||502).json({error:e.status?e.message:'Unable to connect to AI provider. Please retry.'});res.end();}finally{if(orDay)await recordRouter(orModel,orDay,stats).catch(()=>console.error('OpenRouter usage write failed'));if(zaiDay)await recordZai(zaiModel,zaiDay,stats).catch(()=>console.error('Z.ai usage write failed'))}
}

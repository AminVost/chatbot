import {embedText,inpaint,diarize} from './advanced-inference.js';
const CACHE='vost-advanced-models-v1',ROOT='/ai-assets/advanced/';
const CFG={bos_token:'<s>',cls_token:'<s>',eos_token:'</s>',sep_token:'</s>',pad_token:'<pad>',unk_token:'<unk>',model_max_length:512,tokenizer_class:'XLMRobertaTokenizer',mask_token:{__type:'AddedToken',content:'<mask>',lstrip:true,normalized:true,rstrip:false,single_word:false}};
let ort,manifest,tokenizer;const sessions=new Map();
async function storage(){try{return await caches.open(CACHE)}catch{return null}}
const sha=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('');
async function loadManifest(cachedOnly){
 if(manifest)return manifest;
 const c=await storage();let r;try{if(!cachedOnly){r=await fetch(ROOT+'manifest.json',{cache:'no-cache',credentials:'omit'});if(!r.ok)throw Error('Manifest unavailable');if(c)try{await c.put(ROOT+'manifest.json',r.clone())}catch{}}}catch{}
 if(!r?.ok)r=await c?.match(ROOT+'manifest.json');
 if(!r?.ok)throw Error('Model manifest unavailable; open the tool online first');
 const m=await r.json();for(const id of ['e5','tokenizer','lama','pyannote','ecapa']){const a=m[id];if(!a||!Number.isInteger(a.size)||a.size<1||a.size>130000000||!Array.isArray(a.parts)||a.parts.length>5||!a.parts.length||!/^[a-f0-9]{64}$/.test(a.sha)||a.parts.reduce((n,p)=>n+p.size,0)!==a.size||a.parts.some(p=>!new RegExp('^'+id+'-[a-f0-9]{12}-[0-9]+\\.bin$').test(p.file)||!Number.isInteger(p.size)||p.size<1||p.size>33554432||!/^[a-f0-9]{64}$/.test(p.sha)))throw Error('Invalid model manifest')}
 return manifest=m;
}
async function bytes(id,report,cachedOnly=false){
 const m=await loadManifest(cachedOnly),a=m[id],output=new Uint8Array(a.size),c=await storage();let offset=0;
 for(const p of a.parts){const url=ROOT+p.file;let response;try{response=await c?.match(url)}catch{}let data;
 if(response)try{data=await response.arrayBuffer();if(data.byteLength!==p.size||await sha(data)!==p.sha)data=null}catch{}
 if(!data){if(cachedOnly)throw Error('Model is not cached');report('download',offset/a.size);const r=await fetch(url,{credentials:'omit',cache:'force-cache'});if(!r.ok)throw Error('Model download failed: '+r.status);data=await r.arrayBuffer();if(data.byteLength!==p.size||await sha(data)!==p.sha)throw Error('Corrupt model asset');if(c)try{await c.put(url,new Response(data,{headers:{'Content-Type':'application/octet-stream'}}))}catch{}}
 else report('cached',offset/a.size);
 output.set(new Uint8Array(data),offset);offset+=p.size;report('loading',offset/a.size)
 }
 if(await sha(output)!==a.sha)throw Error('Model SHA256 mismatch');return output
}
async function engine(){
 if(!ort){ort=await import(/* @vite-ignore */ new URL('/ai-assets/ort.wasm.min.mjs',self.location.origin).href);ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;ort.env.wasm.wasmPaths=new URL('/ai-assets/',self.location.origin).href}return ort
}
async function session(id,report,cachedOnly){
 if(!sessions.has(id)){const runtime=await engine(),data=await bytes(id,report,cachedOnly);report('initializing',1);sessions.set(id,await runtime.InferenceSession.create(data,{executionProviders:['wasm'],graphOptimizationLevel:'all'}))}
 return sessions.get(id)
}
async function getTokenizer(report,cachedOnly){
 if(!tokenizer){const {Tokenizer}=await import(/* @vite-ignore */ new URL(ROOT+'tokenizers-0.3.0.mjs',self.location.origin).href);tokenizer=new Tokenizer(JSON.parse(new TextDecoder().decode(await bytes('tokenizer',report,cachedOnly))),CFG)}
 return tokenizer
}
let queue=Promise.resolve();
self.onmessage=({data})=>{queue=queue.catch(()=>{}).then(async()=>{
 const {id,op,cachedOnly=false}=data,report=(stage,progress)=>postMessage({id,type:'progress',stage,progress});
 try{
  let result;
  if(op==='embed'){const s=await session('e5',report,cachedOnly),tok=await getTokenizer(report,cachedOnly);if(!Array.isArray(data.texts)||data.texts.length>240)throw Error('Invalid text batch');const vectors=[];for(let i=0;i<data.texts.length;i++){vectors.push(await embedText(ort,s,tok,data.texts[i],!!data.query));report('processing',(i+1)/data.texts.length)}result={vectors}}
  else if(op==='erase'){const s=await session('lama',report);report('processing',.9);const pixels=await inpaint(ort,s,data.rgba,data.mask);postMessage({id,type:'result',pixels},[pixels.buffer]);return}
  else if(op==='diarize'){const seg=await session('pyannote',report),emb=await session('ecapa',report);const turns=await diarize(ort,seg,emb,data.pcm,p=>report('processing',p),data.threshold,data.maxSpeakers);result={turns}}
  else throw Error('Unsupported operation');
  postMessage({id,type:'result',...result})
 }catch(e){postMessage({id,type:'error',message:String(e.message||e).slice(0,400)})}
})};

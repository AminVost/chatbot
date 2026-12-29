// Shared cache of public model assets only. No account data, requests or inference outputs.
(function(scope){
 const CACHE='vost-model-assets-v1',LEGACY='vost-tiny-ava-188fd27c';
 const assets=Object.freeze({
  'gtcrn.onnx':{size:535190,version:'git-015454eef64bd4328e6ff4946c231d4a4a632e93',git:true},
  'silero-vad.onnx':{size:2327524,version:'git-80c5592ef1f4c9ede3e357bbd02eb863358a6a9d',git:true},
  'u2netp.onnx':{size:4574861,version:'309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8'},
  'realesrgan.onnx':{size:4866420,version:'7b10e80021ec3e0ff35017ae5022791879d93a799b2e201e1010a37510202266'},
  'ssd-mobilenet.onnx':{size:9540809,version:'2b79e6a7fb1ec6a33f332b9b10d82d9de4b7b49dcd26b5946921bb356895c954'},
  'ava-g2p-encoder.onnx':{size:3459754,version:'aa22db88525e657f1c1d44ba55ebb1e7e08d8693dcc6a5a22a5c053b518a600f',legacy:true},
  'ava-g2p-decoder.onnx':{size:5305604,version:'8d6635098a78d9c3c6af4fb0d01f7b6a5f3d4396fc10b0e61959b384c237a4bc',legacy:true},
  'ava-lexicon.tsv':{size:3454357,version:'3fc930345c6b3cabc533981c4b212fa309eec83913fcdbd42919338270d64b06',legacy:true},
  'tiny-ava-v2.onnx':{size:36034045,version:'ee49d4f51882cd7acbcd28ce7ace570e47897018d03db410b6b883bcc818bed2',legacy:true},
  'ort.wasm.min.mjs':{version:'ort-1.22.0',type:'script'},
  'ort-wasm-simd-threaded.mjs':{version:'ort-1.22.0',type:'script'},
  'ort-wasm-simd-threaded.wasm':{version:'ort-1.22.0',type:'wasm'}
 });
 const runtime=['ort.wasm.min.mjs','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm'];
 const ava=['ava-g2p-encoder.onnx','ava-g2p-decoder.onnx','ava-lexicon.tsv','tiny-ava-v2.onnx'];
 function create({origin,storage,fetcher,subtle}){
  const inflight=new Map();
  function locate(input){
   let url;try{url=new URL(typeof input==='string'?input:input.url,origin)}catch{return null}
   if(url.origin!==origin||!url.pathname.startsWith('/ai-assets/'))return null;
   const name=url.pathname.slice('/ai-assets/'.length);
   if(!Object.hasOwn(assets,name))return null;
   const spec=assets[name],key=new URL(url.pathname,origin);key.searchParams.set('vost-model',spec.version);
   if(url.search&&url.search!==key.search)return null;
   return {name,spec,url:new URL(url.pathname,origin).href,key:key.href};
  }
  async function cache(){try{return await storage?.open(CACHE)}catch{return null}}
  async function match(store,key){try{return await store?.match(key)}catch{return null}}
  async function verify(response,spec){
   if(!response||response.status!==200||response.headers.has('content-range')||response.headers.get('content-type')?.includes('text/html'))return false;
   if(spec.type==='script')return /(?:java|ecma)script/i.test(response.headers.get('content-type')||'');
   if(spec.type==='wasm')return /^application\/wasm(?:;|$)/i.test(response.headers.get('content-type')||'');
   const bytes=await response.clone().arrayBuffer();
   if(bytes.byteLength!==spec.size)return false;
   if(!subtle)return false;
   let data=bytes,algorithm='SHA-256';
   if(spec.git){const header=new TextEncoder().encode('blob '+bytes.byteLength+'\0');const full=new Uint8Array(header.length+bytes.byteLength);full.set(header);full.set(new Uint8Array(bytes),header.length);data=full;algorithm='SHA-1'}
   const hash=Array.from(new Uint8Array(await subtle.digest(algorithm,data)),b=>b.toString(16).padStart(2,'0')).join('');
   return (spec.git?'git-':'')+hash===spec.version;
  }
  async function save(store,key,response){
   if(!store)return false;
   try{await store.put(key,response.clone());return true}catch{return false}
  }
  async function lookup(input){
   const item=locate(input);if(!item)return null;
   const store=await cache();const hit=await match(store,item.key);if(hit)return {response:hit,source:'cache',stored:true};
   if(item.spec.legacy&&store){
    let old;try{if((await storage.keys()).includes(LEGACY))old=await match(await storage.open(LEGACY),item.url)}catch{}
    try{if(old&&await verify(old,item.spec)){const stored=await save(store,item.key,old);return {response:old,source:'cache',stored}}}catch{}
   }
   return null;
  }
  async function get(input){
   const item=locate(input);if(!item)throw Error('Unknown local model asset');
   const cached=await lookup(input);if(cached)return cached;
   if(inflight.has(item.key)){const r=await inflight.get(item.key);return {...r,response:r.response.clone()}}
   const task=(async()=>{
    // Use the ordinary URL to reuse any previous HTTP cache entry. If a pinned model
    // changed or the cache is corrupt, the versioned URL bypasses the stale entry.
    let response=await fetcher(item.spec.type?item.key:item.url,{cache:'force-cache',credentials:'omit'});
    if(!await verify(response,item.spec)){
     response=await fetcher(item.key,{cache:'reload',credentials:'omit'});
     if(!await verify(response,item.spec))throw Error('Invalid model asset: '+item.name);
    }
    const store=await cache();
    const stored=!!(await match(store,item.key))||await save(store,item.key,response);
    return {response,source:'download',stored};
   })();inflight.set(item.key,task);
   try{const r=await task;return {...r,response:r.response.clone()}}finally{inflight.delete(item.key)}
  }
  async function ready(names){
   const store=await cache();if(!store)return false;
   const hits=await Promise.all(names.map(name=>{const x=locate('/ai-assets/'+name);return x?match(store,x.key):null}));
   return hits.every(Boolean);
  }
  function handles(request){return request.method==='GET'&&!request.headers.has('range')&&!!locate(request)}
  return {get,ready,handles,locate};
 }
 scope.VostModelCache={create,assets,runtime,ava,CACHE};
 if(scope.location?.origin){let storage,subtle;try{storage=scope.caches;subtle=scope.crypto?.subtle}catch{}scope.VostModelCache.client=create({origin:scope.location.origin,storage,fetcher:(...args)=>scope.fetch(...args),subtle})}
})(globalThis);

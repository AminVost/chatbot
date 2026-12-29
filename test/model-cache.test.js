import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/model-cache.js';
const {create,CACHE}=globalThis.VostModelCache;
const origin='https://vost.test',url=origin+'/ai-assets/ort.wasm.min.mjs';
function setup({failWrite=false}={}){
 const entries=new Map();let calls=0;
 const storage={open:async()=>({match:async k=>entries.get(k)?.clone(),put:async(k,v)=>{if(failWrite)throw Error('QuotaExceeded');entries.set(k,v.clone())}}),keys:async()=>[CACHE]};
 const fetcher=async()=>{calls++;return new Response('export const engine=1',{headers:{'content-type':'application/javascript'}})};
 return {storage,fetcher,entries,calls:()=>calls,client:create({origin,storage,fetcher,subtle:globalThis.crypto?.subtle})};
}
test('shared model cache reuses runtime across fresh workers without network',async()=>{const x=setup();const a=await x.client.get(url);assert.equal(a.source,'download');assert.equal(a.stored,true);await a.response.text();const next=create({origin,storage:x.storage,fetcher:x.fetcher});const b=await next.get(url);assert.equal(b.source,'cache');assert.equal(await b.response.text(),'export const engine=1');assert.equal(x.calls(),1);assert.equal(await next.ready(['ort.wasm.min.mjs']),true)});
test('cache accepts only public allowlisted files, full GETs and pinned version',()=>{const {client}=setup();assert.equal(client.handles(new Request(url)),true);assert.equal(client.handles(new Request(url,{headers:{range:'bytes=0-9'}})),false);assert.equal(client.handles(new Request(origin+'/api/groq')),false);assert.equal(client.handles(new Request('https://other.test/ai-assets/ort.wasm.min.mjs')),false);assert.equal(client.handles(new Request(url+'?vost-model=old')),false);assert.equal(client.handles(new Request(url+'?vost-model=ort-1.22.0')),true);assert.equal(client.handles(new Request(url,{method:'POST'})),false)});
test('storage quota failures do not block inference and do not claim persistence',async()=>{const x=setup({failWrite:true});const a=await x.client.get(url);assert.equal(a.stored,false);assert.equal(await a.response.text(),'export const engine=1');assert.equal(await x.client.ready(['ort.wasm.min.mjs']),false)});
test('HTML errors are never cached',async()=>{const x=setup();const client=create({origin,storage:x.storage,fetcher:async()=>new Response('<html>oops</html>',{headers:{'content-type':'text/html'}})});await assert.rejects(client.get(url),/Invalid model asset/);assert.equal(x.entries.size,0)});
test('invalid model sizes are rejected and never cached',async()=>{const x=setup();const client=create({origin,storage:x.storage,fetcher:async()=>new Response(new Uint8Array(10))});await assert.rejects(client.get('/ai-assets/u2netp.onnx'),/Invalid model asset/);assert.equal(x.entries.size,0)});

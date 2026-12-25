import test from 'node:test';
import assert from 'node:assert/strict';
import {nvidiaModels,nvidiaInfo} from '../lib/nvidia-shared.js';
import {filterNvidiaModels,createNvidiaCatalog,nvidiaPayload,nvidiaError} from '../lib/nvidia.js';
import {modelInfo} from '../lib/models.js';
import {modelPermitted} from '../lib/model-catalog.js';
import {prepare} from '../api/groq.js';
test('only allowlisted NVIDIA model IDs returned by the account are available',()=>{
 const m=nvidiaModels[0];assert.equal(nvidiaModels.length,15);
 assert.deepEqual(filterNvidiaModels([{id:m.upstream},{id:'paid/unknown'},{id:nvidiaModels[1].upstream,active:false}]).map(x=>x.id),[m.id]);
 assert.equal(modelInfo(m.id).provider,'nvidia');assert.equal(modelPermitted(m.id,[m.id]),false);
});
test('NVIDIA payload strips local namespace and uses max_tokens',()=>{
 const m=nvidiaModels[0],p=prepare({op:'chat',model:m.id,messages:[{role:'user',content:'hello'}],maxTokens:256});
 assert.equal(nvidiaPayload(p.payload).model,m.upstream);
 assert.equal(nvidiaPayload(p.payload).max_tokens,256);
 assert.equal(nvidiaPayload(p.payload).max_completion_tokens,undefined);
 assert.throws(()=>prepare({op:'chat',model:'nv/unknown',messages:[{role:'user',content:'hello'}]}));
 assert.throws(()=>prepare({op:'tts',model:m.id,input:'hello'}));
 assert.match(nvidiaError(429),/quota/);
});
test('catalog fails closed and never calls API without key',async()=>{
 let calls=0;const get=createNvidiaCatalog({fetcher:async()=>{calls++;return {ok:false}}});
 assert.deepEqual(await get(''),[]);assert.equal(calls,0);assert.equal(await get('test'),null);assert.equal(calls,1);
});

import test from 'node:test';import assert from 'node:assert/strict';
import {prepareNvidiaTool,executeNvidiaTool} from '../lib/nvidia-tools.js';
import {nvidiaTools,nvidiaDeferred} from '../lib/nvidia-tools-shared.js';
test('six specialist APIs use fixed allowlisted endpoints and models',()=>{
 assert.equal(nvidiaTools.length,6);assert.equal(nvidiaDeferred.length,7);
 for(const m of nvidiaTools){const p=prepareNvidiaTool(m.id,{...m.example,model:'paid/model',url:'https://example.com'});assert.match(p.url,/^https:\/\/(integrate|ai)\.api\.nvidia\.com\//);assert.notEqual(p.payload.model,'paid/model');assert.equal(p.payload.url,undefined)}
 assert.throws(()=>prepareNvidiaTool('other',{}));assert.throws(()=>prepareNvidiaTool('translate',{text:'hi',languagePair:'https://example.com'}));
});
test('NVIDIA tool requires credentials and returns JSON',async()=>{
 await assert.rejects(executeNvidiaTool({id:'pii',input:{text:'sample'},key:''}),/unavailable/);
 const result=await executeNvidiaTool({id:'pii',input:{text:'sample'},key:'test',fetcher:async(url,options)=>{assert.equal(options.redirect,'error');return new Response(JSON.stringify({ok:true}))}});
 assert.deepEqual(result,{ok:true});
});

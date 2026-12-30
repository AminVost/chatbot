import test from 'node:test';
import assert from 'node:assert/strict';
import {DL_ID,DL_UPSTREAM,dlInfo} from '../lib/dl-shared.js';
import {dlPayload,openDl,dlCatalog,dlError,DL_BASE} from '../lib/dl.js';
import {modelInfo} from '../lib/models.js';
import {modelPermitted,activeModels} from '../lib/model-catalog.js';
import {routerStream} from '../lib/openrouter.js';
import {prepare} from '../api/groq.js';
test('DL only exposes the entitled model to administrators with a configured key',()=>{assert.equal(dlInfo('dl/unknown'),null);assert.equal(dlCatalog(false,'test').length,0);assert.equal(dlCatalog(true,'').length,0);assert.equal(dlCatalog(true,'test')[0].id,DL_ID);assert.equal(modelInfo(DL_ID).provider,'dl');assert.equal(modelPermitted(DL_ID,[DL_ID]),false);assert.deepEqual(activeModels([{id:DL_ID}]),[]);});
test('DL payload is text-only streaming and exact upstream model',()=>{const p=prepare({op:'chat',model:DL_ID,messages:[{role:'user',content:'hello'}],maxTokens:128}).payload;assert.equal(dlPayload(p).model,DL_UPSTREAM);assert.equal(dlPayload(p).max_tokens,128);assert.throws(()=>prepare({op:'chat',model:'dl/unknown'}));assert.throws(()=>prepare({op:'tts',model:DL_ID}));assert.throws(()=>dlPayload({...p,stream:false}));});
test('DL sends key only to fixed HTTPS endpoint; no redirects',async()=>{let called=0;const r=await openDl({model:DL_ID,messages:[],stream:true,max_completion_tokens:64},{key:'test-secret',fetcher:async(url,o)=>{called++;assert.equal(url,DL_BASE+'/chat/completions');assert.equal(o.redirect,'error');assert.equal(o.headers.Authorization,'Bearer test-secret');return new Response('ok');}});assert.equal(called,1);assert.equal(r.status,200);assert.match(dlError(429),/weekly quota/);});
test('DL stream preserves answer and hides reasoning text',async()=>{const input='data: '+JSON.stringify({choices:[{delta:{reasoning_content:'hidden',content:'OK'}}]})+'\n\ndata: [DONE]\n\n';const out=await new Response(new Response(input).body.pipeThrough(routerStream('dl.new'))).text();assert.match(out,/"content":"OK"/);assert.match(out,/\[DONE\]/);assert.ok(!out.includes('hidden'));});

// The production build validates a single synthetic stream against the real account.
// Never log the key, response text, or upstream error body.
test('DL live authenticated streaming smoke', {skip:!process.env.DL_API_KEY,timeout:60000},async()=>{
 const p=prepare({op:'chat',model:DL_ID,messages:[{role:'user',content:'Reply with just the Persian word سلام.'}],maxTokens:1024,temperature:0}).payload;
 const r=await openDl(p,{key:process.env.DL_API_KEY,signal:AbortSignal.timeout(50000)});
 assert.equal(r.status,200,'dl.new live HTTP status');
 assert.match(r.headers.get('content-type')||'',/text\/event-stream/);
 const s=await new Response(r.body.pipeThrough(routerStream('dl.new'))).text();
 let answer=false;for(const line of s.split('\n')){if(!line.startsWith('data: {'))continue;const p=JSON.parse(line.slice(6));if(p.choices?.some(c=>typeof c.delta?.content==='string'&&c.delta.content.trim()))answer=true;assert.ok(!p.error,'dl.new stream error');}
 assert.ok(answer,'dl.new returned no answer');assert.ok(s.includes('data: [DONE]'),'dl.new stream not completed');
});

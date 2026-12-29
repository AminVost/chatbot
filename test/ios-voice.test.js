import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isIOSDesign,isVoicePage,designAuthQuery,iosLanding} from '../src/ios-ui.js';
import {clock,appendSpeech} from '../src/voice-page.js';
import {LiveDictation} from '../src/live-dictation.js';
import {authPayload} from '../lib/security.js';

test('iOS and voice work on deep links with or without a trailing slash',()=>{
 const config=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url)));
 for(const path of ['/ios','/voice','/classic','/gemini']){
  for(const suffix of ['','/']){
   const url=path+suffix;
   assert.equal(isIOSDesign(url),path==='/ios'||path==='/voice');
   assert.equal(isVoicePage(url),path==='/voice');
   assert(config.rewrites.some(r=>r.source===url&&r.destination==='/index.html'));
  }
 }
 assert(isIOSDesign('/'));
 assert(!isVoicePage('/'));
 for(const url of ['/api/voice','/voices','/ios/test'])assert(!isIOSDesign(url));
});
test('voice and iOS accept exact same-origin Google callbacks only',()=>{
 const origin='https://ai.aminvost.ir';
 for(const ui of ['ios','voice']){
  const url=origin+'/api/auth/return?ui='+ui;
  const check=callbackURL=>authPayload('sign-in/social',{provider:'google',callbackURL},origin);
  assert.equal(check(url).callbackURL,url);
  for(const malformed of [url+'&next=evil',url+'#test',url.replace(origin,'https://example.com')])assert.throws(()=>check(malformed));
 }
});
test('voice landing and quick actions work in both locales',()=>{
 for(const lang of ['fa','en']){
  const markup=iosLanding(lang,x=>x);
  assert.match(markup,/data-voice/);
  for(const key of ['write','coding','analyze','learn'])assert(markup.includes('data-idea="'+key+'"'));
 }
});
test('dictation preserves whitespace and draft when canceled',()=>{
 assert.equal(appendSpeech('متن','صدا'),'متن صدا');
 assert.equal(appendSpeech('متن\n','صدا'),'متن\nصدا');
 assert.equal(appendSpeech('draft  ',''),'draft  ');
 assert.equal(appendSpeech('','hello'),'hello');
 assert.equal(clock(9.25),'00:09');
 assert.equal(clock(90),'01:30');
});
test('full result replaces previews and releases audio buffers',async()=>{
 const events=[];
 const session=new LiveDictation({
  request:async b=>({text:b.final?'متن کامل':'متن'}),
  onState:phase=>events.push(phase),onLevel:()=>{},
  onText:(text,final)=>events.push([text,final]),onEnd:result=>events.push(result)
 });
 session.phase='listening';
 for(let i=0;i<45;i++)session.frame({pcm:new Int16Array(1600).fill(2000),level:.08});
 await session.inflight;
 await session.stop();
 assert.deepEqual(events,[['متن',false],'finalizing',['متن کامل',true],{text:'متن کامل'}]);
 assert.equal(session.frames.length,0);
 assert(session.abort.signal.aborted);
});
test('cancel discards late network responses and closes the session once',async()=>{
 let resolve;
 const events=[];
 const session=new LiveDictation({
  request:()=>new Promise(done=>{resolve=done}),onState:()=>{},onLevel:()=>{},
  onText:text=>events.push(text),onEnd:result=>events.push(result)
 });
 session.phase='listening';
 for(let i=0;i<45;i++)session.frame({pcm:new Int16Array(1600),level:.09});
 session.cancel();session.cancel();resolve({text:'late'});
 await session.inflight;
 assert.deepEqual(events,[{canceled:true}]);
 assert(session.closed);
});

test('canonical root is iOS in browser and PWA without a redirect, and explicit designs keep their OAuth return',()=>{
 const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
 const proxy=readFileSync(new URL('../api/auth-proxy.js',import.meta.url),'utf8');
 const manifest=JSON.parse(readFileSync(new URL('../public/manifest.webmanifest',import.meta.url)));
 assert.equal(manifest.start_url,'/');assert.equal(manifest.id,'/');
 assert(!main.includes("localStorage.getItem('vost.design')"));
 assert(main.includes("['/','iOS']"));
 assert(main.includes("history.replaceState(null,'','/')"));
 assert.equal(designAuthQuery('/'),'');
 for(const path of ['/classic','/gemini','/ios','/voice'])for(const suffix of ['','/'])assert.equal(designAuthQuery(path+suffix),'?ui='+path.slice(1));
 assert(proxy.includes("['classic','gemini','ios','voice'].includes(ui)"));
});

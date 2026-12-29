import {LiveDictation} from './live-dictation.js';
import {MAX_SECONDS, toBase64} from './live-audio.js';
import {TINYASR_ID,LOMBALO_ID} from '../lib/models.js';
import {voicePrefs,saveVoicePrefs} from './voice-enhancer.js';
import {audioSelection} from '../lib/audio.js';
import {sphere} from './ios-ui.js';

export function appendSpeech(base, speech) {
 return base + (base && speech && !/\s$/.test(base) ? ' ' : '') + speech;
}
export function clock(seconds) {
 const n = Math.max(0, Math.floor(seconds));
 return String(Math.floor(n/60)).padStart(2,'0') + ':' + String(n%60).padStart(2,'0');
}

export function openVoicePage({lang, t, icon, request, ready, onExit, download, initial, saveText}) {
 const fa = lang === 'fa';
 const tr = (persian, english) => fa ? persian : english;
 const labels = {
  idle:tr('برای شروع، میکروفون را بزن','Tap the microphone to start'),
  opening:tr('در حال اتصال به میکروفون…','Connecting to your microphone…'),
  listening:tr('گوش می‌دم…','Listening…'),
  finalizing:tr('در حال تکمیل متن…','Finishing transcript…'),
  uploading:tr('در حال تبدیل فایل…','Transcribing file…'),
  done:tr('متن آمادهٔ ویرایش است','Ready to edit'),
  empty:tr('صدایی تشخیص داده نشد. دوباره امتحان کن.','No speech detected. Try again.')
 };
 const page = document.createElement('dialog');
 page.className = 'voice-page';
 page.setAttribute('aria-labelledby','voice-title');
 const action = (name, glyph, label) => `<button type="button" id="${name}" aria-label="${label}" title="${label}">${icon(glyph)}</button>`;
 page.innerHTML = `<div class="voice-wrap">
  <header>${action('voiceClose','close',t('close'))}<div><h1 id="voice-title">${t('stt')}</h1><select id="voiceEngine" aria-label="${tr('مدل تشخیص گفتار','Recognition model')}"><option value="${TINYASR_ID}">TinyASR · FA/EN</option><option value="${LOMBALO_ID}">Persian Lombalo · FA</option></select></div>
  <select id="voiceLanguage" aria-label="${t('language')}"><option value="">${tr('خودکار','Auto')}</option><option value="fa">فارسی</option><option value="en">English</option></select></header>
  <section class="voice-stage">
   ${sphere}
   <div id="voiceMeter" aria-hidden="true">${'<i></i>'.repeat(36)}</div>
   <div id="voiceStatus" role="status"></div>
   <time dir="ltr">00:00 / ${clock(MAX_SECONDS)}</time>
   <div id="voiceError" role="alert" hidden></div>
  </section>
  <section class="voice-notes" hidden>
   <textarea id="voiceText" dir="auto" aria-label="${t('result')}" placeholder="${tr('متن اینجا ظاهر می‌شود…','Your words will appear here…')}"></textarea>
   <div class="voice-actions">${action('voiceCopy','copy',t('copy'))}${action('voiceDownload','download',t('download'))}${action('voiceClear','trash',t('clear'))}
    <button id="voiceInsert">${tr('افزودن به چت','Add to chat')}${icon('chat')}</button>
   </div>
  </section>
  <footer>
   <div class="voice-controls">
    ${action('voiceUpload','attach',tr('انتخاب و تبدیل فایل صوتی','Choose and transcribe audio'))}
    <input type="file" id="voiceFile" hidden>
    ${action('voiceRecord','mic',t('record'))}
    ${action('voiceCancel','close',t('cancel'))}
   </div>
   <small>${tr('ضبط تا ۹۰ ثانیه · فایل تا ۲ دقیقه و ۳ مگابایت','Record up to 90s · Files up to 2 min and 3 MB')}</small>
   <small>${tr('صدا برای تبدیل به متن به سرور ارسال می‌شود.','Audio is sent to the server for transcription.')}</small>
  </footer></div>`;
 document.body.append(page);
 const el = selector => page.querySelector(selector);
 const editor=el('textarea'), error=el('#voiceError'), status=el('#voiceStatus'), record=el('#voiceRecord');
 const file=el('input'), cancel=el('#voiceCancel'), language=el('#voiceLanguage'), engine=el('#voiceEngine'), orb=el('.voice-sphere');
 engine.value=voicePrefs().model;
 function engineLanguage(){const persian=engine.value===LOMBALO_ID;if(persian)language.value='fa';language.disabled=persian||!!(session||upload)}
 const bars=Array.from(page.querySelectorAll('#voiceMeter i'));
 const levels=bars.map(()=>0.12);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let session=null, upload=null, closed=false, base=initial;
 editor.value=initial;
 function state(phase) {
  const active=!!(session||upload);
  page.dataset.phase=phase;
  status.textContent=labels[phase];
  el('.voice-notes').hidden=!editor.value&&!active;
  editor.readOnly=active;
  engine.disabled=active;engineLanguage();
  el('.voice-actions').hidden=active;
  el('#voiceUpload').hidden=active;
  cancel.hidden=!active;
  record.disabled=active&&phase!=='listening';
  record.innerHTML=active?icon('stop'):icon('mic');
  record.title=active?t('recordStop'):t('record');
  record.setAttribute('aria-label',record.title);
  if(!active){
   orb.style.removeProperty('--power');
   el('#voiceInsert').disabled=el('#voiceCopy').disabled=el('#voiceDownload').disabled=!editor.value.trim();
  }
 }
 function showError(message) {
  error.textContent=message;
  error.hidden=!message;
 }
 function prepare() {
  showError('');
  if(!ready(showError,engine.value))return false;
  base=editor.value;
  el('time').textContent='00:00 / '+clock(MAX_SECONDS);
  levels.fill(.12);
  for(const bar of bars)bar.style.transform='scaleY(.12)';
  return true;
 }
 function preview(text) {
  editor.value=appendSpeech(base,text);
  editor.scrollTop=editor.scrollHeight;
 }
 function finish({text='',error:message,canceled=false}) {
  if(closed)return;
  session=upload=null;
  preview(canceled?'':text);
  saveText(editor.value);
  state(editor.value?'done':canceled||message?'idle':'empty');
  if(message)showError(message);
 }
 function meter(level,seconds) {
  const power=Math.min(1,Math.sqrt(level*7));
  if(!reduced.matches)orb.style.setProperty('--power',power.toFixed(2));
  levels.shift();levels.push(Math.max(.12,power));
  bars.forEach((bar,i)=>bar.style.transform='scaleY('+levels[i]+')');
  const time=el('time'),stamp=clock(seconds)+' / '+clock(MAX_SECONDS);
  if(time.textContent!==stamp)time.textContent=stamp;
 }
 record.onclick=()=>{
  if(session)return session.stop();
  if(upload||!prepare())return;
  session=new LiveDictation({lang,model:engine.value,language:language.value,request,onEnhance:status=>{el('.voice-stage').title=status==='fallback'?tr('پردازش محلی در دسترس نبود؛ استفاده از صدای خام','Local enhancement unavailable; raw audio used'):tr('پردازش محلی فعال است','Local enhancement active')},onState:state,onText:preview,onLevel:meter,onEnd:finish});
  state('opening');
  session.start();
 };
 el('#voiceUpload').onclick=()=>{if(prepare())file.click()};
 file.onchange=async()=>{
  const audio=file.files[0];file.value='';
  if(!audio||session||upload)return;
  const check=audioSelection(audio);
  if(check.error)return showError(t(check.error));
  if(!prepare())return;
  const controller=upload=new AbortController();
  state('uploading');
  try{
   const bytes=new Uint8Array(await audio.arrayBuffer());
   if(closed||controller.signal.aborted)return;
   const data=await request({op:'stt',model:engine.value,language:language.value,filename:check.filename,file:toBase64(bytes)},controller.signal);
   if(upload===controller)finish({text:data.text?.trim()||''});
  }catch(e){if(upload===controller)finish({error:e.message})}
 };
 cancel.onclick=()=>{
  if(session)session.cancel();
  else if(upload){upload.abort();finish({canceled:true})}
 };
 editor.oninput=()=>{
  saveText(editor.value);
  el('#voiceInsert').disabled=el('#voiceCopy').disabled=el('#voiceDownload').disabled=!editor.value.trim();
 };
 el('#voiceCopy').onclick=async()=>{
  try{await navigator.clipboard.writeText(editor.value);status.textContent=t('copied')}
  catch{editor.focus();editor.select();showError(tr('متن را کپی کن.','Copy the selected text.'))}
 };
 el('#voiceDownload').onclick=()=>download(editor.value,'vost-transcript.txt');
 el('#voiceClear').onclick=()=>{
  if(editor.value&&!confirm(tr('متن پاک شود؟','Clear transcript?')))return;
  editor.value='';saveText('');showError('');state('idle');
 };
 function visibility(){
  if(!document.hidden)return;
  if(session?.phase==='listening')session.stop();
  else if(session?.phase==='opening')session.cancel();
 }
 const away=()=>cancel.onclick();
 function exit(insert=false) {
  if(closed)return;
  closed=true;
  session?.cancel();upload?.abort();
  document.removeEventListener('visibilitychange',visibility);
  window.removeEventListener('pagehide',away);
  page.close();page.remove();
  onExit(insert?editor.value.trim():'');
 }
 el('#voiceInsert').onclick=()=>exit(true);
 el('#voiceClose').onclick=()=>exit();
 page.oncancel=e=>{e.preventDefault();exit()};
 document.addEventListener('visibilitychange',visibility);
 window.addEventListener('pagehide',away);
 engine.onchange=()=>{saveVoicePrefs({model:engine.value});engineLanguage()};
 state(initial?'done':'idle');
 page.showModal();
 return exit;
}

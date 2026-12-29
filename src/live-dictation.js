import {RATE,MAX_SECONDS,wavBytes,toBase64,joinTranscript,shouldFlush} from './live-audio.js';
import {VoiceAI,voicePrefs,mergePCM} from './voice-enhancer.js';
import {TINYASR_ID,LOMBALO_ID} from '../lib/models.js';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export class LiveDictation{
 constructor({language='',lang='en',model=TINYASR_ID,request,onState,onText,onLevel,onEnd,onEnhance}){Object.assign(this,{language:model===LOMBALO_ID?'fa':language,model,lang,request,onState,onText,onLevel,onEnd,onEnhance});this.voiceOptions=voicePrefs();this.phase='opening';this.abort=new AbortController();this.frames=[];this.segment=[];this.pending=[];this.samples=0;this.segmentSamples=0;this.silence=0;this.voiced=false;this.peak=0;this.text='';this.inflight=null;this.closed=false}
 async start(){
  try{
   const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio||!navigator.mediaDevices?.getUserMedia||!window.AudioWorkletNode)throw Error(this.lang==='fa'?'ضبط صدا در این مرورگر پشتیبانی نمی‌شود.':'Microphone recording is not supported in this browser.');
   this.ctx=new Audio();const resumed=this.ctx.resume();resumed.catch(()=>{});
   const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
   if(this.closed){stream.getTracks().forEach(t=>t.stop());return}this.stream=stream;
   await resumed;await this.ctx.audioWorklet.addModule('/audio-worklet.js');
   if(this.closed)return;
   const {token}=await this.request({op:'sttLiveStart',language:this.language,model:this.model},this.abort.signal);
   if(this.closed)return;if(typeof token!=='string')throw Error('Dictation session unavailable.');
   this.token=token;if(this.voiceOptions.denoise||this.voiceOptions.detect){this.audioAI=new VoiceAI();this.audioAI.warm({denoise:this.voiceOptions.denoise,detect:this.voiceOptions.detect}).catch(()=>{this.audioAI?.dispose();this.audioAI=null;this.onEnhance?.('fallback')})}this.source=this.ctx.createMediaStreamSource(stream);this.node=new AudioWorkletNode(this.ctx,'vost-pcm');this.mute=this.ctx.createGain();this.mute.gain.value=0;
   this.node.port.onmessage=e=>this.frame(e.data);this.source.connect(this.node);this.node.connect(this.mute);this.mute.connect(this.ctx.destination);
   this.phase='listening';this.onState('listening');this.timer=setTimeout(()=>this.stop(),MAX_SECONDS*1000);
   stream.getAudioTracks().forEach(t=>t.addEventListener('ended',()=>this.stop(),{once:true}));
  }catch(e){
   const messages=this.lang==='fa'?{
    NotAllowedError:'دسترسی به میکروفون را در تنظیمات مرورگر فعال کنید.',
    NotFoundError:'میکروفونی پیدا نشد.',
    NotReadableError:'میکروفون در دسترس نیست. برنامه‌های ضبط صدا را ببندید و دوباره تلاش کنید.'
   }:{NotAllowedError:'Allow microphone access in browser settings and try again.'};
   if(!this.closed)this.finish({error:messages[e.name]||e.message,canceled:false})
  }
 }
 frame({pcm,level}){
  if(this.phase!=='listening'||this.closed||!(pcm instanceof Int16Array))return;
  const left=MAX_SECONDS*RATE-this.samples;if(left<=0){this.stop();return}if(pcm.length>left)pcm=pcm.slice(0,left);
  this.samples+=pcm.length;this.frames.push(pcm);this.peak=Math.max(this.peak,level||0);
  this.onLevel(level||0,this.samples/RATE);
  const voiced=level>.007;
  // Discard prolonged leading silence but keep 300 ms of pre-roll for each new phrase.
  if(!this.voiced&&!voiced){this.segment.push(pcm);this.segmentSamples+=pcm.length;while(this.segmentSamples>RATE*.3){this.segmentSamples-=this.segment.shift().length}return}
  this.segment.push(pcm);this.segmentSamples+=pcm.length;this.voiced||=voiced;this.silence=voiced?0:this.silence+pcm.length;
  if(shouldFlush(this.segmentSamples,this.silence,this.voiced)){if(this.voiced)this.enqueue();this.segment=[];this.segmentSamples=0;this.silence=0;this.voiced=false}
  if(this.samples>=MAX_SECONDS*RATE)this.stop();
 }
 enqueue(){if(this.pending.length<2)this.pending.push(this.segment.slice());this.pump()}
 pump(){
  if(this.closed||this.phase!=='listening'||this.inflight||!this.pending.length)return;
  const frames=this.pending.shift();
  this.inflight=this.transcribe(frames,false).then(text=>{if(!this.closed&&text){this.text=joinTranscript(this.text,text);this.onText(this.text,false)}}).catch(()=>{/* Final full recording repairs dropped or failed preview segments. */}).finally(()=>{this.inflight=null;this.pump()});
 }
 async transcribe(frames,final){
  let prepared=frames;
  if(this.audioAI){try{const audio=await this.audioAI.process(mergePCM(frames),{denoise:this.voiceOptions.denoise,detect:this.voiceOptions.detect},final?25000:10000);if(this.closed)throw Error('Canceled');if(!final&&this.voiceOptions.detect&&audio.peak<.25&&!audio.spans.length)return '';if(this.voiceOptions.denoise)prepared=[audio.pcm];this.onEnhance?.('ready')}catch(e){this.audioAI?.dispose();this.audioAI=null;if(!this.closed)this.onEnhance?.('fallback')}}
  if(this.closed)throw Error('Canceled');
  const payload={op:'sttLiveChunk',token:this.token,file:toBase64(wavBytes(prepared)),final};
  const data=await this.request(payload,this.abort.signal);if(typeof data.text!=='string')throw Error('Invalid transcription.');return data.text.trim();
 }
 release(){clearTimeout(this.timer);if(this.node){this.node.port.onmessage=null;this.node.disconnect()}this.source?.disconnect();this.mute?.disconnect();this.stream?.getTracks().forEach(t=>t.stop());if(this.ctx&&this.ctx.state!=='closed')this.ctx.close().catch(()=>{})}
 async stop(){
  if(this.closed||this.phase==='finalizing')return;
  if(this.phase==='opening'){this.cancel();return}
  this.phase='finalizing';this.onState('finalizing');this.release();this.pending=[];
  try{if(this.inflight)await this.inflight;if(this.closed)return;
   if(this.samples>=RATE*.25&&this.peak>.003){
    let result;for(let i=0;i<3;i++){try{result=await this.transcribe(this.frames,true);break}catch(e){if(this.closed)return;if(e.status!==429||i===2)throw e;await wait(700*(i+1))}}
    if(this.closed)return;if(result)this.text=result;this.onText(this.text,true);
   }
   this.finish({text:this.text});
  }catch(e){if(!this.closed)this.finish({text:this.text,error:e.message})}
 }
 cancel(){this.finish({canceled:true})}
 finish(result){if(this.closed)return;this.closed=true;this.abort.abort();this.audioAI?.dispose();this.audioAI=null;this.release();this.pending=[];this.segment=[];this.frames=[];this.onEnd(result)}
}

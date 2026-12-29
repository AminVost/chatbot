import {LOMBALO_ID,TINYASR_ID} from '../lib/models.js';
import {monoResample} from './voice-dsp.js';
const KEY='vost-audio-ai-v1';
export function voicePrefs(){
 try{const x=JSON.parse(localStorage.getItem(KEY)||'{}');return {denoise:x.denoise!==false,detect:x.detect!==false,model:x.model===LOMBALO_ID?LOMBALO_ID:TINYASR_ID}}catch{return {denoise:true,detect:true,model:TINYASR_ID}}
}
export function saveVoicePrefs(patch){const next={...voicePrefs(),...patch};try{localStorage.setItem(KEY,JSON.stringify(next))}catch{}return next}
export function mergePCM(frames){const size=frames.reduce((n,f)=>n+f.length,0),pcm=new Int16Array(size);let offset=0;for(const frame of frames){pcm.set(frame,offset);offset+=frame.length}return pcm}
export async function decodePCM(file){if(!file||file.size<1||file.size>8_000_000)throw Error('Audio file must be up to 8 MB');const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error('Audio decoding unavailable');const ctx=new Audio();try{const decoded=await ctx.decodeAudioData(await file.arrayBuffer());if(decoded.duration>90||decoded.numberOfChannels>8)throw Error('Audio must be up to 90 seconds and 8 channels');return monoResample(Array.from({length:decoded.numberOfChannels},(_,i)=>decoded.getChannelData(i)),decoded.sampleRate)}finally{ctx.close().catch(()=>{})}}
export class VoiceAI{
 constructor(){this.id=0;this.pending=new Map();this.closed=false}
 ensure(){if(this.closed)throw Error('Audio processor closed');if(this.worker)return;try{navigator.storage?.persist?.().catch(()=>{})}catch{}
  this.worker=new Worker(new URL('./voice-model-worker.js',import.meta.url),{type:'module'});
  this.worker.onmessage=({data})=>{const job=this.pending.get(data.id);if(!job)return;if(data.type==='progress'){job.progress?.(data);return}this.pending.delete(data.id);clearTimeout(job.timer);if(data.type==='error')job.reject(Error(data.message));else job.resolve(data)};
  this.worker.onerror=e=>this.dispose(Error(e.message||'Audio AI worker failed'));
 }
 run(payload,timeout=60000,progress){return new Promise((resolve,reject)=>{try{this.ensure();const id=++this.id,timer=setTimeout(()=>this.dispose(Error('Audio AI processing timed out')),timeout);this.pending.set(id,{resolve,reject,timer,progress});this.worker.postMessage({...payload,id},payload.pcm?[payload.pcm.buffer]:[])}catch(e){this.dispose(e);reject(e)}})}
 warm(options){return this.run({op:'warm',...options},30000)}
 process(pcm,options,timeout,progress){return this.run({op:'process',pcm,...options},timeout,progress)}
 dispose(reason=Error('Audio processing canceled')){this.closed=true;this.worker?.terminate();this.worker=null;for(const job of this.pending.values()){clearTimeout(job.timer);job.reject(reason)}this.pending.clear()}
}

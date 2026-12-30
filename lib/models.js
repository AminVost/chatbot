import {dlInfo} from './dl-shared.js';
import {nvidiaInfo} from './nvidia-shared.js';
import {zaiInfo} from './providers.js';
import {routerInfo} from './openrouter-shared.js';
const routerMetadata=new Map(),nvidiaMetadata=new Map();
export function registerNvidiaModels(items){nvidiaMetadata.clear();for(const m of items){const info=nvidiaInfo(m.id);if(info&&['chat','vision','safety'].includes(m.kind))nvidiaMetadata.set(m.id,{...info,kind:m.kind,detail:typeof m.detail==='string'?m.detail:info.detail})}}
export function registerRouterModels(items){for(const m of items){const info=routerInfo(m.id,m);if(info)routerMetadata.set(m.id,info)}}
export const known = [
['openai/gpt-oss-120b','GPT OSS 120B','chat','OpenAI','500 t/s'],
['openai/gpt-oss-20b','GPT OSS 20B','chat','OpenAI','1,000 t/s'],
['qwen/qwen3.8-27b','Qwen 3.8 27B','vision','Qwen','450 t/s'],
['qwen/qwen3.6-27b','Qwen 3.6 27B','vision','Qwen',''],
['llama-3.1-8b-instant','Llama 3.1 8B','chat','Meta','Enterprise'],
['llama-3.3-70b-versatile','Llama 3.3 70B','chat','Meta','Enterprise'],
['minimaxai/minimax-m2.7','MiniMax M2.7','chat','MiniMax','Enterprise'],
['allam-2-7b','Allam 2 7B','chat','SDAIA',''],
['whisper-large-v3','Whisper Large V3','stt','OpenAI',''],
['whisper-large-v3-turbo','Whisper V3 Turbo','stt','OpenAI',''],
['canopylabs/orpheus-v1-english','Orpheus English','tts','Canopy Labs','Preview'],
['canopylabs/orpheus-arabic-saudi','Orpheus Arabic','tts','Canopy Labs','Preview'],
['meta-llama/llama-prompt-guard-2-22m','Prompt Guard 22M','safety','Meta','Preview'],
['meta-llama/llama-prompt-guard-2-86m','Prompt Guard 86M','safety','Meta','Preview'],
['openai/gpt-oss-safeguard-20b','GPT OSS Safeguard','safety','OpenAI','Preview']
];
export const voices={en:['autumn','diana','hannah','austin','daniel','troy'],ar:['abdullah','fahad','sultan','lulwa','noura','aisha']};
export const TINYASR_ID='tinyasr/en-fa';
export const LOMBALO_ID='tinyasr/persian-lombalo';
export const isLocalASR=id=>id===TINYASR_ID||id===LOMBALO_ID;
export function modelInfo(id){
 const d=dlInfo(id);if(d)return d;
 if(id===LOMBALO_ID)return {id,name:'Persian Lombalo · فارسی',kind:'stt',vendor:'Lombalo',provider:'tinyasr',detail:'Server CPU · TZF3 · Persian'};
 if(id===TINYASR_ID)return {id,name:'TinyASR · Persian / English',kind:'stt',vendor:'Telegram',provider:'tinyasr',detail:'Server CPU · INT4'};
 const r=routerMetadata.get(id)||routerInfo(id);if(r)return r;
 const n=nvidiaMetadata.get(id)||nvidiaInfo(id);if(n)return n;
 const z=zaiInfo(id);if(z)return z;
 const hit=known.find(x=>x[0]===id);
 if(hit)return {id,name:hit[1],kind:hit[2],vendor:hit[3],provider:'groq',detail:hit[4]};
 const s=id.toLowerCase(); const kind=/whisper|transcri|speech-to-text/.test(s)?'stt':/orpheus|tts|text-to-speech/.test(s)?'tts':/guard|safety|moderation/.test(s)?'safety':/vision|scout|maverick|qwen3\.[68]|-vl/.test(s)?'vision':'chat';
 return {id,name:id.split('/').pop(),kind,vendor:id.split('/')[0],provider:'groq',detail:''};
}
export function allowed(kind,mode){return mode==='chat'?['chat','vision'].includes(kind):kind===mode;}

export class AdvancedClient{
 constructor(){this.seq=0;this.pending=new Map();this.closed=false}
 ensure(){if(this.closed)throw Error('Model worker closed');if(this.worker)return;try{navigator.storage?.persist?.().catch(()=>{})}catch{}
  this.worker=new Worker(new URL('./advanced-model-worker.js',import.meta.url),{type:'module'});
  this.worker.onmessage=({data})=>{const job=this.pending.get(data.id);if(!job)return;if(data.type==='progress'){job.progress?.(data);return}this.pending.delete(data.id);clearTimeout(job.timer);if(data.type==='error')job.reject(Error(data.message));else job.resolve(data)};
  this.worker.onerror=e=>this.dispose(Error(e.message||'Model worker error'));
 }
 run(payload,{timeout=300000,progress,transfer=[],signal}={}){return new Promise((resolve,reject)=>{if(signal?.aborted)return reject(new DOMException('Aborted','AbortError'));try{this.ensure();const id=++this.seq;const abort=()=>this.dispose(new DOMException('Aborted','AbortError'));const cleanup=()=>signal?.removeEventListener('abort',abort);const timer=setTimeout(()=>this.dispose(Error('Model processing timed out')),timeout);this.pending.set(id,{resolve:x=>{cleanup();resolve(x)},reject:e=>{cleanup();reject(e)},timer,progress});signal?.addEventListener('abort',abort,{once:true});this.worker.postMessage({...payload,id},transfer)}catch(e){this.dispose(e);reject(e)}})}
 dispose(reason=Error('Canceled')){this.closed=true;this.worker?.terminate();this.worker=null;for(const job of this.pending.values()){clearTimeout(job.timer);job.reject(reason)}this.pending.clear()}
}
export function localProgress(data,fa){const labels={download:fa?'در حال دانلود فایل مدل…':'Downloading model…',cached:fa?'خواندن مدل ذخیره‌شده…':'Reading saved model…',loading:fa?'بارگذاری فایل مدل…':'Loading model…',initializing:fa?'آماده‌سازی موتور پردازش…':'Initializing inference…',processing:fa?'در حال پردازش…':'Processing…'};return labels[data.stage]||''}

import {AdvancedClient} from './advanced-client.js';
export class LightClient extends AdvancedClient{
 constructor(kind='onnx'){super();this.kind=kind}
 ensure(){if(this.closed)throw Error('Model worker closed');if(this.worker)return;try{navigator.storage?.persist?.().catch(()=>{})}catch{}
 this.worker=this.kind==='style'?new Worker('/light-style-worker.js'):new Worker(new URL('./light-model-worker.js',import.meta.url),{type:'module'});
 this.worker.onmessage=({data})=>{const job=this.pending.get(data.id);if(!job)return;if(data.type==='progress'){job.progress?.(data);return}this.pending.delete(data.id);clearTimeout(job.timer);if(data.type==='error')job.reject(Error(data.message));else job.resolve(data)};
 this.worker.onerror=e=>this.dispose(Error(e.message||'Model worker error'))
 }
}
export async function lightAsset(name){await import(/* @vite-ignore */ new URL('/light-cache.js',location.origin).href);const r=await globalThis.VostLightCache.get('/ai-assets/light-v1/'+name);return new Uint8Array(await r.response.arrayBuffer())}
export async function mediaTasks(kind){const root=new URL('/ai-assets/light-v1/'+kind+'/',location.origin).href;const bundle=await import(/* @vite-ignore */ root+kind+'_bundle.mjs');const resolver=kind==='vision'?bundle.FilesetResolver.forVisionTasks:bundle.FilesetResolver.forAudioTasks;const fileset=await resolver(root+'wasm');return {bundle,fileset}}

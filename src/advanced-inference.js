export const MASK_SIZE=512;
export function normalizeVector(a){const norm=Math.hypot(...a);if(!Number.isFinite(norm)||norm<1e-10)throw Error('Invalid embedding');return Float32Array.from(a,x=>x/norm)}
export function similarity(a,b){if(a.length!==b.length)return -1;let dot=0;for(let i=0;i<a.length;i++)dot+=a[i]*b[i];return dot}
export async function embedText(ort,session,tokenizer,text,query=false){
 const encoded=tokenizer.encode((query?'query: ':'passage: ')+String(text).slice(0,5000));
 let ids=Array.from(encoded.ids);if(ids.length>512)ids=[...ids.slice(0,511),2];if(!ids.length)throw Error('Empty tokens');
 const n=ids.length,mask=new BigInt64Array(n).fill(1n),feeds={input_ids:new ort.Tensor('int64',BigInt64Array.from(ids,BigInt),[1,n]),attention_mask:new ort.Tensor('int64',mask,[1,n])};
 if(session.inputNames.includes('token_type_ids'))feeds.token_type_ids=new ort.Tensor('int64',new BigInt64Array(n),[1,n]);
 const result=await session.run(feeds),out=result.last_hidden_state||result[session.outputNames[0]];
 if(out.dims.length!==3||out.dims[1]!==n||out.dims[2]!==384)throw Error('Unexpected E5 output');
 const vec=new Float32Array(384);for(let t=0;t<n;t++)for(let d=0;d<384;d++)vec[d]+=out.data[t*384+d]/n;return normalizeVector(vec);
}
export function lamaInput(rgba,mask){const count=512*512;if(rgba.length!==count*4||mask.length!==count)throw Error('Invalid LaMa image');const input=new Float32Array(count*4);for(let i=0;i<count;i++){const m=mask[i]>127?1:0;input[3*count+i]=m;for(let c=0;c<3;c++)input[c*count+i]=m?0:rgba[i*4+c]/255}return input}
export async function inpaint(ort,session,rgba,mask){const input=lamaInput(rgba,mask),out=await session.run({input:new ort.Tensor('float32',input,[1,4,512,512])}),values=(out.output||out[session.outputNames[0]]).data,count=512*512;if(values.length!==count*3)throw Error('Invalid LaMa output');const result=new Uint8ClampedArray(rgba);for(let i=0;i<count;i++)if(mask[i]>127){for(let c=0;c<3;c++){const x=values[c*count+i];if(!Number.isFinite(x))throw Error('Invalid inpaint pixel');result[i*4+c]=Math.max(0,Math.min(1,x))*255}result[i*4+3]=255}return result}
const classes=[[],[0],[1],[2],[0,1],[0,2],[1,2]];
export function localTurns(logits,frames,seconds){
 if(logits.length!==frames*7||frames<1)throw Error('Invalid segmentation');const step=seconds/frames,spans=[];
 for(let speaker=0;speaker<3;speaker++){let start=-1;for(let i=0;i<=frames;i++){let on=false;if(i<frames){let best=0;for(let k=1;k<7;k++)if(logits[i*7+k]>logits[i*7+best])best=k;on=classes[best].includes(speaker)}if(on&&start<0)start=i;if(!on&&start>=0){const a=start*step,b=i*step;if(b-a>=.15){const prev=spans.at(-1);if(prev&&prev.slot===speaker&&a-prev.end<=.12)prev.end=b;else spans.push({slot:speaker,start:a,end:b})}start=-1}}}
 return spans.sort((a,b)=>a.start-b.start);
}
export function assignSpeaker(vector,clusters,threshold=.58,max=12,excluded=new Set()){
 let best=-1,score=-Infinity;for(let i=0;i<clusters.length;i++){if(excluded.has(i))continue;const s=similarity(vector,clusters[i].vector);if(s>score){best=i;score=s}}
 if(best<0&&clusters.length>=max){for(let i=0;i<clusters.length;i++){const s=similarity(vector,clusters[i].vector);if(s>score){best=i;score=s}}}
 if(best<0||(score<threshold&&clusters.length<max)){clusters.push({vector:Float32Array.from(vector),count:1});return clusters.length-1}
 const c=clusters[best];c.vector=normalizeVector(Float32Array.from(c.vector,(v,i)=>v*c.count+vector[i]));c.count++;return best
}
export function mergeTurns(items){const sorted=[...items].sort((a,b)=>a.start-b.start);const result=[];for(const x of sorted){const prev=result.findLast?.(y=>y.speaker===x.speaker)||[...result].reverse().find(y=>y.speaker===x.speaker);if(prev&&x.start-prev.end<=.18)prev.end=Math.max(prev.end,x.end);else result.push({...x})}return result.sort((a,b)=>a.start-b.start)}
export async function diarize(ort,seg,emb,pcm,progress=()=>{},threshold=.58,maxSpeakers=12){
 if(!(pcm instanceof Int16Array)||!pcm.length||pcm.length>90*16000)throw Error('Invalid recording');
 const windowSize=160000,hop=128000,clusters=[],turns=[];const windows=Math.max(1,Math.ceil(Math.max(0,pcm.length-windowSize)/hop)+1);
 for(let w=0;w<windows;w++){const offset=w*hop,actual=Math.min(windowSize,pcm.length-offset),wave=new Float32Array(windowSize);for(let i=0;i<actual;i++)wave[i]=pcm[offset+i]/32768;
  const r=await seg.run({input_values:new ort.Tensor('float32',wave,[1,1,windowSize])}),out=r.logits||r[seg.outputNames[0]];const slots=localTurns(out.data,out.dims[1],10);
  // Assign stable recording-local labels by embeddings of non-overlapping speech for each local slot.
  const assigned=new Set();for(let slot=0;slot<3;slot++){const matches=slots.filter(x=>x.slot===slot&&x.start<actual/16000).map(x=>({...x,end:Math.min(x.end,actual/16000)}));if(!matches.length)continue;const others=slots.filter(x=>x.slot!==slot);let chunks=[];for(const m of matches){let pieces=[[m.start,m.end]];for(const o of others)pieces=pieces.flatMap(([a,b])=>o.end<=a||o.start>=b?[[a,b]]:[[a,Math.min(b,o.start)],[Math.max(a,o.end),b]].filter(([x,y])=>y-x>.08));chunks.push(...pieces)}
   if(chunks.reduce((n,[a,b])=>n+b-a,0)<.35)chunks=matches.map(x=>[x.start,x.end]);const samples=[];for(const [a,b] of chunks){for(let i=Math.floor(a*16000);i<Math.min(actual,Math.floor(b*16000))&&samples.length<80000;i++)samples.push(wave[i])}
   if(samples.length<1600)continue;const input=new Float32Array(Math.max(16000,samples.length));for(let i=0;i<input.length;i++)input[i]=samples[i%samples.length];
   const e=await emb.run({waveform:new ort.Tensor('float32',input,[1,input.length])}),vec=normalizeVector((e.embedding||e[emb.outputNames[0]]).data),speaker=assignSpeaker(vec,clusters,threshold,maxSpeakers,assigned)+1;assigned.add(speaker-1);
   // Overlap windows; retain each window's central responsibility zone, not duplicated frames.
   const low=w===0?0:1,high=w===windows-1?actual/16000:9;
   for(const m of matches){const a=Math.max(m.start,low),b=Math.min(m.end,high);if(b-a>=.12)turns.push({speaker,start:offset/16000+a,end:offset/16000+b})}
  }progress((w+1)/windows)
 }return mergeTurns(turns);
}

import {HOP,stftFrame,overlapAdd,pcmOutput,vadSpans} from './voice-dsp.js';
const shape={conv_cache:[2,1,16,16,33],tra_cache:[2,3,1,1,16],inter_cache:[2,1,33,16]};
const zeros=d=>new Float32Array(d.reduce((a,b)=>a*b,1));
export async function enhancePCM(ort,session,pcm,progress=()=>{}){
 const output=new Float32Array(pcm.length),norm=new Float32Array(pcm.length);
 const state=Object.fromEntries(Object.entries(shape).map(([k,d])=>[k,new ort.Tensor('float32',zeros(d),d)]));
 let frame=0;const frames=Math.ceil(pcm.length/HOP)+1;
 for(let start=-HOP;start<pcm.length;start+=HOP){
  const feed={mix:new ort.Tensor('float32',stftFrame(pcm,start),[1,257,1,2]),...state};
  const result=await session.run(feed);overlapAdd(result.enh.data,start,output,norm);
  for(const key of Object.keys(shape)){const next=result[key+'_out'];if(!next)throw Error('GTCRN state missing');state[key]=next}
  if(++frame%32===0||frame===frames)progress(frame/frames);
 }
 return pcmOutput(output,norm);
}
export async function detectSpeech(ort,session,pcm,progress=()=>{}){
 let state=new ort.Tensor('float32',new Float32Array(256),[2,1,128]),context=new Float32Array(64);const probabilities=[];
 const sr=new ort.Tensor('int64',BigInt64Array.from([16000n]),[]);
 for(let start=0;start<pcm.length;start+=512){const input=new Float32Array(576);input.set(context);for(let i=0;i<512&&start+i<pcm.length;i++)input[64+i]=pcm[start+i]/32768;context=input.slice(512);
  const out=await session.run({input:new ort.Tensor('float32',input,[1,576]),state,sr});if(!out.output||!out.stateN)throw Error('Silero state missing');state=out.stateN;probabilities.push(Number(out.output.data[0]));if(probabilities.length%32===0)progress(Math.min(1,(start+512)/pcm.length))
 }
 return vadSpans(probabilities,pcm.length);
}

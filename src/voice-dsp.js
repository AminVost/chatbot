export const RATE=16000,N=512,HOP=256;
const window=Float32Array.from({length:N},(_,i)=>Math.sqrt(.5-.5*Math.cos(2*Math.PI*i/N)));
export function fft(re,im,inverse=false){
 const n=re.length;if(n!==im.length||n<2||(n&(n-1)))throw Error('FFT requires power of two');
 for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}}
 for(let size=2;size<=n;size*=2){const angle=(inverse?2:-2)*Math.PI/size,cr=Math.cos(angle),ci=Math.sin(angle);for(let start=0;start<n;start+=size){let wr=1,wi=0;for(let j=0;j<size/2;j++){const a=start+j,b=a+size/2,vr=re[b]*wr-im[b]*wi,vi=re[b]*wi+im[b]*wr;re[b]=re[a]-vr;im[b]=im[a]-vi;re[a]+=vr;im[a]+=vi;const next=wr*cr-wi*ci;wi=wr*ci+wi*cr;wr=next}}}
 if(inverse)for(let i=0;i<n;i++){re[i]/=n;im[i]/=n}return re;
}
export function stftFrame(pcm,start){
 const re=new Float64Array(N),im=new Float64Array(N);for(let i=0;i<N;i++){const j=start+i;if(j>=0&&j<pcm.length)re[i]=pcm[j]/32768*window[i]}
 fft(re,im);const mix=new Float32Array(514);for(let i=0;i<=N/2;i++){mix[2*i]=re[i];mix[2*i+1]=im[i]}return mix;
}
export function overlapAdd(spectrum,start,output,norm){
 if(spectrum.length!==514)throw Error('Invalid GTCRN spectrum');
 const re=new Float64Array(N),im=new Float64Array(N);
 for(let i=0;i<=N/2;i++){const r=spectrum[2*i],v=spectrum[2*i+1];if(!Number.isFinite(r)||!Number.isFinite(v))throw Error('Invalid enhanced spectrum');re[i]=r;im[i]=v;if(i>0&&i<N/2){re[N-i]=r;im[N-i]=-v}}
 fft(re,im,true);for(let i=0;i<N;i++){const j=start+i;if(j>=0&&j<output.length){output[j]+=re[i]*window[i];norm[j]+=window[i]*window[i]}}
}
export function pcmOutput(output,norm){return Int16Array.from(output,(v,i)=>Math.round(Math.max(-1,Math.min(32767/32768,norm[i]>1e-8?v/norm[i]:0))*32768))}
export function vadSpans(probabilities,samples){
 const spans=[];let start=-1,quiet=0,peak=0;
 for(let i=0;i<probabilities.length;i++){const p=probabilities[i];if(!Number.isFinite(p))throw Error('Invalid speech probability');peak=Math.max(peak,p);if(start<0){if(p>=.5){start=i;quiet=0}}else if(p<.35){quiet++;if(quiet>=6){const end=i-quiet+1;if(end-start>=5)spans.push([start,end]);start=-1;quiet=0}}else quiet=0}
 if(start>=0&&probabilities.length-start>=5)spans.push([start,probabilities.length]);
 const merged=[];for(const [a,b] of spans){const left=Math.max(0,(a*512-1536)/RATE),right=Math.min(samples/RATE,(b*512+1536)/RATE);const prev=merged.at(-1);if(prev&&left<=prev[1])prev[1]=Math.max(prev[1],right);else merged.push([left,right])}
 return {spans:merged,peak};
}
export function monoResample(channels,inputRate,maxSeconds=90){
 if(!channels.length||!Number.isFinite(inputRate)||inputRate<8000||inputRate>192000)throw Error('Invalid audio format');
 const length=channels[0].length;if(!length||length/inputRate>maxSeconds||channels.some(x=>x.length!==length))throw Error('Audio exceeds 90 seconds');
 const n=Math.max(1,Math.floor(length*RATE/inputRate)),pcm=new Int16Array(n),step=inputRate/RATE;
 const get=i=>channels.reduce((sum,c)=>sum+c[Math.min(length-1,Math.max(0,i))],0)/channels.length;
 for(let i=0;i<n;i++){let v=0;if(step>=1){const a=i*step,b=Math.min(length,(i+1)*step);for(let j=Math.floor(a);j<Math.ceil(b);j++)v+=get(j)*Math.max(0,Math.min(j+1,b)-Math.max(j,a));v/=b-a}else{const a=i*step,j=Math.floor(a);v=get(j)*(1-a+j)+get(j+1)*(a-j)}pcm[i]=Math.round(Math.max(-1,Math.min(32767/32768,Number.isFinite(v)?v:0))*32768)}
 return pcm;
}

export const RATE=16000,MAX_SECONDS=90;
export function wavBytes(frames){
 const length=frames.reduce((n,f)=>n+f.length,0);const buffer=new ArrayBuffer(44+length*2),view=new DataView(buffer);
 const ascii=(offset,s)=>{for(let i=0;i<s.length;i++)view.setUint8(offset+i,s.charCodeAt(i))};
 ascii(0,'RIFF');view.setUint32(4,36+length*2,true);ascii(8,'WAVE');ascii(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,RATE,true);view.setUint32(28,RATE*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);ascii(36,'data');view.setUint32(40,length*2,true);
 let offset=44;for(const f of frames)for(const x of f){view.setInt16(offset,x,true);offset+=2}
 return new Uint8Array(buffer);
}
export function toBase64(bytes){let text='';for(let i=0;i<bytes.length;i+=0x4000)text+=String.fromCharCode(...bytes.subarray(i,i+0x4000));return btoa(text)}
export function joinTranscript(a,b){return [String(a||'').trim(),String(b||'').trim()].filter(Boolean).join(' ')}
export function shouldFlush(samples,silence,voiced){return samples>=RATE*5.5||(voiced&&samples>=RATE*2.0&&silence>=RATE*.55)}

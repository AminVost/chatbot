import {createHmac} from 'node:crypto';
import {requestOrigin} from './origins.js';
import {TINYASR_ID,LOMBALO_ID,isLocalASR} from './models.js';
export function signTinyASR(payload,timestamp,secret){
 return createHmac('sha256',secret).update('vost-tinyasr-v1\n'+timestamp+'\n').update(payload).digest('hex');
}
export async function transcribeTinyASR(form,language,req,signal,model=TINYASR_ID,timestamps=false){
 if(!isLocalASR(model))throw Object.assign(Error('Invalid ASR model'),{status:400});
 if(model===LOMBALO_ID)language='fa';
 const secret=process.env.NEON_AUTH_COOKIE_SECRET,origin=requestOrigin(req);
 if(!secret||!origin)throw Object.assign(Error('TinyASR unavailable'),{status:503});
 const file=form.get('file');
 const payload=JSON.stringify({file:Buffer.from(await file.arrayBuffer()).toString('base64'),language:language||'',model,timestamps:timestamps===true});
 const timestamp=String(Math.floor(Date.now()/1000));
 let r;try{r=await fetch(origin+'/api/tinyasr',{method:'POST',headers:{'Content-Type':'application/json','X-TinyASR-Time':timestamp,'X-TinyASR-Signature':signTinyASR(payload,timestamp,secret)},body:payload,redirect:'error',signal})}catch(e){throw Object.assign(Error('TinyASR connection timed out or failed'),{status:e.name==='TimeoutError'?504:502})}
 const messages={400:'Invalid audio or language',413:'TinyASR accepts audio up to 2 minutes and 3 MB',429:'TinyASR is busy; please retry',503:'TinyASR model temporarily unavailable'};
 if(!r.ok)throw Object.assign(Error(messages[r.status]||'TinyASR transcription failed'),{status:messages[r.status]?r.status:502});
 const result=await r.json();if(typeof result.text!=='string')throw Object.assign(Error('Invalid TinyASR response'),{status:502});
 if(timestamps){if(!Array.isArray(result.words)||result.words.length>3000||result.words.some(w=>typeof w.text!=='string'||!Number.isFinite(w.start)||!Number.isFinite(w.end)||w.start<0||w.end<w.start||w.end>121))throw Object.assign(Error('Invalid ASR timestamps'),{status:502});return {text:result.text,words:result.words}};
 return {text:result.text};
}

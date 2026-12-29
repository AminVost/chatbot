import {createHmac,randomUUID,timingSafeEqual} from 'node:crypto';
import {TINYASR_ID,LOMBALO_ID,isLocalASR} from './models.js';
const bad=(message,status=400)=>{throw Object.assign(Error(message),{status})};
const signature=(payload,key)=>createHmac('sha256',key).update('vost-live-asr-v1\n'+payload).digest();
export function issueLiveToken(userId,language,secret,now=Date.now(),model=TINYASR_ID){
 if(!isLocalASR(model)||!['','fa','en'].includes(language)||(model===LOMBALO_ID&&language!=='fa'))bad('Invalid dictation model');
 const payload=Buffer.from(JSON.stringify({userId,language,model,nonce:randomUUID(),exp:now+5*60_000})).toString('base64url');
 return payload+'.'+signature(payload,secret).toString('base64url');
}
export function verifyLiveToken(token,userId,secret,now=Date.now()){
 if(typeof token!=='string'||token.length>1024||!/^[-\w]+\.[-\w]+$/.test(token))bad('Invalid dictation session',401);
 const [payload,mac]=token.split('.');const received=Buffer.from(mac,'base64url'),expected=signature(payload,secret);
 if(received.length!==expected.length||!timingSafeEqual(received,expected))bad('Invalid dictation session',401);
 let session;try{session=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'))}catch{bad('Invalid dictation session',401)}
 if(session.userId!==userId||!Number.isSafeInteger(session.exp)||session.exp<=now||!['','fa','en'].includes(session.language))bad('Dictation session expired',401);
 session.model??=TINYASR_ID;
 if(!isLocalASR(session.model)||(session.model===LOMBALO_ID&&session.language!=='fa'))bad('Invalid dictation model',401);
 return session;
}
export function liveAudio(b){
 if(typeof b.final!=='boolean'||typeof b.file!=='string'||!b.file.length||b.file.length>4_000_000||b.file.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(b.file))bad('Invalid dictation audio');
 const wav=Buffer.from(b.file,'base64');
 if(wav.toString('base64')!==b.file||wav.length<46||wav.length>3_000_000)bad('Invalid dictation audio');
 if(wav.toString('ascii',0,4)!=='RIFF'||wav.readUInt32LE(4)!==wav.length-8||wav.toString('ascii',8,16)!=='WAVEfmt '||wav.readUInt32LE(16)!==16||wav.readUInt16LE(20)!==1||wav.readUInt16LE(22)!==1||wav.readUInt32LE(24)!==16000||wav.readUInt32LE(28)!==32000||wav.readUInt16LE(32)!==2||wav.readUInt16LE(34)!==16||wav.toString('ascii',36,40)!=='data'||wav.readUInt32LE(40)!==wav.length-44||(wav.length-44)%2)bad('Expected 16 kHz mono PCM WAV');
 if(wav.length-44>(b.final?90:8)*32000)bad('Dictation audio too long',413);
 const form=new FormData();form.append('file',new Blob([wav],{type:'audio/wav'}),'dictation.wav');return form;
}

// No accept attribute on the picker: iOS Files providers may report incorrect MIME/UTI.
export const AUDIO_MAX_BYTES=3_000_000;
export const AUDIO_TYPES=Object.freeze({mp3:'audio/mpeg',wav:'audio/wav',m4a:'audio/mp4',mp4:'audio/mp4',flac:'audio/flac',ogg:'audio/ogg',webm:'audio/webm',mpeg:'audio/mpeg',mpga:'audio/mpeg'});
const mimeExt={'audio/mpeg':'mp3','audio/mp3':'mp3','audio/x-mp3':'mp3','audio/mpeg3':'mp3','audio/wav':'wav','audio/x-wav':'wav','audio/wave':'wav','audio/mp4':'m4a','audio/x-m4a':'m4a','video/mp4':'mp4','audio/flac':'flac','audio/x-flac':'flac','audio/ogg':'ogg','application/ogg':'ogg','audio/webm':'webm','video/webm':'webm'};
export function audioExtension(name){const ext=typeof name==='string'?name.trim().match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase():null;return ext&&Object.hasOwn(AUDIO_TYPES,ext)?ext:null}
export function audioSelection(file){
 if(!file)return {error:'emptyAudio'};
 if(!Number.isSafeInteger(file.size)||file.size<=0)return {error:'audioEmptyFile'};
 if(file.size>AUDIO_MAX_BYTES)return {error:'audioTooLarge'};
 const name=String(file.name||'audio').trim();let ext=audioExtension(name);
 // MIME fallback only for files without an extension; never trust generic MIME or disguise an unsupported extension.
 if(!ext&&!/\.[^./\\]+$/.test(name))ext=mimeExt[String(file.type||'').toLowerCase().split(';')[0]]||null;
 if(!ext)return {error:'invalidFile'};
 const stem=(audioExtension(name)?name.slice(0,-ext.length-1):name).replace(/[^a-zA-Z0-9_-]/g,'_').slice(-85)||'audio';
 return {filename:stem+'.'+ext,type:AUDIO_TYPES[ext]};
}

import {mkdir,readFile,writeFile,mkdtemp,rm,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
const dir=resolve('public/ai-assets/advanced');await mkdir(dir,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const specs=[
 ['e5','https://huggingface.co/Xenova/multilingual-e5-small/resolve/47e7f55/onnx/model_quantized.onnx','f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193',125000000],
 ['tokenizer','https://huggingface.co/Xenova/multilingual-e5-small/resolve/main/tokenizer.json','0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39',18000000],
 ['lama','https://huggingface.co/g-ronimo/lama/resolve/8e20140/lama_512_int8.onnx','cab19978adc306622fe37ef60d4a52103b99c98141d499c2a2366a7ed1255dbe',65000000],
 ['pyannote','https://huggingface.co/onnx-community/pyannote-segmentation-3.0/resolve/3594e83c731803e489fa5af8af298db904cf8668/onnx/model.onnx','057ee564753071c0b09b5b611648b50ac188d50846bff5f01e9f7bbf1591ea25',6500000],
 ['ecapa','https://huggingface.co/Pawls2theWall/equivl-ecapa-voxceleb-onnx/resolve/dd6e443/model_fp16.onnx','c59760b0a30dd905e3757cbb9ddf5dde22f9a099dc3e74de77c263cbb202e67c',45000000]
];
let old={};try{old=JSON.parse(await readFile(join(dir,'manifest.json'),'utf8'))}catch{}
const manifest={};const CHUNK=32*1024*1024;
for(const [id,url,digest,max] of specs){
 let parts=[],size=0;const prev=old[id];let valid=prev?.sha===digest&&Array.isArray(prev.parts);
 if(valid){const h=createHash('sha256');try{for(const p of prev.parts){const b=await readFile(join(dir,p.file));if(b.length!==p.size||sha(b)!==p.sha)throw Error('part mismatch');h.update(b);size+=b.length}valid=size<=max&&h.digest('hex')===digest}catch{valid=false}}
 if(valid){manifest[id]=prev;console.log('Advanced model cached',id,size);continue}
 let bytes,error;for(let attempt=0;attempt<3;attempt++){try{const r=await fetch(url,{signal:AbortSignal.timeout(180000)});if(!r.ok||Number(r.headers.get('content-length'))>max)throw Error('Asset HTTP '+r.status);const b=Buffer.from(await r.arrayBuffer());if(b.length>max||sha(b)!==digest)throw Error('SHA256 mismatch '+id);bytes=b;break}catch(e){error=e}}
 if(!bytes)throw error;
 for(let i=0,offset=0;offset<bytes.length;i++,offset+=CHUNK){const b=bytes.subarray(offset,offset+CHUNK),file=id+'-'+digest.slice(0,12)+'-'+i+'.bin';await writeFile(join(dir,file),b);parts.push({file,size:b.length,sha:sha(b)})}
 manifest[id]={size:bytes.length,sha:digest,parts};console.log('Advanced model verified',id,bytes.length,digest);
}
await writeFile(join(dir,'manifest.json'),JSON.stringify(manifest));
const temp=await mkdtemp(join(tmpdir(),'vost-tokenizer-'));
try{const npm=process.platform==='win32'?'npm.cmd':'npm';const p=JSON.parse(execFileSync(npm,['pack','@huggingface/tokenizers@0.3.0','--ignore-scripts','--json','--pack-destination',temp],{encoding:'utf8',shell:process.platform==='win32'}))[0];execFileSync('tar',['-xzf',join(temp,p.filename),'-C',temp,'package/dist/tokenizers.mjs','package/LICENSE']);await copyFile(join(temp,'package/dist/tokenizers.mjs'),join(dir,'tokenizers-0.3.0.mjs'));await copyFile(join(temp,'package/LICENSE'),join(dir,'TOKENIZERS-LICENSE.txt'))}finally{await rm(temp,{recursive:true,force:true})}
await import('./smoke-advanced-models.mjs');

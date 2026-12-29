import {readFile} from 'node:fs/promises';import {resolve} from 'node:path';import {pathToFileURL} from 'node:url';import assert from 'node:assert/strict';import {enhancePCM,detectSpeech} from '../src/voice-inference.js';
const dir=resolve('public/ai-assets'),ort=await import(pathToFileURL(resolve(dir,'ort.wasm.min.mjs')).href);
ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;ort.env.wasm.wasmPaths=pathToFileURL(dir+'/').href;
const load=async file=>ort.InferenceSession.create(new Uint8Array(await readFile(resolve(dir,file))),{executionProviders:['wasm']});
const gt=await load('gtcrn.onnx'),vad=await load('silero-vad.onnx');
try{const pcm=Int16Array.from({length:8192},(_,i)=>Math.round(5000*Math.sin(i*.08)+1000*Math.sin(i*2.7)));const clean=await enhancePCM(ort,gt,pcm);assert.equal(clean.length,pcm.length);assert.ok(clean.some(x=>x!==0));assert.ok(clean.some((x,i)=>x!==pcm[i]));const speech=await detectSpeech(ort,vad,new Int16Array(8192));assert.ok(Number.isFinite(speech.peak));assert.equal(speech.spans.length,0);console.log('GTCRN + Silero real ONNX WASM inference smoke passed')}finally{await gt.release();await vad.release()}

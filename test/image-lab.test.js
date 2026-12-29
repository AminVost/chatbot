import test from 'node:test';
import assert from 'node:assert/strict';
import {fitSize,rgbPlanar,normalizedMask,alphaMask,tiles,pasteTile,detections} from '../src/image-lab-core.js';
test('image lab bounds image size without stretching',()=>{assert.deepEqual(fitSize(4000,2000,512),[512,256]);assert.deepEqual(fitSize(20,40,512),[20,40]);assert.throws(()=>fitSize(0,2,512))});
test('image lab planar RGB and alpha segmentation',()=>{const p=new Uint8ClampedArray([255,0,127,255,0,255,0,128]);assert.deepEqual(Array.from(rgbPlanar(p)).map(x=>Math.round(x*255)),[255,0,0,255,127,0]);const m=normalizedMask([.1,.9]);assert.deepEqual(Array.from(m),[0,255]);assert.deepEqual(Array.from(alphaMask(p,m,2,1,2,1)),[255,0,127,0,0,255,0,128])});
test('image lab tiles cover nonmultiple dimensions',()=>{const t=tiles(130,131);assert.equal(t.length,4);assert.equal(t.reduce((sum,x)=>sum+x.w*x.h,0),130*131);assert.ok(t.every(x=>x.tw<=160&&x.th<=160));const tiny=tiles(1,1)[0],out=new Uint8ClampedArray(4*4*4);pasteTile(out,4,tiny,new Float32Array(48).fill(.5));assert.deepEqual(Array.from(out.slice(0,4)),[128,128,128,255])});
test('image lab detection threshold and COCO sparse IDs',()=>{const d=detections(3,[0,0,1,1,0,0,1,1,0,0,1,1],[.9,.1,.8],[18,1,73],.45);assert.deepEqual(d.map(x=>x.label),['dog','laptop'])});

import test from 'node:test';
import assert from 'node:assert/strict';
import {modelInfo,allowed,TINYASR_ID} from '../lib/models.js';
import {signTinyASR} from '../lib/tinyasr.js';
import {createHmac} from 'node:crypto';
test('TinyASR is a dedicated speech model',()=>{const info=modelInfo(TINYASR_ID);assert.equal(info.provider,'tinyasr');assert.equal(info.kind,'stt');assert.equal(allowed(info.kind,'chat'),false);assert.equal(allowed(info.kind,'stt'),true)});
test('signed payload binds timestamp and exact body',()=>{const payload='{"file":"abc","language":"fa"}',ts='123';const sig=signTinyASR(payload,ts,'test-secret');assert.equal(sig,createHmac('sha256','test-secret').update('vost-tinyasr-v1\n123\n'+payload).digest('hex'));assert.notEqual(sig,signTinyASR(payload,'124','test-secret'));assert.notEqual(sig,signTinyASR(payload+' ',ts,'test-secret'))});

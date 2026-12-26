import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={};
runInNewContext(readFileSync(new URL('../web/voice-over.js',import.meta.url),'utf8'),{window});
const {range,allowed,limits,envelope,combine}=window.VoiceOver;
test('voice-over: project input accepts local space media without redirects or encoded traversal',()=>{
  assert.equal(allowed('/media/outputs/project/output.mp4'),true);
  for(const url of ['https://example.org/a','/media/outputs/../file','/api/assets','/media/uploads/%2e%2e/file','/media/outputs/file?q=1'])assert.equal(allowed(url),false);
});
test('voice-over: reject bad input before decoding or saving',()=>{
  assert.throws(()=>limits({size:0}));
  assert.throws(()=>limits({size:31*1048576},true));
  assert.throws(()=>limits({size:181*1048576},false));
  assert.equal(range(6,2,3),3);
  assert.equal(range(6,4,3),2);
  for(const args of [[121,1,1],[6,NaN,2],[6,6,3],[6,-2,4],[6,1,0],[6,1,123]])assert.throws(()=>range(...args));
});
test('voice-over: preserve background outside narration and enforce sample offset',()=>{
  const bg=new Float32Array(7).fill(.5),out=new Float32Array(7);
  combine(out,bg,[.5,-.5,.25],2,.5,1,null);
  assert.deepEqual([...out],[.25,.25,.75,-.25,.5,.25,.25]);
  combine(out,null,[.8,-.8,.25],5,1,2,null);
  assert.deepEqual([...out],[0,0,0,0,0,1,-1]);
});
test('voice-over: duck both channels in sync with speech and recover in a pause',()=>{
  const left=new Float32Array(48000),right=new Float32Array(48000);
  right.fill(.3,9600,19200);
  const gain=envelope([left,right]);
  assert.equal(gain[6],1);
  assert.equal(gain[13],.25);
  assert.equal(gain[49],1);
  const out=new Float32Array(48000);
  combine(out,new Float32Array(48000).fill(.5),left,0,1,1,gain);
  assert.equal(out[12480],.125);
  assert.equal(out[47999],.5);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

const context={window:{},DOMException,setTimeout};
for(const file of ['retime','tempo']){
  vm.runInNewContext(await readFile(new URL('../web/'+file+'.js',import.meta.url),'utf8'),context);
}

test('short delivery commands are local, creative briefs and quoted dialogue stay in the editor',()=>{
  const intent=context.window.XiaoduTempo.intent;
  assert.equal(intent('语速快一点，有激情！'),'punchy');
  assert.equal(intent('说话速度太慢了'),'lively');
  assert.equal(intent('再自然一点'),'natural');
  assert.equal(intent('把开头改成“说快点”，然后关门。'),'');
  assert.equal(intent('语速快一点，加个小狗'),'');
  assert.equal(intent('语速'+'没有'.repeat(37)+'写'),'');
});

test('local recut aligns both channels to the frame clock and stops on cancellation',async()=>{
  class Samples {
    constructor(options){
      Object.assign(this,options);
      this.arr=Array.from({length:this.numberOfChannels},()=>new Float32Array(this.length));
    }
    getChannelData(n){return this.arr[n];}
  }
  context.AudioBuffer=Samples;
  const source=new Samples({length:48000,numberOfChannels:2,sampleRate:48000});
  const fit=context.window.XiaoduRetime.fit;
  for(const rate of [1.08,1.16,1.25]){
    const output=await fit(source,Math.ceil(25/rate)*1920,rate);
    assert.equal(output.length,Math.ceil(25/rate)*1920);
    assert.equal(output.sampleRate,48000);
    assert.equal(output.numberOfChannels,2);
    assert.ok(output.arr.every(row=>row.every(value=>value===0)));
  }
  await assert.rejects(fit(source,48000,2),/参数/);
  await assert.rejects(fit(source,38400,1.25,AbortSignal.abort()),{name:'AbortError'});
});
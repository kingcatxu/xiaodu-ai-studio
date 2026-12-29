import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const window={};
for(const name of ['caption-lab','transcript-cut','scene-split','pause-cut','range-draft']){
  vm.runInNewContext(readFileSync(new URL('../web/'+name+'.js',import.meta.url),'utf8'),{window,File});
}
const {read,pack,match}=window.RangeDraft;
const original=new File(['test file'],'小都.mp4',{type:'video/mp4'});
const base={version:1,duration:7,time:1.25};
const captions={selected:[1],pad:'0.25',query:'两千',cues:[
  {start:0,end:450,text:'你好'}, {start:550,end:1100,text:'<两千> 公里？'}
]};
const scene={cuts:[.5,1.4,3.4],current:1,keep:[true,false,true,false],mode:'few',sound:false};
const pause={level:2,minimum:.7,keep:.3,pauses:[
  {start:0,end:.55,checked:false},{start:3.3,end:4.5,checked:true},{start:6,end:7,checked:false}
]};
const roundtrip=(kind,state)=>{
  const {data,files}=pack(kind,original,base.duration,base.time,state);
  assert.deepEqual(JSON.parse(JSON.stringify(data)),{...base,kind,...state});
  const value=read(kind,{data:JSON.parse(JSON.stringify(data)),files});
  assert.equal(value.file,original);
  assert.equal(value.time,base.time);
  return value;
};
const invalid=(kind,state)=>assert.throws(()=>read(kind,{data:{...base,kind,...state},files:[original]}));

test('transcript drafts preserve exact subtitle text, cue boundaries, selected lines and search',()=>{
  const stored=roundtrip('transcriptCut',captions);
  assert.deepEqual(Array.from(stored.selected),[1]);
  assert.equal(stored.query,'两千');
  assert.equal(stored.pad,'0.25');
  assert.equal(stored.cues[1].text,'<两千> 公里？');
  assert.equal(stored.cues[1].start,.55);
  const plan=window.TranscriptCut.plan(stored.cues,stored.selected,stored.duration,+stored.pad);
  assert.equal(plan.ranges[0].start,.45);
  assert.equal(plan.ranges[0].end,1.35);
  for(const bad of [{pad:'1'},{query:'a'.repeat(201)},{selected:[1,1]},{selected:[2]},
    {cues:[{start:5,end:2,text:'a'}]},{cues:[{start:3,end:7100,text:'a'}]},{cues:Array(501).fill(captions.cues[0])}])
    invalid('transcriptCut',{...captions,...bad});
});

test('manual scene cuts are authoritative even when the detector would find different cuts',()=>{
  const restored=roundtrip('sceneSplit',scene);
  assert.deepEqual(Array.from(restored.rows,r=>[r.start,r.end,r.keep]),[[0,.5,true],[.5,1.4,false],[1.4,3.4,true],[3.4,7,false]]);
  assert.equal(restored.current,1);
  assert.equal(restored.mode,'few');
  assert.equal(restored.sound,false);
  for(const bad of [{current:4},{sound:'false'},{keep:[true]},{cuts:[.1,.09,3]},{cuts:[.04,1,5]},{mode:'bad'}])
    invalid('sceneSplit',{...scene,...bad});
});

test('pause drafts retain the exact checked intervals and trim settings, including an empty result',()=>{
  const restored=roundtrip('pauseCut',pause);
  assert.deepEqual(Array.from(restored.rows,r=>r.position),['开头','中间','结尾']);
  assert.deepEqual(Array.from(window.PauseCut.retain(restored.rows,restored.duration),r=>[r.start,r.end]),[[0,3.3],[4.5,7]]);
  assert.equal(roundtrip('pauseCut',{...pause,pauses:[]}).rows.length,0);
  for(const bad of [{minimum:.5,keep:.6},{level:4},{pauses:[{start:0,end:2,checked:0}]},
    {pauses:pause.pauses.slice().reverse()},{pauses:[{start:3,end:8,checked:true}]}])
    invalid('pauseCut',{...pause,...bad});
});

test('a damaged, mismatched or cancelled draft cannot yield a partial recording',()=>{
  const record=pack('sceneSplit',original,7,.33,scene);
  assert.throws(()=>read('transcriptCut',record));
  for(const files of [[],[original,original],[new File([],'empty.mp4')],[{size:1}]]){
    assert.throws(()=>read('sceneSplit',{...record,files}));
  }
  for(const bad of [{version:2},{time:9},{time:-1},{duration:NaN}])invalid('sceneSplit',{...scene,...bad});
  assert.throws(()=>match(record.data,6.8),/时长/);
  assert.doesNotThrow(()=>match(record.data,7));
  assert.throws(()=>pack('sceneSplit',original,7,.33,scene,AbortSignal.abort()),{name:'AbortError'});
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const window={};
runInNewContext(readFileSync(new URL('../web/review-track.js',import.meta.url),'utf8'),{window});
const {pending,extent,clusters,transcript,match}=window.XiaoduReviewTrack;
const words=['出门前看了３遍。','钱回到了哪里？','先别急。'];
const data={
  rows:words.map((text,i)=>({speaker:['小都','李工','老板'][i],text})),
  cues:words.map((text,i)=>({start:i*2000,end:i*2000+1500,text})),
  estimated:false
};
const timed=[
  {id:'first',start:0,end:null,done:false},
  {id:'gap',start:1500,end:null,done:false},
  {id:'edge',start:1200,end:2000,done:false},
  {id:'range',start:1100,end:4300,done:false},
  {id:'late',start:6000,end:8000,done:true},
  {id:'closed',start:2000,end:5000,done:true}
];

test('review line search combines labels, timestamps, speaker and normalized dialogue',()=>{
  const {entries,source,seekable}=transcript(data,true,true);
  assert.equal(source,'字幕时间');
  assert.equal(seekable,true);
  assert.equal(match(entries,'小都 3遍')[0].i,0);
  assert.equal(match(entries,'钱 00:02 李工')[0].i,1);
  assert.equal(match(entries,'钱 老板').length,0);
  assert.equal(match(entries,'  ').length,3);
  const cut=transcript({...data,cues:[data.cues[2],data.cues[0],data.cues[1]]},true,true);
  assert.equal(match(cut.entries,'老板').length,0,'no speaker can be inferred from a non-aligned cut');
  assert.equal(match(cut.entries,'先别急')[0].i,0);
});
test('untimed text stays readable without fake timestamps and estimates are clearly indicated',()=>{
  assert.match(transcript(data,true,false).source,/估时/);
  assert.match(transcript({...data,estimated:true},true,true).source,/估时/);
  const onlyScript={...data,cues:[]};
  const offline=transcript(onlyScript,false,false);
  assert.equal(offline.entries[0].label,'第 1 句');
  assert.equal(offline.seekable,true);
  const noCues=transcript(onlyScript,true,true);
  assert.equal(noCues.seekable,false);
  assert.match(noCues.source,/仅供对照/);
  assert.equal(match(noCues.entries,'钱')[0].i,1);
});
test('pending counts respect gaps, right-open cue boundaries, ranges and resolved notes',()=>{
  assert.deepEqual([...pending(data,true,[...timed,{row:2,start:null,end:null,done:false}])],[3,1,1]);
  assert.deepEqual([...pending(data,false,[...timed,{row:2,done:false},{row:1,done:true}])],[0,0,1]);
  assert.equal(extent(data,true,null,timed),8000,'an estimated track may extend beyond the last caption');
  assert.equal(extent(data,true,6750,timed),6750,'the real video duration takes precedence');
  assert.equal(extent(data,true,9200,timed),9200);
  assert.equal(extent(data,false,null,[]),2);
});
test('nearby and simultaneous markers share a hit target while keeping every precise note',()=>{
  const items=Array.from({length:250},(_,i)=>({id:'marker'+i,start:i%20*500,done:!!(i%2)}));
  const before=JSON.stringify(items);
  for(const w of [240,320,512,1000]){
    const groups=clusters(items,true,9500,w);
    const notes=groups.flatMap(g=>g.notes);
    assert.equal(notes.length,250);
    assert.equal(new Set(notes).size,250);
    assert.ok(groups.every((g,i)=>g.x>=16&&g.x<=w-16&&(!i||g.x-groups[i-1].x>=32)));
    assert.ok(notes.every((n,i)=>!i||n.start>=notes[i-1].start));
  }
  assert.equal(JSON.stringify(items),before);
  assert.equal(clusters([{row:0,start:null}],false,0,300)[0].x,16);
  assert.equal(clusters([{start:5001}],true,5000,300).length,0);
});

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const window={},document={};
const scope=vm.createContext({window,document,TextEncoder,TextDecoder});
for(const name of ['pace-map','pace-plan','pace-paint','accent-plan','accent-fx','accent-studio','pace-studio','launchpad','transcript-cut','caption-lab']){
  vm.runInContext(readFileSync(new URL('../web/'+name+'.js',import.meta.url),'utf8'),scope,{filename:name+'.js'});
}
const {AccentStudio:ac,PaceMap:pm,PacePlan:plan}=window;
const base=pm.create(8,[{t:0,rate:2},{t:8,rate:2}]);
const style={fx:'glow',intensity:63,color:'#ffaadd',position:80,marks:[{t:6,kind:'pulse',power:45,gain:0,reason:'手动添加'}]};

test('speed and sound inspector markup have distinct ids and every effect is reachable',()=>{
  let html;
  const done=new Error('markup captured');
  document.getElementById=()=>null;
  document.createElement=()=>({setAttribute(){},set innerHTML(data){html=data;throw done;}});
  assert.throws(()=>window.PaceStudio.open({valid:()=>true,icon:()=>''}),done);
  const ids=Array.from(html.matchAll(/\sid="([^"]+)"/g),m=>m[1]);
  assert.equal(new Set(ids).size,ids.length,ids.filter((x,i)=>i!==ids.indexOf(x)).join(','));
  for(const effect of window.AccentFX.effects)assert.ok(html.includes('data-kind="'+effect.id+'"'));
  assert.ok(ids.includes('pcGain')&&ids.includes('pcFxGain')&&ids.includes('acExport'));
  assert.doesNotMatch(html,/undefined/);
});
test('source hits and companion offsets use different clocks, never snapping past clip bounds',()=>{
  const beats=[0,.5,1,3,4.5,7,8,9].map(time=>({time}));
  assert.deepEqual(ac.arrangeTimes(beats,true,.5,base),[0,1,5]);
  assert.deepEqual(ac.arrangeTimes(beats,false,.5,base),[0,.5,1,3,4.5,7]);
});
test('marker editing preserves spacing and a valid final sample',()=>{
  const marks=[{t:.2},{t:1},{t:4}];
  assert.equal(ac.adjust(marks,0,-.2,8),0);
  assert.equal(ac.adjust(marks,1,0,8),.28);
  assert.equal(ac.adjust(marks,1,5,8),3.92);
  assert.equal(ac.adjust(marks,2,8,8),7.999);
});
test('curves keep muted accents and scale times, exclude recordings and reject contradictory clocks',()=>{
  const raw=plan.pack(base,{...style,bed:{name:'私人录音'},cues:[{text:'保密内容'}],volume:21});
  assert.doesNotMatch(raw,/私人录音|保密内容|volume/);
  assert.equal(plan.read(raw,4).marks[0].t,3);
  assert.equal(plan.read(raw,4).marks[0].gain,0);
  const a=JSON.parse(raw);
  a.accents.duration=9;
  assert.throws(()=>plan.read(JSON.stringify(a),4));
  delete a.accents;
  assert.equal(plan.read(JSON.stringify(a),8).marks.length,0);
});
test('home import accepts one clip, one recording, one optional subtitle, in any order',async()=>{
  const f={name:'demo.mp4',size:55},a={name:'scene.wav',size:42},c={name:'video.srt',size:34,arrayBuffer:async()=>new TextEncoder().encode('1\n00:00:00,000 --> 00:00:01,000\n来了吗').buffer};
  for(const files of [[f,c,a],[a,c,f],[c,f,a],[a,f],[f,a]]){
    const choices=await window.LaunchPad.plan(files);
    const [,row]=choices.find(([k])=>k==='accent-studio');
    assert.equal(row.file,f);assert.equal(row.audioFile,a);assert.equal(row.subtitleFile,files.includes(c)?c:undefined);
  }
  await assert.rejects(window.LaunchPad.plan([f,{...a,size:31*1048576},c]));
  await assert.rejects(window.LaunchPad.plan([f,a,a]));
  await assert.rejects(window.LaunchPad.plan([a,c,{...f,size:241*1048576}]));
});

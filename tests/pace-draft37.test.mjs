import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {File} from 'node:buffer';
import vm from 'node:vm';
import test from 'node:test';

const window={},context=vm.createContext({window,File});
for(const f of ['pace-map','pace-plan','pace-paint','accent-plan','accent-fx','pace-draft'])
  vm.runInContext(readFileSync(new URL('../web/'+f+'.js',import.meta.url),'utf8'),context,{filename:f+'.js'});
const {PaceMap:pm,PaceDraft:draft}=window;
const recording=new File(['recording'],'讲解.wav');
const file=new File(['video'],'原片.mp4');
const plain=value=>JSON.parse(JSON.stringify(value));
function sample(){
  const map=pm.create(6,[{t:0,rate:1.3},{t:3,rate:1.1},{t:6,rate:1}]);
  const state={
    cues:[{start:0,end:2,text:'开场'},{start:4,end:6,text:'第二句'}],
    fx:'glow',intensity:48,color:'#abc123',position:68,subtitle:'pop',preset:'',
    bed:{file:recording,buffer:{secret:'decoded samples'}},original:80,volume:35,offset:.23,duck:true,
    marks:[{kind:'click',t:2,gain:37,power:61,reason:'手动添加'}]
  };
  return {map,file,state,t:3.2,tab:3,selPoint:1,line:1,zoom:2,muted:false,
    accent:{kind:'click',mixPage:true,mode:'beat',density:'low',snap:false,selected:0}};
}

test('pace drafts carry source files separately from the editable curve, captions, mix and playhead',()=>{
  const source=sample(),{data,files}=draft.pack(source);
  assert.equal(files[0],file);
  assert.equal(files[1],recording);
  assert.doesNotMatch(JSON.stringify(data),/decoded samples/);
  const restored=draft.read({data:plain(data),files});
  assert.equal(restored.file,file);
  assert.equal(restored.audio,recording);
  assert.deepEqual(plain(restored.state.points),plain(source.map.points));
  const {bed,...saved}=source.state;
  const {points,...actual}=restored.state;
  assert.deepEqual(plain(actual),saved);
  for(const key of ['t','tab','selPoint','line','zoom','muted','accent'])
    assert.deepEqual(plain(restored[key]),source[key]);
});
test('pace drafts also preserve a video without a recording, marks or subtitles',()=>{
  const source=sample();
  Object.assign(source,{tab:0,line:0,zoom:1,muted:true});
  Object.assign(source.state,{bed:null,offset:0,marks:[],cues:[],subtitle:'none'});
  const packet=draft.pack(source);
  assert.equal(packet.files.length,1);
  const restored=draft.read(packet);
  assert.equal(restored.audio,undefined);
  assert.equal(restored.muted,true);
  assert.equal(restored.state.cues.length,0);
  assert.equal(restored.state.marks.length,0);
});
test('incomplete or mismatched files and bad media metadata cannot silently change a saved cut',()=>{
  const packet=draft.pack(sample());
  for(const files of [[],[file],[recording,file],[file,new File(['short'],recording.name)],[file,{name:recording.name,size:recording.size}]])
    assert.throws(()=>draft.read({...packet,files}));
  for(const change of [
    {duration:5},{t:-1},{t:7},{tab:4},{line:2},{zoom:'2'},{selPoint:4},{plan:'{}'},
    {original:101},{offset:-1},{duck:1},{muted:0},{volume:null},{preset:'unknown'},{subtitle:'bad'},
    {accent:{...packet.data.accent,kind:'broken'}},{accent:{...packet.data.accent,selected:2}},
    {cues:[{text:'A',start:0,end:3},{text:'B',start:2,end:6}]},
    {cues:[{text:'A',start:0,end:3},{text:'B',start:4,end:6.1}]}
  ])assert.throws(()=>draft.read({...packet,data:{...packet.data,...change}}));
});

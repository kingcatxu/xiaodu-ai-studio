import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {ShotRhythm} from '../web/shot-rhythm.js';
import {CloudScriptBoard} from '../worker/script-board.js';
const window={ShotRhythm};
vm.runInNewContext(readFileSync(new URL('../web/shot-wall.js',import.meta.url),'utf8'),{window});
const wall=window.ShotWall;
const project={name:'晚饭',script:{case_drama:{roles:{ana:'店长'}}},scenes:[
  {id:'x',actor_id:'ana',text:'外面下雨了吗？',asset_id:'photo',duration:4},
  {id:'y',actor_id:'bob',text:'没听到。',duration:2},
  {id:'z',actor_id:'ana',text:'等等，再看一眼。',media_stale:true,asset_id:'photo'}
]};
const actors=[{id:'ana',name:'阿红',preview_url:'/media/seed/%E5%BA%97.webp'},
  {id:'bob',name:'Bob',preview_url:'https://example.org/b.jpg'}];
const assets=[{id:'photo',kind:'image',url:'/media/photo.jpg'}];
const seed=()=>wall.source({project,actors,assets});

test('the wall isolates a work copy and resolves only available local photos',()=>{
  const orig=structuredClone(project),next=seed();
  assert.equal(next.lines[0].picture,'/media/photo.jpg');assert.equal(next.lines[2].picture,'');
  assert.equal(next.cast.get('ana').name,'店长');assert.equal(next.cast.get('ana').photo,actors[0].preview_url);
  assert.equal(next.cast.get('bob').photo,'');
  next.lines[0].text='改过';assert.deepEqual(project,orig);
  for(const url of ['blob:test','/media/%2f/b','/media/../foo','/media/path?session=x','/media/b%2f%2e%2e/c','/media/%ZZ','//example.com/a']){
    const next=wall.source({project,actors,assets:[{...assets[0],url}]});
    assert.equal(next.lines[0].picture,'');
  }
});
test('reordering and copying work in both directions without sharing editable rows',()=>{
  const {lines}=seed();
  const a=wall.change(lines,0,'move',2);assert.equal(a.index,2);
  assert.deepEqual(Array.from(a.lines,l=>l.number),[2,3,1]);
  assert.deepEqual(wall.change(a.lines,2,'move',0).lines,lines);
  const b=wall.change(a.lines,1,'copy');assert.equal(b.index,2);
  b.lines[2].text='改过';assert.equal(a.lines[1].text,project.scenes[2].text);
  assert.deepEqual(wall.change(b.lines,2,'remove').lines,a.lines);
  for(const invalid of [-1,3,null,1.5,NaN])assert.equal(wall.change(lines,invalid,'remove'),null);
  assert.equal(wall.change(lines,0,'move',3),null);
  assert.equal(wall.change([lines[0]],0,'remove'),null);
  assert.equal(wall.change(Array(60).fill(lines[0]),5,'copy'),null);
});
test('wall direction and timing respond to changes in line order, dialogue and cast',()=>{
  const {lines}=seed();
  const plan=wall.plan(lines);
  assert.equal(plan.format,'短剧');assert.equal(plan.count,2);assert.equal(plan.cues[0].beat,'开场追问');
  assert.equal(plan.cues[1].beat,'回应');assert.equal(plan.cues[2].beat,'转折');
  assert.equal(plan.cues[1].start,plan.cues[0].duration);
  assert.ok(plan.total>plan.cues[2].start);
  assert.equal(wall.plan([lines[0]]).format,'口播');
  assert.equal(wall.plan([...lines,{actor_id:'third',text:'你好'}]).cues[2].framing,'关系中景');
  assert.ok(wall.plan([{...lines[0],text:'很长的句子'.repeat(9)}]).total>plan.cues[0].duration);
});
test('the new work receives just cast and dialogue in the requested order',()=>{
  const {lines,cast,title}=seed(),moved=wall.change(lines,0,'move',2);
  const body=wall.prepare(title,moved.lines,cast);
  const result=CloudScriptBoard.prepare({...body,request_id:'board_abcdef012345'});
  assert.equal(result.name,title);assert.equal(result.format,'短剧');
  assert.equal(result.script.body,'bob：没听到。\nana：等等，再看一眼。\nana：外面下雨了吗？');
  assert.equal(Object.keys(body).sort().join(),'format,lines,title');
  assert.ok(body.lines.every(l=>Object.keys(l).sort().join()==='actor_id,text'));
});
test('field limits and unavailable speakers are caught before submitting',()=>{
  const {lines,cast,title}=seed();
  assert.throws(()=>wall.prepare('',lines,cast),/片名/);
  assert.throws(()=>wall.prepare(title,[],cast),/镜头/);
  for(const text of [' ','短'.repeat(121),'话术\n镜头','www.example.com','https://example.org'])assert.throws(()=>wall.prepare(title,[{actor_id:'ana',text}],cast),/第 1 镜/);
  assert.throws(()=>wall.prepare(title,[{actor_id:'missing',text:'再看看'}],cast),/演员/);
  assert.throws(()=>wall.prepare(title,Array(11).fill(lines[0]),cast),/10 镜/);
  assert.throws(()=>wall.prepare(title,Array(60).fill({...lines[0],text:'话'.repeat(110)}),cast),/6000/);
  const ids=new Map(Array.from({length:7},(_,i)=>['role'+i,{}]));
  assert.throws(()=>wall.prepare(title,[...ids.keys()].map(actor_id=>({actor_id,text:'早安'})),ids),/6 位/);
});

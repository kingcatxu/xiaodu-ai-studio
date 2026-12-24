import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={};
runInNewContext(readFileSync(new URL('../web/paper-cut.js',import.meta.url),'utf8'),{window});
const {source,editor,sheet,subtitles}=window.XiaoduPaperCut;
const actors=[{id:'speaker',name:'老周',preview_url:'/media/seed/%E5%91%A8.webp'}];
const scenes=[{id:'s1',actor_id:'speaker',duration:1.2,text:'这是谁留的？'},{id:'s2',text:'小霞。',duration:2}];
const video={id:'footage',url:'/media/uploads/shot.mp4',kind:'video',has_audio:true};
const clips=[
  {id:'b',track:'video',start:3,duration:1.8,in:3.2,scene_id:'s2',asset_id:video.id,volume:1,native_audio:true},
  {id:'a',track:'video',start:0,duration:1.2,trim_start:1.4,scene_id:'s1',asset_id:video.id,volume:0},
  {id:'removed',track:'video',enabled:false,start:5,duration:1,scene_id:'s2',asset_id:video.id}
];
const assets=[video];
const project={id:'p',revision:4,scenes,clips,script:{title:'九号餐桌',case_drama:{roles:{speaker:'店长'}}}};
const output={project_id:'p',status:'completed',result:{output_revision:4,video_url:'/media/outputs/movie.mp4'}};
const build=(p={},other={})=>source({project:{...project,...p},actors,assets,...other});
test('paper cut keeps existing timeline order, trims, roles, native audio and disabled clips',()=>{
  const data=build();
  assert.equal(data.rows.length,2);
  assert.equal(data.rows[0].offset,1.4);
  assert.equal(data.rows[0].sound,false);
  assert.equal(data.rows[0].speaker,'店长');
  assert.equal(data.rows[0].image,actors[0].preview_url);
  assert.equal(data.rows[1].offset,3.2);
  assert.equal(data.rows[1].sound,true);
  assert.equal(data.total,3);
});
test('exact current render takes precedence, mismatches use local available sources only',()=>{
  const first=build({},{output});
  assert.equal(first.rows[1].url,output.result.video_url);
  assert.equal(first.rows[1].offset,3);
  assert.equal(editor(first).snapshot().segments[1].source,'output');
  for(const wrong of [{project_id:'other'},{status:'running'},{result:{...output.result,stale:true}},{result:{...output.result,output_revision:3}}]){
    const input=build({},{output:{...output,...wrong}});
    assert.equal(input.rows[1].url,video.url);
    assert.equal(input.old,true);
    assert.equal(editor(input).snapshot().segments[0].source,'timeline');
  }
});
test('history tracks destination independently of source and does not mutate any live data',()=>{
  const before=structuredClone({project,actors,assets}),data=build(),edit=editor(data);
  assert.equal(edit.change('up',0),false);
  assert.ok(edit.change('down',0));
  assert.ok(edit.change('head-in',1));
  assert.ok(edit.change('tail-in',1));
  const snap=edit.snapshot();
  assert.equal(snap.segments[0].sceneId,'s2');
  assert.equal(snap.segments[0].clipId,'b');
  assert.equal(snap.segments[0].start,3.2);
  assert.equal(snap.segments[0].duration,1.4);
  assert.equal(snap.kept[0].offset,3.4);
  assert.equal(snap.kept[1].dest,1.4);
  assert.ok(edit.change('keep',1));
  assert.equal(edit.snapshot().duration,1.2);
  edit.change('undo');
  assert.equal(edit.snapshot().duration,2.6);
  edit.change('redo');
  assert.equal(edit.snapshot().duration,1.2);
  edit.change('reset');
  assert.ok(!edit.snapshot().canRedo);
  assert.equal(edit.snapshot().duration,3);
  assert.deepEqual(before,{project,actors,assets});
});
test('retimed SRT and edit sheet exclude discarded speech, private URLs, and unused media',()=>{
  const data=build(),edit=editor(data);
  edit.change('keep',0);
  const snap=edit.snapshot();
  assert.equal(subtitles(snap),'1\r\n00:00:00,000 --> 00:00:01,800\r\n小霞。\r\n');
  const json=sheet(data,snap);
  assert.doesNotMatch(json,/media|mp4|这是谁留的|店长/);
  assert.equal(JSON.parse(json).segments[0].start,3);
  assert.equal(JSON.parse(json).segments[0].destination,0);
});
test('whole HappyWan clips use cumulative boundaries, and a trimmed replacement cannot impersonate them',()=>{
  const settings={happywan_output_asset_id:video.id};
  const full={...clips[1],duration:3.2,trim_start:0};
  const data=build({clips:[full],settings});
  assert.equal(data.estimated,true);
  assert.equal(data.rows[1].offset,1.2);
  assert.equal(data.rows[1].url,video.url);
  assert.equal(data.rows[1].clipId,'a');
  for(const newClip of [{trim_start:.3},{duration:4.5},{stale:true}]){
    assert.ok(!editor(build({clips:[{...full,...newClip}],settings})).snapshot().exportable);
  }
});
test('script only entries remain usable for card rehearsal and JSON, never MP4',()=>{
  const data=build({scenes:[],clips:[],script:{body:'周叔：这是谁留的？\n14:05 把钥匙给了小霞。'}},{output});
  assert.equal(data.rows[0].speaker,'周叔');
  assert.equal(data.rows[1].line,'14:05 把钥匙给了小霞。');
  const edit=editor(data);
  assert.ok(!edit.snapshot().exportable);
  edit.change('none');assert.equal(edit.snapshot().duration,0);
  edit.change('all');assert.equal(edit.snapshot().duration,data.total);
});
test('unavailable and stale shots require deselection before export',()=>{
  const edit=editor(build({scenes:[{...scenes[0],media_stale:true},scenes[1]]}));
  assert.equal(edit.snapshot().exportable,false);
  edit.change('keep',0);
  assert.equal(edit.snapshot().exportable,true);
  for(const url of ['/media/uploads/../a','/media/outputs/%2e%2e/p','https://evil.invalid/','/media/other/test.mp4','/media/uploads/%252e']){
    const data=build({},{assets:[{...video,url}]});
    assert.equal(data.rows[0].url,'');
  }
});
test('sub-second trim protects at least 200 ms and undo never creates negative durations',()=>{
  const edit=editor(build());
  assert.equal(edit.change('head-out',0),false);
  for(let i=0;i<10;i++)edit.change('tail-in',0);
  assert.equal(edit.snapshot().kept[0].duration,.2);
  edit.change('undo');assert.equal(edit.snapshot().kept[0].duration,.4);
});
test('a tab remembers only timing and indices for its own revision, and reset removes the stored cut',()=>{
  const store=new Map();
  window.sessionStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
  const a=editor(build(),'accountA');
  a.change('up',1);a.change('keep',0);a.change('head-in',1);
  assert.ok(a.snapshot().saved);
  assert.doesNotMatch(store.get('accountA'),/九号|小霞|speaker|video|media|footage/);
  assert.equal(editor(build(),'accountB').snapshot().duration,3);
  assert.equal(editor(build({revision:5}),'accountA').snapshot().duration,3);
  assert.equal(editor(build({clips:clips.slice(0,1)}),'accountA').snapshot().duration,1.8);
  const restored=editor(build(),'accountA');
  assert.equal(restored.snapshot().duration,1.6);
  assert.equal(restored.snapshot().rows[0].head,.2);
  const state=JSON.parse(store.get('accountA'));
  for(const malformed of [null,[[0,true,0,0],[0,false,0,0]],[[0,true,0,0],[1,true,2,0]],[[1,true,0,0],[0,{},0,0]]]){
    store.set('accountA',JSON.stringify({...state,items:malformed}));
    assert.equal(editor(build(),'accountA').snapshot().saved,false);
  }
  restored.change('reset');
  assert.equal(store.size,0);
  restored.change('undo');
  assert.equal(editor(build(),'accountA').snapshot().duration,1.6);
  restored.change('redo');assert.equal(store.size,0);
  delete window.sessionStorage;
  const ephemeral=editor(build(),'noStorage');
  ephemeral.change('up',1);
  assert.equal(ephemeral.snapshot().saved,false);
  assert.equal(ephemeral.snapshot().rows[0].index,1);
});

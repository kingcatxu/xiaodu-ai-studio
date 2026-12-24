import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const scripts=['paper-cut','local-cut'].map(name=>readFileSync(new URL('../web/'+name+'.js',import.meta.url),'utf8'));
function load(globals={}){
  const window={};
  runInNewContext(scripts.join('\n'),{window,...globals});
  return window;
}
const {XiaoduPaperCut:paper,XiaoduLocalCut:{build}}=load();
function fixture(){
  return {
    project:{
      id:'p',revision:7,width:1280,height:720,fps:24,script:{title:'雨夜/面馆'},
      settings:{brand_mark:true,auto_caption:true},
      scenes:[{id:'a',text:'面好了。',duration:3},{id:'b',text:'给我的？',duration:4}],
      clips:[
        {id:'first',track:'video',scene_id:'a',asset_id:'camera',start:0,duration:3,trim_start:1},
        {id:'last',track:'video',scene_id:'b',asset_id:'camera',start:4,duration:4,in:8,native_audio:true,volume:.75},
        {id:'early',track:'audio',asset_id:'voice',start:1,duration:4.5,trim_start:2,volume:.5},
        {id:'late',track:'audio',asset_id:'voice',start:6,duration:2,in:9},
        {id:'muted',track:'audio',asset_id:'unavailable',start:0,duration:8,volume:0},
        {id:'disabled',track:'audio',asset_id:'unavailable',start:0,duration:8,enabled:false}
      ]
    },
    assets:[
      {id:'camera',kind:'video',url:'/media/uploads/shot.mp4'},
      {id:'voice',kind:'audio',url:'/media/outputs/voice.wav'},
      {id:'unused',kind:'video',url:'/media/uploads/unused.mp4'}
    ],
    output:{project_id:'p',status:'completed',result:{output_revision:7,video_url:'/media/outputs/film.mp4',duration:8}}
  };
}
const film={source:'output',sceneId:'a',start:0,duration:3};
const shot={...film,source:'timeline',clipId:'first'};

function legacy(){
  const input=fixture();
  Object.assign(input.output,{kind:'render'});
  Object.assign(input.output.result,{presentation_version:3,duration:7});
  Object.assign(input.assets[0],{has_audio:true,duration:12,pipeline_audio:'native_happywan'});
  input.project.clips.splice(2,2);
  input.project.clips[1].start=3;
  return input;
}

test('a legacy render with intact native originals is cut from those originals without reusing old overlays',()=>{
  for(const presentation_version of [1,2,3,undefined]){
    const input=legacy();
    input.output.result.presentation_version=presentation_version;
    const before=structuredClone(input),data=paper.source(input),edit=paper.editor(data);
    assert.equal(data.legacyOutput,true);
    assert.equal(data.film,false);
    assert.ok(data.rows.every(row=>row.url===input.assets[0].url&&row.sound));
    edit.change('up',1);edit.change('head-in',1);
    const choice=edit.snapshot();
    assert.ok(choice.exportable);
    assert.ok(choice.segments.every(s=>s.source==='timeline'));
    const cut=build(input,choice.segments);
    assert.deepEqual(Array.from(cut.assets,a=>a.url),[input.assets[0].url]);
    assert.deepEqual(Array.from(cut.project.clips,c=>[c.scene_id,c.start,c.in,c.duration,c.volume]),[
      ['b',0,8.2,3.8,.75],['a',3.8,1,3,1]
    ]);
    assert.deepEqual(input,before);
  }
});

test('a legacy render with one continuous matching take keeps its source audio and scene boundaries',()=>{
  const input=legacy();
  input.project.settings.happywan_output_asset_id='camera';
  input.project.clips=[{...input.project.clips[0],duration:7,trim_start:0}];
  const data=paper.source(input);
  assert.equal(data.film,false);
  assert.equal(data.estimated,true);
  const cut=build(input,paper.editor(data).snapshot().segments);
  assert.deepEqual(Array.from(cut.project.clips,c=>[c.start,c.in,c.duration,c.volume]),[[0,0,3,1],[3,3,4,1]]);
});

test('a current clean render or a timeline with unverified sound or timing keeps the matched film',()=>{
  for(const change of [
    i=>i.output.result.presentation_version=4,
    i=>i.output.result.duration=6.1,
    i=>i.project.clips[0].volume=0,
    i=>i.project.clips[1].start=3.1,
    i=>i.project.clips[1].in=9,
    i=>i.project.clips.push({id:'voice',track:'audio',asset_id:'voice',start:0,duration:7}),
    i=>i.assets[0].has_audio=false,
    i=>delete i.assets[0].has_audio,
    i=>i.assets[0].pipeline_audio='separate_fixed_voice',
    i=>i.assets[0].origin='browser-export',
    i=>i.assets[0].deleted_at=1,
    i=>i.assets[0].url='https://example.test/unknown',
    i=>i.assets=[]
  ]){
    const input=legacy();change(input);
    const data=paper.source(input);
    assert.equal(data.film,true,String(change));
    assert.equal(data.legacyOutput,input.output.result.presentation_version<4);
    assert.ok(data.rows.every(row=>row.url===input.output.result.video_url));
  }
});

test('current film is cut in dialogue order with its own sound and no added layers',()=>{
  const input=fixture(),before=structuredClone(input);
  const edit=paper.editor(paper.source(input));
  edit.change('up',1);
  edit.change('head-in',1);
  edit.change('tail-in',0);
  const choice=edit.snapshot(),segments=structuredClone(choice.segments);
  assert.ok(choice.exportable);
  const cut=build(input,choice.segments);
  assert.deepEqual(Array.from(cut.assets,a=>a.url),[input.output.result.video_url]);
  assert.deepEqual(Array.from(cut.project.clips,c=>[c.track,c.scene_id,c.asset_id,c.start,c.in,c.duration,c.native_audio,c.volume]),[
    ['video','b','cut-final',0,4.2,3.8,true,1],['video','a','cut-final',3.8,0,2.8,true,1]
  ]);
  const {width,height,fps,scenes,settings}=cut.project;
  assert.deepEqual([width,height,fps,scenes.length,settings.auto_caption,settings.brand_mark,settings.effects_style],
    [1280,720,24,0,false,false,'off']);
  assert.deepEqual(input,before);
  assert.deepEqual(structuredClone(choice.segments),segments);
});

test('an old, incomplete, foreign or unavailable film cannot replace the current edit',()=>{
  for(const update of [{project_id:'other'},{status:'running'},{result:{stale:true}},
    {result:{output_revision:6}},{result:{output_revision:undefined}},
    {result:{video_url:'https://invalid.example/film.mp4'}},{result:{video_url:'/media/uploads/../other'}}]){
    const input=fixture();
    input.output={...input.output,...update,result:{...input.output.result,...update.result}};
    assert.throws(()=>build(input,[film]),/成片和当前稿不一致/);
  }
  assert.throws(()=>build({...fixture(),output:null},[film]),/成片和当前稿不一致/);
});

test('selection must be one source with known scenes and finite times in range',()=>{
  const input=fixture();
  for(const choice of [[],Array(601).fill(film),[film,shot],[shot,film],[{...film,sceneId:'removed'}],
    [{...film,start:NaN}],[{...film,start:-1}],[{...film,duration:Infinity}],[{...film,duration:0}],
    [{...film,start:6}],[{...film,duration:601}]]){
    assert.throws(()=>build(input,choice),/镜头|时间|素材|范围/);
  }
});

test('timeline clips preserve trim offsets, split overlapping dialogue and ignore muted or inactive audio',()=>{
  const input=fixture(),before=structuredClone(input);
  const choice=[{...shot,sceneId:'b',clipId:'last',start:5,duration:2},{...shot,start:.5,duration:2}];
  const {project,assets}=build(input,choice);
  assert.deepEqual(Array.from(assets,a=>a.id),['camera','voice']);
  assert.deepEqual(Array.from(project.clips,c=>[c.asset_id,c.start,c.in,c.duration,c.volume??1]),[
    ['camera',0,9,2,.75],['voice',0,6,.5,.5],['voice',1,9,1,1],
    ['camera',2,1.5,2,0],['voice',2.5,2,1.5,.5]
  ]);
  assert.equal(new Set(project.clips.map(c=>c.id)).size,5);
  assert.deepEqual(input,before);
});

test('a single HappyWan video can cover later scenes when their times match the whole clip',()=>{
  const input=fixture();
  delete input.output;
  input.project.settings.happywan_output_asset_id='camera';
  input.assets[0].pipeline_audio='native_happywan';
  input.project.clips=[{id:'whole',track:'video',asset_id:'camera',scene_id:'a',start:2,duration:7}];
  const edit=paper.editor(paper.source(input));
  edit.change('keep',0);
  const {segments,exportable}=edit.snapshot();
  assert.ok(exportable);
  const [only]=build(input,segments).project.clips;
  assert.deepEqual([only.scene_id,only.start,only.in,only.duration,only.volume],['b',0,3,4,1]);
  delete input.project.settings.happywan_output_asset_id;
  assert.throws(()=>build(input,segments),/没有匹配的视频/);
});

test('mismatched, missing or stale footage and narration block timeline exports',()=>{
  for(const change of [{clipId:'last'},{sceneId:'b'},{start:1}]){
    assert.throws(()=>build(fixture(),[{...shot,...change}]),/没有匹配的视频/);
  }
  for(const alter of [
    i=>i.project.scenes[0].media_stale=true,
    i=>i.project.clips[0].stale=true,
    i=>i.project.clips[0].enabled=false,
    i=>i.project.clips[0].in=-1,
    i=>i.assets[0].kind='image',
    i=>i.assets[0].url='',
    i=>i.project.clips[2].stale=true,
    i=>i.assets.splice(1,1)
  ]){
    const input=fixture();
    alter(input);
    assert.throws(()=>build(input,[shot]),/素材|视频|配音/);
  }
});

function browser(){
  const calls=[],clicks=[],revoked=[];
  const window=load({
    document:{body:{append(){}},createElement:()=>({click(){clicks.push([this.href,this.download]);},remove(){}})},
    URL:{createObjectURL:()=> 'blob:cut',revokeObjectURL:url=>revoked.push(url)},
    setTimeout:fn=>fn()
  });
  window.CloudExport={frameSupport:()=>true,record:async(snap,opts)=>{
    calls.push({snap,opts});
    return {blob:{size:128},container:'mp4'};
  }};
  return {calls,clicks,revoked,engine:window.CloudExport,download:window.XiaoduLocalCut.download};
}

test('download passes a local frame job to the exporter and releases its temporary URL',async()=>{
  const {download,calls,clicks,revoked}=browser(),progress=[],signal=new AbortController().signal;
  await download(fixture(),{segments:[film],signal,onProgress:event=>progress.push(event.progress)},()=>true);
  assert.equal(calls.length,1);
  const [{snap,opts}]=calls;
  assert.equal(opts.signal,signal);
  assert.deepEqual([opts.engine,opts.localCut,snap.project.clips.length],['frame',true,1]);
  assert.deepEqual(clicks,[['blob:cut','雨夜 面馆-粗剪.mp4']]);
  assert.deepEqual(revoked,['blob:cut']);
  assert.deepEqual(progress,[100]);
});

test('aborted, superseded and unsupported downloads stop before encoding',async()=>{
  const {download,engine,calls,clicks}=browser(),input=fixture(),opts={segments:[film]};
  await assert.rejects(download(input,{...opts,signal:AbortSignal.abort()},()=>true),/作品有更新/);
  await assert.rejects(download(input,opts,()=>false),/作品有更新/);
  engine.frameSupport=()=>false;
  await assert.rejects(download(input,opts,()=>true),/浏览器/);
  assert.equal(calls.length,0);
  assert.equal(clicks.length,0);
});

test('late cancellation, a changed project, invalid bytes or a non-MP4 result cannot start a download',async()=>{
  const {download,engine,clicks}=browser(),input=fixture(),controller=new AbortController();
  const opts={segments:[film],signal:controller.signal};
  let current=true;
  engine.record=async()=>{current=false;return {blob:{size:1},container:'mp4'};};
  await assert.rejects(download(input,opts,()=>current),/导出已停止/);
  for(const result of [{blob:{size:0},container:'mp4'},{blob:{size:1},container:'webm'}]){
    engine.record=async()=>result;
    await assert.rejects(download(input,opts,()=>true),/有效的 MP4/);
  }
  engine.record=async()=>{controller.abort();return {blob:{size:1},container:'mp4'};};
  await assert.rejects(download(input,opts,()=>true),/导出已停止/);
  assert.equal(clicks.length,0);
});

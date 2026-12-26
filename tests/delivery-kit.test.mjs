import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {makeZip} from '../web/douyin-data.js';
import {harness} from './creative-ui-harness.mjs';

const source=readFileSync(new URL('../web/delivery-kit.js',import.meta.url),'utf8');
const window={};runInNewContext(source,{window});
const kit=window.XiaoduDeliveryKit;
const actors=[{id:'a',name:'林青（主持人）',voice:{private:'local-a'}},{id:'owner',name:'店主',active_visual_version_id:'owner_noir_v8'}];
const scenes=[
  {id:'first',actor_id:'owner',text:'这花多少钱？',duration:1.557},
  {id:'hold',text:'',duration:1},
  {id:'second',actor_id:'a',text:'等一下，我看一眼。',duration:2.4}
];
const base={id:'p',name:'花店',revision:5,script:{title:'买一束花',summary:'花店里来了一位客人。',notes:'private draft'},scenes};
const output={project_id:'p',result:{output_revision:5,douyin_draft:{description:'一束花。'}}};
const video=(scene_id,start,duration)=>({track:'video',scene_id,start,duration});
const subtitle=(text,start,duration,extra={})=>({track:'text',text,start,duration,...extra});
const build=(p={},extra={})=>kit.prepare({project:{...base,...p},actors,...extra});
const read=data=>Object.fromEntries(kit.files(data,data.publication));

test('a local bundle keeps silent time, speaker roles and only the requested public text',()=>{
  const project=structuredClone(base);
  project.script.case_drama={roles:{a:'店员'}};
  const before=structuredClone(project),data=build(project,{output,assets:[{url:'/media/private.jpg'}]});
  assert.deepEqual(project,before);
  assert.equal(data.estimated,true);
  const files=read(data);
  assert.equal(files['字幕_估时待校准.srt'],'\ufeff1\r\n00:00:00,000 --> 00:00:01,557\r\n这花多少钱？\r\n\r\n2\r\n00:00:02,557 --> 00:00:04,957\r\n等一下，我看一眼。\r\n');
  assert.equal(files['分角色台词.txt'],'\ufeff老板：这花多少钱？\r\n店员：等一下，我看一眼。');
  assert.equal(files['纯台词.txt'],'\ufeff这花多少钱？\r\n等一下，我看一眼。');
  assert.equal(files['发布文案.txt'],'\ufeff买一束花\r\n\r\n花店里来了一位客人。');
  assert.doesNotMatch(JSON.stringify(files),/private|local-a|小都|https:|\/media/);
  const archive=makeZip(Object.entries(files));
  assert.equal(archive[0],80);assert.equal(archive[1],75);
  assert.equal(new DataView(archive.buffer).getUint16(archive.length-12,true),4);
});

test('the current edit uses the subtitle track in timeline order and ignores hidden captions',()=>{
  const clips=[subtitle('后一行',4.75,1.25),subtitle('前一行',.3,1.57),subtitle('删掉了',3,1,{enabled:false})];
  const data=build({clips},{output});
  assert.equal(data.estimated,false);
  assert.equal(read(data)['字幕.srt'],'\ufeff1\r\n00:00:00,300 --> 00:00:01,870\r\n前一行\r\n\r\n2\r\n00:00:04,750 --> 00:00:06,000\r\n后一行\r\n');
  const stale=build({clips,script:{}},{output:{...output,result:{...output.result,stale:true}}});
  assert.equal(stale.estimated,true);assert.match(stale.warning,/旧版/);
  assert.equal(stale.publication,'花店');
  assert.equal(build({script:{}},{output}).publication,'花店\n\n一束花。');
});

test('HappyWan disabled estimates preserve split timing and cannot become aligned via a flag change',()=>{
  const clips=[video('first',0,4.9),subtitle('整段',2.25,2.65,{timing_source:'script_estimate',enabled:false,scene_id:'second'})];
  const data=build({clips,settings:{happywan_output_asset_id:'one'}},{output});
  assert.equal(data.cues[0].start,2250);
  assert.equal(data.cues[0].end,4900);
  assert.equal(data.estimated,true);
  clips[1].enabled=true;
  assert.equal(build({clips},{output}).estimated,true);
  const noCaptions=build({clips:clips.slice(0,1),settings:{happywan_output_asset_id:'one'}});
  assert.equal(noCaptions.cues.length,2);
});

test('editable camera timeline preserves gaps, cuts, repeats and disabled video rows',()=>{
  const clips=[video('second',10,1.5),video('second',4,2),{...video('first',0,1),enabled:false},
    subtitle('屏蔽的镜头',0,1,{timing_source:'script_estimate',enabled:false,scene_id:'first'})];
  const data=build({clips});
  assert.equal(data.source,'按剪辑估时');
  assert.deepEqual(Array.from(data.cues,c=>[c.start,c.end]),[[4000,6000],[10000,11500]]);
  assert.doesNotMatch(read(data)['字幕_估时待校准.srt'],/屏蔽|多少钱/);
  assert.equal(build({clips},{timelineReady:false}).source,'按分镜估时');
});

test('without scene times no timestamps are invented, and a script can be copied on its own',()=>{
  const data=build({scenes:[scenes[0],{text:'时长未知'}]});
  assert.equal(data.cues.length,0);assert.match(data.note,/缺少时长/);
  assert.equal(Object.keys(read(data)).length,3);
  const script={body:'a：我问：几点了？\nowner：12:30。',hook:'我问：几点了？',cta:'12:30。'};
  const lines=read(build({scenes:[],script}));
  assert.equal(lines['纯台词.txt'],'\ufeff我问：几点了？\r\n12:30。');
  assert.equal(lines['分角色台词.txt'],'\ufeff林青：我问：几点了？\r\n老板：12:30。');
  assert.deepEqual(Object.keys(read(kit.prepare())),[]);
});

test('filenames and caption markup cannot create extra files, tags or timestamps',()=>{
  const data=build({script:{title:'../xx\\xx:*?"<script>|'},scenes:[{text:'<i>说句话</i>\n\n2\n -->  \n',duration:1}]});
  assert.doesNotMatch(data.filename,/[<>\\/:"*?|]|\.\./);
  const file=read(data)['字幕_估时待校准.srt'];
  assert.equal(file.match(/-->/g).length,1);assert.doesNotMatch(file,/<i>/);
  const hour=build({clips:[subtitle('过了一小时',3599.999,1.001)]});
  assert.match(read(hour)['字幕_估时待校准.srt'],/00:59:59,999 --> 01:00:01,000/);
});

test('the dialog escapes content, supports keyboard tabs, local copy edits and close without fetching',()=>{
  const h=harness();h.box.window.removeEventListener=()=>{};h.run(source);
  const project={...base,script:{title:'</p><script>doBad()</script>'}};
  const before=structuredClone(project);
  const ui=h.box.window.XiaoduDeliveryKit;
  ui.open({project,actors});
  const body=h.box.document.body;
  const dialog=body.querySelector('dialog.xd-delivery'),$=s=>dialog.querySelector(s);
  const trigger=(el,event,options={})=>h.events.get(el.key+':'+event)({target:el,stopPropagation(){},preventDefault(){},...options});
  assert.ok(dialog.open);
  assert.equal($('script'),null);
  assert.equal($('.dk-name').textContent,project.script.title);
  trigger(dialog,'keydown',{key:'End',target:$('#dk-captions')});
  assert.equal($('#dk-copy').getAttribute('aria-selected'),'true');
  $('textarea').value='手写的简介';trigger($('textarea'),'input');
  trigger($('#dk-script'),'click');
  $('select').value='林青';trigger($('select'),'change');
  assert.equal($('textarea').value,'等一下，我看一眼。');
  trigger($('#dk-copy'),'click');
  assert.equal($('textarea').value,'手写的简介');
  trigger(dialog,'keydown',{key:'Escape'});
  assert.equal(body.querySelector('.xd-delivery'),null);
  assert.deepEqual(project,before);
  assert.equal(h.requests.length,0);
});

test('empty drafts disable transfers and a blocked clipboard falls back to selectable SRT',async()=>{
  const h=harness();h.box.window.removeEventListener=()=>{};h.run(source);
  const ui=h.box.window.XiaoduDeliveryKit;
  const $=s=>h.box.document.body.querySelector(s);
  ui.open();
  for(const s of ['.dk-download','.dk-clipboard','.dk-zip'])assert.equal($(s).disabled,true);
  ui.open({project:base,actors});
  assert.equal($('.dk-clipboard').disabled,false);
  await h.events.get($('.dk-clipboard').key+':click')();
  assert.equal($('.dk-text').hidden,false);
  assert.match($('.dk-text').value,/00:00:01,557/);
  assert.equal($('.dk-text').selectionEnd,$('.dk-text').value.length);
  ui.close();
  assert.equal(h.requests.length,0);
});

test('calibrated sidecar subtitles keep their original split cues when the film has no overlay',()=>{
  const manual={timing_source:'manual',enabled:false,scene_id:'first'};
  const clips=[video('first',0,3),subtitle('前半句',.25,1,manual),subtitle('后半句',1.25,1.45,manual)];
  const current={...output,result:{...output.result,downloads:[{name:'校准.srt'}]}};
  const data=build({clips},{output:current});
  assert.equal(data.estimated,false);
  assert.deepEqual(Array.from(data.cues,c=>[c.start,c.end]),[[250,1250],[1250,2700]]);
  assert.equal(build({clips},{output}).estimated,true);
  current.result.stale=true;
  assert.equal(build({clips},{output:current}).estimated,true);
});

test('publication copy survives reopening only in the same live project and revision',()=>{
  const h=harness();h.box.window.removeEventListener=()=>{};h.run(source);
  const ui=h.box.window.XiaoduDeliveryKit;
  const project=structuredClone(base);
  const $=s=>h.box.document.body.querySelector(s);
  ui.open({project,actors});
  h.events.get($('#dk-copy').key+':click')();
  $('.dk-text').value='刚刚改的文案';
  h.events.get($('.dk-text').key+':input')();
  ui.close();ui.open({project,actors});
  assert.equal($('.dk-text').value,'刚刚改的文案');
  ui.close();ui.open({project:structuredClone(project),actors});
  assert.equal($('#dk-captions').getAttribute('aria-selected'),'true');
  ui.close();project.revision++;ui.open({project,actors});
  assert.equal($('#dk-captions').getAttribute('aria-selected'),'true');
  ui.close();
});

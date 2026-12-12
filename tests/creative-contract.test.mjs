import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudCreative} from '../worker/creative.js';
import {CloudJobs} from '../worker/jobs.js';

const actor=(id,name)=>({id,name,look:'已确认形象',voice:{provider:'doubao',voiceId:`voice_${id}`,model:'test-voice-model',label:'原音色',speed:1,volume:1,pitch:0,locked:true}});
function fixture(){
  const actors=[actor('xiaodu','小都'),actor('owner','店主')];
  const scenes=[['s1',4],['s2',6],['s3',3]].map(([id,duration],index)=>({id,title:`镜头${index+1}`,actor_id:'xiaodu',visible_actor_ids:['xiaodu'],text:`这是一段完整的讲述${index+1}。`,duration,planned_duration:duration,direction:{line:index+1,actor_id:'xiaodu',visible_actor_ids:['xiaodu'],setting:'工作室',action:'自然讲述',camera:'稳定半身',scene_cut:false},asset_id:`asset_${id}`,video_asset_id:`asset_${id}`,generated_video:true,media_stale:false,takes:[{id:`take_${id}`,asset_id:`asset_${id}`}] }));
  const clips=[];let cursor=0;
  for(const scene of scenes){clips.push({id:`video_${scene.id}`,scene_id:scene.id,track:'video',asset_id:scene.asset_id,start:cursor,duration:scene.duration,trim_start:0,volume:1,native_audio:true,enabled:true});clips.push({id:`caption_${scene.id}`,scene_id:scene.id,track:'text',text:scene.text,start:cursor,duration:scene.duration,y:0,enabled:true});cursor+=scene.duration;}
  const project={id:'test_creative',revision:8,name:'问清服务范围',format:'口播',width:1080,height:1920,fps:25,settings:{creator_mode:'simple',story_workflow_version:2,production_brief:'服务范围讲清楚',planned_duration:30,auto_caption:true,subtitle_size:40,subtitle_y:0,brand_mark:true,brand_ai_label:false},script:{title:'问清服务范围',body:scenes.map(s=>'小都：'+s.text).join('\n'),hook:'',cta:'',casting:{actor_ids:['xiaodu'],reasons:[]},scene_directions:scenes.map(s=>structuredClone(s.direction))},scenes,clips};
  return {project,context:{actors,assets:scenes.map(s=>({id:s.asset_id,kind:'video',duration:s.duration})),versions:[]}};
}
const answer=(operations,next_action=null,intent='edit')=>({assistant_note:'按本次要求处理。',body:'修改结果会保留在当前作品。',intent,operations,next_action});
const apply=(f,operations,message='请按要求修改。',extra={})=>CloudCreative.apply(f.project,answer(operations),{user_message:message,...extra},f.context);

test('selected scene edits preserve every unrelated shot and clip without rewriting the spoken script',()=>{
  const f=fixture(),before=structuredClone(f.project),result=apply(f,[{type:'scene',id:'s2',values:{visible_actor_ids:['xiaodu','owner'],blocking:'小都在左，店主在右，两人同框',interaction:'店主递来报价单',scene_cut:false}}],'第二个镜头让小都和店主一起出现。',{target:{type:'scene',id:'s2'}});
  assert.deepEqual(f.project,before,'Applying a plan must not mutate the input snapshot');
  assert.equal(result.project_patch.script.body,before.script.body);
  assert.deepEqual(result.project_patch.scenes[0],before.scenes[0]);
  assert.deepEqual(result.project_patch.scenes[2],before.scenes[2]);
  assert.equal(result.project_patch.clips,undefined,'Unchanged timeline is not replaced');
  assert.deepEqual(result.project_patch.scenes[1].visible_actor_ids,['xiaodu','owner']);
  assert.deepEqual(result.project_patch.script.scene_directions[1].visible_actor_ids,['xiaodu','owner']);
  assert.equal(result.next_action,null,'Changing a plan alone does not charge for video generation');
});

test('wrong scene targets, unknown characters, string booleans and provider settings fail atomically',()=>{
  const f=fixture(),before=structuredClone(f.project);
  const cases=[
    [{type:'scene',id:'s1',values:{action:'抬手'}}],
    [{type:'scene',id:'s2',values:{visible_actor_ids:['xiaodu','invented_actor']}}],
    [{type:'scene',id:'s2',values:{scene_cut:'false'}}],
    [{type:'settings',values:{subtitle_size:30}},{type:'settings',values:{api_key:'not-an-allowed-parameter'}}]
  ];
  for(const operations of cases){assert.throws(()=>apply(f,operations,'只改第二个镜头',{target:{type:'scene',id:'s2'}}));assert.deepEqual(f.project,before);}
});

test('an explicit read-only discussion discards model edits and follow-up generation',()=>{
  const f=fixture(),result=CloudCreative.apply(f.project,answer([{type:'settings',values:{subtitle_size:20}}],{type:'video'},'edit'),{user_message:'先讨论，不要改任何东西。为什么这样开头？'},f.context);
  assert.equal(result.project_patch,undefined);assert.equal(result.next_action,null);assert.deepEqual(result.changes,[]);
});

test('a scoped prohibition against rewriting still permits the requested subtitle edit',()=>{
  const f=fixture(),result=apply(f,[{type:'settings',values:{subtitle_size:28,subtitle_y:80}}],'不要改文案，把字幕调小一点，往下放。');
  assert.equal(result.project_patch?.settings.subtitle_size,28);
  assert.equal(result.project_patch?.settings.subtitle_y,80);
  assert.equal(result.project_patch.script,undefined);
  assert.equal(result.next_action,null);
});

test('a prohibition against generation does not discard a non-generative edit',()=>{
  const f=fixture(),result=CloudCreative.apply(f.project,answer([{type:'settings',values:{subtitle_size:28}}],{type:'video'},'edit'),{user_message:'先不生成视频，只把字幕调小。'},f.context);
  assert.equal(result.project_patch?.settings.subtitle_size,28);
  assert.equal(result.next_action,null);
});

test('voice changes remain scoped to the project and reach the actor used for synthesis',()=>{
  const f=fixture(),actors=structuredClone(f.context.actors),result=apply(f,[{type:'voice',actor_id:'xiaodu',values:{speed:.85,pitch:1}}],'小都说慢一点，声音稍微明亮些。'),next={...f.project,...result.project_patch};
  const effective=CloudCreative.actorFor(next,f.context.actors[0]);
  assert.equal(effective.voice.speed,.85);assert.equal(effective.voice.pitch,1);assert.equal(effective.voice.voiceId,'voice_xiaodu');
  assert.deepEqual(f.context.actors,actors,'A per-project request never mutates the locked global host');
  assert.deepEqual(CloudCreative.actorFor(next,f.context.actors[1]),actors[1]);
  assert.equal(result.project_patch.script,undefined);
});

test('shortening one clip ripples later scenes and clips so no accidental black gap remains',()=>{
  const f=fixture(),result=apply(f,[{type:'clip',id:'video_s1',values:{duration:3}}],'第一段尾部剪掉一秒，后面接上。'),clips=result.project_patch.clips;
  assert.equal(clips.find(c=>c.id==='video_s1').duration,3);
  assert.equal(clips.find(c=>c.id==='video_s2').start,3);
  assert.equal(clips.find(c=>c.id==='caption_s2').start,3);
  assert.equal(clips.find(c=>c.id==='video_s3').start,9);
  assert.ok(clips.find(c=>c.id==='caption_s1').duration<=3,'The affected caption cannot extend into the next scene');
  assert.equal(result.project_patch.script,undefined);
});

test('removing a video segment closes its interval and removes the matching subtitle interval',()=>{
  const f=fixture(),assets=structuredClone(f.context.assets),result=apply(f,[{type:'clip',id:'video_s2',values:{enabled:false}}],'删掉中间这个片段，后面接上。'),clips=result.project_patch.clips;
  assert.ok(!clips.some(c=>c.id==='video_s2'&&c.enabled!==false));
  assert.ok(!clips.some(c=>c.id==='caption_s2'&&c.enabled!==false));
  assert.equal(clips.find(c=>c.id==='video_s3').start,4);
  assert.equal(clips.find(c=>c.id==='caption_s3').start,4);
  assert.equal(Math.max(...clips.filter(c=>c.enabled!==false).map(c=>c.start+c.duration)),7);
  assert.deepEqual(f.context.assets,assets,'Removing a timeline interval does not delete a source asset');
  assert.equal(result.project_patch.script,undefined);
  const after={...structuredClone(f.project),...structuredClone(result.project_patch)};
  CloudJobs.assembleShots(after,f.context,new Set(['s1']));
  assert.ok(!after.clips.some(c=>c.track==='video'&&c.scene_id==='s2'&&c.enabled!==false),'Regenerating another scene must not silently reinsert a removed segment');
});

test('reordering a scene with split video clips preserves each source trim and spacing',()=>{
  const f=fixture(),index=f.project.clips.findIndex(c=>c.id==='video_s2');
  f.project.clips.splice(index,1,{...f.project.clips[index],id:'video_s2a',duration:2},{...f.project.clips[index],id:'video_s2b',start:6,duration:4,trim_start:2});
  const result=apply(f,[{type:'reorder',scene_ids:['s2','s1','s3']}],'第二个镜头放到最前面。'),clips=result.project_patch.clips;
  assert.equal(clips.find(c=>c.id==='video_s2a').start,0);
  assert.equal(clips.find(c=>c.id==='video_s2b').start,2);
  assert.equal(clips.find(c=>c.id==='video_s2b').trim_start,2);
  assert.equal(clips.find(c=>c.id==='video_s1').start,6);
  assert.equal(clips.find(c=>c.id==='video_s3').start,10);
  const orderedScenes=result.project_patch.scenes||f.project.scenes;
  const script=result.project_patch.script||f.project.script;
  assert.deepEqual(script.body.split('\n').map(line=>line.replace(/^小都：/,'')),orderedScenes.map(scene=>scene.text),'The spoken plan must remain aligned with the saved scene order');
});

test('subtitle style changes reach existing caption clips but leave native video and audio untouched',()=>{
  const f=fixture(),oldMedia=f.project.clips.filter(c=>c.track!=='text'),result=apply(f,[{type:'settings',values:{subtitle_size:26,subtitle_y:90,subtitle_color:'#DDEEFF'}}],'字幕小一点、放低一点，用淡蓝色。');
  assert.equal(result.project_patch.script,undefined);assert.equal(result.project_patch.scenes,undefined);
  assert.deepEqual(result.project_patch.clips.filter(c=>c.track!=='text'),oldMedia);
  for(const clip of result.project_patch.clips.filter(c=>c.track==='text')){assert.equal(clip.font_size,26);assert.equal(clip.y,90);assert.equal(clip.color,'#DDEEFF');}
});

test('restore refers only to actual versions of this project and never edits the version snapshot',()=>{
  const f=fixture(),snapshot=structuredClone(f.project);snapshot.name='上一个好版本';snapshot.script.body='小都：先问清服务，再比较价格。';f.context.versions=[{id:'old_7',project_id:f.project.id,project_revision:7,snapshot}];
  const before=structuredClone(f.context.versions),result=apply(f,[{type:'restore',version_id:'old_7'}],'恢复上一版。');
  assert.equal(result.project_patch.name,snapshot.name);assert.equal(result.project_patch.script.body,snapshot.script.body);
  assert.deepEqual(f.context.versions,before);assert.equal(result.project_patch.id,undefined);assert.equal(result.project_patch.revision,undefined);
  assert.throws(()=>apply(f,[{type:'restore',version_id:'unknown'}]));
});

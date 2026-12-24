import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudProductionReview as Review} from '../worker/production-review.js';
import {CloudWorkflow} from '../worker/workflow.js';

function fixture(){
  const project={id:'film',revision:4,name:'柜台背面的留货单',format:'情景剧',width:1080,height:1920,fps:25,settings:{story_workflow_version:2,auto_caption:false,brand_mark:true,narrative_style:'grounded'},script:{body:'店主：这单不是退了吗？\n小都：背面写着替你留到明天。',story_design:{hook:'退掉的单为何留货？',payoff:'把单据压回原处。'}},scenes:[0,1].map(i=>({id:'scene'+i,title:'镜头'+i,actor_id:i?'xiaodu':'owner',text:i?'背面写着替你留到明天。':'这单不是退了吗？',visible_actor_ids:['owner','xiaodu'],duration:4,planned_duration:4,generated_video:true,video_asset_id:'video'+i,asset_id:'video'+i,direction:{blocking:'隔柜台相对',interaction:'递单并看向对方'}})),clips:[0,1].map(i=>({id:'clip'+i,track:'video',asset_id:'video'+i,scene_id:'scene'+i,start:4*i,duration:4,trim_start:0,native_audio:true,volume:1,enabled:true}))};
  const assets=[0,1].map(i=>({id:'video'+i,kind:'video',duration:4,has_audio:true,pipeline_audio:'native_happywan'}));
  return {project,assets};
}
const finding=(report,code)=>report.findings.find(item=>item.code===code);
const issueRaw={stage:'edit',clip_id:'clip0',severity:'must_fix',message:'第一句结束后留半秒反应。',time_seconds:2};

test('delivery report checks an actual complete timeline without mutating creative inputs',async()=>{
  const {project,assets}=fixture(),before=structuredClone(project),report=await Review.report(project,{assets});
  assert.equal(report.ready_for_final,true);assert.equal(report.assets_checked,true);assert.equal(report.video_duration_seconds,8);assert.equal(report.summary.blocking,0);assert.equal(report.forecast,false);assert.deepEqual(project,before);
});

test('delivery findings locate missing, placeholder and stale footage',async()=>{
  const {project,assets}=fixture();assets[0].kind='image';project.scenes[1].media_stale=true;
  let report=await Review.report(project,{assets});
  assert.equal(finding(report,'DELIVERY_PLACEHOLDER').clip_id,'clip0');assert.equal(finding(report,'DELIVERY_PLACEHOLDER').stage,'generate');assert.equal(finding(report,'DELIVERY_STALE_SHOT').scene_id,'scene1');assert.equal(report.ready_for_final,false);
  report=await Review.report(project,{assets:assets.slice(1)});assert.equal(finding(report,'DELIVERY_MISSING_MEDIA').time_seconds,0);
});

test('source trim overruns block final approval while frame-sized rounding is tolerated',async()=>{
  const {project,assets}=fixture();project.clips[0].trim_start=.03;
  assert.equal(finding(await Review.report(project,{assets}),'DELIVERY_SOURCE_OVERRUN'),undefined);
  project.clips[0].trim_start=.4;
  const report=await Review.report(project,{assets});assert.equal(finding(report,'DELIVERY_SOURCE_OVERRUN').clip_id,'clip0');assert.equal(report.ready_for_final,false);
});

test('picture gaps and overlaps are reviewable choices rather than false hard failures',async()=>{
  const {project,assets}=fixture();project.clips[1].start=5;
  let report=await Review.report(project,{assets});assert.equal(finding(report,'DELIVERY_PICTURE_GAP').time_seconds,4);assert.equal(finding(report,'DELIVERY_PICTURE_GAP').level,'warning');assert.equal(report.ready_for_final,true);
  project.clips[1].start=3;
  report=await Review.report(project,{assets});assert.equal(finding(report,'DELIVERY_PICTURE_OVERLAP').clip_id,'clip1');assert.equal(report.ready_for_final,true);
});

test('caption boundaries block final approval but overlaps and estimated timings stay explicit warnings',async()=>{
  const {project,assets}=fixture();project.settings.auto_caption=true;
  project.clips.push({id:'caption0',track:'text',text:'先别急着收起来',start:0,duration:3,timing_source:'script_estimate'},
    {id:'caption1',track:'text',text:'请看背面',start:2,duration:2},{id:'caption2',track:'text',text:'留到明天',start:7,duration:2});
  const report=await Review.report(project,{assets});
  assert.equal(finding(report,'DELIVERY_CAPTION_OUTSIDE').clip_id,'caption2');assert.equal(finding(report,'DELIVERY_CAPTION_OUTSIDE').level,'error');assert.equal(finding(report,'DELIVERY_CAPTION_OVERLAP').level,'warning');assert.equal(finding(report,'DELIVERY_CAPTION_ESTIMATED').clip_id,'caption0');
  project.settings.auto_caption=false;assert.equal(finding(await Review.report(project,{assets}),'DELIVERY_CAPTION_OUTSIDE'),undefined);
});

test('silent footage and an extended audio tail remain honest warnings',async()=>{
  const {project,assets}=fixture();project.clips.forEach(clip=>clip.volume=0);
  let report=await Review.report(project,{assets});assert.equal(finding(report,'DELIVERY_NO_AUDIBLE_MEDIA').level,'warning');assert.equal(report.ready_for_final,true);
  assets.push({id:'music',kind:'audio',duration:10});project.clips.push({id:'musicclip',track:'audio',asset_id:'music',start:0,duration:10,volume:1});
  report=await Review.report(project,{assets});assert.equal(finding(report,'DELIVERY_PICTURE_TAIL').time_seconds,8);assert.equal(finding(report,'DELIVERY_NO_AUDIBLE_MEDIA'),undefined);
});

test('disabled clips and unknown asset metadata are not presented as checked footage',async()=>{
  const {project}=fixture();project.clips.push({id:'off',track:'video',asset_id:'missing',start:50,duration:4,enabled:false});
  const report=await Review.report(project);assert.equal(report.assets_checked,false);assert.equal(report.duration_seconds,8);assert.equal(finding(report,'DELIVERY_MISSING_MEDIA'),undefined);
});

test('new notes validate project ownership, timeline position and explicit editable fields',async()=>{
  const {project}=fixture();
  for(const change of [{stage:'unknown'},{severity:'error'},{scene_id:'another-project'},{clip_id:'missing'},{time_seconds:9},{time_seconds:'2'},{time_seconds:-1},{message:''},{message:'x'.repeat(2001)},{status:'resolved'},{clip_id:'clip1',time_seconds:2},{clip_id:'clip0',scene_id:'scene1'}]){
    assert.throws(()=>Review.validateIssue({...issueRaw,...change},project),error=>error.status===400,JSON.stringify(change));
  }
  const issue=await Review.createIssue({...issueRaw,message:'  第一句留出停顿。  '},project,{id:'issue0',now:'2026-12-12T04:00:00Z'});
  assert.equal(issue.scene_id,'scene0');assert.equal(issue.status,'open');assert.equal(issue.message,'第一句留出停顿。');assert.equal(issue.project_revision,4);assert.equal(issue._anchor_signature.length,64);
});

test('unresolved must-fix notes block confirmation without changing the project or its review signatures',async()=>{
  const {project,assets}=fixture(),before=structuredClone(project),signature=await CloudWorkflow.fingerprint(project,'storyboard');
  const issue=await Review.createIssue(issueRaw,project,{id:'issue0'});
  const report=await Review.report(project,{assets,issues:[issue]});assert.equal(report.summary.open_must_fix,1);assert.equal(report.ready_for_final,false);assert.equal(finding(report,'DELIVERY_ISSUE_OPEN').issue_id,'issue0');
  assert.deepEqual(project,before);assert.equal(await CloudWorkflow.fingerprint(project,'storyboard'),signature);
});

test('resolution requires an explanation and public projection never leaks signatures or arbitrary fields',async()=>{
  const {project,assets}=fixture(),issue=await Review.createIssue(issueRaw,project,{id:'issue0'});
  await assert.rejects(Review.transitionIssue(issue,'resolve',{},project),error=>error.status===400);
  const resolved=await Review.transitionIssue(issue,'resolve',{resolution:'已将下一镜延后，保留人物反应。'},project,{now:'2026-12-12T04:10:00Z'});
  assert.equal(resolved.status,'resolved');assert.equal(issue.status,'open');
  const [publicIssue]=await Review.projectIssues(project,[{...resolved,_draft:{secret:'private'},token:'private'}]);
  assert.equal(publicIssue.display_status,'resolved');assert.equal(publicIssue._resolved_signature,undefined);assert.equal(publicIssue._draft,undefined);assert.equal(publicIssue.token,undefined);
  assert.equal((await Review.report(project,{assets,issues:[resolved]})).ready_for_final,true);
});

test('resolved clip notes reopen only for related content and can be explicitly reopened',async()=>{
  const {project}=fixture(),issue=await Review.createIssue(issueRaw,project,{id:'issue0'}),resolved=await Review.transitionIssue(issue,'resolve',{resolution:'已看片核对。'},project);
  project.revision++;project.settings.theme='light';project.scenes[1].text='另一镜修改台词。';project.clips[1].volume=.4;
  assert.equal((await Review.projectIssues(project,[resolved]))[0].display_status,'resolved');
  project.clips[0].trim_start=.2;
  assert.equal((await Review.projectIssues(project,[resolved]))[0].display_status,'needs_recheck');
  const reopened=await Review.transitionIssue(resolved,'reopen',{},project);assert.equal(reopened.status,'open');assert.equal(reopened._resolved_signature,undefined);assert.equal(reopened.resolution,'已看片核对。');
});

test('shot-specific dialogue feedback is not invalidated by other dialogue edits',async()=>{
  const {project}=fixture(),issue=await Review.createIssue({stage:'script',scene_id:'scene0',severity:'must_fix',message:'第一句需要更自然。'},project,{id:'scriptnote'}),resolved=await Review.transitionIssue(issue,'resolve',{resolution:'已改为口语。'},project);
  project.scenes[1].text='修改另一句。';project.script.body+='新的第二句';assert.equal((await Review.projectIssues(project,[resolved]))[0].display_status,'resolved');
  project.scenes[0].text='这一句又变了。';assert.equal((await Review.projectIssues(project,[resolved]))[0].display_status,'needs_recheck');
});

test('scoped story and shot notes follow the current linked beat rather than an old direction snapshot',async()=>{
  for(const stage of ['script','storyboard','generate']){
    const {project}=fixture();project.scenes.forEach((scene,index)=>{scene.direction.line=index+1;});
    project.script.story_design.beats=[{line:1,role:'hook',action:'店主停住收单的手',change:'退单和留货不一致',because:''},{line:2,role:'payoff',action:'把纸条贴回箱子',change:'继续兑现留货承诺',because:'纸条写好留到明天'}];
    project.scenes[0].direction.story_beat=structuredClone(project.script.story_design.beats[0]);
    const issue=await Review.createIssue({stage,scene_id:'scene0',severity:'must_fix',message:'开头要让收单的手停住。'},project,{id:'livebeat_'+stage}),resolved=await Review.transitionIssue(issue,'resolve',{resolution:'已核对开头动作。'},project);
    project.script.story_design.beats[1].action='把另一箱货推回架上';
    assert.equal((await Review.projectIssues(project,[resolved]))[0].display_status,'resolved',stage+' ignores other scene beats');
    project.script.story_design.beats[0].action='店主把纸条揉成一团';
    assert.equal((await Review.projectIssues(project,[resolved]))[0].display_status,'needs_recheck',stage+' must track the current mapped action');
    project.script.story_design.beats[0].action='店主停住收单的手';
    assert.equal((await Review.projectIssues(project,[resolved]))[0].display_status,'resolved');
    project.script.story_design.beats.shift();
    assert.equal((await Review.projectIssues(project,[resolved]))[0].display_status,'needs_recheck',stage+' must notice a removed mapped beat');
  }
});

test('legacy scene-local notes stay local when no beat is linked to that scene',async()=>{
  const {project}=fixture();project.scenes[0].direction.line=1;
  const issue=await Review.createIssue({stage:'script',scene_id:'scene0',severity:'must_fix',message:'对白短一点。'},project,{id:'legacybeat'}),resolved=await Review.transitionIssue(issue,'resolve',{resolution:'已校准对白。'},project);
  project.script.story_design.beats=[{line:2,role:'payoff',action:'放回箱子',change:'兑现留货',because:'先前答应过'}];
  assert.equal((await Review.projectIssues(project,[resolved]))[0].display_status,'resolved');
  project.script.story_design.beats.push({line:1,role:'hook',action:'店主压住纸条',change:'阻止撤货',because:''});
  assert.equal((await Review.projectIssues(project,[resolved]))[0].display_status,'needs_recheck');
});

test('removed anchors remain visible and require an explicit resolution',async()=>{
  const {project,assets}=fixture(),issue=await Review.createIssue(issueRaw,project,{id:'issue0'}),resolved=await Review.transitionIssue(issue,'resolve',{resolution:'已改。'},project);
  project.clips.shift();project.scenes.shift();
  let [shown]=await Review.projectIssues(project,[resolved]);assert.equal(shown.anchor_missing,true);assert.equal(shown.display_status,'needs_recheck');
  const fixed=await Review.transitionIssue(resolved,'resolve',{resolution:'这段内容已从本片移除。'},project);[shown]=await Review.projectIssues(project,[fixed]);assert.equal(shown.display_status,'resolved');assert.equal(shown.anchor_missing,true);
  assert.equal((await Review.report(project,{assets,issues:[fixed]})).summary.open_must_fix,0);
});

test('new editorial brief changes the story confirmation but an absent brief preserves old input shape',async()=>{
  const {project}=fixture(),legacy=await CloudWorkflow.fingerprint(project,'script');
  project.settings.editorial_brief=undefined;assert.equal(await CloudWorkflow.fingerprint(project,'script'),legacy);
  project.settings.editorial_brief={audience:'小店店主',viewer_need:'留货承诺怎么兑现'};assert.notEqual(await CloudWorkflow.fingerprint(project,'script'),legacy);
});

test('local presentation notes ignore other shots effects but recheck shared overlays and matching captions',async()=>{
  const {project}=fixture();project.settings.auto_caption=true;project.settings.effects_brief='首镜留一个停顿';project.settings.effects_plan={scenes:[{scene_id:'scene0',effects:[{type:'flash',explicit:true}]},{scene_id:'scene1',effects:[]}]};
  const issue=await Review.createIssue({stage:'final',clip_id:'clip1',severity:'must_fix',message:'结尾署名不要挡住表情。'},project,{id:'localoverlay'}),resolved=await Review.transitionIssue(issue,'resolve',{resolution:'已核对。'},project);
  project.settings.effects_brief='首镜去掉停顿';project.settings.effects_plan.scenes[0].effects=[];
  assert.equal((await Review.projectIssues(project,[resolved]))[0].display_status,'resolved');
  project.clips.push({id:'caption0',track:'text',text:'只在第一镜',start:0,duration:2});assert.equal((await Review.projectIssues(project,[resolved]))[0].display_status,'resolved');
  project.clips.push({id:'caption1',track:'text',text:'覆盖了第二镜',start:5,duration:2});assert.equal((await Review.projectIssues(project,[resolved]))[0].display_status,'needs_recheck');
  project.clips.pop();project.settings.brand_mark=false;assert.equal((await Review.projectIssues(project,[resolved]))[0].display_status,'resolved');
  project.settings.auto_caption=false;assert.equal((await Review.projectIssues(project,[resolved]))[0].display_status,'needs_recheck');
});

test('malformed stored notes fail explicitly rather than claiming an empty review',async()=>{
  const {project}=fixture();
  await assert.rejects(Review.projectIssues(project,[null]),error=>error.status===400);
  await assert.rejects(Review.report(project,{issues:{}}),error=>error.status===400);
});

test('scene-local final notes track overlapping external audio and cross-scene captions, but ignore disabled additions',async()=>{
  const {project}=fixture();project.settings.auto_caption=true;
  const issue=await Review.createIssue({stage:'final',scene_id:'scene1',severity:'must_fix',message:'最后一句不能被配乐盖住。'},project,{id:'scenesound'}),resolved=await Review.transitionIssue(issue,'resolve',{resolution:'已完整试听并核对。'},project);
  project.clips.push({id:'music',track:'audio',asset_id:'music',start:5,duration:2,volume:0});
  assert.equal((await Review.projectIssues(project,[resolved]))[0].display_status,'resolved');
  project.clips.at(-1).volume=.5;
  assert.equal((await Review.projectIssues(project,[resolved]))[0].display_status,'needs_recheck');
  project.clips.pop();project.clips.push({id:'crosscaption',track:'text',scene_id:'scene0',text:'上一镜字幕延伸到本镜',start:3,duration:2,enabled:false});
  assert.equal((await Review.projectIssues(project,[resolved]))[0].display_status,'resolved');
  project.clips.at(-1).enabled=true;
  assert.equal((await Review.projectIssues(project,[resolved]))[0].display_status,'needs_recheck');
});

test('caption checks do not silently mark timing quality as verified after manual correction',async()=>{
  const {project,assets}=fixture();project.settings.auto_caption=true;
  project.clips.push({id:'fast-caption',track:'text',scene_id:'scene1',text:'这句字幕内容很长，需要认真核对实际观看时能不能来得及阅读。',start:4,duration:.5,timing_source:'manual'});
  const report=await Review.report(project,{assets});
  assert.equal(finding(report,'DELIVERY_CAPTION_ESTIMATED'),undefined);assert.equal(finding(report,'DELIVERY_CAPTION_DENSE').level,'warning');assert.equal(report.forecast,false);assert.match(report.note,/仍需实际看片/);
});

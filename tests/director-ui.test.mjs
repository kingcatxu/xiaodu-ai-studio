import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../web/app.js',import.meta.url),'utf8').replace('applyIcons();initEvents();boot().then(()=>{setInterval(poll,2000);});','');
function harness(){
  const nodes=new Map();
  function node(key){if(nodes.has(key))return nodes.get(key);const n={innerHTML:'',textContent:'',dataset:{},style:{},open:false,paused:true,readyState:0,classList:{toggle(){}},setAttribute(){},getAttribute(){return null;},removeAttribute(){},querySelector:s=>node(key+s),querySelectorAll:()=>[],append(){},prepend(){},scrollIntoView(){},focus(){},addEventListener(){},pause(){},showModal(){this.open=true;},close(){this.open=false;}};nodes.set(key,n);return n;}
  const box={console,crypto:globalThis.crypto,URL,Blob,AbortController,DOMException,Date,setTimeout:()=>0,clearTimeout(){},setInterval(){},document:{activeElement:null,body:{dataset:{theme:'dark'}},querySelector:node,querySelectorAll:()=>[],addEventListener(){},createElement:node},window:{addEventListener(){},CloudExport:{support:()=>({ok:true,engine:'frame',container:'mp4'})}},localStorage:{getItem(){return null;},setItem(){}}};
  vm.createContext(box);vm.runInContext(source,box);vm.runInContext(`
    state.view='create';
    state.advancedEditor=true;state.project={id:'director',name:'饭票 <script>unsafe</script>',format:'漫剧',revision:7,width:1080,height:1920,fps:25,settings:{video_engine:'happywan',happywan_mode:'audio_track',story_workflow_version:2,planned_duration:30,opening_strategy:'auto',ending_strategy:'payoff',narrative_style:'grounded',auto_caption:true},script:{body:'小都：先把饭票收起来。\\n店主：我不是为了这顿饭。',story_design:{hook:'一张饭票留下来的原因',setup:'饭票日期',payoff:'相互照顾'}},scenes:[{id:'s1',actor_id:'xiaodu',text:'先把饭票收起来。',duration:4,visible_actor_ids:['xiaodu','owner'],direction:{visible_actor_ids:['xiaodu','owner'],blocking:'两人隔桌相对',interaction:'店主推回饭票',shot_size:'双人中景'},asset_id:'v1',video_asset_id:'v1',media_stale:false},{id:'s2',actor_id:'owner',text:'我不是为了这顿饭。',duration:5,visible_actor_ids:['owner','xiaodu'],direction:{visible_actor_ids:['owner','xiaodu']},asset_id:'v2',video_asset_id:'v2',media_stale:false}],clips:[{id:'c1',track:'video',scene_id:'s1',asset_id:'v1',start:0,duration:4,trim_start:0,volume:1,native_audio:true},{id:'c2',track:'video',scene_id:'s2',asset_id:'v2',start:4,duration:5,trim_start:0,volume:1,native_audio:true},{id:'t1',track:'text',scene_id:'s1',start:0,duration:4,text:'先把饭票收起来。',enabled:true},{id:'t2',track:'text',scene_id:'s2',start:4,duration:5,text:'我不是为了这顿饭。',enabled:true}],workflow:{stages:{script:{status:'approved'},storyboard:{status:'approved'},final:{status:'approved'}},quality:{findings:[{level:'warning',message:'需要核对动机',scene_id:'s1',evidence:'<img onerror=evil>'}]}}};
    state.actors=[{id:'xiaodu',name:'小都',role:'顾问',portrait_url:'/media/x.png',voice:{}},{id:'owner',name:'店主',role:'店主',portrait_url:'/media/o.png',voice:{}}];state.assets=[{id:'v1',kind:'video',url:'/media/v1.mp4',duration:10},{id:'v2',kind:'video',url:'/media/v2.mp4',duration:8}];state.projects=[state.project];state.capabilities={llm:{configured:true},tts:{configured:true},happywan:{configured:true}};
    queueSave=()=>{};toast=()=>{};renderEditor=()=>{};updateDraftNotice=()=>{};
  `,box);
  return {run:code=>vm.runInContext(code,box),plain:code=>JSON.parse(JSON.stringify(vm.runInContext(code,box))),box,nodes};
}

test('a late project load cannot replace the more recently selected work',async()=>{
  const h=harness();
  h.run(`
    globalThis.loads={};globalThis.savedProject=clone(state.project);
    api=path=>new Promise(resolve=>loads[path]=resolve);
    globalThis.oldLoad=boot('old-work',{preserveTheme:true});
    globalThis.newLoad=boot('new-work',{preserveTheme:true});
    loads['/bootstrap?project_id=new-work']({project:{...savedProject,id:'new-work'},projects:[],jobs:[],settings:{}});
  `);
  await h.run('newLoad');
  assert.equal(h.run('state.project.id'),'new-work');
  h.run(`loads['/bootstrap?project_id=old-work']({project:{...savedProject,id:'old-work'},projects:[],jobs:[],settings:{}})`);
  await h.run('oldLoad');
  assert.equal(h.run('state.project.id'),'new-work');
});

test('declining project switch preserves an unsaved actor form and restores the selected work',async()=>{
  const h=harness();
  h.run(`state.view='create';state.dialogDirty=true;state.dialogView='actor';globalThis.reads=0;api=async()=>{reads++;throw new Error('must not load');};confirmAction=async()=>false;`);
  await h.run(`selectProject('another-work')`);
  assert.equal(h.run('reads'),0);
  assert.equal(h.run('state.dialogDirty'),true);
  assert.equal(h.run('state.dialogView'),'actor');
  assert.equal(h.run('state.project.id'),'director');
  assert.equal(h.run('state.view'),'create');
});

test('rapid stage navigation after a pending save opens only the latest requested stage',async()=>{
  const h=harness();
  h.run(`
    globalThis.navigationRenders=[];renderCreatePage=()=>navigationRenders.push(state.step);
    globalThis.pendingSave=new Promise(resolve=>globalThis.finishSave=resolve);saveNow=()=>pendingSave;
    globalThis.firstStage=openStage('storyboard');globalThis.lastStage=openStage('edit');finishSave();
  `);
  await h.run('Promise.all([firstStage,lastStage])');
  assert.equal(h.run('state.step'),'edit');
  assert.deepEqual(h.plain('navigationRenders'),['edit']);
  assert.equal(h.nodes.get('#pageScroll').scrollTop,0);
});

test('director UI exposes six editable stages, adaptive packaging and explicit cast/blocking',()=>{
  const h=harness();assert.equal(h.run('canEditCurrent()'),true);assert.equal(h.run('directorStages.length'),6);assert.equal(h.run('dialogueBudget().budget'),105);
  for(const step of ['topic','dialogue','storyboard','generate','edit','finish']){h.run(`state.step='${step}';renderCreatePage()`);const html=h.nodes.get('#pageContent').innerHTML;assert(html.length>200);assert(!html.includes('<script>unsafe</script>'));assert(!html.includes('<img onerror=evil>'));assert(!html.includes('NaN'));}
  const board=h.run('renderDirectorStoryboard()');assert(board.includes('2 人同框'));assert(board.includes('data-scene-field="blocking"'));assert(board.includes('data-visible-actor="owner"'));assert(board.includes('两人隔桌相对'));
  const brief=h.run('renderDirectorTopic()');assert(brief.includes('叙事风格'));assert(brief.includes('value="cold_open"'));assert(brief.includes('value="cliffhanger"'));assert(!brief.includes('预留约 7 秒'));
});

test('editing a line retains paid video clips and marks the affected scene for remake',()=>{
  const h=harness();h.run(`editDialogue('s1','text','先看看饭票上是谁的名字。')`);assert.equal(h.run('state.project.clips.length'),4);assert.equal(h.run('state.project.scenes[0].video_asset_id'),'v1');assert.equal(h.run('state.project.scenes[0].media_stale'),true);assert.equal(h.run('state.project.scenes[1].media_stale'),false);assert.equal(h.run('state.project.clips[0].stale'),true);assert.equal(h.run('state.project.workflow.stages.script.status'),'stale');assert.equal(h.run('state.project.script.story_design.payoff'),'相互照顾');
});

test('blocking edits preserve speech and invalidate only the changed scene footage',()=>{
  const h=harness();h.run(`editSceneField('s1','blocking','小都左侧，店主右侧，两人坐在同一张桌旁。')`);assert.equal(h.run('state.project.scenes[0].text'),'先把饭票收起来。');assert.equal(h.run('state.project.scenes[0].direction.blocking'),h.run('state.project.scenes[0].blocking'));assert.equal(h.run('state.project.scenes[0].media_stale'),true);assert.equal(h.run('state.project.workflow.stages.script.status'),'approved');assert.equal(h.run('state.project.workflow.stages.storyboard.status'),'stale');assert.equal(h.run('state.project.scenes[1].media_stale'),false);
});

test('clip trim changes real export fields, retimes captions, and preserves script approval',()=>{
  const h=harness();h.run(`editClip('c1','trim_start',1);editClip('c1','duration',2)`);const clips=h.plain('state.project.clips');assert.equal(clips.find(c=>c.id==='c1').trim_start,1);assert.equal(clips.find(c=>c.id==='c1').duration,2);assert.equal(clips.find(c=>c.id==='c2').start,2);assert.equal(clips.find(c=>c.id==='t1').duration,2);assert.equal(clips.find(c=>c.id==='t2').start,2);assert.equal(h.run('state.project.workflow.stages.script.status'),'approved');assert.equal(h.run('state.project.workflow.stages.final.status'),'stale');assert.throws(()=>h.run(`editClip('c1','duration',99)`),/超出/);assert.equal(h.run(`state.project.clips.find(c=>c.id==='c1').duration`),2);
});

test('reordering moves paired captions; splitting references the same immutable source media',()=>{
  const h=harness();h.run(`moveClip('c2',-1)`);assert.deepEqual(h.plain('timelineVideos().map(c=>c.id)'),['c2','c1']);assert.equal(h.run(`state.project.clips.find(c=>c.id==='t2').start`),0);assert.equal(h.run(`state.project.clips.find(c=>c.id==='t1').start`),5);
  h.run(`splitClip('c1',1.5)`);const clips=h.plain('timelineVideos()');assert.equal(clips.length,3);assert.equal(clips[1].asset_id,'v1');assert.equal(clips[2].asset_id,'v1');assert.equal(clips[1].duration,1.5);assert.equal(clips[2].trim_start,1.5);assert.equal(clips[2].duration,2.5);assert.equal(clips[2].start,6.5);assert.equal(h.run(`asset('v1').duration`),10);
});

test('generation requires both approvals and sends only the selected scene IDs',async()=>{
  const h=harness();h.run(`saveNow=async()=>{state.dirty=false;};submitJob=async(kind,options)=>({kind,options});`);const result=await h.run(`generateScenes(['s2','s2'])`);assert.equal(result.kind,'video');assert.equal(result.options.generation_scope,'scenes');assert.deepEqual(Array.from(result.options.scene_ids),['s2']);assert.equal(result.options.render,false);h.run(`state.project.workflow.stages.storyboard.status='stale'`);await assert.rejects(()=>h.run(`generateScenes(['s1'])`),/先确认/);
});

test('stage confirmation uses project revision, adopts server status and never dispatches media',async()=>{
  const h=harness();h.run(`globalThis.requests=[];saveNow=async()=>{state.dirty=false;};closeDialog=async()=>{};api=async(path,options)=>{requests.push({path,options});return {...state.project,workflow:{...state.project.workflow,stages:{...state.project.workflow.stages,script:{status:'approved'}}}}};`);await h.run(`submitWorkflow('script','approve','已核对铺垫与兑现')`);const req=h.plain('requests');assert.equal(req.length,1);assert.equal(req[0].path,'/projects/director/workflow');assert.equal(req[0].options.data.expected_revision,7);assert.equal(req[0].options.data.stage,'script');assert.equal(req[0].options.data.action,'approve');assert.equal(h.run('state.project.workflow.stages.script.status'),'approved');
});

test('autosave refreshes server workflow feedback without replacing focused fields or players',async()=>{
  const h=harness();h.run(`
    state.step='storyboard';
    state.project.scenes[0].visible_actor_ids=['xiaodu'];state.project.scenes[0].direction.visible_actor_ids=['xiaodu'];
    state.project.workflow.quality={findings:[{level:'warning',code:'NO_ENSEMBLE',message:'缺少多人同框'}]};
    globalThis.qualityNode={dataset:{workflowQuality:'compact'},outerHTML:directorQualityMarkup({compact:true})};
    globalThis.boardGate={dataset:{workflowGate:'storyboard'},innerHTML:''};
    globalThis.generateGate={dataset:{workflowGate:'generate'},innerHTML:''};
    globalThis.stageNode={dataset:{workflowStage:'storyboard'},outerHTML:''};
    globalThis.generateButton={disabled:false};globalThis.completedStages={};
    globalThis.stepNodes=['topic','dialogue','storyboard','generate','edit','finish'].map(id=>({dataset:{step:id},classList:{toggle(name,value){completedStages[id]=value;}},querySelector(){return {innerHTML:''};}}));
    const root=document.querySelector('#pageContent');root.innerHTML='current textarea and playing video';root.querySelectorAll=selector=>selector==='[data-workflow-quality]'?[qualityNode]:selector==='[data-workflow-stage]'?[stageNode]:selector==='[data-workflow-gate]'?[boardGate,generateGate]:selector==='.director-stepper [data-step]'?stepNodes:selector==='[data-action="generate-scene"],[data-action="generate-selected"]'?[generateButton]:[];
    globalThis.focusedField={value:'正在编辑的站位',selectionStart:4,selectionEnd:4};document.activeElement=focusedField;
    globalThis.savedPayloads=[];api=async(path,options)=>{savedPayloads.push(options.data);return {...clone(state.project),revision:8,workflow:{stages:{script:{status:'approved'},storyboard:{status:'stale'},final:{status:'stale'}},quality:{findings:[{level:'info',code:'ENSEMBLE_READY',message:'已安排多人同框'}]}}};};
    editSceneField('s1','visible_actor_ids',['xiaodu','owner']);
  `);
  assert.match(h.run('qualityNode.outerHTML'),/保存后更新/);
  assert(!h.run('qualityNode.outerHTML').includes('缺少多人同框'));
  assert.match(h.run('boardGate.innerHTML'),/保存后自动更新/);
  await h.run('saveNow()');
  assert.equal(h.run('state.project.revision'),8);
  assert.equal(h.run('stageApproved("script")'),true);
  assert.equal(h.run('boardGate.innerHTML'),'');
  assert.match(h.run('generateGate.innerHTML'),/当前剧本已确认，分镜待确认/);
  assert.match(h.run('qualityNode.outerHTML'),/已安排多人同框/);
  assert(!h.run('qualityNode.outerHTML').includes('缺少多人同框'));
  assert.match(h.run('stageNode.outerHTML'),/修改后需重新确认/);
  assert.equal(h.run('completedStages.dialogue'),true);
  assert.equal(h.run('completedStages.storyboard'),false);
  assert.equal(h.run('generateButton.disabled'),true);
  assert.equal(h.run('document.querySelector("#pageContent").innerHTML'),'current textarea and playing video');
  assert.equal(h.run('document.activeElement===focusedField'),true);
  assert.equal(h.run('focusedField.selectionStart'),4);
});

test('an older save reply cannot publish workflow findings over newer local edits',async()=>{
  const h=harness();h.run(`
    state.step='storyboard';globalThis.feedback=[];
    globalThis.qualityNode={dataset:{workflowQuality:'full'},set outerHTML(value){feedback.push(value);}};
    document.querySelector('#pageContent').querySelectorAll=selector=>selector==='[data-workflow-quality]'?[qualityNode]:[];
    globalThis.requests=[];api=async(path,options)=>{requests.push(clone(options.data));if(requests.length===1)return new Promise(resolve=>globalThis.resolveOld=resolve);return {...clone(state.project),revision:9,workflow:{stages:{script:{status:'approved'},storyboard:{status:'stale'},final:{status:'stale'}},quality:{findings:[{level:'info',message:'最新修改的诊断'}]}}};};
    editSceneField('s1','blocking','第一版站位');globalThis.firstSaved=clone(state.project);globalThis.savingPromise=saveNow();
  `);
  h.run(`editSceneField('s1','interaction','修改保存途中继续输入的互动');resolveOld({...firstSaved,revision:8,workflow:{stages:{script:{status:'pending'},storyboard:{status:'pending'},final:{status:'pending'}},quality:{findings:[{level:'error',message:'已经过时的诊断'}]}}});`);
  await h.run('savingPromise');
  assert.equal(h.run('requests.length'),2);
  assert.equal(h.run('requests[1].expected_revision'),8);
  assert.equal(h.run('requests[1].scenes[0].direction.interaction'),'修改保存途中继续输入的互动');
  assert.equal(h.run('state.project.scenes[0].direction.interaction'),'修改保存途中继续输入的互动');
  assert.equal(h.run('state.project.revision'),9);
  assert(!h.plain('feedback').some(html=>html.includes('已经过时的诊断')));
  assert(h.plain('feedback').at(-1).includes('最新修改的诊断'));
});

test('reviewed portrait previews and upgrade copy describe the actual retained draft behavior',()=>{
  const h=harness();h.run(`
    state.project.settings.actor_visual_snapshots={xiaodu:{portrait_asset_id:'approvedPortrait',visual_version_id:'approved'}};
    state.assets.push({id:'approvedPortrait',kind:'image',url:'/media/approved-xiaodu.png'});
    state.actors[0].portrait_url='/media/new-default.png';state.actors[0].active_visual_version_id='new';state.actors[0].visual_versions=[{id:'approved',label:'已审阅版',preview_url:'/media/approved-xiaodu.png'},{id:'new',label:'演员库新版',preview_url:'/media/new-default.png'}];
    state.step='topic';
  `);
  assert.equal(h.run(`projectActorPortrait('xiaodu')`),'/media/approved-xiaodu.png');
  for(const html of [h.run('previewMarkup()'),h.run('storyboardCard(state.project.scenes[0],0)'),h.run('shotGenerationCard({...state.project.scenes[0],video_asset_id:null,asset_id:null},0)')]){
    assert(html.includes('/media/approved-xiaodu.png'));assert(!html.includes('/media/new-default.png'));
  }
  const copy=h.run('actorAppearanceMarkup(state.actors[0])');assert(copy.includes('演员库默认'));assert(copy.includes('当前稿沿用已审阅的人物参考'));assert(copy.includes('新建导演稿或重新编剧、重新生成分镜'));
  h.run('delete state.project.settings.story_workflow_version;state.project.settings.brand_bookends=false');
  assert(h.run('readOnlyMessage()').includes('升级为导演稿'));
  const legacyBookends=h.run('brandBookendsMarkup()');assert(legacyBookends.includes('按题材重新安排开场与收尾'));assert(!legacyBookends.includes('会加入固定片头片尾'));
});

test('image-only timeline clips remain labeled references without a video player or export readiness',()=>{
  const h=harness();h.run(`
    state.step='edit';state.assets.push({id:'reference',kind:'image',url:'/media/seed/actors/urban-v3/owner.webp'});
    for(const shot of state.project.scenes){shot.asset_id='reference';delete shot.video_asset_id;shot.media_stale=true;}
    for(const clip of state.project.clips)if(clip.track==='video'){clip.asset_id='reference';clip.stale=true;}
  `);
  const preview=h.run('previewMarkup()');assert(preview.includes('<img src="/media/seed/actors/urban-v3/owner.webp"'));assert(preview.includes('分镜参考，待生成视频'));assert(!preview.includes('<video'));
  const edit=h.run('renderDirectorEdit()');assert(edit.includes('0 个视频片段'));assert(edit.includes('2 个分镜待生成'));assert(edit.includes('data-action="timeline-start" disabled'));assert(!edit.includes('对应旧稿'));assert(edit.includes('<fieldset class="plain-fieldset" disabled>'));
  const shot=h.run('shotGenerationCard(state.project.scenes[0],0)');assert(shot.includes('待生成'));assert(!shot.includes('修改后待重做'));
  const board=h.run('storyboardCard(state.project.scenes[0],0)');assert(board.includes('待生成'));assert(!board.includes('画面待更新'));
  assert.equal(h.run('currentTimelineReady()'),false);assert.equal(h.run('hasNativeOutput()'),false);assert.equal(h.run('directorStageCompletion().generate'),false);assert.equal(h.run('sceneMedia(state.project.scenes[0])'),null);
});

test('editing ungenerated cast clears obsolete placeholder flags without marking it as old footage',()=>{
  const h=harness();h.run(`
    state.assets.push({id:'reference',kind:'image',url:'/media/reference.webp'});
    const shot=state.project.scenes[0];shot.asset_id='reference';delete shot.video_asset_id;shot.media_stale=true;
    state.project.clips[0].asset_id='reference';state.project.clips[0].stale=true;state.project.clips[2].stale=true;
    editSceneField('s1','visible_actor_ids',['xiaodu']);
  `);
  assert.equal(h.run('state.project.scenes[0].media_stale'),undefined);assert.equal(h.run('state.project.clips[0].stale'),undefined);assert.equal(h.run('state.project.clips[2].stale'),undefined);
  assert.equal(h.run('state.project.scenes[1].media_stale'),false);assert.equal(h.run('state.project.clips[1].stale'),undefined);
  const row=h.run('clipRowMarkup(state.project.clips[0],0,2)');assert(row.includes('待生成视频'));assert(!row.includes('对应旧稿'));
  h.run(`editSceneField('s2','blocking','两人坐在同一张桌子左右侧。')`);
  assert.equal(h.run('state.project.scenes[1].media_stale'),true);assert.equal(h.run('state.project.clips[1].stale'),true);assert(h.run('clipRowMarkup(state.project.clips[1],1,2)').includes('对应旧稿'));
});

test('continuous preview skips image references and detached video events cannot restart playback',()=>{
  const h=harness();h.run(`
    state.step='edit';state.assets.push({id:'reference',kind:'image',url:'/media/reference.webp'});
    const first=state.project.clips[0],second=state.project.clips[1];first.start=2;second.start=8;
    state.project.clips=[{id:'before',track:'video',scene_id:'s1',asset_id:'reference',start:0,duration:2},first,{id:'between',track:'video',scene_id:'s1',asset_id:'reference',start:6,duration:2},second,{id:'after',track:'video',scene_id:'s2',asset_id:'reference',start:13,duration:2}];
    globalThis.players=[];globalThis.played=[];globalThis.liveVideo=null;
    const query=document.querySelector;globalThis.frame={html:'',set innerHTML(html){this.html=html;const match=html.match(/<video[^>]*src="([^"]+)"[^>]*data-clip-id="([^"]+)"/);if(!match){liveVideo=null;return;}const video={src:match[1],dataset:{clipId:match[2]},readyState:1,currentTime:0,paused:true,events:{},addEventListener(type,fn){(this.events[type]||=[]).push(fn);},play(){this.paused=false;played.push(this.src);return Promise.resolve();},pause(){this.paused=true;},emit(type){for(const fn of this.events[type]||[])fn();}};players.push(video);liveVideo=video;},get innerHTML(){return this.html;}};
    document.querySelector=selector=>selector==='#timelinePreviewFrame'?frame:selector==='#timelineVideo'?liveVideo:query(selector);
    document.querySelectorAll=selector=>selector==='audio,video'&&liveVideo?[liveVideo]:[];
    previewClip('before',true);
  `);
  assert.equal(h.run('state.timelineClipId'),'c1');assert.deepEqual(h.plain('played'),['/media/v1.mp4']);
  h.run(`liveVideo.currentTime=3.99;liveVideo.emit('timeupdate')`);
  assert.equal(h.run('state.timelineClipId'),'c2');assert.deepEqual(h.plain('played'),['/media/v1.mp4','/media/v2.mp4']);assert.equal(h.run(`document.querySelector('#timelinePreviewTime').textContent`),'8.0s');
  h.run(`liveVideo.currentTime=4.99;liveVideo.emit('timeupdate')`);assert.equal(h.run('liveVideo.paused'),true);assert.equal(h.run('played.length'),2);
  h.run(`previewClip('between',false);players[0].emit('ended');players[1].emit('ended');players[1].emit('loadedmetadata')`);
  assert.equal(h.run('liveVideo'),null);assert.equal(h.run('state.timelineClipId'),'between');assert(h.run('frame.innerHTML').includes('分镜参考，待生成视频'));assert.equal(h.run('played.length'),2);
  h.run(`previewClip('after',true)`);assert.equal(h.run('liveVideo'),null);assert.equal(h.run('played.length'),2);
});

test('v2 requirement changes allow manual dialogue and raw-script edits while retaining the review gate',async()=>{
  const h=harness();h.run(`recordEdit(p=>{p.settings.narrative_style='warm';p.settings.planned_duration=20;});`);
  assert.equal(h.run('needsScriptRewrite()'),true);assert(h.run('draftUpdateMarkup()').includes('手工改稿与审阅'));
  assert.doesNotThrow(()=>h.run(`editDialogue('s1','text','这张饭票，我一直替你留着。');editSceneField('s1','blocking','两人并肩坐在窗边。')`));
  assert.equal(h.run('state.project.scenes[0].text'),'这张饭票，我一直替你留着。');assert.equal(h.run('needsScriptRewrite()'),true);
  const script=h.run('renderDirectorScript()');assert.match(script,/<textarea data-dialogue-field="text"[^>]*rows="3">/);assert(!h.run('storyboardCard(state.project.scenes[0],0)').includes('<fieldset class="plain-fieldset" disabled>'));
  await h.run(`handleAction('add-dialogue',{dataset:{}})`);assert.equal(h.run('state.project.scenes.length'),3);assert.equal(h.run('needsScriptRewrite()'),true);
  assert.throws(()=>h.run('requireCurrentDraft()'),/剧本确认/);assert.equal(h.run('stageApproved("script")'),false);
  h.run(`
    state.project.scenes=[];globalThis.listeners={};document.addEventListener=(type,fn)=>{(listeners[type]||=[]).push(fn);};initEvents();
    globalThis.rawField={dataset:{},tagName:'TEXTAREA',value:'小都：我们今天只说这张饭票。',closest(){return null;},hasAttribute(name){return name==='data-script-raw';}};
    for(const listener of listeners.input)listener({target:rawField});
  `);
  assert.equal(h.run('state.project.script.body'),'小都：我们今天只说这张饭票。');assert.equal(h.run('needsScriptRewrite()'),true);
  h.run(`delete state.project.settings.story_workflow_version;rawField.value='这句不应覆盖历史稿';for(const listener of listeners.input)listener({target:rawField});`);
  assert.equal(h.run('state.project.script.body'),'小都：我们今天只说这张饭票。');assert.throws(()=>h.run('requireCurrentDraft({manual:true})'),/生成对白脚本/);
});

test('manual requirement acknowledgment is explicit, required for changed drafts, and only cleared by the server',async()=>{
  const h=harness();h.run(`
    state.project.settings.script_needs_rewrite=true;saveNow=async()=>{state.dirty=false;};closeDialog=async()=>{};
    globalThis.dialogBody='';showDialog=(title,body)=>{dialogBody=body;};
    globalThis.requests=[];globalThis.rejectApproval=false;
    api=async(path,options)=>{requests.push({path,options,rewriteBeforeRequest:needsScriptRewrite()});if(rejectApproval)throw new Error('审核失败，请重试');return {...clone(state.project),revision:8,settings:{...state.project.settings,script_needs_rewrite:false},workflow:{...state.project.workflow,stages:{...state.project.workflow.stages,script:{status:'approved'}}}};};
    globalThis.FormData=class{constructor(form){this.values=form.values;}get(name){return this.values[name]??null;}};
    globalThis.reviewForm={values:{stage:'script',checked:'on',note:'按新时长精简了对白'},getAttribute(){return 'workflowReviewForm';}};
  `);
  await h.run(`reviewWorkflow('script')`);assert(h.run('dialogBody').includes('已按新的主题、题材、风格和时长要求改稿并核对'));
  assert.match(h.run('dialogBody'),/name="acknowledge_requirements" type="checkbox" value="true" required>/);assert(!h.run('dialogBody').includes('value="true" required checked'));
  await assert.rejects(()=>h.run('handleSubmit(reviewForm)'),/请先按新要求改稿/);assert.equal(h.run('requests.length'),0);assert.equal(h.run('needsScriptRewrite()'),true);
  h.run(`reviewForm.values.acknowledge_requirements='true';rejectApproval=true;`);
  await assert.rejects(()=>h.run('handleSubmit(reviewForm)'),/审核失败/);assert.equal(h.run('needsScriptRewrite()'),true);
  h.run('rejectApproval=false');await h.run('handleSubmit(reviewForm)');
  const request=h.plain('requests.at(-1)');assert.equal(request.path,'/projects/director/workflow');assert.equal(request.options.data.acknowledge_requirements,true);assert.equal(request.options.data.expected_revision,7);assert.equal(request.rewriteBeforeRequest,true);assert.equal(h.run('needsScriptRewrite()'),false);assert.equal(h.run('stageApproved("script")'),true);
  await h.run(`submitWorkflow('storyboard','approve','确认分镜')`);assert.equal(h.run(`Object.hasOwn(requests.at(-1).options.data,'acknowledge_requirements')`),false);
});

test('adopting a topic snapshots its promise and preserves the complete existing draft and paid footage',async()=>{
  const h=harness();h.run(`
    saveNow=async()=>{};state.topics=[{id:'topic-new',title:'闭店以后的一张饭票',format:'漫剧',angle:'给晚归的人留一顿热饭',editorial_brief:{audience_situation:'关店前还在等客人的小店主',viewer_question:'为什么不肯撕掉这张旧饭票？',opening_image:'饭票压在收银盒下面',turn_or_change:'他认出了饭票上的日期',payoff:'把欠下的心意还给另一个晚归的人',production_note:'两人隔桌交换饭票'}}];
    globalThis.beforeScenes=clone(state.project.scenes);globalThis.beforeClips=clone(state.project.clips);globalThis.beforeDesign=clone(state.project.script.story_design);
  `);
  await h.run(`handleAction('use-topic',{dataset:{id:'topic-new'}})`);
  assert.equal(h.run('state.project.settings.editorial_brief.viewer_question'),'为什么不肯撕掉这张旧饭票？');
  assert.equal(h.run('needsScriptRewrite()'),true);
  assert.deepEqual(h.plain('state.project.scenes'),h.plain('beforeScenes'));
  assert.deepEqual(h.plain('state.project.clips'),h.plain('beforeClips'));
  assert.deepEqual(h.plain('state.project.script.story_design'),h.plain('beforeDesign'));
  h.run(`editEditorialBrief('payoff','<img onerror=evil> 留给另一个晚归的人');`);
  assert.equal(h.run('state.topics[0].editorial_brief.payoff'),'把欠下的心意还给另一个晚归的人');
  const markup=h.run('editorialBriefMarkup(true)');assert(!markup.includes('<img onerror=evil>'));assert(markup.includes('&lt;img onerror=evil&gt;'));
  assert(h.run('editorialBriefMarkup(true,{readOnly:true})').includes('viewer_question')===false);
  assert.equal(h.run('state.project.script.body.split("\\n").length'),2);
});

test('old drafts keep missing beats explicit and beat edits retain other story design and footage',()=>{
  const h=harness();const empty=h.run('storyBeatsMarkup(true)');assert(empty.includes('还没有因果节拍'));assert.equal(h.run('state.project.script.story_design.beats'),undefined);
  h.run(`addStoryBeat();editStoryBeat(0,'action','店主按住饭票');editStoryBeat(0,'change','小都意识到日期另有含义');editStoryBeat(0,'because','此前提到打烊时间');addStoryBeat();`);
  assert.equal(h.run('state.project.script.story_design.payoff'),'相互照顾');assert.equal(h.run('state.project.scenes[0].video_asset_id'),'v1');assert.equal(h.run('state.project.clips.length'),4);
  assert.equal(h.run('state.project.script.story_design.beats[0].because'),'此前提到打烊时间');
  assert.throws(()=>h.run(`editStoryBeat(1,'line','1')`),/已有节拍/);
  assert.equal(h.run('state.project.script.story_design.beats[1].line'),2);
  assert.throws(()=>h.run('addStoryBeat()'),/都已有关联节拍/);
  h.run('removeStoryBeat(0)');assert.equal(h.run('state.project.script.story_design.beats.length'),1);assert.equal(h.run('state.project.script.story_design.beats[0].line'),2);
});

test('moving two lines spoken by the same actor moves their actions and causal beats together',()=>{
  const h=harness();h.run(`
    state.project.scenes[1].actor_id='xiaodu';state.project.scenes[0].direction.line=1;state.project.scenes[0].direction.action='按住饭票';state.project.scenes[1].direction.line=2;state.project.scenes[1].direction.action='把饭票递回去';
    state.project.script.story_design.beats=[{line:1,role:'hook',action:'按住饭票',change:'对方停住手'},{line:2,role:'payoff',action:'把饭票递回去',change:'决定留下这份心意'}];
    moveScene('s2',-1);
  `);
  assert.deepEqual(h.plain('state.project.scenes.map(s=>s.id)'),['s2','s1']);
  assert.deepEqual(h.plain('state.project.scenes.map(s=>[s.direction.line,s.direction.action])'),[[1,'把饭票递回去'],[2,'按住饭票']]);
  assert.deepEqual(h.plain('state.project.script.scene_directions.map(s=>[s.line,s.action])'),[[1,'把饭票递回去'],[2,'按住饭票']]);
  assert.deepEqual(h.plain('state.project.script.story_design.beats.map(b=>[b.line,b.action])'),[[1,'把饭票递回去'],[2,'按住饭票']]);
  assert.equal(h.run('state.project.script.body.split("\\n")[0]'),'小都：我不是为了这顿饭。');
  assert.deepEqual(h.plain('state.project.clips.filter(c=>c.track==="video").map(c=>c.asset_id)'),['v1','v2']);
});

test('deleting dialogue removes only its beat and a later new line cannot inherit the deleted cause',async()=>{
  const h=harness();h.run(`state.project.script.story_design.beats=[{line:1,role:'hook',action:'旧动作一',change:'旧变化一'},{line:2,role:'turn',action:'动作二',change:'变化二'}];globalThis.messages=[];toast=message=>messages.push(message);`);
  await h.run(`handleAction('remove-dialogue',{dataset:{id:'s1'}})`);
  assert.equal(h.run('state.project.scenes.length'),1);assert.equal(h.run('state.project.scenes[0].id'),'s2');assert.equal(h.run('state.project.scenes[0].direction.line'),1);
  assert.deepEqual(h.plain('state.project.script.story_design.beats'),[{line:1,role:'turn',action:'动作二',change:'变化二'}]);
  assert.equal(h.run('state.project.script.scene_directions[0].line'),1);assert.equal(h.run('state.project.script.story_design.payoff'),'相互照顾');assert(h.run('messages.at(-1)').includes('对应节拍已移除'));
  await h.run(`handleAction('add-dialogue',{dataset:{}})`);
  assert.deepEqual(h.plain('state.project.scenes.map(s=>s.direction.line)'),[1,2]);assert.equal(h.run('state.project.script.story_design.beats.length'),1);assert.equal(h.run('state.project.script.story_design.beats[0].action'),'动作二');
  assert.deepEqual(h.plain('state.project.clips.filter(c=>c.track==="video").map(c=>c.asset_id)'),['v2']);assert.equal(h.run('state.assets.length'),2);
});

test('an imported orphan beat must be associated explicitly before structural edits can reuse its line',()=>{
  const h=harness();h.run(`state.project.script.story_design.beats=[{line:3,role:'turn',action:'不确定关联的原稿说明',change:'保留待核对'}];globalThis.original=clone(state.project);`);
  assert(h.run('storyBeatsMarkup(true)').includes('待重新关联'));
  assert.throws(()=>h.run(`moveScene('s2',-1)`),/重新关联或移除/);
  assert.deepEqual(h.plain('state.project'),h.plain('original'));
});

test('production review reads deduplicate and an old project reply cannot replace the selected project',async()=>{
  const h=harness();h.run(`globalThis.reads=[];api=path=>new Promise(resolve=>reads.push({path,resolve}));globalThis.firstReview=loadProductionReview();globalThis.sameReview=loadProductionReview();`);
  assert.equal(h.run('reads.length'),1);
  h.run(`state.project={...state.project,id:'new-director'};globalThis.nextReview=loadProductionReview();reads[1].resolve({project_id:'new-director',project_revision:7,review_revision:2,issues:[],report:{ready_for_final:true,findings:[],summary:{}}});`);
  await h.run('nextReview');
  h.run(`reads[0].resolve({project_id:'director',project_revision:7,review_revision:99,issues:[{id:'stale'}],report:{ready_for_final:false,findings:[],summary:{}}});`);
  await h.run('Promise.all([firstReview,sameReview])');
  assert.equal(h.run('state.productionReview.project_id'),'new-director');assert.equal(h.run('state.productionReview.review_revision'),2);assert.equal(h.run('state.productionReviewLoading'),null);
});

test('review cache follows the exact saved revision and never reports old checks for dirty edits',async()=>{
  const h=harness();h.run(`globalThis.reads=[];api=path=>new Promise(resolve=>reads.push(resolve));globalThis.oldReview=loadProductionReview();state.project.revision=8;globalThis.newReview=loadProductionReview();reads[1]({project_id:'director',project_revision:8,review_revision:2,issues:[],report:{ready_for_final:true,findings:[],summary:{}}});`);
  await h.run('newReview');h.run(`reads[0]({project_id:'director',project_revision:7,review_revision:1,issues:[],report:{ready_for_final:false,findings:[],summary:{}}});`);await h.run('oldReview');
  assert.equal(h.run('productionReviewCurrent().project_revision'),8);
  h.run(`state.dirty=true`);assert.equal(h.run('productionReviewCurrent()'),null);assert.equal(await h.run('loadProductionReview({force:true})'),null);assert.equal(h.run('reads.length'),2);
});

test('review writes use independent revisions and revoke final approval without changing the creative draft',async()=>{
  const h=harness();h.run(`
    state.productionIssueContext={projectId:'director',projectRevision:7,reviewRevision:3};globalThis.originalScenes=clone(state.project.scenes);globalThis.originalClips=clone(state.project.clips);globalThis.requests=[];closeDialog=async()=>{};submitJob=async()=>{throw new Error('must never submit media');};
    api=async(path,options)=>{requests.push({path,options});return {project_id:'director',project_revision:7,review_revision:4,issues:[{id:'issue-a',status:'open',display_status:'open',severity:'must_fix',stage:'script',message:'转折没有铺垫'}],report:{ready_for_final:false,findings:[],summary:{open_must_fix:1}},workflow:{...clone(state.project.workflow),stages:{...state.project.workflow.stages,final:{status:'stale'}}}};};
  `);
  await h.run(`submitProductionReview('add',{issue:{stage:'script',severity:'must_fix',scene_id:'s2',message:'转折没有铺垫'}})`);
  const req=h.plain('requests');assert.equal(req.length,1);assert.equal(req[0].path,'/projects/director/production-review');assert.equal(req[0].options.data.expected_revision,7);assert.equal(req[0].options.data.expected_review_revision,3);
  assert.equal(h.run('state.project.revision'),7);assert.equal(h.run('state.project.workflow.stages.final.status'),'stale');assert.equal(h.run('state.project.workflow.stages.script.status'),'approved');assert.equal(h.run('state.productionReview.review_revision'),4);
  assert.deepEqual(h.plain('state.project.scenes'),h.plain('originalScenes'));assert.deepEqual(h.plain('state.project.clips'),h.plain('originalClips'));assert.equal(h.run('state.productionReviewSaving'),null);
});

test('a refresh cannot race an in-flight issue write or silently submit the same form twice',async()=>{
  const h=harness();h.run(`state.productionIssueContext={projectId:'director',projectRevision:7,reviewRevision:0};globalThis.requests=[];closeDialog=async()=>{};api=(path,options)=>new Promise(resolve=>requests.push({path,options,resolve}));globalThis.writing=submitProductionReview('add',{issue:{stage:'final',severity:'note',message:'复看第一个眼神'}});`);
  await h.run('loadProductionReview({force:true})');assert.equal(h.run('requests.length'),1);
  await assert.rejects(()=>h.run(`submitProductionReview('add',{issue:{stage:'final',severity:'note',message:'重复'}})`),/正在保存/);
  h.run(`requests[0].resolve({project_id:'director',project_revision:7,review_revision:1,issues:[],report:{ready_for_final:true,findings:[],summary:{}}});`);await h.run('writing');assert.equal(h.run('state.productionReview.review_revision'),1);assert.equal(h.run('state.productionReviewSaving'),null);
});

test('resolving requires a written result and explicit review, and failed saves retain the open form',async()=>{
  const h=harness();h.run(`
    state.productionIssueContext={projectId:'director',projectRevision:7,reviewRevision:2};state.dialogDirty=true;globalThis.requests=[];api=async(path,options)=>{requests.push({path,options});throw new Error('网络断开，尚未保存');};
    globalThis.FormData=class{constructor(form){this.values=form.values;}get(name){return this.values[name]??null;}};
    globalThis.form={values:{issue_id:'issue-a',resolution:'已补上递饭票动作'},getAttribute(){return 'productionResolutionForm';}};
  `);
  await assert.rejects(()=>h.run('handleSubmit(form)'),/先核对/);assert.equal(h.run('requests.length'),0);
  h.run(`form.values.checked='on';form.values.resolution='  ';`);await assert.rejects(()=>h.run('handleSubmit(form)'),/说明修改/);assert.equal(h.run('requests.length'),0);
  h.run(`form.values.resolution='已补上递饭票动作并复看';`);await assert.rejects(()=>h.run('handleSubmit(form)'),/网络断开/);
  assert.equal(h.run('state.dialogDirty'),true);assert.equal(h.run('state.productionIssueContext.reviewRevision'),2);assert.equal(h.run('state.productionReviewSaving'),null);
  assert.equal(h.run('requests[0].options.data.resolution'),'已补上递饭票动作并复看');
});

test('finding navigation resolves nested field paths and expands the matching design section',async()=>{
  const h=harness();h.run(`saveNow=async()=>{};closeDialog=async()=>{};globalThis.focuses=[];globalThis.designDetails={open:false};document.querySelector('#storyDesign_stake').closest=()=>designDetails;document.querySelector('#storyDesign_stake').focus=()=>focuses.push('stake');document.querySelector('#editorialBrief_viewer_question').focus=()=>focuses.push('question');`);
  await h.run(`locateProductionFinding({stage:'script',field:'story_design.stake'})`);assert.equal(h.run('state.step'),'dialogue');assert.equal(h.run('designDetails.open'),true);
  await h.run(`locateProductionFinding({stage:'topic',field:'settings.editorial_brief.viewer_question'})`);assert.equal(h.run('state.step'),'topic');assert.deepEqual(h.plain('focuses'),['stake','question']);
});

test('rapid finding navigation cannot override the most recent stage choice after saving',async()=>{
  const h=harness();h.run(`globalThis.pendingSave=new Promise(resolve=>globalThis.finishSave=resolve);saveNow=()=>pendingSave;closeDialog=async()=>{};globalThis.first=locateProductionFinding({stage:'script',field:'story_design.stake'});globalThis.last=openStage('edit');finishSave();`);
  await h.run('Promise.all([first,last])');assert.equal(h.run('state.step'),'edit');
});

test('a time-coded finding seeks within the right trimmed clip and stale player callbacks cannot seek',async()=>{
  const h=harness();h.run(`
    saveNow=async()=>{};closeDialog=async()=>{};state.project.clips[1].trim_start=2;globalThis.player=document.querySelector('#timelineVideo');player.readyState=1;player.currentTime=0;renderEditor=()=>{player.dataset.clipId=state.timelineClipId;};
  `);
  await h.run(`locateProductionFinding({stage:'edit',time:6.5})`);assert.equal(h.run('state.timelineClipId'),'c2');assert.equal(h.run('player.currentTime'),4.5);
  await h.run(`locateProductionFinding({stage:'edit',clipId:'c2',time:20})`);assert.equal(h.run('player.currentTime'),6.96);
  h.run(`player.readyState=0;globalThis.loaded=null;player.addEventListener=(name,callback)=>{if(name==='loadedmetadata')loaded=callback;};`);
  await h.run(`locateProductionFinding({stage:'edit',clipId:'c1',time:2})`);const before=h.run('player.currentTime');h.run(`state.stageNavigation++;loaded();`);assert.equal(h.run('player.currentTime'),before);
});

test('technical or human blockers prevent final confirmation but still allow review exports',()=>{
  const h=harness();h.run(`state.productionReview={project_id:'director',project_revision:7,review_revision:1,issues:[{id:'issue-a',stage:'script',severity:'must_fix',status:'open',display_status:'needs_recheck',message:'<img onerror=evil>',resolution:'<script>unsafe</script>'}],report:{ready_for_final:false,summary:{blocking:1,warnings:2,open_must_fix:1},findings:[{level:'error',stage:'edit',message:'字幕超出当前剪辑',suggestion:'调整字幕结尾',time_seconds:8,clip_id:'t1'}]}};`);
  const html=h.run('renderDirectorFinish()');assert.match(html,/data-action="workflow-review" data-id="final" disabled/);assert.match(html,/data-action="export">/);assert(html.includes('1 项待处理阻断'));assert(html.includes('需复核'));assert(!html.includes('<img onerror=evil>'));assert(!html.includes('<script>unsafe</script>'));assert(html.includes('data-action="production-locate"'));
  h.run(`state.productionReview.report.ready_for_final=true;state.productionReview.issues=[];`);assert(!h.run(`stageReviewMarkup('final')`).includes('data-id="final" disabled'));
});

test('subtitle findings land on the corresponding subtitle editor instead of only the video card',async()=>{
  const h=harness();h.run(`
    saveNow=async()=>{};closeDialog=async()=>{};globalThis.captionDetails={open:false};globalThis.captionRow={dataset:{captionClip:'t2'},scrolled:false,focused:false,closest:()=>captionDetails,scrollIntoView(){this.scrolled=true;},focus(){this.focused=true;}};
    document.querySelectorAll=selector=>selector==='[data-caption-clip]'?[captionRow]:[];
  `);
  await h.run(`locateProductionFinding({stage:'edit',sceneId:'s2',clipId:'t2',time:4})`);
  assert.equal(h.run('state.timelineClipId'),'c2');assert.equal(h.run('captionRow.scrolled'),true);assert.equal(h.run('captionRow.focused'),true);assert.equal(h.run('captionDetails.open'),true);
  assert(h.run('renderDirectorEdit()').includes('data-caption-clip="t2"'));
});

test('issue forms capture current cut time with trim offsets and keep scene and clip anchors consistent',async()=>{
  const h=harness();h.run(`
    state.step='edit';state.project.clips[1].trim_start=2;const player=document.querySelector('#timelineVideo');player.dataset.clipId='c2';player.currentTime=3.5;
    saveNow=async()=>{};showDialog=(title,body)=>{globalThis.issueFormMarkup=body;};api=async()=>({project_id:'director',project_revision:7,review_revision:2,issues:[],report:{ready_for_final:true,findings:[],summary:{}}});
  `);
  assert.equal(h.run('currentReviewTime()'),5.5);
  await h.run(`openProductionIssue({stage:'edit',sceneId:'s2',clipId:'c2'})`);
  const html=h.run('issueFormMarkup');assert(html.includes('name="clip_id"'));assert(html.includes('value="c2" selected'));assert(html.includes('value="5.50"'));assert.match(html,/name="time_seconds" type="number" min="4" max="9"/);
  h.run(`document.querySelector('#issueClip').value='c2';document.querySelector('#issueScene').value='s1';syncProductionIssueAnchors('clip');`);
  assert.equal(h.nodes.get('#issueScene').value,'s2');assert.equal(h.nodes.get('#issueTime').min,'4');assert.equal(h.nodes.get('#issueTime').max,'9');
  h.run(`document.querySelector('#issueScene').value='s1';syncProductionIssueAnchors('scene');`);
  assert.equal(h.nodes.get('#issueClip').value,'');assert.equal(h.nodes.get('#issueTime').min,'0');
});

test('manual issues appear once and changing a beat dropdown preserves the rest of the editor',async()=>{
  const h=harness();h.run(`
    state.productionReview={project_id:'director',project_revision:7,review_revision:3,issues:[{id:'i1',stage:'script',severity:'must_fix',status:'open',display_status:'open',message:'这处转折需要补一笔铺垫'}],report:{ready_for_final:false,summary:{blocking:1},findings:[{issue_id:'i1',level:'error',stage:'script',message:'这处转折需要补一笔铺垫'}]}};
    state.project.script.story_design.beats=[{line:1,role:'hook',action:'按住饭票',change:'对方停住手'}];
    document.querySelector('#pageContent').innerHTML='保持当前预览与对白输入';globalThis.fullRenders=0;renderCreatePage=()=>fullRenders++;globalThis.listeners={};document.addEventListener=(type,fn)=>{(listeners[type]||=[]).push(fn);};initDirectorEvents();
    globalThis.field={dataset:{beatField:'role',id:'0'},tagName:'SELECT',value:'turn'};
  `);
  const markup=h.run('productionReviewMarkup()');assert.equal(markup.split('这处转折需要补一笔铺垫').length-1,1);
  await h.run('Promise.all(listeners.change.map(listener=>listener({target:field})))');
  assert.equal(h.run('state.project.script.story_design.beats[0].role'),'turn');assert.equal(h.run('fullRenders'),0);assert.equal(h.nodes.get('#pageContent').innerHTML,'保持当前预览与对白输入');assert(h.nodes.get('.story-beats').outerHTML.includes('发生变化'));
  assert.equal(h.run('productionTimeLabel(59.99)'),'01:00.0');
});

test('refreshing review adopts the server final status and a late form load cannot reopen a departed stage',async()=>{
  const h=harness();h.run(`
    state.step='generate';saveNow=async()=>{};globalThis.shown=0;showDialog=()=>shown++;globalThis.responses=[];api=()=>new Promise(resolve=>responses.push(resolve));globalThis.opening=openProductionIssue({stage:'generate',sceneId:'s1'});
  `);
  await Promise.resolve();await Promise.resolve();
  h.run(`state.step='edit';state.stageNavigation=(state.stageNavigation||0)+1;responses[0]({project_id:'director',project_revision:7,review_revision:2,issues:[],report:{ready_for_final:false,findings:[],summary:{}},workflow:{...clone(state.project.workflow),stages:{...state.project.workflow.stages,final:{status:'stale'}}}});`);
  await h.run('opening');assert.equal(h.run('shown'),0);assert.equal(h.run('state.step'),'edit');assert.equal(h.run('state.project.workflow.stages.final.status'),'stale');
});

test('saving one edit in a five-line draft preserves all dialogue, directions and the causal sheet',async()=>{
  const h=harness();h.run(`
    for(let line=3;line<=5;line++)state.project.scenes.push({id:'s'+line,actor_id:'xiaodu',text:'原稿对白'+line,duration:3,visible_actor_ids:['xiaodu'],direction:{line,action:'原稿动作'+line,visible_actor_ids:['xiaodu']}});
    state.project.scenes.forEach((shot,index)=>shot.direction.line=index+1);state.project.script.story_design.beats=state.project.scenes.map((shot,index)=>({line:index+1,role:'bridge',action:'动作'+(index+1),change:'变化'+(index+1)}));
    globalThis.savedPayload=null;api=async(path,options)=>{savedPayload=clone(options.data);return {...clone(state.project),revision:8};};editDialogue('s3','text','把这张饭票留给晚归的人。');
  `);
  await h.run('saveNow()');
  assert.equal(h.run('savedPayload.script.body.split("\\n").length'),5);assert.equal(h.run('savedPayload.scenes.length'),5);assert.equal(h.run('savedPayload.script.scene_directions.length'),5);assert.equal(h.run('savedPayload.script.story_design.beats.length'),5);
  assert.equal(h.run('savedPayload.script.story_design.payoff'),'相互照顾');assert.equal(h.run('state.project.scenes[4].text'),'原稿对白5');assert.equal(h.run('state.project.scenes[4].direction.action'),'原稿动作5');assert.equal(h.run('state.project.scenes[0].video_asset_id'),'v1');assert.equal(h.run('state.project.clips.length'),4);
});

test('causal beats start as compact summaries and orphan associations stay open for repair',()=>{
  const h=harness();h.run(`state.project.script.story_design.beats=[{line:1,role:'hook',action:'按住饭票',change:'对方停住手',because:'收银盒里只剩这一张'},{line:2,role:'turn',action:'递回饭票',change:'让对方看到日期'}];`);
  const markup=h.run('storyBeatsMarkup(true)'),rows=[...markup.matchAll(/<details class="story-beat"[^>]*>/g)].map(match=>match[0]);
  assert.equal(rows.length,2);assert(rows.every(row=>!row.includes(' open')));
  const summaries=[...markup.matchAll(/<summary class="beat-summary">([\s\S]*?)<\/summary>/g)].map(match=>match[1]);assert.equal(summaries.length,2);assert(summaries[0].includes('小都'));assert(summaries[0].includes('进入故事'));assert(summaries[0].includes('先把饭票收起来。'));assert(summaries[0].includes('按住饭票'));assert(summaries[0].includes('对方停住手'));assert(summaries[0].includes('→'));assert(!summaries[0].includes('<textarea'));
  h.run(`state.project.script.story_design.beats[1].line=3;`);assert.match(h.run('storyBeatsMarkup(true)'),/<details class="story-beat"[^>]*data-story-beat="1" open>/);
  const finish=h.run('renderDirectorFinish()');assert(finish.includes('选题提案'));assert(finish.includes('剧情节拍'));assert(finish.includes('字幕草稿与审片记录'));
});

test('local beat redraw preserves expanded rows and opens only the new beat without a page repaint',()=>{
  const h=harness();h.run(`
    state.project.scenes.push({id:'s3',actor_id:'xiaodu',text:'日期是昨天。',direction:{line:3}});state.project.script.story_design.beats=[{line:1,role:'hook',action:'按住饭票',change:'对方停住手'},{line:2,role:'turn',action:'递回饭票',change:'看见日期'}];
    globalThis.expandedRows=[{dataset:{storyBeat:'0'},open:true},{dataset:{storyBeat:'1'},open:false}];document.querySelector('.story-beats').querySelectorAll=()=>expandedRows;globalThis.fullRenders=0;renderEditor=()=>fullRenders++;
    refreshStoryBeatEditor(0,'role');
  `);
  let html=h.nodes.get('.story-beats').outerHTML;assert.match(html,/data-story-beat="0" open>/);assert.match(html,/data-story-beat="1">/);
  h.run('addStoryBeat()');html=h.nodes.get('.story-beats').outerHTML;assert.match(html,/data-story-beat="0" open>/);assert.match(html,/data-story-beat="1">/);assert.match(html,/data-story-beat="2" open>/);assert.equal(h.run('fullRenders'),0);
  h.run(`expandedRows=[{dataset:{storyBeat:'0'},open:false},{dataset:{storyBeat:'1'},open:false},{dataset:{storyBeat:'2'},open:true}];removeStoryBeat(0);`);html=h.nodes.get('.story-beats').outerHTML;assert.match(html,/data-story-beat="0">/);assert.match(html,/data-story-beat="1" open>/);assert.equal(h.run('fullRenders'),0);
  h.run(`editStoryBeat(1,'action','<img> 看清日期');`);assert(h.nodes.get('[data-story-beat="1"] > .beat-summary').innerHTML.includes('&lt;img&gt; 看清日期'));
});

test('a quality finding expands its target causal beat before focusing the compact row',async()=>{
  const h=harness();h.run(`
    state.project.script.story_design.beats=[{line:1,role:'hook',action:'按住饭票',change:'对方停住手'},{line:2,role:'turn',action:'递回饭票',change:'看见日期'}];saveNow=async()=>{};closeDialog=async()=>{};
    globalThis.beatRow=document.querySelector('[data-story-beat="1"]');beatRow.open=false;beatRow.closest=()=>beatRow;beatRow.focus=()=>{globalThis.focusedOpen=beatRow.open;};
  `);
  await h.run(`locateProductionFinding({stage:'script',field:'story_design.beats',line:2})`);assert.equal(h.run('state.step'),'dialogue');assert.equal(h.run('beatRow.open'),true);assert.equal(h.run('focusedOpen'),true);
});

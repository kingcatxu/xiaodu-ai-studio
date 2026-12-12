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
    state.project={id:'director',name:'饭票 <script>unsafe</script>',format:'漫剧',revision:7,width:1080,height:1920,fps:25,settings:{video_engine:'happywan',happywan_mode:'audio_track',story_workflow_version:2,planned_duration:30,opening_strategy:'auto',ending_strategy:'payoff',narrative_style:'grounded',auto_caption:true},script:{body:'小都：先把饭票收起来。\\n店主：我不是为了这顿饭。',story_design:{hook:'一张饭票留下来的原因',setup:'饭票日期',payoff:'相互照顾'}},scenes:[{id:'s1',actor_id:'xiaodu',text:'先把饭票收起来。',duration:4,visible_actor_ids:['xiaodu','owner'],direction:{visible_actor_ids:['xiaodu','owner'],blocking:'两人隔桌相对',interaction:'店主推回饭票',shot_size:'双人中景'},asset_id:'v1',video_asset_id:'v1',media_stale:false},{id:'s2',actor_id:'owner',text:'我不是为了这顿饭。',duration:5,visible_actor_ids:['owner','xiaodu'],direction:{visible_actor_ids:['owner','xiaodu']},asset_id:'v2',video_asset_id:'v2',media_stale:false}],clips:[{id:'c1',track:'video',scene_id:'s1',asset_id:'v1',start:0,duration:4,trim_start:0,volume:1,native_audio:true},{id:'c2',track:'video',scene_id:'s2',asset_id:'v2',start:4,duration:5,trim_start:0,volume:1,native_audio:true},{id:'t1',track:'text',scene_id:'s1',start:0,duration:4,text:'先把饭票收起来。',enabled:true},{id:'t2',track:'text',scene_id:'s2',start:4,duration:5,text:'我不是为了这顿饭。',enabled:true}],workflow:{stages:{script:{status:'approved'},storyboard:{status:'approved'},final:{status:'approved'}},quality:{findings:[{level:'warning',message:'需要核对动机',scene_id:'s1',evidence:'<img onerror=evil>'}]}}};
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
  h.run(`state.dialogDirty=true;state.dialogView='actor';globalThis.reads=0;api=async()=>{reads++;throw new Error('must not load');};confirmAction=async()=>false;`);
  await h.run(`selectProject('another-work')`);
  assert.equal(h.run('reads'),0);
  assert.equal(h.run('state.dialogDirty'),true);
  assert.equal(h.run('state.dialogView'),'actor');
  assert.equal(h.nodes.get('#projectSelect').value,'director');
  assert.equal(h.nodes.get('#projectSelect').disabled,false);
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

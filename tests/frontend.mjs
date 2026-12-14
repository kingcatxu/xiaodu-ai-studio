import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {BRAND_PROFILE} from '../worker/brand-profile.js';

// Test shipped application functions with transport and DOM doubles. Native
// browser navigation/layout are verified separately in the managed preview.
const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
const startup='applyIcons();initEvents();boot().then(()=>{setInterval(poll,2000);});';
const appSource=readFileSync(new URL('../web/app.js',import.meta.url),'utf8');
assert(appSource.includes(startup),'Only the real startup line is suppressed');
const source=appSource.replace(startup,'');
const plain=value=>JSON.parse(JSON.stringify(value));

function environment(){
  const nodes=new Map(),events=new Map(),stored=new Map();
  const node=selector=>{
    if(nodes.has(selector))return nodes.get(selector);
    const classes=new Set(),attrs=new Map();
    const el={innerHTML:'',textContent:'',value:'',style:{},dataset:{},hidden:false,disabled:false,open:false,paused:true,scrollTop:0,options:[],
      classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),toggle(k,on){if(on??!classes.has(k))classes.add(k);else classes.delete(k);}},
      setAttribute:(k,v)=>attrs.set(k,String(v)),getAttribute:k=>attrs.get(k)??null,removeAttribute:k=>attrs.delete(k),hasAttribute:k=>attrs.has(k),
      querySelector:s=>node(selector+' '+s),querySelectorAll:()=>[],append(){},prepend(){},remove(){},focus(){},setSelectionRange(){},scrollIntoView(){},click(){},pause(){this.paused=true;},showModal(){this.open=true;},close(){this.open=false;},addEventListener:(k,fn)=>events.set(selector+':'+k,fn)};
    nodes.set(selector,el);return el;
  };
  class FormDataDouble{
    constructor(form){this.values=Array.isArray(form?.entries)?form.entries.map(p=>[...p]):[];}
    entries(){return this.values[Symbol.iterator]();}get(key){return this.values.find(([name])=>name===key)?.[1]??null;}
    append(key,value){this.values.push([key,value]);}has(key){return this.values.some(([name])=>name===key);}
  }
  let clock=10000;
  const box={console,crypto:globalThis.crypto,structuredClone,Blob,AbortController,DOMException,URL,FormData:FormDataDouble,
    document:{hidden:false,activeElement:null,body:{dataset:{theme:'dark'}},querySelector:node,querySelectorAll:()=>[],createElement:k=>node('new:'+k),addEventListener:(k,fn)=>events.set(k,fn)},
    window:{addEventListener(){},CloudExport:{support:()=>({ok:true,engine:'frame',container:'mp4'}),describeEncoding:()=>({label:'MP4 / 浏览器编码'})}},
    localStorage:{getItem:k=>stored.get(k)??null,setItem:(k,v)=>stored.set(k,String(v))},setTimeout:()=>1,clearTimeout(){},setInterval(){},clearInterval(){},Date:class extends Date{static now(){return clock;}}};
  vm.createContext(box);vm.runInContext(source,box);
  vm.runInContext(`
    state.project={id:'b_current',name:'退款对账 <script>unsafe</script>',format:'情景剧',revision:4,width:1080,height:1920,fps:25,review_status:'pending',settings:{video_engine:'happywan',happywan_mode:'audio_track',auto_caption:false,show_title:false,brand_mark:true,planned_duration:30,cast_actor_ids:['xiaodu','owner']},script:{title:'退款对账',body:'小都：请核对原始记录。',source_ids:[]},scenes:[{id:'scene_1',actor_id:'xiaodu',text:'请核对原始记录。',caption:'请核对原始记录。',duration:3,audio_asset_id:'voice_1'},{id:'scene_2',actor_id:'owner',text:'我把订单与退款凭据找出来。',duration:4}],clips:[]};
    state.actors=[{id:'xiaodu',name:'小都',role:'财税顾问',portrait_url:'/media/xiaodu.png',preview_url:'/media/xiaodu.png',voice:{label:'小都参考音色',voiceId:'fixed_xiaodu',locked:true}},{id:'owner',name:'店主',role:'店铺经营者',portrait_url:'/media/owner.png',voice:{label:'店主参考音色',voiceId:'fixed_owner',locked:true}}];
    state.view='create';state.advancedEditor=true;state.projects=[state.project];state.assets=[{id:'voice_1',kind:'audio',actor_id:'xiaodu',voice_id:'fixed_xiaodu',url:'/media/voice.mp3',duration:3}];
    state.settings={llm:{api_key_configured:true,base_url:'https://ark.cn-beijing.volces.com/api/v3',model:'text_model'},tts:{api_key_configured:true,model:'speech_model'},happywan:{api_key_configured:true,base_url:'https://workspace.cn-beijing.maas.aliyuncs.com',model:'happywan-prime'}};
    state.capabilities={llm:{configured:true,supported:true},tts:{configured:true,supported:true},happywan:{configured:true,supported:true}};
    toast=()=>{};globalThis.panels=[];showDialog=(title,body,footer='',options={})=>panels.push({title,body,footer,options});
  `,box);
  return {box,node,nodes,events,run:code=>vm.runInContext(code,box),advanceClock:ms=>clock+=ms};
}

const nav=html.match(/<nav\b[^>]*id="workspaceSidebar"[\s\S]*?<\/nav>/)?.[0]||'';
assert.deepEqual([...nav.matchAll(/data-view="([^"]+)"/g)].map(m=>m[1]),['home','actors','settings']);
assert.match(nav,/data-action="account-open"/);
assert(!nav.includes('href="/account"'));
assert(!html.includes('class="statusbar"')&&!html.includes('id="queueProgress"'));
assert(nav.includes('id="recentConversations"'));assert(!html.includes('id="projectSelect"'));
for(const marker of ['id="timelineInner"','id="inspectorBody"','data-view="publish"','data-view="knowledge"','data-view="topics"','data-view="script"'])assert(!html.includes(marker),`${marker} must be removed`);
for(const retired of ['function renderHappyWanCompare(','function submitHappyWanComparison(','function renderBatchDialog(','function renderPublishDialog(','function initPointerTimeline('])assert(!source.includes(retired),`${retired} must not survive as a dead route`);
assert(html.includes('/cloud-export.js'));
const ui=environment();
ui.run(`globalThis.pages=[];for(const view of ['create','works','actors','settings']){state.view=view;renderEditor();pages.push({view,body:document.querySelector('#pageContent').innerHTML});}state.view='create';renderExport();renderReviewDialog();globalThis.options=pipelineOptions();`);
for(const p of ui.box.pages){assert(p.body.length>100);assert(!p.body.includes('<script>unsafe</script>'));assert(!p.body.includes('NaN'));}
const settingsPage=ui.box.pages.find(p=>p.view==='settings').body;
assert.deepEqual([...settingsPage.matchAll(/data-provider-section="([^"]+)"/g)].map(m=>m[1]).sort(),['happywan','llm','tts']);
assert(!settingsPage.includes('name="video.')&&!settingsPage.includes('name="publish.'));assert(settingsPage.includes('留空保留')&&settingsPage.includes('完整对白参考'));
const exportPanel=ui.box.panels.find(p=>p.title==='导出成片');assert(!exportPanel.body.includes('value="realtime"'));assert(exportPanel.body.includes('字幕草稿默认关闭'));
assert.equal(ui.box.options.video_engine,'happywan');assert.equal(ui.box.options.happywan_mode,'audio_track');assert.equal(ui.box.options.voice,true);assert.equal(ui.box.options.video,true);assert.equal(ui.box.options.render,true);assert.equal(ui.box.options.regenerate_script,false);assert.equal(ui.box.options.regenerate_storyboard,false);
assert.equal(ui.box.options.casting_mode,'auto');assert(!('actor_ids' in ui.box.options),'Automatic casting must not inherit the legacy owner shortlist');
console.log('B product: four pages, retired routes removed, escaped content, three services, fixed B pipeline and frame-only export.');

const castingRequests=environment();
await castingRequests.run(`(async()=>{globalThis.castRequests=[];state.actors.push({id:'accountantChen',name:'陈姐',role:'会计'});queueSave=()=>{};saveNow=async()=>{state.dirty=false;};renderEditor=()=>{};advanceQueue=async()=>{};refreshState=async()=>{};confirmAction=async()=>true;preparePipelineAudio=()=>({state:'running',close:async()=>{}});api=async(path,options)=>{castRequests.push({path,...options});return {id:'cast_job_'+castRequests.length,project_id:state.project.id,kind:options.data.kind,status:'queued',steps:options.data.kind==='script'?[{kind:'script'},{kind:'storyboard'}]:[],options:options.data.options};};for(const mode of ['auto','manual']){state.project.settings.casting_mode=mode;state.project.settings.cast_actor_ids=['accountantChen'];state.jobs=[];await makeVideo();state.jobs=[];await prepareVoice();state.jobs=[];const scriptJob=await writeScript();state.jobs=[{...scriptJob,status:'completed'}];state.dirty=false;await handleScriptFollowups();state.jobs=[];await handleAction('split-dialogue',{});}globalThis.castOptions=castRequests.filter(r=>r.path==='/jobs').map(r=>({kind:r.data.kind,options:r.data.options}));})()`);
assert.deepEqual(Array.from(castingRequests.box.castOptions,r=>r.kind),['pipeline','voice','script','storyboard','pipeline','voice','script','storyboard']);
for(const request of castingRequests.box.castOptions.slice(0,4)){assert.equal(request.options.casting_mode,'auto');assert(!('actor_ids'in request.options)&&!('actor_id'in request.options),`${request.kind} must leave the full roster available in auto mode`);}
for(const request of castingRequests.box.castOptions.slice(4)){assert.equal(request.options.casting_mode,'manual');assert.deepEqual(Array.from(request.options.actor_ids),['xiaodu','accountantChen']);}
console.log('Casting requests: pipeline, script, voice, split and follow-up all omit actor restrictions in auto and carry the explicit manual cast.');

const scriptFailure=environment();
await scriptFailure.run(`(async()=>{
  state.project.clips=[{id:'draft_audio_clip',track:'audio',asset_id:'voice_1',scene_id:'scene_1',start:0,duration:3}];
  globalThis.draftBeforeScript=clone(state.project);globalThis.scriptFailureRequests=[];
  confirmAction=async()=>true;renderEditor=()=>{};advanceQueue=async()=>{};
  api=async(path,options)=>{scriptFailureRequests.push({path,...options});if(options.method==='PATCH')return {...clone(state.project),revision:state.project.revision+1};throw new Error('脚本预算不足，请缩短台词。');};
  try{await writeScript();}catch(error){globalThis.scriptRejectedMessage=error.message;}
  globalThis.draftAfterRejection=clone(state.project);
  api=async(path,options)=>{scriptFailureRequests.push({path,...options});return {id:'failed_script_job',project_id:state.project.id,kind:'script',status:'queued',options:options.data.options};};
  const job=await writeScript();globalThis.draftWhileScriptQueued=clone(state.project);
  job.status='failed';job.error='生成台词超出预算';await handleScriptFollowups();
  globalThis.draftAfterScriptFailure=clone(state.project);globalThis.failedScriptFollowupPending=state.scriptFollowups.has(job.id);
})()`);
assert.equal(scriptFailure.box.scriptRejectedMessage,'脚本预算不足，请缩短台词。');
for(const snapshot of ['draftAfterRejection','draftWhileScriptQueued','draftAfterScriptFailure'])assert.deepEqual(scriptFailure.box[snapshot],scriptFailure.box.draftBeforeScript,`${snapshot} must retain the existing script, dialogue, references and clips`);
assert.deepEqual(Array.from(scriptFailure.box.scriptFailureRequests,r=>({path:r.path,method:r.method,kind:r.data?.kind})),[{path:'/jobs',method:'POST',kind:'script'},{path:'/jobs',method:'POST',kind:'script'}],'A failed regeneration must neither save an emptied draft nor start a storyboard replacement');
assert.equal(scriptFailure.box.failedScriptFollowupPending,false);
console.log('Script regeneration: rejected submission and failed model jobs preserve the existing draft and clips; replacement waits for successful script generation.');
await scriptFailure.run(`(async()=>{
  globalThis.scriptRetryRequests=[];const retried={id:'retried_script_job',project_id:state.project.id,kind:'script',status:'queued',steps:[{kind:'script'},{kind:'storyboard'}],options:{mode:'ai',casting_mode:'auto'}};
  api=async(path,options={})=>{
    scriptRetryRequests.push({path,...options});
    if(path==='/jobs/failed_script_job/retry')return {job:retried};
    if(path.startsWith('/bootstrap'))return {project:clone(state.project),jobs:[clone(retried)]};
    if(path==='/jobs'&&options.data?.kind==='storyboard')return {id:'retried_script_storyboard',project_id:state.project.id,kind:'storyboard',status:'queued',options:options.data.options};
    throw new Error('Unexpected retry request: '+path);
  };
  const next=await retryJob('failed_script_job');globalThis.retriedScriptFollowupPending=state.scriptFollowups.has(next.id);
  state.jobs.find(j=>j.id===next.id).status='completed';await handleScriptFollowups();
  globalThis.retryFollowupFinished=!state.scriptFollowups.has(next.id);globalThis.retryStoryboard=state.jobs.some(j=>j.id==='retried_script_storyboard');
})()`);
assert.equal(scriptFailure.box.retriedScriptFollowupPending,false,'New script jobs already include storyboard and need no browser follow-up');
assert.deepEqual(Array.from(scriptFailure.box.scriptRetryRequests,r=>r.path),['/jobs/failed_script_job/retry','/bootstrap?project_id=b_current']);
assert.equal(scriptFailure.box.retryStoryboard,false);assert.equal(scriptFailure.box.retryFollowupFinished,true);
console.log('Atomic script retry: script + storyboard jobs never enqueue an extra storyboard after completion.');

const castingUi=environment();
castingUi.run(`queueSave=()=>{};renderEditor=()=>{};state.actors.push({id:'accountantChen',name:'陈姐',role:'会计',preview_url:'/media/chen-current.png'});state.project.scenes=[];state.project.script={body:''};globalThis.castingPending=castingSetupMarkup();globalThis.pendingDefaultCast=defaultCast();state.project.script={body:'小都：这笔差额要逐笔核对。\\n陈姐：我来核对退款凭据。',casting:{mode:'auto',actor_ids:['xiaodu','accountantChen'],source:'llm',reasons:[{actor_id:'xiaodu',reason:'栏目主持与经营建议'},{actor_id:'accountantChen',reason:'会计负责核对 <凭据>，推动差额解释。'}]}};state.project.scenes=[{id:'cast_xiaodu',actor_id:'xiaodu',text:'这笔差额要逐笔核对。'},{id:'cast_chen',actor_id:'accountantChen',text:'我来核对退款凭据。'}];state.project.settings.actor_visual_snapshots={accountantChen:{portrait_asset_id:'chen_saved'}};state.assets.push({id:'chen_saved',kind:'image',url:'/media/chen-saved.png'});globalThis.castingMatched=castingResultMarkup();globalThis.beforeCastingMode={scenes:clone(state.project.scenes),script:clone(state.project.script)};setCastingMode('manual',['owner']);globalThis.manualCastingSettings=clone(state.project.settings);globalThis.currentCastWhileManual=currentCast();setCastingMode('auto');globalThis.afterCastingMode={scenes:clone(state.project.scenes),script:clone(state.project.script)};state.project.script.casting.inferred=true;globalThis.castingInferred=castingResultMarkup();delete state.project.script.casting;state.project.clips=[{track:'video',native_audio:true,asset_id:'finished'}];globalThis.historyBeforeCasting=clone(state.project);setCastingMode('manual',['owner']);globalThis.historyAfterCasting=clone(state.project);globalThis.historyCasting=castingSetupMarkup();`);
assert(castingUi.box.castingPending.includes('AI 自动选角')&&castingUi.box.castingPending.includes('配角待剧情匹配'));
assert(/<details class="detail-section casting-override">/.test(castingUi.box.castingPending));
assert(!/value="owner" checked/.test(castingUi.box.castingPending));assert.deepEqual(Array.from(castingUi.box.pendingDefaultCast),['xiaodu']);
assert(castingUi.box.castingMatched.includes('当前剧本的 AI 选角')&&castingUi.box.castingMatched.includes('会计负责核对 &lt;凭据&gt;'));
assert(castingUi.box.castingMatched.includes('/media/chen-saved.png')&&!castingUi.box.castingMatched.includes('/media/chen-current.png'));
assert(!castingUi.box.castingMatched.includes('店主'),'Displayed casting must follow actual dialogue, not the old settings shortlist');
assert.deepEqual(castingUi.box.beforeCastingMode,castingUi.box.afterCastingMode,'Changing selection mode must not rewrite dialogue or script');
assert.equal(castingUi.box.manualCastingSettings.casting_mode,'manual');assert.deepEqual(Array.from(castingUi.box.manualCastingSettings.cast_actor_ids),['xiaodu','owner']);assert.deepEqual(Array.from(castingUi.box.currentCastWhileManual),['xiaodu','accountantChen']);
assert(castingUi.box.castingInferred.includes('从生成对白识别')&&!castingUi.box.castingInferred.includes('会计负责核对'));
assert.deepEqual(castingUi.box.historyAfterCasting,castingUi.box.historyBeforeCasting);assert(castingUi.box.historyCasting.includes('本片实际参演')&&!castingUi.box.historyCasting.includes('按剧情匹配')&&!castingUi.box.historyCasting.includes('name="cast_actor_ids"'));
console.log('Casting UI: pending auto selection is honest, model reasons are escaped, snapshots render, manual mode preserves lines, and history shows actual actors only.');

const castingEdits=environment();
castingEdits.run(`initEvents();globalThis.castingSaves=0;queueSave=()=>castingSaves++;renderEditor=()=>{};state.actors.push({id:'accountantChen',name:'陈姐',role:'会计'});state.project.script.casting={mode:'auto',actor_ids:['xiaodu','owner'],source:'llm',reasons:[{actor_id:'owner',reason:'旧剧情原因'}]};globalThis.dialoguesBeforeCast=clone(state.project.scenes);`);
castingEdits.box.document.querySelectorAll=selector=>selector==='#topicSetupForm [name=cast_actor_ids]:checked'?[{value:'accountantChen'}]:[];
await castingEdits.events.get('change')({target:{name:'cast_actor_ids',tagName:'INPUT',dataset:{},closest:()=>null}});
assert.equal(castingEdits.run('state.project.settings.casting_mode'),'manual');assert.deepEqual(plain(castingEdits.run('state.project.settings.cast_actor_ids')),['xiaodu','accountantChen']);assert.deepEqual(plain(castingEdits.run('state.project.scenes')),plain(castingEdits.box.dialoguesBeforeCast));assert.equal(castingEdits.box.castingSaves,1);
await castingEdits.events.get('change')({target:{name:'manual_casting',checked:false,tagName:'INPUT',dataset:{},closest:()=>null}});
assert.equal(castingEdits.run('state.project.settings.casting_mode'),'auto');
castingEdits.run(`editDialogue('scene_2','actor_id','accountantChen');globalThis.castingAfterActorEdit=state.project.script.casting;state.project.script.casting={mode:'auto',actor_ids:['xiaodu','accountantChen'],source:'llm',reasons:[{actor_id:'accountantChen',reason:'旧剧情原因'}]};editDialogue('scene_2','text','新的业务冲突需要重新解释。');globalThis.castingAfterTextEdit=state.project.script.casting;state.project.script.casting={mode:'auto',actor_ids:['xiaodu','accountantChen'],source:'llm'};`);
assert.equal(castingEdits.box.castingAfterActorEdit,undefined);assert.equal(castingEdits.box.castingAfterTextEdit,undefined);
castingEdits.events.get('input')({target:{value:'小都：换一个全新的故事。',dataset:{},closest:()=>null,hasAttribute:name=>name==='data-script-raw'}});
assert.equal(castingEdits.run('state.project.script.casting'),undefined);
console.log('Casting edits: checkbox selection explicitly enables manual mode and saves, while handwritten dialogue invalidates old AI reasons.');

const automaticProject=environment();
automaticProject.box.newAutomaticForm={getAttribute:name=>name==='id'?'newProjectForm':null,entries:[['name','用工合同里的误会'],['format','情景剧']]};
await automaticProject.run(`(async()=>{globalThis.newCastingRequests=[];saveNow=async()=>{};closeDialog=async()=>{};boot=async()=>{};api=async(path,options)=>{newCastingRequests.push({path,...options});return {id:'automatic_project'};};await handleSubmit(newAutomaticForm);})()`);
assert(!automaticProject.box.newCastingRequests.some(request=>request.path==='/projects'));assert.equal(automaticProject.run('state.view'),'home');
const automaticSettings=plain(automaticProject.run("homeProjectData('用工合同里的误会','home_contract_check').settings"));
assert.equal(automaticSettings.casting_mode,'auto');assert(!('cast_actor_ids'in automaticSettings));
console.log('Creation entry returns home without creating a project; first-message defaults keep automatic casting and no manual shortlist.');

const topicRequests=environment();
await topicRequests.run(`(async()=>{globalThis.topicRequestCalls=[];state.project.name='设备欠款为什么核对';state.project.settings.production_brief='只围绕这笔设备账款';saveNow=async()=>{};renderEditor=()=>{};advanceQueue=async()=>{};api=async(path,options)=>{topicRequestCalls.push({path,...options});return {id:'topic_job_'+topicRequestCalls.length,project_id:state.project.id,kind:'topics',status:'queued',options:options.data.options};};await handleAction('suggest-topics',{});state.jobs=[];state.project.settings.topic_direction='  新开餐饮店的员工与股东冲突  ';await handleAction('suggest-topics',{});})()`);
const broadTopics=topicRequests.box.topicRequestCalls[0].data.options,focusedTopics=topicRequests.box.topicRequestCalls[1].data.options;
assert.equal(broadTopics.count,6);assert.equal(broadTopics.topic_scope,'broad');assert(!('angle'in broadTopics));assert(!JSON.stringify(broadTopics).includes('设备')&&!JSON.stringify(broadTopics).includes('核对'));
assert.equal(focusedTopics.count,6);assert.equal(focusedTopics.topic_scope,'focused');assert.equal(focusedTopics.angle,'新开餐饮店的员工与股东冲突');
const topicBatch=environment();
topicBatch.run(`state.topics=[...Array.from({length:6},(_,i)=>({id:'new_topic_'+i,title:'不同故事 '+i,category:['company','partnership','employment','contract','operations','finance'][i],story_structure:'reversal',hook_type:'dialogue',conflict:'这份 <合同> 引发了具体分歧。',status:'idea',batch_id:'new_batch',created_at:'2026-12-11T23:00:00Z'})),...Array.from({length:6},(_,i)=>({id:'old_topic_'+i,title:'较早故事 '+i,status:'idea',batch_id:'old_batch',created_at:'2026-12-10T23:00:00Z'}))];globalThis.topicBatchMarkup=topicSuggestionsMarkup(true);globalThis.topicDirectionMarkup=renderTopicStep();delete state.topics[0].batch_id;state.topics=state.topics.slice(0,6).map(t=>({...t,batch_id:undefined}));state.jobs=[{id:'legacy_topics',kind:'topics',status:'completed',result:{topics:clone(state.topics)}}];globalThis.legacyTopicBatch=topicGroups().latest.map(t=>t.id);`);
const latestTopicsMarkup=topicBatch.box.topicBatchMarkup.split('<summary>较早选题')[0];
assert.equal((latestTopicsMarkup.match(/data-action="use-topic"/g)||[]).length,6);for(let i=0;i<6;i++)assert(latestTopicsMarkup.includes(`data-id="new_topic_${i}"`));assert(!latestTopicsMarkup.includes('old_topic_'));
assert(topicBatch.box.topicBatchMarkup.includes('较早选题 · 6 条'));assert(topicBatch.box.topicBatchMarkup.includes('拒绝违规委托与止损')&&topicBatch.box.topicBatchMarkup.includes('反转 · 对白开场')&&topicBatch.box.topicBatchMarkup.includes('&lt;合同&gt;'));
assert(topicBatch.box.topicDirectionMarkup.includes('指定选题方向（可选）')&&topicBatch.box.topicDirectionMarkup.includes('data-project-setting="topic_direction"'));assert.equal(topicBatch.box.legacyTopicBatch.length,6);
console.log('Topic suggestions: one click requests six broad stories without current-title anchoring, explicit direction is independent, and the full newest batch remains visible.');

const topicReplacement=environment();
await topicReplacement.run(`(async()=>{
  state.project.script.source_ids=['old_source'];state.project.clips=[{id:'kept_clip',track:'audio',asset_id:'voice_1'}];
  state.topics=[{id:'clinic_topic',title:'诊所排班的误会',angle:'唐医生与前台核实排班安排',format:'情景剧',source_ids:['new_source'],content_type:'knowledge_explainer',content_region:'shenzhen'}];
  globalThis.beforeTopic={script:clone(state.project.script),scenes:clone(state.project.scenes),clips:clone(state.project.clips)};
  globalThis.topicSaves=[];queueSave=()=>{};renderEditor=()=>{};advanceQueue=async()=>{};
  saveNow=async()=>{topicSaves.push(clone(state.project));state.dirty=false;};
  await handleAction('use-topic',{dataset:{id:'clinic_topic'}});
  globalThis.changedTopic=clone(state.project);globalThis.rewriteOptions=pipelineOptions();
  globalThis.rewriteLabel=createActionLabel();globalThis.rewriteNotice=draftUpdateMarkup();
  globalThis.unsafeDraftRequests=[];api=async(path,options)=>{unsafeDraftRequests.push({path,...options});throw new Error('Unexpected request');};
  globalThis.staleActions=[];
  for(const action of [()=>prepareVoice(),()=>handleAction('split-dialogue',{}),()=>submitJob('video',{}),()=>handleAction('add-dialogue',{})]){try{await action();}catch(error){staleActions.push(error.message);}}
  globalThis.oldDraftMarkup=renderDialogueStep();
  // Clicking the selected topic must preserve a subsequent custom brief.
  state.project.settings.production_brief='用户继续补充的诊所剧情';const beforeSame=clone(state.project),savedBefore=topicSaves.length;
  await handleAction('use-topic',{dataset:{id:'clinic_topic'}});
  globalThis.sameTopicKept=JSON.stringify(beforeSame)===JSON.stringify(state.project)&&savedBefore===topicSaves.length;
  // A rejected rewrite must preserve both the pending intent and every old artifact.
  api=async()=>{throw new Error('文本模型暂时不可用');};
  try{await writeScript();}catch(error){globalThis.rewriteError=error.message;}
  globalThis.afterRewriteFailure=clone(state.project);
})()`);
assert.equal(topicReplacement.box.changedTopic.name,'诊所排班的误会');assert.equal(topicReplacement.box.changedTopic.settings.script_needs_rewrite,true);
for(const key of ['script','scenes','clips'])assert.deepEqual(topicReplacement.box.changedTopic[key],topicReplacement.box.beforeTopic[key],`Selecting another topic preserves the old ${key} until successful replacement`);
assert.equal(topicReplacement.box.topicSaves[0].settings.script_needs_rewrite,true,'Pending rewrite survives persistence and reload');
assert.equal(topicReplacement.box.rewriteOptions.regenerate_script,true);assert.equal(topicReplacement.box.rewriteOptions.regenerate_storyboard,true);assert.equal(topicReplacement.box.rewriteOptions.generate_topic,false);
assert.equal(topicReplacement.box.rewriteOptions.topic_id,'clinic_topic');assert.equal(topicReplacement.box.rewriteOptions.angle,'唐医生与前台核实排班安排');
assert.equal(topicReplacement.box.rewriteOptions.content_type,'knowledge_explainer');assert.equal(topicReplacement.box.rewriteOptions.content_region,'shenzhen');
assert.equal(topicReplacement.box.rewriteLabel,'按新要求重写并制作');assert(topicReplacement.box.rewriteNotice.includes('旧稿待更新'));
assert.equal(topicReplacement.box.unsafeDraftRequests.length,0);assert.equal(topicReplacement.box.staleActions.length,4);for(const message of topicReplacement.box.staleActions)assert.match(message,/请先按新要求生成对白脚本/);
assert(/data-action="prepare-voice" disabled/.test(topicReplacement.box.oldDraftMarkup));assert(/data-dialogue-field="text"[^>]* disabled/.test(topicReplacement.box.oldDraftMarkup));
assert.equal(topicReplacement.box.sameTopicKept,true);assert.equal(topicReplacement.box.rewriteError,'文本模型暂时不可用');assert.equal(topicReplacement.box.afterRewriteFailure.settings.script_needs_rewrite,true);
for(const key of ['script','scenes','clips'])assert.deepEqual(topicReplacement.box.afterRewriteFailure[key],topicReplacement.box.beforeTopic[key]);
console.log('Topic replacement: pending intent is persisted, old dialogue/sources/audio survive rejection, and direct production cannot bypass the required rewrite.');

for(const [name,operation]of [
  ['theme',`p.name='新的经营故事'`],['brief',`p.settings.production_brief='客户临时修改研发验收条件'`],
  ['format',`p.format='小故事'`],['duration',`p.settings.planned_duration=20`]
]){
  const changed=environment();changed.run(`queueSave=()=>{};globalThis.originalContent={script:clone(state.project.script),scenes:clone(state.project.scenes)};recordEdit(p=>{${operation}});globalThis.changedDraft=clone(state.project);globalThis.forcedPipeline=pipelineOptions();`);
  assert.equal(changed.box.changedDraft.settings.script_needs_rewrite,true,`${name} change must invalidate existing script intent`);
  assert.equal(changed.box.forcedPipeline.regenerate_script,true);assert.equal(changed.box.forcedPipeline.regenerate_storyboard,true);
  assert.deepEqual(changed.box.changedDraft.script,changed.box.originalContent.script);assert.deepEqual(changed.box.changedDraft.scenes,changed.box.originalContent.scenes);
}
const harmlessEdits=environment();
harmlessEdits.run(`queueSave=()=>{};recordEdit(p=>{p.name=p.name;p.settings.planned_duration='30';});recordEdit(p=>{p.settings.theme='light';p.settings.happywan_resolution='1080P';p.settings.effects_style='subtle';p.settings.topic_direction='餐饮经营';});globalThis.harmlessPending=needsScriptRewrite();state.project.scenes=[];state.project.script={body:''};recordEdit(p=>{p.name='全新空白项目';p.settings.production_brief='新的故事方向';});globalThis.emptyPending=needsScriptRewrite();`);
assert.equal(harmlessEdits.box.harmlessPending,false);assert.equal(harmlessEdits.box.emptyPending,false);
const creativeEvents=environment();creativeEvents.run(`initEvents();queueSave=()=>{};`);
creativeEvents.events.get('input')({target:{tagName:'TEXTAREA',dataset:{projectSetting:'production_brief'},value:'通过真实输入更新研发验收剧情',closest:()=>null,hasAttribute:()=>false}});
assert.equal(creativeEvents.run('state.project.settings.script_needs_rewrite'),true);assert(creativeEvents.node('#draftUpdateNotice').innerHTML.includes('旧稿待更新'));
console.log('Creative inputs: theme, brief, format and duration invalidate old content; equivalent values, presentation settings and empty projects do not.');

const legacyFollowup=environment();
await legacyFollowup.run(`(async()=>{
  globalThis.legacyStoryboardCalls=[];const original=clone(state.project);
  const legacy={id:'legacy_script',project_id:original.id,project_revision:3,kind:'script',status:'completed',steps:[{kind:'script',status:'completed'}],result:{output_revision:original.revision,project_patch:{script:clone(original.script)}}};
  state.jobs=[legacy];trackScriptFollowup(legacy);state.project={...clone(original),id:'another_project'};
  await handleScriptFollowups();globalThis.keptAcrossProject=state.scriptFollowups.has(legacy.id);
  state.project=original;saveNow=async()=>{};renderEditor=()=>{};advanceQueue=async()=>{};
  api=async(path,options)=>{legacyStoryboardCalls.push({path,...options});return {id:'legacy_storyboard',project_id:original.id,project_revision:original.revision,kind:'storyboard',status:'queued',options:options.data.options};};
  await handleScriptFollowups();await handleScriptFollowups();globalThis.legacyPending=state.scriptFollowups.has(legacy.id);
  // A reload can infer the successful legacy script, but must not retry an existing failed follow-up.
  state.scriptFollowups=new Set();state.jobs.find(job=>job.id==='legacy_storyboard').status='failed';await handleScriptFollowups();
  globalThis.afterLegacyRefreshCalls=legacyStoryboardCalls.length;
  // A later edit/revision or different script must never be overwritten by historical follow-up.
  state.jobs=[legacy];state.scriptFollowups=new Set();state.project.revision++;await handleScriptFollowups();state.project.revision--;state.project.script.body='这是用户后来编辑的对白';trackScriptFollowup(legacy);await handleScriptFollowups();
  globalThis.afterUnrelatedChanges=legacyStoryboardCalls.length;
})()`);
assert.equal(legacyFollowup.box.keptAcrossProject,true);assert.equal(legacyFollowup.box.legacyStoryboardCalls.length,1);assert.equal(legacyFollowup.box.legacyPending,false);
assert.equal(legacyFollowup.box.legacyStoryboardCalls[0].data.options.source_script_job_id,'legacy_script');assert.equal(legacyFollowup.box.legacyStoryboardCalls[0].data.expected_revision,4);
assert.equal(legacyFollowup.box.afterLegacyRefreshCalls,1);assert.equal(legacyFollowup.box.afterUnrelatedChanges,1);
console.log('Legacy script recovery: cross-project completion stays pending, version-matched work resumes once, and failed follow-ups or later edits never auto-repeat.');

const rememberedWork=environment();
await rememberedWork.run(`(async()=>{
  globalThis.bootRequests=[];const base=clone(state.project),remembered={...clone(base),id:'remembered_work'};
  const legacy={id:'remembered_script',project_id:remembered.id,kind:'script',status:'completed',steps:[{kind:'script'}],result:{output_revision:remembered.revision,project_patch:{script:clone(remembered.script)}}};
  renderEditor=()=>{};localStorage.setItem('xiaodu-current-project',remembered.id);
  api=async path=>{bootRequests.push(path);const project=path.endsWith('remembered_work')?remembered:base;return {project:clone(project),projects:[clone(base),clone(remembered)],jobs:[clone(legacy)]};};
  await boot();globalThis.bootSelected=state.project.id;globalThis.reloadFollowup=state.scriptFollowups.has(legacy.id);
  await boot(base.id);globalThis.explicitSelected=localStorage.getItem('xiaodu-current-project');
  localStorage.setItem('xiaodu-current-project','deleted_work');await boot();globalThis.fallbackRemembered=localStorage.getItem('xiaodu-current-project');
})()`);
assert.equal(rememberedWork.box.bootRequests[0],'/bootstrap?project_id=remembered_work');assert.equal(rememberedWork.box.bootSelected,'remembered_work');assert.equal(rememberedWork.box.reloadFollowup,true);
assert.equal(rememberedWork.box.explicitSelected,'b_current');assert.equal(rememberedWork.box.fallbackRemembered,'b_current');
console.log('Refresh: last selected work is requested, explicit selection wins, deleted work falls back safely, and an unfinished legacy split is rediscovered.');

const dialogueDetails=environment();
dialogueDetails.run(`state.project.scenes=[{id:'intro',brand_role:'intro',actor_id:'xiaodu',text:'大家好，我是小都。'},{id:'body',actor_id:'xiaodu',text:'核 对，字！'.repeat(4),direction:{setting:'诊所 <前台>',action:'递出 <排班表>',camera:'平稳推进',effect_hint:'轻提示'}},{id:'outro',brand_role:'outro',actor_id:'xiaodu',text:'关注小都，企业经营不迷路。'}];globalThis.metrics=dialogueBudget();globalThis.budgetMarkup=dialogueBudgetMarkup();globalThis.directionMarkup=dialogueRowMarkup(state.project.scenes[1],1,true);globalThis.noDirection=sceneDirectionMarkup({text:'旧对白'});state.project.scenes[1].text='字'.repeat(81);globalThis.overBudget=dialogueBudgetMarkup();state.project.scenes=[];state.project.script={body:'小都：'+'字'.repeat(12)};globalThis.unsplitBudget=dialogueBudgetMarkup();`);
assert.equal(dialogueDetails.box.metrics.characters,12);assert.equal(dialogueDetails.box.metrics.budget,80);assert.equal(dialogueDetails.box.metrics.segments,1);
assert(dialogueDetails.box.budgetMarkup.includes('正文 12 / 80 净字')&&dialogueDetails.box.budgetMarkup.includes('固定片头片尾另计')&&dialogueDetails.box.budgetMarkup.includes('实际时长以配音为准'));
assert(dialogueDetails.box.directionMarkup.includes('诊所 &lt;前台&gt;')&&dialogueDetails.box.directionMarkup.includes('递出 &lt;排班表&gt;')&&dialogueDetails.box.directionMarkup.includes('平稳推进'));assert(!dialogueDetails.box.directionMarkup.includes('<排班表>'));assert.equal(dialogueDetails.box.noDirection,'');
assert(dialogueDetails.box.overBudget.includes('超过当前目标的建议预算 1 净字'));assert(dialogueDetails.box.unsplitBudget.includes('正文 12 / 80 净字')&&dialogueDetails.box.unsplitBudget.includes('待整理为角色对白'));
console.log('Dialogue details: net body characters exclude protected bookends/punctuation/names; actual speech stays qualified and optional scene directions remain escaped.');

const brandedStudio=environment();brandedStudio.box.brandFixture=JSON.parse(JSON.stringify(BRAND_PROFILE));
brandedStudio.run(`state.brand_profile=clone(brandFixture);state.actors[0].voice={label:'Vivi 2.0',voiceId:'zh_female_vv_uranus_bigtts',model:'doubao-seed-tts-2.0',speed:1,pitch:0};state.actors[0].active_visual_version_id='xiaodu_anime_v5';state.actors[0].visual_versions=[{id:'xiaodu_anime_v5',label:'小都 · 精修中国数字漫剧版'}];globalThis.voiceBeforeBrand=clone(state.actors[0].voice);globalThis.brandCard=brandProfileMarkup();globalThis.brandLauncher=brandLaunchMarkup();renderSettingsPage();globalThis.brandSettings=document.querySelector('#pageContent').innerHTML;state.project.settings.content_type='brand_intro';state.project.settings.content_region='shenzhen';state.project.settings.casting_mode='manual';state.project.settings.cast_actor_ids=['owner'];state.project.scenes=[];state.project.script={body:''};globalThis.brandCasting=castingSetupMarkup();globalThis.brandOptions=castingOptions();globalThis.brandTypeHelp=contentSetupMarkup();state.project.settings.template_id='EP000';state.project.script={body:'小都：这是已提供的公司品牌资料。',mode:'manual'};globalThis.templateNotice=brandDraftMarkup();state.project.settings.content_type='knowledge_explainer';globalThis.knowledgeHelp=contentSetupMarkup();globalThis.voiceAfterBrand=clone(state.actors[0].voice);`);
for(const markup of [brandedStudio.box.brandCard,brandedStudio.box.brandLauncher]){
  assert(markup.includes('深圳市子都信息咨询有限公司'));
  assert(markup.includes('把财税讲明白，让经营少走弯路。'));
  assert(!markup.includes('先说条件，再说财税'));
}
assert(brandedStudio.box.brandCard.includes('财税代理 / 工商代办')&&brandedStudio.box.brandCard.includes('Vivi 2.0')&&brandedStudio.box.brandCard.includes('xiǎo dū'));
assert(brandedStudio.box.brandCard.includes('小都 · 精修中国数字漫剧版')&&brandedStudio.box.brandCard.includes('新人物待样片确认'));
assert(brandedStudio.box.brandCard.includes('抖音 · 待接入发布')&&brandedStudio.box.brandCard.includes('未自动发布'));
assert(brandedStudio.box.brandSettings.includes('服务连接')&&!brandedStudio.box.brandSettings.includes('aria-label="品牌资料"'),'Connection settings stay separate from production forms');assert(brandedStudio.box.brandLauncher.includes('制作品牌介绍 EP000'));
assert.equal(brandedStudio.box.brandOptions.casting_mode,'auto');assert(!('actor_ids'in brandedStudio.box.brandOptions));
assert(brandedStudio.box.brandCasting.includes('小都单人介绍')&&brandedStudio.box.brandCasting.includes('唯一参演'));assert(!brandedStudio.box.brandCasting.includes('name="cast_actor_ids"')&&!brandedStudio.box.brandCasting.includes('配角待剧情匹配'));
assert(brandedStudio.box.templateNotice.includes('启动包品牌草稿')&&!brandedStudio.box.templateNotice.includes('AI 生成'));
assert(brandedStudio.box.knowledgeHelp.includes('深圳当地口径')&&brandedStudio.box.knowledgeHelp.includes('适用条件'));assert.deepEqual(brandedStudio.box.voiceAfterBrand,brandedStudio.box.voiceBeforeBrand);
const contentEvents=environment();contentEvents.run(`initEvents();queueSave=()=>{};renderEditor=()=>{};globalThis.contentBefore=clone(state.project);`);
await contentEvents.events.get('change')({target:{tagName:'SELECT',dataset:{projectSetting:'content_type'},value:'brand_intro',closest:()=>null}});
assert.equal(contentEvents.run('state.project.settings.content_type'),'brand_intro');assert.equal(contentEvents.run('state.project.format'),'口播');assert.equal(contentEvents.run('state.project.settings.script_needs_rewrite'),true);
assert.deepEqual(plain(contentEvents.run('state.project.script')),plain(contentEvents.box.contentBefore.script));assert.deepEqual(plain(contentEvents.run('state.project.scenes')),plain(contentEvents.box.contentBefore.scenes));
contentEvents.run(`delete state.project.settings.script_needs_rewrite;`);
await contentEvents.events.get('change')({target:{tagName:'SELECT',dataset:{projectSetting:'content_region'},value:'shenzhen',closest:()=>null}});
assert.equal(contentEvents.run('state.project.settings.script_needs_rewrite'),true);assert.equal(contentEvents.run('pipelineOptions().content_region'),'shenzhen');
console.log('Brand workspace: company/motto/read-only profile, real current voice, candidate visual status, nationwide/Shenzhen scope and single-host introduction stay within the existing four pages.');

const brandGeneration=environment();
brandGeneration.run(`state.project.scenes=[];state.project.script={body:''};state.project.settings.content_type='brand_intro';globalThis.brandGenerationSummary=renderGenerateStep();state.project.settings.content_type='business_story';globalThis.storyGenerationSummary=renderGenerateStep();`);
assert(brandGeneration.box.brandGenerationSummary.includes('小都单人主讲')&&!brandGeneration.box.brandGenerationSummary.includes('配角由 AI 匹配'));
assert(brandGeneration.box.storyGenerationSummary.includes('小都固定 · 配角由 AI 匹配')&&!brandGeneration.box.storyGenerationSummary.includes('小都单人主讲'));
console.log('Generation summary: an unsplit brand introduction promises one host; business stories retain automatic supporting casting.');

const brandCreation=environment();
await brandCreation.run(`(async()=>{
  globalThis.brandCreationCalls=[];globalThis.originalBrandProject=clone(state.project);const template={...clone(state.project),id:'brand_ep000',name:'EP000｜小都说财税 · 品牌介绍',settings:{...state.project.settings,content_type:'brand_intro',template_id:'EP000'},script:{body:'小都：这是公司的品牌介绍草稿。',mode:'manual'},scenes:[]};
  saveNow=async()=>{};closeDialog=async()=>{};renderEditor=()=>{};let fail=true;
  api=async(path,options)=>{brandCreationCalls.push({path,...options});if(fail){fail=false;throw new Error('Network response missing');}return clone(template);};
  boot=async(id)=>{state.project=clone(template);return {project:state.project};};
  try{await createBrandIntro();}catch(error){globalThis.brandCreationError=error.message;}
  globalThis.afterBrandFailure=clone(state.project);globalThis.pendingBrandRequest=state.brandIntroRequest.request_id;
  await Promise.all([createBrandIntro(),createBrandIntro()]);globalThis.createdBrandProject=clone(state.project);globalThis.brandCreationState={busy:state.brandIntroBusy,request:state.brandIntroRequest};
})()`);
assert.equal(brandCreation.box.brandCreationError,'Network response missing');assert.deepEqual(brandCreation.box.afterBrandFailure,brandCreation.box.originalBrandProject);
assert.equal(brandCreation.box.brandCreationCalls.length,2);for(const request of brandCreation.box.brandCreationCalls){assert.equal(request.path,'/projects/brand-intro');assert.equal(request.method,'POST');assert.equal(request.data.request_id,brandCreation.box.pendingBrandRequest);}
assert.equal(brandCreation.box.createdBrandProject.id,'brand_ep000');assert.equal(brandCreation.box.createdBrandProject.settings.content_type,'brand_intro');assert.equal(brandCreation.box.createdBrandProject.script.mode,'manual');
assert.deepEqual(plain(brandCreation.box.brandCreationState),{busy:false,request:null});assert(!brandCreation.box.brandCreationCalls.some(request=>request.path==='/jobs'));
const brandOpenRecovery=environment();
await brandOpenRecovery.run(`(async()=>{globalThis.createdTemplatePosts=0;globalThis.templateLoadAttempts=0;saveNow=async()=>{};closeDialog=async()=>{};renderEditor=()=>{};api=async()=>{createdTemplatePosts++;return {id:'created_brand_template'};};boot=async id=>{templateLoadAttempts++;if(templateLoadAttempts===1)return;state.project={...state.project,id,settings:{...state.project.settings,content_type:'brand_intro'}};return {project:state.project};};try{await createBrandIntro();}catch{}await createBrandIntro();})()`);
assert.equal(brandOpenRecovery.box.createdTemplatePosts,1);assert.equal(brandOpenRecovery.box.templateLoadAttempts,2);
console.log('EP000 creation: explicit independent manual draft, single-flight/idempotent retry, existing work preserved, failed opening resumes the same draft, and no paid job is submitted.');

const changedSceneDirection=environment();
changedSceneDirection.run(`queueSave=()=>{};state.project.script.scene_directions=[{line:1,actor_id:'xiaodu',setting:'旧场景'}];state.project.scenes[0].direction={line:1,actor_id:'xiaodu',setting:'旧场景',action:'旧台词对应动作'};state.project.scenes[0].prompt='旧场景动作提示';editDialogue('scene_1','text','这是人工修改后的新对白。');globalThis.editedSceneDirection=clone(state.project);`);
assert.equal(changedSceneDirection.box.editedSceneDirection.script.scene_directions,undefined);assert.equal(changedSceneDirection.box.editedSceneDirection.scenes[0].direction,undefined);assert.equal(changedSceneDirection.box.editedSceneDirection.scenes[0].prompt,'');
console.log('Scene edits: changing a generated line invalidates its old automatic direction without rewriting unrelated dialogue or manual historical prompts.');

const editing=environment();
editing.run(`globalThis.saves=0;queueSave=()=>saves++;editDialogue('scene_1','text','先核对这笔订单的原始记录。');globalThis.afterDialogue=clone(state.project);globalThis.sequenceAfterEdit=state.changeSeq;editDialogue('scene_1','text','先核对这笔订单的原始记录。');globalThis.sequenceAfterNoop=state.changeSeq;state.project.settings={};globalThis.legacyBefore=clone(state.project);recordEdit(p=>p.name='不应改动');globalThis.legacyAfter=clone(state.project);`);
assert(editing.box.afterDialogue.script.body.includes('小都：先核对这笔订单的原始记录。'));assert.equal(editing.box.afterDialogue.scenes[0].audio_asset_id,null);assert.equal(editing.box.afterDialogue.settings.auto_caption,false);assert.deepEqual(plain(editing.box.afterDialogue.clips),[]);assert.equal(editing.box.sequenceAfterNoop,editing.box.sequenceAfterEdit,'Same-value input must not invalidate review');assert.deepEqual(editing.box.legacyAfter,editing.box.legacyBefore);
console.log('Dialogue: one script source, stale references cleared, estimated captions off, no-op ignored and history protected.');

const saving=environment();
await saving.run(`(async()=>{globalThis.writes=[];api=async(path,options)=>{writes.push({path,...options});return {...state.project,revision:5};};renderHeader=()=>{};renderStatus=()=>{};await saveNow();globalThis.cleanWrites=writes.length;state.dirty=true;state.changeSeq=1;await saveNow();globalThis.afterSaved=clone(state.project);globalThis.savedDirty=state.dirty;state.project.name='需要保留的本地修改';state.dirty=true;state.changeSeq++;api=async()=>{throw Object.assign(new Error('项目已更新'),{status:409});};try{await saveNow();}catch{}globalThis.conflictResult={name:state.project.name,revision:state.project.revision,dirty:state.dirty,conflict:state.conflict};})()`);
assert.equal(saving.box.cleanWrites,0);assert.equal(saving.box.writes[0].data.expected_revision,4);assert.equal(saving.box.writes[0].data.topic_id,null);assert.equal(saving.box.afterSaved.revision,5);assert.equal(saving.box.savedDirty,false);assert.deepEqual(plain(saving.box.conflictResult),{name:'需要保留的本地修改',revision:5,dirty:true,conflict:true});
console.log('Save: clean actions do not write, CAS is sent, revision updates and conflicts preserve local changes.');

const submission=environment();
await submission.run(`(async()=>{globalThis.requests=[];saveNow=async()=>{};renderEditor=()=>{};advanceQueue=async()=>{};const options={mode:'ai',video_engine:'happywan',happywan_mode:'audio_track',voice:true,video:true,render:false};api=async(path,options)=>{requests.push({path,...options});throw new Error('网络中断');};try{await submitJob('pipeline',options);}catch{}api=async(path,options)=>{requests.push({path,...options});return await new Promise(resolve=>globalThis.finishSubmit=resolve);};const first=submitJob('pipeline',options),second=submitJob('pipeline',options);await Promise.resolve();finishSubmit({id:'paid_job',project_id:state.project.id,kind:'pipeline',status:'queued',options});await Promise.all([first,second]);globalThis.jobCount=state.jobs.length;globalThis.submitBusy=state.jobSubmitBusy;})()`);
assert.equal(submission.box.requests.length,2);assert.equal(submission.box.requests[0].data.request_id,submission.box.requests[1].data.request_id);assert.equal(submission.box.requests[1].data.expected_revision,4);assert.equal(submission.box.requests[1].data.options.happywan_mode,'audio_track');assert.equal(submission.box.jobCount,1);assert.equal(submission.box.submitBusy,false);
console.log('Submission: single-flight and a stable idempotency token after a missing POST response.');

const delayedStoryboard=environment();
await delayedStoryboard.run(`(async()=>{
  globalThis.lateRefreshes=0;globalThis.lateRenders=0;saveNow=async()=>{};refreshState=async()=>lateRefreshes++;renderEditor=()=>lateRenders++;advanceQueue=async()=>{};
  api=(path,options)=>{globalThis.lateRequest=clone(options.data);return new Promise(resolve=>globalThis.finishOldStoryboard=resolve);};
  const pending=submitJob('storyboard',{source_script_job_id:'old_script'});await Promise.resolve();
  state.project={...clone(state.project),id:'brand_ep000',revision:9};state.jobs=[{id:'brand_pipeline',project_id:'brand_ep000',kind:'pipeline',status:'running'}];state.step='generate';state.dialogDirty=true;
  state.seenJobs.set('old_storyboard','running');state.seenJobs.set('brand_pipeline','running');
  finishOldStoryboard({id:'old_storyboard',project_id:'b_current',kind:'storyboard',status:'completed'});await pending;
  globalThis.afterLateStoryboard={project:state.project.id,step:state.step,dialogDirty:state.dialogDirty,seenOld:state.seenJobs.get('old_storyboard'),seenCurrent:state.seenJobs.get('brand_pipeline'),registered:state.jobs.some(j=>j.id==='old_storyboard'),busy:state.jobSubmitBusy};
})()`);
assert.equal(delayedStoryboard.box.lateRequest.project_id,'b_current');assert.equal(delayedStoryboard.box.lateRequest.expected_revision,4);
assert.deepEqual(plain(delayedStoryboard.box.afterLateStoryboard),{project:'brand_ep000',step:'generate',dialogDirty:true,seenOld:'running',seenCurrent:'running',registered:true,busy:false});
assert.equal(delayedStoryboard.box.lateRefreshes,0);assert.equal(delayedStoryboard.box.lateRenders,0);

const delayedSameProject=environment();
await delayedSameProject.run(`(async()=>{
  saveNow=async()=>{};refreshState=async()=>{};renderEditor=()=>{};advanceQueue=async()=>{};
  api=()=>new Promise(resolve=>globalThis.finishSameStoryboard=resolve);
  const pending=submitJob('storyboard',{});await Promise.resolve();
  state.jobs=[{id:'same_storyboard',project_id:'b_current',kind:'storyboard',status:'completed'},{id:'later_pipeline',project_id:'b_current',kind:'pipeline',status:'running'}];
  state.seenJobs.set('same_storyboard','completed');state.step='generate';
  finishSameStoryboard({id:'same_storyboard',project_id:'b_current',kind:'storyboard',status:'queued'});await pending;
  globalThis.sameProjectReceipt={step:state.step,seen:state.seenJobs.get('same_storyboard'),jobStatus:state.jobs.find(j=>j.id==='same_storyboard').status};
})()`);
assert.deepEqual(plain(delayedSameProject.box.sameProjectReceipt),{step:'generate',seen:'completed',jobStatus:'completed'});

const standaloneScriptNavigation=environment();
await standaloneScriptNavigation.run(`(async()=>{
  globalThis.scriptNavigation=[];globalThis.standaloneRefreshes=0;saveNow=async()=>{state.project.revision++;};refreshState=async()=>standaloneRefreshes++;renderEditor=()=>{};advanceQueue=async()=>{};
  api=async(path,options)=>{scriptNavigation.push({kind:options.data.kind,project:options.data.project_id,revision:options.data.expected_revision});return {id:'standalone_'+options.data.kind,project_id:options.data.project_id,kind:options.data.kind,status:'completed'};};
  for(const kind of ['script','storyboard']){state.step='topic';await submitJob(kind,{});scriptNavigation[scriptNavigation.length-1].step=state.step;}
})()`);
assert.deepEqual(plain(standaloneScriptNavigation.box.scriptNavigation),[{kind:'script',project:'b_current',revision:5,step:'dialogue'},{kind:'storyboard',project:'b_current',revision:6,step:'dialogue'}]);
assert.equal(standaloneScriptNavigation.box.standaloneRefreshes,2);
console.log('Late receipts: old-project storyboard completion cannot move EP000 out of generation or clear its form; newer observed job status wins, while standalone same-project scripts still open dialogue.');

for(const stage of ['save','receipt']){
  const switchedPipeline=environment();switchedPipeline.box.switchStage=stage;
  await switchedPipeline.run(`(async()=>{
    globalThis.switchedPosts=0;globalThis.oldAudioClosed=0;globalThis.currentAudioClosed=0;globalThis.switchedRefreshes=0;globalThis.switchedRenders=0;
    saveNow=switchStage==='save'?()=>new Promise(resolve=>globalThis.finishPipelineSave=resolve):async()=>{};
    renderEditor=()=>switchedRenders++;refreshState=async()=>switchedRefreshes++;advanceQueue=async()=>{};
    preparePipelineAudio=()=>({state:'running',close:async()=>oldAudioClosed++});
    api=(path,options)=>{switchedPosts++;globalThis.switchedRequest=clone(options.data);return new Promise(resolve=>globalThis.finishOldPipeline=resolve);};
    const pending=submitJob('pipeline',{render:true,angle:'旧作品剧情'});await Promise.resolve();
    state.project={...clone(state.project),id:'brand_ep000',revision:12};state.step='generate';state.dialogDirty=true;
    state.jobs=[{id:'current_pipeline',project_id:'brand_ep000',kind:'pipeline',status:'running'}];
    state.pipelineAudio.set('current_pipeline',{state:'running',close:async()=>currentAudioClosed++});state.autoExportJobs.add('current_pipeline');state.seenJobs.set('current_pipeline','running');
    if(switchStage==='save')finishPipelineSave();else finishOldPipeline({id:'old_pipeline',project_id:'b_current',kind:'pipeline',status:'queued'});
    await pending;
    globalThis.switchedResult={project:state.project.id,step:state.step,dialogDirty:state.dialogDirty,busy:state.jobSubmitBusy,currentAudioRetained:state.pipelineAudio.has('current_pipeline'),oldAudioRetained:state.pipelineAudio.has('old_pipeline'),autoExportIds:[...state.autoExportJobs],seenOld:state.seenJobs.has('old_pipeline'),seenCurrent:state.seenJobs.get('current_pipeline'),oldRegistered:state.jobs.some(j=>j.id==='old_pipeline')};
  })()`);
  assert.equal(switchedPipeline.box.switchedPosts,stage==='save'?0:1,`Switching during ${stage} cannot submit old options for the selected work`);
  if(stage==='receipt'){assert.equal(switchedPipeline.box.switchedRequest.project_id,'b_current');assert.equal(switchedPipeline.box.switchedRequest.expected_revision,4);}
  assert.equal(switchedPipeline.box.oldAudioClosed,1);assert.equal(switchedPipeline.box.currentAudioClosed,0);
  assert.equal(switchedPipeline.box.switchedRefreshes,0);assert.equal(switchedPipeline.box.switchedRenders,0);
  assert.deepEqual(plain(switchedPipeline.box.switchedResult),{project:'brand_ep000',step:'generate',dialogDirty:true,busy:false,currentAudioRetained:true,oldAudioRetained:false,autoExportIds:['current_pipeline'],seenOld:false,seenCurrent:'running',oldRegistered:stage==='receipt'});
}
console.log('Project switching: saving never sends old options to a new work; delayed pipeline receipts close only their own audio context and leave the selected work and export intent intact.');

const fork=environment();
await fork.run(`(async()=>{state.project.settings={};globalThis.original=state.project;globalThis.originalBefore=clone(original);globalThis.requests=[];globalThis.forkResolvers=[];saveNow=async()=>{};closeDialog=async()=>{};renderEditor=()=>{};boot=async id=>{state.project={...clone(original),id,settings:{video_engine:'happywan',happywan_mode:'audio_track'}};return {project:state.project};};api=async(path,options)=>{requests.push({path,...options});throw new Error('网络中断');};try{await forkToB();}catch{}api=async(path,options)=>{requests.push({path,...options});return await new Promise(resolve=>forkResolvers.push(resolve));};const first=forkToB(),second=forkToB();await Promise.resolve();await Promise.resolve();for(const resolve of forkResolvers)resolve({project:{id:'new_b'}});await Promise.all([first,second]);globalThis.originalAfter=clone(original);globalThis.selected=state.project.id;})()`);
assert.equal(fork.box.requests.length,2,'B copy must be single-flight');assert.equal(fork.box.requests[0].data.request_id,fork.box.requests[1].data.request_id);assert.equal(fork.box.requests[1].path,'/projects/b_current/happywan-b');assert.equal(fork.box.requests[1].data.expected_revision,4);assert(!('options' in fork.box.requests[1].data));assert.deepEqual(fork.box.originalAfter,fork.box.originalBefore);assert.equal(fork.box.selected,'new_b');
console.log('B copy: source preserved, no paid job, single-flight, idempotent retry and new project selected.');

const providers=environment();
providers.box.settingsForm={entries:[['llm.model','new_text'],['llm.api_key',''],['tts.model','speech_model'],['tts.api_key',''],['happywan.model','happywan-prime'],['happywan.api_key',''],['video.api_key','MUST-NOT-SEND'],['publish.token','MUST-NOT-SEND']],querySelector:()=>null};
await providers.run(`(async()=>{globalThis.calls=[];api=async(path,options)=>{calls.push({path,...options});return {...state.settings,capabilities:state.capabilities};};await saveSettingsForm(settingsForm,false,{discover:false});await saveSettingsForm(settingsForm,false,{only:'llm',discover:false});state.settings.happywan.api_key='SECRET-NOT-TO-RENDER';globalThis.secretMarkup=renderHappyWanSettings();state.providerDiscovery.llm={models:[{id:'catalogue_model',name:'目录模型'}]};globalThis.modelMarkup=modelOptions('llm');})()`);
assert.deepEqual(Object.keys(providers.box.calls[0].data).sort(),['happywan','llm','tts']);for(const value of Object.values(providers.box.calls[0].data)){assert.equal(value.api_key,'');assert(!value.api_key_clear);}assert.deepEqual(Object.keys(providers.box.calls[1].data),['llm']);assert(!JSON.stringify(providers.box.calls).includes('MUST-NOT-SEND'));assert(!providers.box.secretMarkup.includes('SECRET-NOT-TO-RENDER'));assert(providers.box.modelMarkup.includes('catalogue_model')&&providers.box.modelMarkup.includes('text_model'));
console.log('Settings: provider isolation, blank secrets preserved, retired keys excluded and no secret reflection.');
providers.run(`state.providerDiscovery.tts={source:'official_protocol',models:[{id:'doubao-seed-tts-2.0'}]};updateModelDetail('tts');`);
assert(providers.node('#modelDetail_tts').textContent.includes('支持 2.0 / 3.0')&&providers.node('#modelDetail_tts').textContent.includes('按演员绑定'));

const preview=environment();
preview.run(`const output=(id,project_id,kind,time,stale=false)=>({id,project_id,kind,status:'completed',completed_at:time,options:{video_engine:'happywan'},result:{video_url:'/media/'+id+'.mp4',stale}});state.jobs=[output('foreign','other','render','2026-12-11T03:00:00Z'),output('native','b_current','pipeline','2026-12-11T02:00:00Z'),output('export','b_current','render','2026-12-11T02:30:00Z'),output('stale','b_current','render','2026-12-11T04:00:00Z',true)];state.jobs.push({...state.jobs[1],id:'running',status:'running',completed_at:'2026-12-11T05:00:00Z'});globalThis.latest=latestPreviewOutput()?.id;state.previewJobId='foreign';globalThis.foreignChoice=currentOutput()?.id;state.jobs=[state.jobs[0]];globalThis.noCurrentOutput=currentOutput();`);
assert.equal(preview.box.latest,'export');assert.equal(preview.box.foreignChoice,'export');assert.equal(preview.box.noCurrentOutput,null);
console.log('Preview: project isolation, latest completed output, stale history not preferred and running jobs excluded.');

const fair=environment();fair.box.advanceClock=fair.advanceClock;
await fair.run(`(async()=>{globalThis.order=[];renderStatus=()=>{};const job=(id,time)=>({id,project_id:'b_current',kind:'pipeline',status:'running',created_at:time});state.jobs=[job('first','2026-12-11T01:00:00Z'),job('second','2026-12-11T01:01:00Z')];api=async path=>{const id=path.split('/')[2];order.push(id);advanceClock(3600);return state.jobs.find(j=>j.id===id);};await Promise.all([advanceQueue(),advanceQueue()]);state.jobs.push({...job('topics','2026-12-11T01:02:00Z'),kind:'topics'});await advanceQueue();await advanceQueue();await advanceQueue();state.browserExport={};await advanceQueue();state.browserExport=null;document.hidden=true;await advanceQueue();document.hidden=false;globalThis.pauseCount=order.length;state.jobs=[job('recover','2026-12-11T02:00:00Z')];state.advanceLast=new Map();state.advanceErrors=new Map();api=async()=>{throw Object.assign(new Error('任务锁定'),{status:423});};await advanceQueue();globalThis.leaseBlocked=state.advanceErrors.has('recover');advanceClock(3000);api=async()=>{throw Object.assign(new Error('网络故障'),{status:502});};await advanceQueue();globalThis.networkBlocked=state.advanceErrors.get('recover');globalThis.lockReleased=!state.advanceBusy;})()`);
assert.deepEqual(Array.from(fair.box.order),['first','second','topics','first']);assert.equal(fair.box.pauseCount,4);assert.equal(fair.box.leaseBlocked,false);assert.equal(fair.box.networkBlocked,'网络故障');assert.equal(fair.box.lockReleased,true);
console.log('Queue: single-flight, fair progress, hidden/export pause, lease retry and explicit network recovery.');


const sound=environment();
sound.run(`state.actors[0].voice.speed=1.12;state.actors[0].sample_url='/media/original_xiaodu.mp3';state.actors[0].sample={text:'原始栏目样音'};state.project.scenes[0].reference_audio_asset_id='reference_saved';state.assets.push({id:'reference_saved',kind:'audio',actor_id:'xiaodu',url:'/media/saved_reference.mp3',text:'已保存的 <参考对白>',voice_profile:{voice_settings:{speed:1,volume:1,pitch:0}}});state.jobs=[{id:'native_current',project_id:state.project.id,kind:'pipeline',status:'completed',options:{video_engine:'happywan'},result:{video_url:'/media/native.mp4',output_revision:4,native_audio:true}}];globalThis.soundMarkup=soundReviewMarkup();globalThis.dialogueMarkup=dialogueAudio(state.project.scenes[0]);renderActorsDialog('xiaodu');globalThis.actorPanel=panels.at(-1).body;delete state.assets.find(a=>a.id==='reference_saved').voice_profile;globalThis.unrecordedMarkup=soundReviewMarkup();state.project={id:'legacy',name:'历史项目',revision:1,scenes:[],clips:[],settings:{}};state.jobs=[{id:'legacy_render',project_id:'legacy',kind:'render',status:'completed',result:{video_url:'/media/legacy.mp4'}}];globalThis.legacySound=soundReviewMarkup();globalThis.legacyLabel=outputSoundLabel();`);
assert(sound.box.soundMarkup.includes('/media/original_xiaodu.mp3'));
assert(sound.box.soundMarkup.includes('资产包原始样音')&&sound.box.soundMarkup.includes('可能与修改后的参考参数不同'));
assert(sound.box.soundMarkup.includes('/media/saved_reference.mp3')&&!sound.box.soundMarkup.includes('/media/voice.mp3'));
assert(sound.box.dialogueMarkup.includes('/media/saved_reference.mp3')&&!sound.box.dialogueMarkup.includes('/media/voice.mp3'));
assert(sound.box.soundMarkup.includes('已保存的 &lt;参考对白&gt;')&&!sound.box.soundMarkup.includes('已保存的 <参考对白>'));
assert(sound.box.soundMarkup.includes('生成时记录语速 1×')&&!sound.box.soundMarkup.includes('1.12×'));
assert(!sound.box.unrecordedMarkup.includes('生成时记录语速'),'Missing voice provenance must not borrow current actor parameters');
assert(sound.box.soundMarkup.includes('HappyWan 生成原声'));
assert(sound.box.actorPanel.includes('参考参数已锁定')&&sound.box.actorPanel.includes('可能重新演绎声线'));
assert(!sound.box.actorPanel.includes('固定音色配置'));
assert(/name="voice_speed"[^>]*min="0.5"[^>]*max="2"[^>]*step="0.01"[^>]*value="1.12"/.test(sound.box.actorPanel));
assert(/name="voice_volume"[^>]*min="0.5"[^>]*max="2"[^>]*step="0.01"/.test(sound.box.actorPanel));
assert(/name="voice_pitch"[^>]*min="-12"[^>]*max="12"[^>]*step="1"/.test(sound.box.actorPanel));
for(const name of ['voice_preset','voice_label','voice_id','voice_model','voice_speed','voice_volume','voice_pitch'])assert(new RegExp(`<[^>]+name="${name}"[^>]* disabled`).test(sound.box.actorPanel),`Locked ${name} must be disabled`);
assert(sound.box.legacySound.includes('未保存可追溯的角色对白参考'));
assert.equal(sound.box.legacyLabel,'此版本成片声轨');
console.log('Sound review: original sample and saved reference separated, reference id preferred, recorded profile used, history handled, and valid actor ranges retained.');

const actorLock=environment();
await actorLock.run(`(async()=>{globalThis.lockRequests=[];api=async(path,options)=>{lockRequests.push({path,...options});return {};};refreshState=async()=>{};renderActorsDialog=()=>{};await handleAction('toggle-actor-lock',{dataset:{id:'xiaodu'}});state.actors[0].voice.locked=false;await handleAction('toggle-actor-lock',{dataset:{id:'xiaodu'}});})()`);
assert.equal(actorLock.box.lockRequests[0].path,'/actors/xiaodu');
assert.equal(actorLock.box.lockRequests[0].method,'PATCH');
assert.deepEqual(plain(actorLock.box.lockRequests[0].data),{voice:{locked:false},unlock_voice:true});
assert.deepEqual(plain(actorLock.box.lockRequests[1].data),{voice:{locked:true}},'Locking must not carry the explicit-unlock permission');
console.log('Actor locks: the explicit unlock control sends unlock_voice only when unlocking protected reference parameters.');

const voicePreset=environment();
voicePreset.run(`initEvents();state.actors[0].voice={...state.actors[0].voice,model:'custom_<speech>',speed:1.12,volume:1,pitch:0};globalThis.originalPresetVoice=clone(state.actors[0].voice);renderActorsDialog('xiaodu');globalThis.customVoiceMarkup=panels.at(-1).body;`);
assert(voicePreset.box.customVoiceMarkup.includes('Vivi 2.0 · 豆包女声')&&voicePreset.box.customVoiceMarkup.includes('樱桃丸子 3.0'));
assert(voicePreset.box.customVoiceMarkup.includes('<option value="custom" selected>'));
assert(voicePreset.box.customVoiceMarkup.includes('value="custom_&lt;speech&gt;" selected')&&!voicePreset.box.customVoiceMarkup.includes('custom_<speech>'));
const voiceForm=voicePreset.node('#actorForm');voiceForm.setAttribute('id','actorForm');
const voiceField=name=>voiceForm.querySelector(`[name=${name}]`);
voiceField('id').value='xiaodu';voiceForm.id=voiceField('id');
for(const [name,value]of Object.entries({voice_label:'当前声音',voice_id:'fixed_xiaodu',voice_model:'custom_<speech>',voice_speed:'1.12',voice_volume:'1',voice_pitch:'0'}))voiceField(name).value=value;
const presetSelect=voiceField('voice_preset');Object.assign(presetSelect,{name:'voice_preset',value:'vivi2',closest:selector=>selector==='#actorForm'?voiceForm:null});
await voicePreset.events.get('change')({target:presetSelect});
assert.equal(voiceField('voice_id').value,'fixed_xiaodu','A preset event cannot change locked reference fields');
voicePreset.run(`state.actors[0].voice.locked=false;renderActorsDialog('xiaodu');globalThis.unlockedVoiceMarkup=panels.at(-1).body;`);
for(const name of ['voice_preset','voice_label','voice_id','voice_model','voice_speed','voice_volume','voice_pitch'])assert(!new RegExp(`<[^>]+name="${name}"[^>]* disabled`).test(voicePreset.box.unlockedVoiceMarkup),`Unlocked ${name} must be editable`);
await voicePreset.events.get('change')({target:presetSelect});
assert.deepEqual(Object.fromEntries(['voice_label','voice_id','voice_model','voice_speed','voice_volume','voice_pitch'].map(name=>[name,voiceField(name).value])),{voice_label:'Vivi 2.0',voice_id:'zh_female_vv_uranus_bigtts',voice_model:'doubao-seed-tts-2.0',voice_speed:'1',voice_volume:'1',voice_pitch:'0'});
assert.equal(voicePreset.run('state.dialogDirty'),true);
assert.equal(voicePreset.run('state.actors[0].voice.voiceId'),'fixed_xiaodu','Selecting a preset edits only the form until saved');
presetSelect.value='wanzi3';await voicePreset.events.get('change')({target:presetSelect});
assert.equal(voiceField('voice_id').value,'multi_female_yingtaowanzi_v3_uranus_bigtts');assert.equal(voiceField('voice_model').value,'doubao-seed-tts-3.0');assert.equal(voiceField('voice_speed').value,'1.12');
presetSelect.value='vivi2';await voicePreset.events.get('change')({target:presetSelect});
voiceForm.entries=[['id','xiaodu'],['name','小都'],['role','财税顾问'],['look','写实人像'],['scenes','柜台对账'],['performance','自然亲切'],...['voice_label','voice_id','voice_model','voice_speed','voice_volume','voice_pitch'].map(name=>[name,voiceField(name).value])];
voicePreset.box.actorPresetForm=voiceForm;
await voicePreset.run(`(async()=>{globalThis.presetRequests=[];api=async(path,options)=>{presetRequests.push({path,...options});return {};};saveNow=async()=>{};refreshState=async()=>{};renderActorsDialog=()=>{};await handleSubmit(actorPresetForm);state.actors[0].voice.locked=true;await handleSubmit(actorPresetForm);})()`);
assert.deepEqual(plain(voicePreset.box.presetRequests[0].data.voice),{label:'Vivi 2.0',voiceId:'zh_female_vv_uranus_bigtts',model:'doubao-seed-tts-2.0',speed:1,volume:1,pitch:0});
assert(!('voice' in voicePreset.box.presetRequests[1].data),'Locked form submission must not send even forged voice values');
voicePreset.run(`state.actors[0].voice={voiceId:'custom_voice',label:'其他角色声音',locked:false};`);
voiceForm.entries=voiceForm.entries.map(([name,value])=>[name,name==='voice_model'?'':value]);
await voicePreset.run('handleSubmit(actorPresetForm)');
assert(!('model' in voicePreset.box.presetRequests[2].data.voice),'An inherited custom voice must not acquire a model merely by opening and saving the form');
console.log('Voice presets: explicit selection pairs Vivi 2.0/丸子 3.0 with the matching model and defaults, custom values survive, locked editing is blocked, and the saved form includes the model.');

const namedForm=environment(),namedActorForm=namedForm.node('#actorForm');
namedActorForm.setAttribute('id','actorForm');
namedActorForm.id={tagName:'INPUT',name:'id',type:'hidden',value:'xiaodu'};
namedActorForm.entries=[['id','xiaodu'],['name','小都'],['voice_label','Vivi 2.0'],['voice_id','zh_female_vv_uranus_bigtts'],['voice_model','doubao-seed-tts-2.0'],['voice_speed','1'],['voice_volume','1'],['voice_pitch','0']];
const innerSubmit={disabled:false},outerSubmit={disabled:false},namedSelectors=[];
namedActorForm.querySelectorAll=selector=>selector==='button[type=submit]'?[innerSubmit]:[];
namedForm.box.document.querySelectorAll=selector=>{namedSelectors.push(selector);return selector==='button[form="actorForm"]'?[outerSubmit]:[];};
namedForm.box.namedSubmitControls=[innerSubmit,outerSubmit];
namedForm.run(`initEvents();state.actors[0].voice.locked=false;globalThis.namedFormRequests=[];globalThis.namedFormToasts=[];toast=message=>namedFormToasts.push(message);saveNow=async()=>{};refreshState=async()=>{};renderActorsDialog=()=>{};api=async(path,options)=>{namedFormRequests.push({path,...options,controlsDisabled:namedSubmitControls.every(button=>button.disabled)});return {};};`);
let namedPrevented=false;await namedForm.events.get('submit')({target:namedActorForm,preventDefault(){namedPrevented=true;}});
assert(namedPrevented&&namedActorForm.id.tagName==='INPUT'&&namedActorForm.getAttribute('id')==='actorForm');
assert.equal(namedForm.box.namedFormRequests.length,1);assert.equal(namedForm.box.namedFormRequests[0].path,'/actors/xiaodu');
assert.equal(namedForm.box.namedFormRequests[0].data.voice.model,'doubao-seed-tts-2.0');assert.equal(namedForm.box.namedFormRequests[0].data.voice.voiceId,'zh_female_vv_uranus_bigtts');
assert(namedSelectors.includes('button[form="actorForm"]')&&!namedSelectors.some(selector=>selector.includes('[object Object]')));
assert(namedForm.box.namedFormRequests[0].controlsDisabled&&!innerSubmit.disabled&&!outerSubmit.disabled);
assert(namedForm.box.namedFormToasts.includes('角色已保存。'));assert.equal(namedActorForm.dataset.busy,'false');
console.log('Named form controls: a hidden name=id cannot shadow submit routing or external button lookup; the actor PATCH and saved feedback execute.');

const voiceVerification=environment();
voiceVerification.box.voiceVerificationForm={id:{name:'id',value:'xiaodu'},getAttribute:name=>name==='id'?'actorForm':null,entries:[['id','xiaodu'],['name','小都'],['voice_label','Vivi 2.0'],['voice_id','zh_female_vv_uranus_bigtts'],['voice_model','doubao-seed-tts-2.0'],['voice_speed','1'],['voice_volume','1'],['voice_pitch','0']]};
await voiceVerification.run(`(async()=>{globalThis.oldVerification={ok:true,level:'generation',voice_id:'old_voice',message:'旧音色实际生成已验证'};state.providerVerification={tts:clone(oldVerification),llm:{ok:true,level:'generation'}};state.settings.verifications={tts:clone(oldVerification)};state.capabilities.tts={...state.capabilities.tts,verified:true,verification:clone(oldVerification)};state.actors[0].voice={voiceId:'old_voice',label:'旧声音',model:'doubao-seed-tts-3.0',speed:1.12,volume:1,pitch:0,locked:false};saveNow=async()=>{};renderActorsDialog=()=>{};refreshState=async()=>{globalThis.cachedAtRefresh=clone(state.providerVerification);state.settings.verifications={};delete state.capabilities.tts.verification;state.capabilities.tts.verified=false;};api=async()=>{throw new Error('保存失败');};try{await handleSubmit(voiceVerificationForm);}catch{}globalThis.cacheAfterFailedSave=clone(state.providerVerification);api=async()=>({});await handleSubmit(voiceVerificationForm);globalThis.cacheAfterVoiceSave=clone(state.providerVerification);globalThis.statusAfterVoiceSave=providerStatusMarkup('tts');globalThis.labelAfterVoiceSave=providerConnectionLabel('tts');state.providerVerification.tts=clone(oldVerification);state.actors[0].voice={voiceId:'zh_female_vv_uranus_bigtts',label:'修改显示名称',model:'doubao-seed-tts-2.0',speed:1,volume:1,pitch:0,locked:false};await handleSubmit(voiceVerificationForm);globalThis.cacheAfterLabelSave=clone(state.providerVerification);await handleAction('toggle-actor-lock',{dataset:{id:'xiaodu'}});globalThis.cacheAfterLock=clone(state.providerVerification);})()`);
assert.equal(voiceVerification.box.cacheAfterFailedSave.tts.voice_id,'old_voice','A failed actor save must retain verification for the unchanged server voice');
assert(!('tts' in voiceVerification.box.cacheAfterVoiceSave)&&voiceVerification.box.cacheAfterVoiceSave.llm.ok);
assert(!voiceVerification.box.statusAfterVoiceSave.includes('实际生成已验证')&&!voiceVerification.box.statusAfterVoiceSave.includes('旧音色'));
assert.equal(voiceVerification.box.labelAfterVoiceSave,'已配置','The new voice must not inherit the prior voice verification badge');
assert.equal(voiceVerification.box.cacheAfterLabelSave.tts.voice_id,'old_voice','Changing a display label alone must not clear acoustic verification');
assert.equal(voiceVerification.box.cacheAfterLock.tts.voice_id,'old_voice','Locking alone must not clear acoustic verification');
console.log('Voice verification: successful XiaoDu acoustic changes clear the local TTS result before refresh; failed saves, labels, locks and other provider results remain intact.');

const pendingVoiceVerification=environment();
await pendingVoiceVerification.run(`(async()=>{saveSettingsForm=async()=>{};refreshProviderUI=()=>{};globalThis.verificationRefreshes=0;refreshState=async()=>{verificationRefreshes++;state.settings.verifications={};};state.actors[0].voice={provider:'doubao',voiceId:'old_voice',model:'doubao-seed-tts-3.0',speed:1.12,volume:1,pitch:0};api=async()=>await new Promise(resolve=>globalThis.finishPendingVerification=resolve);const pending=verifyProvider('tts');await Promise.resolve();state.actors[0].voice={provider:'doubao',voiceId:'zh_female_vv_uranus_bigtts',model:'doubao-seed-tts-2.0',speed:1,volume:1,pitch:0};finishPendingVerification({ok:true,level:'generation',voice_id:'old_voice',message:'旧声音验证成功',settings:{tts:{model:'STALE_MODEL'}}});await pending;globalThis.pendingVerificationState=clone(state.providerVerification);globalThis.pendingVerificationLabel=providerConnectionLabel('tts');globalThis.pendingVerificationModel=state.settings.tts.model;globalThis.pendingVerificationBusy=state.providerBusy.has('tts');})()`);
assert(!('tts' in pendingVoiceVerification.box.pendingVerificationState),'A successful response for the previous voice must not verify the new voice');
assert.equal(pendingVoiceVerification.box.verificationRefreshes,1);
assert.equal(pendingVoiceVerification.box.pendingVerificationLabel,'已配置');
assert.equal(pendingVoiceVerification.box.pendingVerificationModel,'speech_model','Stale test settings must not replace the current settings');
assert.equal(pendingVoiceVerification.box.pendingVerificationBusy,false);
console.log('Pending voice verification: an actor change discards the old successful response and refreshes current state.');

const playback=environment();
playback.run('initEvents()');
const media=tagName=>({tagName,paused:false,pause(){this.paused=true;}}),sample=media('AUDIO'),reference=media('AUDIO'),video=media('VIDEO');
playback.box.document.querySelectorAll=selector=>selector==='audio,video'?[sample,reference,video]:[];
playback.events.get('play')({target:reference});
assert(sample.paused&&video.paused&&!reference.paused,'Playing a reference pauses the sample and video');
video.paused=false;playback.events.get('play')({target:video});
assert(reference.paused&&!video.paused,'Playing the video pauses reference audio');
playback.run('pause()');assert(video.paused,'Page/dialog navigation also stops DOM playback');
console.log('Sound playback: capture-phase play handling keeps samples, dialogue references and video mutually exclusive.');

const sourceLink=environment();
sourceLink.run(`state.project.settings.happywan_output_asset_id='native_asset';state.project.clips=[{id:'native_clip',track:'video',asset_id:'native_asset',enabled:true,native_audio:true}];state.assets.push({id:'native_asset',kind:'video',url:'/media/native_source.mp4'});globalThis.sourceJob={id:'waiting_pipeline',project_id:state.project.id,kind:'pipeline',status:'completed',created_at:'2026-12-11T12:00:00Z',options:{video_engine:'happywan',happywan_mode:'audio_track',width:1080,height:1920,fps:25},result:{awaiting_browser_render:true,output_revision:4,asset_id:'native_asset',native_video_url:'/media/native_source.mp4',video_url:'/media/native_source.mp4'}};state.jobs=[{...clone(sourceJob),id:'foreign',project_id:'another_project'},sourceJob];globalThis.matched=pendingPipelineRender()?.id;globalThis.sourceMatches=[];for(const change of [{project_id:'another_project'},{status:'running'},{kind:'video'},{result:{...sourceJob.result,output_revision:3}},{result:{...sourceJob.result,asset_id:'other_asset'}},{result:{...sourceJob.result,native_video_url:'/media/other.mp4'}},{result:{...sourceJob.result,stale:true}},{result:{...sourceJob.result,final_render_job_id:'finished'}}])sourceMatches.push(pipelineRenderMatches({...clone(sourceJob),...change}));globalThis.urlFallback=pipelineRenderMatches({...clone(sourceJob),result:{...sourceJob.result,asset_id:null}});state.project.clips.push({track:'video',asset_id:'second_source',enabled:true,native_audio:true});globalThis.multiClipMatch=pipelineRenderMatches(sourceJob);state.project.clips.pop();globalThis.exportCalls=[];globalThis.exportOrder=[];globalThis.closedAudio=0;preparePipelineAudio=()=>{exportOrder.push('prepare');return {state:'running',close:async()=>closedAudio++};};saveNow=async()=>exportOrder.push('save');refreshState=async()=>exportOrder.push('refresh');startBrowserExport=async options=>{exportOrder.push('export');exportCalls.push(options);return {id:'saved_render'};};api=async()=>{throw new Error('Unexpected API call in source linkage test');};`);
assert.equal(sourceLink.box.matched,'waiting_pipeline');
assert.deepEqual(Array.from(sourceLink.box.sourceMatches),Array(8).fill(false));
assert.equal(sourceLink.box.urlFallback,true);
assert.equal(sourceLink.box.multiClipMatch,false);
sourceLink.box.exportForm={getAttribute:name=>name==='id'?'exportForm':null,entries:[['resolution','720,1280'],['fps','24']]};
await sourceLink.run('handleSubmit(exportForm)');
assert.equal(sourceLink.box.exportCalls[0].source_job_id,'waiting_pipeline');
assert.equal(sourceLink.box.exportCalls[0].width,720);assert.equal(sourceLink.box.exportCalls[0].height,1280);assert.equal(sourceLink.box.exportCalls[0].fps,24);assert.equal(sourceLink.box.exportCalls[0].engine,'frame');
assert.deepEqual(Array.from(sourceLink.box.exportOrder),['prepare','save','refresh','export'],'Resume AudioContext during the original gesture, before asynchronous saves');
sourceLink.run('state.project.revision=5;');
await sourceLink.run('handleSubmit(exportForm)');
assert.equal(sourceLink.box.exportCalls[1].source_job_id,undefined,'No matching pipeline uses an independent current-project export');
sourceLink.run("state.project.revision=4;refreshState=async()=>{state.project.revision=5;};");
await assert.rejects(sourceLink.run("continuePipelineRender('waiting_pipeline',{width:720,height:1280,fps:24,engine:'frame'})"),/版本或原片/);
assert.equal(sourceLink.box.exportCalls.length,2,'A revision change during resume must not silently export a different version');
sourceLink.run("state.project.revision=4;refreshState=async()=>{state.project.clips[0].asset_id='other_asset';};");
await assert.rejects(sourceLink.run("continuePipelineRender('waiting_pipeline')"),/版本或原片/);
sourceLink.run("state.project.clips[0].asset_id='native_asset';sourceJob.project_id='unloaded_project';selectProject=async()=>{};");
await assert.rejects(sourceLink.run("continuePipelineRender('waiting_pipeline')"),/未能打开/);
assert.equal(sourceLink.box.exportCalls.length,2);assert.equal(sourceLink.box.closedAudio,3);
console.log('Export linkage: exact project/revision/native source, preserved resolution/FPS, independent fallback, and explicit stop on changed or unloaded projects.');

const promptSync=environment();
promptSync.run(`queueSave=()=>{};state.actors[0].look='棕色外套';state.actors[0].performance='说话从容';const s=state.project.scenes[0];s.prompt='竖屏 9:16，中近景；棕色外套，保持角色外观。说话从容；场景：财税咨询工作室。镜头稳定，动作自然。台词：'+s.text;editDialogue(s.id,'actor_id','owner');globalThis.automaticPrompt=s.prompt;globalThis.updatedBody=state.project.script.body;s.prompt='镜头推近对账单，保留暖光。台词：'+s.text;editDialogue(s.id,'text','核对更新后的退款记录。');globalThis.manualVisual=s.prompt;s.prompt='镜头对准标有“台词：核对”的文件，背景有钟表。';editDialogue(s.id,'text','第三次更新的对白。');globalThis.freeformPrompt=s.prompt;`);
assert.equal(promptSync.box.automaticPrompt,'竖屏 9:16，中近景；场景：财税咨询工作室。镜头稳定，动作自然。');
assert(promptSync.box.updatedBody.includes('店主：请核对原始记录。'));
assert.equal(promptSync.box.manualVisual,'镜头推近对账单，保留暖光。');
assert.equal(promptSync.box.freeformPrompt,'镜头对准标有“台词：核对”的文件，背景有钟表。');
console.log('Dialogue prompts: old automatic actor/text snapshots removed while manual camera/action descriptions stay intact.');

const promptAtomic=environment();
promptAtomic.run(`(()=>{queueSave=()=>{};state.actors[0].look='旧演员棕色外套';state.actors[0].performance='旧演员低声讲述';const scene=state.project.scenes[0],prefix='竖屏 9:16，中近景；旧演员棕色外套，保持角色外观。旧演员低声讲述；场景：柜台旁。右手拿起凭据。';scene.text='这句旧对白必须被移除。';scene.prompt=prefix+'台词：'+scene.text+'。导演要求：近景';editDialogue(scene.id,'text','这是更新后的对白。');globalThis.withDirectorNote=scene.prompt;scene.text='第二句旧对白。';scene.prompt=prefix+'台词：'+scene.text+'；导演动作：抬起账单给镜头看。';editDialogue(scene.id,'actor_id','owner');globalThis.afterActorChange=scene.prompt;scene.actor_id='xiaodu';scene.text='第三句旧对白。';scene.prompt=prefix+'台词：'+scene.text+'；未标注用途的追加内容';globalThis.uncertainOriginal=scene.prompt;editDialogue(scene.id,'text','第三句更新后的对白。');globalThis.uncertainAfter=scene.prompt;scene.text='当前对白与旧模板不一致。';scene.prompt=prefix+'台词：更早的旧对白。导演要求：保留自然光';globalThis.unmatchedOriginal=scene.prompt;editDialogue(scene.id,'text','第四句更新后的对白。');globalThis.unmatchedAfter=scene.prompt;scene.actor_id='owner';scene.text='仍对应旧演员的对白。';scene.prompt=prefix+'台词：'+scene.text;globalThis.actorMismatchOriginal=scene.prompt;editDialogue(scene.id,'text','切换后的新对白。');globalThis.actorMismatchAfter=scene.prompt;})()`);
assert.equal(promptAtomic.box.withDirectorNote,'竖屏 9:16，中近景；场景：柜台旁。右手拿起凭据。导演要求：近景');
assert.equal(promptAtomic.box.afterActorChange,'竖屏 9:16，中近景；场景：柜台旁。右手拿起凭据。导演动作：抬起账单给镜头看。');
for(const text of [promptAtomic.box.withDirectorNote,promptAtomic.box.afterActorChange])assert(!text.includes('旧对白')&&!text.includes('旧演员'));
assert.equal(promptAtomic.box.uncertainAfter,promptAtomic.box.uncertainOriginal,'Uncertain suffix must preserve the complete recognizable server template');
assert.equal(promptAtomic.box.unmatchedAfter,promptAtomic.box.unmatchedOriginal,'An unmatched old line must not leave a half-cleaned template');
assert.equal(promptAtomic.box.actorMismatchAfter,promptAtomic.box.actorMismatchOriginal,'A recognizable template from an older actor must remain intact for server cleanup');
console.log('Atomic prompt cleanup: exact old lines and actor snapshots removed together, director notes retained, uncertain templates left intact for server cleanup.');


const bookends=environment();
await bookends.run(`(async()=>{queueSave=()=>{};const opening={id:'intro',actor_id:'xiaodu',brand_role:'intro',text:'大家好，我是小都。',duration:2},closing={id:'outro',actor_id:'xiaodu',brand_role:'outro',text:'关注小都，企业经营不迷路。',duration:4};state.project.scenes=[opening,...state.project.scenes,closing];state.project.settings.brand_bookends=true;globalThis.beforeBrand=clone([opening,closing]);editDialogue('intro','text','错误开场');editDialogue('outro','actor_id','owner');await handleAction('remove-dialogue',{dataset:{id:'outro'}});globalThis.afterBrand=clone([state.project.scenes[0],state.project.scenes.at(-1)]);await handleAction('add-dialogue',{});globalThis.outroPosition=state.project.scenes.at(-1).id;globalThis.newDialogue=state.project.scenes.at(-2);globalThis.brandedMarkup=renderDialogueStep();state.project.settings.cast_actor_ids=['owner'];globalThis.pinnedCast=defaultCast();globalThis.castMarkup=castChoice(state.actors[0],new Set(defaultCast()));state.project.scenes=[opening,...Array.from({length:8},(_,i)=>({id:'body_'+i,actor_id:'owner',text:'正文'})),closing];try{await handleAction('add-dialogue',{});}catch(e){globalThis.maxDialogueError=e.message;}state.project.settings.brand_bookends=false;state.project.scenes=state.project.scenes.filter(s=>!brandRole(s));state.project.clips=[{track:'video',asset_id:'old_video',native_audio:true}];globalThis.oldBrandMarkup=brandBookendsMarkup();})()`);
assert.deepEqual(bookends.box.afterBrand,bookends.box.beforeBrand,'Fixed identity and copy cannot be edited or removed');
assert.equal(bookends.box.outroPosition,'outro');assert.equal(bookends.box.newDialogue.text,'');
assert(bookends.box.brandedMarkup.includes('固定片头')&&bookends.box.brandedMarkup.includes('固定片尾'));
assert(/data-id="intro" aria-label="第 1 句说话角色" disabled/.test(bookends.box.brandedMarkup));
assert(/data-id="intro" aria-label="第 1 句对白 · 固定片头" rows="3" readonly/.test(bookends.box.brandedMarkup));
assert.deepEqual(Array.from(bookends.box.pinnedCast),['xiaodu','owner']);assert(/value="xiaodu" checked disabled/.test(bookends.box.castMarkup));
assert.match(bookends.box.maxDialogueError,/最多 8 句/);assert(bookends.box.oldBrandMarkup.includes('历史成片')&&!bookends.box.oldBrandMarkup.includes('已加入对白'));
console.log('Bookends: protected fixed text and XiaoDu speaker, body insertion before outro, eight-line limit, pinned host, and historical truthfulness.');

const workSafety=environment();
await workSafety.run(`(async()=>{globalThis.requests=[],globalThis.confirmations=[];saveNow=async()=>{};api=async(path,options)=>{requests.push({path,...options});return {};};confirmAction=async(...args)=>{confirmations.push(args);return false;};state.jobs=[{id:'paid',project_id:state.project.id,status:'running'}];try{await deleteProject(state.project.id);}catch(e){globalThis.runningError=e.message;}state.jobs=[{id:'awaiting',project_id:state.project.id,status:'completed',result:{awaiting_browser_render:true}}];try{await deleteProject(state.project.id);}catch(e){globalThis.awaitingError=e.message;}state.jobs=[];await deleteProject(state.project.id);globalThis.afterCancel={requests:requests.length,busy:state.projectActionBusy,projects:state.projects.length};state.jobs=[{id:'waiting',project_id:state.project.id,status:'completed',result:{awaiting_browser_render:true}}];renderWorksPage();globalThis.worksMarkup=document.querySelector('#pageContent').innerHTML;globalThis.waitingCard=jobCard(state.jobs[0]);state.jobs[0].status='cancelled';globalThis.cancelledBlock=projectDeleteBlock(state.project.id);})()`);
assert.match(workSafety.box.runningError,/任务正在制作/);assert.equal(workSafety.box.awaitingError,undefined);
assert.deepEqual(plain(workSafety.box.afterCancel),{requests:0,busy:false,projects:1});assert.equal(workSafety.box.confirmations.length,2);
assert.match(workSafety.box.confirmations[0][1],/自动导出.*停止.*原片/);
assert(workSafety.box.confirmations[0][1].includes('退款对账 <script>unsafe</script>')&&workSafety.box.confirmations[0][1].includes('可随时恢复'));
assert.equal(workSafety.box.cancelledBlock,'');assert(workSafety.box.waitingCard.includes('停止自动导出'));assert(/data-action="delete-project"(?![^>]*disabled)/.test(workSafety.box.worksMarkup));assert(workSafety.box.worksMarkup.includes('data-works-filter="deleted"'));
console.log('Delete safety: active generation is protected, pending export prompts for confirmation, cancellation performs no write.');

const deletion=environment();
await deletion.run(`(async()=>{globalThis.deleteCalls=[],globalThis.bootCalls=[],globalThis.closedContexts=0;const p=state.project,spare={...clone(p),id:'spare',name:'另一份作品'};state.projects.push(spare);globalThis.originalAssets=clone(state.assets);globalThis.originalActors=clone(state.actors);state.jobs=[{id:'old_render',project_id:p.id,kind:'render',status:'completed',result:{video_url:'/media/kept.mp4'}}];state.autoExportJobs.add('old_render');state.pipelineAudio.set('old_render',{state:'running',close:async()=>{closedContexts++;}});state.scriptFollowups=new Set(['old_render']);state.lastBrowserExport={project_id:p.id,blob:{}};state.jobRequests.set(JSON.stringify({project:p.id,revision:4}),'old_request');state.jobRequests.set(JSON.stringify({project:'spare',revision:4}),'keep_request');saveNow=async()=>{deleteCalls.push('save');};confirmAction=async()=>true;api=async(path,options)=>{deleteCalls.push({path,...options});return {ok:true,project:{...clone(p),deleted_at:'2026-12-11T12:00:00Z'},next_project_id:'spare'};};boot=async(id)=>{bootCalls.push(id);state.project=spare;};renderEditor=()=>{};await Promise.all([deleteProject(p.id),deleteProject(p.id)]);globalThis.afterDelete={project:state.project.id,projects:state.projects.map(p=>p.id),deleted:state.deletedProjects.map(p=>p.id),jobs:state.jobs.length,epoch:state.dataEpoch,autoExport:state.autoExportJobs.size,audioContexts:state.pipelineAudio.size,lastExport:state.lastBrowserExport,scriptFollowups:state.scriptFollowups.size,requests:[...state.jobRequests.values()],busy:state.projectActionBusy,assets:clone(state.assets),actors:clone(state.actors)};})()`);
assert.equal(deletion.box.deleteCalls.length,2);assert.equal(deletion.box.deleteCalls[0],'save');assert.equal(deletion.box.deleteCalls[1].method,'DELETE');assert.equal(deletion.box.deleteCalls[1].data.expected_revision,4);
assert.deepEqual(Array.from(deletion.box.bootCalls),['spare']);assert.deepEqual(Array.from(deletion.box.afterDelete.projects),['spare']);assert.deepEqual(Array.from(deletion.box.afterDelete.deleted),['b_current']);
assert.equal(deletion.box.afterDelete.project,'spare');assert.equal(deletion.box.afterDelete.jobs,0);assert.equal(deletion.box.afterDelete.epoch,1);assert.equal(deletion.box.afterDelete.autoExport,0);assert.equal(deletion.box.afterDelete.audioContexts,0);assert.equal(deletion.box.afterDelete.lastExport,null);assert.equal(deletion.box.afterDelete.scriptFollowups,0);assert.equal(deletion.box.closedContexts,1);assert.deepEqual(Array.from(deletion.box.afterDelete.requests),['keep_request']);assert.equal(deletion.box.afterDelete.busy,false);
assert.deepEqual(deletion.box.afterDelete.assets,deletion.box.originalAssets);assert.deepEqual(deletion.box.afterDelete.actors,deletion.box.originalActors);
console.log('Deletion: one revision-checked request, current-work fallback, queued client state cleared, other work and shared actors/assets retained.');

const restoration=environment();
await restoration.run(`(async()=>{globalThis.restoreCalls=[];const removed={...clone(state.project),id:'deleted_work',name:'已删作品',deleted_at:'2026-12-11T12:00:00Z'};state.deletedProjects=[removed];state.deletedProjectIds.add(removed.id);state.worksFilter='deleted';state.worksSearch='旧搜索';api=async(path,options)=>{restoreCalls.push({path,...options});const p=clone(removed);delete p.deleted_at;return p;};refreshState=async()=>{};renderEditor=()=>{};await Promise.all([restoreProject(removed.id),restoreProject(removed.id)]);globalThis.restored={ids:state.projects.map(p=>p.id),deleted:state.deletedProjects.length,hidden:state.deletedProjectIds.has(removed.id),filter:state.worksFilter,search:state.worksSearch,revision:state.projects.find(p=>p.id===removed.id)?.revision,current:state.project.id};})()`);
assert.equal(restoration.box.restoreCalls.length,1);assert.equal(restoration.box.restoreCalls[0].path,'/projects/deleted_work/restore');assert.equal(restoration.box.restoreCalls[0].data.expected_revision,4);
assert.deepEqual(plain(restoration.box.restored),{ids:['deleted_work','b_current'],deleted:0,hidden:false,filter:'all',search:'',revision:4,current:'b_current'});
console.log('Restore: single-flight revision checked, selection preserved, original revision retained and restored work visible.');

const staleDeletion=environment();
await staleDeletion.run(`(async()=>{globalThis.queueCalls=0;advanceQueue=async()=>queueCalls++;maybeAutoExport=async()=>queueCalls++;api=async()=>new Promise(resolve=>globalThis.finishPoll=resolve);const polling=poll();await Promise.resolve();state.dataEpoch++;state.deletedProjectIds.add('b_current');state.jobs=[];finishPoll([{id:'stale_paid',project_id:'b_current',kind:'pipeline',status:'running'}]);await polling;globalThis.staleJobCount=state.jobs.length;api=async()=>new Promise(resolve=>globalThis.finishDeletedLoad=resolve);const loading=loadDeletedProjects({force:true});await Promise.resolve();state.dataEpoch++;finishDeletedLoad([{id:'restored_while_loading',deleted_at:'2026-12-11T12:00:00Z'}]);await loading;globalThis.staleTrashCount=state.deletedProjects.length;})()`);
assert.equal(staleDeletion.box.staleJobCount,0);assert.equal(staleDeletion.box.queueCalls,0);assert.equal(staleDeletion.box.staleTrashCount,0);
console.log('Deletion races: in-flight polls and trash reads cannot resurrect removed/restored state.');

const appearance=environment();
await appearance.run(`(async()=>{const a=state.actors[0];a.active_visual_version_id='classic';a.visual_versions=[{id:'classic',label:'经典形象 · v1',preview_url:'/media/classic.png'},{id:'urban',label:'都市轻潮 · v2',preview_url:'/media/urban.png'}];globalThis.voiceBefore=clone(a.voice);globalThis.appearanceMarkup=actorAppearanceMarkup(a);globalThis.appearanceCalls=[];saveNow=async()=>{};refreshState=async()=>{};api=async(path,options)=>{appearanceCalls.push({path,...options});return {...clone(a),active_visual_version_id:'urban',portrait_url:'/media/urban.png'};};await Promise.all([useActorAppearance('xiaodu','urban'),useActorAppearance('xiaodu','urban')]);globalThis.voiceAfter=clone(state.actors[0].voice);globalThis.appearanceActive=state.actors[0].active_visual_version_id;globalThis.appearanceProjectRevision=state.project.revision;})()`);
assert(appearance.box.appearanceMarkup.includes('/media/classic.png')&&appearance.box.appearanceMarkup.includes('/media/urban.png')&&appearance.box.appearanceMarkup.includes('当前使用'));
assert.equal(appearance.box.appearanceCalls.length,1);assert.equal(appearance.box.appearanceCalls[0].path,'/actors/xiaodu/appearance');assert.deepEqual(plain(appearance.box.appearanceCalls[0].data),{version_id:'urban',expected_active_id:'classic'});assert.deepEqual(appearance.box.voiceAfter,appearance.box.voiceBefore);assert.equal(appearance.box.appearanceActive,'urban');assert.equal(appearance.box.appearanceProjectRevision,4);
console.log('Appearance: visual comparison and current version, optimistic version switch, no voice payload or project revision mutation.');

const simpleView=environment();
simpleView.run(`
  state.advancedEditor=false;state.project.settings.story_workflow_version=2;state.project.settings.creator_mode='simple';state.project.format='口播';state.step='topic';renderCreatePage();globalThis.simpleHome=document.querySelector('#pageContent').innerHTML;
  state.project.script={title:'第一次找代理记账',body:'小都：先问清包含哪些服务。\\n小都：再确认资料如何交接。',generation:{model:'actual-response-model'}};state.step='dialogue';renderCreatePage();globalThis.simpleCopy=document.querySelector('#pageContent').innerHTML;
  state.project.script.body='小都：先把交付范围写明。\\n店主：好，我去和客户确认。';globalThis.multiCopy=simpleScriptMarkup();
  globalThis.simpleError=simpleTaskMarkup({id:'old_failure',kind:'script',status:'failed',error:'scene_cut 须为布尔值。'});
  globalThis.quotaError=simpleTaskMarkup({id:'quota',kind:'script',status:'failed',error:'模型额度不足，请充值。'});
`);
assert.equal((simpleView.box.simpleHome.match(/<textarea\b/g)||[]).length,1,'Starting a video asks for one brief, not six professional forms');
assert.equal((simpleView.box.simpleHome.match(/role="tab"/g)||[]).length,0,'Creation stages are progress only, not required navigation');
assert(simpleView.box.simpleHome.includes('id="simpleChatForm"')&&simpleView.box.simpleHome.includes('id="simpleResultContent"'));
for(const phrase of ['作品画布','和小都对话','修改文案','生成视频'])assert(simpleView.box.simpleHome.includes(phrase));
for(const phrase of ['高级编辑','data-action="advanced-editor"','chatDuration','chatKind','chat-progress'])assert(!simpleView.box.simpleHome.includes(phrase));
for(const phrase of ['editorial_brief','剧情节拍','角色对白','人工确认','因果','故事质量检查'])assert(!simpleView.box.simpleHome.includes(phrase));
assert(!simpleView.box.simpleCopy.includes('小都：')&&!simpleView.box.simpleCopy.includes('data-dialogue-field'));
assert(simpleView.box.simpleCopy.includes('creative-model')&&!simpleView.box.simpleCopy.includes('下次生成：'),'Model details are available through the conversation instead of crowding the canvas');
assert(simpleView.box.multiCopy.includes('simple-speaker">小都')&&simpleView.box.multiCopy.includes('simple-speaker">店主'));
assert(!simpleView.box.simpleError.split('<details')[0].includes('scene_cut'));
assert(simpleView.box.simpleError.includes('现在可以重新生成')&&simpleView.box.quotaError.includes('模型额度不足'));
console.log('Creative space: one composer, a work canvas, no advanced editor or settings forms; readable copy and actionable failure text.');

simpleView.run(`
  state.step='topic';state.jobs=[];state.topics=[{id:'global_old',title:'全库历史选题不应出现',angle:'内部要求'}];globalThis.initialTopics=simpleTopicsMarkup();
  state.jobs=[{id:'own_batch',kind:'topics',status:'completed',project_id:state.project.id,created_at:'2026-12-12T10:00:00Z',options:{creator_mode:'simple'},result:{topics:[{id:'new_topic',title:'新的实用问题',angle:'内部要求不展示',editorial_brief:{viewer_question:'需要先问清什么？'}}]}},{id:'foreign_batch',kind:'topics',status:'completed',project_id:'other',created_at:'2026-12-12T11:00:00Z',options:{creator_mode:'simple'},result:{topics:[{id:'foreign',title:'另一个项目不应出现'}]}}];globalThis.ownTopics=simpleTopicsMarkup();
`);
assert.equal(simpleView.box.initialTopics,'');assert(simpleView.box.ownTopics.includes('新的实用问题')&&simpleView.box.ownTopics.includes('需要先问清什么？'));assert(!simpleView.box.ownTopics.includes('内部要求')&&!simpleView.box.ownTopics.includes('另一个项目'));
console.log('Simple topic suggestions are restricted to this project’s latest generated batch; global history and director instructions stay out.');


const simpleRevision=environment();
await simpleRevision.run(`(async()=>{
  state.advancedEditor=false;state.step='dialogue';state.project.format='口播';state.project.settings={...state.project.settings,story_workflow_version:2,content_type:'knowledge_explainer',production_brief:'第一次找代理记账应该先问清什么'};
  queueSave=()=>{};saveNow=async()=>{state.dirty=false;};renderEditor=()=>{};globalThis.simpleRequests=[];
  submitJob=async(kind,options)=>{simpleRequests.push({kind,options});return {id:'simple_rewrite',kind,project_id:state.project.id,steps:[{kind:'script'},{kind:'storyboard'}]};};
  await simpleWriteScript('更像平时说话，少一些套话');globalThis.savedBrief=state.project.settings.production_brief;
  await handleSimpleAction('simple-example',{dataset:{id:'2'}});await handleSimpleAction('simple-example',{dataset:{id:'0'}});globalThis.afterExamples={type:state.project.settings.content_type,format:state.project.format};
})()`);
assert.equal(simpleRevision.box.simpleRequests.length,1);
assert.equal(simpleRevision.box.simpleRequests[0].options.revision_note,'更像平时说话，少一些套话');
assert.equal(simpleRevision.box.simpleRequests[0].options.angle,'第一次找代理记账应该先问清什么');
assert.equal(simpleRevision.box.simpleRequests[0].options.content_type,'business_story');
assert.equal(simpleRevision.box.savedBrief,'第一次找代理记账应该先问清什么');
assert.deepEqual(plain(simpleRevision.box.afterExamples),{type:'business_story',format:'口播'});
console.log('Simple revisions preserve the original brief, carry feedback separately, and explicit examples reset the intended content kind.');

const simpleLegacy=environment();
await simpleLegacy.run(`(async()=>{
  state.advancedEditor=false;state.step='topic';document.querySelector('#simpleBrief').value='我刚写的新想法不能丢';queueSave=()=>{};saveNow=async()=>{};
  forkToB=async()=>{state.project={...clone(state.project),id:'new_copy',settings:{...state.project.settings,story_workflow_version:2}};state.step='dialogue';return state.project;};
  await ensureSimpleProject();globalThis.legacyBrief=state.project.settings.production_brief;globalThis.legacyCreator=state.project.settings.creator_mode;
})()`);
assert.equal(simpleLegacy.box.legacyBrief,'我刚写的新想法不能丢');assert.equal(simpleLegacy.box.legacyCreator,'simple');
console.log('Simple historical editing: the one-line brief survives automatic safe copying into an editable project.');

const simplePrepareRace=environment();
await simplePrepareRace.run(`(async()=>{
  state.advancedEditor=false;state.project.settings.story_workflow_version=2;state.project.settings.creator_mode='simple';state.project.settings.script_needs_rewrite=false;
  globalThis.paidSubmissions=0;globalThis.closedSimpleAudio=0;globalThis.preparedPayload=null;
  ensureSimpleProject=async()=>{};saveNow=async()=>{};preparePipelineAudio=()=>({state:'running',close:async()=>{closedSimpleAudio++;}});
  submitJob=async()=>{paidSubmissions++;};api=async(path,options)=>{preparedPayload=options.data;state.changeSeq++;state.dirty=true;return clone(state.project);};
  try{await simpleGenerateVideo();}catch(error){globalThis.prepareRaceError=error.message;}
})()`);
assert.deepEqual(plain(simplePrepareRace.box.preparedPayload),{expected_revision:4,accept_script:true,delegate_visuals:true});
assert.match(simplePrepareRace.box.prepareRaceError,/作品已切换或更新/);assert.equal(simplePrepareRace.box.paidSubmissions,0);assert.equal(simplePrepareRace.box.closedSimpleAudio,1);
console.log('Simple production: user delegates visuals explicitly; edits during confirmation stop generation before a paid task is submitted.');

const simpleExport=environment();
await simpleExport.run(`(async()=>{
  state.advancedEditor=false;state.project.settings.story_workflow_version=2;state.project.settings.creator_mode='simple';state.project.clips=[{id:'video_clip',track:'video',asset_id:'video_asset',scene_id:'scene_1',enabled:true,start:0,duration:3}];state.assets.push({id:'video_asset',kind:'video',url:'/media/simple.mp4'});
  const done={id:'simple_done',kind:'video',status:'completed',project_id:state.project.id,result:{output_revision:4}};state.jobs=[done];
  globalThis.simpleMatches=[simpleExportMatches(done),simpleExportMatches({...done,result:{output_revision:3}}),simpleExportMatches({...done,result:{output_revision:4,stale:true}}),simpleExportMatches({...done,project_id:'other'})];
  state.simpleExportJobs.add(done.id);state.pipelineAudio.set(done.id,{state:'running',close:async()=>{}});globalThis.simpleExports=[];refreshState=async()=>{};renderEditor=()=>{};startBrowserExport=async options=>{simpleExports.push(options);};
  await Promise.all([maybeSimpleAutoExport(),maybeSimpleAutoExport()]);globalThis.simpleIntentCount=state.simpleExportJobs.size;
  state.simpleExportJobs.add(done.id);state.project.revision=5;await maybeSimpleAutoExport();globalThis.simpleExportsAfterChange=simpleExports.length;
})()`);
assert.deepEqual(Array.from(simpleExport.box.simpleMatches),[true,false,false,false]);
assert.equal(simpleExport.box.simpleExports.length,1);assert.equal(simpleExport.box.simpleIntentCount,0);assert.equal(simpleExport.box.simpleExportsAfterChange,1);
assert.equal(simpleExport.box.simpleExports[0].engine,'frame');assert.equal(simpleExport.box.simpleExports[0].source_job_id,undefined);
console.log('Simple automatic export: once only for the exact completed project/revision, with no duplicate export or false pipeline linkage.');

const simpleRetry=environment();
await simpleRetry.run(`(async()=>{
  state.advancedEditor=false;state.project.settings.creator_mode='simple';state.project.settings.story_workflow_version=2;
  state.jobs=[{id:'video_retry',kind:'video',project_id:state.project.id,status:'failed',options:{render:false}}];globalThis.simpleDialogs=0;globalThis.retryCalls=0;renderJobsDialog=()=>simpleDialogs++;renderEditor=()=>{};advanceQueue=async()=>{};refreshState=async()=>{};
  preparePipelineAudio=()=>({state:'running',close:async()=>{}});api=async()=>{retryCalls++;return {...state.jobs[0],status:'queued'};};
  await Promise.all([retryJob('video_retry',{simple:true}),retryJob('video_retry',{simple:true})]);globalThis.retryExportPending=state.simpleExportJobs.has('video_retry');
})()`);
assert.equal(simpleRetry.box.simpleDialogs,0);assert.equal(simpleRetry.box.retryCalls,1);assert.equal(simpleRetry.box.retryExportPending,true);
console.log('Simple retry: one recovery request, no professional task dialog, and automatic composition resumes after the retried video.');

const simpleDelivery=environment();
await simpleDelivery.run(`(async()=>{
  state.advancedEditor=false;saveNow=async()=>{};refreshState=async()=>{};globalThis.deliveryPayloads=[];
  globalThis.CloudExport={record:async(snapshot,options)=>{options.onProgress({progress:50,message:'内部编码诊断不显示'});return {blob:new Blob(['mock mp4']),container:'mp4',mime:'video/mp4',width:720,height:1280,fps:25,duration:3};}};
  api=async(path,options)=>{deliveryPayloads.push({path,body:options.body});return {id:'simple_render',project_id:state.project.id,kind:'render',status:'completed',result:{video_url:'/media/final.mp4',output_revision:4}};};
  await startBrowserExport({engine:'frame',audioContext:{state:'running',resume:async()=>{},close:async()=>{}},expected_project_id:state.project.id,expected_revision:4});
  globalThis.deliveryPanels=panels.map(panel=>({title:panel.title,body:panel.body,footer:panel.footer}));
})()`);
assert.deepEqual(Array.from(simpleDelivery.box.deliveryPanels,p=>p.title),[],'Export progress stays inside the conversation, without interrupting it with a modal');
for(const panel of simpleDelivery.box.deliveryPanels)for(const jargon of ['固定帧时间戳','HappyWan','任务记录','内部编码诊断','字幕和脚本','编码：'])assert(!(panel.body+panel.footer).includes(jargon));
assert.equal(simpleDelivery.run('state.chatResultView'),'video');assert.equal(simpleDelivery.run('state.previewJobId'),'simple_render');assert(simpleDelivery.run('chatResultMarkup()').includes('下载'));
assert.equal(simpleDelivery.box.deliveryPayloads[0].path,'/jobs/client-render');
assert.equal(simpleDelivery.box.deliveryPayloads[0].body.get('expected_revision'),'4');
console.log('Simple delivery keeps the real export/upload contract while showing only progress, playback, download and return actions.');

const chatRouting=environment();
await chatRouting.run(`(async()=>{
  state.advancedEditor=false;state.project.settings.story_workflow_version=2;queueSave=()=>{};ensureSimpleProject=async()=>{};refreshChatFragments=()=>{};syncChatStream=()=>{};
  globalThis.chatCalls=[];simpleGenerateVideo=async message=>{chatCalls.push({kind:'video',message});return {id:'video',project_id:state.project.id};};simpleWriteScript=async(note,message)=>{chatCalls.push({kind:'script',note,message});return {id:'script',project_id:state.project.id};};submitJob=async(kind,options)=>{chatCalls.push({kind,options});return {id:'discussion',project_id:state.project.id};};
  await sendChatMessage('先不要生成视频，我想再看看');await sendChatMessage('先别改，我先看看');await sendChatMessage('当前用的是什么模型？');globalThis.afterLocal=chatCalls.length;
  for(const text of ['为什么这样开头？','这稿有什么问题？','这样有没有吸引力？','适合哪类客户？','这个稿子会不会太生硬？'])await sendChatMessage(text);
  await sendChatMessage('更口语一点，少些套话');await sendChatMessage('按这版生成视频');
  state.project.script={};state.project.scenes=[];await sendChatMessage('为什么找代理记账时不能只看价格？');globalThis.noDraftBrief=state.project.settings.production_brief;
  globalThis.intents=['按这版生成视频','先别生成视频','不要生成视频，把开头改一下','生成视频之前先看看','我想生成视频，但现在不要开始'].map(chatIntent);
})()`);
assert.equal(chatRouting.box.afterLocal,0,'Holding generation and checking the configured model do not submit model jobs');
assert.deepEqual(Array.from(chatRouting.box.chatCalls,c=>c.kind),Array(8).fill('creative'),'The server creative controller resolves discussion, editing and explicit production requests');
assert.equal(chatRouting.box.chatCalls.at(-1).options.user_message,'为什么找代理记账时不能只看价格？');assert.equal(chatRouting.box.noDraftBrief,undefined,'The frontend does not mutate the project before a validated creative result');
assert.deepEqual(Array.from(chatRouting.box.intents),['creative','hold','creative','creative','creative']);
console.log('Chat routing: actual creative jobs resolve production changes; holds and configured model lookup stay local; frontend never guesses a paid video action.');

const chatStream=environment();
chatStream.box.advanceChatClock=chatStream.advanceClock;
chatStream.run(`
  state.advancedEditor=false;state.project.settings.story_workflow_version=2;state.project.settings.creator_mode='simple';state.view='create';
  globalThis.streams=[];window.EventSource=class{constructor(url){this.url=url;this.events={};this.closed=0;streams.push(this);}addEventListener(name,handler){this.events[name]=handler;}close(){this.closed++;}};
  state.jobs=[{id:'streamed_job',project_id:state.project.id,kind:'script',status:'running',updated_at:'2026-12-12T00:00:00Z',options:{user_message:'讲清一个实际问题'}}];
  renderCreatePage();globalThis.wholeRenders=0;renderCreatePage=()=>wholeRenders++;refreshState=async()=>{};
  document.querySelector('#simpleChatInput').value='我还在写下一句';state.chatDrafts[state.project.id]='我还在写下一句';
  const messages=document.querySelector('#simpleChatMessages');messages.scrollHeight=1000;messages.clientHeight=240;messages.scrollTop=20;
  streams[0].events.job({lastEventId:'v1-first',data:JSON.stringify({job:{...state.jobs[0],updated_at:'2026-12-12T00:00:01Z',live_preview:{phase:'streaming',title:'新的正式文案',body:'小都：先说清一个实际问题。<script>bad</script>',assistant_note:'先从客户常问的问题开始。',reasoning_content:'PRIVATE_REASONING_SHOULD_NOT_RENDER'}}})});
  globalThis.instantStreamingMarkup=chatAssistantMarkup(state.jobs[0]);
  for(let frame=0;frame<160;frame++){advanceChatClock(32);tickChatPresentations();}
  globalThis.streamingMarkup=chatAssistantMarkup(state.jobs[0]);globalThis.inputDuringStream=document.querySelector('#simpleChatInput').value;globalThis.scrollDuringStream=messages.scrollTop;
  streams[0].events.job({lastEventId:'v1-first',data:JSON.stringify({job:{...state.jobs[0],live_preview:{phase:'streaming',body:'错误的重复包'}}})});globalThis.afterDuplicate=chatAssistantMarkup(state.jobs[0]);
  streams[0].events.closed({data:JSON.stringify({status:410,message:'任务已删除'})});syncChatStream();globalThis.streamCountAfterClosed=streams.length;
`);
assert(!chatStream.box.instantStreamingMarkup.includes('小都：先说清一个实际问题。'),'A coarse packet is queued rather than printed as one whole answer');
assert(chatStream.box.streamingMarkup.includes('新的正式文案')&&chatStream.box.streamingMarkup.includes('先从客户常问的问题开始'));
assert(!chatStream.box.streamingMarkup.includes('PRIVATE_REASONING')&&!chatStream.box.streamingMarkup.includes('<script>bad</script>'));
assert.equal(chatStream.box.inputDuringStream,'我还在写下一句');assert.equal(chatStream.box.scrollDuringStream,20);assert.equal(chatStream.box.wholeRenders,0);
assert.equal(chatStream.box.afterDuplicate,chatStream.box.streamingMarkup);assert.equal(chatStream.box.streamCountAfterClosed,1);
console.log('Chat SSE: real draft chunks update one conversation/result area; input, reader position and privacy survive; duplicate/closed streams do not restart tasks.');

const chatContext=environment();
await chatContext.run(`(async()=>{
  state.advancedEditor=false;state.project.settings.story_workflow_version=2;state.project.settings.creator_mode='simple';state.project.settings.production_brief='给新老板讲资料交接';state.step='dialogue';queueSave=()=>{};saveNow=async()=>{};renderEditor=()=>{};
  state.jobs=[{id:'advice',kind:'discussion',project_id:state.project.id,status:'completed',created_at:'2026-12-12T00:00:00Z',options:{user_message:'这稿的开头可以怎么改？'},result:{reply:'建议先问客户最担心什么，再说明资料交接的范围。'}}];
  globalThis.contextRequest=null;submitJob=async(kind,options)=>{contextRequest=options;return {id:'revised',kind,project_id:state.project.id,steps:[{kind:'script'},{kind:'storyboard'}]};};
  await simpleWriteScript('按刚才建议改','按刚才建议改');
})()`);
assert.equal(chatContext.box.contextRequest.angle,'给新老板讲资料交接');
assert.equal(chatContext.box.contextRequest.conversation_context.length,2);
assert(chatContext.box.contextRequest.conversation_context[1].content.includes('建议先问客户最担心什么'));
console.log('Chat revision context carries the preceding discussion into “按刚才建议改” without replacing the saved topic.');

const chatRefresh=environment();
await chatRefresh.run(`(async()=>{
  state.advancedEditor=false;state.project.settings.story_workflow_version=2;state.project.settings.creator_mode='simple';state.chatResultView='video';state.view='create';
  state.jobs=[{id:'saved_movie',kind:'render',project_id:state.project.id,status:'completed',result:{video_url:'/media/saved.mp4',output_revision:4}}];renderSimpleCreatePage();
  const messages=document.querySelector('#simpleChatMessages'),result=document.querySelector('#simpleResultContent'),page=document.querySelector('#pageContent'),input=document.querySelector('#simpleChatInput');messages.dataset.projectId=state.project.id;
  input.value='下一句还没有发';input.selectionStart=4;input.selectionEnd=4;document.activeElement=input;
  globalThis.refreshWrites={page:0,result:0,messages:0};
  for(const [name,node] of [['page',page],['result',result],['messages',messages]]){let markup=node.innerHTML.replace(/playsinline/g,'playsinline=""');Object.defineProperty(node,'innerHTML',{get(){return markup;},set(value){refreshWrites[name]++;markup=value;},configurable:true});}
  api=async()=>({project:clone(state.project),jobs:clone(state.jobs)});await refreshState(false);refreshChatFragments();
  globalThis.refreshedComposer={value:input.value,caret:input.selectionStart,focused:document.activeElement===input};
})()`);
assert.deepEqual(plain(chatRefresh.box.refreshWrites),{page:0,result:0,messages:0},'Browser HTML serialization must not cause unchanged content or a playing video to be replaced');
assert.deepEqual(plain(chatRefresh.box.refreshedComposer),{value:'下一句还没有发',caret:4,focused:true});
console.log('Chat refresh preserves the existing player, focused composer and caret, even when browser HTML serialization differs.');

const terminalAhead=environment();
await terminalAhead.run(`(async()=>{
  state.advancedEditor=false;state.project.settings.story_workflow_version=2;state.project.settings.creator_mode='simple';state.project.script={};state.project.scenes=[];state.project.clips=[];state.view='create';state.chatResultView='script';
  renderSimpleCreatePage();document.querySelector('#simpleChatMessages').dataset.projectId=state.project.id;
  const input=document.querySelector('#simpleChatInput');input.value='下一句先留在这里';state.chatDrafts[state.project.id]=input.value;input.selectionStart=3;input.selectionEnd=3;document.activeElement=input;
  globalThis.savedScript={title:'已经保存的新文案',body:'小都：先确认服务范围，再聊费用。'};
  state.jobs=[{id:'completed_before_bootstrap',project_id:state.project.id,kind:'script',status:'completed',result:{output_revision:5,project_patch:{script:savedScript}},live_preview:{phase:'saved',title:savedScript.title,body:savedScript.body}}];
  refreshChatFragments();globalThis.syncResult=chatResultMarkup();globalThis.syncSubmit=chatSubmitMarkup();globalThis.beforeSync=clone(state.project);
  await sendChatMessage('按这版生成视频');globalThis.pendingMessages=state.chatPending.length;
  try{await simpleGenerateVideo();}catch(error){globalThis.syncVideoError=error.message;}
  api=async()=>new Promise(resolve=>globalThis.finishBootstrap=resolve);globalThis.syncingRead=refreshState(true);await Promise.resolve();globalThis.duringSync=clone(state.project);
  finishBootstrap({project:{...clone(state.project),revision:5,script:savedScript},jobs:clone(state.jobs)});await syncingRead;
  globalThis.afterSync={revision:state.project.revision,body:state.project.script.body,pending:Boolean(pendingScriptSync()),button:chatSubmitMarkup(),result:chatResultMarkup(),value:input.value,caret:input.selectionStart,placeholder:input.placeholder,focused:document.activeElement===input};
})()`);
assert(terminalAhead.box.syncResult.includes('已经保存的新文案')&&terminalAhead.box.syncResult.includes('正在同步已保存文案'));
assert(!terminalAhead.box.syncResult.includes('文案会写在这里'));
assert(/data-message="按这版生成视频" disabled/.test(terminalAhead.box.syncResult));
assert(terminalAhead.box.syncSubmit.includes('disabled')&&terminalAhead.box.syncSubmit.includes('同步中'));
assert.equal(terminalAhead.box.pendingMessages,0);assert.match(terminalAhead.box.syncVideoError,/正在同步/);
assert.deepEqual(terminalAhead.box.duringSync,terminalAhead.box.beforeSync,'A terminal task must not fabricate the local project revision');
assert.equal(terminalAhead.box.afterSync.revision,5);assert.equal(terminalAhead.box.afterSync.pending,false);
assert(!terminalAhead.box.afterSync.button.includes('disabled')&&!terminalAhead.box.afterSync.result.includes('正在同步已保存文案'));
assert.equal(terminalAhead.box.afterSync.value,'下一句先留在这里');assert.equal(terminalAhead.box.afterSync.caret,3);assert.equal(terminalAhead.box.afterSync.focused,true);
assert(terminalAhead.box.afterSync.placeholder.includes('说说怎么改'));
console.log('Terminal script arriving before bootstrap retains verified copy, blocks new actions until the real revision loads, and preserves the next typed message.');

const cachedReply=environment();
await cachedReply.run(`(async()=>{
  globalThis.cachedBubble=chatAssistantMarkup({id:'saved_text',kind:'script',status:'failed',text_response_saved:true,error:'scene_cut 须为布尔值。'});
  globalThis.oldBubble=chatAssistantMarkup({id:'old_text',kind:'script',status:'failed',error:'scene_cut 须为布尔值。'});
  globalThis.cachedRetryCalls=[];retryJob=async(id,options)=>cachedRetryCalls.push({id,options});simpleWriteScript=async()=>{throw new Error('must not request fresh writing');};await handleSimpleAction('simple-retry',{dataset:{id:'saved_text'}});
})()`);
assert(cachedReply.box.cachedBubble.includes('继续整理')&&cachedReply.box.cachedBubble.includes('data-action="simple-retry"'));
assert(!cachedReply.box.cachedBubble.includes('data-message="重新写一稿"'));
assert(cachedReply.box.oldBubble.includes('data-message="重新写一稿"'));
assert.deepEqual(plain(cachedReply.box.cachedRetryCalls),[{id:'saved_text',options:{simple:true}}]);
console.log('Saved text response recovery uses the original retry path; old failures without a response offer a fresh draft explicitly.');

await import('./frontend-export.mjs');
console.log('B studio frontend and exporter regressions passed.');

const creativeUI=environment();
await creativeUI.run(`(async()=>{
  state.advancedEditor=false;state.project.settings.story_workflow_version=2;state.project.settings.creator_mode='simple';state.view='create';renderEditor();
  await handleSimpleAction('creative-target',{dataset:{type:'scene',id:'scene_2'}});globalThis.targetAfter=clone(state.chatTargets[state.project.id]);globalThis.targetMarkup=chatAttachmentsMarkup();
  globalThis.beforeAdvanced=state.advancedEditor;await handleSimpleAction('advanced-editor',{dataset:{stage:'edit'}});globalThis.afterAdvanced=state.advancedEditor;
  state.view='actors';renderActorsPage();globalThis.materials=document.querySelector('#pageContent').innerHTML;renderSettingsPage();globalThis.connections=document.querySelector('#pageContent').innerHTML;
  state.view='create';state.chatResultView='script';state.jobs=[{id:'creative_settings',project_id:state.project.id,kind:'creative',status:'completed',result:{output_revision:5,reply:'字幕已调小',project_patch:{settings:{subtitle_size:32}}},live_preview:{phase:'saved',body:'字幕已调小'}}];
  globalThis.pendingCreative=Boolean(pendingScriptSync());globalThis.creativeSyncResult=chatResultMarkup();
  state.project.revision=5;state.jobs=[{id:'old_render',project_id:state.project.id,kind:'render',status:'completed',result:{output_revision:4,video_url:'/media/final.mp4'}}];state.chatResultView='video';globalThis.olderVideo=chatResultMarkup();
})()`);
assert.deepEqual(plain(creativeUI.box.targetAfter),{type:'scene',id:'scene_2',project_revision:4,scene_index:2});
assert(creativeUI.box.targetMarkup.includes('第 2 个镜头')&&!creativeUI.box.targetMarkup.includes('textarea'));
assert.equal(creativeUI.box.beforeAdvanced,false);assert.equal(creativeUI.box.afterAdvanced,false,'An obsolete advanced-mode action cannot open legacy production forms');
assert(creativeUI.box.materials.includes('creative-actor')&&!creativeUI.box.materials.includes('data-action="edit-actor"')&&!creativeUI.box.materials.includes('actorForm'));
assert.equal((creativeUI.box.connections.match(/<details class="provider-block connection-card"/g)||[]).length,3);
assert(!creativeUI.box.connections.includes('连接地址与高级设置'));
assert(creativeUI.box.pendingCreative);assert(creativeUI.box.creativeSyncResult.includes('请核对原始记录')&&!creativeUI.box.creativeSyncResult.includes('字幕已调小'),'A setting reply never takes over the saved script while waiting for bootstrap');
assert(creativeUI.box.olderVideo.includes('当前修改尚未合成'));
console.log('Creative canvas: target chips replace forms, retired actions stay closed, three service cards collapse details, setting replies preserve copy, older video bytes are labelled honestly.');

const creativeChain=environment();
await creativeChain.run(`(async()=>{
  state.advancedEditor=false;state.project.settings.story_workflow_version=2;state.project.settings.creator_mode='simple';state.project.settings.production_brief='给刚开公司的老板介绍代账';state.project.settings.script_needs_rewrite=false;refreshChatFragments=()=>{};
  globalThis.chainCalls=[];simpleWriteScript=async(note,message,source)=>{chainCalls.push({kind:'script',note,source});const child={id:'child_script',project_id:state.project.id,kind:'script',status:'failed',options:{source_creative_job_id:source}};state.jobs.push(child);return child;};
  const parent={id:'job_creative_parent_0001',project_id:state.project.id,kind:'creative',status:'completed',result:{output_revision:4,next_action:{type:'script',options:{revision_note:'只改开头'}}}};
  state.jobs=[parent];await handleCreativeFollowups();globalThis.historyCalls=chainCalls.length;
  state.creativeFollowups.add(parent.id);persistCreativeFollowups();state.creativeFollowups.clear();restoreCreativeFollowups();globalThis.reloadedPending=state.creativeFollowups.has(parent.id);
  await handleCreativeFollowups();await handleCreativeFollowups();globalThis.onceCalls=chainCalls.length;
  state.creativeFollowups.add(parent.id);await handleCreativeFollowups();globalThis.failedChildCalls=chainCalls.length;
  state.jobs=[{...parent,id:'job_creative_parent_0002',result:{output_revision:5,next_action:{type:'script',options:{}}}}];state.creativeFollowups.add('job_creative_parent_0002');await handleCreativeFollowups();globalThis.unsyncedCalls=chainCalls.length;
  state.project.revision=6;await handleCreativeFollowups();globalThis.staleCalls=chainCalls.length;globalThis.stalePending=state.creativeFollowups.has('job_creative_parent_0002');
})()`);
assert.equal(creativeChain.box.historyCalls,0,'Old history next_actions never run without an explicit pending conversation');
assert.equal(creativeChain.box.reloadedPending,true,'An interrupted current conversation can be resumed after reloading');
assert.equal(creativeChain.box.onceCalls,1);assert.equal(creativeChain.box.chainCalls[0].source,'job_creative_parent_0001');
assert.equal(creativeChain.box.failedChildCalls,1,'A failed or cancelled child remains a recovery task, not a fresh paid request');
assert.equal(creativeChain.box.unsyncedCalls,1);assert.equal(creativeChain.box.staleCalls,1);assert.equal(creativeChain.box.stalePending,false);
console.log('Creative chaining: only registered current requests continue; refresh resumes safely, children deduplicate, unsynced or newer revisions block execution.');

const creativeRequest=environment();
await creativeRequest.run(`(async()=>{
  state.advancedEditor=false;state.project.settings.story_workflow_version=2;state.project.settings.creator_mode='simple';state.project.settings.script_needs_rewrite=false;saveNow=async()=>{};renderEditor=()=>{};refreshState=async()=>{};advanceQueue=async()=>{};
  globalThis.stableRequestIds=[];api=async(path,options)=>{stableRequestIds.push(options.data.request_id);return {id:'same_child',kind:'script',project_id:state.project.id,status:'queued',options:options.data.options};};
  const options={mode:'ai',source_creative_job_id:'job_parent_stable_0001',angle:'当前需求'};await submitJob('script',options);state.jobs=[];await submitJob('script',options);
})()`);
assert.equal(creativeRequest.box.stableRequestIds.length,2);assert.equal(creativeRequest.box.stableRequestIds[0],creativeRequest.box.stableRequestIds[1]);
assert.equal(creativeRequest.box.stableRequestIds[0],'creative_job_parent_stable_0001_script');
console.log('Creative child submission uses a stable parent-derived request ID across reloaded or concurrent client attempts.');

const targetedRetake=environment();
await targetedRetake.run(`(async()=>{
  state.advancedEditor=false;state.project.settings.story_workflow_version=2;state.project.settings.creator_mode='simple';state.project.settings.script_needs_rewrite=false;state.project.scenes.forEach((s,i)=>{s.video_asset_id='v'+i;s.generated_video=true;s.media_stale=false;state.assets.push({id:'v'+i,kind:'video',url:'/media/video'+i+'.mp4'});});
  globalThis.retakeRequests=[];preparePipelineAudio=()=>null;ensureSimpleProject=async()=>{};saveNow=async()=>{};renderEditor=()=>{};
  api=async(path,options)=>({project:clone(state.project)});submitJob=async(kind,options)=>{retakeRequests.push({kind,options});return {id:'retake_second',project_id:state.project.id,kind,status:'queued'};};
  await simpleGenerateVideo('',{source_creative_job_id:'job_scene_retake_0001',scene_ids:['scene_2']});
})()`);
assert.equal(targetedRetake.box.retakeRequests.length,1);assert.equal(targetedRetake.box.retakeRequests[0].kind,'video');assert.deepEqual(Array.from(targetedRetake.box.retakeRequests[0].options.scene_ids),['scene_2']);
assert.equal(targetedRetake.box.retakeRequests[0].options.source_creative_job_id,'job_scene_retake_0001');
console.log('Explicit retake includes a currently valid selected shot, without rebuilding other shots or substituting an export.');

const duplicatePlayers=environment();
duplicatePlayers.run(`
  state.advancedEditor=false;state.view='create';state.project.settings.story_workflow_version=2;refreshChatControls=()=>{};chatResultMarkup=()=>'<updated canvas>';
  const result=document.querySelector('#simpleResultContent');let phase=0;globalThis.playerReplacements=[];
  const makePlayer=(key,old)=>({paused:false,getAttribute(name){return name==='src'?'/media/shared.mp4':name==='data-player-key'?key:null;},replaceWith(player){playerReplacements.push({target:key,source:player.getAttribute('data-player-key')});},play:async()=>{}});
  const oldPlayers=[makePlayer('scene_1',true),makePlayer('scene_2',true),makePlayer('scene_3',true)],newPlayers=[makePlayer('scene_1'),makePlayer('scene_2'),makePlayer('scene_3')];
  result.querySelectorAll=()=>phase?newPlayers:oldPlayers;Object.defineProperty(result,'innerHTML',{get(){return '';},set(){phase=1;},configurable:true});refreshChatFragments();
`);
assert.deepEqual(plain(duplicatePlayers.box.playerReplacements),[{target:'scene_1',source:'scene_1'},{target:'scene_2',source:'scene_2'},{target:'scene_3',source:'scene_3'}]);
console.log('Preview refresh preserves each scene player by stable scene key and source, including three shots using the same media URL.');

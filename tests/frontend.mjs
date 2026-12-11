import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const encoderSource=readFileSync(new URL('../web/cloud-export.js',import.meta.url),'utf8');
const encoderBox={window:{isSecureContext:true,MediaRecorder:{},AudioContext:function(){}},HTMLCanvasElement:{prototype:{captureStream(){}}},MediaRecorder:{isTypeSupported:mime=>mime.startsWith('video/mp4')}};
vm.createContext(encoderBox);vm.runInContext(encoderSource,encoderBox);

const source=readFileSync(new URL('../web/app.js',import.meta.url),'utf8').replace('applyIcons();initEvents();boot().then(()=>{setInterval(poll,2000);});','');
const box={document:{querySelector:()=>({hidden:false})},console,crypto:globalThis.crypto,window:{CloudExport:{support:()=>({ok:true,mime:'video/webm',container:'webm'}),describeEncoding:encoderBox.window.CloudExport.describeEncoding}},localStorage:{getItem:()=>null,setItem(){}},structuredClone};
vm.createContext(box);vm.runInContext(source,box);
vm.runInContext(`
state.project={id:'project_test',name:'财税工作台 <script>alert(1)</script>',format:'情景剧',revision:4,width:1080,height:1920,fps:25,settings:{brand_mark:true},review_status:'pending',script:{title:'开店前先确认',body:'小都：先把业务说清楚。',source_ids:[]},scenes:[{id:'scene_one',actor_id:'xiaodu',text:'先把业务说清楚',duration:4}],clips:[{id:'clip_one',track:'video',start:0,duration:4,scene_id:'scene_one',enabled:true}]};
state.actors=[{id:'xiaodu',name:'小都',role:'财税顾问',voice:{label:'小都固定音色',locked:true,model:'seed-tts'},sample:{text:'我是小都'}}];
state.projects=[state.project];state.topics=[{id:'topic_one',title:'开店前先确认',format:'情景剧',status:'idea',source_ids:[]}];
state.capabilities={hosted:true,ffmpeg:false,browser_export:true,scheduler:false,llm:{configured:false},tts:{configured:true,supported:false},video:{configured:true,supported:false},publish:{configured:false}};
state.settings={llm:{},tts:{},video:{},publish:{}};
state.batchTopics=new Set(['topic_one']);
globalThis.rendered=[];
showDialog=(title,body,footer,opts)=>rendered.push({title,body,footer,opts});
renderExport();renderGeneration();renderSettingsDialog();renderPublishDialog();renderBatchDialog();showLogin();renderHelp();renderScriptDialog();renderReviewDialog();baseRenderTopics();
globalThis.flags={tts:providerReady('tts'),video:providerReady('video')};
`,box);
assert.equal(box.rendered.length,10);
assert.equal(box.flags.tts,false,'Unsupported TTS must stay disabled even with a saved key');
assert.equal(box.flags.video,false,'Unsupported video must stay disabled even with a saved key');
for(const panel of box.rendered){assert(!panel.body.includes('</option value='),`Malformed option in ${panel.title}`);assert(!panel.body.includes('NaN'),`Invalid numeric value in ${panel.title}`);assert(!panel.body.includes('<script>alert(1)</script>'),'Project titles must be escaped');}
const exp=box.rendered.find(p=>p.title==='导出成片');assert(exp.body.includes('逐帧合成 · MP4 · 开始时检测可用编码器'));assert(exp.footer.includes('开始逐帧合成 MP4'));assert(!exp.footer.includes('disabled'));
const gen=box.rendered.find(p=>p.title==='自动生产');assert(gen.body.includes('name="render" type="checkbox" checked'));assert(gen.body.includes('name="generate_topic"'));assert(gen.body.includes('自动合成并保存成片'));
const batch=box.rendered.find(p=>p.title==='批量生产');assert(batch.body.includes('<option value="ai" disabled>'));
const login=box.rendered.find(p=>p.title==='登录私人工作区');assert(login.footer.includes('/signin-with-chatgpt'));assert(!login.body.includes('访问令牌'));
const pub=box.rendered.find(p=>p.title==='发布管理');assert(pub.body.includes('disabled>自动排期'));assert(pub.body.includes('type="datetime-local" disabled'));
assert(readFileSync(new URL('../web/index.html',import.meta.url),'utf8').includes('/cloud-export.js'));
console.log('Frontend checks passed: 10 dialog renders, escaping, export wiring, hosted capability gates.');

vm.runInContext(`
state.settings.llm={base_url:'https://ark.cn-beijing.volces.com/api/v3',api_key_configured:true,model:'custom-endpoint'};
state.providerDiscovery.llm={provider:{id:'ark',name:'火山方舟'},models:[{id:'real-model',name:'真实可见模型',owned_by:'ByteDance'}],authenticated:true,source:'api'};
globalThis.options=modelOptions('llm');
globalThis.filtered=modelOptions('llm','不存在','real-model');
state.jobs=[{id:'pipeline_one',project_id:state.project.id,kind:'pipeline',status:'completed',progress:100,result:{awaiting_browser_render:true},steps:[{kind:'voice',label:'固定音色',status:'completed'}]}];
globalThis.waitCard=jobCard(state.jobs[0]);
globalThis.textLabels=[providerLabel('llm'),providerLabel('tts'),providerLabel('video')];
window.CloudExport.support=()=>({ok:true,mime:'video/mp4;codecs=avc1.42001E,mp4a.40.2',container:'mp4'});
renderExport();
`,box);
assert(box.options.includes('real-model')&&box.options.includes('真实可见模型'),'Models should come from server discovery');
assert(box.options.includes('custom-endpoint')&&box.options.includes('已保存，目录待核对'),'Existing model must not disappear if discovery omits it');
assert(box.filtered.includes('real-model'),'Search preserves the current selected model');
assert(box.waitCard.includes('待合成成片')&&box.waitCard.includes('continue-render'),'Server stage completion is not final video completion');
assert.deepEqual(Array.from(box.textLabels),['文本模型','语音模型','视频模型']);
const mp4Panel=box.rendered.at(-1);assert(mp4Panel.body.includes('开始时检测可用编码器'));assert(mp4Panel.footer.includes('开始逐帧合成 MP4'));
console.log('Upgrade checks passed: discovered models, retained selection, precise provider labels, resumable steps and native MP4 selection.');

// Separate provider buttons must save/test only their own section.
box.FormData=class {constructor(form){this.form=form;}entries(){return this.form.entries[Symbol.iterator]();}};
await vm.runInContext(`
(async()=>{
  globalThis.providerCalls=[];
  const form={entries:[['llm.model','text-model'],['llm.api_key',''],['tts.model','speech-model'],['video.model','video-model']],querySelector:()=>null};
  document.querySelector=selector=>selector==='#settingsForm'?form:null;
  toast=()=>{};renderInspector=()=>{};state.dialogView=null;
  api=async(path,options)=>{providerCalls.push({path,...options});return path==='/settings'?{llm:{model:'text-model',api_key_configured:true},tts:{model:'speech-model'},video:{model:'video-model'},capabilities:{llm:{configured:true}}}:{ok:true,message:'文本模型实际连接通过'};};
  await verifyProvider('llm');
})()
`,box);
assert.deepEqual(Object.keys(box.providerCalls[0].data),['llm'],'Text validation must not save or validate unrelated media sections');
assert.equal(box.providerCalls[1].data.provider,'llm');
assert.equal(encoderBox.window.CloudExport.support({engine:'realtime'}).container,'mp4');
encoderBox.MediaRecorder.isTypeSupported=mime=>mime.startsWith('video/webm');
assert.equal(encoderBox.window.CloudExport.support({engine:'realtime'}).container,'webm');
console.log('Provider-isolation and actual encoder feature-detection checks passed.');

// The page must not create concurrent paid requests for a single queued job.
await vm.runInContext(`
(async()=>{
  state.jobs=[{id:'queued_one',kind:'pipeline',status:'queued',created_at:'2026-12-11T00:00:00Z'}];state.advanceBusy=false;state.advanceLast=new Map();state.advanceErrors=new Map();state.browserExport=null;document.hidden=false;
  renderStatus=()=>{};globalThis.advanceCalls=0;
  let finish;api=async()=>{advanceCalls++;return await new Promise(resolve=>finish=resolve);};
  const one=advanceQueue();const two=advanceQueue();finish({id:'queued_one',kind:'pipeline',status:'running'});await Promise.all([one,two]);
})()
`,box);
assert.equal(box.advanceCalls,1,'Only one advance request may be in flight');
console.log('Queue single-flight guard passed.');

// Regression: MP4 may contain VP9/Opus; requested support is not an actual codec report.
const encoder=encoderBox.window.CloudExport;
encoderBox.MediaRecorder.isTypeSupported=mime=>mime==='video/mp4';
assert.equal(encoder.support({engine:'realtime'}).label,'MP4 / 浏览器编码');
assert.equal(encoder.support({engine:'realtime'}).video_codec,null);
encoderBox.MediaRecorder.isTypeSupported=mime=>mime.startsWith('video/mp4');
assert.equal(encoder.support({engine:'realtime'}).label,'MP4 / H.264 + AAC','Explicit supported AVC/AAC is preferred over generic MP4');
const actual=encoder.recordingEncoding('video/mp4;codecs=vp09.00.10.08,opus','video/mp4','video/mp4;codecs=avc1.42E01E,mp4a.40.2');
assert.equal(actual.container,'mp4');
assert.equal(actual.label,'MP4 / VP9 + Opus');
assert.equal(actual.video_codec,'VP9');
assert.equal(actual.audio_codec,'Opus');
assert.equal(actual.codec_source,'recorder.mimeType');
assert(actual.requested_mime.includes('avc1')&&actual.mime.includes('vp09'),'Keep the requested and actual codec reports separately');
const unspecified=encoder.recordingEncoding('video/mp4','video/mp4','video/mp4;codecs=avc1.42E01E,mp4a.40.2');
assert.equal(unspecified.label,'MP4 / 浏览器编码','Generic recorder MIME cannot inherit requested codecs');
assert.equal(unspecified.video_codec,null);
const chunkReported=encoder.recordingEncoding('video/mp4','video/mp4;codecs="vp09.00.10.08,opus"','video/mp4');
assert.equal(chunkReported.label,'MP4 / VP9 + Opus');
assert.equal(chunkReported.codec_source,'dataavailable.type');
vm.runInContext(`window.CloudExport.support=()=>({ok:true,mime:'video/mp4',container:'mp4'});renderExport();`,box);
assert(box.rendered.at(-1).body.includes('开始时检测可用编码器'));
assert(!box.rendered.at(-1).body.includes('H.264 + AAC'),'Generic MP4 UI must not claim H.264/AAC');
console.log('Codec regression checks passed: generic MP4, explicit AVC/AAC preference, actual recorder fallback, chunk MIME, honest UI.');

// Service copy must distinguish the official TTS protocol and a publish gateway from account model discovery.
vm.runInContext(`
state.providerDiscovery.tts={source:'official_protocol',authenticated:false,models:[{id:'doubao-seed-tts-3.0',name:'豆包语音合成 3.0'}]};
state.providerVerification.publish=null;state.providerDiscovery.publish=null;state.settings.publish={};
renderSettingsDialog();
globalThis.publishStatus=providerStatusMarkup('publish');
globalThis.ttsStatus=providerStatusMarkup('tts');
`,box);
const settingsCopy=box.rendered.at(-1).body;
const ttsSection=settingsCopy.match(/<section class="provider-block" data-provider-section="tts">([\s\S]*?)<\/section>/)?.[1]||'';
assert(ttsSection.includes('自动识别语音服务，沿用演员已锁定的音色'));
assert(ttsSection.includes('aria-label="搜索语音模型"')&&ttsSection.includes('aria-label="语音模型"'));
assert(ttsSection.includes('官方接口')&&!ttsSection.includes('模型厂商与型号由服务目录提供'));
assert(!ttsSection.includes('读取语音模型目录')&&!ttsSection.includes('固定音色型号'));
assert(box.ttsStatus.includes('官方接口识别')&&!box.ttsStatus.includes('目录已获取'));
assert(box.publishStatus.includes('配置发布网关 HTTPS 地址与 Token'));
assert(!box.publishStatus.includes('模型目录'));
console.log('Service copy checks passed: official TTS protocol and publish gateway instructions.');

// Pending production steps are executable work; pending editorial review keeps its existing label.
vm.runInContext(`
globalThis.pendingStepCard=jobCard({id:'step_copy',project_id:state.project.id,kind:'pipeline',status:'queued',steps:[{kind:'voice',label:'固定音色配音',status:'pending'}]});
globalThis.pendingReviewBadge=badge('pending');
`,box);
assert(box.pendingStepCard.includes('待执行')&&!box.pendingStepCard.includes('待审核'));
assert(box.pendingReviewBadge.includes('待审核'));

// A settings catalogue restored from the server must not briefly become "0 models" while refreshing.
vm.runInContext(`
state.dialogView='settings';delete state.providerDiscovery.llm;
state.settings.discoveries={llm:{models:Array.from({length:29},(_,i)=>({id:'saved_model_'+i,name:'云端模型 '+i}))}};
globalThis.modelCountNode={textContent:''};globalThis.modelSelectNode={value:'',innerHTML:''};
document.querySelector=selector=>selector==='#modelCount_llm'?modelCountNode:selector==='#modelSelect_llm'?modelSelectNode:null;
document.querySelectorAll=()=>[];
state.providerBusy.add('llm');refreshProviderUI('llm');
globalThis.loadingModelCount=modelCountNode.textContent;
globalThis.loadingModelOptions=modelSelectNode.innerHTML;
state.providerBusy.delete('llm');refreshProviderUI('llm');
globalThis.savedModelCount=modelCountNode.textContent;
state.providerDiscovery.llm={models:[{id:'fresh_model',name:'刷新后的模型'}]};refreshProviderUI('llm');
globalThis.freshModelCount=modelCountNode.textContent;
globalThis.freshModelOptions=modelSelectNode.innerHTML;
`,box);
assert.equal(box.loadingModelCount,'正在刷新');
assert(box.loadingModelOptions.includes('saved_model_28'),'Refresh keeps the server catalogue in the model picker');
assert.equal(box.savedModelCount,'29 个模型');
assert.equal(box.freshModelCount,'1 个模型');
assert(box.freshModelOptions.includes('fresh_model')&&!box.freshModelOptions.includes('saved_model_28'));
console.log('Production UI regressions passed: pending step/review labels and honest model counts while refreshing.');

// Exercise recovery and saves in a fresh page context without network or live credentials.
const recoveryNodes=new Map();
const recoveryNode=selector=>{if(!recoveryNodes.has(selector))recoveryNodes.set(selector,{hidden:false,innerHTML:'',textContent:'',value:'',className:'',style:{},classList:{toggle(){}},setAttribute(){}});return recoveryNodes.get(selector);};
const recoveryBox={document:{body:{dataset:{theme:'light'}},querySelector:recoveryNode,querySelectorAll:()=>[],hidden:false},console,crypto:globalThis.crypto,window:{CloudExport:{support:()=>({ok:true,mime:'video/mp4',container:'mp4'}),describeEncoding:encoder.describeEncoding}},localStorage:{getItem:()=>null,setItem(){}},structuredClone,clearTimeout(){},setTimeout(){return 1;}};
vm.createContext(recoveryBox);vm.runInContext(source,recoveryBox);
await vm.runInContext(`
(async()=>{
  state.project={id:'original_project',name:'恢复测试',format:'情景剧',revision:1,topic_id:null,width:1080,height:1920,fps:25,script:{},scenes:[],clips:[],settings:{theme:'light'},review_status:'pending'};
  state.projects=[state.project];state.jobs=[];state.dirty=false;state.dialogDirty=true;
  globalThis.initialProject=structuredClone(state.project);globalThis.topicInPatch=editable().topic_id;
  globalThis.transport=[];
  api=async(path,options={})=>{transport.push({path,method:options.method||'GET'});return {id:'clean_start',project_id:'original_project',kind:'pipeline',status:'queued',options:{}};};
  renderJobsDialog=()=>{};renderHeader=()=>{};renderStatus=()=>{};toast=()=>{};pause=()=>{};advanceQueue=async()=>{};maybeAutoExport=async()=>{};
  await submitJob('pipeline',{mode:'ai',render:false});await openView('jobs');
  globalThis.afterCleanActions=structuredClone(state.project);
  api=async()=>({project:{...state.project,revision:2},projects:[{...state.project,revision:2}]});renderEditor=()=>{};
  await refreshState(true);
})()
`,recoveryBox);
assert.equal(recoveryBox.topicInPatch,null,'Unassigned topic must remain null in save payloads');
assert.deepEqual(JSON.parse(JSON.stringify(recoveryBox.transport)),[{path:'/jobs',method:'POST'}],'Starting production and viewing jobs without edits must not PATCH the project');
assert.deepEqual(recoveryBox.afterCleanActions,recoveryBox.initialProject);
assert(recoveryNodes.get('#saveText').textContent.includes('v2'),'A project refresh must update the version displayed in the header');
vm.runInContext(`
globalThis.conflictJob={id:'conflict_job',project_id:'original_project',project_revision:1,kind:'pipeline',status:'failed',options:{render:true},error:'项目版本已变化',diagnostics:{revision_conflict:true,expected_revision:1,current_revision:2},steps:[{kind:'voice',status:'failed',label:'配音'}]};
globalThis.ordinaryJob={...conflictJob,id:'ordinary_job',diagnostics:{provider_status:503},error:'语音服务暂时不可用'};
globalThis.conflictCard=jobCard(conflictJob);globalThis.ordinaryCard=jobCard(ordinaryJob);
globalThis.legacyCard=jobCard({...conflictJob,diagnostics:{},error:'项目已被编辑。任务已暂停，已有模型产物保留在素材库，未覆盖当前项目。'});
globalThis.runningConflictCard=jobCard({...conflictJob,status:'running'});
globalThis.reviewStillPending=badge('pending');
`,recoveryBox);
assert(recoveryBox.conflictCard.includes('data-action="fork-job"')&&!recoveryBox.conflictCard.includes('data-action="retry-job"'));
assert(recoveryBox.conflictCard.includes('任务基于 v1，当前项目 v2'));
assert(recoveryBox.ordinaryCard.includes('data-action="retry-job"')&&!recoveryBox.ordinaryCard.includes('data-action="fork-job"'));
assert(recoveryBox.legacyCard.includes('data-action="fork-job"'),'The exact deployed legacy conflict message remains recoverable');
assert(!recoveryBox.runningConflictCard.includes('data-action="fork-job"'));
assert(recoveryBox.reviewStillPending.includes('待审核'));
await vm.runInContext(`
(async()=>{
  state.jobs=[conflictJob];state.dirty=false;state.saving=false;state.dialogView='jobs';
  globalThis.originalBeforeRecovery=structuredClone(state.project);const original=state.project;
  globalThis.forkRequests=[];globalThis.bootCalls=[];globalThis.audioPrepared={state:'running',close:async()=>{}};
  preparePipelineAudio=()=>audioPrepared;
  api=async(path,options={})=>{forkRequests.push({path,method:options.method||'GET'});return new Promise(resolve=>globalThis.finishFork=resolve);};
  boot=async(id,options)=>{bootCalls.push({id,options});state.project={...original,id,revision:1};state.jobs=[conflictJob,recoveredJob];return {project:state.project};};
  globalThis.recoveredJob={id:'recovered_job',project_id:'recovered_project',parent_job_id:'conflict_job',kind:'pipeline',status:'queued',options:{render:true}};
  const first=forkJob('conflict_job'),second=forkJob('conflict_job');
  globalThis.busyRecoveryCard=jobCard(conflictJob);
  finishFork(recoveredJob);await Promise.all([first,second]);
  globalThis.originalAfterRecovery=structuredClone(original);
  globalThis.recoveryQueued=state.autoExportJobs.has('recovered_job')&&state.pipelineAudio.get('recovered_job')===audioPrepared;
  globalThis.newReviewStatus=state.project.review_status;
  state.jobs.push(ordinaryJob);
})()
`,recoveryBox);
assert.equal(recoveryBox.forkRequests.length,1,'Duplicate clicks must issue only one fork request');
assert.equal(recoveryBox.forkRequests[0].path,'/jobs/conflict_job/fork');
assert(recoveryBox.busyRecoveryCard.includes('disabled aria-busy="true"'),'Recovery button is disabled while its request is running');
assert.equal(recoveryBox.bootCalls[0].id,'recovered_project');
assert.equal(recoveryBox.bootCalls[0].options.preserveTheme,true);
assert.deepEqual(recoveryBox.originalBeforeRecovery,recoveryBox.originalAfterRecovery,'Fork recovery must not edit the original project');
assert.equal(recoveryBox.newReviewStatus,'pending');
assert.equal(recoveryBox.recoveryQueued,true,'The recovered pipeline must resume automatic final export');
await assert.rejects(vm.runInContext(`forkJob('ordinary_job')`,recoveryBox),/明确发生项目版本冲突/);
assert.equal(recoveryBox.forkRequests.length,1,'Unrelated failures cannot invoke the fork endpoint');

// Identical poll responses must preserve the mounted buttons and focus targets.
vm.runInContext(`
globalThis.listWrites=0;globalThis.focusTarget={name:'retry button'};
const node={};Object.defineProperty(node,'innerHTML',{set(value){listWrites++;this.markup=value;focusTarget={name:'new button '+listWrites};},get(){return this.markup;}});
const stable={...ordinaryJob,progress:53};updateJobList(node,[stable]);const mounted=focusTarget;
updateJobList(node,[{...stable,updated_at:'later backend timestamp'}]);
globalThis.sameButtonPreserved=focusTarget===mounted;
globalThis.writesAfterIdenticalPoll=listWrites;
updateJobList(node,[{...stable,progress:54}]);globalThis.writesAfterChangedPoll=listWrites;
state.capabilities.video={configured:true,supported:true,verified:false};state.settings.verifications={};
state.providerVerification.video={ok:true,level:'catalogue'};globalThis.catalogueOnlyBadge=providerConnectionLabel('video');
state.providerVerification.video={ok:true,level:'generation'};globalThis.generatedBadge=providerConnectionLabel('video');
state.capabilities.video.configured=false;globalThis.unconfiguredBadge=providerConnectionLabel('video');
state.inspector='ai';renderInspector();
`,recoveryBox);
assert.equal(recoveryBox.sameButtonPreserved,true);
assert.equal(recoveryBox.writesAfterIdenticalPoll,1,'Unchanged visible job data must not rebuild the list DOM');
assert.equal(recoveryBox.writesAfterChangedPoll,2);
assert.equal(recoveryBox.catalogueOnlyBadge,'已配置');
assert.equal(recoveryBox.generatedBadge,'已验证');
assert.equal(recoveryBox.unconfiguredBadge,'待配置');
assert(recoveryNodes.get('#inspectorBody').innerHTML.includes('MP4 或 WebM'));
assert(!recoveryNodes.get('#inspectorBody').innerHTML.includes('新配音和角色动画需接入'));
console.log('Recovery regressions passed: null topics, clean saves, visible revision, explicit conflict-only fork, duplicate-click guard, auto-export, stable job DOM and honest provider badges.');

// Run the real recorder loop against a controlled 60 Hz clock, video and audio graph.
// This measures scheduling/work only; it deliberately makes no claim about encoded frame rate.
let renderClock=0,renderFrameId=0,measureCalls=0,gradientCreates=0,canvasPaints=0;
const cancelledFrames=new Set(),audioStarts=[],renderProgress=[];
class FakeVideo {
  constructor(){this.listeners=new Map();this.paused=true;this.seeking=false;this.duration=2.4;this.videoWidth=720;this.videoHeight=1280;this.position=0;this.playedAt=0;}
  addEventListener(name,fn){this.listeners.set(name,fn);}
  removeEventListener(name,fn){if(this.listeners.get(name)===fn)this.listeners.delete(name);}
  get currentTime(){return this.paused?this.position:Math.min(this.duration,this.position+renderClock-this.playedAt);}
  set currentTime(value){this.position=value;this.playedAt=renderClock;queueMicrotask(()=>this.listeners.get('seeked')?.());}
  load(){if(this.src)queueMicrotask(()=>this.listeners.get('loadeddata')?.());}
  play(){if(this.paused){this.playedAt=renderClock;this.paused=false;}return Promise.resolve();}
  pause(){this.position=this.currentTime;this.paused=true;}
  removeAttribute(name){if(name==='src')this.src='';}
}
const fakeAudioNode=()=>({gain:{value:1},connect(){},start(...args){audioStarts.push(args);},stop(){},disconnect(){}});
class FakeAudioContext {
  constructor(){this.state='running';}
  get currentTime(){return renderClock;}
  async resume(){this.state='running';}
  async close(){this.state='closed';}
  createMediaStreamDestination(){return {stream:{getAudioTracks:()=>[{stop(){}}]}};}
  createOscillator(){return {connect(){},start(){},stop(){},disconnect(){}};}
  createGain(){return fakeAudioNode();}
  createBufferSource(){return fakeAudioNode();}
  async decodeAudioData(){return {duration:2.4,numberOfChannels:1};}
}
class FakeRecorder {
  static isTypeSupported(mime){return mime==='video/mp4';}
  constructor(){this.mimeType='video/mp4;codecs=vp09.00.10.08,opus';this.state='inactive';}
  start(){this.state='recording';}
  stop(){this.state='inactive';queueMicrotask(()=>{this.ondataavailable({data:new Blob([new Uint8Array(2048)],{type:this.mimeType})});this.onstop();});}
}
const fakeCanvasContext={font:'',save(){},restore(){},fillRect(){},fillText(){},drawImage(){canvasPaints++;},measureText(value){measureCalls++;return {width:value.length*18};},createLinearGradient(){gradientCreates++;return {addColorStop(){}};}};
const fakeCanvas={getContext:()=>fakeCanvasContext,captureStream:()=>({addTrack(){},getTracks:()=>[{stop(){}}]})};
const renderBox={window:{isSecureContext:true,MediaRecorder:FakeRecorder,AudioContext:FakeAudioContext},MediaRecorder:FakeRecorder,HTMLCanvasElement:{prototype:{captureStream(){}}},Blob,AbortController,DOMException,performance:{now:()=>renderClock*1000},setTimeout,clearTimeout,
  document:{hidden:false,fonts:{ready:Promise.resolve()},addEventListener(){},removeEventListener(){},createElement:kind=>kind==='canvas'?fakeCanvas:new FakeVideo()},
  fetch:async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)}),
  requestAnimationFrame:callback=>{const id=++renderFrameId;queueMicrotask(()=>{if(!cancelledFrames.has(id)){renderClock+=1/60;callback(renderClock*1000);}});return id;},cancelAnimationFrame:id=>cancelledFrames.add(id)};
vm.createContext(renderBox);vm.runInContext(encoderSource,renderBox);
const simulated=await renderBox.window.CloudExport.record({project:{name:'测试片',width:1080,height:1920,fps:25,script:{title:'核对凭证'},settings:{brand_mark:true},scenes:[{id:'scene_render'}],clips:[{id:'video_render',track:'video',asset_id:'video_source',scene_id:'scene_render',start:0,duration:2.4},{id:'voice_render',track:'audio',asset_id:'voice_source',start:0,duration:2.4,volume:1},{id:'caption_render',track:'text',text:'核对银行流水和发票信息，保留完整凭证。',start:0,duration:2.4}]},assets:[{id:'video_source',kind:'video',url:'/media/source.mp4'},{id:'voice_source',kind:'audio',url:'/media/voice.mp3'}]}, {engine:'realtime',onProgress:detail=>renderProgress.push(detail)});
assert.equal(simulated.target_fps,25);
assert(simulated.render_stats.canvas_draws>=59&&simulated.render_stats.canvas_draws<=62,'60 Hz callbacks must preserve a 25 FPS drawing grid, not quantize it to 20 FPS');
assert.equal(canvasPaints,simulated.render_stats.canvas_draws+1,'Diagnostics count recording draws separately from the prepared first frame');
assert.equal(gradientCreates,1,'The static gradient must not be rebuilt every frame');
assert(measureCalls<100,'Repeated static captions/title must reuse measured text layouts');
assert(simulated.render_stats.progress_updates<=12,'Recording progress updates should remain approximately 4 Hz including final update');
assert.equal(simulated.render_stats.progress_updates,renderProgress.filter(p=>p.stage==='recording').length);
assert.equal(simulated.render_stats.seek_count,0,'Stable video playback must not incur additional seeking');
assert.deepEqual(audioStarts,[[0,0,2.4]],'Audio scheduling stays on the original AudioContext timeline');
assert(!('actual_fps' in simulated)&&!('actual_fps' in simulated.render_stats),'Drawing diagnostics must not masquerade as actual encoded FPS');

// Rebuild only the subtitle track using the dedicated CAS endpoint; no model job is submitted.
await vm.runInContext(`
(async()=>{
  state.project={...state.project,revision:2,scenes:[{id:'subtitle_scene',actor_id:'xiaodu',duration:5,text:'请核对。'}],clips:[{id:'paid_video',track:'video',asset_id:'saved_video',start:0,duration:5},{id:'paid_voice',track:'audio',asset_id:'saved_voice',start:0,duration:4.6},{id:'brand',track:'fx',start:0,duration:5},{id:'old_text',track:'text',text:'对。',start:4.6,duration:.4}]};
  state.dialogDirty=false;state.dirty=false;state.dialogView='script';
  globalThis.preservedTracks=structuredClone(state.project.clips.filter(c=>c.track!=='text'));globalThis.captionRequests=[];
  confirmAction=async()=>true;showDialog=(title,body)=>{globalThis.rebuiltPanel={title,body};};
  api=async(path,options)=>{captionRequests.push({path,...options});return {...state.project,revision:3,review_status:'pending',clips:[...preservedTracks,{id:'new_text',track:'text',text:'请核对。',start:0,duration:5}]};};
  const first=rebuildCaptions(),second=rebuildCaptions();await Promise.all([first,second]);
  globalThis.rebuiltTracks=structuredClone(state.project.clips.filter(c=>c.track!=='text'));
  globalThis.captionRevision=state.project.revision;globalThis.captionUndo=state.undo.at(-1);
})()
`,recoveryBox);
assert.equal(recoveryBox.captionRequests.length,1);
assert(recoveryBox.captionRequests[0].path.endsWith('/captions/rebuild'));
assert.equal(recoveryBox.captionRequests[0].data.expected_revision,2);
assert.deepEqual(recoveryBox.preservedTracks,recoveryBox.rebuiltTracks);
assert.equal(recoveryBox.captionRevision,3);
assert(recoveryBox.rebuiltPanel.body.includes('data-action="sync-captions"')&&recoveryBox.rebuiltPanel.body.includes('重建字幕'));
assert(recoveryBox.captionUndo.clips.some(c=>c.id==='old_text'),'Subtitle rebuild remains undoable');
assert(!recoveryBox.captionRequests.some(request=>request.path==='/jobs'));
console.log('Renderer/caption checks passed: 60 Hz → 25 FPS drawing grid, cached layout/gradient, 4 Hz progress, unchanged audio schedule, honest diagnostics and subtitle-only CAS rebuild.');

// Simulate a decoder that needs 120 ms to start: voice must wait for video readiness,
// while original TTS sample offset, duration and playback speed stay unchanged.
const originalVideoPlay=FakeVideo.prototype.play,originalRecorderStart=FakeRecorder.prototype.start;
const readyTimes=[],captureStarts=[];
FakeVideo.prototype.play=function(){return new Promise(resolve=>queueMicrotask(()=>{renderClock+=.12;originalVideoPlay.call(this).then(()=>{readyTimes.push(renderClock);resolve();});}));};
FakeRecorder.prototype.start=function(){captureStarts.push(renderClock);originalRecorderStart.call(this);};
renderClock=0;renderFrameId=0;cancelledFrames.clear();audioStarts.length=0;
const syncOutput=await renderBox.window.CloudExport.record({project:{name:'启动同步测试',width:1080,height:1920,fps:25,script:{title:'声音与画面'},settings:{},scenes:[{id:'sync_scene'}],clips:[{id:'sync_video',track:'video',asset_id:'sync_source',scene_id:'sync_scene',start:0,duration:2.4},{id:'sync_voice',track:'audio',asset_id:'sync_tts',start:0,duration:2.4,volume:1}]},assets:[{id:'sync_source',kind:'video',url:'/media/sync.mp4'},{id:'sync_tts',kind:'audio',url:'/media/sync.mp3'}]}, {engine:'realtime'});
FakeVideo.prototype.play=originalVideoPlay;FakeRecorder.prototype.start=originalRecorderStart;
assert.equal(readyTimes.length,2,'The decoder is prewarmed and first-shot playback readiness is awaited');
assert(audioStarts[0][0]>=readyTimes[1],'The common audio origin must follow first-video readiness');
assert(audioStarts[0][0]>=captureStarts[0],'TTS must not be scheduled before recorder.start is invoked');
assert.deepEqual(audioStarts[0].slice(1),[0,2.4],'The correction must not trim TTS or alter its playback length');
assert.equal(syncOutput.render_stats.sync_threshold_ms,280,'Explicit compatibility capture must not retain the costly 80 ms seek loop');
assert.equal(syncOutput.render_stats.first_video_start_wait_ms,120);
assert.equal(syncOutput.render_stats.video_warmup_ms,120);
assert.equal(syncOutput.render_stats.presented_frame_samples,0,'Absent frame callbacks must not invent presentation measurements');
recoveryBox.syncReport=syncOutput.render_stats;
vm.runInContext(`globalThis.syncDiagnosticUI=recordingDiagnostics({render_stats:syncReport});`,recoveryBox);
assert(recoveryBox.syncDiagnosticUI.includes('<details')&&recoveryBox.syncDiagnosticUI.includes('录制诊断'));
assert(recoveryBox.syncDiagnosticUI.includes('无法测量')&&recoveryBox.syncDiagnosticUI.includes('不是成片实际编码帧率'));
console.log('Playback sync checks passed: decoder prewarm, first-video start barrier, recorder-before-TTS, relaxed compatibility tolerance and honest collapsed diagnostics.');

// Deterministic export feeds the encoder an explicit time grid even when decoding/encoding is slow.
let fixedWall=0,closedFrameSamples=0,disposedInputs=0,frameFallbackCalls=0,cancelledOutputs=0;
const fixedVideoCalls=[],fixedAudioStarts=[],fixedAudioBuffers=[],fixedVideoConfigs=[];
const fixedFlags={dropFrame:false,noEncoder:false};
class FixedOfflineAudio {
  constructor(channels,length,sampleRate){this.numberOfChannels=channels;this.length=length;this.sampleRate=sampleRate;this.destination={};}
  async decodeAudioData(){return {duration:.6};}
  createBufferSource(){return {connect(){},start(...args){fixedAudioStarts.push(args);}};}
  createGain(){return {gain:{value:1},connect(){}};}
  async startRendering(){return {length:this.length,sampleRate:this.sampleRate,numberOfChannels:this.numberOfChannels};}
}
class FixedInput {
  async getPrimaryVideoTrack(){return {canDecode:async()=>true,getFirstTimestamp:async()=>0,computeDuration:async()=>1.2};}
  dispose(){disposedInputs++;}
}
class FixedSink {
  async *samplesAtTimestamps(timestamps){for(const timestamp of timestamps){fixedWall+=47;yield {timestamp:Math.floor((timestamp+1e-8)*24)/24,displayWidth:720,displayHeight:1280,draw(){},close(){closedFrameSamples++;}};}}
}
class FixedCanvasSource {
  constructor(canvas,config){this.config=config;fixedVideoConfigs.push(config);}
  async add(timestamp,duration){const index=fixedVideoCalls.length;fixedVideoCalls.push({timestamp,duration});fixedWall+=91;await Promise.resolve();if(!fixedFlags.dropFrame||index!==7)this.config.onEncodedPacket({timestamp:Math.trunc(timestamp*1e6)/1e6});}
  close(){}
}
class FixedAudioSource {
  constructor(config){this.config=config;}
  async add(buffer){fixedAudioBuffers.push(buffer);this.config.onEncodedPacket({timestamp:0});}
  close(){}
}
class FixedOutput {
  constructor(options){this.target=options.target;}
  addVideoTrack(source,metadata){this.video=source;this.metadata=metadata;}
  addAudioTrack(source){this.audio=source;}
  async start(){}
  async finalize(){const data=new Uint8Array(2048);data.set([102,116,121,112],4);this.target.buffer=data.buffer;}
  async getMimeType(){return 'video/mp4;codecs=vp09.00.10.08,opus';}
  async cancel(){cancelledOutputs++;}
}
const fixedLibrary={canEncodeVideo:async codec=>!fixedFlags.noEncoder&&codec==='vp9',canEncodeAudio:async codec=>!fixedFlags.noEncoder&&codec==='opus',Input:FixedInput,BlobSource:class{},ALL_FORMATS:[],VideoSampleSink:FixedSink,BufferTarget:class{constructor(){this.buffer=null;}},Output:FixedOutput,Mp4OutputFormat:class{},CanvasSource:FixedCanvasSource,AudioBufferSource:FixedAudioSource};
class CountedRealtimeRecorder extends FakeRecorder {constructor(...args){super(...args);frameFallbackCalls++;}}
const fixedBox={...renderBox,window:{isSecureContext:true,VideoEncoder:function(){},VideoDecoder:function(){},AudioEncoder:function(){},OfflineAudioContext:FixedOfflineAudio,AudioContext:FakeAudioContext,MediaRecorder:CountedRealtimeRecorder,Mediabunny:fixedLibrary},MediaRecorder:CountedRealtimeRecorder,performance:{now:()=>fixedWall},fetch:async()=>({ok:true,blob:async()=>new Blob([new Uint8Array(8)]),arrayBuffer:async()=>new ArrayBuffer(8)})};
vm.createContext(fixedBox);vm.runInContext(encoderSource,fixedBox);
const fixedSnapshot={project:{name:'确定性时间轴',width:1080,height:1920,fps:25,settings:{},script:{title:'固定采样测试'},scenes:[{id:'fixed_scene'}],clips:[{id:'fixed_video',track:'video',asset_id:'fixed_source',scene_id:'fixed_scene',start:0,duration:1.2},{id:'fixed_tts_1',track:'audio',asset_id:'fixed_tts',start:0,duration:.48,in:.02},{id:'fixed_tts_2',track:'audio',asset_id:'fixed_tts',start:.6,duration:.6},{id:'fixed_text',track:'text',start:0,duration:1.2,text:'保留原配音'}]},assets:[{id:'fixed_source',kind:'video',url:'/media/fixed.mp4'},{id:'fixed_tts',kind:'audio',url:'/media/fixed.mp3'}]};
assert.equal(fixedBox.window.CloudExport.support().engine,'frame');
assert.equal(fixedBox.window.CloudExport.support({engine:'realtime'}).engine,'realtime');
assert.equal(renderBox.window.CloudExport.support().ok,false,'Missing frame APIs must not silently select realtime recording');
await assert.rejects(renderBox.window.CloudExport.record(fixedSnapshot),/手动选择兼容实时录制/);
const fixedOutput=await fixedBox.window.CloudExport.record(fixedSnapshot);
assert.equal(fixedOutput.renderer,'browser-frame-mp4');
assert.equal(fixedOutput.export_engine,'frame');
assert.equal(fixedOutput.label,'MP4 / VP9 + Opus');
assert.equal(fixedOutput.render_stats.encoded_video_frames,30);
assert.equal(fixedOutput.render_stats.audio_sample_frames,57600);
assert.equal(fixedOutput.render_stats.audio_sample_rate,48000);
assert.equal(fixedVideoConfigs[0].latencyMode,'quality','Encoder quality mode must not drop frames to follow wall time');
assert.equal(fixedVideoCalls.length,30);
for(let index=0;index<30;index++){assert.equal(fixedVideoCalls[index].timestamp,index/25);assert.equal(fixedVideoCalls[index].duration,1/25);}
assert(fixedWall>1200,'The simulated encoder is slower than the video duration');
assert.equal(fixedOutput.duration,1.2,'Slow processing cannot stretch the output timeline');
assert.deepEqual(fixedAudioStarts,[[0,.02,.48],[.6,0,.6]],'Original TTS positions and trims are preserved on the offline clock');
assert.equal(fixedAudioBuffers[0].length,57600);
assert.equal(closedFrameSamples,30,'Every decoded frame must be released');
assert.equal(disposedInputs,1);
assert.equal(frameFallbackCalls,0,'The default path must never construct a realtime recorder');
fixedFlags.dropFrame=true;fixedVideoCalls.length=0;
await assert.rejects(fixedBox.window.CloudExport.record(fixedSnapshot),/编码帧数不完整/);
assert.equal(frameFallbackCalls,0,'A missing frame must fail instead of silently switching to realtime');
assert(cancelledOutputs>0);
fixedFlags.noEncoder=true;fixedFlags.dropFrame=false;
await assert.rejects(fixedBox.window.CloudExport.record(fixedSnapshot),/没有可用的逐帧 MP4 编码组合/);
assert.equal(frameFallbackCalls,0);
recoveryBox.fixedStats=fixedOutput.render_stats;
vm.runInContext(`globalThis.fixedDiagnosticUI=recordingDiagnostics({renderer:'browser-frame-mp4',export_engine:'frame',render_stats:fixedStats});`,recoveryBox);
assert(recoveryBox.fixedDiagnosticUI.includes('逐帧合成诊断')&&recoveryBox.fixedDiagnosticUI.includes('48000'));
assert(recoveryBox.fixedDiagnosticUI.includes('编码回调')&&!recoveryBox.fixedDiagnosticUI.includes('首镜启动等待'));
console.log('Deterministic export checks passed: slow encoder retains exact 25 FPS timestamps, 48 kHz TTS clock, actual codec reporting, frame release and failure without realtime fallback.');

// Drive the actual pointer listeners: clicks, jitter and cancellation must not create edits.
const pointerEvents=new Map(),pointerClasses=new Set();
const pointerClip={dataset:{clip:'pointer_clip'},style:{},classList:{toggle(){}}};
const pointerTimeline={addEventListener:(name,fn)=>pointerEvents.set(`timeline:${name}`,fn),getBoundingClientRect:()=>({left:0,width:1000})};
const pointerDocument={
  querySelector:selector=>selector==='#timelineInner'?pointerTimeline:null,
  querySelectorAll:selector=>selector==='.clip'?[pointerClip]:[],
  body:{classList:{add:name=>pointerClasses.add(name),remove:name=>pointerClasses.delete(name)}},
  addEventListener:(name,fn)=>pointerEvents.set(name,fn),
  removeEventListener:(name,fn)=>{if(pointerEvents.get(name)===fn)pointerEvents.delete(name);}
};
const pointerBox={document:pointerDocument,console,crypto:globalThis.crypto,window:{},localStorage:{getItem:()=>null,setItem(){}},structuredClone};
vm.createContext(pointerBox);vm.runInContext(source,pointerBox);
vm.runInContext(`
renderInspector=()=>{};renderLibrary=()=>{};renderTimeline=()=>{};renderPreview=()=>{};
queueSave=()=>{globalThis.pointerSaveCalls++;};
globalThis.pointerBase={id:'project_pointer',revision:17,name:'保留用户工程',fps:25,settings:{theme:'light'},review_status:'approved',scenes:[],clips:[{id:'pointer_clip',track:'video',start:3.456,duration:4.176,trim_start:0,asset_id:'paid_video',scene_id:'scene_pointer',enabled:true},{id:'timeline_end',track:'fx',start:0,duration:30}]};
globalThis.resetPointer=()=>{state.project=clone(pointerBase);state.snap=true;state.dirty=false;state.undo=[];state.redo=[{kept:true}];state.changeSeq=4;globalThis.pointerSaveCalls=0;};
globalThis.pointerState=()=>clone({project:state.project,dirty:state.dirty,undo:state.undo,redo:state.redo,changeSeq:state.changeSeq,saves:pointerSaveCalls});
initPointerTimeline();
`,pointerBox);
const pointerEvent=(x,handle)=>({button:0,pointerId:7,isPrimary:true,clientX:x,preventDefault(){},target:{dataset:handle?{handle}:{},closest:selector=>selector==='[data-clip]'?pointerClip:null,classList:{contains:()=>false}}});
const pointerStart=handle=>{pointerBox.resetPointer();pointerClip.style={};pointerEvents.get('timeline:pointerdown')(pointerEvent(100,handle));return pointerBox.pointerState();};
const pointerMove=x=>pointerEvents.get('pointermove')?.(pointerEvent(x));
const pointerEnd=(cancel=false)=>pointerEvents.get(cancel?'pointercancel':'pointerup')?.(pointerEvent(100));
let pointerBefore=pointerStart();pointerEnd();
assert.deepEqual(pointerBox.pointerState(),pointerBefore,'A click selects a clip without changing content, review, revision, history or dirty state');
pointerBefore=pointerStart('left');pointerMove(101);pointerMove(103.9);
assert.deepEqual(pointerBox.pointerState(),pointerBefore,'Sub-threshold motion must not snap the original off-grid start or introduce in');
pointerEnd();assert.deepEqual(pointerBox.pointerState(),pointerBefore);
pointerBefore=pointerStart();pointerMove(120);
assert.deepEqual(pointerBox.pointerState(),pointerBefore,'An in-progress drag is a visual draft and must not leak into autosave');
assert(pointerClasses.has('dragging'));pointerEnd();
const dragged=pointerBox.pointerState();
assert.equal(dragged.project.clips[0].start,4.04);assert.equal(dragged.project.revision,17);
assert.equal(dragged.saves,1);assert.equal(dragged.undo.length,1);assert.equal(dragged.redo.length,0);assert.equal(dragged.changeSeq,5);
assert.equal(dragged.dirty,true);assert.equal(dragged.project.review_status,'pending');
assert.deepEqual(dragged.undo[0].clips,pointerBefore.project.clips,'The undo snapshot must contain the complete original clips');
pointerBefore=pointerStart('left');pointerMove(140);pointerEnd(true);
assert.deepEqual(pointerBox.pointerState(),pointerBefore,'Pointer cancellation must discard all trim fields and leave history/dirty state untouched');
assert(!('in' in pointerBox.pointerState().project.clips[0]));
pointerBefore=pointerStart('left');pointerMove(130);pointerMove(100);pointerEnd();
assert.deepEqual(pointerBox.pointerState(),pointerBefore,'Dragging back to an off-grid original position must not round it or create a save');
assert(!pointerClasses.has('dragging'));assert(!pointerEvents.has('pointermove')&&!pointerEvents.has('pointerup')&&!pointerEvents.has('pointercancel'));
console.log('Timeline gesture regressions passed: clicks, sub-threshold jitter, one committed drag, full cancellation and return-to-origin without autosave.');

// HappyWan's native audio is opt-in. Legacy video clips also store volume=1,
// so volume alone must never turn a Seedance source into a second dialogue track.
fixedFlags.noEncoder=false;fixedFlags.dropFrame=false;fixedVideoCalls.length=0;fixedAudioStarts.length=0;
const nativeSnapshot={project:{name:'HappyWan 原声',width:1080,height:1920,fps:25,settings:{auto_caption:false},scenes:[],clips:[{id:'native_clip',track:'video',asset_id:'native_video',start:.08,duration:.4,in:.2,volume:.5},{id:'disabled_tts',track:'audio',asset_id:'unused_tts',start:0,duration:.48,enabled:false}]},assets:[{id:'native_video',kind:'video',url:'/media/native.mp4',has_audio:true,pipeline_audio:'native_happywan'}]};
const nativeOutput=await fixedBox.window.CloudExport.record(nativeSnapshot);
assert.equal(nativeOutput.duration,.48);
assert.equal(fixedAudioStarts.length,1,'Native video contributes exactly one dialogue track, with no disabled TTS overlay');
assert.equal(fixedAudioStarts[0][0],.08);assert.equal(fixedAudioStarts[0][1],.2);assert(Math.abs(fixedAudioStarts[0][2]-.4)<1e-8,'Native audio uses the same trim/start as the picture');
fixedVideoCalls.length=0;fixedAudioStarts.length=0;
const legacyVolumeSnapshot=structuredClone(fixedSnapshot);legacyVolumeSnapshot.project.clips[0].volume=1;
await fixedBox.window.CloudExport.record(legacyVolumeSnapshot);
assert.equal(fixedAudioStarts.length,2,'Legacy Seedance source stays silent despite its historical volume=1 field');
const nativeRealtimeSnapshot=structuredClone(nativeSnapshot);nativeRealtimeSnapshot.project.clips[0].start=0;nativeRealtimeSnapshot.project.clips[0].duration=.4;
const audioCountBefore=audioStarts.length;
await renderBox.window.CloudExport.record(nativeRealtimeSnapshot,{engine:'realtime'});
assert.equal(audioStarts.length,audioCountBefore+1,'The explicit compatibility exporter also retains native video dialogue');
assert.equal(audioStarts.at(-1)[1],.2,'Compatibility recording retains source trim');
console.log('HappyWan export checks passed: native dialogue retained in both exporters, exact trim/start mapping, disabled TTS excluded and legacy Seedance audio remains muted.');

const happyNodes=new Map();
const happyBox={document:{querySelector:selector=>happyNodes.get(selector)||null,querySelectorAll:()=>[]},console,crypto:globalThis.crypto,window:{},localStorage:{getItem:()=>null,setItem(){}},structuredClone,FormData:class {constructor(form){this.form=form;}entries(){return this.form.entries[Symbol.iterator]();}get(name){return this.form.entries.find(([key])=>key===name)?.[1]??null;}}};
vm.createContext(happyBox);vm.runInContext(source,happyBox);
vm.runInContext(`
state.project={id:'happy_source',name:'老板与小都 <script>unsafe</script>',revision:17,format:'情景剧',fps:25,settings:{},script:{body:'核对凭据。'},scenes:[{id:'first',actor_id:'xiaodu',text:'先核对凭据。',duration:3},{id:'second',actor_id:'owner',text:'我把流水找出来。',duration:4}],clips:[]};
state.actors=[{id:'xiaodu',name:'小都',voice:{voiceId:'fixed_xiaodu',label:'固定小都'}},{id:'owner',name:'老板',voice:{voiceId:'fixed_owner',label:'固定老板'}}];
state.assets=[{id:'wrong_voice',kind:'audio',name:'另一个声音',actor_id:'xiaodu',voice_id:'wrong',duration:3,url:'/media/wrong.mp3',created_at:'2026-12-12'},{id:'xiaodu_voice',kind:'audio',name:'小都既有配音',actor_id:'xiaodu',voice_id:'fixed_xiaodu',duration:3,url:'/media/xiaodu.mp3',created_at:'2026-12-11'},{id:'owner_voice',kind:'audio',name:'老板既有配音',actor_id:'owner',voice_id:'fixed_owner',duration:4,url:'/media/owner.mp3'},{id:'native_video',kind:'video',url:'/media/native.mp4',pipeline_audio:'native_happywan'},{id:'legacy_video',kind:'video',url:'/media/legacy.mp4'}];
state.settings={happywan:{base_url:'',api_key_configured:false,model:'happywan-prime',api_key:'SENTINEL-NEVER-RENDER'}};state.capabilities={happywan:{configured:false}};
globalThis.panels=[];showDialog=(title,body,footer,options)=>panels.push({title,body,footer,options});
globalThis.happySettingsMarkup=renderHappyWanSettings();renderHappyWanCompare();
globalThis.automaticReference=happywanAutoReference('xiaodu')?.id;
state.providerVerification.happywan={ok:true,level:'configuration',message:'仅格式检查'};globalThis.configStatus=providerStatusMarkup('happywan');
globalThis.savedOnlyLabel=providerConnectionLabel('happywan');
`,happyBox);
assert(happyBox.happySettingsMarkup.includes('happywan-prime')&&happyBox.happySettingsMarkup.includes('happywan-prime-us'),'Official model choices are visible before a key is saved');
assert(happyBox.happySettingsMarkup.includes('百炼业务空间服务地址'));
assert(!happyBox.happySettingsMarkup.includes('manualModel_happywan')&&!happyBox.happySettingsMarkup.includes('SENTINEL-NEVER-RENDER'),'No manual model entry or secret reflection');
assert(happyBox.panels.at(-1).footer.includes('disabled'),'Missing credentials block a paid comparison');
assert(happyBox.panels.at(-1).body.includes('请先填写 HappyWan'));
assert(!happyBox.panels.at(-1).body.includes('<script>unsafe</script>'));
assert.equal(happyBox.automaticReference,'xiaodu_voice','Automatic reference must match the actor’s bound voice ID, not only the newest audio');
assert(happyBox.configStatus.includes('配置格式已检查')&&!happyBox.configStatus.includes('实际生成已验证'));
assert.equal(happyBox.savedOnlyLabel,'待配置');

happyNodes.set('#sceneVideo',{volume:0,muted:true});
vm.runInContext(`syncNativeVideoAudio({asset_id:'native_video',volume:.5});`,happyBox);
assert.equal(happyNodes.get('#sceneVideo').volume,.5);assert.equal(happyNodes.get('#sceneVideo').muted,false);
vm.runInContext(`state.muted=true;syncNativeVideoAudio({asset_id:'native_video',volume:1});`,happyBox);
assert.equal(happyNodes.get('#sceneVideo').muted,true);
vm.runInContext(`state.muted=false;syncNativeVideoAudio({asset_id:'legacy_video',volume:1});`,happyBox);
assert.equal(happyNodes.get('#sceneVideo').volume,0);assert.equal(happyNodes.get('#sceneVideo').muted,true);

// Network uncertainty retries the same comparison request; duplicate clicks do
// not create a second paid operation, and the original project is not edited.
happyBox.comparisonForm={entries:[['resolution','720P'],['voice_reference.xiaodu','xiaodu_voice']]};
await vm.runInContext(`(async()=>{
  state.settings.happywan={base_url:'https://workspace.cn-beijing.maas.aliyuncs.com',api_key_configured:true,model:'happywan-prime'};state.capabilities.happywan={configured:true};state.providerVerification.happywan=null;
  state.jobs=[];globalThis.sourceBefore=clone(state.project);globalThis.comparisonCalls=[];globalThis.refreshes=[];
  saveNow=async()=>{};refreshState=async include=>{refreshes.push(include);};renderJobsDialog=()=>{};toast=()=>{};advanceQueue=async()=>{};
  renderHappyWanCompare();
  api=async(path,options)=>{comparisonCalls.push({path,...options});throw new Error('网络中断');};
  try{await submitHappyWanComparison(comparisonForm);}catch(error){globalThis.firstError=error.message;}
  api=async(path,options)=>{comparisonCalls.push({path,...options});return new Promise(resolve=>globalThis.finishCompare=resolve);};
  const one=submitHappyWanComparison(comparisonForm),two=submitHappyWanComparison(comparisonForm);await Promise.resolve();
  finishCompare({comparison_id:'pair_one',comparisons:[{mode:'voice_reference',project:{id:'compare_A'},job:{id:'job_A',project_id:'compare_A',status:'queued'}},{mode:'audio_track',project:{id:'compare_B'},job:{id:'job_B',project_id:'compare_B',status:'queued'}}]});
  await Promise.all([one,two]);globalThis.sourceAfter=clone(state.project);globalThis.comparisonScope=state.jobsScope;globalThis.finalJobCount=state.jobs.length;
})()`,happyBox);
assert.equal(happyBox.firstError,'网络中断');assert.equal(happyBox.comparisonCalls.length,2,'One failed call plus one retry; duplicate clicks are suppressed');
assert.equal(happyBox.comparisonCalls[0].data.request_id,happyBox.comparisonCalls[1].data.request_id,'Transport retry reuses the idempotency request ID');
assert.equal(happyBox.comparisonCalls[1].path,'/projects/happy_source/happywan-compare');
assert.equal(happyBox.comparisonCalls[1].data.expected_revision,17);
assert.deepEqual(JSON.parse(JSON.stringify(happyBox.comparisonCalls[1].data.options)),{voice_reference_assets:{xiaodu:'xiaodu_voice'},resolution:'720P',render:false});
assert.deepEqual(happyBox.sourceAfter,happyBox.sourceBefore,'A/B creation never edits the source project');
assert.equal(happyBox.finalJobCount,2);assert.equal(happyBox.comparisonScope,'all');
console.log('HappyWan UI checks passed: automatic documented models, honest configuration status, missing-credential gate, bound-voice reference selection, native preview audio and idempotent isolated A/B submission.');
vm.runInContext(`
state.project.settings.caption_timing='estimated';state.project.settings.auto_caption=false;
state.project.clips=[{id:'full_story',track:'video',asset_id:'native_video',start:0,duration:7,volume:1,native_audio:true},{id:'estimated_caption',track:'text',start:0,duration:3,text:'待核对',enabled:false}];
globalThis.captionControl=toggle('字幕显示','auto_caption',false);
recordEdit=mutator=>mutator(state.project);
`,happyBox);
assert(happyBox.captionControl.includes('已核对，启用字幕'));
await assert.rejects(vm.runInContext(`handleAction('generate-scene-voice')`,happyBox),/连续原声整片/);
await assert.rejects(vm.runInContext(`handleAction('generate-scene-video')`,happyBox),/连续原声整片/);
await assert.rejects(vm.runInContext(`handleAction('rebuild-timeline')`,happyBox),/连续原声/);
await vm.runInContext(`handleAction('enable-estimated-captions');globalThis.reviewedCaptions=clone(state.project);`,happyBox);
assert.equal(happyBox.reviewedCaptions.settings.auto_caption,true);
assert.equal(happyBox.reviewedCaptions.clips[1].enabled,true);
assert.equal(happyBox.reviewedCaptions.settings.caption_timing,'estimated','Manually enabling subtitles must not fabricate verified speech timing');
assert.equal(happyBox.reviewedCaptions.clips[0].native_audio,true);
console.log('HappyWan editing checks passed: native story guarded against legacy per-scene reconstruction and estimated captions require explicit enablement.');

// The main preview button must expose a completed native HappyWan result,
// choose by actual completion time, and never leak another project's output.
const previewNodes=new Map(),previewEvents=new Map();
const previewNode=selector=>{if(!previewNodes.has(selector))previewNodes.set(selector,{dataset:{},style:{},classList:{toggle(){},add(){},remove(){}},setAttribute(){},addEventListener(){},pause(){},getBoundingClientRect:()=>({left:0,width:1000})});return previewNodes.get(selector);};
const previewBox={document:{hidden:false,querySelector:previewNode,querySelectorAll:()=>[],addEventListener:(name,fn)=>previewEvents.set(name,fn)},console,crypto:globalThis.crypto,window:{addEventListener(){}},localStorage:{getItem:()=>null,setItem(){}},structuredClone};
vm.createContext(previewBox);vm.runInContext(source,previewBox);
vm.runInContext(`
state.project={id:'preview_current',name:'当前工程',revision:3,width:1080,height:1920,fps:25,settings:{},scenes:[{id:'preview_scene',duration:8}],clips:[{id:'preview_clip',track:'video',start:0,duration:8}]};
state.projects=[state.project];state.actors=[];
globalThis.nativePreview={id:'native_ready',project_id:'preview_current',kind:'pipeline',status:'completed',created_at:'2026-12-11T01:00:00Z',completed_at:'2026-12-11T01:04:00Z',options:{video_engine:'happywan'},result:{video_engine:'happywan',video_url:'/media/happywan-native.mp4',duration:8}};
globalThis.oldExport={id:'old_export',project_id:'preview_current',kind:'render',status:'completed',created_at:'2026-12-11T01:02:00Z',completed_at:'2026-12-11T01:03:00Z',result:{video_url:'/media/older-export.mp4',duration:8}};
globalThis.otherExport={...oldExport,id:'other_export',project_id:'another_project',completed_at:'2026-12-11T02:00:00Z',result:{video_url:'/media/another-project.mp4'}};
state.jobs=[otherExport,nativePreview];renderHeader();globalThis.nativeOnlyButtonEnabled=!document.querySelector('#renderPreviewBtn').disabled;
state.jobs=[otherExport,oldExport,nativePreview,{...nativePreview,id:'not_finished',status:'running',completed_at:'2026-12-11T03:00:00Z'},{...oldExport,id:'stale_export',completed_at:'2026-12-11T04:00:00Z',result:{video_url:'/media/stale.mp4',stale:true}}];
globalThis.latestNativeChoice=latestPreviewOutput()?.id;
pause=()=>{};initPointerTimeline=()=>{};initEvents();
`,previewBox);
assert.equal(previewBox.nativeOnlyButtonEnabled,true,'Completed HappyWan original enables the main preview button without a browser export');
assert.equal(previewBox.latestNativeChoice,'native_ready','Completion time takes precedence over creation time; running, stale and unrelated output is excluded');
const previewControl={disabled:false,dataset:{preview:'render'}};
await previewEvents.get('click')({target:{closest:()=>previewControl},preventDefault(){}});
assert.equal(previewNodes.get('#renderVideo').src,'/media/happywan-native.mp4','Clicking the main preview actually loads the native original');
assert(previewNodes.get('#canvasHint').textContent.startsWith('HappyWan 原片'));
vm.runInContext(`
state.jobs.push({...oldExport,id:'new_export',completed_at:'2026-12-11T01:05:00Z',result:{video_url:'/media/new-export.mp4'}});state.renderJobId=null;globalThis.newExportChoice=currentRender()?.id;
state.renderJobId='other_export';globalThis.foreignSelectionFallback=currentRender()?.id;
state.jobs=[otherExport];renderHeader();globalThis.unrelatedOnlyButtonDisabled=document.querySelector('#renderPreviewBtn').disabled;globalThis.unrelatedResult=currentRender();
`,previewBox);
assert.equal(previewBox.newExportChoice,'new_export','A later browser export replaces the native original as the main preview default');
assert.equal(previewBox.foreignSelectionFallback,'new_export','An explicit result ID from another project is rejected');
assert.equal(previewBox.unrelatedOnlyButtonDisabled,true);assert.equal(previewBox.unrelatedResult,undefined);
console.log('Main preview regressions passed: native-only availability, actual button playback, latest completion selection and project isolation.');

// Model requests may take longer than the 2.5-second cooldown. Keep one request
// in flight while rotating toward the least recently attempted eligible job.
let fairClock=10000;
const fairBox={document:{hidden:false,querySelector:()=>null,querySelectorAll:()=>[]},console,crypto:globalThis.crypto,window:{},localStorage:{getItem:()=>null,setItem(){}},structuredClone,Date:class extends Date {static now(){return fairClock;}}};
vm.createContext(fairBox);vm.runInContext(source,fairBox);
fairBox.advanceClock=ms=>fairClock+=ms;
await vm.runInContext(`(async()=>{
  globalThis.fairCalls=[];globalThis.fairWarnings=[];
  const job=(id,created_at)=>({id,project_id:id==='A'?'project_A':'project_B',kind:'pipeline',status:'running',created_at});
  state.project={id:'project_B'};state.jobsScope='current';state.jobs=[job('A','2026-12-11T01:00:00Z'),job('B','2026-12-11T01:01:00Z')];
  renderStatus=()=>{};toast=message=>fairWarnings.push(message);
  api=async path=>{const id=path.split('/')[2];fairCalls.push(id);advanceClock(3600);return state.jobs.find(job=>job.id===id);};
  await Promise.all([advanceQueue(),advanceQueue()]);
  state.jobs.push({...job('new_topics','2026-12-11T01:02:00Z'),kind:'topics',status:'queued'});
  await advanceQueue();await advanceQueue();await advanceQueue();
  globalThis.fairOrder=[...fairCalls];
  state.browserExport={};await advanceQueue();state.browserExport=null;document.hidden=true;await advanceQueue();document.hidden=false;
  globalThis.countAfterPauses=fairCalls.length;
  state.advanceErrors.set('B','已有错误，等待恢复');state.advanceLast.set('new_topics',Date.now());state.advanceLast.set('A',Date.now());
  await advanceQueue();globalThis.countDuringCooldown=fairCalls.length;
  state.jobs=[job('conflict','2026-12-11T02:00:00Z')];state.advanceLast=new Map();state.advanceErrors=new Map();
  api=async()=>{throw Object.assign(new Error('正在锁定'),{status:423});};await advanceQueue();globalThis.lockWasPaused=state.advanceErrors.has('conflict');
  advanceClock(3000);api=async()=>{throw Object.assign(new Error('网络故障'),{status:502});};await advanceQueue();globalThis.networkWasPaused=state.advanceErrors.get('conflict');globalThis.fairLockReleased=!state.advanceBusy;
})()`,fairBox);
assert.deepEqual(Array.from(fairBox.fairOrder),['A','B','new_topics','A'],'A slow oldest job cannot starve B or a newly queued topic task');
assert.equal(fairBox.countAfterPauses,4,'Exporting and hidden pages still pause all advancement');
assert.equal(fairBox.countDuringCooldown,4,'Per-job cooldown and explicit paused errors are preserved');
assert.equal(fairBox.lockWasPaused,false,'A backend lease conflict remains retryable');
assert.equal(fairBox.networkWasPaused,'网络故障','Other transport errors still require user recovery');
assert.equal(fairBox.fairLockReleased,true,'The single-flight guard always releases on failure');
console.log('Fair queue regressions passed: slow A/B requests, newly queued topics, stable creation ordering, single-flight, cooldown, hidden/export pauses and unchanged error recovery.');

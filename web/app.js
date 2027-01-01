'use strict';
/* 小都工作台 · 原生 JavaScript / 服务端持久化 / 所有生成状态来自真实任务 */
const $ = (s,root=document)=>root.querySelector(s);
const $$ = (s,root=document)=>Array.from(root.querySelectorAll(s));
const esc = value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone = value=>JSON.parse(JSON.stringify(value));
const uid = prefix=>`${prefix}_${crypto.randomUUID().replace(/-/g,'').slice(0,12)}`;
const clamp=(n,a,b)=>Math.min(b,Math.max(a,Number(n)||0));
const icons={
 pigment:'M12 3a9 9 0 1 0 0 18c2 0 3-2 2-3.5-.8-1.5.3-3.5 2-3.5h2a3.6 3.6 0 0 0 3.5-4.2C20.8 6 16.5 3 12 3ZM7 12h.3M9 8h.3M14 7h.3M17 10h.3',
 sliders22:'M4 7h7m4 0h5M4 17h3m4 0h9M15 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM11 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
 levels:'M3 10v4M7.5 6v12M12 3v18M16.5 7v10M21 10v4',
 layers19:'M12 3 2 8l10 5L22 8 12 3ZM2 12l10 5 10-5M2 16l10 5 10-5',
 calendar:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18m-14 4h2m3 0h1m3 0h1m-10 3h2m3 0h1',
 cinema:'M3 5h18v14H3zM7 5v14M17 5v14M3 10h4M17 10h4M3 14h4M17 14h4',
 sunlight:'M12 3V1m0 22v-2M3 12H1m22 0h-2M5.6 5.6 4 4m16 16-1.6-1.6M18.4 5.6 20 4M4 20l1.6-1.6M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0Z',
 moonlight:'M20.5 14.5A9 9 0 0 1 9.5 3.4 9 9 0 1 0 20.5 14.5Z',
 forward:'M4 12h16m-7-7 7 7-7 7',
 slate:'M3 10v10h18V10ZM3 10 2 5l18-3 1 5L3 10Zm3-5.6L10 9m2-5.5L16 8',
 outcomes:'M4 3v17h17M9 16v-5m5 5V6m5 10V9',
 account:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2',
 logout:'M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5M10 12h11m-5-5 5 5-5 5',
 plus:'M12 5v14M5 12h14',minus:'M5 12h14',close:'m6 6 12 12M6 18 18 6',more:'M5 12h.01M12 12h.01M19 12h.01',pin:'m15 3 6 6-3 1-4 4v4l-2 2-3-5-5-3 2-2h4l4-4 1-3ZM9 15l-6 6','quote':'M10 11H5V8a3 3 0 0 1 3-3M19 11h-5V8a3 3 0 0 1 3-3M5 11h5v7H5zM14 11h5v7h-5z','chevron-down':'m6 9 6 6 6-6',
 layout:'M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z',
 list:'M8 5h13M8 12h13M8 19h13M3 5h.01M3 12h.01M3 19h.01',
 script:'M4 3h16v18H4zM8 8h8M8 12h8M8 16h5',
 users:'M15 21v-2a6 6 0 0 0-12 0v2M17 3a4 4 0 0 1 0 8M22 21v-2a6 6 0 0 0-4-5.7',
 spark:'m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3ZM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z',
 book:'M3 4h7l2 2 2-2h7v15h-7l-2 2-2-2H3zM12 6v15',
 shield:'M12 3 3 7v5c0 5 9 9 9 9s9-4 9-9V7l-9-4Zm-4 9 3 3 5-6',
 send:'M3 11 21 3l-6 18-4-7-8-3Zm8 3 6-6',
 settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1 1-3Z',
 help:'M9 9a3 3 0 1 1 5.2 2c-1.2.8-2.2 1-2.2 3M12 18h.01',
 download:'M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4',
 upload:'M12 16V4m-5 5 5-5 5 5M4 17v4h16v-4',
 history:'M3 10a9 9 0 1 1 1 7M3 4v6h6M12 7v5l3 2',
 lock:'M5 10h14v11H5zM8 10V6a4 4 0 0 1 8 0v4',
 unlock:'M5 10h14v11H5zM8 10V6a4 4 0 0 1 7.5-2',
 'chevron-left':'m15 5-7 7 7 7','chevron-right':'m9 5 7 7-7 7',
 panel:'M3 3h18v18H3zM8 3v18',safe:'M5 3h3M3 5v3M16 3h3M21 5v3M3 16v3M5 21h3M16 21h3M21 16v3',
 expand:'M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5',
 play:'m8 5 11 7-11 7z',pause:'M8 5v14M16 5v14',
 'skip-back':'M5 4v16M19 5 8 12l11 7V5Z','skip-forward':'M19 4v16M5 5l11 7-11 7V5Z',
 volume:'M11 4 6 8H3v8h3l5 4V4ZM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
 mute:'M11 4 6 8H3v8h3l5 4V4Zm5 5 6 6m0-6-6 6',
 undo:'M4 4v6h6M4 10a8 8 0 1 1 1 8',redo:'M20 4v6h-6M20 10a8 8 0 1 0-1 8',
 scissors:'M5 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm0 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM8 10 20 3M8 15 20 22',
 trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7',
 magnet:'M5 3v9a7 7 0 0 0 14 0V3h-4v9a3 3 0 0 1-6 0V3H5ZM5 7h4m6 0h4',
 search:'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Zm5 12 5.5 5',
 image:'M3 3h18v18H3zM3 17l6-6 4 4 3-3 5 5M15 7h.01',
 mic:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0V5ZM5 10v1a7 7 0 0 0 14 0v-1M12 18v4M8 22h8',
 video:'M3 5h13v14H3zM16 10l5-4v12l-5-4',
 audio:'M9 18V5l11-2v13M9 5l11-2M9 17a3 3 0 1 0-3 3c2 0 3-1 3-3Zm11-2a3 3 0 1 0-3 3c2 0 3-1 3-3Z',
 check:'m5 12 4 4L19 6',arrow:'M4 12h16m-6-6 6 6-6 6',refresh:'M20 4v6h-6M4 20v-6h6M20 10a8 8 0 0 0-14-5M4 14a8 8 0 0 0 14 5',
 edit:'m15 4 5 5M4 16 16 4a2 2 0 0 1 3 3L7 19l-4 1 1-4Z',copy:'M8 8h13v13H8zM3 16V3h13',
 clock:'M12 7v5l3 2',folder:'M3 6h7l2 3h9v12H3V6Z',file:'M5 3h9l5 5v13H5zM14 3v6h5',stop:'M5 5h14v14H5z',info:'M12 11v6M12 7h.01',eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z',external:'M14 3h7v7m0-7L10 14M10 3H3v18h18v-7',
};

const jobNames={creative:'创作',discussion:'讨论文案',topics:'想选题',script:'写文案',storyboard:'安排画面',voice:'准备声音',video:'制作视频',pipeline:'制作视频',render:'导出成片',review:'内容检查',package:'工程与字幕草稿'};
const statusNames={queued:'排队中',running:'执行中',completed:'已完成',failed:'需要处理',cancelled:'已取消',pending:'待审核',approved:'已通过',rejected:'需修改',draft:'草稿',idea:'备选',selected:'使用中',archived:'已归档',verified:'已人工核验',unverified:'未核验'};
const state={project:null,projects:[],actors:[],assets:[],topics:[],knowledge:[],jobs:[],reviews:[],versions:[],settings:{},capabilities:{},view:'home',step:'topic',dirty:false,changeSeq:0,saving:false,conflict:false,dialogView:null,dialogDirty:false,pageDirty:false,actorEditor:null,editingKnowledge:null,connected:false,seenJobs:new Map(),polling:false,providerDiscovery:{},providerVerification:{},providerBusy:new Set(),advanceBusy:false,advanceErrors:new Map(),advanceLast:new Map(),autoExportJobs:new Set(),pipelineAudio:new Map(),autoExportStarting:false,jobActionBusy:new Set(),jobDetailsOpen:new Map(),jobRequests:new Map(),jobSubmitBusy:false,bForkRequest:null,bForkBusy:false,browserExport:null,lastBrowserExport:null,previewJobId:null,actorSearch:'',worksSearch:'',worksFilter:'all',jobsScope:'current',deletedProjects:[],deletedProjectsLoaded:false,deletedProjectsLoading:false,deletedProjectsError:'',appearanceBusy:false,deletedProjectIds:new Set(),projectActionBusy:false,dataEpoch:0,draftSceneRows:null,scriptFollowups:new Set(),scriptFollowupBusy:false,brand_profile:null,brandIntroBusy:false,brandIntroRequest:null,advancedEditor:false,simpleFeedback:{},simpleExportJobs:new Set(),simpleBusy:false,chatDrafts:{},chatPending:[],chatSending:false,chatStream:null,chatStreamReconnect:null,chatStreamStopped:new Set(),chatShowHistory:false,chatResultView:null,chatTargets:{},chatReferences:{},chatUploadBusy:false,creativeFollowups:new Set(),creativeFollowupBusy:false,creativeFollowupErrors:{},creativeSessionStarted:false,chatCanvasExpanded:false,creativeInspirationFilter:'all',homeDraft:'',homeReferences:[],homeSending:false,homeError:'',homeCreateRequest:null,historyOpen:false,homeInspiration:emptyHomeInspiration()};
Object.assign(state,{chatPresentations:new Map(),chatPaintTimer:null,chatProcessExpanded:new Map(),historyMenu:null,historyMetadataBusy:new Set(),historyRenameId:null,chatQuotes:{},chatQuoteMenu:null,chatSelectionQuote:null});
Object.assign(state,{series_catalog:[],industry_catalog:[],serviceActors:false,homeSeriesId:'',homeDirectorMode:'',homeIdeaKind:'',seriesTarget:null,seriesBusy:false,seriesRequests:new Map(),inspirationSeriesId:'',inspirationIndustryId:''});
state.readMode='dialogue';
state.homePolish=true;
try{state.homePolish=localStorage.getItem(scopedKey('xiaodu-auto-polish'))!=='off';}catch{}
let saveTimer,savePromise,confirmResolve,toastCounter=0;
const editableKeys=['name','format','topic_id','width','height','fps','script','scenes','clips','settings'];
const happywanOfficialModels=[{id:'happywan-prime',name:'HappyWan 优速版'},{id:'happywan',name:'HappyWan 标准版'},{id:'happywan-prime-us',name:'HappyWan 优速版 · 美国'}];
const actorVoicePresets=[
  {id:'vivi2',optionLabel:'Vivi 2.0 · 豆包女声',label:'Vivi 2.0',voiceId:'zh_female_vv_uranus_bigtts',model:'doubao-seed-tts-2.0',speed:1,volume:1,pitch:0},
  {id:'wanzi3',optionLabel:'樱桃丸子 3.0',label:'樱桃丸子 3.0',voiceId:'multi_female_yingtaowanzi_v3_uranus_bigtts',model:'doubao-seed-tts-3.0',speed:1.12,volume:1,pitch:0}
];
const actorVoiceModels=[{id:'doubao-seed-tts-2.0',label:'豆包语音合成 2.0'},{id:'doubao-seed-tts-3.0',label:'豆包语音合成 3.0'}];
function icon(name){return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name]||icons.file}"></path>${name==='users'?'<circle cx="9" cy="7" r="4"/>':''}${['help','clock','info'].includes(name)?'<circle cx="12" cy="12" r="10"/>':''}</svg>`;}

function applyIcons(root=document){$$('svg[data-icon]',root).forEach(el=>{el.setAttribute('viewBox','0 0 24 24');el.setAttribute('aria-hidden','true');const name=el.dataset.icon;el.innerHTML=icon(name).replace(/^<svg[^>]*>|<\/svg>$/g,'');});}

function editable(project=state.project){return Object.fromEntries(editableKeys.map(k=>[k,clone(k==='topic_id'?(project?.[k]??null):project?.[k]??(k==='scenes'||k==='clips'?[]:k==='settings'||k==='script'?{}:''))]));}

function asset(id){return state.assets.find(x=>x.id===id);}

function actor(id){return state.actors.find(x=>x.id===id)||state.actors[0];}

function scene(id){return state.project?.scenes?.find(x=>x.id===id);}

function safeUrl(url){return typeof url==='string' && (url.startsWith('/media/')||url.startsWith('/api/'))?url:'';}

function secondsLabel(n){return `${Number(n||0).toFixed(1)}s`;}

function fmtDate(value){if(!value)return '—';const d=new Date(value);return Number.isNaN(+d)?String(value):new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Shanghai'}).format(d);}

function timecode(value){const fps=state.project?.fps||25;const frames=Math.max(0,Math.floor((value||0)*fps+.001));return [Math.floor(frames/fps/3600),Math.floor(frames/fps/60)%60,Math.floor(frames/fps)%60,frames%fps].map(x=>String(x).padStart(2,'0')).join(':');}

function totalDuration(){const clips=state.project?.clips||[];return Math.max(.1,clips.length?Math.max(...clips.map(c=>(+c.start||0)+(+c.duration||0))):(state.project?.scenes||[]).reduce((a,s)=>a+(+s.duration||0),0));}

function providerReady(key){const c=state.capabilities?.[key]||state.settings?.capabilities?.[key];if(typeof c==='boolean')return c;if(c?.supported===false)return false;if(c?.configured!==undefined)return c.configured;const s=state.settings?.[key];return Boolean(s?.api_key_configured);}

function badge(status){let cls=['completed','approved','published','verified'].includes(status)?'good':['failed','rejected'].includes(status)?'bad':['running','queued','pending','scheduled','unverified'].includes(status)?'warn':'';return `<span class="pill ${cls}">${esc(statusNames[status]||status)}</span>`;}

function empty(title,message,action='',label=''){return `<div class="empty">${icon('folder')}<h3>${esc(title)}</h3><p>${esc(message)}</p>${action?`<button class="btn small" data-action="${esc(action)}">${esc(label)}</button>`:''}</div>`;}

function toast(message,type='info',timeout=4300){
  const el=document.createElement('div');
  el.className='toast'+(type==='error'?' error':'');el.id='toast-'+(++toastCounter);
  el.innerHTML=icon(type==='error'?'info':'check')+'<span>'+esc(message)+'</span><button type="button" aria-label="关闭提示">'+icon('close')+'</button>';
  const hide=()=>el.remove(),close=el.querySelector?.('button');
  if(close)close.onclick=hide;
  const modal=document.activeElement?.closest?.('dialog[open]')||document.querySelector('dialog[open]');
  let stack=$('#toastStack');
  if(modal?.open){
    let host=modal.querySelector('.dialog-notices');
    if(!host){
      host=document.createElement('div');host.className='toast-stack dialog-notices';
      host.setAttribute('aria-live','polite');modal.append(host);
      modal.addEventListener('close',()=>host.remove(),{once:true});
    }
    stack=host;
  }
  stack.append(el);setTimeout(hide,timeout);
}

async function api(path,{method='GET',data,body,signal}={}){
  const headers={};let payload=body;
  const space=workspaceIdentity();if(space)headers['X-Xiaodu-Space']=space;
  if(data!==undefined){headers['Content-Type']='application/json';payload=JSON.stringify(data);}
  const res=await fetch(`/api${path}`,{method,headers,body:payload,signal,cache:'no-store'});
  if(!res.ok){
    if(res.status===401&&res.headers.get('X-Xiaodu-Login')==='required'){
      window.DraftRescue?.reset();window.WorkPlaces?.reset();window.CutDock?.reset();
      if(state.current_user){window.CutSuite?.reset();window.XiaoduSpaces?.sync(null);}
      location.assign('/account/login');throw new Error('登录已过期，请重新登录。');
    }
    let err;try{err=await res.json();}catch{err={detail:`请求失败 (${res.status})`};}
    const e=new Error(typeof err.detail==='string'?err.detail:JSON.stringify(err.detail||err));e.status=res.status;throw e;
  }
  return res.status===204?null:res.json();
}

function showError(message){$('#errorText').textContent=message;window.StudioLayers?.presentError();$('#errorStrip').hidden=false;}

function setSaveState(label,kind=''){
  const el=$('#saveState');el.className=`save-state ${kind}`;el.hidden=!kind;
  $('#saveText').textContent=kind?label:'';
}

function queueSave(){clearTimeout(saveTimer);if(state.conflict)return;setSaveState('正在保存更改…','is-saving');saveTimer=setTimeout(()=>saveNow().catch(()=>{}),650);}

async function saveNow(){clearTimeout(saveTimer);if(savePromise){await savePromise;if(state.dirty&&!state.conflict)return saveNow();return;}if(state.conflict)throw new Error('请先处理项目保存冲突，避免覆盖本地改动。');if(!state.dirty||!state.project)return;const seq=state.changeSeq,id=state.project.id,patch={...editable(),expected_revision:state.project.revision};if(patch.settings){patch.settings={...patch.settings};delete patch.settings.series;delete patch.settings.series_version;}state.saving=true;setSaveState('正在保存更改…','is-saving');savePromise=(async()=>{try{const saved=await api(`/projects/${encodeURIComponent(id)}`,{method:'PATCH',data:patch});if(state.project?.id!==id)return;state.project.revision=saved.revision;state.project.updated_at=saved.updated_at;state.project.review_status=saved.review_status||'pending';if(state.changeSeq===seq){state.project=saved;state.dirty=false;}state.projects=state.projects.map(x=>x.id===id?{...x,name:saved.name,revision:saved.revision,settings:saved.settings,script:saved.script}:x);setSaveState(state.dirty?'仍有更改待保存':`所有更改已保存 · v${saved.revision}`,state.dirty?'is-saving':'');renderHeader();renderStatus();if(state.changeSeq===seq)refreshDirectorFeedback();}catch(e){if(e.status===409){state.conflict=true;setSaveState('检测到更新冲突','has-conflict');showError('项目已有新版本，本地改动已保留。请下载本地改动后重新载入，再合并编辑。');}else{setSaveState('保存失败，可重试','has-conflict');showError(`保存失败：${e.message}`);}throw e;}finally{state.saving=false;savePromise=null;}})();await savePromise;if(state.dirty&&!state.conflict)return saveNow();}

function downloadLocal(){const blob=new Blob([JSON.stringify({schema_version:1,application:'xiaodu-studio',project:state.project},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`${state.project.name}_本地改动.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}

function confirmAction(title,message,label='确认'){return new Promise(resolve=>{confirmResolve=resolve;$('#confirmTitle').textContent=title;$('#confirmText').textContent=message;$('#confirmAccept').textContent=label;$('#confirmDialog').showModal();});}

function resolveConfirm(value){$('#confirmDialog').close();if(confirmResolve){confirmResolve(value);confirmResolve=null;}}

function awaitingRender(job){return Boolean(job&&!['failed','cancelled'].includes(job.status)&&job.result?.awaiting_browser_render&&!job.result?.final_render_job_id&&!job.result?.stale);}

const legacyShortVoice=message=>/^此段配音不足 HappyWan 要求的 2 秒/.test(message||'');
function voicePaddingState(job){
  if(job?.status!=='failed'||!['voice','video','pipeline'].includes(job.kind)||job.diagnostics?.uncertain_external_request)return '';
  if(job.voice_padding==='ready'||job.voice_padding==='pending')return job.voice_padding;
  return !job.voice_padding&&legacyShortVoice(job.error)&&job.steps?.length?'pending':'';
}
function voicePaddingMessage(job,padding){
  const reason=padding==='ready'?'这句配音已补足句尾停顿。':'这句配音不足 2 秒，继续时会自动补足句尾停顿。';
  const billing=job.kind==='voice'?'新合成的配音仍按量计费。':'后续新生成的配音和视频仍按量计费。';
  return reason+'沿用原声，无需重配这句。'+billing+backgroundNotice();
}
const backgroundNotice=()=>state.server_media_queue===true?'关闭页面后仍会继续生成，可在工作台停止。':'';
// Phase percentages include voice and assembly, so obtain shot counts from
// the checked-in step and pending shot numbers from actual provider receipts.
function mediaProgress(job){
  if(!['queued','running'].includes(job?.status)||!['voice','video','pipeline'].includes(job.kind))return '';
  const steps=job.steps||[],step=steps[job.step_index]||steps.find(s=>s.status==='running')||steps.find(s=>s.kind===job.phase);
  const phase=step?.kind||job.phase,managed=job.server_managed===true;
  const prefix=managed?'后台制作 · ':'';
  if(job.status==='queued')return managed?'后台排队中':'等待制作';
  if(phase==='assemble')return prefix+'正在整理镜头';
  if(phase==='voice')return prefix+(step?.total?'配音已保存 '+Number(step.completed||0)+'/'+Number(step.total)+' 段':'正在准备配音');
  if(phase!=='video')return '';
  const ids=job.options?.scene_ids||[],total=Number(step?.total||ids.length);
  if(!total||!ids.length)return prefix+'正在生成视频';
  const count=Number(step?.completed||0);
  const scenes=job.project_id===state.project?.id?state.project.scenes||[]:[];
  const numbers=(job.provider_tasks||[]).filter(t=>ids.includes(t.scene_id)&&/^(?:submitted|queued|pending|running|processing|waiting|in_progress)$/i.test(t.status))
    .map(t=>scenes.findIndex(s=>s.id===t.scene_id)+1).filter(Boolean);
  return prefix+'已保存 '+count+'/'+total+' 镜'+(numbers.length?' · 第 '+numbers.join('、')+' 镜生成中':'');
}
function jobRevisionConflict(job){
  if(!job)return null;
  const diagnostic=job.diagnostics||{};
  if(diagnostic.revision_conflict===true)return diagnostic;
  if(job.status==='failed'&&(job.script_recovery||voicePaddingState(job))){
    const revision=state.projects.find(p=>p.id===job.project_id)?.revision??(state.project?.id===job.project_id?state.project.revision:null);
    if(revision!=null&&job.project_revision!=null&&Number(revision)!==Number(job.project_revision))return {revision_conflict:true,expected_revision:job.project_revision,current_revision:revision};
  }
  // Compatibility with the exact conflict message from earlier deployed workflows.
  if(job.steps?.length&&String(job.error||'').startsWith('项目已被编辑。任务已暂停'))return {revision_conflict:true,expected_revision:job.project_revision,current_revision:state.projects.find(p=>p.id===job.project_id)?.revision||(state.project?.id===job.project_id?state.project.revision:null)};
  return null;
}

function browserEncodingLabel(info={}){const details=info.codec_metadata||info.declared_metadata||info;const mime=info.mime||details.mime||details.recorder_mime||(info.container?'video/'+info.container:'');return window.CloudExport?.describeEncoding?.(mime).label||info.label||`${(info.container||'视频').toUpperCase()} / 浏览器编码`;}

function downloadBrowserExport(){
  const output=state.lastBrowserExport;
  if(!output?.blob){toast('当前没有已合成的文件');return;}
  const url=URL.createObjectURL(output.blob),link=document.createElement('a');
  link.href=url;link.download=output.filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}

async function startBrowserExport(options={}){
  if(state.browserExport)throw new Error('已有一个导出正在进行。');
  const capability=window.CloudExport?.support({engine:options.engine||'frame'});if(!capability?.ok)throw new Error(capability?.reason||'导出器未加载。');
  // Frame export mixes offline. It can finish a long job after a tab reload
  // without waiting for permission to play audio in the new document.
  const simpleMode=!state.advancedEditor,AudioContextClass=window.AudioContext||window.webkitAudioContext;
  const audioContext=options.audioContext||(capability.engine==='frame'?null:new AudioContextClass());const format=capability.container==='mp4'?'MP4':'WebM';
  try{if(capability.engine!=='frame')await audioContext.resume();await saveNow();if(options.expected_project_id&&state.project?.id!==options.expected_project_id||options.expected_revision!==undefined&&Number(state.project?.revision)!==Number(options.expected_revision))throw new Error('作品已更新，自动合成已暂停。请回到出视频页面合成当前版本。');}catch(error){await audioContext?.close().catch(()=>{});throw error;}
  pause();
  const snapshot=clone({project:state.project,actors:state.actors,assets:state.assets});
  const controller=new AbortController();state.browserExport={controller,project_id:snapshot.project.id,progress:0,message:'准备导出…'};
  state.dialogDirty=false;
  if(simpleMode){state.chatResultView='video';refreshChatFragments();}
  else showDialog(`正在导出 ${format}`, `<div class="notice" style="margin-bottom:20px"><strong>${esc(snapshot.project.name)}</strong><p style="margin-top:6px">版本 v${snapshot.project.revision} · ${capability.engine==='frame'?'逐帧处理固定时间戳，请保持页面打开。':'兼容合成，请保持页面在前台。'}</p></div><div class="row spread"><span id="browserExportMessage" class="muted small">正在准备素材…</span><span id="browserExportPercent" class="mono">0%</span></div><div id="browserExportProgress" class="progress" role="progressbar" aria-label="浏览器导出进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span style="width:0%"></span></div><p class="hint">保留 HappyWan 原生声音，使用固定帧时间戳导出。合成不会再次叠加参考配音。</p>`,`<span class="hint">完成后保存到私人工作区</span><button class="btn" data-action="cancel-browser-export">取消导出</button>`,{view:'browser-export',iconName:'download',width:680});
  const progress=detail=>{
    if(!state.browserExport)return;
    const message=simpleMode?(detail.progress>=100?'视频已保存':detail.progress>=94?'正在保存视频…':detail.progress<8?'准备画面和声音…':'正在合成视频…'):detail.message;
    state.browserExport.progress=detail.progress;state.browserExport.message=message;
    const bar=$('#browserExportProgress'),label=$('#browserExportMessage'),percent=$('#browserExportPercent');
    if(bar){bar.setAttribute('aria-valuenow',Math.round(detail.progress));$('span',bar).style.width=`${detail.progress}%`;}
    if(label)label.textContent=message;if(percent)percent.textContent=`${Math.round(detail.progress)}%`;
    if(simpleMode)refreshChatControls();
  };
  try{
    const output=await CloudExport.record(snapshot,{...options,engine:capability.engine,audioContext,signal:controller.signal,onProgress:progress});
    const actualFormat=output.container==='mp4'?'MP4':'WebM',actualEncoding=browserEncodingLabel(output);
    const filename=`${snapshot.project.name.replace(/[\\/:*?"<>|]/g,'_')}_v${snapshot.project.revision}.${output.container||'webm'}`;
    state.lastBrowserExport={...output,filename,project_id:snapshot.project.id,revision:snapshot.project.revision};
    if(controller.signal.aborted)throw controller.signal.reason;
    progress({progress:94,message:'合成已完成，正在保存视频、字幕和脚本…'});
    const fd=new FormData();fd.append('file',output.blob,filename);fd.append('project_id',snapshot.project.id);fd.append('expected_revision',String(snapshot.project.revision));
    fd.append('metadata',JSON.stringify({width:output.width,height:output.height,fps:output.fps,duration:output.duration,renderer:output.renderer,container:output.container,mime:output.mime,requested_mime:output.requested_mime,recorder_mime:output.recorder_mime,chunk_mime:output.chunk_mime,video_codec:output.video_codec,audio_codec:output.audio_codec,codec_source:output.codec_source,target_fps:output.target_fps||output.fps,render_stats:output.render_stats,export_engine:output.export_engine,presentation_version:output.presentation_version,has_audio:true}));
    if(options.source_job_id)fd.append('source_job_id',options.source_job_id);
    const response=await api('/jobs/client-render',{method:'POST',body:fd,signal:controller.signal});
    const job=response.job||response;
    if(job.status!=='completed'||!job.result?.video_url)throw new Error('视频已上传，但服务端未返回完整导出记录，请在作品页的制作记录中检查。');
    progress({progress:100,message:'导出已保存到私人工作区'});
    state.browserExport=null;state.seenJobs.set(job.id,'completed');
    await refreshState(false);
    if(!state.jobs.some(j=>j.id===job.id))state.jobs.unshift(job);
    if(simpleMode){state.step='generate';state.chatResultView='video';state.previewJobId=job.id;refreshChatFragments();}
    else showDialog(`${actualFormat} 导出完成`, `<div class="notice" style="margin-bottom:16px">真实导出文件已保存。编码：${esc(actualEncoding)}。可预览成片，或下载视频、字幕及脚本。<br>来源项目：${esc(snapshot.project.name)} · v${snapshot.project.revision}</div>${jobCard(job)}`,`<button class="btn" data-action="download-browser-export">${icon('download')} 下载本次 ${actualFormat}</button><button class="btn primary" data-action="watch-render" data-id="${esc(job.id)}">${icon('play')} 查看成片</button>`,{view:'export-result',iconName:'check',width:760});
    toast(simpleMode?'视频已保存':`${actualEncoding}、字幕和脚本已保存`);
    return job;
  }catch(error){
    state.browserExport=null;
    const cancelled=error?.name==='AbortError';
    const message=cancelled?(simpleMode?'已取消合成，生成好的画面仍然保留。':'已取消导出。若文件已提交保存，可在作品页的制作记录中核对。'):error?.message||'视频还没合成完成，请重试。';
    if(simpleMode){state.chatPending.push({id:uid('chat'),project_id:snapshot.project.id,message:'',status:'answered',reply:message});refreshChatFragments();}
    else{renderExport();formError(message);}
    toast(message,cancelled?'info':'error',7000);
    if(state.lastBrowserExport?.project_id===snapshot.project.id&&state.lastBrowserExport.revision===snapshot.project.revision&&error?.status===409)formError('导出期间项目已更新，本次文件没有登记为新版本成片。可下载已合成文件，或重新载入当前项目后再导出。');
  }finally{state.browserExport=null;if(audioContext&&audioContext.state!=='closed')await audioContext.close().catch(()=>{});renderStatus();}
}

function providerLabel(key){return {llm:'脚本模型',tts:'对白配音',happywan:'HappyWan 模型'}[key]||key;}

function detectedProvider(key){
  const d=state.providerDiscovery[key]||state.settings?.discoveries?.[key];
  if(d?.provider)return typeof d.provider==='string'?d.provider:(d.provider.name||d.provider.label||d.provider.id);
  const address=state.settings?.[key]?.base_url||'';
  if(key==='happywan')return /\.maas\.aliyuncs\.com(?:\/|$)/.test(address)?'阿里云百炼 · HappyWan':'待填写业务空间 ID';
  if(address.includes('ark.'))return '火山引擎 · 方舟';
  if(address.includes('voice.')||address.includes('openspeech.'))return '火山引擎 · 豆包语音';
  return address?'兼容模型服务':'尚未识别';
}

const serviceKeys=['llm','tts','happywan'];
const serviceInputs={
  llm:{title:'创作模型',symbol:'script',model:'脚本模型',test:'验证模型'},
  tts:{title:'声音服务',symbol:'audio',model:'语音模型',test:'验证配音'},
  happywan:{title:'HappyWan · 音画一体',symbol:'video',model:'视频模型（完整对白参考）',test:'检查配置'}
};
function providerCatalogue(key){return state.providerDiscovery[key]||state.settings?.discoveries?.[key]||state.settings?.[key]?.catalogue;}
function providerCheck(key){return state.providerVerification[key]||state.settings?.verifications?.[key]||state.capabilities?.[key]?.verification;}
function hasProviderKey(key){return Boolean(state.settings?.[key]?.api_key_configured??state.capabilities?.[key]?.credentials_configured);}
function providerModels(key){return providerCatalogue(key)?.models||(key==='happywan'?happywanOfficialModels:[]);}
function modelOptions(key,filter='',current){
  const all=providerModels(key),selected=current??state.settings?.[key]?.model??'',needle=filter.trim().toLowerCase();
  const matches=all.filter(m=>!needle||`${m.name||m.label||''} ${m.id} ${m.vendor||m.owned_by||''}`.toLowerCase().includes(needle));
  const prompt=needle&&!matches.length?'没有匹配的模型':all.length?'选择模型':'填写密钥后刷新模型';
  let html=`<option value="">${prompt}</option>`;
  for(const m of matches){
    const name=m.name||m.label||m.id;
    const label=m.id.startsWith(name)?m.id:name.includes(m.id)?name:`${name} · ${m.id}`;
    html+=`<option value="${esc(m.id)}" data-match${m.id===selected?' selected':''}>${esc(label)}</option>`;
  }
  // A search filter never discards the current selection or a manual endpoint.
  if(selected&&!matches.some(m=>m.id===selected))html+=`<option value="${esc(selected)}" selected>${esc(selected)}${needle?' · 当前选择':''}</option>`;
  return html;
}
function modelCountText(key){
  const count=providerModels(key).length;
  return count?`${count} 个模型`:'';
}

function updateModelSearch(key){
  const search=$(`[data-model-search="${key}"]`),select=$(`#modelSelect_${key}`),hint=$(`#searchResult_${key}`);
  if(!search||!select||!hint)return;
  const filtered=Boolean(search.value.trim());
  hint.hidden=!filtered;
  if(!filtered){hint.textContent='';return;}
  const count=select.querySelectorAll('option[data-match]').length;
  hint.textContent=count?'找到 '+count+' 个模型，在列表里选择。':'没找到匹配的模型，已保留原选择。';
}

function updateModelDetail(key){
  const target=$(`#modelDetail_${key}`);if(!target)return;
  const manual=$(`#manualModel_${key}`)?.value.trim();
  const current=manual||$(`#modelSelect_${key}`)?.value;
  const model=providerModels(key).find(m=>m.id===current);
  let detail='';
  if(manual)detail='将使用手填的模型 ID，重新选择型号可取消手填。';
  else if(key==='happywan')detail='检查配置不会生成视频，生成权限以成片结果为准。';
  else if(key==='tts'&&providerCatalogue(key)?.source==='official_protocol')detail='支持 2.0 / 3.0，按演员绑定的音色配音。';
  else if(model){
    const vendor=model.vendor||model.owned_by||model.owner||model.manufacturer;
    const name=typeof vendor==='object'?(vendor.name||vendor.id):vendor;
    if(name&&name!==detectedProvider(key))detail=String(name);
  }
  target.textContent=detail;
}

function providerStatusMarkup(key){
  const discovery=providerCatalogue(key),verified=providerCheck(key);
  if(!hasProviderKey(key)||state.providerBusy.has(key))return '';
  const error=discovery?.error?discovery.message:verified?.ok===false?verified.message:'';
  return error?`<div class="hint danger" role="alert">${esc(error)}</div>`:'';
}
function providerConnectionLabel(key){
  if(!hasProviderKey(key))return '待配置';
  const check=providerCheck(key);
  if(check?.ok===false)return '验证未通过';
  if(!providerReady(key))return '待配置';
  if(check?.ok&&check.level==='configuration')return '配置已检查';
  const verified=check?check.ok===true&&check.level==='generation':state.capabilities?.[key]?.verified===true;
  return verified?'已验证':'已配置';
}
function keyPlaceholder(key){
  return hasProviderKey(key)?'留空保留原密钥':'输入 API Key';
}
const reasoningTasks={
  topics:['选题策划','high'],script:['剧本创作','high'],rewrite:['剧本打磨','high'],storyboard:['分镜设计','high'],
  performance:['表演指导','high'],review:['剧情审校','high'],chat:['创作对话','medium'],edit:['局部修改','low']
};
const reasoningLevels={high:'高',medium:'中',low:'低',disabled:'关闭'};
function supportsDoubaoReasoning(address,model){
  if(!/^doubao-seed-(?:2-1-(?:pro|lite|turbo)|2-0-(?:pro|lite|mini|code-preview)|character)(?:-\d{6})?$/.test(model?.trim().toLowerCase()))return false;
  try{
    const url=new URL(address);
    return url.protocol==='https:'&&!url.port&&!url.username&&!url.password&&!url.search&&!url.hash&&
      ['ark.cn-beijing.volces.com','ark.cn-shanghai.volces.com'].includes(url.hostname);
  }catch{return false;}
}
function savedReasoningLevel(task){
  const level=state.settings?.llm?.reasoning_profiles?.[task];
  return Object.hasOwn(reasoningLevels,level)?level:reasoningTasks[task][1];
}
function reasoningSettingsMarkup(){
  return `<section class="reasoning-settings" aria-labelledby="reasoningTitle" aria-describedby="reasoningHelp" hidden>
    <div class="reasoning-heading">
      <h3 id="reasoningTitle">豆包深度思考</h3>
      <span class="reasoning-state" aria-live="polite"></span>
      <button type="button" class="text-btn" data-action="reset-reasoning">恢复推荐</button>
    </div>
    <p id="reasoningHelp">“高”为最高档，可能增加等待时间和用量。整稿里的分镜和表演随剧本档位，单独提要求时按对应档位处理。</p>
    <div class="reasoning-grid">${Object.entries(reasoningTasks).map(([task,[label]])=>`
      <div class="field">
        <label for="reasoning_${task}">${label}</label>
        <select id="reasoning_${task}" data-reasoning-task="${task}">${Object.entries(reasoningLevels).map(([value,name])=>
          `<option value="${value}"${value===savedReasoningLevel(task)?' selected':''}>${name}</option>`).join('')}</select>
      </div>`).join('')}</div>
  </section>
  <p class="hint reasoning-switch" role="status" hidden>当前模型不使用豆包思考设置。保存会放弃本次档位修改，切回豆包可继续编辑。</p>`;
}
// Serialize a single nested settings object, never individual provider parameters.
function changedReasoningProfiles(block){
  const profiles={};
  let changed=false;
  for(const field of block.querySelectorAll('[data-reasoning-task]')){
    const task=field.dataset.reasoningTask;
    profiles[task]=field.value;
    if(field.value!==savedReasoningLevel(task))changed=true;
  }
  return changed?profiles:null;
}
function syncReasoningSettings(block,dirty){
  const panel=block.querySelector('.reasoning-settings');
  if(!panel)return;
  const model=dirty?$('#manualModel_llm').value.trim()||$('#modelSelect_llm').value:state.settings.llm?.model;
  panel.hidden=!supportsDoubaoReasoning($('#providerUrl_llm').value,model);
  let recommended=true;
  for(const field of panel.querySelectorAll('[data-reasoning-task]')){
    if(!dirty)field.value=savedReasoningLevel(field.dataset.reasoningTask);
    if(panel.hidden)field.disabled=true;
    if(field.value!==reasoningTasks[field.dataset.reasoningTask][1])recommended=false;
  }
  const reset=panel.querySelector('[data-action="reset-reasoning"]');
  reset.disabled=reset.disabled||panel.hidden||recommended;
  const changed=changedReasoningProfiles(panel);
  block.querySelector('.reasoning-switch').hidden=!panel.hidden||!changed;
  panel.querySelector('.reasoning-state').textContent=changed?(settingsSaving?'保存中…':'待保存'):recommended?'推荐设置':'自定义';
}
function resetReasoningSettings(button){
  const panel=button.closest('.reasoning-settings');
  if(!panel||panel.hidden||button.disabled)return;
  for(const field of panel.querySelectorAll('[data-reasoning-task]'))field.value=reasoningTasks[field.dataset.reasoningTask][1];
  handleProviderEdit(button);
}
function renderHappyWanSettings(){return connectionCard('happywan');}
// ID-only input selects Beijing. Keep the entire host for other saved regions.
function workspaceFieldValue(address=''){
  return address.match(/^https:\/\/((?:ws|llm)-[a-z0-9-]+)\.cn-beijing\.maas\.aliyuncs\.com\/?$/i)?.[1]||address;
}
function happyWanWorkspace(value){
  const raw=value.trim();
  if(!raw)return '';
  if(/^(?:ws|llm)-[a-z0-9][a-z0-9-]{0,57}$/i.test(raw))return 'https://'+raw.toLowerCase()+'.cn-beijing.maas.aliyuncs.com';
  if(!/^(?:https:\/\/)?[a-z0-9][a-z0-9-]*\.[a-z0-9-]+\.maas\.aliyuncs\.com(?::443)?(?:\/[^?#\\\s]*)?$/i.test(raw))
    throw new Error('请填写百炼业务空间 ID（如 ws-xxx），或粘贴不含查询参数的专属接口地址。');
  return new URL(/^https:\/\//i.test(raw)?raw:'https://'+raw).origin;
}
function checkHappyWanAddress(form,key){
  const field=form.querySelector('#providerUrl_happywan'),alert=form.querySelector('#workspaceUrlError');
  if(!field)return '';
  try{
    const origin=happyWanWorkspace(field.value);
    if(!origin&&key)throw new Error('请先填写 API Key 对应的百炼业务空间 ID。');
    if(origin)field.value=workspaceFieldValue(origin);
    return origin;
  }catch(error){
    field.closest('[data-provider-section]').open=true;
    field.setAttribute('aria-invalid','true');
    alert.hidden=false;alert.textContent=error.message;
    field.focus();
    throw error;
  }
}
function connectionCard(key){
  const config=state.settings[key]||{},spec=serviceInputs[key],saved=hasProviderKey(key),video=key==='happywan';
  return `<details class="provider-block connection-card" data-provider-section="${key}"${key==='llm'?' open':''}>
    <summary class="connection-summary">
      <span class="provider-symbol">${icon(spec.symbol)}</span>
      <span class="connection-title"><strong>${spec.title}</strong><span class="provider-meta"><span id="providerName_${key}">${esc(detectedProvider(key))}</span><span id="providerModel_${key}">${esc(config.model||'')}</span></span></span>
      <span id="providerBadge_${key}" class="pill" aria-live="polite">${providerConnectionLabel(key)}</span>
      <span class="connection-toggle">${icon('chevron-right')}</span>
    </summary>
    <div class="connection-details">
      ${video?`<div class="field"><label for="providerUrl_${key}">业务空间 ID</label><input id="providerUrl_${key}" type="text" autocapitalize="none" autocomplete="off" spellcheck="false" aria-describedby="workspaceUrlError" name="${key}.base_url" value="${esc(workspaceFieldValue(config.base_url||''))}" placeholder="ws-xxx"><span class="danger" id="workspaceUrlError" role="alert" hidden></span></div>`:''}
      <div class="provider-control">
        <label for="providerKey_${key}">API Key <span id="keyState_${key}" class="key-state">${saved?'已保存':'待填写'}</span></label>
        <div class="provider-row">
          <input id="providerKey_${key}" type="password" autocomplete="new-password" name="${key}.api_key" value="" placeholder="${keyPlaceholder(key)}" maxlength="4096" aria-describedby="providerNotice_${key}">
          <button class="btn" type="button" data-action="test-provider" data-id="${key}" title="${video?'仅检查配置格式':'保存本项并调用服务验证'}">${icon('check')}${spec.test}</button>
        </div>
        <span id="providerNotice_${key}" class="hint provider-notice">${video?'检查和刷新都会先保存本项。':'验证和刷新都会先保存本项。验证会调用服务，可能产生费用。'}</span>
      </div>
      <div class="provider-control">
        <label for="modelSelect_${key}">${spec.model} <span id="modelCount_${key}" class="model-count">${modelCountText(key)}</span></label>
        <div class="provider-row">
          <div class="model-picker${video?' video-picker':''}">
            ${video?'':`<input type="search" data-model-search="${key}" aria-label="搜索${spec.model}" aria-describedby="searchResult_${key}" placeholder="搜索名称或 ID">`}
            <select id="modelSelect_${key}" name="${key}.model" aria-label="${spec.model}型号">${modelOptions(key)}</select>
          </div>
          <button class="btn" type="button" data-action="discover-provider" data-id="${key}" title="保存本项并刷新模型列表">${icon('refresh')}刷新模型</button>
        </div>
        ${video?'':`<span id="searchResult_${key}" class="hint model-search-result" role="status" hidden></span>`}
        <span id="modelDetail_${key}" class="hint model-detail"></span>
      </div>
      <div class="provider-status" id="providerResult_${key}">${providerStatusMarkup(key)}</div>
      ${key==='llm'?reasoningSettingsMarkup():''}
      <details class="provider-advanced">
        <summary>${video?'接入说明与密钥管理':'服务地址与高级选项'}</summary>
        ${video?`<div class="row wrap"><a href="https://bailian.console.aliyun.com/" target="_blank" rel="noopener noreferrer">百炼控制台</a><a href="https://help.aliyun.com/zh/model-studio/happywan-video-generation-api-reference" target="_blank" rel="noopener noreferrer">接入说明</a></div>`:
          `<div class="advanced-fields">
            <div class="field"><label for="providerUrl_${key}">服务地址</label><input id="providerUrl_${key}" type="url" name="${key}.base_url" value="${esc(config.base_url||'')}"></div>
            <div class="field"><label for="manualModel_${key}">手动模型 / Endpoint ID</label><input id="manualModel_${key}" data-manual-model="${key}" placeholder="目录未列出时填写"></div>
          </div>`}
        <label class="check-item provider-clear" id="clearKeyLabel_${key}"${saved?'':' hidden'}><input type="checkbox" id="clearKey_${key}" name="${key}.api_key_clear"><span>保存时清除此服务的密钥</span></label>
      </details>
      <button class="btn provider-revert" type="button" data-restore-provider="${key}" hidden>撤销本项修改</button>
    </div>
  </details>`;
}
function modelSettingsBrief(){
  const missing=[['llm','写剧本'],['tts','准备人声'],['happywan','生成画面']].find(([id])=>!providerReady(id));
  return (state.current_user?.company?state.current_user.company+' · ':'')+
    (missing?'要'+missing[1]+'，先配好'+({llm:'创作模型',tts:'声音服务',happywan:'视频服务'})[missing[0]]+'。':'三个服务都已配置。')+
    (state.current_user?' 这里只改当前账号的设置。':'');
}
function renderSettingsPage(){
  renderSettingsShell('模型设置',`<p id="modelSettingsBrief" class="settings-brief">${esc(modelSettingsBrief())}</p>${studioModelLinks()}<form id="settingsForm" aria-label="服务连接">${connectionCard('llm')}${connectionCard('tts')}${renderHappyWanSettings()}</form>`,
    `<span id="settingsChanges" role="status" hidden></span><button class="btn primary" id="saveModelSettings" form="settingsForm" type="submit">${icon('check')} 保存设置</button>`);
  const form=$('#settingsForm');
  form.onkeydown=e=>{
    if(e.key!=='Enter'||e.isComposing||!e.target.dataset.modelSearch)return;
    e.preventDefault();
    $(`#modelSelect_${e.target.dataset.modelSearch}`)?.focus();
  };
  form.addEventListener('invalid',e=>revealProviderField(e.target),true);
  for(const button of form.querySelectorAll('[data-restore-provider]'))button.onclick=()=>restoreProviderForm(form,button);
  for(const key of serviceKeys)syncProviderStatus(key);
}

function revealProviderField(el){
  const section=el.closest('[data-provider-section]'),advanced=el.closest('.provider-advanced');
  if(section)section.open=true;
  if(advanced)advanced.open=true;
}
async function restoreProviderForm(form,button){
  const key=button.dataset.restoreProvider,section=button.closest('[data-provider-section]');
  if(!section||section.dataset.dirty!=='true'||settingsSaving||state.providerBusy.size)return;
  if(!await confirmAction('撤销本项修改？','本项会恢复到上次保存的设置，其他服务的修改会保留。','撤销修改'))return;
  if(form!==$('#settingsForm')||state.view!=='settings'||settingsSaving||state.providerBusy.size)return;
  for(const input of section.querySelectorAll('input')){
    if(input.type==='checkbox'||input.id==='clearKey_'+key)input.checked=false;
    else if(input.id!=='providerUrl_'+key)input.value='';
  }
  section.dataset.dirty='false';
  state.pageDirty=Boolean(form.querySelector('[data-dirty="true"]'));
  refreshProviderUI(key);
  if(key==='happywan'){
    $('#providerUrl_happywan').removeAttribute('aria-invalid');
    $('#workspaceUrlError').hidden=true;
  }
  section.querySelector('summary')?.focus();
}

let settingsSaving=false;
function syncProviderStatus(key){
  if(state.view!=='settings')return;
  const block=$(`[data-provider-section="${key}"]`);if(!block)return;
  const dirty=block.dataset.dirty==='true',pending=state.providerBusy.has(key);
  const saved=hasProviderKey(key),clear=$(`#clearKey_${key}`),remove=Boolean(clear?.checked);
  const field=$(`#providerKey_${key}`),hasInput=Boolean(field?.value?.trim());
  const keyState=$(`#keyState_${key}`),clearLabel=$(`#clearKeyLabel_${key}`);
  if(keyState)keyState.textContent=remove?'待清除':hasInput?(saved?'待替换':'待保存'):saved?'已保存':'待填写';
  if(clearLabel)clearLabel.hidden=!saved;
  if(field)field.placeholder=remove?'保存后清除密钥':keyPlaceholder(key);
  const badge=$(`#providerBadge_${key}`);
  const label=pending?'连接中…':settingsSaving&&dirty&&!state.providerBusy.size?'保存中…':remove?'待清除':dirty?'待保存':providerConnectionLabel(key);
  const navStatus=$('[data-service-badge="'+key+'"]');if(navStatus)navStatus.textContent=label;
  const undo=block.querySelector('[data-restore-provider]');
  if(undo){undo.hidden=!dirty;undo.disabled=Boolean(settingsSaving||state.providerBusy.size);}
  if(badge){
    badge.textContent=label;
    badge.className=`pill ${label==='已验证'?'good':label==='验证未通过'?'bad':dirty?'warn':''}`;
  }
  const controlsLocked=pending||(settingsSaving&&!state.providerBusy.size);
  for(const input of block.querySelectorAll('input, select'))input.disabled=controlsLocked||(remove&&input===field);
  for(const button of block.querySelectorAll('button[data-action]'))button.disabled=Boolean(settingsSaving||state.providerBusy.size||remove);
  if(key==='llm')syncReasoningSettings(block,dirty);
  const save=$('#saveModelSettings');if(save)save.disabled=Boolean(settingsSaving||state.providerBusy.size);
  const status=$('#settingsChanges');
  if(status){
    const count=$('#settingsForm').querySelectorAll('[data-dirty="true"]').length;
    const text=state.providerBusy.size?'正在连接…':settingsSaving?'正在保存…':count?count+' 项待保存':'';
    if(status.textContent!==text)status.textContent=text;
    status.hidden=!text;
  }
  const result=$(`#providerResult_${key}`);if(result)result.innerHTML=dirty?'':providerStatusMarkup(key);
  updateModelDetail(key);
}
function refreshProviderUI(key){
  if(state.view!=='settings')return;
  const brief=$('#modelSettingsBrief');if(brief)brief.textContent=modelSettingsBrief();
  const section=$(`[data-provider-section="${key}"]`);
  const select=$(`#modelSelect_${key}`),config=state.settings[key]||{};
  if(section?.dataset.dirty!=='true'){
    if(select)select.innerHTML=modelOptions(key,$(`[data-model-search="${key}"]`)?.value||'',config.model);
    if(key!=='happywan')updateModelSearch(key);
    const address=$(`#providerUrl_${key}`);if(address)address.value=key==='happywan'?workspaceFieldValue(config.base_url||''):config.base_url||'';
    const model=$(`#providerModel_${key}`);if(model)model.textContent=config.model||'';
    const title=$(`#providerName_${key}`);if(title)title.textContent=detectedProvider(key);
    const count=$(`#modelCount_${key}`);if(count)count.textContent=modelCountText(key);
  }
  serviceKeys.forEach(syncProviderStatus);
}
function handleProviderEdit(el){
  const block=el.closest('[data-provider-section]'),key=block?.dataset.providerSection;
  if(!serviceKeys.includes(key))return;
  if(key==='happywan'&&(el.id==='providerUrl_happywan'||el.id==='providerKey_happywan')){
    $('#providerUrl_happywan').removeAttribute('aria-invalid');
    $('#workspaceUrlError').hidden=true;
  }
  const select=$(`#modelSelect_${key}`),manual=$(`#manualModel_${key}`),secret=$(`#providerKey_${key}`),clear=$(`#clearKey_${key}`);
  const config=state.settings[key]||{};
  if(el.dataset.modelSearch){
    select.innerHTML=modelOptions(key,el.value,select.value);
    updateModelSearch(key);
    return;
  }
  if(el===select&&manual)manual.value='';
  if(el===clear&&clear.checked)secret.value='';
  const model=manual?.value.trim()||select.value;
  const title=$(`#providerModel_${key}`);if(title)title.textContent=model;
  const initialAddress=key==='happywan'?workspaceFieldValue(config.base_url||''):config.base_url||'';
  const address=$(`#providerUrl_${key}`).value.trim();
  const reasoningChanged=key==='llm'&&supportsDoubaoReasoning(address,model)&&changedReasoningProfiles(block);
  block.dataset.dirty=String(Boolean(secret.value.trim()||clear?.checked||model!==(config.model||'')||address!==initialAddress||reasoningChanged));
  state.pageDirty=Boolean($('#settingsForm').querySelector('[data-dirty="true"]'));
  syncProviderStatus(key);
}

// A fresh bootstrap or a switch to another workspace invalidates earlier receipts.
function currentProviderRequest(){
  const space=workspaceIdentity(),epoch=state.dataEpoch,settings=state.settings;
  return ()=>space===workspaceIdentity()&&epoch===state.dataEpoch&&settings===state.settings;
}
async function discoverProvider(key,{save=false,silent=false}={}){
  if(!serviceKeys.includes(key)||state.providerBusy.size||settingsSaving)return;
  state.providerBusy.add(key);
  let requested=false,current;
  try{
    if(save&&await saveSettingsForm($('#settingsForm'),false,{only:key,discover:false})===false)return;
    refreshProviderUI(key);
    current=currentProviderRequest();
    requested=true;
    const result=await api('/settings/discover',{method:'POST',data:{provider:key}});
    if(!current())return;
    state.providerDiscovery[key]=result;
    if(result.settings){state.settings=result.settings;state.capabilities=result.settings.capabilities||state.capabilities;}
    if(!silent)toast(result.message||`已获取 ${result.models?.length||0} 个模型`,result.error?'error':'info');
    return result;
  }catch(error){
    if(current&&!current())return;
    if(requested)state.providerDiscovery[key]={...providerCatalogue(key),error:true,authenticated:false,message:error.message};
    if(!silent)toast(error.message,'error');
  }finally{state.providerBusy.delete(key);refreshProviderUI(key);renderServiceState();}
}

async function discoverConfiguredProviders(){
  for(const key of serviceKeys){
    if(state.view!=='settings')return;
    if(hasProviderKey(key)&&!providerCatalogue(key)&&$(`[data-provider-section="${key}"]`)?.dataset.dirty!=='true')await discoverProvider(key,{silent:true});
  }
}

async function verifyProvider(key){
  if(!serviceKeys.includes(key)||state.providerBusy.size||settingsSaving)return;
  state.providerBusy.add(key);
  let requested=false,current;
  try{
    if(await saveSettingsForm($('#settingsForm'),false,{only:key,discover:false})===false)return;
    const voiceSignature=()=>JSON.stringify(['provider','model','voiceId','speed','volume','pitch'].map(field=>actor('xiaodu')?.voice?.[field]));
    const testedVoice=key==='tts'?voiceSignature():null;
    refreshProviderUI(key);
    current=currentProviderRequest();
    requested=true;
    const result=await api('/settings/test',{method:'POST',data:{provider:key}});
    if(!current())return;
    if(result.stale_result||(key==='tts'&&testedVoice!==voiceSignature())){
      delete state.providerVerification[key];
      await refreshState(false);
      toast(key==='tts'?'参考音色已更新，请重新测试当前音色。':'配置已更新，请重新验证。');
      return;
    }
    if(result.settings){state.settings=result.settings;state.capabilities=result.settings.capabilities||state.capabilities;}
    state.providerVerification[key]=result;
    if(result.ok&&state.providerDiscovery[key]?.error)delete state.providerDiscovery[key];
    toast(result.message||'验证完成',result.ok?'info':'error',6500);
  }catch(error){
    if(current&&!current())return;
    if(requested)state.providerVerification[key]={ok:false,message:error.message};
    toast(error.message,'error',6500);
  }
  finally{state.providerBusy.delete(key);refreshProviderUI(key);renderServiceState();}
}

async function saveSettingsForm(form,rerender=true,{only,discover=true}={}){
  if(!form||settingsSaving||!only&&state.providerBusy.size)return false;
  const fd=new FormData(form),payload={},cards=form.querySelector('[data-provider-section]');
  // A global save must not write unchanged sections from a stale browser tab.
  const keys=(only?[only]:serviceKeys).filter(key=>{
    const card=form.querySelector(`[data-provider-section="${key}"]`);
    if(!cards)return true;
    // Password managers can fill a value without dispatching an input event.
    return card?.dataset.dirty==='true'||Boolean(card?.querySelector('input[type="password"]')?.value.trim());
  });
  if(!keys.length){
    if(rerender)toast('设置没有改动。');
    return state.settings;
  }
  for(const provider of keys){
    const address=form.querySelector(`#providerUrl_${provider}`);
    if(address?.validity&&!address.validity.valid){
      revealProviderField(address);
      address.reportValidity();return false;
    }
    const fields=payload[provider]={};
    for(const [name,value] of fd.entries()){
      if(!name.startsWith(provider+'.'))continue;
      const field=name.split('.')[1];fields[field]=field==='api_key_clear'?true:String(value).trim();
    }
    const manual=form.querySelector(`#manualModel_${provider}`)?.value.trim();
    if(manual)fields.model=manual;
    if(provider==='llm'&&supportsDoubaoReasoning(fields.base_url,fields.model)){
      const changes=changedReasoningProfiles(form);
      if(changes)fields.reasoning_profiles=changes;
    }
    if(only&&fields.api_key_clear)throw new Error('请先保存或取消清除密钥。');
    if(fields.api_key_clear)delete fields.api_key;
    if(provider==='happywan'&&Object.hasOwn(fields,'base_url'))fields.base_url=checkHappyWanAddress(form,fields.api_key);
  }
  settingsSaving=true;
  serviceKeys.forEach(syncProviderStatus);
  let saved;
  try{
    const previous=state.settings,space=workspaceIdentity(),epoch=state.dataEpoch;
    saved=await api('/settings',{method:'PATCH',data:payload});
    if(space!==workspaceIdentity()||epoch!==state.dataEpoch)return false;
    state.settings=saved;state.capabilities=saved.capabilities||state.capabilities;
    for(const key of keys){
      const block=$(`[data-provider-section="${key}"]`,form);
      if(block){
        block.dataset.dirty='false';
        const secret=block.querySelector('input[type="password"]'),manual=block.querySelector('[data-manual-model]'),clear=block.querySelector('input[type="checkbox"]');
        if(secret)secret.value='';
        if(manual)manual.value='';
        if(clear)clear.checked=false;
      }
      const value=payload[key];
      const connectionChanged=Boolean(value.api_key||value.api_key_clear||saved[key]?.base_url!==previous[key]?.base_url);
      if(connectionChanged)delete state.providerDiscovery[key];
      if(connectionChanged||saved[key]?.model!==previous[key]?.model)delete state.providerVerification[key];
    }
    if(state.view==='settings'&&$('#settingsForm')===form)state.pageDirty=Boolean(form.querySelector('[data-dirty="true"]'));
  }finally{
    settingsSaving=false;
    for(const key of serviceKeys)refreshProviderUI(key);
  }
  if(discover)await discoverConfiguredProviders();
  if(rerender){renderServiceState();toast('模型设置已保存。');}
  return saved;
}

function preparePipelineAudio(){
  const AudioClass=window.AudioContext||window.webkitAudioContext;if(!AudioClass)return null;
  try{const context=new AudioClass();void context.resume().catch(()=>{});return context;}catch{return null;}
}

function recoveryRequest(job,scriptAction){
  if(!scriptAction)return {method:'POST'};
  const recovery=job.script_recovery;
  if(!recovery||job.status!=='failed'||!['shorten','extend'].includes(scriptAction)||scriptAction==='extend'&&!recovery.extend_seconds)
    throw new Error('这稿的时长选项已更新，请重新选择。');
  return {method:'POST',data:{script_action:scriptAction,expected_retry_count:Number(job.retry_count||0)}};
}

async function forkJob(id,{simple=false,scriptAction}={}){
  if(state.jobActionBusy.has(id))return;
  const original=state.jobs.find(j=>j.id===id);
  if(!original||!['failed','cancelled'].includes(original.status)||!jobRevisionConflict(original))throw new Error('只有明确发生项目版本冲突的任务可以另存工程恢复。');
  state.jobActionBusy.add(id);
  let audioContext=(original.options?.render||simple&&original.kind==='video')?preparePipelineAudio():null,next;
  try{
    if(!simple)renderJobsDialog();
    if(state.dirty||state.saving)await saveNow();
    const recoveryId=original.recovery_job_id||original.result?.recovery_job_id;
    const response=recoveryId?await api(`/jobs/${encodeURIComponent(recoveryId)}`):await api(`/jobs/${encodeURIComponent(id)}/fork`,recoveryRequest(original,scriptAction));
    next=response.job||response;
    if(!next.id||!next.project_id)throw new Error('恢复服务未返回完整工程记录，请刷新作品页的制作记录核对。');
    original.recovery_job_id=next.id;original.recovery_project_id=next.project_id;
    state.autoExportJobs.delete(id);forgetSimpleExport(id);state.advanceErrors.delete(id);
    const previousAudio=state.pipelineAudio.get(id);if(previousAudio&&previousAudio!==audioContext)void previousAudio.close().catch(()=>{});state.pipelineAudio.delete(id);
    state.dialogDirty=false;
    const loaded=await boot(next.project_id,{preserveTheme:true});
    if(!loaded||state.project?.id!==next.project_id)throw new Error('恢复工程已创建，但载入失败。请到作品页查找恢复工程，或在原任务的制作记录中继续恢复。');
    if(!state.jobs.some(j=>j.id===next.id))state.jobs.unshift(next);
    state.seenJobs.set(next.id,next.status);state.advanceErrors.delete(next.id);
    if(simple&&next.kind==='video'&&!next.result?.stale&&['queued','running','completed'].includes(next.status)){queueSimpleExport(next);if(audioContext){state.pipelineAudio.set(next.id,audioContext);audioContext=null;}}
    else if(next.options?.render&&(['queued','running'].includes(next.status)||awaitingRender(next))){state.autoExportJobs.add(next.id);if(audioContext){state.pipelineAudio.set(next.id,audioContext);audioContext=null;}}
    if(!simple)renderJobsDialog();else{state.step=next.kind==='script'?'dialogue':'generate';if(next.kind==='script')state.chatResultView='script';renderEditor();}renderStatus();toast('已打开恢复工程；继续执行未完成步骤，已有产物会复用。');
    void advanceQueue();void maybeAutoExport();return next;
  }finally{
    if(audioContext&&audioContext.state!=='closed')await audioContext.close().catch(()=>{});
    state.jobActionBusy.delete(id);if(state.dialogView==='jobs')if(!simple)renderJobsDialog();
  }
}

async function retryJob(id,{simple=false,scriptAction}={}){
  if(state.jobActionBusy.has(id))return;
  const job=state.jobs.find(j=>j.id===id);if(!job)return;
  if((simple||scriptAction)&&jobRevisionConflict(job))return forkJob(id,{simple,scriptAction});
  if(jobRevisionConflict(job))throw new Error('此任务已有项目版本冲突，请点击“保留已生成内容另存新项目继续”。');
  if(job.kind==='publish')throw new Error('当前版本不再提供外部发布功能。');
  state.jobActionBusy.add(id);let audioContext=(job.options?.render||simple&&job.kind==='video')?preparePipelineAudio():null;
  try{
    if(!simple)renderJobsDialog();const response=await api(`/jobs/${encodeURIComponent(id)}/retry`,recoveryRequest(job,scriptAction)),next=response.job||response;
    if(scriptAction){
      state.chatPresentations.delete(id);state.chatStreamStopped.delete(id);
      state.jobs=state.jobs.map(record=>record.id===id?next:record);
    }
    trackScriptFollowup(next);
    state.advanceErrors.delete(id);await refreshState(!state.dirty&&!state.saving);
    if(simple&&next.kind==='video'){queueSimpleExport(next);if(audioContext){state.pipelineAudio.set(next.id,audioContext);audioContext=null;}}
    else if(next.options?.render){state.autoExportJobs.add(next.id);if(audioContext){state.pipelineAudio.set(next.id,audioContext);audioContext=null;}}
    state.seenJobs.set(next.id,next.status);if(!simple)renderJobsDialog();else{state.step=['script','discussion'].includes(next.kind)?'dialogue':'generate';if(next.kind==='script')state.chatResultView='script';renderEditor();}void advanceQueue();return next;
  }catch(error){await refreshState(!state.dirty&&!state.saving).catch(()=>{});if(!simple)renderJobsDialog();throw error;}
  finally{if(audioContext&&audioContext.state!=='closed')await audioContext.close().catch(()=>{});state.jobActionBusy.delete(id);if(state.dialogView==='jobs')if(!simple)renderJobsDialog();}
}

async function continuePipelineRender(id,exportOptions={}){
  const job=state.jobs.find(j=>j.id===id);if(!job||!awaitingRender(job))return;
  const audioContext=state.pipelineAudio.get(id)||preparePipelineAudio();state.pipelineAudio.delete(id);state.autoExportJobs.delete(id);
  try{await saveNow();if(job.project_id!==state.project.id)await selectProject(job.project_id);else await refreshState(true);const refreshed=state.jobs.find(j=>j.id===id)||job,strictSource=refreshed.kind==='pipeline'&&(refreshed.options?.video_engine==='happywan'||refreshed.result?.video_engine==='happywan');if(state.project?.id!==job.project_id)throw new Error('未能打开这条任务对应的作品，请重新打开作品后继续导出。');if(strictSource&&!pipelineRenderMatches(refreshed)||refreshed.result?.output_revision!=null&&Number(refreshed.result.output_revision)!==Number(state.project.revision))throw new Error('当前作品版本或原片与待导出任务不一致，请刷新后从当前作品重新导出。');return await startBrowserExport({...job.options,...exportOptions,audioContext,source_job_id:id});}
  catch(error){if(audioContext&&audioContext.state!=='closed')await audioContext.close().catch(()=>{});throw error;}
}

async function advanceQueue(){
  if(state.advanceBusy||state.browserExport||state.projectActionBusy||document.hidden)return;
  const candidate=state.jobs.filter(j=>j.server_managed!==true&&['queued','running'].includes(j.status)&&!['publish','render'].includes(j.kind)&&!state.advanceErrors.has(j.id)&&(Date.now()-(state.advanceLast.get(j.id)||0)>2500)).sort((a,b)=>(state.advanceLast.get(a.id)||0)-(state.advanceLast.get(b.id)||0)||String(a.created_at).localeCompare(String(b.created_at)))[0];
  if(!candidate)return;
  state.advanceBusy=true;state.advanceLast.set(candidate.id,Date.now());
  try{const result=await api(`/jobs/${encodeURIComponent(candidate.id)}/advance`,{method:'POST'});const job=result.job||result;if(job.id){state.jobs=state.jobs.map(j=>j.id===job.id?job:j);renderStatus();}}
  catch(error){if(error.status!==409&&error.status!==423){state.advanceErrors.set(candidate.id,error.message);toast(`任务暂时停止推进：${error.message}`,'error',7000);}}
  finally{state.advanceBusy=false;}
}

async function maybeAutoExport(){
  if(state.autoExportStarting||state.browserExport||state.projectActionBusy||state.dialogDirty||state.dirty||document.hidden)return;
  const ready=state.jobs.find(j=>state.autoExportJobs.has(j.id)&&awaitingRender(j));if(!ready)return;
  state.autoExportStarting=true;state.autoExportJobs.delete(ready.id);
  try{await continuePipelineRender(ready.id);}catch(error){toast(error.message,'error',8000);}
  finally{state.autoExportStarting=false;}
}

const actingLevels=['几乎不露','轻微','清楚可见','明显','强烈后收住'];
function actorDisplayName(a){
  const name=String(a?.name||''),suffix=`（${String(a?.role||'').replace('（',' · ').replace('）','')}）`;
  if(a?.id==='owner'&&name==='店主'&&a.active_visual_version_id==='owner_noir_v8')return '老板';
  return a?.role&&name.endsWith(suffix)?name.slice(0,-suffix.length):name;
}
function shotActing(s){
  return Object.fromEntries(['emotion','intensity','motivation','action','interaction'].map(key=>[key,s.direction?.[key]??s[key]]));
}
function scenePerformance(s){
  return state.project?.workflow?.performance_plan?.find(plan=>plan.scene_id===s.id)||{};
}
function actingSceneButton(s){
  const plan=scenePerformance(s),d=shotActing(s),emotion=d.emotion||plan.emotion,level=d.intensity||plan.intensity;
  const strength=actingLevels[level-1];
  return `<button type="button" class="acting-trigger" data-action="acting-scene" data-id="${esc(s.id)}">
    <span>表演${emotion?' · '+esc(emotion):''}</span>
    ${strength?`<span class="acting-strength" aria-label="强度 ${level} 级，${strength}">${actingLevels.map((_,i)=>`<i${i<level?' class="on"':''}></i>`).join('')}<span>${strength}</span></span>`:''}
    ${icon('edit')}</button>`;
}
function actingNotes(rows){
  return `<dl class="acting-notes">${rows.filter(([,text])=>text).map(([label,text])=>`<dt>${esc(label)}</dt><dd>${esc(text)}</dd>`).join('')}</dl>`;
}
function actingProfileMarkup(a){
  const profile=a.acting_profile||{};
  return actingNotes([['人物关系',a.relationship],['性格',profile.trait||a.performance],['说话习惯',profile.voice],['习惯动作',profile.gesture],['表演分寸',profile.restraint]]);
}
function actingSceneFields(s,plan){
  const d=shotActing(s),emotions=state.acting_emotions||[];
  const options=(items,current,auto)=>`<option value="">跟随剧情${!current&&auto?' · '+esc(auto):''}</option>${items.map(([value,label])=>`<option value="${esc(value)}"${current===value?' selected':''}>${esc(label)}</option>`).join('')}`;
  const actions=[['action','人物动作'],['interaction','对手互动']];
  return `<div class="acting-pair">
      <div class="field"><label for="actingEmotion">情绪</label><select name="emotion" id="actingEmotion">${options(emotions.map(v=>[v,v]),d.emotion,plan.emotion)}</select></div>
      <div class="field"><label for="actingLevel">强度</label><select name="intensity" id="actingLevel">${options(actingLevels.map((v,i)=>[i+1,`${i+1} · ${v}`]),d.intensity,actingLevels[plan.intensity-1])}</select></div>
    </div>
    <div class="field"><label for="actingMotive">调整动机</label><textarea id="actingMotive" name="motivation" rows="2" maxlength="100" placeholder="他希望对方做什么？留空跟随剧情">${esc(d.motivation||'')}</textarea></div>
    <details class="detail-section"><summary>调整动作与互动</summary>${actions.map(([key,label])=>`
      <div class="field"><label for="acting_${key}">${label}</label><textarea id="acting_${key}" name="${key}" rows="2" maxlength="3000">${esc(d[key]??s[key]??'')}</textarea></div>`).join('')}</details>`;
}
function canDirectActing(){
  return !!state.project&&canEditCurrent()&&!state.conflict&&!pendingScriptSync()&&!state.chatPending.some(item=>item.project_id===state.project.id);
}
async function openActingDialog(kind,id){
  const projectId=state.project?.id;
  if(state.dirty||state.saving)await saveNow();
  const p=state.project;
  if(p?.id!==projectId||state.browserExport)return;
  const shot=kind==='scene',s=shot?p?.scenes?.find(row=>row.id===id):null;
  const a=state.actors.find(row=>row.id===(shot?s?.actor_id:id));
  if(!a)throw new Error(shot?'这个镜头的人物已变更，请重新选择镜头。':'人物已变更，请重新选择。');
  const plan=shot?scenePerformance(s):null,editable=canDirectActing();
  const performance=p?.settings?.actor_performance_overrides?.[a.id]||'';
  const title=shot?`镜头 ${p.scenes.indexOf(s)+1} · 表演${plan.emotion?' · '+plan.emotion:''}`:'人物表演';
  const portrait=shot?creativeActorPortrait(a):safeUrl(a.preview_url||a.portrait_url);
  const body=`<div class="acting-hero"><img src="${esc(portrait)}" alt=""><div><h3>${esc(actorDisplayName(a))}</h3><p>${esc(shot?s.text||'无台词镜头':a.role)}</p></div></div>
    ${shot?actingNotes([['动机',plan.motivation],['语气',plan.tone],['表演动作',plan.action],['对手反应',plan.reaction],['本片要求',performance]]):actingProfileMarkup(a)}
    ${editable?`<form id="actingForm" data-kind="${kind}" data-id="${esc(id)}" data-project-id="${esc(p.id)}" data-revision="${p.revision}" data-epoch="${state.dataEpoch}">
      ${shot?actingSceneFields(s,plan):`<div class="field"><label for="actingPerformance">仅用于《${esc(p.name)}》</label>
      <textarea id="actingPerformance" name="performance" rows="3" maxlength="600" placeholder="例如想笑又忍住，压低声音，停半拍再问。留空沿用人物设定。">${esc(performance)}</textarea></div>`}</form>`:
      (!shot&&performance?actingNotes([['本片要求',performance]]):'')}`;
  const footer=editable?`<button class="btn" data-action="close-dialog">取消</button><button class="btn primary" type="submit" form="actingForm">${shot?'保存本镜表演':'应用到本片'}</button>`:'';
  showDialog(title,body,footer,{view:'acting',iconName:'users',width:590});
}
function editShotActing(s,value){
  const current=shotActing(s),emotion=value('emotion'),intensity=value('intensity'),motivation=value('motivation').trim();
  if(emotion&&!state.acting_emotions?.includes(emotion)||intensity&&!/^[1-5]$/.test(intensity)||motivation.length>100)throw new Error('请检查情绪、强度和人物动机。');
  const next={emotion,intensity:intensity?Number(intensity):'',motivation,action:value('action'),interaction:value('interaction')};
  if(next.action.length>3000||next.interaction.length>3000)throw new Error('动作和互动各限 3000 字。');
  const changed=Object.keys(next).filter(key=>(current[key]??'')!==next[key]);
  if(!changed.length)return;
  recordEdit(p=>{
    s.direction={...s.direction};
    for(const key of changed){
      if(key==='action'||key==='interaction')s[key]=s.direction[key]=next[key];
      else if(next[key]){
        s.direction[key]=next[key];
        if(key in s)s[key]=next[key];
      }else{delete s[key];delete s.direction[key];}
    }
    invalidateSceneMedia(p,s);
    // A saved script can carry additional direction notes that were never copied to the scene.
    const line=s.direction.line||p.scenes.indexOf(s)+1;
    const directions=p.script?.scene_directions||p.scenes.map((row,index)=>({line:index+1,actor_id:row.actor_id,...row.direction}));
    const match=directions.find(row=>row.line===line&&(!row.actor_id||row.actor_id===s.actor_id));
    if(!match)directions.push({line,actor_id:s.actor_id,...s.direction});
    else for(const key of changed){
      if(key in s.direction)match[key]=s.direction[key];else delete match[key];
    }
    p.script={...p.script,scene_directions:directions};
  });
}
async function saveActingForm(form,value){
  const {projectId,revision,epoch,kind,id}=form.dataset,p=state.project;
  if(!canDirectActing()||projectId!==p?.id||revision!==String(p.revision)||epoch!==String(state.dataEpoch)||state.dialogView!=='acting'||form!==$('#actingForm'))throw new Error('作品状态已变化，请重新打开表演设置。');
  if(kind==='scene'){
    const s=p.scenes.find(row=>row.id===id);
    if(!s)throw new Error('镜头已变更，请重新选择。');
    editShotActing(s,value);
  }else{
    const next=value('performance').trim();
    if(!state.actors.some(a=>a.id===id)||next.length>600)throw new Error('请检查演员及表演要求。');
    const overrides={...p.settings.actor_performance_overrides};
    if((overrides[id]||'')!==next)recordEdit(project=>{
      if(next)overrides[id]=next;else delete overrides[id];
      project.settings.actor_performance_overrides=overrides;
      for(const row of project.scenes||[])if(row.actor_id===id||visibleActors(row).includes(id))invalidateSceneMedia(project,row);
    });
  }
  await saveNow();
  if(state.project?.id!==projectId||form!==$('#actingForm'))return;
  await closeDialog(true);renderEditor();
}
function actorAppearanceMarkup(a){
  const versions=Array.isArray(a?.visual_versions)?a.visual_versions:[];if(versions.length<2)return '';
  return `<section class="appearance-panel" aria-label="${esc(a.name)}形象版本"><div class="row spread"><h3>形象版本</h3><span class="hint">声音设置独立保留</span></div><div class="appearance-grid">${versions.map(v=>{const active=v.id===a.active_visual_version_id;return `<article class="appearance-version${active?' selected':''}"><img src="${esc(safeUrl(v.preview_url||v.portrait_url))}" alt="${esc(a.name+' · '+v.label)}" loading="lazy"><div class="appearance-caption"><strong>${esc(v.label)}</strong>${active?`<span class="pill accent">${isDirectorProject()?'演员库默认':'当前使用'}</span>`:`<button class="btn small" type="button" data-action="use-appearance" data-id="${esc(a.id)}" data-version-id="${esc(v.id)}"${state.appearanceBusy?' disabled':''}>使用此形象</button>`}</div></article>`;}).join('')}</div><p class="hint">新建导演稿或重新编剧、重新生成分镜时会采用演员库的新形象。当前稿沿用已审阅的人物参考，已有成片保留原样。</p></section>`;
}
function actorVoicePresetId(voice={}){
  const model=voice.model||state.settings.tts?.model||'doubao-seed-tts-3.0';
  return actorVoicePresets.find(p=>p.voiceId===voice.voiceId&&p.model===model)?.id||'custom';
}
function actorVoiceModelOptions(model=''){
  const configured=state.settings.tts?.model||'doubao-seed-tts-3.0';
  const label=actorVoiceModels.find(m=>m.id===configured)?.label||configured;
  const models=[...actorVoiceModels];
  if(model&&!models.some(m=>m.id===model))models.push({id:model,label:model+' · 自定义模型'});
  return `<option value=""${!model?' selected':''}>沿用服务设置（${esc(label)}）</option>`+models.map(m=>`<option value="${esc(m.id)}"${m.id===model?' selected':''}>${esc(m.label)}</option>`).join('');
}
function actorVoiceFieldsMarkup(a){
  const v=a.voice||{},disabled=v.locked?' disabled':'',preset=actorVoicePresetId(v);
  return `<div class="field"><label for="actorVoicePreset">官方音色预设</label><select id="actorVoicePreset" name="voice_preset"${disabled}><option value="custom"${preset==='custom'?' selected':''}>自定义 / 当前参数</option>${actorVoicePresets.map(p=>`<option value="${p.id}"${preset===p.id?' selected':''}>${esc(p.optionLabel)}</option>`).join('')}</select><p class="hint">选择预设会同步音色、适用模型与建议朗读参数。保存角色后生效，再锁定参考参数。</p></div><div class="field"><label for="actorVoiceLabel">参考音色名称</label><input id="actorVoiceLabel" name="voice_label" value="${esc(v.label)}"${disabled}></div><div class="field"><label for="actorVoiceId">Voice ID</label><input id="actorVoiceId" name="voice_id" value="${esc(v.voiceId)}" class="mono"${disabled}></div><div class="field"><label for="actorVoiceModel">语音合成模型</label><select id="actorVoiceModel" name="voice_model"${disabled}>${actorVoiceModelOptions(v.model||'')}</select></div><div class="three-col"><div class="field"><label for="actor_speed">语速</label><input id="actor_speed" name="voice_speed" type="number" min="0.5" max="2" step="0.01" value="${v.speed??1}"${disabled}></div><div class="field"><label for="actor_volume">音量</label><input id="actor_volume" name="voice_volume" type="number" min="0.5" max="2" step="0.01" value="${v.volume??1}"${disabled}></div><div class="field"><label for="actor_pitch">音调</label><input id="actor_pitch" name="voice_pitch" type="number" min="-12" max="12" step="1" value="${v.pitch||0}"${disabled}></div></div>`;
}
function applyActorVoicePreset(form,presetId){
  const a=actor(form?.querySelector('[name=id]')?.value),preset=actorVoicePresets.find(p=>p.id===presetId);
  if(!a||a.voice?.locked||!preset)return;
  for(const [name,key]of [['voice_label','label'],['voice_id','voiceId'],['voice_model','model'],['voice_speed','speed'],['voice_volume','volume'],['voice_pitch','pitch']]){
    const input=form.querySelector(`[name=${name}]`);if(input)input.value=String(preset[key]);
  }
  state.dialogDirty=true;
}
async function useActorAppearance(id,versionId){
  if(state.appearanceBusy)return;
  const a=state.actors.find(a=>a.id===id),version=a?.visual_versions?.find(v=>v.id===versionId);if(!a||!version||a.active_visual_version_id===versionId)return;
  if(state.dialogDirty&&!(await confirmAction('切换形象并关闭未保存的修改？','角色表单还有未保存的修改。切换形象后会重新载入角色设置。','切换形象')))return;
  const heldForm=$('#actorForm');if(heldForm?.inert||heldForm?.dataset?.busy==='true')return;if(heldForm)heldForm.inert=true;
  state.appearanceBusy=true;
  try{await saveNow();const updated=await api(`/actors/${encodeURIComponent(id)}/appearance`,{method:'POST',data:{version_id:versionId,expected_active_id:a.active_visual_version_id||null}});if(updated?.id!==id||updated.active_visual_version_id!==versionId)throw new Error('形象切换回执不完整，请重新载入角色核对。');state.actors=state.actors.map(x=>x.id===id?updated:x);
    const sameForm=()=>state.dialogView==='actors'&&state.actorEditor===id&&heldForm===$('#actorForm');
    if(sameForm())state.dialogDirty=false;
    await refreshState(false);state.appearanceBusy=false;
    if(sameForm()&&!state.dialogDirty)renderActorsDialog(id,'image');
    toast(`演员库已选用「${version.label}」。新建或重新编剧、重新生成分镜时采用；当前稿沿用已审阅参考。`);}
  finally{state.appearanceBusy=false;if(heldForm)heldForm.inert=false;}
}
function renderActorsDialog(id,section='profile'){
  const a=actor(id||state.actorEditor);
  if(!a)return;
  state.actorEditor=a.id;
  const locked=Boolean(a.voice?.locked);
  const field=(key,label,multiline=false)=>{
    const attrs='name="'+key+'" id="actor_'+key+'"'+(key==='name'?' required':'');
    return '<div class="field"><label for="actor_'+key+'">'+label+'</label>'+
      (multiline?'<textarea '+attrs+' rows="3">'+esc(a[key])+'</textarea>':'<input '+attrs+' value="'+esc(a[key])+'">')+'</div>';
  };
  const portrait=safeUrl(a.portrait_url||a.preview_url);
  const list=state.actors.map(x=>`<button type="button" class="scene-card ${x.id===a.id?'selected':''}" aria-current="${x.id===a.id}" data-action="edit-actor" data-id="${esc(x.id)}" data-search="${esc(x.name+' '+x.role+' '+(x.voice?.label||''))}">
      <div class="row"><img loading="lazy" src="${esc(safeUrl(x.preview_url||x.portrait_url))}" alt=""><div class="grow"><div class="asset-name">${esc(x.name)}</div><span class="hint">${esc(x.voice?.label)}</span></div>${x.voice?.locked?icon('lock'):''}</div>
    </button>`).join('');
  showDialog('编辑演员 · '+actorDisplayName(a),`
    <div class="actor-manager-layout">
      <div class="actor-rail">
        <div class="searchbox">${icon('search')}<input type="search" id="actorManageSearch" placeholder="找演员或声音" aria-label="搜索演员、职业或声音"></div>
        <div id="actorManageList" class="stack">${list}</div><p id="actorNone" role="status" hidden>没有找到，换个词试试。</p>
      </div>
      <div class="actor-details">
        <div class="actor-nav" role="group" aria-label="编辑内容">
          <button type="button" data-person-panel="profile" aria-controls="person-profile">资料</button>
          <button type="button" data-person-panel="image" aria-controls="person-image">形象</button>
          <button type="button" data-person-panel="voice" aria-controls="person-voice">声音与试音</button>
        </div>
        <form id="actorForm">
          <input type="hidden" name="id" value="${esc(a.id)}">
          <section id="person-profile">
            <div class="person-overview"><img class="portrait" src="${esc(portrait)}" alt="${esc(a.name)}">
              <div>${field('name','角色名称')}${field('role','角色职业')}</div>
            </div>
            ${field('look','形象描述',true)}${field('scenes','适用场景')}
            ${field('performance','表演与说话方式',true)}
            <details class="detail-section"><summary>人物表演特点</summary>${actingProfileMarkup(a)}</details>
          </section>
          <section id="person-image">
            <div class="person-upload">
              <div class="field"><label for="personPortrait">主形象素材</label><select id="personPortrait" name="portrait_asset_id"><option value="">保留当前形象</option>${state.assets.filter(x=>x.kind==='image').map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></div>
              <button class="btn" type="button" data-action="upload-portrait" data-id="${esc(a.id)}">上传角色图片</button>
            </div>
            <p class="hint">上传或选择图片后，点「保存角色」生效。</p>
            ${actorAppearanceMarkup(a)||`<img class="portrait" src="${esc(portrait)}" alt="${esc(a.name)}当前形象">`}
          </section>
          <section id="person-voice">
            ${auditionMarkup(a)||'<p class="hint">这位演员暂无原始样音。</p>'}
            <div class="row spread"><span class="pill">${locked?'参考参数已锁定':'参考参数可编辑'}</span><button class="btn small" type="button" data-action="toggle-actor-lock" data-id="${esc(a.id)}">${icon(locked?'unlock':'lock')}${locked?'解锁参考参数':'锁定参考参数'}</button></div>
            ${actorVoiceFieldsMarkup(a)}
            <p class="hint">语速和音量为 0.5–2 倍，音调为 −12 至 12 的整数。试听的是原始样音，调整参数后，下一次配音才会生效。HappyWan 生成原声时可能重新演绎声线。</p>
          </section>
        </form>
        <div id="actorVoiceCompare">${soundReviewMarkup({actorId:a.id})}</div>
        <p class="hint actor-change-note">改动演员资料或音色后，使用该角色的作品需要重新审核。</p>
      </div>
    </div>`,`<button type="button" class="btn" data-action="close-dialog">关闭</button><button class="btn primary" type="submit" form="actorForm">保存角色</button>`,{view:'actors',width:940,iconName:'users'});
  window.XiaoduPeople?.mount(section);
}

function renderKnowledgeDialog(){const k=state.knowledge.find(k=>k.id===state.editingKnowledge);showDialog('引用资料',`<div class="notice warn" style="margin-bottom:18px">引用资料为脚本提供可追溯依据。“已人工核验”由你确认，不代表系统作出了税务或法律认定。地域、有效期、适用对象应与视频内容相符。</div><div class="two-col knowledge-manager-layout"><form id="knowledgeForm"><h3 style="margin-bottom:14px">${k?'编辑资料':'新增资料'}</h3><input type="hidden" name="id" value="${esc(k?.id||'')}"><div class="field"><label>资料名称</label><input name="title" required maxlength="200" value="${esc(k?.title||'')}" placeholder="政策原文、办理指南、已核实案例"></div><div class="field"><label>原始来源网址</label><input name="url" type="url" value="${esc(k?.url||'')}" placeholder="https://…"></div><div class="field"><label>适用地域</label><input name="region" value="${esc(k?.region||'')}" placeholder="如：全国 / 上海"></div><div class="two-col" style="gap:10px"><div class="field"><label>生效日期</label><input name="effective_date" type="date" value="${esc(k?.effective_date||'')}"></div><div class="field"><label>到期日期（可选）</label><input name="expiry_date" type="date" value="${esc(k?.expiry_date||'')}"></div></div><div class="field"><label>内容与适用边界</label><textarea name="content" rows="7" required>${esc(k?.content||'')}</textarea></div><div class="field"><label>核验状态</label><select name="status"><option value="unverified"${k?.status!=='verified'?' selected':''}>尚未核验</option><option value="verified"${k?.status==='verified'?' selected':''}>我已人工核验来源与适用范围</option></select></div><div class="row"><button class="btn primary" type="submit">保存资料</button>${k?'<button class="btn" type="button" data-action="new-knowledge">取消编辑</button>':''}</div></form><div><div class="section-row"><h3>资料列表</h3><span class="pill">${state.knowledge.length} 条</span></div>${state.knowledge.length?state.knowledge.map(k=>`<div class="list-card"><div class="row spread"><h3>${esc(k.title)}</h3>${badge(k.status)}</div><div class="hint">${esc(k.region||'未填地域')} · ${esc(k.effective_date||'未填生效日期')}${k.expiry_date?` 至 ${esc(k.expiry_date)}`:''}</div><p class="knowledge-content" style="margin-top:10px">${esc(k.content)}</p><div class="row spread" style="margin-top:10px">${/^https?:\/\//.test(k.url||'')?`<a href="${esc(k.url)}" target="_blank" rel="noopener noreferrer" class="small">查看原始来源 ${icon('external')}</a>`:'<span class="hint">未填写来源 URL</span>'}<div class="row"><button class="btn small" data-action="edit-knowledge" data-id="${esc(k.id)}">编辑</button><button class="icon-btn" data-action="delete-knowledge" data-id="${esc(k.id)}" title="删除资料" aria-label="删除资料">${icon('trash')}</button></div></div></div>`).join(''):empty('暂时没有资料','先维护你审核过的原始资料，再给脚本绑定引用。')}</div></div>`,`<span class="hint">资料变更会使引用它的项目重新进入待审核状态。</span><button class="btn" data-action="close-dialog">完成</button>`,{view:'knowledge',iconName:'book'});}

function renderReviewDialog(){const latestCheck=state.jobs.find(j=>j.project_id===state.project.id&&j.kind==='review'&&j.status==='completed');const reviews=state.reviews.filter(r=>r.project_id===state.project.id);const findings=latestCheck?.result?.review?.findings||reviews[0]?.findings||[];showDialog('内容审核',`<div class="row spread" style="margin-bottom:16px"><div class="row"><strong>${esc(state.project.name)}</strong>${badge(state.project.review_status||'pending')}<span class="pill">v${state.project.revision}</span></div><button class="btn" data-action="run-review">${icon('shield')} 运行内容检查</button></div><div class="two-col"><div><h3 style="margin-bottom:12px">检查结果</h3>${findings.length?`<div class="review-findings">${findings.map(f=>`<div class="finding ${esc(f.level)}">${icon(f.level==='error'?'info':f.level==='warning'?'info':'check')}<div><div>${esc(f.message)}</div><div class="hint mono">${esc(f.code||'')}</div></div></div>`).join('')}</div>`:empty('尚无检查结果','运行检查可发现来源缺失、字幕与素材等问题。')}<div class="notice warn" style="margin-top:14px">自动检查不能替代财税专业判断。请核对政策原文、适用地域、有效期、角色台词与最终成片，审核通过后再安排发布。</div></div><form id="reviewForm"><h3 style="margin-bottom:12px">人工审核结论</h3><div class="field"><label>审核人</label><input name="reviewer" required value="${esc(localStorage.getItem(scopedKey('xiaodu-reviewer'))||'本机审核员')}" maxlength="100"></div><div class="field"><label>审核意见</label><textarea name="note" rows="6" required placeholder="记录已核对的依据、适用范围和需要修改之处。"></textarea></div><div class="field"><label>结论</label><select name="decision"><option value="approved">通过当前版本</option><option value="rejected">退回修改</option></select></div><label class="check-item" style="margin-bottom:12px"><input name="checked" type="checkbox" required><span>我已核对当前版本内容及相关依据</span></label><button class="btn primary" type="submit">${icon('check')} 提交审核结论</button></form></div><div class="divider"></div><h3 style="margin-bottom:12px">审核记录</h3>${reviews.length?`<table class="content-table"><thead><tr><th>时间 / 版本</th><th>审核人</th><th>结论</th><th>备注</th></tr></thead><tbody>${reviews.map(r=>`<tr><td>${fmtDate(r.created_at)}<br><span class="hint">v${r.project_revision}</span></td><td>${esc(r.reviewer||'自动检查')}</td><td>${badge(r.status)}</td><td>${esc(r.note||'—')}</td></tr>`).join('')}</tbody></table>`:empty('暂无人工审核记录','每次审核都绑定具体项目版本。')}`,`<span class="hint">项目、角色或引用资料变更后，需要重新审核。</span><button class="btn" data-action="export">${icon('download')} 导出成片</button>`,{view:'review',iconName:'shield'});}

function showLogin(){state.dialogDirty=false;$('#loadingScreen').hidden=true;showDialog('登录私人工作区',`<div class="notice">访问此站点需要使用有权限的 ChatGPT 账号登录。登录后，云端保存的项目和演员资产会自动载入。</div>`,`<span class="hint">使用站点的 ChatGPT 登录入口</span><a class="btn primary" href="/signin-with-chatgpt" target="_top">登录 ChatGPT</a>`,{view:'login',iconName:'lock',width:520});}

/* B 版应用：创作、作品、角色、设置。只保留完整对白参考生产。 */
const stages=[['topic','确定主题','主题与剧情选角'],['dialogue','编辑对白','逐句确认与试听'],['generate','生成视频','完整对白参考'],['finish','检查与导出','原声成片']];
function isBProject(p=state.project){return p?.settings?.video_engine==='happywan'&&p?.settings?.happywan_mode==='audio_track';}
function currentJobs(){return state.jobs.filter(j=>j.project_id===state.project?.id&&!state.deletedProjectIds.has(j.project_id));}
function activeProduction(){return currentJobs().find(j=>['queued','running'].includes(j.status)&&!['review','package'].includes(j.kind));}
function hasNativeOutput(p=state.project){return Boolean(p?.clips?.some(c=>c.track==='video'&&c.enabled!==false&&(c.native_audio||c.pipeline_audio==='native_happywan')&&(!isDirectorProject(p)||clipVideoMedia(c))));}
function canEditCurrent(){return isBProject()&&!state.project?.deleted_at&&!state.projectActionBusy&&(isDirectorProject()||!hasNativeOutput())&&!activeProduction()&&!state.browserExport;}
function knownCast(ids=[]){return [...new Set(Array.isArray(ids)?ids:[])].filter(id=>state.actors.some(a=>a.id===id));}
const contentTypeLabels={business_story:'经营情景故事',knowledge_explainer:'财税知识讲解',practical_guide:'实用指南与教学',brand_intro:'品牌介绍'};
const contentRegionLabels={national:'全国',shenzhen:'深圳'};
function contentType(p=state.project){return Object.hasOwn(contentTypeLabels,p?.settings?.content_type)?p.settings.content_type:'business_story';}
function contentRegion(p=state.project){return Object.hasOwn(contentRegionLabels,p?.settings?.content_region)?p.settings.content_region:'national';}
function contentOptions(p=state.project){return {content_type:contentType(p),content_region:contentRegion(p)};}
function brandLaunchMarkup(){
  if(companySpace())return companyControls();
  const profile=state.brand_profile;if(!profile?.company?.name)return '';
  return `<div class="row spread wrap brand-launch" style="margin-bottom:16px"><div class="grow"><strong>${esc(profile.company.name)}</strong><p class="hint">${esc(profile.brand?.name||'小都说财税')} · ${esc(profile.brand?.positioning||profile.brand?.motto||'把财税讲明白，让经营少走弯路')}</p></div><button class="btn small" data-action="brand-intro"${state.brandIntroBusy||state.browserExport?' disabled':''}>${icon('script')} 制作品牌介绍 EP000</button></div>`;
}
function brandProfileMarkup(){
  if(companySpace())return companyControls();
  const profile=state.brand_profile;if(!profile?.company?.name)return '';
  const host=state.actors.find(a=>a.id===(profile.brand?.host_actor_id||'xiaodu')),visual=host?.visual_versions?.find(item=>item.id===host.active_visual_version_id),portrait=safeUrl(host?.preview_url||host?.portrait_url),logo='/brand/logo.webp';
  const voice=actorVoicePresets.find(item=>item.voiceId===host?.voice?.voiceId)?.label||host?.voice?.label||'沿用角色已配置音色';
  const platform=profile.publishing?.preferred_platform==='douyin'?'抖音':profile.publishing?.preferred_platform||'发布平台';
  return `<section class="provider-block brand-profile" aria-label="品牌资料"><div class="section-row"><div class="row">${logo?`<span class="brand-logo-tile"><span class="brand-logo-crop"><img src="${esc(logo)}" alt="子都品牌标识"></span></span>`:icon('shield')}<div><h3>${esc(profile.brand?.name||'小都说财税')}</h3><p class="hint">${esc(profile.company.name)}</p></div></div><span class="pill">品牌资料</span></div><div class="row gap16 brand-profile-content">${portrait?`<img src="${esc(portrait)}" alt="小都当前形象参考" style="width:88px;height:112px;object-fit:contain;border:1px solid var(--border-subtle);border-radius:6px;background:var(--bg-canvas)">`:''}<div class="grow"><strong>${esc(profile.brand?.positioning||profile.brand?.motto||'把财税讲明白，让经营少走弯路')}</strong><p class="hint" style="margin-top:6px">主营：${esc((profile.company.services||[]).join(' / '))}</p><p class="hint">形象：${esc(visual?.label||'当前角色资产')} · 新人物待样片确认</p><p class="hint">参考音色：${esc(voice)} · 品牌读音：${esc(profile.brand?.pronunciation?.display||'xiǎo dū')}</p><div class="row wrap" style="margin-top:8px"><span class="pill warn">${esc(platform)} · 待接入发布</span><span class="hint">目前生成与导出素材，未自动发布。</span></div></div></div><div class="row spread wrap" style="margin-top:14px"><span class="hint">品牌介绍会新建独立草稿。导出不加角标。</span><button class="btn small" type="button" data-action="preview-presentation">${icon('play')} 预览视频包装</button><button class="btn small" type="button" data-action="brand-intro"${state.brandIntroBusy||state.browserExport?' disabled':''}>${icon('plus')} 制作品牌介绍 EP000</button></div></section>`;
}
function brandDraftMarkup(){return state.project?.settings?.template_id==='EP000'&&state.project?.script?.mode!=='ai'&&!hasNativeOutput()?'<div class="notice" style="margin-bottom:16px"><strong>EP000 · 启动包品牌草稿</strong><p>这份文字草稿基于公司与品牌资料整理，可先查看对白，再生成视频。</p></div>':'';}
function contentSetupMarkup(p=state.project){
  const type=contentType(p),region=contentRegion(p),profile=state.brand_profile;
  return `<div class="two-col"><div class="field"><label for="contentType">内容类型</label><select id="contentType" data-project-setting="content_type">${Object.entries(contentTypeLabels).map(([id,label])=>`<option value="${id}"${type===id?' selected':''}>${esc(profile?.content_types?.[id]?.label||label)}</option>`).join('')}</select></div><div class="field"><label for="contentRegion">知识适用范围</label><select id="contentRegion" data-project-setting="content_region">${Object.entries(contentRegionLabels).map(([id,label])=>`<option value="${id}"${region===id?' selected':''}>${esc(profile?.regions?.[id]?.label||label)}</option>`).join('')}</select></div></div><p class="hint" style="margin:-4px 0 16px">${type==='knowledge_explainer'?`按${region==='shenzhen'?'深圳当地口径':'全国范围'}组织讲解；在合适的位置交代影响结论的适用条件、主体与时间。具体结论需有已核对的引用资料。`:type==='brand_intro'?'由小都单人介绍公司与服务。使用已确认的品牌资料；可通过上方 EP000 入口创建启动包品牌草稿。':'围绕客户老板和受托的子都顾问展开故事。地区用于限定涉及的知识口径。'}</p>`;
}
function hasDraftContent(p=state.project){return Boolean((p?.scenes||[]).some(s=>String(s.text||'').trim())||[p?.script?.hook,p?.script?.body,p?.script?.cta].some(text=>String(text||'').trim()));}
function needsScriptRewrite(p=state.project){return isBProject(p)&&p?.settings?.script_needs_rewrite===true;}
function creativeInputs(p){return JSON.stringify([String(p?.name||'').trim(),p?.format||'',p?.topic_id||null,String(p?.settings?.production_brief||'').trim(),Number(p?.settings?.planned_duration||30),contentType(p),contentRegion(p),...(isDirectorProject(p)?[p.settings?.opening_strategy||'auto',p.settings?.ending_strategy||'auto',p.settings?.narrative_style||'grounded',JSON.stringify(p.settings?.editorial_brief||{})]:[])]);}
function requireCurrentDraft({manual=false}={}){if(needsScriptRewrite()&&!(manual&&isDirectorProject()))throw new Error(isDirectorProject()?'制作要求已更新，请先完成改稿，并在“剧本确认”中勾选已核对新要求。':'主题或制作要求已更新，请先按新要求生成对白脚本；旧稿与参考配音已保留。');}
function draftUpdateMarkup(){if(isDirectorProject()&&needsScriptRewrite())return `<div class="notice warn" style="margin-bottom:16px" role="status"><strong>请按新的制作要求改稿</strong><p>主题、题材、风格或时长已改变。可以手工修改对白和分镜，也可以让 AI 改写。完成后，在剧本确认中明确勾选已核对新要求，再继续制作。</p><div class="row wrap" style="margin-top:8px"><button class="btn small" data-step="dialogue">${icon('edit')} 手工改稿与审阅</button><button class="btn small" data-action="write-script"${canEditCurrent()&&providerReady('llm')?'':' disabled'}>${icon('script')} AI 按新要求改写</button></div></div>`;return needsScriptRewrite()?`<div class="notice warn" style="margin-bottom:16px" role="status"><strong>旧稿待更新</strong><p>主题、故事方向或制作要求已改变。下方保留上一稿供参考；下一次制作会重新编剧、匹配演员并整理场景，成功后再替换旧稿。</p><button class="btn small" style="margin-top:8px" data-action="write-script"${canEditCurrent()&&providerReady('llm')?'':' disabled'}>${icon('script')} 按新要求更新脚本</button></div>`:'';}
function updateDraftNotice(){const node=$('#draftUpdateNotice');if(node)node.innerHTML=draftUpdateMarkup();if(!activeProduction())$$('[data-action="make-video"]').forEach(button=>{button.innerHTML=icon('spark')+' '+esc(createActionLabel());});}
function rememberCurrentProject(id){try{if(id)localStorage.setItem(scopedKey('xiaodu-current-project'),id);}catch{}}
function rememberedProjectId(){try{const id=localStorage.getItem(scopedKey('xiaodu-current-project'));return typeof id==='string'&&/^[-\w]{1,160}$/.test(id)?id:null;}catch{return null;}}
function castingMode(p=state.project){return p?.settings?.casting_mode==='manual'?'manual':'auto';}
function currentCast(p=state.project){const scenes=knownCast((p?.scenes||[]).flatMap(s=>[s.actor_id,...(s.visible_actor_ids||s.direction?.visible_actor_ids||[])]));if(scenes.length)return scenes;const planned=knownCast(p?.script?.casting?.actor_ids);return planned.length?planned:hasNativeOutput(p)?knownCast(p?.settings?.cast_actor_ids):[];}
function manualCast(p=state.project){const ids=Array.isArray(p?.settings?.cast_actor_ids)?p.settings.cast_actor_ids:currentCast(p);return knownCast(['xiaodu',...ids]);}
function defaultCast(){const ids=currentCast(),fallback=castingMode()==='manual'?manualCast():knownCast(['xiaodu']);return isBProject()&&(!hasNativeOutput()||state.project?.settings?.brand_bookends)?knownCast(['xiaodu',...(ids.length?ids:fallback)]):ids.length?ids:fallback;}
function castingOptions(p=state.project){const casting_mode=contentType(p)==='brand_intro'?'auto':castingMode(p);return {casting_mode,...(casting_mode==='manual'?{actor_ids:manualCast(p)}:{})};}
function setCastingMode(mode,ids){
  if(!canEditCurrent()||contentType()==='brand_intro'||!['auto','manual'].includes(mode))return;
  recordEdit(p=>{p.settings={...p.settings,casting_mode:mode};if(mode==='manual')p.settings.cast_actor_ids=knownCast(['xiaodu',...(ids||manualCast(p))]);},{render:true});
  toast(pickCastingNotice(mode));
}
function pickCastingNotice(mode){return state.project?.scenes?.length?`${mode==='auto'?'AI 自动选角':'手动选角'}将在下次生成脚本时生效，当前对白保留。`:mode==='auto'?'AI 将在生成脚本时按剧情选角。':'已设置手动选角，生成脚本时使用。';}
function castingResultMarkup({showEmpty=false}={}){
  const p=state.project,ids=currentCast(p),casting=p?.script?.casting,planned=knownCast(casting?.actor_ids);
  if(!ids.length)return !showEmpty?'':hasNativeOutput(p)?'<p class="hint">这份历史成片未保存可追溯的参演名单。</p>':castingMode(p)==='manual'?`<div class="casting-pending"><span class="pill">手动预选</span><span>${manualCast(p).map(id=>esc(actor(id)?.name||id)).join('、')} · 生成脚本后显示实际参演名单。</span></div>`:'<div class="casting-pending"><span class="pill">小都 · 固定主角</span><span>配角待剧情匹配，生成脚本后显示实际名单与理由。</span></div>';
  const matched=casting?.source==='llm'&&planned.length===ids.length&&ids.every(id=>planned.includes(id));
  const explained=matched&&!casting.inferred&&casting.mode==='auto';
  const title=hasNativeOutput(p)?'本片实际参演':needsScriptRewrite(p)?'上一稿参演演员':explained?'当前剧本的 AI 选角':p.scenes?.length?'当前对白演员':'当前脚本演员';
  const reasons=new Map((Array.isArray(casting?.reasons)?casting.reasons:[]).filter(item=>item&&typeof item.actor_id==='string').map(item=>[item.actor_id,typeof item.reason==='string'?item.reason:'']));
  return `<section class="casting-result" aria-label="${title}"><div class="row spread"><h3>${title}</h3>${matched&&casting.inferred?'<span class="pill">从生成对白识别</span>':explained?'<span class="pill accent">按剧情匹配</span>':''}</div><div class="casting-result-list">${ids.map(id=>{const a=state.actors.find(a=>a.id===id),snapshot=p.settings?.actor_visual_snapshots?.[id],image=asset(snapshot?.portrait_asset_id)?.url||a.preview_url||a.portrait_url,reason=explained&&reasons.get(id)?reasons.get(id):id==='xiaodu'?'固定主角 · 栏目主持':a.role;return `<article class="casting-person"><img src="${esc(safeUrl(image))}" alt="${esc(a.name)}"><div class="grow"><strong>${esc(a.name)}</strong><p>${esc(String(reason||'按当前对白参演').slice(0,220))}</p></div></article>`;}).join('')}</div></section>`;
}
function castingSetupMarkup(){
  if(contentType()==='brand_intro')return `<section class="casting-setup" aria-label="品牌介绍角色"><div class="row spread"><strong class="row">${icon('users')} 小都单人介绍</strong><span class="pill accent">自动安排</span></div><p class="casting-description">品牌介绍由小都完整讲述，无需手选配角。形象与参考音色沿用角色资料。</p>${currentCast().length?castingResultMarkup({showEmpty:true}):'<div class="casting-pending"><span class="pill">小都 · 唯一参演</span><span>固定人物与声音，完整介绍品牌。</span></div>'}</section>`;
  if(!canEditCurrent())return castingResultMarkup({showEmpty:true});
  const mode=castingMode(),cast=new Set(mode==='manual'?manualCast():knownCast(['xiaodu']));
  return `<section class="casting-setup" aria-label="剧情选角"><div class="row spread"><strong class="row">${icon(mode==='auto'?'spark':'users')}${mode==='auto'?'AI 自动选角':'手动选角'}</strong><span class="pill${mode==='auto'?' accent':''}">${mode==='auto'?'已开启':'自主指定'}</span></div><p class="casting-description">${mode==='auto'?`小都固定主角；AI 根据主题、职业与剧情冲突，从 ${state.actors.length} 位演员中匹配 1–2 位配角。口播可由小都独立完成。`:'小都固定主角，下一次生成脚本将使用下方指定的演员范围。'}</p>${castingResultMarkup({showEmpty:true})}<details class="detail-section casting-override"${mode==='manual'?' open':''}><summary>手动指定角色（可选）</summary><label class="check-item"><input id="manualCasting" name="manual_casting" type="checkbox"${mode==='manual'?' checked':''}><span>启用手动选角</span></label><p class="hint">勾选演员会启用手动选角。取消上方开关可恢复 AI 自动匹配。已有对白保持，下次生成脚本时生效。</p><div class="cast-grid">${state.actors.map(a=>castChoice(a,cast)).join('')}</div></details></section>`;
}

const editorialBriefFields=[
  ['audience_situation','给谁看 · 他此刻的处境','例如：打烊后还在算人工成本的小店主'],
  ['viewer_question','观众会追问什么','一个具体疑问，不用“震惊”替代内容'],
  ['opening_image','第一眼看见什么','一个能直接拍出的动作、物件或关系'],
  ['turn_or_change','中间发生什么变化','人物做了什么，带来什么新的判断或选择'],
  ['payoff','最后交付什么','回应开场的问题，或让前面的细节获得意义'],
  ['production_note','拍摄时要守住什么','地点、角色、关键道具；缺少依据时写明待核实']
];
const storyBeatRoles={hook:'进入故事',setup:'埋下线索',pressure:'推进难处',turn:'发生变化',payoff:'兑现与收束',bridge:'必要衔接'};
function topicEditorialMarkup(topic){
  const brief=topic.editorial_brief||{},rows=[['audience_situation','观众'],['opening_image','首画面'],['payoff','兑现']];
  return rows.some(([key])=>brief[key])?`<div class="topic-pitch">${rows.filter(([key])=>brief[key]).map(([key,label])=>`<div><span>${label}</span><p>${esc(brief[key])}</p></div>`).join('')}</div>`:'';
}
function editorialBriefMarkup(editable,{readOnly=false}={}){
  const brief=state.project.settings?.editorial_brief||{},filled=editorialBriefFields.filter(([key])=>String(brief[key]||'').trim()).length;
  if(readOnly)return filled?`<section class="story-promise" aria-label="本片选题承诺"><div class="row spread wrap"><h3>本片答应观众的事</h3><button class="btn small ghost" data-step="topic">修改选题提案</button></div><dl>${[['viewer_question','观众的问题'],['opening_image','开场画面'],['payoff','结尾兑现']].filter(([key])=>brief[key]).map(([key,label])=>`<div><dt>${label}</dt><dd>${esc(brief[key])}</dd></div>`).join('')}</dl></section>`:'';
  return `<section class="editorial-brief detail-section" aria-label="选题提案"><div class="section-row"><div><h3>这部片子要兑现什么</h3><p class="hint">先把观众、首画面和结尾说具体。这份提案会一起交给编剧，后续改动会提示重新核对剧本。</p></div><span class="pill">${filled} / 6 项已写</span></div><fieldset class="plain-fieldset"${editable?'':' disabled'}><div class="two-col">${editorialBriefFields.map(([key,label,placeholder])=>`<div class="field"><label for="editorialBrief_${key}">${label}</label><textarea id="editorialBrief_${key}" data-editorial-field="${key}" maxlength="600" rows="2" placeholder="${placeholder}">${esc(brief[key]||'')}</textarea></div>`).join('')}</div></fieldset></section>`;
}
function storyLineForScene(item,index){const value=Number(item?.direction?.line);return Number.isInteger(value)&&value>0?value:index+1;}
function storySceneForLine(line){return (state.project.scenes||[]).find((item,index)=>storyLineForScene(item,index)===Number(line));}
function storyBeatSummaryMarkup(beat,index){
  const shot=storySceneForLine(beat.line),excerpt=value=>{const text=String(value||'').trim();return text.length>68?text.slice(0,68)+'…':text;};
  return `<span class="beat-summary-meta"><span class="beat-number">${String(index+1).padStart(2,'0')}</span><strong>${esc(shot?actor(shot.actor_id)?.name||'角色':'待关联对白')}</strong><span class="beat-role">${esc(storyBeatRoles[beat.role]||'待安排')}</span></span><span class="beat-summary-dialogue">${esc(shot?(shot.text||'这句对白尚未填写'):'原关联对白已不在当前稿，请重新关联或移除')}</span><span class="beat-summary-cause"><span>${esc(excerpt(beat.action)||'动作待补')}</span><span class="beat-cause-arrow" aria-label="因此">→</span><span>${esc(excerpt(beat.change)||'变化待补')}</span></span><span class="beat-summary-toggle" aria-hidden="true">${icon('chevron-right')}</span>`;
}
function storyBeatsMarkup(editable,{openIndexes=new Set()}={}){
  const beats=Array.isArray(state.project.script?.story_design?.beats)?state.project.script.story_design.beats:[];
  const scenes=state.project.scenes||[],lines=scenes.map((item,index)=>({line:storyLineForScene(item,index),item,index}));
  return `<section class="story-beats detail-section" aria-label="故事因果节拍"><div class="section-row"><div><h3>每一步为什么发生</h3><p class="hint">先看动作如何带来变化，需要细改时展开对应节拍。导演说明不加入配音。</p></div><button class="btn small" data-action="add-story-beat"${editable&&beats.length<(flexibleDrama()?60:10)?'':' disabled'}>${icon('plus')} 添加节拍</button></div>${beats.length?`<div class="story-beat-list">${beats.map((beat,index)=>{const shot=storySceneForLine(beat.line),orphan=!shot;return `<details class="story-beat" tabindex="-1" data-story-beat="${index}"${orphan||openIndexes.has(index)?' open':''}><summary class="beat-summary">${storyBeatSummaryMarkup(beat,index)}</summary><div class="beat-editor"><div class="row spread wrap beat-editor-toolbar"><span class="hint">${shot?'对白第 '+Number(beat.line)+' 句 · 导演说明':'待重新关联'}</span><div class="row">${shot?`<button class="btn small ghost" data-action="locate-scene" data-id="${esc(shot.id)}">看对应分镜</button>`:''}<button class="icon-btn" data-action="remove-story-beat" data-id="${index}" aria-label="移除节拍 ${index+1}"${editable?'':' disabled'}>${icon('close')}</button></div></div>${shot?`<p class="beat-dialogue"><span>${esc(actor(shot.actor_id)?.name||'角色')}</span>${esc(shot.text||'这句对白尚未填写')}</p>`:`<p class="hint warn">原关联对白第 ${Number(beat.line)||'?'} 句已不在当前稿，请重新关联或移除该节拍。</p>`}<fieldset class="plain-fieldset"${editable?'':' disabled'}><div class="two-col"><div class="field"><label for="beat_${index}_line">关联对白</label><select id="beat_${index}_line" data-beat-field="line" data-id="${index}">${orphan?`<option value="${Number(beat.line)||1}" selected>原对白第 ${Number(beat.line)||1} 句 · 待重新关联</option>`:''}${lines.map(({line,item,index:sceneIndex})=>`<option value="${line}"${Number(beat.line)===line?' selected':''}>${sceneIndex+1} · ${esc(actor(item.actor_id)?.name||'角色')} · ${esc(String(item.text||'空白对白').slice(0,22))}</option>`).join('')}</select></div><div class="field"><label for="beat_${index}_role">这一步的作用</label><select id="beat_${index}_role" data-beat-field="role" data-id="${index}">${Object.entries(storyBeatRoles).map(([value,label])=>`<option value="${value}"${beat.role===value?' selected':''}>${label}</option>`).join('')}</select></div></div><div class="two-col"><div class="field"><label for="beat_${index}_action">可见的动作</label><textarea id="beat_${index}_action" data-beat-field="action" data-id="${index}" maxlength="600" rows="2" placeholder="谁做了什么？让镜头能够拍出来。">${esc(beat.action||'')}</textarea></div><div class="field"><label for="beat_${index}_change">因此发生的变化</label><textarea id="beat_${index}_change" data-beat-field="change" data-id="${index}" maxlength="600" rows="2" placeholder="新信息如何改变判断、关系或行动？">${esc(beat.change||'')}</textarea></div></div><details class="beat-cause"${beat.because?' open':''}><summary>与前一步的因果</summary><div class="field"><label for="beat_${index}_because" class="sr-only">节拍 ${index+1} 的前因</label><textarea id="beat_${index}_because" data-beat-field="because" data-id="${index}" maxlength="600" rows="2" placeholder="因为前面发生了什么，人物才这样行动？">${esc(beat.because||'')}</textarea></div></details></fieldset></div></details>`;}).join('')}</div>`:`<div class="editorial-empty"><p>还没有因果节拍。可以手工添加，或在生成剧本时让 AI 同时提出。</p><p class="hint">已有对白会保留；系统不会把未填写的结构自动当作已经设计完成。</p></div>`}</section>`;
}
function refreshStoryBeatSummary(index){
  const beat=state.project.script?.story_design?.beats?.[index],summary=$('[data-story-beat="'+index+'"] > .beat-summary');if(!beat||!summary)return;summary.innerHTML=storyBeatSummaryMarkup(beat,index);applyIcons(summary);
}
function refreshStoryBeatEditor(index,field,{removedIndex=null}={}){
  const section=$('.story-beats');if(!section)return;
  const openIndexes=new Set($$('[data-story-beat]',section).filter(row=>row.open).map(row=>Number(row.dataset.storyBeat)).filter(value=>value!==removedIndex).map(value=>Number.isInteger(removedIndex)&&value>removedIndex?value-1:value));
  if(Number.isInteger(index)&&field)openIndexes.add(index);
  section.outerHTML=storyBeatsMarkup(canEditCurrent(),{openIndexes});applyIcons();
  if(Number.isInteger(index)&&['line','role','action'].includes(field))$('#beat_'+index+'_'+field)?.focus({preventScroll:true});
}

function editEditorialBrief(key,value){if(!editorialBriefFields.some(([field])=>field===key))return;recordEdit(p=>{p.settings.editorial_brief={...(p.settings.editorial_brief||{}),[key]:String(value).slice(0,600)};localWorkflowStale(['script','storyboard','final']);});}
function editStoryBeat(index,key,value){
  const allowed=['line','role','action','change','because'];if(!allowed.includes(key))return;
  recordEdit(p=>{const beats=p.script?.story_design?.beats;if(!Array.isArray(beats)||!beats[index])return;
    if(key==='line'){value=Number(value);if(!Number.isInteger(value)||value<1||value>60)throw new Error('请选择现有对白的序号。');if(beats.some((beat,i)=>i!==index&&Number(beat.line)===value))throw new Error('这句对白已有节拍，请先调整原节拍。');}
    else if(key==='role'){if(!Object.hasOwn(storyBeatRoles,value))throw new Error('请选择有效的节拍作用。');}
    else value=String(value).slice(0,600);
    beats[index]={...beats[index],[key]:value};localWorkflowStale(['script','storyboard','final']);
  });
  refreshStoryBeatSummary(index);
}
function addStoryBeat(){let addedIndex;recordEdit(p=>{const design=p.script?.story_design||{},beats=Array.isArray(design.beats)?design.beats:[];const limit=flexibleDrama(p)?60:10;if(beats.length>=limit)throw new Error('每份剧本最多安排 '+limit+' 个节拍。');const used=new Set(beats.map(beat=>Number(beat.line))),line=(p.scenes||[]).map(storyLineForScene).find(value=>value<=60&&!used.has(value))||(!p.scenes?.length?Array.from({length:limit},(_,i)=>i+1).find(value=>!used.has(value)):null);if(!line)throw new Error('现有对白都已有关联节拍，可编辑原节拍或先添加对白。');addedIndex=beats.length;p.script={...p.script,story_design:{...design,beats:[...beats,{line,role:'bridge',action:'',change:'',because:''}]}};localWorkflowStale(['script','storyboard','final']);});if(Number.isInteger(addedIndex))refreshStoryBeatEditor(addedIndex,'action');}
function removeStoryBeat(index){recordEdit(p=>{if(!Array.isArray(p.script?.story_design?.beats))return;p.script.story_design={...p.script.story_design,beats:p.script.story_design.beats.filter((_,i)=>i!==index)};localWorkflowStale(['script','storyboard','final']);});refreshStoryBeatEditor(null,null,{removedIndex:index});}

function topicGroups(){
  const active=state.topics.filter(t=>t.status!=='archived').slice().sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')));
  if(!active.length)return {latest:[],older:[]};
  let latest;
  if(active[0].batch_id)latest=active.filter(t=>t.batch_id===active[0].batch_id);
  else{const job=state.jobs.filter(j=>j.kind==='topics'&&j.status==='completed'&&j.result?.topics?.some?.(t=>t.id===active[0].id)).sort((a,b)=>String(b.completed_at||b.created_at||'').localeCompare(String(a.completed_at||a.created_at||'')))[0],ids=new Set(job?.result?.topics?.map(t=>t.id)||[]);latest=ids.size?active.filter(t=>ids.has(t.id)):active.slice(0,6);}
  const ids=new Set(latest.map(t=>t.id));return {latest,older:active.filter(t=>!ids.has(t.id))};
}
function topicCardMarkup(topic,editable){
  const categories={company:'工商与公司治理',partnership:'合伙合作',employment:'拒绝违规委托与止损',contract:'客户沟通与合同',operations:'经营决策',finance:'财税流程'};
  const structures={reversal:'反转',misunderstanding:'误会',choice:'两难选择',deadline:'限时推进',negotiation:'协商冲突',discovery:'线索发现',chain_reaction:'连锁反应',parallel:'双线对照'};
  const hooks={dialogue:'对白开场',action:'动作开场',result_first:'结果先行',object_clue:'物件线索',sudden_change:'突发变故',choice_question:'两难提问',countdown:'倒计时',contradiction:'反差开场'};
  const category=categories[topic.category],details=[structures[topic.story_structure],hooks[topic.hook_type]].filter(Boolean).join(' · ')||topic.format||'剧情故事';
  return `<button class="topic-option ${state.project.topic_id===topic.id?'selected':''}" data-action="use-topic" data-id="${esc(topic.id)}"${editable?'':' disabled'}><div class="grow"><div class="row wrap topic-tags">${category?`<span class="pill">${category}</span>`:''}${topic.content_type&&topic.content_type!=='business_story'?`<span class="pill">${esc(contentTypeLabels[topic.content_type]||topic.content_type)}</span>`:''}${topic.content_region==='shenzhen'?'<span class="pill">深圳</span>':''}<span class="hint">${esc(details)}</span></div><strong>${esc(topic.title)}</strong><p class="topic-conflict">${esc(topic.conflict||topic.angle||topic.audience||'经营场景')}</p>${topicEditorialMarkup(topic)}</div>${icon('plus')}</button>`;
}
function topicSuggestionsMarkup(editable){
  const {latest,older}=topicGroups();if(!latest.length)return '';
  return `<section class="detail-section topic-results" aria-label="选题建议"><div class="row spread"><h3>最新一组选题</h3><span class="pill">${latest.length} 条故事</span></div><div class="topic-suggestions">${latest.map(t=>topicCardMarkup(t,editable)).join('')}</div>${older.length?`<details class="detail-section"><summary>较早选题 · ${older.length} 条</summary><div class="topic-suggestions older-topics">${older.map(t=>topicCardMarkup(t,editable)).join('')}</div></details>`:''}</section>`;
}
// A finished replay is an uploaded film, not a model job. Keep it out of job
// polling, billing, automatic export and the render-only publication flow.
function referenceFilms(p){
  if(!p?.id||p.deleted_at||state.deletedProjectIds.has(p.id))return [];
  return (state.assets||[]).filter(a=>a.reference_project_id===p.id&&a.kind==='video'&&
    /^asset_\w+$/.test(a.id)&&a.url==='/media/uploads/'+a.id+'.mp4')
    .sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')));
}
function currentOutputs(projectId=state.project?.id){
  const p=state.project?.id===projectId?state.project:state.projects.find(row=>row.id===projectId);
  const outputs=state.jobs.filter(j=>j.project_id===projectId&&j.status==='completed'&&safeUrl(j.result?.video_url)&&(j.kind==='render'||j.options?.video_engine==='happywan'));
  const known=new Set(outputs.map(j=>j.result.video_url));
  for(const film of referenceFilms(p)){
    if(known.has(film.url))continue;
    // Before 42.0.1 no revision was saved. Only the original, unedited
    // project can safely claim such a film as the current cut.
    const revision=film.reference_revision??1;
    outputs.push({id:film.id,project_id:projectId,kind:'reference',status:'completed',created_at:film.created_at,
      result:{asset_id:film.id,video_url:film.url,output_revision:revision,stale:revision!==p.revision,
        name:film.name,duration:film.duration,width:film.width,height:film.height,container:'mp4',has_audio:film.has_audio}});
  }
  return outputs.sort((a,b)=>String(b.completed_at||b.updated_at||b.created_at).localeCompare(String(a.completed_at||a.updated_at||a.created_at)));
}
function outputLabel(out,renderLabel='导出成片'){
  return out.kind==='reference'?String(out.result.name||'复拍成片').replace(/\.mp4$/i,''):out.kind==='render'?renderLabel:'HappyWan 原片';
}
function comparisonCuts(p){
  return window.FilmRoom?.cuts(currentOutputs(p.id),state.assets)||[];
}
function filmPosition(p,out,v){
  const at=v&&v.getAttribute('src')===out?.result?.video_url?v.currentTime||0:0;
  const initialMs=Math.floor(at*1000);
  const outputName=out?.result?.name||conversationTitle(p);
  const cut=currentFinalMatches(p,out)&&comparisonCuts(p).find(f=>f.id===out.id);
  const row=cut&&window.FilmRoom.spans(p,[cut],v?.duration||cut.duration||0).find(r=>r.start<=at&&at<r.end);
  return {initialMs,outputName,reviewRange:row?{start:Math.round(row.start*1000),end:Math.round(row.end*1000)}:null};
}
// Carry the precise film through nested tools, even when the editor under
// the library belongs to another project. Never fall back to the latest cut.
function filmActions(p,guard){
  const space=workspaceIdentity(),account=state.current_user?.id,revision=p.revision;
  const live=()=>guard()&&workspaceIdentity()===space&&state.current_user?.id===account&&
    !document.body.hasAttribute('data-space-changed')&&!state.deletedProjectIds.has(p.id)&&
    state.projects.some(row=>row.id===p.id&&!row.deleted_at&&row.revision===revision)&&
    !(state.project?.id===p.id&&(state.dirty||state.saving||state.conflict));
  const find=cut=>live()&&currentOutputs(p.id).find(o=>o.id===cut.id&&o.result?.video_url===cut.url&&currentFinalMatches(p,o));
  return {
    notes(cut){
      const output=find(cut);
      return output?window.XiaoduReviewNotes?.localItems?.({project:p,space,account,output,valid:live})||[]:[];
    },
    open(kind,cut,initialMs,reviewRange,onReviewClose){
      const output=find(cut);
      if(!output)throw Error('这版和当前稿对不上。请打开同一稿的成片再试。');
      const valid=()=>Boolean(find(cut));
      if(kind==='extract')return window.FilmExtract.open({cut,space,valid,initialMs,reviewRange,icon,
        store:({file,label,live,saved})=>{
          const ctx=editVideoContext(live);
          return window.CutLibrary.open({row:{file,name:label,series:cut.name},ctx,pool:ctx.pool(),live:ctx.valid,saved});
        },
        send:file=>openCutSuite({files:[file],valid})});
      const clips=timelineVideos(p),timelineReady=!!clips.length&&clips.every(c=>clipVideoMedia(c)&&!c.stale&&!p.scenes?.find(s=>s.id===c.scene_id)?.media_stale);
      window.XiaoduDeliveryKit.open({project:p,actors:state.actors,assets:state.assets,output,space,account,valid,api,openCutSuite,
        initialMs,reviewRange,onReviewClose,tab:'notes',openReviewCut:kind==='trim',timelineReady});
    }
  };
}
function compareFilms(p,video,selected,guard=()=>true){
  const space=workspaceIdentity(),revision=p.revision;
  const valid=()=>guard()&&workspaceIdentity()===space&&!state.deletedProjectIds.has(p.id)&&
    !document.body.hasAttribute('data-space-changed')&&state.projects.some(row=>row.id===p.id&&row.revision===revision)&&
    !(state.project?.id===p.id&&(state.dirty||state.saving||state.conflict));
  const films=comparisonCuts(p);
  if(!valid()||films.length<2)return toast('请保存修改后重新打开作品，确认两版成片都可用。');
  video?.pause();
  window.FilmRoom.open({project:p,films,selected,at:video?.currentTime||0,api,valid,icon,tools:filmActions(p,valid),
    onReturn:time=>{if(valid()&&video?.isConnected&&Number.isFinite(video.duration))video.currentTime=Math.min(time,video.duration);}});
}
function filmSelector(out){
  const films=currentOutputs();
  const cuts=comparisonCuts(state.project);
  if(!cuts.length)return '';
  const tools=currentFinalMatches(state.project,out)&&cuts.some(c=>c.id===out.id)?
    '<div class="fr-single">'+[['notes','记问题'],['trim','试剪'],['extract','提取片段']].map(([k,label])=>
      '<button class="btn small" type="button" data-action="film-tool" data-movie="'+esc(out.id)+'" data-film-tool="'+k+'" aria-haspopup="dialog">'+label+'</button>').join('')+'</div>':'';
  if(films.length===1)return '<div class="fr-access"><span class="hint">'+esc(outputLabel(out))+'</span>'+tools+'</div>';
  return '<div class="fr-access"><select id="filmVersion" aria-label="切换成片版本">'+films.map(f=>
    '<option value="'+esc(f.id)+'"'+(f.id===out.id?' selected':'')+'>'+esc(outputLabel(f))+
    (f.result.stale?' · 历史版本':'')+' · '+esc(fmtDate(f.created_at))+'</option>').join('')+'</select>'+
    (cuts.length>1?'<button type="button" class="btn" data-action="compare-films" aria-haspopup="dialog">'+icon('layout')+' 两版对比</button>':'')+tools+'</div>';
}
function switchFilmVersion(id){
  if(!currentOutputs().some(f=>f.id===id))return;
  const selector='[data-player-key="final"]',old=$(selector),at=old?.currentTime||0,playing=old&&!old.paused;
  old?.pause();
  state.previewJobId=id;
  refreshChatFragments();
  const video=$(selector);
  if(!video)return;
  const restore=()=>{
    if(!video.isConnected||state.previewJobId!==id)return;
    video.currentTime=Math.min(at,Math.max(0,video.duration-.05));
    if(playing)video.play().catch(()=>{});
  };
  if(video.readyState)restore();else video.addEventListener('loadedmetadata',restore,{once:true});
  $('#filmVersion')?.focus({preventScroll:true});
}
function latestRender(){return currentOutputs().find(j=>j.kind==='render'&&!j.result?.stale)||null;}
function latestPreviewOutput(){return currentOutputs().find(j=>!j.result?.stale)||currentOutputs()[0]||null;}
function currentOutput(){return currentOutputs().find(j=>j.id===state.previewJobId)||latestPreviewOutput();}
function douyinButton(job,size='small'){
  if(job?.kind!=='render'||job.status!=='completed'||!safeUrl(job.result?.video_url))return '';
  return `<button type="button" class="btn ${size}" data-action="douyin-package" data-id="${esc(job.id)}">${icon('download')} 抖音发布包</button>`;
}
function pipelineRenderMatches(job,project=state.project){
  if(!project?.id||!Number.isInteger(Number(project.revision))||job?.kind!=='pipeline'||job.status!=='completed'||job.project_id!==project.id||!awaitingRender(job)||Number(job.result?.output_revision)!==Number(project.revision))return false;
  const clips=(project.clips||[]).filter(c=>c.track==='video'&&c.enabled!==false);
  if(clips.length!==1||!(clips[0].native_audio||clips[0].pipeline_audio==='native_happywan'))return false;
  const clip=clips[0],configuredId=project.settings?.happywan_output_asset_id;
  if(configuredId&&configuredId!==clip.asset_id)return false;
  const mediaUrl=safeUrl(asset(clip.asset_id)?.url),sourceUrl=safeUrl(job.result?.native_video_url||job.result?.video_url);
  return job.result?.asset_id?job.result.asset_id===clip.asset_id&&(!sourceUrl||!mediaUrl||sourceUrl===mediaUrl):Boolean(sourceUrl&&mediaUrl&&sourceUrl===mediaUrl);
}
function pendingPipelineRender(project=state.project){return state.jobs.filter(j=>pipelineRenderMatches(j,project)).sort((a,b)=>String(b.completed_at||b.created_at).localeCompare(String(a.completed_at||a.created_at)))[0]||null;}
function outputSoundLabel(output=currentOutput()){
  if(!output)return '尚未生成视频';
  const sameRevision=Number(output.result?.output_revision??output.project_revision)===Number(state.project?.revision);
  const native=output.options?.video_engine==='happywan'||output.result?.video_engine==='happywan'||output.result?.native_audio===true||(output.kind==='render'&&!output.result?.stale&&sameRevision&&hasNativeOutput());
  return native?'HappyWan 生成原声':'此版本成片声轨';
}
function productionBusyLabel(job){return `${jobNames[job.kind]||'当前任务'} · ${statusNames[job.status]||'执行中'}`;}
function readOnlyMessage(){const active=activeProduction();return !isBProject()?'这是一份历史作品。另存为导演稿后，可沿用原剧本分阶段修改、重做镜头和剪辑。':active?`${productionBusyLabel(active)}，完成后可继续检查或编辑。`:hasNativeOutput()?'这份历史作品已有成片。升级为导演稿会另建草稿，原作品与成片保留。':state.browserExport?'成片正在导出，完成后可继续检查。':'当前操作处理中，完成后可继续检查或编辑。';}
function pauseOtherMedia(current=null){
  const pair=current?.closest?.('#filmRoom .fr-pair');
  $$('audio,video').forEach(media=>{if(media!==current&&!media.paused&&!pair?.contains(media))media.pause();});
}
function pause(){pauseOtherMedia();}
function recordEdit(mutator,{render=false}={}){
  if(!state.project||!canEditCurrent())return;
  const p=state.project,before=JSON.stringify(editable()),inputs=creativeInputs(p),hadDraft=hasDraftContent(),reviewed=reviewedMaterial(p);
  mutator(p);
  if(JSON.stringify(editable())===before)return;
  const changed=inputs!==creativeInputs(p);
  if(hadDraft&&changed)p.settings={...p.settings,script_needs_rewrite:true};
  if(reviewed&&(changed||reviewed!==reviewedMaterial(p))){
    if(p.script)delete p.script.writers_room;
    $('.writers-review')?.remove();
  }
  p.review_status='pending';state.dirty=true;state.changeSeq++;
  if(String(p.name||'').trim())queueSave();
  else{clearTimeout(saveTimer);setSaveState('请填写作品主题','is-saving');}
  if(render)renderEditor();else{updateDraftNotice();refreshDirectorFeedback();}
}
function captureStoryLineBindings(p){
  if(!isDirectorProject(p))return null;
  const beats=p.script?.story_design?.beats;if(!Array.isArray(beats))return [];
  const lines=new Map((p.scenes||[]).map((row,index)=>[storyLineForScene(row,index),row.id]));
  if(beats.some(beat=>!lines.has(Number(beat.line))))throw new Error('还有节拍未关联到当前对白。请先在剧本中重新关联或移除，再调整对白顺序。');
  return beats.map(beat=>({sceneId:lines.get(Number(beat.line)),beat:clone(beat)}));
}
function reindexStoryLines(p,bindings){
  if(!isDirectorProject(p))return 0;
  const lines=new Map();p.scenes.forEach((row,index)=>{lines.set(row.id,index+1);row.direction={...row.direction,line:index+1};});
  if(!Array.isArray(p.script?.story_design?.beats))return 0;
  const next=(bindings||[]).filter(item=>lines.has(item.sceneId)).map(item=>({...item.beat,line:lines.get(item.sceneId)})).sort((a,b)=>a.line-b.line);
  const removed=p.script.story_design.beats.length-next.length;p.script.story_design={...p.script.story_design,beats:next};return removed;
}
function syncScriptFromDialogues(p){if(isDirectorProject(p)){p.script={...p.script,title:p.name,hook:'',body:p.scenes.map(s=>`${actor(s.actor_id)?.name||'角色'}：${s.text}`).join('\n'),cta:'',mode:'manual',scene_directions:p.scenes.map((row,index)=>({line:index+1,actor_id:row.actor_id,...(row.direction||{}),visible_actor_ids:visibleActors(row)}))};delete p.script.casting;p.settings={...p.settings,cast_actor_ids:[...new Set(p.scenes.flatMap(s=>[s.actor_id,...visibleActors(s)]))]};localWorkflowStale(['script','storyboard','final']);return;}p.script={...p.script,title:p.name,hook:'',body:p.scenes.map(s=>`${actor(s.actor_id)?.name||'角色'}：${s.text}`).join('\n'),cta:'',mode:'manual'};delete p.script.casting;delete p.script.scene_directions;p.settings={...p.settings,cast_actor_ids:[...new Set(p.scenes.map(s=>s.actor_id))],auto_caption:false};}
function clearAutomaticDialoguePrompt(scene){
  const previous=actor(scene.actor_id),prefix=`竖屏 9:16，中近景；${previous?.look||''}，保持角色外观。${previous?.performance||''}；`,dialogue=String(scene.text||'').trim(),prompt=String(scene.prompt||'');
  if(!dialogue)return;
  const automatic=prompt.startsWith(prefix)&&prompt.slice(prefix.length).startsWith('场景：'),marker=`台词：${dialogue}`,at=prompt.lastIndexOf(marker);
  if(at<0)return;
  const before=prompt.slice(0,at),after=prompt.slice(at+marker.length);
  if(!automatic){if(/^竖屏 9:16，中近景；[\s\S]*?，保持角色外观。[\s\S]*?；场景：/.test(prompt))return;if(!after.trim())scene.prompt=before.trimEnd();return;}
  // Remove actor and dialogue snapshots together; preserve the whole old
  // template when a trailing section cannot be identified safely.
  if(at<prefix.length||!/[。；;\r\n]$/.test(before))return;
  const noteStart=/^[\s。；;]*(?=(?:导演(?:要求|动作|说明)?|镜头(?:要求|动作|说明)?|画面(?:要求|动作|说明)?|动作|转场|场景|背景)[：:])/.exec(after);
  if(after.trim()&&!noteStart)return;
  const notes=noteStart?after.slice(noteStart[0].length).trim():'';
  scene.prompt=`竖屏 9:16，中近景；${before.slice(prefix.length).trimEnd()}${notes}`;
}
function editDialogue(id,field,value){if(isDirectorProject()){requireCurrentDraft({manual:true});recordEdit(p=>{const s=p.scenes.find(s=>s.id===id);if(!s||s[field]===value)return;s[field]=value;s.caption=s.text;if(field==='actor_id'){s.visible_actor_ids=knownCast([value,...visibleActors(s)]);s.direction={...s.direction,actor_id:value,visible_actor_ids:s.visible_actor_ids};}s.audio_asset_id=null;delete s.reference_audio_asset_id;s.title=`对白 ${String(p.scenes.indexOf(s)+1).padStart(2,'0')} · ${actor(s.actor_id)?.name||'角色'}`;invalidateSceneMedia(p,s);syncScriptFromDialogues(p);});return;}requireCurrentDraft();recordEdit(p=>{const s=p.scenes.find(s=>s.id===id);if(!s||brandRole(s))return;if(s[field]===value)return;if(['text','actor_id'].includes(field)){clearAutomaticDialoguePrompt(s);if(s.direction){delete s.direction;s.prompt='';}}s[field]=value;s.caption=s.text;s.title=`对白 ${String(p.scenes.indexOf(s)+1).padStart(2,'0')} · ${actor(s.actor_id)?.name||'角色'}`;s.audio_asset_id=null;delete s.reference_audio_asset_id;delete s.pipeline_audio;delete s.caption_timing;p.clips=[];syncScriptFromDialogues(p);});}
function conversationTitle(project){return String(project?.conversation_title||project?.name||'未命名对话');}
function sortedConversations(){return state.projects.filter(p=>!p.deleted_at).slice().sort((a,b)=>Number(Boolean(b.pinned_at))-Number(Boolean(a.pinned_at))||(a.pinned_at&&b.pinned_at?String(b.pinned_at).localeCompare(String(a.pinned_at)):0)||String(b.updated_at||'').localeCompare(String(a.updated_at||''))||String(a.id).localeCompare(String(b.id)));}
function companySpace(){return state.current_user?.role==='user';}
function workspaceIdentity(){
  return document.documentElement?.dataset?.spaceId||state.current_user?.id;
}
function scopedKey(key){
  const id=workspaceIdentity();
  return !id||id==='root'?key:key+'@'+id;
}
function companyHost(){
  const id=state.homePresenter||state.space_profile?.presenter_actor_id;
  return state.actors.find(a=>a.id===id)||state.actors.find(a=>a.id==='xiaodu');
}
function companyControls(){
  if(!companySpace())return '';
  const host=companyHost();
  return '<div class="company-tools"><button type="button" data-action="company-profile">'+icon('settings')+
    (state.space_profile?.about?'公司资料':'填写公司资料')+'</button><button type="button" data-view="actors">'+icon('users')+
    '演员与试音</button>'+(host?'<span>口播主讲 · '+esc(actorDisplayName(host))+'</span>':'')+'</div>';
}
function companyActorsOptions(selected){
  return state.actors.map(a=>'<option value="'+esc(a.id)+'"'+(a.id===selected?' selected':'')+'>'+esc(actorDisplayName(a))+' · '+esc(a.voice?.label||a.role)+'</option>').join('');
}
function openCompanyProfile(){
  if(!companySpace())return;
  const p=state.space_profile||{};
  showDialog('公司资料','<form id="companyForm" class="company-form"><strong>'+esc(state.current_user.company)+'</strong>'+
    '<p class="hint">给创作模型做参考。新稿会用到这些资料，之前的作品不变。请勿填写客户隐私和密钥。</p>'+
    '<label>公司做什么<textarea name="about" maxlength="1000" rows="4" placeholder="比如，我们给老房子换门窗，能上门量尺寸。">'+esc(p.about)+'</textarea></label>'+
    '<label>主要拍给谁看<input name="audience" maxlength="300" placeholder="比如，刚拿到房子、准备装修的人" value="'+esc(p.audience)+'"></label>'+
    '<label>想怎么讲<textarea name="style" maxlength="300" rows="2" placeholder="比如，像师傅在现场讲，先给我看一个细节。">'+esc(p.style)+'</textarea></label>'+
    '<label>默认口播主讲<select name="presenter_actor_id">'+companyActorsOptions(p.presenter_actor_id||'xiaodu')+'</select></label></form>',
    '<button type="button" class="btn" data-action="close-dialog">取消</button><button class="btn primary" type="submit" form="companyForm">保存资料</button>',{width:570,iconName:'settings'});
}
function openActorCreate(){
  const pictures=state.assets.filter(a=>a.kind==='image'&&a.origin==='upload');
  showDialog('新增演员','<form class="company-form" id="companyActorForm">'+
    '<p class="hint">上传一张你有权使用的清晰人物图。演员只会保存在当前空间，声音可以稍后再调。</p>'+
    '<label>演员名<input required name="name" maxlength="32" placeholder="台词前显示的名字，如陈师傅"></label>'+
    '<label>角色<input required name="role" maxlength="100" placeholder="比如，修车店的老师傅"></label>'+
    '<label>人物图片<input type="file" name="photo" accept="image/png,image/jpeg,image/webp"'+(pictures.length?'':' required')+'></label>'+
    (pictures.length?'<label>也可以选择已经上传的图片<select name="portrait_asset_id"><option value="">使用上面选的图片</option>'+pictures.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name)+'</option>').join('')+'</select></label>':'')+
    '<label>说话和表演习惯<textarea name="performance" maxlength="500" rows="2" placeholder="说话慢，解释时喜欢拿实物比划。"></textarea></label>'+
    '<label>沿用哪位演员的音色<select name="voice_actor_id">'+companyActorsOptions(companyHost()?.id||'xiaodu')+'</select></label></form>',
    '<button type="button" class="btn" data-action="close-dialog">取消</button><button class="btn primary" type="submit" form="companyActorForm">保存演员</button>',{width:540,iconName:'users'});
}
async function saveCompanyForm(form,fields){
  if(form.dataset.pending)return;
  const save=$('#dialogFooter [type=submit]'),creating=form.id==='companyActorForm';
  form.dataset.pending='1';if(save)save.disabled=true;
  try{
    if(creating){
      const photo=fields.get('photo');
      let portrait=fields.get('portrait_asset_id');
      if(photo?.size){
        if(!/^image\/(?:jpeg|webp|png)$/.test(photo.type)||photo.size>40*1024*1024)throw Error('请选择不超过 40 MB 的 JPG、PNG 或 WebP 图片。');
        if(form.savedFile!==photo){
          const upload=new FormData();
          upload.append('file',photo);upload.append('metadata',JSON.stringify(await CloudExport.inspectMedia(photo)));
          const item=await api('/assets/upload',{method:'POST',body:upload});
          state.assets.unshift(item);form.savedFile=photo;form.savedId=item.id;
        }
        portrait=form.savedId;
      }
      if(!portrait)throw Error('请选择人物图片。');
      const actor=await api('/actors',{method:'POST',data:{name:fields.get('name'),role:fields.get('role'),performance:fields.get('performance'),voice_actor_id:fields.get('voice_actor_id'),portrait_asset_id:portrait}});
      state.actors=[actor,...state.actors.filter(a=>a.id!==actor.id)];
      state.actorSearch='';state.serviceActors=false;
    }else{
      state.space_profile=await api('/space-profile',{method:'PATCH',data:Object.fromEntries(fields)});
      state.homePresenter='';
    }
    if(form.isConnected===false)return;
    state.dialogDirty=false;
    await closeDialog(true);
    if(state.view==='actors')renderActorsPage();
    else if(state.view==='home')refreshHomeFragments();
    toast(creating?'演员已保存，点头像就能选他出演。':'已保存。下一次写稿会参考这些资料。');
  }finally{delete form.dataset.pending;if(save)save.disabled=false;}
}
function filterWorkHistory(){
  const input=$('#workSearch'),label=$('#workSearchLabel'),empty=$('#workSearchEmpty');
  if(!input||!label||!empty)return;
  const terms=workSearchTerms(input.value);
  const projects=new Map(state.projects.filter(p=>!p.deleted_at).map(p=>[p.id,p]));
  label.hidden=!projects.size;
  let matches=0;
  for(const row of $$('#recentConversations [data-history-id]')){
    const p=projects.get(row.dataset.historyId);
    row.hidden=terms.length>0&&(!p||!workMatches(terms,workProjectText(p)));
    if(!row.hidden)matches++;
  }
  empty.hidden=!terms.length||!projects.size||!!matches;
}
function renderHeader(){
  if(window.StudioLayers?.active()){window.XiaoduSpaces?.sync(state.current_user);window.StudioLayers.title();return;}
  const account=$('#privateAccount');
  const theme=$('#studioTheme');
  if(theme){
    const light=document.body.dataset.theme==='light';
    theme.innerHTML=icon(light?'moonlight':'sunlight');
    theme.title=light?'切换深色':'切换浅色';
    theme.setAttribute('aria-label',theme.title);
  }
  const shell=$('.app');if(shell)shell.dataset.studio=state.view;
  window.StudioLook?.apply(lookKey());
  if(account)account.hidden=!state.privateAccount;
  window.XiaoduSpaces?.sync(state.current_user);
  const title=$('#workspaceTitle');if(title){title.textContent=state.view==='home'?'创作中心':state.view==='actors'?'演员与试音':state.view==='settings'?'模型设置':state.view==='create'?'创作工作台':state.view==='works'?'作品管理':state.project?conversationTitle(state.project):'创作空间';title.title=title.textContent;}
  const back=$('#settingsBack');
  if(back){
    const resume=(state.view==='works'?state.worksFromCreate:state.view==='actors'?state.actorsFromCreate:state.settingsFromCreate)&&state.project;
    back.hidden=!['settings','actors','works'].includes(state.view);
    if(back.hidden)delete back.dataset.view;
    else{
      back.dataset.view=resume?'create':'home';
      back.textContent=resume?'← 返回创作':'← 返回首页';
    }
  }
  $$('.nav-item[data-view]').forEach(button=>{const active=button.dataset.view===state.view;button.classList.toggle('active',active);if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');});
  const recent=$('#recentConversations');
  if(recent){
    const html=sortedConversations().map(p=>{const selected=state.view==='create'&&p.id===state.project?.id,name=conversationTitle(p);return `<div class="history-row${selected?' selected':''}${p.pinned_at?' is-pinned':''}" data-history-id="${esc(p.id)}"><button class="recent-conversation${selected?' selected':''}" data-action="open-project" data-id="${esc(p.id)}" title="${esc(name)}"${selected?' aria-current="page"':''}>${icon(p.pinned_at?'pin':'script')}<span>${esc(name)}</span>${p.pinned_at?'<span class="sr-only">已置顶</span>':''}</button><button class="icon-btn history-more" data-action="history-menu" data-id="${esc(p.id)}" aria-label="对话操作：${esc(name)}" aria-haspopup="menu" aria-expanded="${state.historyMenu?.id===p.id}" title="更多操作">${icon('more')}</button></div>`;}).join('')||'<p class="history-empty">聊出第一条作品后，会保存在这里。</p>';
    if(recent._markup!==html){recent.innerHTML=html;recent._markup=html;filterWorkHistory();}
  }
  if(state.historyMenu&&!state.projects.some(p=>p.id===state.historyMenu.id&&!p.deleted_at))closeHistoryMenu({focus:false});
}
function closeHistoryMenu({focus=true}={}){
  const previous=state.historyMenu;state.historyMenu=null;const menu=$('#conversationMenu');if(menu)menu.hidden=true;
  $$('.history-more').forEach(button=>button.setAttribute('aria-expanded','false'));
  if(focus&&previous){const button=$$('.history-more').find(button=>button.dataset.id===previous.id);button?.focus();}
}
function openHistoryMenu(id,{x,y,anchor}={}){
  const project=state.projects.find(item=>item.id===id&&!item.deleted_at);if(!project)return;
  closeChatQuoteMenu();closeHistoryMenu({focus:false});const menu=$('#conversationMenu');if(!menu)return;
  state.historyMenu={id,anchor};menu.innerHTML=`<span class="conversation-menu-title">${esc(conversationTitle(project))}</span><button role="menuitem" data-action="history-pin" data-id="${esc(id)}">${icon('pin')}<span>${project.pinned_at?'取消置顶':'置顶'}</span></button><button role="menuitem" data-action="history-rename" data-id="${esc(id)}">${icon('edit')}<span>修改标题</span></button><button role="menuitem" data-action="project-outcomes" data-id="${esc(id)}">${icon('outcomes')}<span>作品复盘</span></button><div class="conversation-menu-divider"></div><button role="menuitem" class="is-danger" data-action="history-delete" data-id="${esc(id)}">${icon('trash')}<span>删除对话</span></button>`;
  menu.hidden=false;const rect=anchor?.getBoundingClientRect?.(),width=window.innerWidth||1280,height=window.innerHeight||900;
  const measured=menu.getBoundingClientRect?.()||{width:208,height:190};menu.style.left=`${clamp(Number.isFinite(x)?x:rect?.right||20,8,Math.max(8,width-(measured.width||208)-8))}px`;menu.style.top=`${clamp(Number.isFinite(y)?y:rect?.bottom||80,8,Math.max(8,height-(measured.height||190)-8))}px`;
  $$('.history-more').forEach(button=>button.setAttribute('aria-expanded',String(button.dataset.id===id)));menu.querySelector('button')?.focus();
}
function mergeConversationMetadata(receipt){
  const fields=['conversation_title','pinned_at','conversation_version','conversation_updated_at'],id=receipt?.project_id;
  if(!id||!Number.isInteger(receipt.conversation_version))throw new Error('没有收到完整的对话更新结果，请重试。');
  const metadata=Object.fromEntries(fields.map(key=>[key,receipt[key]??null]));
  const apply=p=>p.id===id&&Number(p.conversation_version||0)<=receipt.conversation_version?{...p,...metadata}:p;
  state.projects=state.projects.map(apply);if(state.project?.id===id)Object.assign(state.project,apply(state.project));renderHeader();return receipt;
}
async function updateConversationMetadata(id,patch){
  if(state.historyMetadataBusy.has(id))return;
  const project=state.projects.find(item=>item.id===id&&!item.deleted_at);if(!project)return;
  state.historyMetadataBusy.add(id);
  try{return mergeConversationMetadata(await api(`/projects/${encodeURIComponent(id)}/conversation`,{method:'PATCH',data:{...patch,expected_version:Number(project.conversation_version||0)}}));}
  catch(error){if(error.status===409){try{const current=await api(`/projects/${encodeURIComponent(id)}`);mergeConversationMetadata({project_id:id,...current});}catch{}throw new Error('这条对话刚有更新，已重新载入。请再试一次。');}throw error;}
  finally{state.historyMetadataBusy.delete(id);}
}
async function renameConversation(id,title){
  const clean=String(title??'').trim().replace(/\s+/g,' ');if(!clean||Array.from(clean).length>80)throw new Error('标题请填写 1–80 个字。');
  return updateConversationMetadata(id,{title:clean});
}
async function toggleConversationPin(id){
  const project=state.projects.find(p=>p.id===id&&!p.deleted_at);if(!project)return;
  const pin=!project.pinned_at,result=await updateConversationMetadata(id,{pinned:pin});if(result)toast(pin?'已置顶这条对话':'已取消置顶');return result;
}
function showConversationRename(id){
  const project=state.projects.find(p=>p.id===id&&!p.deleted_at);if(!project)return;
  closeHistoryMenu({focus:false});state.historyRenameId=id;const input=$('#conversationTitleInput');input.value=conversationTitle(project);$('#conversationRenameError').textContent='';$('#conversationRenameDialog').showModal();input.focus();input.select?.();
}
async function deleteConversation(id){
  if(state.projectActionBusy||state.homeSending)return;
  let project=state.projects.find(p=>p.id===id&&!p.deleted_at);if(!project)return;
  const blocked=projectDeleteBlock(id);if(blocked)throw new Error(blocked);
  const draftWarning=state.chatDrafts[id]?.trim()||state.chatReferences[id]?.length||state.chatQuotes[id]?.length?'未发送的文字和引用会被清空，恢复作品时无法找回。':'';
  if(!await confirmAction('删除这条对话？',`「${conversationTitle(project)}」会从历史对话中移除。${draftWarning}${trashExportNotice}`,'删除对话'))return;
  if(state.projectActionBusy)return;state.projectActionBusy=true;
  try{
    if(id===state.project?.id){await saveNow();if(state.conflict||id!==state.project?.id)throw Error('作品已变化，请重新核对后再删除。');project=state.project;}
    const result=await trashConfirmedProject(id,project.revision);
    if(!result?.ok||result.project?.id!==id||!result.project.deleted_at)throw new Error('没有收到完整的删除结果，请刷新后核对。');
    const current=id===state.project?.id;state.dataEpoch++;state.deletedProjectIds.add(id);state.projects=state.projects.filter(p=>p.id!==id);state.deletedProjects=[result.project,...state.deletedProjects.filter(p=>p.id!==id)];
    await forgetProjectTasks(id);state.chatPending=state.chatPending.filter(p=>p.project_id!==id);delete state.chatDrafts[id];delete state.chatReferences[id];delete state.chatTargets[id];delete state.chatQuotes[id];
    for(const [jobId,entry] of state.chatPresentations)if(entry.projectId===id)state.chatPresentations.delete(jobId);
    if(state.homeCreateRequest?.projectId===id)state.homeCreateRequest=null;
    if(current&&state.project?.id===id){stopChatStream();pause();clearTimeout(saveTimer);state.project=null;state.dirty=false;state.conflict=false;state.pageDirty=false;state.previewJobId=null;state.view='home';await boot(result.next_project_id||undefined,{preserveTheme:true});}
    renderEditor();toast('已移入「作品与复盘」里的「已删除」，成片和素材仍保留。');return result;
  }finally{state.projectActionBusy=false;renderHeader();}
}
function handleHistoryMenuKey(e){
  if(state.historyMenu){
    if(e.key==='Escape'||e.key==='Tab'){if(e.key==='Escape')e.preventDefault();closeHistoryMenu();return true;}
    if(['ArrowUp','ArrowDown','Home','End'].includes(e.key)){const items=$$('#conversationMenu [role=menuitem]'),index=items.indexOf(document.activeElement),next=e.key==='Home'?0:e.key==='End'?items.length-1:(index+(e.key==='ArrowUp'?-1:1)+items.length)%items.length;e.preventDefault();items[next]?.focus();return true;}
  }
  if(e.key==='ContextMenu'||e.key==='F10'&&e.shiftKey){const row=e.target.closest?.('[data-history-id]');if(row){e.preventDefault();openHistoryMenu(row.dataset.historyId,{anchor:row.querySelector('.history-more')});return true;}}
  return false;
}
function toggleHistory(open=!state.historyOpen){
  if(!open)closeHistoryMenu({focus:false});
  const wasOpen=state.historyOpen;state.historyOpen=Boolean(open);document.body.classList?.toggle('history-open',state.historyOpen);
  const scrim=$('.history-scrim');if(scrim)scrim.hidden=!state.historyOpen;
  $$('.history-toggle').forEach(button=>button.setAttribute('aria-expanded',String(state.historyOpen)));
  window.StudioLayout?.history(state.historyOpen);
  if(state.historyOpen)$('#workspaceSidebar [data-action="close-history"]')?.focus();else if(wasOpen)$('.topbar .history-toggle')?.focus();
}
async function openStudioComposer({message='',assetId,assetIds=assetId?[assetId]:[]}={}){
  if(!window.StudioLayers)return goHome();
  return window.StudioLayers.open('home',{composer:true,message,assetIds});
}
async function goHome(){
  const layers=window.StudioLayers;
  if(layers?.active()&&!state.dialogView&&layers.parent()==='home')return layers.dismiss();
  if(layers&&(state.dialogView||layers.active())&&state.view!=='home')return openStudioComposer();
  if(state.browserExport){toast('视频正在导出，请等它完成或先取消。');return;}
  if(state.view==='home'&&state.dialogView==='studio-library')return layers?openStudioComposer():closeDialog();
  if(state.view==='home'&&!state.dialogView){toggleHistory(false);return;}
  if(state.homeSending){toast('正在发送这条创作需求，请稍候。');return;}
  await guardUnsavedPage();
  if(state.dialogDirty&&!await confirmAction('关闭未保存的表单？','当前面板中的修改尚未提交。','关闭面板'))return;
  await saveNow();if(state.conflict)throw new Error('请先处理保存冲突。');
  await closeDialog(true);pause();state.advancedEditor=false;state.view='home';toggleHistory(false);renderEditor();
  const scroll=$('#pageScroll');if(scroll)scroll.scrollTop=0;
}
function renderStatus(){
  const error=$('#connectionError');
  if(error)error.hidden=state.connected||!state.project;
}
function renderServiceState(){const el=$('#serviceChips');if(el)el.innerHTML=serviceChips();}
function renderEditor(){
  if(state.view!=='home'&&!window.StudioLayers?.active())discardHomeInspiration();
  if(state.chatQuoteMenu&&state.chatQuoteMenu.projectId!==state.project?.id||state.view!=='create'){closeChatQuoteMenu();state.chatSelectionQuote=null;const quoteButton=$('#chatSelectionAction');if(quoteButton)quoteButton.hidden=true;}if(!state.project&&!['home','settings','actors','works'].includes(state.view))return;if(state.view!=='create'||state.advancedEditor)stopChatStream();rememberJobDetails();renderHeader();renderStatus();document.body.dataset.view=state.view;if(state.view==='home')renderHomePage();else if(state.view==='create')renderCreatePage();else if(state.view==='works')renderWorksPage();else if(state.view==='actors')renderActorsPage();else renderSettingsPage();applyIcons();}
async function boot(projectId,{preserveTheme=false}={}){const theme=document.body.dataset.theme,request=++state.dataEpoch;projectId ||= rememberedProjectId();try{pause();const data=await api(`/bootstrap${projectId?`?project_id=${encodeURIComponent(projectId)}`:''}`);if(request!==state.dataEpoch)return;clearTimeout(saveTimer);Object.assign(state,data);window.CutDrafts?.check();state.settings=data.settings||{};state.capabilities=data.capabilities||data.settings?.capabilities||{};state.dirty=false;state.conflict=false;state.pageDirty=false;state.previewJobId=null;state.connected=true;rememberCurrentProject(state.project?.id);rememberLegacyScriptFollowups();state.step=isDirectorProject()&&hasNativeOutput()?'edit':hasNativeOutput()||currentOutputs().length?'finish':activeProduction()?'generate':needsScriptRewrite()?'topic':state.project?.scenes?.length?'dialogue':'topic';const selectedTheme=(preserveTheme&&theme)||localStorage.getItem(scopedKey('xiaodu-creative-theme'))||'dark';document.body.dataset.theme=selectedTheme;state.jobs.forEach(j=>state.seenJobs.set(j.id,j.status));restoreCreativeFollowups();restoreDramaExport();$('#loadingScreen').hidden=true;$('#errorStrip').hidden=true;setSaveState(state.project?`已保存 · v${state.project.revision||1}`:'准备好，开始创作');renderEditor();checkReplayRoute();return data;}catch(e){if(request!==state.dataEpoch)return;if(e.status===401){showLogin();return;}if(state.project){showError(`载入作品失败：${e.message}。当前作品已保留，请重试。`);renderHeader();return;}$('#loadingScreen').hidden=false;$('#loadError').hidden=false;$('#loadError').textContent=`连接工作区失败：${e.message}`;$('#retryLoadBtn').hidden=false;state.connected=false;renderStatus();}}
async function refreshState(includeProject=true){const epoch=state.dataEpoch,projectId=state.project?.id;const data=await api(`/bootstrap${projectId?'?project_id='+encodeURIComponent(projectId):''}`);if(epoch!==state.dataEpoch||projectId!==state.project?.id)return data;for(const key of ['projects','actors','acting_emotions','series_catalog','industry_catalog','assets','topics','knowledge','jobs','reviews','versions','settings','capabilities','brand_profile','current_user','space_profile','server_media_queue'])if(data[key]!==undefined)state[key]=data[key];if(includeProject&&!state.dirty&&!state.saving){state.project=data.project;if(!state.conflict)setSaveState(state.project?`已保存 · v${state.project.revision}`:'准备好，开始创作');}renderHeader();renderStatus();if(!state.pageDirty&&!state.dialogDirty)renderEditor();return data;}
async function selectProject(id){
  if(!id)return;
  if(id===state.project?.id&&state.view==='create'&&!state.dialogView&&!document.activeElement?.closest?.('dialog[open]:not(.studio-page-layer)')){toggleHistory(false);return;}
  if(state.homeSending){toast('正在发送这条创作需求，请稍候。');return;}
  if(state.browserExport){renderHeader();throw new Error('成片正在导出，请等待完成或先取消。');}
  if(window.StudioLayers)return window.StudioLayers.open('create',{id});
  try{
    await guardUnsavedPage();
    if(state.dialogDirty&&!await confirmAction('切换作品前关闭未保存的表单？','当前面板中的修改尚未提交。','关闭并切换'))return;
    await saveNow();if(state.conflict)throw new Error('请先处理保存冲突。');
    await closeDialog(true);pause();state.advancedEditor=false;state.view='create';
    if(id===state.project?.id)renderEditor();else await boot(id,{preserveTheme:true});
    toggleHistory(false);const scroll=$('#pageScroll');if(scroll)scroll.scrollTop=0;
  }finally{renderHeader();}
}
async function openStage(step,{focus=false}={}){
  const options=isDirectorProject()?directorStages:stages;
  if(!options.some(([id])=>id===step)||state.browserExport)return;
  const request=state.stageNavigation=(state.stageNavigation||0)+1,projectId=state.project?.id;
  await saveNow();
  if(request!==state.stageNavigation||projectId!==state.project?.id)return;
  pause();state.step=step;renderCreatePage();$('#pageScroll').scrollTop=0;
  if(focus)$(`#pageContent [role=tab][data-step="${step}"]`)?.focus();
}
async function guardUnsavedPage(){if(!state.pageDirty)return;if(!(await confirmAction('离开未保存的设置？','当前设置表单尚未保存。','离开')))throw new Error('已保留当前表单，请先保存。');state.pageDirty=false;}
async function openView(view){
  if(view==='home')return goHome();
  if(!['create','works','actors','settings'].includes(view))return;
  if(state.historyOpen)toggleHistory(false);
  if(state.homeSending){toast('正在发送这条创作需求，请稍候。');return;}
  if(state.browserExport){toast('成片正在导出，请等待完成或先取消。');return;}
  if(view===state.view&&!state.dialogView)return;
  if(window.StudioLayers){
    if(view==='create'&&window.StudioLayers.parent()==='create'&&!state.dialogView)return window.StudioLayers.dismiss();
    return window.StudioLayers.open(view);
  }
  await guardUnsavedPage();
  if(state.dialogDirty&&!(await confirmAction('关闭未保存的表单？','当前面板中的修改尚未提交。','关闭面板')))return;
  await saveNow();await closeDialog(true);pause();
  if(view==='actors')state.actorsFromCreate=state.view==='create';
  if(view==='settings')state.settingsFromCreate=state.view==='create';
  if(view==='works'&&state.view!=='works')state.worksFromCreate=state.view==='create';
  state.view=view;renderEditor();$('#pageScroll').scrollTop=0;
  if(view==='settings')void discoverConfiguredProviders();
}
function brandRole(scene){return ['intro','outro'].includes(scene?.brand_role)?scene.brand_role:null;}
function brandBookendsMarkup(){
  if(isDirectorProject())return directorBookendsMarkup();
  const p=state.project;if(!isBProject(p))return '';
  const recorded=p.settings?.brand_bookends===true&&p.scenes?.some(s=>brandRole(s)==='intro')&&p.scenes?.some(s=>brandRole(s)==='outro');
  if(hasNativeOutput(p)&&!recorded)return '<p class="hint brand-history-note">这份历史成片保留原来的开场与结尾；升级为导演稿后，可按题材重新安排开场与收尾。</p>';
  return `<section class="brand-bookends" aria-label="固定片头片尾"><div class="row spread"><strong>${icon('lock')} 固定片头片尾</strong><span class="pill">小都 · ${recorded?'已加入对白':'制作时自动加入'}</span></div><div class="bookend-lines"><div><span class="bookend-tag">开场</span><p>大家好，我是小都。</p><span class="hint">自然入场</span></div><div><span class="bookend-tag">收尾</span><p>关注小都，企业经营不迷路。</p><span class="hint">自然收束</span></div></div><p class="hint">片头片尾计入总时长，预留约 7 秒。正文最多 8 句，完整对白最多 45 秒，以实际配音为准。历史对白保留，导出不加角标。</p></section>`;
}
function sceneDirectionMarkup(scene){
  const direction=scene?.direction;if(!direction||typeof direction!=='object')return '';
  const fields=[['setting','场景'],['action','动作'],['camera','镜头'],['effect_hint','特效要求']].filter(([key])=>typeof direction[key]==='string'&&direction[key].trim());
  if(!fields.length)return '';
  const summary=direction.setting?.trim()||'本句画面安排';
  return `<details class="detail-section dialogue-direction" style="grid-column:2 / -1;margin-top:0;padding-top:8px"><summary>${esc(summary)}</summary>${fields.filter(([key])=>key!=='setting'||!direction.setting?.trim()).map(([key,label])=>`<p class="hint"><strong>${label}：</strong>${esc(direction[key])}</p>`).join('')}</details>`;
}
function durationChoices(project){
  const current=Number(project.settings?.planned_duration),choices=[15,20,25,30,35,40,45];
  if(current>=15&&current<=45&&!choices.includes(current))choices.push(current);
  return choices.sort((a,b)=>a-b);
}
function dialogueBudget(p=state.project){
  const target=Number(p?.settings?.planned_duration||30),budget=Number.isFinite(target)&&target>=15&&target<=45?Math.floor((target-(isDirectorProject(p)?0:7))*3.5):null;
  const fromScenes=Boolean(p?.scenes?.length),text=fromScenes?p.scenes.filter(scene=>!brandRole(scene)).map(scene=>String(scene.text||'')):String(p?.script?.body||'').split(/[\r\n]+/).filter(line=>line.trim()).map(line=>{
    const match=/^([^：:]+)[：:](.*)$/.exec(line.trim());
    return match&&state.actors.some(a=>[a.id,a.name,String(a.name||'').replace(/[（(][^）)]*[）)]/g,'').trim()].includes(match[1].trim()))?match[2]:line;
  });
  const body=text.filter(line=>!['大家好我是小都','关注小都企业经营不迷路'].includes(line.replace(/[\p{P}\s]/gu,''))),characters=body.reduce((count,line)=>count+Array.from(line.replace(/[\p{P}\s]/gu,'')).length,0);
  return {characters,budget,target,segments:body.length,fromScenes,overBudget:budget!==null&&characters>budget};
}
function dialogueBudgetMarkup(){
  if(flexibleDrama()){
    const plan=dramaPlan();
    return plan?dramaSummaryMarkup(plan):'';
  }
  const info=dialogueBudget(),hasBody=info.segments>0;
  if(!hasBody)return '';
  return `<div class="dialogue-budget" style="margin:12px 0"><div class="row wrap"><span class="pill${info.overBudget?' warn':''}">正文 ${info.characters}${info.budget!==null?' / '+info.budget:''} 净字</span><span class="hint">${info.segments} 段正文 · ${isDirectorProject()?'全片故事时长':'固定片头片尾另计'}${info.fromScenes?'':' · 待整理为角色对白'}</span></div><p class="hint" style="margin-top:6px">目标 ${Number.isFinite(info.target)?info.target:30} 秒，净字数不含角色名、标点和空白；实际时长以配音为准。</p>${info.overBudget?`<p class="warning" style="margin-top:6px;font-size:12px">正文超过当前目标的建议预算 ${info.characters-info.budget} 净字。请精简台词或延长目标时长，避免配音挤满故事。</p>`:''}</div>`;
}
function dialogueRowMarkup(s,i,editable){const role=brandRole(s),label=role==='intro'?'固定片头':'固定片尾';return `<div class="dialogue-row${role?' brand-dialogue':''}" data-scene-id="${esc(s.id)}" data-dialogue-scene="${esc(s.id)}">${role?`<div class="dialogue-kind">${icon('lock')}${label}<span>小都 · 固定栏目文案</span></div>`:''}<span class="dialogue-index">${String(i+1).padStart(2,'0')}</span><select data-dialogue-field="actor_id" data-id="${esc(s.id)}" aria-label="第 ${i+1} 句说话角色"${editable&&!role?'':' disabled'}>${state.actors.map(a=>`<option value="${esc(a.id)}"${a.id===s.actor_id?' selected':''}>${esc(a.name)}</option>`).join('')}</select><textarea data-dialogue-field="text" data-id="${esc(s.id)}" aria-label="第 ${i+1} 句对白${role?' · '+label:''}" rows="3"${!editable?' disabled':role?' readonly':''}>${esc(s.text)}</textarea><button class="icon-btn" data-action="remove-dialogue" data-id="${esc(s.id)}" aria-label="删除第 ${i+1} 句对白"${role?' title="固定片头片尾由栏目统一维护"':''}${editable&&!role?'':' disabled'}>${icon(role?'lock':'trash')}</button>${dialogueAudio(s)}${sceneDirectionMarkup(s)}</div>`;}
function pageHeader(title,description,actions=''){return `<div class="page-header"><div class="page-heading"><h1>${esc(title)}</h1><p>${esc(description)}</p></div><div class="row page-actions">${actions}</div></div>`;}

function createActionLabel(){return needsScriptRewrite()?'按新要求重写并制作':state.project?.scenes?.some(s=>s.text?.trim())?'按当前对白生成':'一键制作 B 版';}
function failedDraftTaskMarkup(kinds){
  const seen=new Set(),jobs=currentJobs().filter(j=>kinds.includes(j.kind)).sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')));
  const failed=jobs.find(j=>{if(seen.has(j.kind))return false;seen.add(j.kind);return j.status==='failed';});
  return failed?`<div style="margin-bottom:16px">${jobCard(failed)}</div>`:'';
}
function legacyRenderCreatePage(){rememberJobDetails();const p=state.project,active=activeProduction();const done={topic:Boolean(p.topic_id||p.script?.body),dialogue:Boolean(p.scenes?.length)&&!needsScriptRewrite(p),generate:hasNativeOutput(),finish:Boolean(latestRender())};const actions=!canEditCurrent()&&!active?`<button class="btn primary" data-action="fork-b">${icon('copy')} ${isBProject()?'升级为导演稿':'另存导演稿'}</button>`:`<button class="btn primary" data-action="make-video"${active?' disabled':''}>${icon('spark')} ${active?esc(productionBusyLabel(active)):createActionLabel()}</button>`;const body=state.step==='topic'?renderTopicStep():state.step==='dialogue'?renderDialogueStep():state.step==='generate'?renderGenerateStep():renderFinishStep();$('#pageContent').innerHTML=pageHeader(p.name,'完整对白参考 · 固定人物 · 原生有声视频',actions)+(!canEditCurrent()?`<div class="notice${active?'':' warn'}" style="margin-bottom:18px">${esc(readOnlyMessage())}${active?'<span class="hint"> 请保持页面打开以推进任务。</span>':''}</div>`:'')+brandLaunchMarkup()+brandDraftMarkup()+`<div id="draftUpdateNotice">${draftUpdateMarkup()}</div><div class="stepper" role="tablist" aria-label="创作步骤">${stages.map(([id,name,note],i)=>`<button class="step-tab ${done[id]?'completed':''}" role="tab" aria-selected="${state.step===id}" tabindex="${state.step===id?0:-1}" data-step="${id}"><span class="step-number">${done[id]&&state.step!==id?icon('check'):i+1}</span><span><span class="step-title">${name}</span><span class="step-note">${note}</span></span></button>`).join('')}</div><div class="create-grid"><section class="creation-panel" aria-label="${esc(stages.find(s=>s[0]===state.step)?.[1]||'创作内容')}">${body}</section>${previewMarkup()}</div>`;}
function renderTopicStep(){const p=state.project,editable=canEditCurrent();return `<div class="panel-intro"><h2>从一个经营场景开始</h2><p>写下你想讲的事，点击“一键制作 B 版”即可走完整个流程。</p></div>${failedDraftTaskMarkup(['topics'])}${brandBookendsMarkup()}<form id="topicSetupForm"><fieldset${editable?'':' disabled'} style="border:0;padding:0;margin:0">${contentSetupMarkup(p)}<div class="field"><label for="projectName">作品主题</label><input id="projectName" data-project-field="name" value="${esc(p.name)}" maxlength="160" required placeholder="例如：月底对账，总有一笔退款对不上"></div><div class="field"><label for="productionBrief">故事方向</label><textarea id="productionBrief" data-project-setting="production_brief" rows="3" placeholder="谁遇到了什么麻烦？希望小都讲清楚哪件事？">${esc(p.settings?.production_brief||'')}</textarea></div><div class="two-col"><div class="field"><label for="storyFormat">内容形式</label><select id="storyFormat" data-project-field="format"${contentType(p)==='brand_intro'?' disabled':''}>${['情景剧','短剧','小故事','口播'].map(f=>`<option${p.format===f?' selected':''}>${f}</option>`).join('')}</select></div><div class="field"><label for="plannedDuration">目标时长</label><select id="plannedDuration" data-project-setting="planned_duration">${durationChoices(p).map(n=>`<option value="${n}"${Number(p.settings?.planned_duration||30)===n?' selected':''}>${n} 秒</option>`).join('')}</select></div></div>${castingSetupMarkup()}<div class="two-col"><div class="field"><label for="effectsStyle">特效风格</label><select id="effectsStyle" data-project-setting="effects_style">${[['auto','自动匹配场景'],['subtle','克制专业'],['story','剧情增强'],['off','关闭剧情特效']].map(([v,n])=>`<option value="${v}"${(p.settings?.effects_style||'auto')===v?' selected':''}>${n}</option>`).join('')}</select></div><div class="field"><label for="happywanResolution">生成画质</label><select id="happywanResolution" data-project-setting="happywan_resolution"><option value="720P"${p.settings?.happywan_resolution!=='1080P'?' selected':''}>720P</option><option value="1080P"${p.settings?.happywan_resolution==='1080P'?' selected':''}>1080P</option></select></div></div><details class="detail-section"><summary>特殊剧情与引用资料</summary><div class="field"><label for="storyNotes">剧情要求</label><textarea id="storyNotes" data-project-setting="effects_brief" maxlength="1000" rows="2" placeholder="例如：找到漏记的退款时，给一个克制的发现提示。">${esc(p.settings?.effects_brief||'')}</textarea></div>${sourceChecks()}<button type="button" class="btn small" data-action="sources">${icon('book')} 管理引用资料</button></details><details class="detail-section"><summary>指定选题方向（可选）</summary><div class="field"><label for="topicDirection">选题方向</label><textarea id="topicDirection" rows="2" maxlength="1000" data-project-setting="topic_direction" placeholder="留空时，从财税、工商与企业经营中生成 6 条不同故事；也可指定：新开餐饮店、人事用工、股东合作…">${esc(p.settings?.topic_direction||'')}</textarea><span class="hint">这个方向只用于“帮我想选题”。每次会生成不同冲突、结构和开场的故事。</span></div></details></fieldset><div class="panel-actions"><button type="button" class="btn" data-action="suggest-topics"${editable&&providerReady('llm')&&!activeProduction()?'':' disabled'}>${icon('spark')} 帮我想选题</button><button type="button" class="btn" data-action="write-script"${editable&&providerReady('llm')&&!activeProduction()?'':' disabled'}>${icon('script')} 先生成对白脚本</button></div></form>${topicSuggestionsMarkup(editable)}`;}
function castChoice(a,cast){const fixed=a.id==='xiaodu'&&isBProject();return `<label class="cast-option${fixed?' cast-fixed':''}"${fixed?` title="${isDirectorProject()?'小都是本系列的固定主角':'小都负责固定开场与收尾'}"`:''}><input type="checkbox" name="cast_actor_ids" value="${esc(a.id)}"${cast.has(a.id)?' checked':''}${fixed?' disabled':''}><img src="${esc(safeUrl(a.preview_url||a.portrait_url))}" alt=""><span>${esc(a.name)}</span></label>`;}
function sourceChecks(){return state.knowledge.length?`<div class="stack" style="gap:4px;margin-bottom:12px">${state.knowledge.map(k=>`<label class="check-item"><input type="checkbox" name="source_ids" value="${esc(k.id)}"${(state.project.script?.source_ids||[]).includes(k.id)?' checked':''}><span class="grow">${esc(k.title)}</span>${badge(k.status)}</label>`).join('')}</div>`:'<p class="hint" style="margin-bottom:12px">涉及具体政策、条件或期限时，可添加并引用你核对过的资料。</p>';}
function dialogueReferenceAudio(s){const a=asset(s?.reference_audio_asset_id||s?.audio_asset_id);return a?.kind==='audio'&&safeUrl(a.url)?a:null;}
function dialogueAudio(s){const a=dialogueReferenceAudio(s);return a?.kind==='audio'&&safeUrl(a.url)?`<div class="dialogue-audio"><span class="hint">参考配音</span><audio controls preload="none" src="${esc(safeUrl(a.url))}" aria-label="${esc(actor(s.actor_id)?.name||'角色')}参考配音"></audio></div>`:'';}
function effectsPlanMarkup(){const plan=state.project.settings?.effects_plan;if(!plan)return '<p class="hint">制作时会根据对白与场景安排。人物形象与主要音色保持为基线。</p>';const items=Array.isArray(plan)?plan:plan.scenes||plan.items||[];return items.length?`<p class="hint" style="margin-bottom:10px">场景时间来自剧本估算；生成要求由模型演绎，导出合成在下载成片时应用。</p><div class="stack">${items.map((item,i)=>`<div class="list-card"><strong>${esc(item.title||item.scene_title||`场景 ${i+1}`)}</strong><p class="hint">${esc(item.description||item.summary||item.intent||'按场景需要安排')}</p>${(item.effects||[]).map(e=>`<div class="row wrap" style="margin-top:6px"><span>${esc(typeof e==='string'?e:e.label||e.name||e.type||'场景效果')}</span><span class="pill">${esc(e.delivery==='export'?'导出合成':'生成要求')}</span></div>`).join('')}</div>`).join('')}</div>`:'<p class="hint">本片没有需要添加的额外特效。</p>';}
function soundReviewMarkup({actorId}={}){
  const project=state.project,scenes=Array.isArray(project?.scenes)?project.scenes:[],output=currentOutput();
  const ids=actorId?[actorId]:[...new Set([...scenes.map(scene=>scene.actor_id),...currentCast()].filter(Boolean))];
  const historical=output&&(output.result?.stale||Number.isFinite(Number(output.result?.output_revision))&&Number(output.result.output_revision)!==Number(project?.revision));
  const groups=ids.map(id=>{
    const a=actor(id),name=a?.name||'历史角色',sampleUrl=safeUrl(a?.sample_url),lines=scenes.map((scene,index)=>({scene,index,audio:dialogueReferenceAudio(scene)})).filter(item=>item.scene.actor_id===id);
    const references=lines.map(({scene,index,audio})=>{
      const profile=audio?.voice_profile,savedSpeed=profile?.voice_settings?.speed??profile?.speed,recordedSpeed=Number(savedSpeed),metadata=savedSpeed!=null&&Number.isFinite(recordedSpeed)?`生成时记录语速 ${recordedSpeed}×`:'';
      return `<div class="sound-line"><p><span class="mono muted">${String(index+1).padStart(2,'0')}</span> ${esc(audio?.text||scene.text||'未记录对白文字')}</p>${audio?`<audio controls preload="none" src="${esc(safeUrl(audio.url))}" aria-label="${esc(name)}第 ${index+1} 句实际参考配音"></audio>${metadata?`<p class="hint">${esc(metadata)}</p>`:''}`:'<p class="hint">本句未保存可用参考音频。</p>'}</div>`;
    }).join('');
    return `<section class="sound-actor"><h4>${esc(name)}</h4><div class="sound-sources"><div class="sound-source"><p class="sound-source-label">资产包原始样音</p>${sampleUrl?`<audio controls preload="none" src="${esc(sampleUrl)}" aria-label="${esc(name)}资产包原始样音"></audio>${a?.sample?.text?`<p class="hint">${esc(a.sample.text)}</p>`:''}`:'<p class="hint">没有随包原始样音。</p>'}</div><div class="sound-source"><p class="sound-source-label">本片实际对白参考</p><div class="sound-lines">${references||'<p class="hint">当前项目没有此角色的对白参考音频。</p>'}</div></div></div></section>`;
  }).join('');
  return `<details class="detail-section sound-review"><summary>声音核对${ids.length?` <span class="hint">· ${ids.length} 位角色</span>`:''}</summary><p class="hint">资产包样音可能与修改后的参考参数不同。以下对白音频来自当前项目保存的素材，不代表 HappyWan 已采用相同声线。</p><p class="hint sound-project">${esc(project?.name||'当前项目')} · v${esc(project?.revision||'—')}${historical?' · 正在预览历史结果，可能与下方当前项目参考不同。':''}</p>${groups||'<p class="hint">当前项目未保存可追溯的角色对白参考。</p>'}<div class="sound-output"><span class="hint">成片声轨：${esc(outputSoundLabel(output))}。${output&&!actorId?'使用右侧视频播放器对照试听。':''}</span>${output&&actorId?`<button class="btn small" data-action="watch-render" data-id="${esc(output.id)}">${icon('play')} 打开成片对照</button>`:''}</div></details>`;
}
function renderDialogueStep(){const p=state.project,editable=canEditCurrent()&&!needsScriptRewrite(),hasScenes=p.scenes?.length;return `<div class="panel-intro"><h2>每句话，都知道谁来说</h2><p>编辑对白会同步更新剧本。配音作为 HappyWan 的完整对白参考。</p></div>${failedDraftTaskMarkup(['script','storyboard'])}${brandBookendsMarkup()}${castingResultMarkup()}${dialogueBudgetMarkup()}${hasScenes?`<div class="dialogue-list">${p.scenes.map((s,i)=>dialogueRowMarkup(s,i,editable)).join('')}</div><div class="panel-actions"><button class="btn small" data-action="add-dialogue"${editable?'':' disabled'}>${icon('plus')} 添加一句对白</button><div class="row"><span class="hint">${p.scenes.length} 段对白 · 含固定首尾</span><button class="btn" data-action="prepare-voice"${editable&&providerReady('tts')?'':' disabled'}>${icon('audio')} 准备 / 更新参考配音</button></div></div>`:`<div class="field"><label for="scriptText">对白脚本</label><textarea id="scriptText" rows="10" data-script-raw${editable?'':' disabled'} placeholder="店主：月底流水总差一笔。\n小都：把订单、退款记录和结算单一起核对。">${esc([p.script?.hook,p.script?.body,p.script?.cta].filter(Boolean).join('\n'))}</textarea><span class="hint">按“角色名：台词”分行填写。</span></div><div class="row wrap"><button class="btn" data-action="write-script"${editable&&providerReady('llm')?'':' disabled'}>${icon('spark')} AI 生成对白</button><button class="btn primary" data-action="split-dialogue"${editable?'':' disabled'}>${icon('list')} 整理为角色对白</button></div>`}<details class="detail-section"><summary>引用资料与剧情要求</summary><fieldset${editable?'':' disabled'} style="border:0;padding:0;margin:0">${sourceChecks()}<div class="field"><label for="dialogueNotes">剧情要求</label><textarea id="dialogueNotes" rows="2" data-project-setting="effects_brief" maxlength="1000">${esc(p.settings?.effects_brief||'')}</textarea></div></fieldset><button class="btn small" data-action="sources">${icon('book')} 管理引用资料</button></details><details class="detail-section"><summary>本片特效安排</summary>${effectsPlanMarkup()}</details><div class="panel-actions"><span class="hint">原生对白生成后，需核对台词、音色与嘴型。</span><button class="btn" data-step="generate">查看制作设置</button></div>`;}
function serviceChips(){return [['llm','脚本'],['tts','参考配音'],['happywan','HappyWan']].map(([key,title])=>`<span class="pill ${providerReady(key)?'good':'warn'}">${icon(providerReady(key)?'check':'info')}${title} · ${providerConnectionLabel(key)}</span>`).join('');}
function renderGenerateStep(){const p=state.project,active=activeProduction(),latest=currentJobs().find(j=>['pipeline','video','voice'].includes(j.kind));return `<div class="panel-intro"><h2>把对白变成一段有声故事</h2><p>已确定使用完整对白参考。人物、参考配音和视频按顺序制作。</p></div>${brandBookendsMarkup()}<div class="steps-summary"><span>${icon('users')} ${currentCast().length?currentCast().map(id=>esc(actor(id)?.name||id)).join('、'):contentType(p)==='brand_intro'?'小都单人主讲':castingMode()==='auto'?'小都固定 · 配角由 AI 匹配':manualCast().map(id=>esc(actor(id)?.name||id)).join('、')}</span><span class="mono">${Number(p.settings?.planned_duration||30)}s</span><span>${esc(p.settings?.happywan_resolution||'720P')} · 9:16</span></div>${castingResultMarkup()}<div id="serviceChips" class="service-chips">${serviceChips()}</div>${!['llm','tts','happywan'].every(providerReady)?`<div class="notice warn">模型连接尚未齐备。<button class="btn small ghost" data-view="settings">前往设置</button></div>`:''}<div class="notice">配音会逐句准备并作为参考送入 HappyWan。成片使用 HappyWan 生成原声，声线可能被重新演绎，请对照参考配音验收。字幕时间是估算草稿，默认不烧录。<br><span class="hint">制作与导出时请保持工作台打开；离开后可回来继续。</span></div>${latest?`<div style="margin-top:18px" id="currentTask">${jobCard(latest)}</div>`:''}<details class="detail-section"><summary>本片特效安排</summary>${effectsPlanMarkup()}</details><div class="panel-actions"><span class="hint">生成会使用已配置模型的额度。</span><button class="btn primary" data-action="make-video"${canEditCurrent()&&!active?'':' disabled'}>${icon('spark')} ${active?esc(productionBusyLabel(active)):createActionLabel()}</button></div>`;}
function renderFinishStep(){const output=currentOutput(),p=state.project,pending=pendingPipelineRender(),waiting=output&&pending?.id===output.id,documents=currentJobs().find(j=>j.kind==='package'&&j.status==='completed'&&j.result?.downloads?.length);return `<div class="panel-intro"><h2>${output?waiting?'原片已生成，等待最终导出':'成片已就绪':'等待你的第一条成片'}</h2><p>${output?'直接播放右侧视频，检查对白、音色、嘴型与人物细节。':'完成制作后，原片和导出结果会保存在这里。'}</p></div>${output?`<div class="row wrap" style="margin-bottom:18px">${badge(p.review_status||'pending')}<span class="pill">当前项目 v${p.revision}</span><span class="pill">${esc(outputLabel(output,'工作台导出'))}</span></div>${castingResultMarkup()}<div class="checklist"><div class="row">${icon('audio')}<span>成片声轨：${esc(outputSoundLabel(output))}。</span></div><div class="row">${icon('info')}<span>请对照样音与本片参考配音，核对声线、台词与嘴型。</span></div><div class="row">${icon('script')}<span class="muted">字幕草稿按剧本估算，校准后再使用。</span></div></div>${soundReviewMarkup()}<div class="row wrap"><button class="btn" data-action="review">${icon('shield')} 检查与审核</button><button class="btn primary" data-action="export">${icon('download')} ${pending?'继续导出成片':'导出 MP4'}</button><a class="btn" href="${esc(safeUrl(output.result.video_url))}" download>${icon('download')} 下载${['render','reference'].includes(output.kind)?'成片':'原片'}</a>${douyinButton(output,'primary')}</div><div class="detail-section"><div class="row spread"><h3>工程与文字资料</h3><button class="btn small" data-action="package">生成资料包</button></div><p class="hint" style="margin:8px 0">包含工程、脚本与待校准字幕；视频单独下载。</p>${documents?downloadLinks(documents):''}</div><div class="panel-actions"><span class="hint">修改对白会另存作品，保留当前成片。</span><button class="btn" data-action="fork-b">${icon('copy')} 另做一版</button></div>`:empty('还没有生成视频','从主题开始，或用已确定的对白制作第一版。','go-generate','前往制作')}`;}
function legacyPreviewMarkup(){const out=currentOutput(),a=actor(defaultCast()[0]),outputs=currentOutputs();return `<aside class="preview-column" aria-label="视频预览"><div class="section-row"><h3>成片预览</h3><span class="pill">9:16</span></div><div class="preview-frame">${out?`<video id="renderVideo" src="${esc(safeUrl(out.result.video_url))}" controls playsinline preload="metadata" aria-label="${esc(state.project.name)}成片预览"></video>`:`<div class="preview-placeholder">${a?`<img src="${esc(safeUrl(a.portrait_url||a.preview_url))}" alt="${esc(a.name)}人物参考图">`:icon('video')}<strong>故事准备就绪后，画面会动起来</strong><p>当前仅为人物参考图。真实视频生成后在这里播放。</p></div>`}</div><div class="preview-foot"><span>${out?esc(outputLabel(out,'已导出成片')):'人物参考'}</span><span class="preview-version">${out?fmtDate(out.completed_at||out.created_at):'完整对白参考'}</span></div>${out?`<p class="hint preview-sound">声轨：${esc(outputSoundLabel(out))}</p>`:''}${outputs.length>1?`<label class="sr-only" for="previewOutputSelect">切换成片版本</label><select id="previewOutputSelect" class="preview-select">${outputs.map(j=>`<option value="${esc(j.id)}"${j.id===out?.id?' selected':''}>${esc(outputLabel(j))} · ${fmtDate(j.created_at)}${j.result?.stale?' · 历史版本':''}</option>`).join('')}</select>`:''}${out?.result?.stale?'<p class="hint warning" style="margin-top:8px">这是历史版本结果，与当前剧本可能不同。</p>':''}</aside>`;}
function downloadLinks(job){return (job.result?.downloads||[]).filter(d=>safeUrl(d.url)).map(d=>`<a class="btn small" href="${esc(safeUrl(d.url))}" download>${icon('download')} ${esc(d.name)}</a>`).join('');}
// Keep task disclosures stable while status polling refreshes their contents.
function rememberJobDetails(root=document){$$('details[data-job-detail]',root).forEach(detail=>{const jobId=detail.closest('[data-job-id]')?.dataset.jobId;if(jobId)state.jobDetailsOpen.set(JSON.stringify([jobId,detail.dataset.jobDetail]),detail.open);});}
function jobDetailAttributes(jobId,type,initialOpen=false){const key=JSON.stringify([jobId,type]),open=state.jobDetailsOpen.has(key)?state.jobDetailsOpen.get(key):initialOpen;return ` data-job-detail="${type}"${open?' open=""':''}`;}
function jobCard(j,display={}){const waiting=awaitingRender(j),localError=j.server_managed!==true&&state.advanceErrors.get(j.id),conflict=jobRevisionConflict(j),progress=waiting?94:clamp(j.progress||0,0,100),busy=state.jobActionBusy.has(j.id),recovery=jobRecoveryMarkup(j);const steps=(j.steps||[]).map((s,i)=>`<li class="pipeline-step ${esc(s.status||'pending')}"><span class="step-state">${s.status==='completed'?icon('check'):i+1}</span><div class="grow"><strong>${esc(s.label||jobNames[s.kind]||'制作步骤')}</strong>${s.message?`<p class="hint">${esc(s.status==='running'&&mediaProgress(j)?mediaProgress(j):legacyShortVoice(s.message)?(j.voice_padding==='ready'?'已补足句尾停顿':'已保存短句配音'):s.message)}</p>`:''}</div><span class="hint">${(s.status||'pending')==='pending'?'待执行':esc(statusNames[s.status]||s.status)}</span></li>`).join('');return `<article class="list-card" data-job-id="${esc(j.id)}">${display.workName?`<div class="hint" style="margin-bottom:8px;overflow-wrap:anywhere">作品 · ${esc(display.workName)}</div>`:''}<div class="row spread wrap"><div class="job-title">${icon(j.kind==='render'?'download':'spark')}<strong>${esc(jobNames[j.kind]||'历史任务')}</strong>${waiting?'<span class="pill warn">等待导出</span>':badge(j.status)}</div><span class="hint">${fmtDate(j.created_at)}</span></div><div class="row spread" style="margin-top:10px"><span class="hint">${esc(localError||mediaProgress(j)||j.message||'等待制作')}</span><span class="mono small">${progress}%</span></div><div class="progress" role="progressbar" aria-label="任务进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}"><span style="width:${progress}%"></span></div>${steps?`<details class="history-summary"${jobDetailAttributes(j.id,'steps',['running','queued'].includes(j.status))}><summary>查看制作步骤</summary><ol class="pipeline-steps" role="list">${steps}</ol></details>`:''}${recovery||(j.error?`<p class="job-error" role="alert">${esc(j.error)}</p>`:'')}${conflict&&!recovery?'<div class="notice warn">项目已被修改。已生成内容仍保留，可另存工程继续，避免覆盖新版本。</div>':''}${j.result?.stale?'<p class="hint warning">此结果对应历史版本。</p>':''}<div class="row wrap" style="margin-top:12px">${localError?`<button class="btn small" data-action="resume-job" data-id="${esc(j.id)}">继续推进</button>`:''}${['queued','running'].includes(j.status)||waiting?`<button class="btn small" data-action="cancel-job" data-id="${esc(j.id)}"${busy?' disabled':''}>${waiting?'停止自动导出':'停止制作'}</button>`:''}${!recovery&&['failed','cancelled'].includes(j.status)&&j.kind!=='publish'?`<button class="btn small" data-action="${conflict?'fork-job':'retry-job'}" data-id="${esc(j.id)}"${busy?' disabled':''}>${conflict?'另存工程继续':'从可恢复步骤重试'}</button>`:''}${waiting?`<button class="btn primary small" data-action="continue-render" data-id="${esc(j.id)}">继续导出成片</button>`:''}${safeUrl(j.result?.video_url)?`<button class="btn small" data-action="watch-render" data-id="${esc(j.id)}">${icon('play')} 预览成片</button><a class="btn small" href="${esc(safeUrl(j.result.video_url))}" download>${icon('download')} 下载视频</a>${douyinButton(j)}`:''}${j.project_id!==state.project?.id?`<button class="btn small" data-action="open-project" data-id="${esc(j.project_id)}">打开作品</button>`:''}</div>${j.result?.downloads?.length?`<div class="job-output">${downloadLinks(j)}</div>`:''}<details class="history-summary"${jobDetailAttributes(j.id,'record')}><summary>任务记录</summary><p class="mono hint">${esc(j.id)}</p>${j.kind==='render'?`<p class="hint">${esc(browserEncodingLabel(j.result))}</p>`:''}</details></article>`;}
function renderJobsDialog(){if(state.dialogView==='browser-export')return;if(window.StudioLayers&&state.view!=='works')return openView('works').then(()=>{if(state.view==='works'){state.worksFilter='tasks';renderWorksPage();}});state.view='works';state.worksFilter='tasks';renderEditor();}
const trashExportNotice='如有等待中的自动导出，将一并停止。已保存的原片、成片和素材会保留。';
function projectDeleteBlock(projectId){
  if(state.browserExport?.project_id===projectId)return '此作品正在导出，完成或取消导出后再删除。';
  if(state.autoExportStarting)return '正在准备成片导出，请稍候再删除。';
  if(state.jobs.some(j=>j.project_id===projectId&&['queued','running'].includes(j.status)))return '此作品有任务正在制作，完成或停止任务后再删除。';
  return '';
}
function trashConfirmedProject(id,revision){
  const blocked=projectDeleteBlock(id);if(blocked)throw new Error(blocked);
  return api(`/projects/${encodeURIComponent(id)}`,{method:'DELETE',data:{expected_revision:revision,stop_pending_exports:true}});
}
async function loadDeletedProjects({force=false}={}){
  if(state.deletedProjectsLoading||state.deletedProjectsLoaded&&!force)return;
  state.deletedProjectsLoading=true;state.deletedProjectsError='';const epoch=state.dataEpoch;if(state.view==='works')renderWorksPage();
  try{const rows=await api('/projects?scope=deleted');if(epoch!==state.dataEpoch)return;if(!Array.isArray(rows))throw new Error('已删除作品列表返回不完整。');state.deletedProjects=rows.filter(p=>p.deleted_at);state.deletedProjectsLoaded=true;state.deletedProjects.forEach(p=>state.deletedProjectIds.add(p.id));}
  catch(error){state.deletedProjectsError=error.message;throw error;}
  finally{state.deletedProjectsLoading=false;if(state.view==='works')renderWorksPage();}
}
async function forgetProjectTasks(projectId){
  window.DraftRescue?.clear(projectId);window.WorkPlaces?.forget(projectId);
  const ids=new Set(state.jobs.filter(j=>j.project_id===projectId).map(j=>j.id)),closing=[];
  if(rememberedProjectId()===projectId)try{localStorage.removeItem(scopedKey('xiaodu-current-project'));}catch{}
  for(const id of ids){state.creativeFollowups.delete(id);delete state.creativeFollowupErrors[id];}
  persistCreativeFollowups();
  for(const id of ids){state.autoExportJobs.delete(id);forgetSimpleExport(id);state.advanceErrors.delete(id);state.advanceLast.delete(id);state.seenJobs.delete(id);state.jobDetailsOpen.delete(id);state.scriptFollowups?.delete(id);const context=state.pipelineAudio.get(id);if(context&&context.state!=='closed')closing.push(context.close());state.pipelineAudio.delete(id);}
  for(const [signature] of state.jobRequests){try{if(JSON.parse(signature).project===projectId)state.jobRequests.delete(signature);}catch{}}
  state.jobs=state.jobs.filter(j=>j.project_id!==projectId);
  if(state.lastBrowserExport?.project_id===projectId)state.lastBrowserExport=null;
  await Promise.allSettled(closing);
}
async function deleteProject(id){
  if(state.projectActionBusy)return;
  let p=state.projects.find(p=>p.id===id);if(!p||p.deleted_at)return;
  const blocked=projectDeleteBlock(id);if(blocked)throw new Error(blocked);
  state.projectActionBusy=true;
  try{
    if(id===state.project?.id){await saveNow();if(state.conflict||id!==state.project?.id)throw Error('作品已变化，请重新核对后再删除。');p=state.project;}
    if(!(await confirmAction('删除这份作品？',`「${conversationTitle(p)}」将移入“已删除”，可随时恢复。${window.DraftRescue?.peek(id)?'该作品暂存的输入记录也会清除。':''}${trashExportNotice}`,'删除作品')))return;
    const result=await trashConfirmedProject(id,p.revision);
    if(!result?.ok||result.project?.id!==id||!result.project?.deleted_at)throw new Error('删除回执不完整，请刷新作品列表核对。');
    state.dataEpoch++;state.deletedProjectIds.add(id);state.projects=state.projects.filter(p=>p.id!==id);
    state.deletedProjects=[result.project,...state.deletedProjects.filter(p=>p.id!==id)];
    await forgetProjectTasks(id);
    const current=id===state.project?.id;
    if(current){pause();clearTimeout(saveTimer);state.project=null;state.dirty=false;state.conflict=false;state.pageDirty=false;state.previewJobId=null;state.bForkRequest=null;await boot(result.next_project_id||undefined,{preserveTheme:true});}
    else await refreshState(false);
    state.view=state.project?'works':'home';renderEditor();toast('作品已移入“已删除”，可在作品页恢复。');
  }finally{state.projectActionBusy=false;if(state.view==='works'&&state.project)renderWorksPage();}
}
async function restoreProject(id){
  if(state.projectActionBusy)return;
  const p=state.deletedProjects.find(p=>p.id===id);if(!p)return;
  const space=workspaceIdentity(),epoch=state.dataEpoch,view=state.view,filter=state.worksFilter,query=state.worksSearch;
  state.projectActionBusy=true;
  try{
    const restored=await api('/projects/'+encodeURIComponent(id)+'/restore',{method:'POST',data:{expected_revision:p.revision}});
    if(restored?.id!==id||restored.deleted_at)throw new Error('恢复回执不完整，请刷新作品列表核对。');
    if(space!==workspaceIdentity()||document.body.hasAttribute?.('data-space-changed'))return;
    state.deletedProjectIds.delete(id);
    state.deletedProjects=state.deletedProjects.filter(p=>p.id!==id);
    if(!state.projects.some(p=>p.id===id))state.projects.unshift(restored);
    // Don't interrupt a newer project load or replace a form opened during the request.
    if(epoch===state.dataEpoch&&state.view===view&&state.worksFilter===filter&&state.worksSearch===query&&!state.dialogView){
      const expected=++state.dataEpoch;
      state.worksFilter='all';state.worksSearch='';state.workList=null;
      await refreshState(!state.project);
      if(expected===state.dataEpoch&&view===state.view&&!state.dialogView&&state.worksFilter==='all'&&!state.worksSearch){
        state.view='works';renderEditor();
      }
    }else renderHeader();
    if(space===workspaceIdentity())toast('已恢复「'+conversationTitle(restored)+'」，原有成片可继续查看。');
  }finally{state.projectActionBusy=false;if(state.view==='works')renderWorksPage();}
}
function workCard(p,{deleted=false}={}){
  const title=conversationTitle(p);
  if(deleted)return `<article class="project-card deleted-project"><div class="row spread"><span class="pill">已删除</span><span class="hint">可恢复</span></div><h3>${esc(title)}</h3><p class="hint">${esc(p.format)} · v${p.revision}</p><p class="hint">删除于 ${fmtDate(p.deleted_at)}</p><div class="card-actions"><button class="btn small" data-action="restore-project" data-id="${esc(p.id)}" aria-label="恢复作品：${esc(title)}"${state.projectActionBusy?' disabled':''}>${icon('undo')} 恢复作品</button><span class="spacer"></span><span class="hint">成片与素材保留</span></div></article>`;
  const outputs=currentOutputs(p.id),unsaved=state.project?.id===p.id&&(state.dirty||state.saving||state.conflict);
  const latest=!unsaved&&outputs.find(out=>currentFinalMatches(p,out)),previous=!latest&&outputs.length>0;
  const inProgress=state.jobs.find(j=>j.project_id===p.id&&['queued','running'].includes(j.status)),blocked=projectDeleteBlock(p.id);
  return `<article class="project-card ${p.id===state.project?.id?'current':''}"><button class="creative-work-cover" data-action="open-project" data-id="${esc(p.id)}" aria-label="打开${esc(title)}">${latest?.result?.video_url?`<video muted playsinline preload="metadata" src="${esc(safeUrl(latest.result.video_url))}"></video>`:`<img src="${esc(creativeProjectImage(p))}" alt="人物参考" loading="lazy">`}<span class="work-cover-label">${icon(latest?'play':'script')}${latest?'当前成片':previous?'仅有旧版':p.scenes?.length?'已有分镜':'文案草稿'}</span></button><div class="row spread"><span class="pill${isBProject(p)?' accent':''}">${isDirectorProject(p)?'短视频':isBProject(p)?'有声视频':'历史作品'}</span><div class="row">${inProgress?badge(inProgress.status):badge(p.review_status||'pending')}<button class="icon-btn delete-work" data-action="delete-project" data-id="${esc(p.id)}" aria-label="删除作品：${esc(title)}" title="${esc(blocked||'删除作品，可恢复')}"${blocked||state.projectActionBusy?' disabled':''}>${icon('trash')}</button></div></div><h3>${esc(title)}</h3><p class="hint">${esc(p.format)} · v${p.revision} · ${fmtDate(p.updated_at||p.created_at)}</p>${blocked?`<p class="hint deletion-block">${esc(blocked)}</p>`:''}<div class="series-actions">${seriesActions(p)}</div><div class="card-actions"><button class="btn small" data-action="open-project" data-id="${esc(p.id)}">${latest?'查看作品':'继续创作'}</button>${latest?`<a class="btn small" href="${esc(safeUrl(latest.result.video_url))}" download>下载成片</a>${douyinButton(latest)}`:''}<span class="spacer"></span><span class="hint">${latest?'已有视频':previous?'旧版视频请在作品内查看':'草稿'}</span></div></article>`;
}
function worksJobsMarkup(jobs){
  const names=new Map(state.projects.map(p=>[p.id,conversationTitle(p)]));
  return jobs.map(j=>jobCard(j,{workName:names.get(j.project_id)||'未命名作品'})).join('');
}
function workSearchText(value){
  return String(value||'').normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ');
}
function workSearchTerms(value){return workSearchText(value).split(' ').filter(Boolean);}
function workMatches(terms,text){return !terms.length||terms.every(term=>text.includes(term));}
function workProjectText(p){
  return workSearchText([conversationTitle(p),p.name,episodeTag(p),p.format,p.script?.title,p.script?.body,
    ...(p.scenes||[]).map(s=>s.text)].join(' '));
}
function workBatch(rows,requested,size){
  const pages=Math.max(1,Math.ceil(rows.length/size)),page=Math.min(pages,Math.max(1,requested||1));
  return {page,pages,rows:rows.slice((page-1)*size,page*size)};
}
function workPager(batch,label){
  if(batch.pages<2)return '';
  const {page,pages}=batch;
  return '<nav class="works-pages" aria-label="'+label+'翻页">'+
    '<button type="button" data-work-page="'+(page-1)+'"'+(page<=1?' disabled':'')+'>上一页</button>'+
    '<span>第 '+page+' / '+pages+' 页</span>'+
    '<button type="button" data-work-page="'+(page+1)+'"'+(page>=pages?' disabled':'')+'>下一页</button></nav>';
}
function workTaskStatus(j){
  if(awaitingRender(j))return '等待导出';
  if(state.advanceErrors.has(j.id)||j.status==='failed')return '需处理';
  if(['queued','running'].includes(j.status))return '进行中';
  return statusNames[j.status]||j.status;
}
function workPageState(){
  const key=JSON.stringify([workspaceIdentity(),state.worksFilter,state.worksFilter==='tasks'?state.jobsScope:'']);
  if(state.workList?.key!==key)state.workList={key,page:1,status:''};
  return state.workList;
}
function worksResults(){
  const ui=workPageState(),terms=workSearchTerms(state.worksSearch);
  const deleted=state.worksFilter==='deleted',tasks=state.worksFilter==='tasks';
  const projects=state.projects.filter(p=>!p.deleted_at&&!state.deletedProjectIds.has(p.id));
  let list,rows;
  if(tasks){
    const names=new Map(projects.map(p=>[p.id,workSearchText([conversationTitle(p),p.name,episodeTag(p)].join(' '))]));
    list=state.jobs.filter(j=>!state.deletedProjectIds.has(j.project_id)&&(state.jobsScope==='all'||j.project_id===state.project?.id));
    rows=list.filter(j=>{
      const status=workTaskStatus(j);
      if(ui.status&&status!==ui.status)return false;
      return !terms.length||workMatches(terms,workSearchText([names.get(j.project_id),jobNames[j.kind],j.id,status,j.message,j.error].join(' ')));
    });
  }else{
    list=deleted?state.deletedProjects:projects;
    rows=terms.length?list.filter(p=>workMatches(terms,workProjectText(p))):list;
  }
  const batch=workBatch(rows,ui.page,12);
  ui.page=batch.page;
  const searching=Boolean(terms.length||ui.status);
  const caption=(searching?'找到 '+rows.length+' / ':'共 ')+list.length+(tasks?' 条任务':' 部作品');
  const clear=searching?'<button type="button" data-work-reset>清空筛选</button>':'';
  const currentOnly=tasks&&state.jobsScope==='current';
  const heading='<div class="works-count"><span role="status" tabindex="-1">'+caption+'</span>'+clear+'</div>';
  if(deleted&&state.deletedProjectsLoading)return '<div class="loading-works" role="status">正在读取已删除作品…</div>';
  if(deleted&&state.deletedProjectsError)return empty('暂时无法读取已删除作品',state.deletedProjectsError,'refresh-deleted-projects','重新读取');
  if(!rows.length){
    if(searching)return heading+empty('没有匹配的'+(tasks?'任务':'作品'),currentOnly?'可以切到全部作品，或者清空筛选再查。':'换个关键词，或清空筛选再试。');
    if(tasks)return heading+(currentOnly?empty('当前作品还没有任务','切换到“全部”可以看其他作品的制作进度。'):empty('还没有制作记录','从一句想法开始，做你的下一条视频。','go-create','开始创作'));
    return heading+(deleted?empty('没有已删除的作品','移入这里的作品可以随时恢复。'):empty('还没有作品','写一句想法，开始第一条视频。','new-project','新建作品'));
  }
  const html=tasks?'<div id="jobList">'+worksJobsMarkup(batch.rows)+'</div>':
    '<div class="project-grid" id="projectGrid">'+batch.rows.map(p=>workCard(p,{deleted})).join('')+'</div>';
  return heading+html+workPager(batch,tasks?'任务':'作品');
}
// Keep the search field mounted during composition and background task polling.
function refreshWorksJobs(){
  const region=$('#worksResults');
  if(!region||state.view!=='works')return;
  const count=$('#worksActive');
  if(count){
    const n=state.jobs.filter(j=>!state.deletedProjectIds.has(j.project_id)&&['queued','running'].includes(j.status)).length;
    count.textContent=n?' · '+n:'';
  }
  const html=worksResults();
  if(region._worksMarkup===html)return;
  const focus=document.activeElement,job=focus?.closest?.('[data-job-id]'),control=focus?.closest?.('[data-job-detail]')?.dataset.jobDetail;
  region.innerHTML=html;region._worksMarkup=html;
  if(job&&state.worksFilter==='tasks'){
    const article=$$('[data-job-id]',region).find(el=>el.dataset.jobId===job.dataset.jobId);
    const next=article&&(control?$$('[data-job-detail]',article).find(el=>el.dataset.jobDetail===control)?.querySelector('summary'):
      $$('[data-action]',article).find(el=>el.dataset.action===focus.dataset.action&&el.dataset.id===focus.dataset.id));
    next?.focus({preventScroll:true});
  }
}
function renderWorksPage(){
  rememberJobDetails();
  const deleted=state.worksFilter==='deleted',tasks=state.worksFilter==='tasks';
  if(tasks&&!state.project)state.jobsScope='all';
  const ui=workPageState(),all=state.projects.filter(p=>!p.deleted_at&&!state.deletedProjectIds.has(p.id));
  const active=state.jobs.filter(j=>!state.deletedProjectIds.has(j.project_id)&&['queued','running'].includes(j.status)).length;
  const placeholder=tasks?'搜任务':deleted?'搜已删除作品或台词':'搜作品名、系列或台词';
  const result=worksResults();
  $('#pageContent').innerHTML=pageHeader('作品管理','查看制作进度、下载成片，或找回误删的作品。',`<button type="button" class="btn" data-action="studio-library">${icon('layout')} 作品与复盘</button><button class="btn primary" data-action="new-project">${icon('plus')} 新建作品</button>`)+`
    <div class="works-toolbar">
      <div class="segmented works-scopes" role="group" aria-label="作品分类">
        <button data-works-filter="all" aria-pressed="${state.worksFilter==='all'}">全部作品 · ${all.length}</button>
        <button data-works-filter="tasks" aria-pressed="${tasks}">制作任务<span id="worksActive" title="进行中的任务">${active?' · '+active:''}</span></button>
        <button data-works-filter="deleted" aria-pressed="${deleted}">${icon('trash')} 已删除${state.deletedProjectsLoaded?' · '+state.deletedProjects.length:''}</button>
      </div>
      ${tasks?`<div class="segmented works-scope" role="group" aria-label="任务范围"><button data-jobs-scope="current"${state.project?'':' disabled'} aria-pressed="${state.jobsScope==='current'}">当前作品</button><button data-jobs-scope="all" aria-pressed="${state.jobsScope==='all'}">全部</button></div>`:''}
      <div class="works-find">
        <label class="searchbox">${icon('search')}<input id="worksSearch" type="search" maxlength="100" autocomplete="off" aria-label="${tasks?'搜作品、任务编号或报错':placeholder}" title="${tasks?'搜作品、任务编号或报错':placeholder}" placeholder="${placeholder}" value="${esc(state.worksSearch)}"></label>
        ${tasks?'<select id="worksStatus" aria-label="任务状态"><option value="">所有状态</option>'+['进行中','需处理','等待导出','已完成','已取消'].map(s=>'<option'+(ui.status===s?' selected':'')+'>'+s+'</option>').join('')+'</select>':''}
      </div>
    </div>
    ${deleted?'<div class="notice compact-notice">删除的作品可在这里恢复，原有视频和素材会保留。</div>':''}
    <div id="worksResults">${result}</div>`;
  const region=$('#worksResults'),search=$('#worksSearch'),status=$('#worksStatus');
  region._worksMarkup=result;
  const apply=event=>{
    if(event?.isComposing||region!==$('#worksResults')||state.view!=='works')return;
    state.worksSearch=search.value||'';ui.status=status?.value||'';ui.page=1;
    rememberJobDetails(region);refreshWorksJobs();
  };
  search.addEventListener('input',apply);
  search.addEventListener('compositionend',apply);
  status?.addEventListener('change',apply);
  region.addEventListener('click',e=>{
    if(region!==$('#worksResults')||state.view!=='works')return;
    if(e.target.closest('[data-work-reset]')){
      search.value='';if(status)status.value='';apply();search.focus();return;
    }
    const button=e.target.closest('[data-work-page]');
    if(!button||button.disabled)return;
    rememberJobDetails(region);ui.page=Number(button.dataset.workPage);refreshWorksJobs();
    $('.works-count span',region)?.focus({preventScroll:true});
    $('#pageScroll').scrollTop=0;
  });
}
function serviceRole(a){
  return a.aliases?.some(term=>['税务局','工商局','公安','城管','律师','劳动局','人社局'].includes(term));
}
function auditionMarkup(actor){
  const url=safeUrl(actor.sample_url);
  if(!url)return '';
  const title=actor.acting_profile?.voice?.split('，')[0]||actor.voice?.label||'人物试音';
  return '<div class="cast-audition"><span>'+esc(title)+'</span><audio controls preload="metadata" aria-label="'+esc(actor.name)+'试音" src="'+esc(url)+'"></audio></div>';
}
document.addEventListener('play',event=>{
  const current=event.target;
  if(current.matches?.('.cast-audition audio'))document.querySelectorAll('.cast-audition audio').forEach(track=>{
    if(track!==current&&!track.paused)track.pause();
  });
},true);
function renderActorsPage(){
  const search=state.actorSearch.trim().toLowerCase();
  const service=state.actors.filter(serviceRole),special=Boolean(state.serviceActors&&service.length);
  const tabs=service.length?`<div class="segmented" role="group" aria-label="人物分组">
    <button type="button" data-action="actor-group" data-id="all" aria-pressed="${!special}">全部人物 · ${state.actors.length}</button>
    <button type="button" data-action="actor-group" data-id="service" aria-pressed="${special}">政务与法律 · ${service.length}</button>
  </div>`:'<span class="asset-section-label">人物形象</span>';
  const actors=(special?service:state.actors).filter(a=>`${a.name}${a.role}${a.voice?.label}${a.acting_profile?.voice||''}${a.acting_profile?.trait||''}${a.scenes||''}${a.aliases||''}${a.relationship||''}`.toLowerCase().includes(search)).sort((a,b)=>Number(b.id==='xiaodu')-Number(a.id==='xiaodu')||Number(b.id==='owner')-Number(a.id==='owner')),uploads=state.assets.filter(a=>a.origin==='upload'&&`${a.name}`.toLowerCase().includes(search));$('#pageContent').innerHTML=pageHeader('演员与试音','听一段对白，点人物加入创作。',`${state.current_user?'<button class="btn primary" data-action="actor-new">'+icon('plus')+' 新增演员</button>':''}${companySpace()?'<button class="btn" data-action="company-profile">公司资料</button>':''}<button class="btn" data-action="chat-upload">${icon('plus')} 上传参考</button>`)+`<div class="works-toolbar">${tabs}<div class="searchbox">${icon('search')}<input id="actorSearch" type="search" aria-label="搜索人物或素材" placeholder="搜索人物或素材" value="${esc(state.actorSearch)}"></div></div><div class="actor-grid creative-actor-grid">${actors.map(a=>`<article class="actor-card"><button class="actor-cover" data-action="creative-actor" data-id="${esc(a.id)}" aria-label="在对话中使用${esc(a.name)}"><img src="${esc(safeUrl(a.preview_url||a.portrait_url))}" alt="${esc(a.name)}人物参考图" loading="lazy"></button><div class="actor-info"><div class="row spread"><h3>${esc(actorDisplayName(a))}</h3><button class="icon-btn" data-action="creative-actor" data-id="${esc(a.id)}" aria-label="在对话中使用${esc(a.name)}">${icon('plus')}</button></div><p>${esc(a.role)}</p><span class="asset-voice">${icon('audio')}${esc(a.voice?.label||'沿用人物声音')}</span>${auditionMarkup(a)}${state.current_user?`<button type="button" class="btn small" data-action="edit-actor" data-id="${esc(a.id)}">${icon('edit')} 编辑演员</button>`:''}<button type="button" class="btn small acting-profile" data-action="acting-actor" data-id="${esc(a.id)}" aria-label="查看${esc(a.name)}的表演">人物表演${icon('chevron-right')}</button></div></article>`).join('')}</div>${actors.length?'':empty('没有匹配的人物','换个名字试试。')}<div class="section-row creative-assets-heading"><h2>上传的参考</h2><button type="button" class="btn" data-action="media-library">${icon('folder')}打开素材库</button></div><div class="creative-upload-grid">${uploads.map(a=>`<button class="creative-upload-card" data-action="creative-reference" data-id="${esc(a.id)}">${a.kind==='image'?`<img src="${esc(safeUrl(a.url))}" alt="${esc(a.name)}" loading="lazy">`:`<span class="asset-preview-symbol">${icon(a.kind==='audio'?'audio':'video')}</span>`}<span>${esc(a.name)}</span></button>`).join('')}</div>${uploads.length?'':'<p class="empty-assets-copy">上传一张参考图，或一段要使用的背景音乐。</p>'}`;}

function renderSettingsShell(title,body,footer){
  state.view='settings';
  $('#pageContent').innerHTML=`<div class="settings-layout model-settings">
    <header class="model-settings-head"><h1>${esc(title)}</h1>
      <select id="themeSelect" aria-label="工作台主题">${[['dark','专业深色'],['light','明亮协作'],['creator','沉浸深色']].map(([value,label])=>`<option value="${value}"${document.body.dataset.theme===value?' selected':''}>${label}</option>`).join('')}</select>
    </header>
    ${body}
    <div class="model-save">${footer}</div>
  </div>`;
  renderHeader();
}
function showDialog(title,body,footer='',{view='custom',iconName='layout',badgeHtml='',width=900}={}){window.StudioLayers?.prepare(view);if(state.dialogView==='tempo')window.XiaoduTempo?.close();disposePresentationPreview();pause();state.dialogView=view;state.dialogDirty=false;$('#dialogTitle').textContent=title;$('#dialogIcon').innerHTML=icon(iconName);$('#dialogBadge').innerHTML=badgeHtml;$('#workspaceDialog .dialog-head [data-action=close-dialog]').hidden=view==='login';$('#dialogBody').innerHTML=body;$('#dialogFooter').innerHTML=footer||'<button class="btn" data-action="close-dialog">完成</button>';$('#workspaceDialog').style.width=`${width}px`;if(!$('#workspaceDialog').open)$('#workspaceDialog').showModal();$('#dialogBody').scrollTop=0;applyIcons($('#workspaceDialog'));window.StudioLayout?.dialog(view);}
async function closeDialog(force=false){if(state.restoringVersion)return;if(state.browserExport){toast('导出进行中，请先取消导出。');return;}if(state.dialogView==='login'&&!force)return;if(!force&&state.dialogDirty&&!(await confirmAction('关闭未保存的表单？','面板中还有未提交的修改。','关闭面板')))return;disposePresentationPreview();const dialog=$('#workspaceDialog');if(dialog._shelfResume){dialog.removeEventListener('studio-resume',dialog._shelfResume);delete dialog._shelfResume;}dialog.close();state.dialogView=null;state.dialogDirty=false;window.StudioLayers?.panelClosed();}
function formError(message){if(!$('#workspaceDialog').open){showError(message);return;}let el=$('#dialogBody .error-message');if(!el){el=document.createElement('div');el.className='error-message';el.setAttribute('role','alert');$('#dialogBody').prepend(el);}el.textContent=message;el.scrollIntoView({block:'nearest'});}
function renderNewProject(){return goHome();}
function renderExport(){const out=latestPreviewOutput(),support=window.CloudExport?.support({engine:'frame'})||{ok:false,reason:'导出器未载入，请刷新。'};showDialog('导出成片',`<form id="exportForm"><div class="notice"><strong>${esc(state.project.name)}</strong><p style="margin-top:8px">逐帧导出 MP4，使用当前剪辑的顺序、修剪、原声音量和字幕设置。字幕草稿默认关闭。</p></div><div class="two-col" style="margin-top:18px"><div class="field"><label for="exportResolution">成片尺寸</label><select id="exportResolution" name="resolution"><option value="1080,1920">1080 × 1920</option><option value="720,1280">720 × 1280</option></select><span class="hint">导出尺寸不代表源视频的原生生成画质。</span></div><div class="field"><label for="exportFps">帧率</label><select id="exportFps" name="fps"><option value="25">25 fps</option><option value="24">24 fps</option><option value="30">30 fps</option></select></div></div><p class="hint">导出期间保持页面打开。生成的原片也可直接下载。</p>${support.ok?'':`<div class="error-message" style="margin-top:12px">${esc(support.reason)} 请使用支持逐帧编码的 Chrome / Edge，或直接下载原片。</div>`}${state.lastBrowserExport?'<button class="btn small" type="button" data-action="download-browser-export">下载上次导出文件</button>':''}</form>`,`<span class="hint">已保存项目 · v${state.project.revision}</span>${out?`<a class="btn" href="${esc(safeUrl(out.result.video_url))}" download>下载现有视频</a>`:''}<button class="btn primary" type="submit" form="exportForm"${support.ok&&(isDirectorProject()?currentTimelineReady():out)?'':' disabled'}>${icon('download')} 开始逐帧导出</button>`,{view:'export',iconName:'download',width:650});}
async function forkToB(){if(state.bForkBusy)return;state.bForkBusy=true;try{await saveNow();if(state.conflict)throw new Error('请先解决保存冲突。');const signature=`${state.project.id}:${state.project.revision}`;if(state.bForkRequest?.signature!==signature)state.bForkRequest={signature,id:crypto.randomUUID()};const result=await api(`/projects/${encodeURIComponent(state.project.id)}/happywan-b`,{method:'POST',data:{expected_revision:state.project.revision,request_id:state.bForkRequest.id}});if(!result.project?.id)throw new Error('复制结果不完整，请刷新作品列表核对。');state.bForkRequest=null;state.dialogDirty=false;await closeDialog(true);state.view='create';await boot(result.project.id,{preserveTheme:true});state.step=state.project.scenes?.length?'dialogue':'topic';renderEditor();toast(state.advancedEditor?'已另存导演稿，原作品与成片保留。':'已创建可修改的副本，原视频仍保留。');return result.project;}finally{state.bForkBusy=false;}}
function pipelineOptions(){const p=state.project,rewrite=needsScriptRewrite(p),hasScript=Boolean([p.script?.hook,p.script?.body,p.script?.cta].some(t=>String(t||'').trim())),hasDialogue=Boolean(p.scenes?.some(s=>String(s.text||'').trim()));return {mode:'ai',video_engine:'happywan',happywan_mode:'audio_track',video:true,voice:true,render:true,resolution:p.settings?.happywan_resolution||'720P',width:1080,height:1920,fps:25,duration:Math.min(45,Math.max(6,Number(p.settings?.planned_duration||30))),...contentOptions(p),...castingOptions(),format:p.format,topic_id:p.topic_id||null,angle:p.settings?.production_brief||p.name,generate_topic:!rewrite&&!hasScript&&!hasDialogue&&!p.topic_id&&Boolean(p.settings?.production_brief),regenerate_script:rewrite||!hasScript&&!hasDialogue,regenerate_storyboard:rewrite||!hasDialogue};}
async function submitJob(kind,options={},submission={}){
  if(state.jobSubmitBusy)return;if(kind==='render')return startBrowserExport({...options,engine:'frame'});
  if(['voice','video','storyboard'].includes(kind))requireCurrentDraft();
  if(['pipeline','video','voice','script','storyboard'].includes(kind)&&!canEditCurrent())throw new Error(activeProduction()?'当前作品已有制作任务。':'请先另存导演稿，再修改或重新制作。');
  const projectId=state.project.id,epoch=state.dataEpoch,isCurrentProject=()=>state.project?.id===projectId&&state.dataEpoch===epoch;
  state.jobSubmitBusy=true;let context=kind==='pipeline'&&options.render?preparePipelineAudio():null;
  try{
    await saveNow();
    // Saving and task creation can finish after the user has opened another work.
    if(!isCurrentProject())return;
    if(state.conflict)throw new Error('请先处理项目保存冲突。');
    const revision=Number.isInteger(submission.expectedRevision)?submission.expectedRevision:state.project.revision,signature=JSON.stringify({project:projectId,revision,kind,options});
    let requestId=submission.requestId|| (options.source_creative_job_id?`creative_${options.source_creative_job_id}_${kind}`:state.jobRequests.get(signature));if(!requestId){requestId=crypto.randomUUID();state.jobRequests.set(signature,requestId);}
    submission.onRequestId?.(requestId);
    const job=await api('/jobs',{method:'POST',data:{kind,project_id:projectId,expected_revision:revision,request_id:requestId,options}});
    if(!job?.id)throw new Error('任务回执不完整，请刷新制作记录核对。');
    state.jobRequests.delete(signature);
    if(!state.deletedProjectIds.has(projectId)&&!state.jobs.some(j=>j.id===job.id))state.jobs.unshift(job);
    if(!isCurrentProject())return job;
    // A poll may already have observed a newer status than this delayed receipt.
    if(!state.seenJobs.has(job.id))state.seenJobs.set(job.id,state.jobs.find(j=>j.id===job.id)?.status||job.status);
    if(context){if(!state.pipelineAudio.has(job.id)){state.pipelineAudio.set(job.id,context);context=null;}state.autoExportJobs.add(job.id);}
    state.dialogDirty=false;
    const videoInFlight=currentJobs().some(j=>j.id!==job.id&&['pipeline','video'].includes(j.kind)&&['queued','running'].includes(j.status));
    if(!videoInFlight&&!['discussion','creative'].includes(kind))state.step=kind==='topics'?'topic':['script','storyboard','voice'].includes(kind)?'dialogue':'generate';
    if(['completed','failed'].includes(job.status))await refreshState(!state.dirty);
    if(isCurrentProject()){renderEditor();toast(`${jobNames[kind]||'任务'}已创建`);}
    void advanceQueue();return job;
  }finally{if(context&&context.state!=='closed')await context.close().catch(()=>{});state.jobSubmitBusy=false;}
}
async function makeVideo(){if(isDirectorProject())return generateScenes((state.project.scenes||[]).filter(s=>!sceneMedia(s)||s.media_stale).map(s=>s.id));if(!isBProject()||hasNativeOutput())throw new Error('请先点击“另做一版”，保留当前作品后再制作。');const options=pipelineOptions();if(options.casting_mode==='manual'&&!options.actor_ids?.length)throw new Error('手动选角至少需要一位参演角色。');if(!options.regenerate_script&&state.project.scenes?.some(s=>!String(s.text||'').trim()))throw new Error('请补全空白对白，或删除不需要的对白行。');for(const key of ['tts','happywan'])if(!providerReady(key))throw new Error(`请先在设置连接${providerLabel(key)}。`);if(options.regenerate_script&&!providerReady('llm'))throw new Error('请先连接脚本模型，或手动填写对白。');return submitJob('pipeline',options);}
async function prepareVoice(){if(isDirectorProject()&&(!stageApproved('script')||!stageApproved('storyboard')))throw new Error('请先确认当前剧本和分镜，再准备参考配音。');return submitJob('voice',{mode:'ai',video_engine:'happywan',happywan_mode:'audio_track',voice:true,video:false,render:false,...(isDirectorProject()?directorOptions():{}),...castingOptions()});}
async function writeScript(){await saveNow();if(!providerReady('llm'))throw new Error('请先连接脚本模型。');if(state.project.scenes?.length&&!needsScriptRewrite()&&!(await confirmAction('重新生成对白脚本？','当前草稿对白会由新脚本替换；已经生成的视频不受影响。','重新生成')))return;const job=await submitJob('script',{mode:'ai',...contentOptions(),...(isDirectorProject()?directorOptions():{}),...castingOptions(),format:state.project.format,duration:Number(state.project.settings?.planned_duration||30),angle:state.project.settings?.production_brief||state.project.name,topic_id:state.project.topic_id||null});trackScriptFollowup(job);return job;}
function isLegacyScriptJob(job){return job?.kind==='script'&&!job.steps?.some(step=>step.kind==='storyboard')&&!Array.isArray(job.result?.project_patch?.scenes);}
function trackScriptFollowup(job){if(job?.id&&isLegacyScriptJob(job)){state.scriptFollowups||=new Set();state.scriptFollowups.add(job.id);}}
function legacyScriptMatchesCurrent(job){
  const patch=job.result?.project_patch,revision=Number(job.result?.output_revision),p=state.project;
  if(!isLegacyScriptJob(job)||job.status!=='completed'||job.result?.stale||job.project_id!==p?.id||!Number.isInteger(revision)||revision!==Number(p.revision)||!patch?.script)return false;
  const scriptKey=script=>JSON.stringify(['title','hook','body','cta','source_ids','casting'].map(key=>script?.[key]??null));
  return scriptKey(patch.script)===scriptKey(p.script);
}
function rememberLegacyScriptFollowups(){
  for(const job of state.jobs||[])if(isLegacyScriptJob(job)&&(['queued','running'].includes(job.status)||legacyScriptMatchesCurrent(job)))trackScriptFollowup(job);
}
async function handleScriptFollowups(){
  if(state.scriptFollowupBusy)return;state.scriptFollowupBusy=true;
  try{
    rememberLegacyScriptFollowups();
    for(const id of [...(state.scriptFollowups||[])]){
      const job=state.jobs.find(j=>j.id===id);if(!job)continue;
      if(!isLegacyScriptJob(job)||['failed','cancelled'].includes(job.status)){state.scriptFollowups.delete(id);continue;}
      if(job.status!=='completed'||job.project_id!==state.project?.id)continue;
      const linked=state.jobs.some(next=>next.project_id===job.project_id&&next.kind==='storyboard'&&(next.options?.source_script_job_id===id||Number(next.project_revision)===Number(job.result?.output_revision)));
      if(linked){state.scriptFollowups.delete(id);continue;}
      if(state.dirty||state.saving||state.conflict||state.jobSubmitBusy||activeProduction()||needsScriptRewrite()||hasNativeOutput())continue;
      if(!legacyScriptMatchesCurrent(job)){state.scriptFollowups.delete(id);continue;}
      const next=await submitJob('storyboard',{mode:'ai',...castingOptions(),duration:Number(state.project.settings?.planned_duration||30),source_script_job_id:id});
      if(next?.id)state.scriptFollowups.delete(id);
    }
  }finally{state.scriptFollowupBusy=false;}
}
async function createBrandIntro(){
  if(state.brandIntroBusy)return;if(state.browserExport)throw new Error('请先完成当前成片导出。');state.brandIntroBusy=true;
  try{
    if(!window.StudioLayers)await guardUnsavedPage();await saveNow();state.brandIntroRequest ||= {request_id:crypto.randomUUID(),project_id:null};
    if(!state.brandIntroRequest.project_id){const response=await api('/projects/brand-intro',{method:'POST',data:{request_id:state.brandIntroRequest.request_id}}),project=response.project||response;if(!project?.id)throw new Error('品牌草稿回执不完整，请重试读取。');state.brandIntroRequest.project_id=project.id;}
    const id=state.brandIntroRequest.project_id;
    let loaded;
    if(window.StudioLayers)loaded=await window.StudioLayers.open('create',{id});
    else{await closeDialog(true);state.view='create';loaded=await boot(id,{preserveTheme:true});}
    if(!loaded||state.project?.id!==id)throw new Error('品牌草稿已建立，暂时未能打开。再次点击可继续载入。');
    state.brandIntroRequest=null;state.step=state.project.scenes?.length?'dialogue':'topic';renderEditor();toast('已建立 EP000 启动包品牌草稿；检查后可继续制作。');return state.project;
  }finally{state.brandIntroBusy=false;$$('[data-action="brand-intro"]').forEach(button=>button.disabled=Boolean(state.browserExport));}
}
async function uploadPortrait(file){if(!file)return;const owner=$('#actorForm'),space=workspaceIdentity();if(!owner||owner.inert||state.appearanceBusy||state.dialogView!=='actors')return;if(!file.type.startsWith('image/'))throw new Error('角色形象请选择图片。');if(file.size>40*1024*1024)throw new Error('图片不能超过 40 MB。');const metadata=await CloudExport.inspectMedia(file),form=new FormData();form.append('file',file);form.append('metadata',JSON.stringify(metadata));const a=await api('/assets/upload',{method:'POST',body:form});if(space!==workspaceIdentity()||document.body.hasAttribute?.('data-space-changed'))return;state.assets.unshift(a);if(owner!==$('#actorForm')||state.dialogView!=='actors'||owner.inert)return toast('图片已存到素材库，当前人物没有变动。');const select=$('#actorForm [name=portrait_asset_id]');if(select){const option=document.createElement('option');option.value=a.id;option.textContent=a.name;select.append(option);select.value=a.id;state.dialogDirty=true;}toast('图片已上传，保存角色后生效。');}
function openAccount(){
  if(!state.privateAccount)return;
  if(state.historyOpen)toggleHistory(false);
  const dialog=$('#accountDialog');
  $('#accountForm').reset();$('#accountError').hidden=true;
  if(!dialog.open)dialog.showModal();
  $('#currentPassword').focus({preventScroll:true});
}
async function updateAccount(action,fields){
  const dialog=$('#accountDialog'),message=$('#accountError'),logout=action==='logout';
  if(!state.privateAccount||!dialog.open||dialog.dataset.busy==='true')return;
  message.hidden=true;
  const error=text=>{message.textContent=text;message.hidden=false;message.scrollIntoView?.({block:'nearest'});};
  if(state.browserExport||state.homeSending||state.chatSending)return error('请先等待发送或导出完成。');
  if(!logout){
    if(fields.get('next')!==fields.get('confirm')){$('#repeatPassword').focus();return error('两次输入的新密码不一致。');}
    if(fields.get('password')===fields.get('next')){$('#newPassword').focus();return error('新密码不能与当前密码相同。');}
  }
  const cutting=window.CutDock?.unsaved();
  const unsaved=cutting||state.pageDirty||state.homeDraft?.trim()||state.homeReferences?.length||Object.values(state.chatReferences||{}).some(refs=>refs?.length)||Object.values(state.chatDrafts||{}).some(text=>text?.trim());
  if(logout||unsaved){
    const warning=cutting?'收起的剪辑、未保存的设置和草稿都会清空。请先保存或导出。':unsaved?'未保存的设置或未发送的草稿会丢失。':'下次进入工作区时需要重新登录。';
    if(!await confirmAction(logout?'退出登录？':'修改密码并重新登录？',warning,logout?'退出登录':'继续'))return;
  }
  dialog.dataset.busy='true';
  const buttons=$$('button',dialog);buttons.forEach(button=>button.disabled=true);
  try{
    await saveNow();
    const result=await fetch('/account/'+action,{method:'POST',headers:{Accept:'application/json',...(workspaceIdentity()?{'X-Xiaodu-Space':workspaceIdentity()}:{})},body:new URLSearchParams(fields),signal:window.AbortSignal?.timeout?.(30000),cache:'no-store'});
    if(result.headers.get('X-Xiaodu-Login')!=='required'){
      const data=await result.json();
      if(!result.ok||data.ok!==true)return error(data.detail||'操作失败，请重试。');
    }
    window.DraftRescue?.reset();window.WorkPlaces?.reset();window.CutDock?.reset();state.pageDirty=false;state.chatDrafts={};state.homeDraft='';$('#accountForm').reset();dialog.close();
    location.replace('/account/login');
  }catch(err){
    error(err.name==='TimeoutError'?(logout?'没有收到退出结果，请刷新确认登录状态。':'没有收到改密结果。请先用新密码尝试登录，再决定是否重试。'):'操作未完成，请检查连接后重试。');
  }
  finally{dialog.dataset.busy='false';buttons.forEach(button=>button.disabled=false);}
}
async function handleAction(action,button){if(await handleSimpleAction(action,button))return;if(await handleDirectorAction(action,button))return;const id=button?.dataset?.id;switch(action){
case 'account-open':return openAccount();
case 'account-close':return $('#accountDialog').close();
case 'account-logout':return updateAccount('logout');
case 'new-project':case 'go-home':return window.StudioLayers?.active()&&state.view!=='home'?openStudioComposer():goHome();
case 'history-menu':if(state.historyMenu?.id===id)return closeHistoryMenu();return openHistoryMenu(id,{anchor:button});
case 'history-pin':closeHistoryMenu({focus:false});return toggleConversationPin(id);
case 'history-rename':return showConversationRename(id);
case 'consultation':return openConsultation(button.dataset);
case 'consultation-copy':return copyConsultation(id);
case 'consultation-rewrite':return prepareConsultationRewrite(button.dataset);
case 'project-outcomes':closeHistoryMenu({focus:false});return openProjectOutcomes(id);
case 'history-delete':closeHistoryMenu({focus:false});return deleteConversation(id);
case 'history-rename-cancel':$('#conversationRenameDialog').close();state.historyRenameId=null;return;
case 'toggle-history':return toggleHistory();
case 'close-history':toggleHistory(false);$('.topbar .history-toggle')?.focus();return;
case 'brand-intro':return createBrandIntro();
case 'retry-load':return boot(state.project?.id);
case 'dismiss-error':$('#errorStrip').hidden=true;return;
case 'download-local':return downloadLocal();
case 'reload-project':if(state.dirty&&!(await confirmAction('重新载入项目？','请先下载需要保留的本地改动；重新载入会使用云端版本。','重新载入')))return;return boot(state.project.id,{preserveTheme:true});
case 'close-dialog':return closeDialog();
case 'confirm-yes':return resolveConfirm(true);
case 'confirm-no':return resolveConfirm(false);
case 'fork-b':return forkToB();
case 'make-video':return makeVideo();
case 'suggest-topics':{const direction=String(state.project.settings?.topic_direction||'').trim();return submitJob('topics',{mode:'ai',count:6,...contentOptions(),...(isDirectorProject()?directorOptions():{}),topic_scope:direction?'focused':'broad',...(direction?{angle:direction}:{}),format:state.project.format});}
case 'use-topic':{const t=state.topics.find(t=>t.id===id);if(!t||!canEditCurrent()||state.project.topic_id===t.id)return;recordEdit(p=>{p.topic_id=t.id;p.name=t.title;p.format=t.format||p.format;p.settings.production_brief=adoptedBrief(p,t.angle);if(isDirectorProject(p))p.settings.editorial_brief=clone(t.editorial_brief||{});if(Object.hasOwn(contentTypeLabels,t.content_type))p.settings.content_type=t.content_type;if(Object.hasOwn(contentRegionLabels,t.content_region))p.settings.content_region=t.content_region;if(contentType(p)==='brand_intro'){p.format='口播';p.settings.casting_mode='auto';}if(!hasDraftContent(p))p.script={...p.script,source_ids:t.source_ids||[]};});await saveNow();renderEditor();return;}
case 'write-script':return writeScript();
case 'split-dialogue':return submitJob('storyboard',{mode:'ai',...castingOptions(),duration:Number(state.project.settings?.planned_duration||30)});
case 'prepare-voice':return prepareVoice();
case 'add-dialogue':requireCurrentDraft({manual:true});recordEdit(p=>{if(p.scenes.filter(s=>!brandRole(s)).length>=(isDirectorProject(p)?10:8))throw new Error(isDirectorProject(p)?'对白最多 10 句，请合并相邻对白后继续。':'正文最多 8 句，请合并相邻对白后继续。');const bindings=captureStoryLineBindings(p);const end=p.scenes.findIndex(s=>brandRole(s)==='outro');p.scenes.splice(end<0?p.scenes.length:end,0,{id:uid('scene'),actor_id:defaultCast()[0]||state.actors[0]?.id,title:`对白 ${p.scenes.length+1}`,text:'',caption:'',prompt:'',duration:4,...(isDirectorProject(p)?{visible_actor_ids:[defaultCast()[0]||state.actors[0]?.id]}:{})});if(!isDirectorProject(p))p.clips=[];else reindexStoryLines(p,bindings);syncScriptFromDialogues(p);},{render:true});return;
case 'remove-dialogue':{requireCurrentDraft({manual:true});if(brandRole(scene(id)))return;let removedBeats=0;recordEdit(p=>{const bindings=captureStoryLineBindings(p);p.scenes=p.scenes.filter(s=>s.id!==id);if(isDirectorProject(p)){const before=clone(timelineVideos(p));p.clips=p.clips.filter(c=>c.scene_id!==id);rearrangeTimeline(p,timelineVideos(p),before);removedBeats=reindexStoryLines(p,bindings);}else p.clips=[];syncScriptFromDialogues(p);},{render:true});if(removedBeats)toast('对白与其对应节拍已移除，其余节拍已按当前对白重新编号。');return;}
case 'go-generate':state.step='generate';state.view='create';return renderEditor();
case 'go-create':return window.StudioLayers?.active()?openStudioComposer():goHome();
case 'open-project':return selectProject(id);
case 'delete-project':return deleteProject(id);
case 'restore-project':return restoreProject(id);
case 'refresh-deleted-projects':return loadDeletedProjects({force:true});
case 'acting-actor':return openActingDialog('actor',id);
case 'acting-scene':return openActingDialog('scene',id);
case 'edit-actor':{if(state.dialogView==='actors'){const old=$('#actorForm');if(state.actorEditor===id||old?.inert||old?.dataset?.busy==='true'||state.appearanceBusy)return;if(state.dialogDirty&&!await confirmAction('换个演员？','刚才改的资料还没保存。切换后会丢掉这些修改。','放弃修改并切换'))return;if(old!==$('#actorForm')||state.dialogView!=='actors')return;}return renderActorsDialog(id);}
case 'use-appearance':return useActorAppearance(id,button?.dataset?.versionId);
case 'upload-portrait':$('#assetFileInput').click();return;
case 'toggle-actor-lock':{const a=actor(id);if(!a)return;if(state.dialogView==='actors'&&state.dialogDirty)throw Error('请先保存角色，再切换锁定状态。');const form=$('#actorForm');if(form?.dataset?.busy==='true'||state.appearanceBusy)return;if(form)form.inert=true;try{await api(`/actors/${encodeURIComponent(id)}`,{method:'PATCH',data:{voice:{locked:!a.voice?.locked},...(a.voice?.locked?{unlock_voice:true}:{})}});await refreshState();if(state.dialogView==='actors'&&state.actorEditor===id&&form===$('#actorForm'))renderActorsDialog(id,'voice');}finally{if(form)form.inert=false;}return;}
case 'sources':return renderKnowledgeDialog();
case 'new-knowledge':case 'edit-knowledge':case 'delete-knowledge':
  if(state.dialogDirty&&!await confirmAction('放弃还没保存的资料？','继续操作会丢掉这次填写的内容。','放弃修改'))return;
  if(action!=='delete-knowledge'){state.editingKnowledge=action==='new-knowledge'?null:id;return renderKnowledgeDialog();}
  if(!(await confirmAction('删除这条引用资料？','引用该资料的作品会重新进入待审核状态。','删除资料')))return;await api(`/knowledge/${encodeURIComponent(id)}`,{method:'DELETE'});state.dialogDirty=false;await refreshState();return renderKnowledgeDialog();
case 'review':await saveNow();return renderReviewDialog();
case 'run-review':return submitJob('review',{});
case 'export':await saveNow();return renderExport();
case 'douyin-package':{
  const job=state.jobs.find(record=>record.id===id);
  if(!douyinButton(job))throw new Error('请先选择一条已保存的成片。');
  const project=state.project?.id===job.project_id?state.project:state.projects.find(record=>record.id===job.project_id);
  pause();
  const {openDouyinPackage}=await import('./douyin.js');
  return openDouyinPackage({job,project});
}
case 'package':return submitJob('package',{});
case 'cancel-browser-export':state.browserExport?.controller.abort(new DOMException('已取消导出','AbortError'));return;
case 'download-browser-export':return downloadBrowserExport();
case 'watch-render':{const j=state.jobs.find(j=>j.id===id);
  if(!j?.result?.video_url||state.browserExport)return;
  if(j.project_id!==state.project?.id||state.view!=='create'||(window.StudioLayers&&state.dialogView))await selectProject(j.project_id);
  else if(state.dialogDirty){
    if(!await confirmAction('离开当前编辑？','还没保存的修改会丢失。','离开并播放'))return;
    state.dialogDirty=false;
  }
  if(j.project_id!==state.project?.id||state.view!=='create'||state.browserExport||state.dialogDirty)return;
  if(!currentOutputs().some(item=>item.id===id)){toast('这条成片已变化，请重新打开。');return;}
  await closeDialog(true);state.chatResultView='video';state.previewJobId=id;state.step='finish';state.view='create';renderEditor();return;}
case 'cancel-job':{if(state.jobActionBusy.has(id))return;forgetCreativeFollowup(id);state.jobActionBusy.add(id);state.autoExportJobs.delete(id);forgetSimpleExport(id);const context=state.pipelineAudio.get(id);state.pipelineAudio.delete(id);if(context&&context.state!=='closed')await context.close().catch(()=>{});try{await api(`/jobs/${encodeURIComponent(id)}/cancel`,{method:'POST'});state.advanceErrors.delete(id);await refreshState(!state.dirty);toast('任务已停止，已有结果保留。');}finally{state.jobActionBusy.delete(id);}return;}
case 'resume-job':state.advanceErrors.delete(id);state.advanceLast.delete(id);if(state.view==='create')refreshChatFragments();void advanceQueue();return;
case 'retry-job':return retryJob(id);
case 'fork-job':return forkJob(id);
case 'continue-render':return continuePipelineRender(id);
case 'discover-provider':return discoverProvider(id,{save:true});
case 'test-provider':return verifyProvider(id);
case 'reset-reasoning':return resetReasoningSettings(button);
case 'refresh-jobs':return refreshState(!state.dirty);
}}
async function handleSubmit(form){const fd=new FormData(form),value=k=>String(fd.get(k)||'');switch(form.getAttribute('id')){
case 'seriesForm':return saveSeriesForm(form,value);
case 'outcomesForm':return saveProjectOutcomes(form);
case 'actingForm':return saveActingForm(form,value);
case 'companyForm':case 'companyActorForm':return saveCompanyForm(form,fd);
case 'accountForm':return updateAccount('password',fd);
case 'simpleChatForm':return sendChatMessage();
case 'conversationRenameForm':{try{const result=await renameConversation(state.historyRenameId,value('title'));if(result){$('#conversationRenameDialog').close();state.historyRenameId=null;toast('对话标题已更新');}}catch(error){$('#conversationRenameError').textContent=error.message;}return;}
case 'loginForm':location.assign('/signin-with-chatgpt');return;
case 'newProjectForm':return goHome();
case 'projectCheckpointForm':{await saveNow();await api(`/projects/${encodeURIComponent(state.project.id)}/versions`,{method:'POST',data:{label:value('label').trim()||`命名稿 · v${state.project.revision}`}});state.dialogDirty=false;await renderProjectHistory();toast('当前稿已存为检查点。');return;}
case 'productionIssueForm':{const issue={stage:value('stage'),severity:value('severity'),message:value('message').trim()};if(!issue.message)throw new Error('请写明实际发现的问题。');if(value('scene_id'))issue.scene_id=value('scene_id');if(value('clip_id'))issue.clip_id=value('clip_id');if(value('time_seconds').trim()){const time=Number(value('time_seconds'));if(!Number.isFinite(time)||time<0)throw new Error('请输入有效的剪辑时间。');issue.time_seconds=time;}return submitProductionReview('add',{issue});}
case 'productionResolutionForm':if(fd.get('checked')===null)throw new Error('请先核对当前稿的处理结果。');if(!value('resolution').trim())throw new Error('请说明修改内容与核对结果。');return submitProductionReview('resolve',{issueId:value('issue_id'),resolution:value('resolution').trim()});
case 'workflowReviewForm':if(fd.get('checked')===null)throw new Error('请先完成审阅并勾选确认。');return submitWorkflow(value('stage'),'approve',value('note'),{acknowledgeRequirements:fd.get('acknowledge_requirements')==='true'});
case 'splitClipForm':{splitClip(value('id'),Number(value('seconds')));state.dialogDirty=false;await closeDialog(true);renderEditor();return;}
case 'settingsForm':return saveSettingsForm(form);
case 'actorForm':{if(form.inert||state.appearanceBusy)return;const section=window.XiaoduPeople?.section();const id=value('id'),a=actor(id),payload={name:value('name'),role:value('role'),look:value('look'),scenes:value('scenes'),performance:value('performance')};if(!a.voice?.locked)payload.voice={label:value('voice_label'),voiceId:value('voice_id'),...((value('voice_model')||a.voice?.model!=null)?{model:value('voice_model')}:{}),speed:Number(value('voice_speed')),volume:Number(value('voice_volume')),pitch:Number(value('voice_pitch'))};if(value('portrait_asset_id')){payload.portrait_asset_id=value('portrait_asset_id');payload.preview_asset_id=value('portrait_asset_id');}const voiceChanged=id==='xiaodu'&&payload.voice&&['provider','model','voiceId','speed','volume','pitch'].some(key=>key in payload.voice&&JSON.stringify(payload.voice[key])!==JSON.stringify(a.voice?.[key]));form.inert=true;try{await saveNow();await api(`/actors/${encodeURIComponent(id)}`,{method:'PATCH',data:payload});if(voiceChanged)delete state.providerVerification.tts;await refreshState();toast('角色已保存。');if(state.dialogView==='actors'&&form===$('#actorForm')){state.dialogDirty=false;return renderActorsDialog(id,section);}}finally{form.inert=false;}return;}
case 'lessonSourceForm':return addLessonSource(fd);
case 'knowledgeForm':{const id=value('id'),data=Object.fromEntries(['title','content','url','region','effective_date','expiry_date','status'].map(k=>[k,value(k)]));await api(`/knowledge${id?'/'+encodeURIComponent(id):''}`,{method:id?'PATCH':'POST',data});state.editingKnowledge=null;state.dialogDirty=false;await refreshState();toast('引用资料已保存。');return renderKnowledgeDialog();}
case 'reviewForm':await saveNow();await api(`/projects/${encodeURIComponent(state.project.id)}/review`,{method:'POST',data:{decision:value('decision'),note:value('note'),reviewer:value('reviewer'),expected_revision:state.project.revision}});localStorage.setItem(scopedKey('xiaodu-reviewer'),value('reviewer'));state.dialogDirty=false;await refreshState();toast('审核结论已保存。');return renderReviewDialog();
case 'exportForm':{const [width,height]=value('resolution').split(',').map(Number),options={width,height,fps:Number(value('fps'))||25,engine:'frame'};state.dialogDirty=false;const source=!state.dirty&&!state.saving&&!state.conflict?pendingPipelineRender():null;return source?continuePipelineRender(source.id,options):startBrowserExport(options);}
case 'topicSetupForm':await saveNow();return makeVideo();
}}
async function poll(){
  if(state.polling||state.projectActionBusy||!state.project)return;
  // The visibilitychange handler performs a fresh read on return. Keep active productions moving.
  if(document.hidden&&!state.browserExport&&!state.jobs.some(j=>['queued','running'].includes(j.status)||awaitingRender(j)))return;
  state.polling=true;const epoch=state.dataEpoch;try{const response=await api('/jobs');if(epoch!==state.dataEpoch)return;const jobs=response.filter(j=>!state.deletedProjectIds.has(j.project_id));state.connected=true;const shelfChanged=jobs.length!==state.jobs.length||jobs.some((j,i)=>state.jobs[i]?.id!==j.id||state.jobs[i]?.status!==j.status||state.jobs[i]?.result?.video_url!==j.result?.video_url);let terminalChange=false,reviewChange=false;for(const j of jobs){if(j.server_managed===true||['completed','failed','cancelled'].includes(j.status))state.advanceErrors.delete(j.id);const old=state.seenJobs.get(j.id);if(old&&old!==j.status&&['completed','failed','cancelled'].includes(j.status)){if(j.project_id===state.project.id){terminalChange=true;reviewChange=j.kind==='review';}if(j.status==='completed')toast(awaitingRender(j)?'视频已生成，正在准备导出':`${jobNames[j.kind]||'任务'}已完成`);if(j.status==='failed'&&!j.script_recovery&&!j.drama_requires_rewrite)toast(`${jobNames[j.kind]||'任务'}：${voicePaddingState(j)?voicePaddingMessage(j,voicePaddingState(j)):j.error||j.message}`,'error',8000);if(['failed','cancelled'].includes(j.status)){state.autoExportJobs.delete(j.id);forgetSimpleExport(j.id);const context=state.pipelineAudio.get(j.id);if(context){void context.close().catch(()=>{});state.pipelineAudio.delete(j.id);}}}state.seenJobs.set(j.id,j.status);}state.jobs=jobs;if(terminalChange){if(!state.dirty&&!state.saving){await refreshState(true);if(hasNativeOutput()&&!activeProduction()&&!isDirectorProject())state.step='finish';if(state.view==='create')renderCreatePage();if(reviewChange&&state.dialogView==='review'&&!state.dialogDirty)renderReviewDialog();}else{await refreshState(false);showError('生成任务有新结果，请先保存当前编辑再载入。');}}if(shelfChanged&&state.dialogView==='studio-library')$('#studioShelf')?.dispatchEvent?.(new Event('shelf-jobs'));rememberJobDetails();renderHeader();renderStatus();if(state.view==='works'&&state.worksFilter==='tasks'){refreshWorksJobs();}if(state.view==='create'&&!state.advancedEditor){refreshSimpleTask();refreshChatFragments();syncChatStream();}if(state.view==='create'&&state.step==='generate'&&state.advancedEditor){const task=$('#currentTask'),j=currentJobs().find(j=>['pipeline','voice','video'].includes(j.kind));if(task&&j){const html=jobCard(j);if(task.innerHTML!==html)task.innerHTML=html;}}await handleScriptFollowups();}catch(e){state.connected=false;renderStatus();}finally{state.polling=false;}void advanceQueue();void maybeAutoExport();void maybeSimpleAutoExport();void handleCreativeFollowups();}
function bindWorkspaceDialog(dialog){
  dialog?.addEventListener('cancel',e=>{e.preventDefault();void closeDialog();});
  dialog?.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||e.defaultPrevented||e.isComposing)return;
    e.preventDefault();e.stopPropagation();if(!e.repeat)void closeDialog();
  });
}
function initEvents(){
 window.CutDock?.init();window.StudioLayers?.init();window.WorkPlaces?.init();
 bindWorkspaceDialog($('#workspaceDialog'));
 window.CutSuite?.init(()=>JSON.stringify([workspaceIdentity(),state.current_user?.id]));
 window.LaunchPad?.bind(files=>handleSimpleAction('import-file',{dataset:{},files}).catch(e=>toast(e.message)));
 // Handle Escape before native dialog dismissal. After several cancels
 // Chromium can deliver a non-cancelable event, bypassing dirty checks.

 $('#accountDialog')?.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&e.currentTarget.dataset.busy==='true'){e.preventDefault();e.stopPropagation();}
 });
 $('#accountDialog')?.addEventListener('close',()=>$('#accountForm').reset());
  $('#accountDialog')?.addEventListener('cancel',event=>{if(event.currentTarget.dataset.busy==='true')event.preventDefault();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&state.chatPaintTimer!==null){clearTimeout(state.chatPaintTimer);state.chatPaintTimer=null;}else if(!document.hidden){for(const entry of state.chatPresentations.values())entry.lastTick=Date.now();scheduleChatPaint();}});
 document.addEventListener('contextmenu',e=>{const row=e.target.closest?.('[data-history-id]');if(row){e.preventDefault();openHistoryMenu(row.dataset.historyId,{x:e.clientX,y:e.clientY,anchor:row.querySelector('.history-more')});return;}if(e.target.closest?.('#simpleChatMessages'))try{if(openChatQuoteMenu({x:e.clientX,y:e.clientY}))e.preventDefault();}catch(error){e.preventDefault();toast(error.message,'error');}});
 document.addEventListener('pointerdown',e=>{if(e.target.closest?.('#chatSelectionAction'))e.preventDefault();if(state.chatQuoteMenu&&!e.target.closest?.('#chatQuoteMenu'))closeChatQuoteMenu();if(state.historyMenu&&!e.target.closest?.('#conversationMenu')&&!e.target.closest?.('[data-action="history-menu"]'))closeHistoryMenu({focus:false});});
 document.addEventListener('selectionchange',updateChatSelectionAction);
 window.addEventListener('resize',()=>{closeHistoryMenu({focus:false});closeChatQuoteMenu();updateChatSelectionAction();});
 $('#workSearch')?.addEventListener('input',()=>{closeHistoryMenu({focus:false});filterWorkHistory();});
 $('#recentConversations')?.addEventListener('scroll',()=>closeHistoryMenu({focus:false}),{passive:true});
 $('#conversationRenameDialog')?.addEventListener('cancel',()=>{state.historyRenameId=null;});
 initDirectorEvents();
 document.addEventListener('play',e=>{if(['AUDIO','VIDEO'].includes(e.target?.tagName)&&!e.target.closest?.('#cutSuite .ct-frame'))pauseOtherMedia(e.target);},true);
 document.addEventListener('click',async e=>{const el=e.target.closest('button,a[data-action]');if(!el||el.disabled||el.getAttribute('aria-busy')==='true')return;try{if(el.dataset.action){e.preventDefault();el.setAttribute('aria-busy','true');await handleAction(el.dataset.action,el);}else if(el.dataset.view){e.preventDefault();await openView(el.dataset.view);}else if(el.dataset.step){e.preventDefault();await openStage(el.dataset.step);}else if(el.dataset.worksFilter){if(state.worksFilter!==el.dataset.worksFilter)state.worksSearch='';state.worksFilter=el.dataset.worksFilter;renderWorksPage();if(state.worksFilter==='deleted')await loadDeletedProjects({force:true});}else if(el.dataset.jobsScope){state.jobsScope=el.dataset.jobsScope;renderWorksPage();}}catch(err){formError(err.message);toast(err.message,'error',6500);}finally{el.removeAttribute('aria-busy');}});
 document.addEventListener('submit',async e=>{e.preventDefault();const form=e.target;if(form.dataset.busy==='true')return;form.dataset.busy='true';const controls=[...$$('button[type=submit]',form),...$$(`button[form="${form.getAttribute('id')}"]`)];controls.forEach(b=>b.disabled=true);try{await handleSubmit(form);}catch(err){formError(err.message);toast(err.message,'error',6500);}finally{form.dataset.busy='false';controls.forEach(b=>b.disabled=false);}});
 document.addEventListener('input',e=>{const el=e.target;if(el.closest('#workspaceDialog form')&&!['directorMode','directorSeries'].includes(el.name)&&!['actorManageSearch','seriesSource','seriesBranch'].includes(el.id)&&(el.id!=='seriesChoice'||el.closest('#seriesForm')?.dataset.mode==='edit'))state.dialogDirty=true;if(el.closest('#settingsForm')){handleProviderEdit(el);return;}if(el.id==='simpleChatInput'){if(state.view==='home'){state.homeDraft=el.value;}else if(state.project){state.chatDrafts[state.project.id]=el.value;}if(!e.isComposing)window.RescuePanel?.save(el);refreshWritingHint();return;}if(el.id==='simpleBrief'){recordEdit(p=>{p.settings.production_brief=el.value;});return;}if(el.id==='simpleFeedback'){state.simpleFeedback[state.project.id]=el.value;return;}if(el.dataset.projectField&&el.tagName!=='SELECT')recordEdit(p=>p[el.dataset.projectField]=el.value);if(el.dataset.projectSetting&&el.tagName==='TEXTAREA')recordEdit(p=>p.settings[el.dataset.projectSetting]=el.value);if(el.dataset.scriptField&&(isDirectorProject()||!needsScriptRewrite()))recordEdit(p=>p.script={...p.script,[el.dataset.scriptField]:el.value});if(el.hasAttribute('data-script-raw')&&(isDirectorProject()||!needsScriptRewrite()))recordEdit(p=>{p.script={...p.script,title:p.name,hook:'',body:el.value,cta:'',mode:'manual'};delete p.script.casting;});if(el.dataset.dialogueField==='text')editDialogue(el.dataset.id,'text',el.value);if(el.id==='actorManageSearch')window.XiaoduPeople?.search(el.value);if(el.id==='actorSearch'){if(e.isComposing)return;const pos=el.selectionStart;state.actorSearch=el.value;renderActorsPage();const next=$('#'+el.id);next?.focus();next?.setSelectionRange(pos,pos);}});
 document.addEventListener('change',async e=>{const el=e.target;try{
   if(el.id==='homePolish'&&state.view==='home'){
     if(state.homeSending||state.homeCreateRequest?.direct)return;
     state.homePolish=el.checked===true;
     try{localStorage.setItem(scopedKey('xiaodu-auto-polish'),state.homePolish?'on':'off');}catch{}
     refreshWritingHint();return;
   }
   if(el.dataset?.readFilter&&el.closest('.screenplay-room')){readScreenplay('filter',el);return;}
   if(el.id==='inspirationSeries'||el.id==='inspirationIndustry'){
     if(state.view!=='home'||state.homeInspiration.loading)return;
     if(el.id==='inspirationIndustry')state.inspirationIndustryId=state.industry_catalog.find(item=>item.id===el.value)?.id||'';
     else state.inspirationSeriesId=seriesFor(el.value)?.id||'';
     state.creativeInspirationFilter='all';refreshHomeInspiration();
     $('#'+el.id)?.focus({preventScroll:true});return;
   }
   if(el.id==='seriesChoice'||el.id==='seriesSource'){updateSeriesSelection(el.closest('#seriesForm'),el.id==='seriesSource');return;}
   const voiceForm=el.closest?.('#actorForm');if(voiceForm&&el.name==='voice_preset'){applyActorVoicePreset(voiceForm,el.value);return;}if(voiceForm&&['voice_id','voice_model'].includes(el.name)){const choice=voiceForm.querySelector('[name=voice_preset]');if(choice)choice.value=actorVoicePresetId({voiceId:voiceForm.querySelector('[name=voice_id]')?.value,model:voiceForm.querySelector('[name=voice_model]')?.value});state.dialogDirty=true;return;}if(el.id==='chatKind'){await handleSimpleAction('simple-kind',{dataset:{id:el.value}});return;}if(el.id==='themeSelect'){document.body.dataset.theme=el.value;localStorage.setItem(scopedKey('xiaodu-creative-theme'),el.value);renderHeader();return;}if(el.id==='filmVersion'){switchFilmVersion(el.value);return;}if(el.id==='previewOutputSelect'){state.previewJobId=el.value;renderCreatePage();return;}if(el.dataset.projectField&&el.tagName==='SELECT')recordEdit(p=>p[el.dataset.projectField]=el.value);if(['content_type','content_region'].includes(el.dataset.projectSetting)&&el.tagName==='SELECT'){recordEdit(p=>{const key=el.dataset.projectSetting;p.settings[key]=el.value;if(key==='content_type'&&el.value==='brand_intro'){p.format='口播';p.settings.casting_mode='auto';}},{render:true});return;}if(el.dataset.projectSetting&&el.tagName==='SELECT')recordEdit(p=>p.settings[el.dataset.projectSetting]=el.dataset.projectSetting==='planned_duration'?Number(el.value):el.value);if(el.dataset.dialogueField==='actor_id'){editDialogue(el.dataset.id,'actor_id',el.value);renderCreatePage();}if(el.name==='manual_casting'){setCastingMode(el.checked?'manual':'auto');return;}if(el.name==='cast_actor_ids'){const selected=$$('#topicSetupForm [name=cast_actor_ids]:checked').map(n=>n.value);setCastingMode('manual',selected);return;}if(el.name==='source_ids'){const selected=$$('#pageContent [name=source_ids]:checked').map(n=>n.value);recordEdit(p=>p.script={...p.script,source_ids:selected});}if(el.closest?.('#settingsForm')){handleProviderEdit(el);return;}if(el.id==='assetFileInput'){const photo=el.files[0];el.value='';await uploadPortrait(photo);}if(el.id==='creativeReferenceInput'){await uploadCreativeReferences(Array.from(el.files||[]));el.value='';}}catch(err){formError(err.message);toast(err.message,'error',6500);}});
 document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key?.toLowerCase()==='k'&&!e.isComposing&&!e.altKey&&!e.shiftKey&&!state.dialogView&&!(window.StudioLayers?window.StudioLayers.hasOther():document.querySelector('dialog[open]'))){e.preventDefault();openJump();return;}if(rehearsalKey(e)||handleHistoryMenuKey(e)||handleChatQuoteKey(e))return;if(e.key==='Escape'&&state.historyOpen&&!document.querySelector('dialog[open]')?.open){e.preventDefault();toggleHistory(false);$('.topbar .history-toggle')?.focus();return;}if(e.key==='Tab'&&state.historyOpen&&!document.querySelector('dialog[open]')?.open){const focusable=Array.from($('#workspaceSidebar')?.querySelectorAll?.('button:not([disabled]),a[href],input:not([disabled])')||[]).filter(item=>item.offsetParent!==null),first=focusable[0],last=focusable[focusable.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();return;}if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();return;}}if(e.target?.id==='simpleChatInput'&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();void sendChatMessage();return;}const tab=e.target.closest?.('[role=tab][data-step]');if(tab&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){const tabs=$$('[role=tab][data-step]',tab.closest('[role=tablist]')),index=tabs.indexOf(tab),next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(index+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;e.preventDefault();tabs.forEach((item,i)=>item.tabIndex=i===next?0:-1);tabs[next]?.focus();return;}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();if((window.StudioLayers?window.StudioLayers.hasOther():document.querySelector('dialog[open]')?.open)||state.dialogView)return;
    if(state.view==='settings')saveSettingsForm($('#settingsForm')).catch(err=>formError(err.message));
    else if(state.view==='create'&&state.project&&state.dirty)saveNow().then(()=>{if(!state.conflict&&!state.dirty)toast('作品已保存');}).catch(()=>{});
    else toast(unsentDrafts()?'文字仍在输入框，发送后才会提交。':'当前没有待保存的改动。');}});
 $('#confirmDialog').addEventListener('cancel',e=>{e.preventDefault();resolveConfirm(false);});document.addEventListener('visibilitychange',()=>{if(!document.hidden){void poll();}});window.addEventListener('beforeunload',e=>{if(state.dirty||state.pageDirty||state.dialogDirty||window.StudioLayers?.unsaved()||window.CutDock?.unsaved()||unsentDrafts()||state.browserExport||state.autoExportJobs.size||state.simpleExportJobs.size){e.preventDefault();e.returnValue='';}});
}
// Director workspace: editable stages share the same persisted project and media.
const directorStages=[['topic','选题','处境与观众期待'],['dialogue','剧本','钩子、铺垫与兑现'],['storyboard','分镜','同框与场面调度'],['generate','镜头','逐镜生成与选版'],['edit','剪辑','节奏、字幕与声音'],['finish','交付','审片与成片导出']];
const directorOpenings={auto:'按题材自动安排',cold_open:'从现场发生的事开场',question:'具体问题开场',brand_intro:'品牌介绍开场',none:'自然进入，不设开场段'};
const directorEndings={auto:'按剧情自然收束',payoff:'兑现伏笔 / 反转落点',cliffhanger:'留下下一集悬念',reflection:'情绪余味 / 人物选择',soft_cta:'内容结束后轻引导',none:'直接结束'};
const directorStyles={grounded:'生活质感',warm:'温情克制',dry_comedy:'冷幽默',suspense:'悬念推理',satire:'轻讽刺',documentary:'纪实观察'};
const directorBeats={hook:'开场钩子',setup:'铺垫',conflict:'矛盾升级',turn:'认知转折',payoff:'兑现',ending:'结尾余味',explain:'事实解释',reaction:'人物反应'};
function isDirectorProject(p=state.project){return Number(p?.settings?.story_workflow_version)>=2;}
function directorOptions(p=state.project){return {story_workflow_version:2,opening_strategy:p?.settings?.opening_strategy||'auto',ending_strategy:p?.settings?.ending_strategy||'auto',narrative_style:p?.settings?.narrative_style||'grounded'};}
function workflowStage(stage){return state.project?.workflow?.stages?.[stage]||{status:'pending'};}
function stageApproved(stage){return workflowStage(stage).status==='approved'&&!state.dirty&&(!isDirectorProject()||!needsScriptRewrite());}
function visibleActors(s){return knownCast(s?.visible_actor_ids||s?.direction?.visible_actor_ids||[s?.actor_id]);}
function sceneMedia(s){const media=asset(s?.video_asset_id)||asset(s?.asset_id);return media?.kind==='video'&&safeUrl(media.url)?media:null;}
function timelineVideos(p=state.project){return (p?.clips||[]).filter(c=>c.track==='video'&&c.enabled!==false).slice().sort((a,b)=>Number(a.start)-Number(b.start));}
function clipVideoMedia(c){const media=asset(c?.asset_id);return media?.kind==='video'&&safeUrl(media.url)?media:null;}
function nextTimelineVideo(id){const clips=timelineVideos(),index=clips.findIndex(c=>c.id===id);return clips.slice(index+1).find(c=>clipVideoMedia(c));}
function timelinePreviewMediaMarkup(clip){
  const media=clipVideoMedia(clip);
  if(media)return `<video id="timelineVideo" src="${esc(safeUrl(media.url))}" controls playsinline preload="metadata" aria-label="当前剪辑连续预览" data-clip-id="${esc(clip.id)}"></video><div id="timelineCaption" class="timeline-caption" hidden></div>`;
  if(!clip)return `<div class="preview-placeholder">${icon('video')}<strong>镜头素材完成后可连续预览</strong></div>`;
  const reference=asset(clip.asset_id),shot=scene(clip.scene_id),url=reference?.kind==='image'?safeUrl(reference.url):projectActorPortrait(shot?.actor_id);
  return `<div class="preview-placeholder timeline-reference" role="status">${url?`<img src="${esc(url)}" alt="${esc(clip.title||shot?.title||'当前镜头')}分镜参考图">`:icon('image')}<strong>分镜参考，待生成视频</strong><p>该镜头尚无视频素材。生成后可修剪、试听与连续播放。</p><button class="btn small" data-step="generate">制作镜头</button></div>`;
}
function currentTimelineReady(){const clips=timelineVideos();return Boolean(clips.length&&clips.every(c=>clipVideoMedia(c)&&!scene(c.scene_id)?.media_stale&&!c.stale));}
function localWorkflowStale(stages){if(!isDirectorProject())return;state.project.workflow||={};state.project.workflow.stages||={};for(const stage of stages){const entry=state.project.workflow.stages[stage]||{};state.project.workflow.stages[stage]={...entry,status:['approved','stale'].includes(entry.status)?'stale':'pending'};}}
function directorWorkflowGateMarkup(stage){
  if(state.dirty)return '<div class="notice" style="margin-bottom:16px" role="status">正在保存当前修改；保存后自动更新阶段确认与质量检查。</div>';
  if(stage==='storyboard')return stageApproved('script')?'':'<div class="notice warn" style="margin-bottom:16px">可先编排分镜；提交视频生成前，需要确认当前剧本与分镜。<button class="btn small ghost" data-step="dialogue">审读剧本</button></div>';
  if(stage==='generate'&&(!stageApproved('script')||!stageApproved('storyboard')))return `<div class="notice warn" style="margin-bottom:16px">当前剧本${stageApproved('script')?'已确认':'待确认'}，分镜${stageApproved('storyboard')?'已确认':'待确认'}。确认后才提交付费生成。<div class="row wrap" style="margin-top:8px"><button class="btn small" data-step="dialogue">审读剧本</button><button class="btn small" data-step="storyboard">确认分镜</button></div></div>`;
  return '';
}
function directorStageCompletion(){const p=state.project,rewrite=needsScriptRewrite(p);return {topic:Boolean(p.topic_id||p.script?.body),dialogue:!rewrite&&workflowStage('script').status==='approved',storyboard:!rewrite&&workflowStage('storyboard').status==='approved',generate:p.scenes?.length>0&&p.scenes.every(s=>sceneMedia(s)&&!s.media_stale),edit:currentTimelineReady(),finish:!rewrite&&workflowStage('final').status==='approved'};}
// Saving replaces the project's derived workflow, so update its visible feedback
// without recreating textareas, open direction panels, or a playing video.
function refreshDirectorFeedback(){
  if(!state.advancedEditor||!isDirectorProject()||state.view!=='create')return;
  const root=$('#pageContent');if(!root)return;
  for(const el of $$('[data-workflow-quality]',root))el.outerHTML=directorQualityMarkup({compact:el.dataset.workflowQuality==='compact'});
  for(const el of $$('[data-workflow-stage]',root))el.outerHTML=stageReviewMarkup(el.dataset.workflowStage);
  for(const el of $$('[data-workflow-gate]',root))el.innerHTML=directorWorkflowGateMarkup(el.dataset.workflowGate);
  for(const el of $$('[data-workflow-header-action]',root))el.innerHTML=directorHeaderAction();
  const done=directorStageCompletion();
  for(const el of $$('.director-stepper [data-step]',root)){const id=el.dataset.step,index=directorStages.findIndex(([key])=>key===id);el.classList.toggle('completed',Boolean(done[id]));const number=$('.step-number',el);if(number)number.innerHTML=done[id]&&state.step!==id?icon('check'):String(index+1);}
  const canGenerate=canEditCurrent()&&stageApproved('script')&&stageApproved('storyboard'),pending=(state.project.scenes||[]).filter(s=>!sceneMedia(s)||s.media_stale);
  for(const el of $$('[data-action="generate-scene"],[data-action="generate-selected"]',root))el.disabled=!canGenerate;
  for(const el of $$('[data-action="generate-pending"]',root)){el.disabled=!canGenerate||!pending.length;el.innerHTML=icon('video')+' 生成待更新镜头'+(pending.length?`（${pending.length}）`:'');}
  for(const el of $$('[data-action="prepare-voice"]',root))el.disabled=!canGenerate||!providerReady('tts');
  for(const el of $$('[data-action="export"]',root))el.disabled=!currentTimelineReady();
  if(state.step==='finish'){refreshProductionReviewPanel();if(!state.dirty)void loadProductionReview();}
}
function projectActorPortrait(id){const a=actor(id),snapshot=state.project?.settings?.actor_visual_snapshots?.[id];return safeUrl(asset(snapshot?.portrait_asset_id)?.url||a?.portrait_url||a?.preview_url);}

function directorSelect(id,label,setting,choices,current){return `<div class="field"><label for="${id}">${label}</label><select id="${id}" data-project-setting="${setting}">${Object.entries(choices).map(([value,text])=>`<option value="${value}"${current===value?' selected':''}>${esc(text)}</option>`).join('')}</select></div>`;}
function openingSummary(p=state.project){const choice=p.settings?.opening_strategy||'auto';if(choice!=='auto')return directorOpenings[choice]||directorOpenings.auto;return p.format==='口播'?'用具体问题或可验证的结果开场':p.format==='小故事'?'从一件日常小事或异常细节进入':'先说清出了什么事，再让人物做选择';}
function endingSummary(p=state.project){const choice=p.settings?.ending_strategy||'auto';if(choice!=='auto')return directorEndings[choice]||directorEndings.auto;return p.format==='短剧'||p.format==='漫剧'?'兑现本集变化，需要连载时留下悬念':p.format==='口播'?'交付一个可执行的判断或下一步':'让人物的选择、反应或余味结束故事';}
function directorBookendsMarkup(){return `<section class="brand-bookends adaptive-bookends" aria-label="按题材安排开场与结尾"><div class="row spread"><strong>${icon('video')} 本片的开场与结尾</strong><span class="pill accent">${esc(state.project.format)} · 自适应</span></div><div class="bookend-lines"><div><span class="bookend-tag">开场</span><p>${esc(openingSummary())}</p></div><div><span class="bookend-tag">结尾</span><p>${esc(endingSummary())}</p></div></div><p class="hint">人物与品牌保持一致。全片时长留给故事，开场和结尾可以逐集改写。</p></section>`;}
function directorQualityMarkup({compact=false}={}){const report=state.project?.workflow?.quality,findings=Array.isArray(report?.findings)?report.findings:[];return `<section class="craft-check${compact?' compact':''}" data-workflow-quality="${compact?'compact':'full'}" aria-label="故事质量检查"><div class="row spread wrap"><h3>${icon('shield')} 故事质量检查</h3><span class="pill">结构规则 · 人工判断</span></div><p class="hint">检查钩子、因果、铺垫与兑现、同框调度。传播表现需要发布后的真实数据验证。</p>${state.dirty?'<p class="hint" role="status" style="margin-top:12px">修改正在保存，质量检查将在保存后更新。</p>':findings.length?`<div class="craft-findings">${findings.slice(0,compact?3:20).map(f=>`<div class="craft-finding ${esc(f.level)}"><span class="finding-mark">${icon(f.level==='error'?'info':f.level==='warning'?'eye':'check')}</span><div class="grow"><strong>${esc(f.message)}</strong>${f.evidence?`<p class="hint">依据：${esc(typeof f.evidence==='string'?f.evidence:JSON.stringify(f.evidence))}</p>`:''}${f.suggestion?`<p>${esc(f.suggestion)}</p>`:''}${f.stage||f.scene_id?`<button class="btn small ghost" data-action="production-locate" data-stage="${esc(f.stage||'storyboard')}" data-scene-id="${esc(f.scene_id||'')}" data-field="${esc(f.field||'')}"${Number.isInteger(f.line)?` data-line="${f.line}"`:''}>去${productionStageLabels[f.stage]||'分镜'}修改</button>`:''}</div></div>`).join('')}</div>`:`<div class="craft-empty"><span>${icon('eye')}</span><p>${hasDraftContent()?'当前没有返回结构问题。仍需审读人物动机、台词分寸和反转的可信度。':'先写故事，再检查每个决定是否有原因、每个铺垫是否得到回应。'}</p></div>`}${!state.dirty&&compact&&findings.length>3?`<button class="btn small ghost" data-step="dialogue">查看全部 ${findings.length} 项</button>`:''}</section>`;}
function stageReviewMarkup(stage){const entry=workflowStage(stage),labels={empty:'尚未准备',pending:'待人工确认',approved:'已确认',stale:'修改后需重新确认'},names={script:'剧本',storyboard:'分镜',final:'成片'},checks={script:'已审读开场、人物动机、台词、铺垫与结尾；涉及的事实依据已核对。',storyboard:'已核对出镜人物、同框站位、互动、视线和镜头衔接。',final:'已完整播放当前剪辑，核对台词、声线、人物、字幕与画面连续性。'};return `<section class="stage-review" data-workflow-stage="${stage}" aria-label="${names[stage]}确认"><div class="row spread wrap"><div><strong>${names[stage]}确认</strong><p class="hint">${checks[stage]}</p></div><span class="pill ${entry.status==='approved'?'good':entry.status==='stale'?'warn':''}">${labels[entry.status]||'待人工确认'}</span></div><div class="row wrap" style="margin-top:12px"><button class="btn ${entry.status==='approved'?'':'primary'}" data-action="workflow-review" data-id="${stage}"${activeProduction()||state.browserExport||stage==='final'&&(!currentTimelineReady()||!productionReviewCurrent()?.report?.ready_for_final)||stage==='script'&&!hasDraftContent()||stage==='storyboard'&&!state.project.scenes?.length?' disabled':''}>${icon(entry.status==='approved'?'edit':'check')}${entry.status==='approved'?'重新审阅':'确认'+names[stage]}</button>${entry.approved_at?`<span class="hint">${fmtDate(entry.approved_at)}</span>`:''}</div></section>`;}
function directorHeaderAction(){if(activeProduction())return `<button class="btn" data-step="generate">${icon('clock')}${esc(productionBusyLabel(activeProduction()))}</button>`;if(state.step==='topic')return `<button class="btn primary" data-action="write-script"${providerReady('llm')&&canEditCurrent()?'':' disabled'}>${icon('script')} 生成剧本</button>`;if(state.step==='dialogue')return `<button class="btn primary" data-step="storyboard">${icon('layout')} 编排分镜</button>`;if(state.step==='storyboard')return `<button class="btn primary" data-step="generate">${icon('video')} 准备镜头制作</button>`;if(state.step==='generate')return `<button class="btn primary" data-step="edit">${icon('scissors')} 进入剪辑</button>`;if(state.step==='edit')return `<button class="btn primary" data-step="finish">${icon('eye')} 审看与交付</button>`;return `<button class="btn primary" data-action="export"${currentTimelineReady()?'':' disabled'}>${icon('download')} 导出当前剪辑</button>`;}
function renderCreatePage(){if(!state.advancedEditor)return renderSimpleCreatePage();if(!isDirectorProject())return legacyRenderCreatePage();rememberJobDetails();const p=state.project,done=directorStageCompletion();if(!directorStages.some(([id])=>id===state.step))state.step='topic';const renderers={topic:renderDirectorTopic,dialogue:renderDirectorScript,storyboard:renderDirectorStoryboard,generate:renderDirectorGenerate,edit:renderDirectorEdit,finish:renderDirectorFinish};$('#pageContent').innerHTML=pageHeader(p.name,'讲清客户托付的事和子都解决的难题',`${seriesActions(p)}<button class="btn" data-action="project-history">${icon('history')} 稿件历史</button>`+`<span class="workflow-action-slot" data-workflow-header-action>${directorHeaderAction()}</span>`)+`<div class="director-context"><span>${icon('video')}${esc(p.format)}</span><span>${esc(directorStyles[p.settings?.narrative_style]||directorStyles.grounded)}</span><span>${storyTiming(p)}</span><span class="director-save-note">${icon('history')} 各阶段可修改，原有素材和版本保留</span></div>`+(activeProduction()?`<div class="notice" style="margin-bottom:18px">${esc(productionBusyLabel(activeProduction()))}。制作期间暂时锁定当前稿，请保持页面打开。</div>`:'')+`<div id="draftUpdateNotice">${draftUpdateMarkup()}</div><div class="stepper director-stepper" role="tablist" aria-label="导演工作流">${directorStages.map(([id,name,note],i)=>`<button class="step-tab ${done[id]?'completed':''}" role="tab" aria-selected="${state.step===id}" tabindex="${state.step===id?0:-1}" data-step="${id}"><span class="step-number">${done[id]&&state.step!==id?icon('check'):i+1}</span><span><span class="step-title">${name}</span><span class="step-note">${note}</span></span></button>`).join('')}</div><div class="create-grid director-grid${state.step==='edit'?' editing-grid':''}"><section class="creation-panel" aria-label="${esc(directorStages.find(s=>s[0]===state.step)[1])}">${renderers[state.step]()}</section>${previewMarkup()}</div>`;if(state.step==='edit')bindTimelinePreview();if(state.step==='finish')void loadProductionReview();if(state.locateScene){const target=$(`[data-board-scene="${state.locateScene}"]`);target?.scrollIntoView({block:'center'});state.locateScene=null;}}
function renderDirectorTopic(){const p=state.project,editable=canEditCurrent();return `<div class="panel-intro"><span class="section-kicker">故事从这里开始</span><h2>先找到值得讲的那件事</h2><p>具体的人、眼前的难处、一次改变。把观众想知道的事，写成一个能拍出来的故事。</p></div>${failedDraftTaskMarkup(['topics'])}<form id="topicSetupForm"><fieldset${editable?'':' disabled'} class="plain-fieldset">${contentSetupMarkup(p)}<div class="field"><label for="projectName">作品主题</label><input id="projectName" data-project-field="name" value="${esc(p.name)}" maxlength="160" required placeholder="例如：老员工把辞职信压在一张过期饭票下面"></div><div class="field"><label for="productionBrief">故事方向</label><textarea id="productionBrief" data-project-setting="production_brief" rows="4" maxlength="1000" placeholder="谁想得到什么？被什么拦住？哪个生活细节能成为转折的线索？">${esc(p.settings?.production_brief||'')}</textarea></div>${editorialBriefMarkup(editable)}<div class="two-col"><div class="field"><label for="storyFormat">内容形式</label><select id="storyFormat" data-project-field="format"${contentType(p)==='brand_intro'?' disabled':''}>${['漫剧','短剧','情景剧','口播','小故事'].map(f=>`<option${p.format===f?' selected':''}>${f}</option>`).join('')}</select></div>${directorSelect('narrativeStyle','叙事风格','narrative_style',directorStyles,p.settings?.narrative_style||'grounded')}</div><div class="two-col">${directorSelect('openingStrategy','开场方式','opening_strategy',directorOpenings,p.settings?.opening_strategy||'auto')}${directorSelect('endingStrategy','收尾方式','ending_strategy',directorEndings,p.settings?.ending_strategy||'auto')}</div>${directorBookendsMarkup()}<div class="two-col"><div class="field">${flexibleDrama(p)?'<label>故事时长</label><span class="hint">按完整剧情自动分段，配音后核对实际时长。</span>':`<label for="plannedDuration">目标时长</label><select id="plannedDuration" data-project-setting="planned_duration">${durationChoices(p).map(n=>`<option value="${n}"${Number(p.settings?.planned_duration||30)===n?' selected':''}>${n} 秒</option>`).join('')}</select><span class="hint">时长用于整部故事，配音后检查真实长度。</span>`}</div><div class="field"><label for="happywanResolution">生成画质</label><select id="happywanResolution" data-project-setting="happywan_resolution"><option value="720P"${p.settings?.happywan_resolution!=='1080P'?' selected':''}>720P</option><option value="1080P"${p.settings?.happywan_resolution==='1080P'?' selected':''}>1080P</option></select></div></div>${castingSetupMarkup()}<details class="detail-section"><summary>选题方向、视听风格与引用资料</summary><div class="field"><label for="topicDirection">选题方向（可选）</label><textarea id="topicDirection" data-project-setting="topic_direction" rows="2" maxlength="1000" placeholder="例如：小店经营、人事沟通、家庭生意。留空可探索不同领域。">${esc(p.settings?.topic_direction||'')}</textarea></div>${directorSelect('effectsStyle','视听包装','effects_style',{auto:'随剧情选择',subtle:'克制专业',story:'剧情增强',off:'关闭剧情特效'},p.settings?.effects_style||'subtle')}<div class="field"><label for="storyNotes">视听要求（可选）</label><textarea id="storyNotes" data-project-setting="effects_brief" maxlength="1000" rows="2" placeholder="例如：餐馆打烊后的自然光，留两秒沉默给人物反应。">${esc(p.settings?.effects_brief||'')}</textarea></div>${sourceChecks()}<button class="btn small" type="button" data-action="sources">${icon('book')} 管理引用资料</button></details></fieldset><div class="panel-actions"><button class="btn" type="button" data-action="suggest-topics"${editable&&providerReady('llm')?'':' disabled'}>${icon('spark')} 探索不同选题</button><button class="btn primary" type="button" data-action="write-script"${editable&&providerReady('llm')?'':' disabled'}>${icon('script')} 生成剧本初稿</button></div></form>${topicSuggestionsMarkup(editable)}`;}
function storyDesignMarkup(editable){const design=state.project.script?.story_design||{},fields=[['audience_situation','观众的处境','观众为什么会认出这是自己的难处？'],['premise','一句话故事','具体人物、处境和矛盾'],['stake','人物的代价','不解决会失去什么？'],['hook','开场钩子','观众为什么会继续看？'],['viewer_promise','观众期待','本片承诺揭开或解决什么？'],['setup','前文铺垫','提前放下哪条可回看的线索？'],['turn','转折','新信息如何改变人物的判断？'],['payoff','伏笔兑现','结尾如何回应前文？'],['ending','结尾落点','人物有了什么变化或留下什么余味？']];return `<details class="detail-section story-design"><summary>故事设计 · 导演说明</summary><p class="hint">这里的说明用于创作与审稿；实际配音使用下方的角色台词。</p><fieldset${editable?'':' disabled'} class="plain-fieldset"><div class="two-col">${fields.map(([key,label,placeholder])=>`<div class="field"><label for="storyDesign_${key}">${label}</label><textarea id="storyDesign_${key}" data-story-field="${key}" rows="2" maxlength="800" placeholder="${placeholder}">${esc(design[key]||'')}</textarea></div>`).join('')}</div></fieldset></details>`;}
function renderDirectorScript(){const p=state.project,editable=canEditCurrent();return `<div class="panel-intro"><span class="section-kicker">编剧桌</span><h2>让转折长在故事里面</h2><p>先读一遍人物的目标、选择和后果。每句台词都可以改，镜头安排在下一步细化。</p></div>${failedDraftTaskMarkup(['script','storyboard'])}${directorBookendsMarkup()}${screenplayEntry(p)}${writersReviewMarkup(p)}${editorialBriefMarkup(editable,{readOnly:true})}${storyBeatsMarkup(editable)}${storyDesignMarkup(editable)}${directorQualityMarkup()}${castingResultMarkup()}${dialogueBudgetMarkup()}${p.scenes?.length?`<div class="dialogue-list">${p.scenes.map((s,i)=>dialogueRowMarkup(s,i,editable)).join('')}</div><div class="row spread wrap" style="margin-top:16px"><button class="btn small" data-action="add-dialogue"${editable?'':' disabled'}>${icon('plus')} 添加对白</button><button class="btn" data-action="write-script"${editable&&providerReady('llm')?'':' disabled'}>${icon('refresh')} 改写一稿</button></div>`:`<div class="field"><label for="scriptText">角色对白</label><textarea id="scriptText" data-script-raw rows="10"${editable?'':' disabled'} placeholder="老板：小都，帮我把货款催回来。别说是我让你打的。\n小都：您跟对方说过不催？">${esc([p.script?.hook,p.script?.body,p.script?.cta].filter(Boolean).join('\n'))}</textarea><span class="hint">一行一句，使用“角色名：台词”。</span></div><div class="row wrap"><button class="btn" data-action="write-script"${editable&&providerReady('llm')?'':' disabled'}>${icon('spark')} AI 编剧</button><button class="btn primary" data-action="split-dialogue"${editable?'':' disabled'}>整理角色对白</button></div>`}<details class="detail-section"><summary>本稿引用资料</summary><fieldset class="plain-fieldset"${editable?'':' disabled'}>${sourceChecks()}</fieldset><button class="btn small" data-action="sources">管理引用资料</button></details>${stageReviewMarkup('script')}<div class="panel-actions"><span class="hint">剧本确认后继续编排场面；后续仍可回来修改。</span><button class="btn" data-step="storyboard">${icon('layout')} 查看分镜</button></div>`;}
function sceneField(s,key,label,{rows=2,placeholder=''}={}){const value=s.direction?.[key]??s[key]??'';return `<div class="field"><label for="shot_${esc(s.id)}_${key}">${label}</label><textarea id="shot_${esc(s.id)}_${key}" data-scene-field="${key}" data-id="${esc(s.id)}" rows="${rows}" maxlength="2000" placeholder="${esc(placeholder)}">${esc(value)}</textarea></div>`;}
function storyboardCard(s,index){const cast=visibleActors(s),direction=s.direction||{},editable=canEditCurrent(),size=direction.shot_size||s.shot_size||'',beat=direction.beat||s.beat||'',media=sceneMedia(s);return `<article class="storyboard-card" data-board-scene="${esc(s.id)}"><div class="shot-card-head"><div class="row wrap"><span class="shot-index">${String(index+1).padStart(2,'0')}</span><h3>${esc(s.title||`镜头 ${index+1}`)}</h3><span class="pill ${cast.length>1?'accent':''}">${cast.length} 人同框</span>${media?s.media_stale?'<span class="pill warn">画面待更新</span>':'<span class="pill good">已有素材</span>':'<span class="pill">待生成</span>'}</div><div class="row"><button class="icon-btn" data-action="scene-up" data-id="${esc(s.id)}" aria-label="前移镜头 ${index+1}"${editable&&index>0?'':' disabled'}>${icon('chevron-left')}</button><button class="icon-btn" data-action="scene-down" data-id="${esc(s.id)}" aria-label="后移镜头 ${index+1}"${editable&&index<state.project.scenes.length-1?'':' disabled'}>${icon('chevron-right')}</button></div></div><div class="shot-dialogue"><span class="pill">${esc(actor(s.actor_id)?.name||'说话人')}</span><p>${esc(s.text)}</p></div>${actingSceneButton(s)}<fieldset class="plain-fieldset"${editable?'':' disabled'}><div class="shot-visible"><label class="field-label">同镜头可见人物 <span>说话人可以和听者一起入镜</span></label><div class="visible-cast">${cast.map(id=>{const a=actor(id);return `<span class="visible-person"><img src="${esc(projectActorPortrait(id))}" alt=""><span>${esc(a?.name||id)}</span></span>`;}).join('')}</div><details class="cast-picker"><summary>编辑本镜出镜名单</summary><div class="cast-grid">${state.actors.map(a=>`<label class="cast-option"><input type="checkbox" data-visible-actor="${esc(a.id)}" data-id="${esc(s.id)}"${cast.includes(a.id)?' checked':''}${a.id===s.actor_id?' disabled':''}><span>${esc(a.name)}</span>${a.id===s.actor_id?'<span class="hint">说话人</span>':''}</label>`).join('')}</div></details></div><div class="two-col"><div class="field"><label for="shot_${esc(s.id)}_size">景别 / 构图</label><select id="shot_${esc(s.id)}_size" data-scene-field="shot_size" data-id="${esc(s.id)}">${['','远景','全景','中景','双人中景','多人关系镜','过肩镜头','近景','特写','插入镜头'].map(v=>`<option value="${v}"${v===size?' selected':''}>${v||'请选择景别'}</option>`).join('')}${size&&!['远景','全景','中景','双人中景','多人关系镜','过肩镜头','近景','特写','插入镜头'].includes(size)?`<option selected>${esc(size)}</option>`:''}</select></div><div class="field"><label for="shot_${esc(s.id)}_beat">本镜的叙事作用</label><select id="shot_${esc(s.id)}_beat" data-scene-field="beat" data-id="${esc(s.id)}"><option value="">请选择</option>${Object.entries(directorBeats).map(([v,label])=>`<option value="${v}"${beat===v?' selected':''}>${label}</option>`).join('')}${beat&&!directorBeats[beat]?`<option selected>${esc(beat)}</option>`:''}</select></div></div>${sceneField(s,'setting','地点与时间',{placeholder:'例如：打烊后的餐馆，雨夜，收银台旁'})}<div class="two-col">${sceneField(s,'blocking','站位、朝向与视线',{placeholder:'小都在画面左侧，店主右侧；两人隔着收银台相望'})}${sceneField(s,'interaction','人与人的互动',{placeholder:'店主把收据推过去，小都看完后抬头，店主回避视线'})}</div><div class="two-col">${sceneField(s,'action','动作与反应',{placeholder:'清楚写出起始动作、变化和落点'})}${sceneField(s,'camera','机位与运动',{placeholder:'稳定双人中景，轻推到桌上的收据；保持同一轴线'})}</div><details class="detail-section"><summary>铺垫、兑现与镜头衔接</summary><div class="two-col">${sceneField(s,'setup','本镜埋下的线索')}${sceneField(s,'payoff','本镜回应的线索')}</div>${sceneField(s,'continuity','连续性说明',{placeholder:'接上一镜人物位置和道具状态；换场时说明新地点'})}<label class="check-item"><input type="checkbox" data-scene-field="scene_cut" data-id="${esc(s.id)}"${direction.scene_cut||s.scene_cut?' checked':''}><span>本镜切换到新的场景 / 时间</span></label></details></fieldset></article>`;}
function renderDirectorStoryboard(){const p=state.project;return `<div class="panel-intro"><span class="section-kicker">导演分镜</span><h2>让人物在同一个空间里相遇</h2><p>说话人只决定谁开口。同框人物、距离、视线和动作，决定这个镜头如何讲故事。</p></div><div data-workflow-gate="storyboard">${directorWorkflowGateMarkup('storyboard')}</div>${p.scenes?.length?`<div class="row spread wrap shot-summary"><span>${p.scenes.length} 个镜头 · ${p.scenes.filter(s=>visibleActors(s).length>1).length} 个多人镜头</span><button class="btn small" data-step="dialogue">修改台词</button></div><div class="storyboard-list">${p.scenes.map(storyboardCard).join('')}</div>${directorQualityMarkup({compact:true})}${stageReviewMarkup('storyboard')}<div class="panel-actions"><span class="hint">单人特写保留给情绪，关系镜交代人物之间的变化。</span><button class="btn" data-step="generate">${icon('video')} 制作镜头</button></div>`:empty('先准备一份剧本','生成或手工整理角色对白后，即可逐镜安排人物和动作。','open-script','去写剧本')}`;}
function slicePreview(media,take){
  const url=safeUrl(media.url);
  if(!url||!Number.isFinite(take?.slice_start)||!(take.duration>0))return url;
  return url.split('#')[0]+'#t='+take.slice_start+','+Number((take.slice_start+take.duration).toFixed(4));
}
function shotTakeMarkup(s){const takes=Array.isArray(s.takes)?s.takes:[];return takes.length?`<details class="take-history"><summary>${takes.length} 个素材版本</summary><div class="take-list">${takes.slice().reverse().map((take,i)=>{const media=asset(take.asset_id),selected=(s.video_asset_id||s.asset_id)===take.asset_id;return `<div class="take-row"><span class="grow">${selected?'当前采用':'历史素材'} · ${fmtDate(take.created_at)}${take.stale?' · 旧稿':''}</span>${media&&safeUrl(media.url)?`<button class="btn small" data-action="preview-take" data-take-id="${esc(take.id)}" data-id="${esc(media.id)}">试听 / 看画面</button>`:''}<button class="btn small" data-action="select-take" data-id="${esc(s.id)}" data-take-id="${esc(take.id)}"${selected||!canEditCurrent()?' disabled':''}>采用</button></div>`;}).join('')}</div></details>`:'';}
function shotGenerationCard(s,i){const media=sceneMedia(s),cast=visibleActors(s),selected=state.selectedScenes?.has(s.id),active=activeProduction();return `<article class="shot-generation-card" data-generation-scene="${esc(s.id)}" data-board-scene="${esc(s.id)}"><div class="row spread wrap"><label class="check-item"><input type="checkbox" data-select-scene="${esc(s.id)}"${selected?' checked':''}${active?' disabled':''}><span><strong>镜头 ${String(i+1).padStart(2,'0')}</strong> · ${cast.map(id=>esc(actor(id)?.name||id)).join('、')}</span></label><span class="pill ${media?(s.media_stale?'warn':'good'):''}">${media?(s.media_stale?'修改后待重做':'素材就绪'):'待生成'}</span></div><div class="shot-generation-body">${media?`<video src="${esc(slicePreview(media,s.takes?.find(t=>t.id===s.active_take_id)))}" controls playsinline preload="metadata" aria-label="镜头 ${i+1} 当前素材"></video>`:`<div class="shot-reference">${cast.slice(0,3).map(id=>`<img src="${esc(projectActorPortrait(id))}" alt="${esc(actor(id)?.name)}人物参考">`).join('')}<span>人物参考，尚未生成</span></div>`}<div><p class="shot-line"><strong>${esc(actor(s.actor_id)?.name)}：</strong>${esc(s.text)}</p><p class="hint">${esc(s.direction?.shot_size||s.shot_size||'待设置景别')} · ${esc(s.direction?.setting||'待设置场景')}</p><p class="hint">${esc(s.direction?.blocking||s.blocking||'在分镜中设置人物站位与视线')}</p>${dialogueAudio(s)}<div class="row wrap" style="margin-top:12px"><button class="btn ${media?'':'primary'} small" data-action="generate-scene" data-id="${esc(s.id)}"${canEditCurrent()&&stageApproved('script')&&stageApproved('storyboard')?'':' disabled'}>${icon('video')}${media?'仅重做这一镜':'生成这一镜'}</button><button class="btn small" data-action="locate-scene" data-id="${esc(s.id)}">修改分镜</button><button class="btn small ghost" data-action="production-add" data-stage="generate" data-id="${esc(s.id)}">记录问题</button></div></div></div>${shotTakeMarkup(s)}</article>`;}
function renderDirectorGenerate(){const p=state.project,latest=currentJobs().find(j=>['pipeline','video','voice'].includes(j.kind)),ready=stageApproved('script')&&stageApproved('storyboard'),stale=p.scenes?.filter(s=>!sceneMedia(s)||s.media_stale)||[];return `<div class="panel-intro"><span class="section-kicker">镜头制作</span><h2>一镜一镜打磨，选出最好的一版</h2><p>先准备角色对白，再把人物和场面调度送入视频模型。失败可恢复，不满意的镜头可以单独重做。</p></div><div id="serviceChips" class="service-chips">${serviceChips()}</div><div data-workflow-gate="generate">${directorWorkflowGateMarkup('generate')}</div><div class="production-actions"><button class="btn" data-action="prepare-voice"${canEditCurrent()&&ready&&providerReady('tts')?'':' disabled'}>${icon('audio')} 准备参考配音</button><button class="btn primary" data-action="generate-pending"${canEditCurrent()&&ready&&stale.length?'':' disabled'}>${icon('video')} 生成待更新镜头${stale.length?`（${stale.length}）`:''}</button><button class="btn" data-action="generate-selected"${canEditCurrent()&&ready?'':' disabled'}>生成勾选镜头</button></div><p class="hint" style="margin:10px 0 18px">每次提交会使用模型额度。${backgroundNotice()}画面、声线和口型需播放核对；旧素材保留在镜头版本中。</p>${latest?`<div id="currentTask">${jobCard(latest)}</div>`:''}${p.scenes?.length?`<div class="shot-generation-list">${p.scenes.map(shotGenerationCard).join('')}</div>`:empty('还没有镜头','先把剧本整理成分镜。','open-script','去写剧本')}<div class="panel-actions"><span class="hint">素材准备好后可修剪、换序，再次合成。</span><button class="btn" data-step="edit">${icon('scissors')} 进入剪辑</button></div>`;}
function clipRowMarkup(c,i,total){const media=clipVideoMedia(c),s=scene(c.scene_id),offset=Number(c.in??c.trim_start)||0,sourceDuration=Number(media?.duration)||offset+Number(c.duration),editable=canEditCurrent();return `<article class="edit-clip${state.timelineClipId===c.id?' selected':''}" data-edit-clip="${esc(c.id)}" draggable="${editable}"><div class="row spread wrap"><button class="clip-select" data-action="preview-clip" data-id="${esc(c.id)}"><span class="shot-index">${String(i+1).padStart(2,'0')}</span><span><strong>${esc(c.title||s?.title||media?.name||(media?'视频片段':'分镜参考'))}</strong><span class="hint">${secondsLabel(c.start)} – ${secondsLabel(Number(c.start)+Number(c.duration))}${!media?' · 待生成视频':s?.media_stale||c.stale?' · 对应旧稿':''}</span></span></button><div class="row"><button class="icon-btn" data-action="clip-up" data-id="${esc(c.id)}" aria-label="前移片段 ${i+1}"${editable&&i>0?'':' disabled'}>${icon('chevron-left')}</button><button class="icon-btn" data-action="clip-down" data-id="${esc(c.id)}" aria-label="后移片段 ${i+1}"${editable&&i<total-1?'':' disabled'}>${icon('chevron-right')}</button><button class="btn small" data-action="split-clip" data-id="${esc(c.id)}"${editable&&media&&Number(c.duration)>.16?'':' disabled'}>${icon('scissors')} 拆分</button><button class="icon-btn" data-action="remove-clip" data-id="${esc(c.id)}" aria-label="从剪辑中移除片段 ${i+1}"${editable?'':' disabled'}>${icon('trash')}</button></div></div><fieldset class="plain-fieldset"${editable&&media?'':' disabled'}><div class="clip-timing"><div class="field"><label for="clip_${esc(c.id)}_in">源片起点（秒）</label><input id="clip_${esc(c.id)}_in" data-clip-field="trim_start" data-id="${esc(c.id)}" type="number" min="0" max="${Math.max(0,sourceDuration-.04)}" step="0.04" value="${offset.toFixed(2)}"></div><div class="field"><label for="clip_${esc(c.id)}_duration">使用时长（秒）</label><input id="clip_${esc(c.id)}_duration" data-clip-field="duration" data-id="${esc(c.id)}" type="number" min="0.04" max="${Math.max(.04,sourceDuration-offset)}" step="0.04" value="${Number(c.duration).toFixed(2)}"></div><div class="field"><label for="clip_${esc(c.id)}_volume">原声音量</label><input id="clip_${esc(c.id)}_volume" data-clip-field="volume" data-id="${esc(c.id)}" type="number" min="0" max="1" step="0.05" value="${Number(c.volume??1)}"></div></div></fieldset><p class="hint">${media?`源素材 ${sourceDuration.toFixed(2)} 秒 · 调整只影响当前剪辑，原片保留。`:'分镜参考，待生成视频。可先调整顺序；生成视频后再修剪和调整原声。'}</p><button class="btn small ghost" data-action="production-add" data-stage="edit" data-id="${esc(c.scene_id||'')}" data-clip-id="${esc(c.id)}">${icon('eye')} 记录这一段的问题</button></article>`;}
let presentationPreviewController=null;
function disposePresentationPreview(){presentationPreviewController?.dispose();presentationPreviewController=null;}
async function openPresentationPreview(){
  if(state.browserExport)throw new Error('请在当前导出完成后预览包装。');
  await saveNow();
  const p=clone(state.project),videos=timelineVideos(p).filter(c=>clipVideoMedia(c)),hasVideo=videos.length>0;
  showDialog('视频包装预览',`<div id="presentationPreview" class="presentation-preview"><div class="presentation-stage"><canvas data-presentation-canvas aria-label="当前作品的视频包装预览"></canvas><video data-presentation-source playsinline preload="metadata" hidden></video></div><div class="presentation-inspector"><span class="section-kicker">${hasVideo?'当前剪辑':'静帧样式'}</span><h3>${esc(p.name)}</h3><p class="hint">${hasVideo?'使用当前视频轨预览字幕与画面特效。':'以角色参考图查看包装样式，未生成视频。镜头完成后会使用实际视频轨。'}</p><div class="presentation-spec"><span>自动角标</span><strong>不添加</strong><span>字幕</span><strong>${p.settings?.auto_caption===true?'按当前字幕轨显示':'已关闭'}</strong><span>画面效果</span><strong>${esc({off:'自然原片',subtle:'克制专业',story:'剧情增强',auto:'按场景安排'}[p.settings?.effects_style||'subtle'])}</strong></div><div class="segmented presentation-moments" aria-label="快速检查包装位置"><button data-presentation-moment="0.03">开场</button><button data-presentation-moment="0.5">中段</button><button data-presentation-moment="0.94">结尾</button></div><div class="presentation-timeline"><label for="presentationSeek">预览位置</label><input id="presentationSeek" data-presentation-seek type="range" min="0" max="30" step="0.04" value="0"><span data-presentation-clock class="mono">0.0 秒</span></div><div class="presentation-actions"><button class="btn primary" data-presentation-play aria-pressed="false" disabled>播放预览</button></div><p class="presentation-status hint" data-presentation-status role="status">正在载入画面…</p><p class="hint">只预览当前包装，不创建生成任务。最终保存的视频请在导出后完整审看。</p></div></div>`,`<button class="btn" data-action="close-dialog">回到工作台</button>`,{view:'presentation-preview',iconName:'video',width:850});
  if(!window.StudioPresentationPreview?.mount)throw new Error('包装预览组件未载入，请刷新工作台后重试。');
  presentationPreviewController=window.StudioPresentationPreview.mount($('#presentationPreview'),{project:p,assets:clone(state.assets),referenceUrl:projectActorPortrait(currentCast()[0]||'xiaodu')});
  await presentationPreviewController.ready;
}
function presentationSettingsMarkup(){return '<section class="presentation-settings" aria-label="视频包装设置"><div class="section-row"><div><h3>视频包装</h3><p class="hint">只预览字幕和画面效果。导出不加角标或水印。</p></div><button class="btn small" data-action="preview-presentation">'+icon('play')+' 带包装预览</button></div></section>';}
function renderDirectorEdit(){const clips=timelineVideos(),ready=clips.filter(c=>clipVideoMedia(c)),pending=clips.length-ready.length,editable=canEditCurrent(),textClips=(state.project.clips||[]).filter(c=>c.track==='text').sort((a,b)=>a.start-b.start),total=Math.max(0,...clips.map(c=>Number(c.start)+Number(c.duration)));return `<div class="panel-intro"><span class="section-kicker">剪辑台</span><h2>把节奏留在对的地方</h2><p>拖动或前后移动片段，修剪开头结尾，调整原声。镜头素材可以随时换回其他版本。</p></div>${clips.length?`<div class="edit-summary"><span class="pill accent">${ready.length} 个视频片段</span>${pending?`<span class="pill">${pending} 个分镜待生成</span>`:''}<strong class="mono">${total.toFixed(2)} 秒</strong><button class="btn small" data-action="timeline-start"${ready.length?'':' disabled'}>${icon('play')} 连续预览</button></div><div class="edit-strip" aria-label="剪辑顺序">${clips.map((c,i)=>`<button class="edit-block${state.timelineClipId===c.id?' selected':''}" data-action="preview-clip" data-id="${esc(c.id)}" style="flex-grow:${Math.max(1,Number(c.duration))}"><strong>${String(i+1).padStart(2,'0')}</strong><span>${secondsLabel(c.duration)}${clipVideoMedia(c)?'':' · 待生成'}</span></button>`).join('')}</div><div class="edit-clips">${clips.map((c,i)=>clipRowMarkup(c,i,clips.length)).join('')}</div>${presentationSettingsMarkup()}<details class="detail-section caption-editor" open><summary>字幕校准</summary><label class="check-item" style="margin-bottom:12px"><input type="checkbox" data-director-toggle="auto_caption"${state.project.settings?.auto_caption?' checked':''}${editable?'':' disabled'}><span>导出时显示字幕（需先核对每句时间）</span></label><p class="hint">初始时间来自剧本与参考配音估算。对照连续预览校准，保存后用于实际导出。</p>${textClips.length?`<fieldset class="plain-fieldset"${editable?'':' disabled'}><div class="caption-rows">${textClips.map((c,i)=>`<div class="caption-row" tabindex="-1" data-caption-clip="${esc(c.id)}"><span class="mono muted">${String(i+1).padStart(2,'0')}</span><textarea aria-label="字幕 ${i+1}" data-caption-field="text" data-id="${esc(c.id)}" rows="2">${esc(c.text||'')}</textarea><label><span>起点（秒）</span><input aria-label="字幕 ${i+1} 起点" type="number" min="0" max="${total}" step="0.04" data-caption-field="start" data-id="${esc(c.id)}" value="${Number(c.start).toFixed(2)}"></label><label><span>时长（秒）</span><input aria-label="字幕 ${i+1} 时长" type="number" min="0.04" max="${total}" step="0.04" data-caption-field="duration" data-id="${esc(c.id)}" value="${Number(c.duration).toFixed(2)}"></label></div>`).join('')}</div></fieldset>`:'<p class="hint" style="margin-top:10px">当前没有字幕片段，可从镜头对白建立后校准。</p>'}<button class="btn small" style="margin-top:12px" data-action="rebuild-captions"${editable?'':' disabled'}>${textClips.length?'按当前镜头重建字幕草稿':'从镜头对白建立字幕草稿'}</button></details><div class="panel-actions"><span class="hint">保存后可重新导出；历史成片仍在作品中。</span><button class="btn primary" data-step="finish">审看与交付</button></div>`:empty('等待可剪辑的镜头','生成镜头后，视频片段会进入这里。','go-generate','制作镜头')}`;}

const productionStageLabels={topic:'选题',script:'剧本',storyboard:'分镜',generate:'镜头',edit:'剪辑',final:'成片'};
const productionStageSteps={topic:'topic',script:'dialogue',storyboard:'storyboard',generate:'generate',edit:'edit',final:'finish'};
function productionReviewCurrent(){
  if(state.dirty)return null;const review=state.productionReview;return review?.project_id===state.project?.id&&Number(review.project_revision)===Number(state.project?.revision)?review:null;
}
function productionTimeLabel(value){
  const seconds=Number(value);if(!Number.isFinite(seconds)||seconds<0)return '';
  const rounded=Math.round(seconds*10)/10,minutes=Math.floor(rounded/60);return String(minutes).padStart(2,'0')+':'+(rounded%60).toFixed(1).padStart(4,'0');
}
function productionReviewMarkup(){
  const current=productionReviewCurrent(),report=current?.report,issues=current?.issues||[],waiting=state.productionReviewLoading?.projectId===state.project?.id;
  const open=issues.filter(issue=>(issue.display_status||issue.status)!=='resolved'),resolved=issues.filter(issue=>(issue.display_status||issue.status)==='resolved');
  const error=state.productionReviewError?.projectId===state.project?.id?state.productionReviewError.message:'';
  const canNote=Boolean(current)&&!state.browserExport&&!state.productionReviewSaving;
  return `<section class="production-review detail-section" id="productionReviewPanel" aria-label="成片检查与回改"><div class="section-row"><div><h3>审片发现的问题，逐条改到位</h3><p class="hint">检查当前剪辑的素材、时间与字幕，再记录你实际看见或听见的问题。记录独立保存，不会重新生成镜头。</p></div><button class="btn small" data-action="production-refresh"${waiting?' disabled':''}>${icon('refresh')} 刷新检查</button></div>${!current?`<div class="notice" role="status">${esc(error||'正在读取当前版本的剪辑检查与审片记录…')}</div>`:`<div class="review-summary"><span class="pill ${report?.ready_for_final?'good':'warn'}">${report?.ready_for_final?'技术检查可继续审片':'仍有项目待处理'}</span><span>${Number(report?.summary?.blocking??report?.summary?.blocking_count??0)} 项待处理阻断</span><span>${Number(report?.summary?.warnings??report?.summary?.warning_count??0)} 项提醒</span><span>${open.length} 条待处理记录</span></div><p class="hint">规则检查不评价表演和审美。存在技术阻断或未解决的“必须修改”时不能确认成片，仍可导出审阅版。</p>${productionFindingsMarkup(report?.findings||[])}`}<div class="row wrap review-add-row"><button class="btn primary" data-action="production-add"${canNote?'':' disabled'}>${icon('plus')} 记录审片问题</button><span class="hint">可关联镜头与时间；解决后需写明处理结果。</span></div>${open.length?`<div class="production-issues">${open.map(productionIssueMarkup).join('')}</div>`:current?'<p class="hint editorial-empty">尚无待处理的人工记录。请完整观看并记录实际发现，空清单不代表画面已验收。</p>':''}${resolved.length?`<details class="detail-section resolved-issues"><summary>已处理记录 · ${resolved.length} 条</summary><div class="production-issues">${resolved.map(productionIssueMarkup).join('')}</div></details>`:''}</section>`;
}
function productionFindingsMarkup(findings){
  findings=findings.filter(item=>!item.issue_id);
  if(!findings.length)return '<p class="hint editorial-empty">当前未发现规则能识别的技术问题。</p>';
  return `<div class="production-findings">${findings.map(item=>`<article class="production-finding ${esc(item.level)}"><div><strong>${esc(item.message)}</strong>${item.suggestion?`<p class="hint">${esc(item.suggestion)}</p>`:''}</div><button class="btn small ghost" data-action="production-locate" data-stage="${esc(item.stage||'edit')}" data-scene-id="${esc(item.scene_id||'')}" data-clip-id="${esc(item.clip_id||'')}"${Number.isFinite(item.time_seconds)?` data-time="${item.time_seconds}"`:''}>去${productionStageLabels[item.stage]||'剪辑'}处理</button></article>`).join('')}</div>`;
}
function productionIssueMarkup(issue){
  const status=issue.display_status||issue.status,resolved=status==='resolved',shot=scene(issue.scene_id),time=Number.isFinite(issue.time_seconds)?productionTimeLabel(issue.time_seconds):'';
  return `<article class="production-issue ${status==='needs_recheck'?'needs-recheck':''}"><div class="row spread wrap"><div class="row wrap"><span class="pill ${issue.severity==='must_fix'?'warn':''}">${issue.severity==='must_fix'?'必须修改':'观察备注'}</span><span class="pill ${resolved?'good':status==='needs_recheck'?'warn':''}">${resolved?'已处理':status==='needs_recheck'?'相关内容已改 · 需复核':'待处理'}</span><span class="hint">${productionStageLabels[issue.stage]||'成片'}${shot?' · '+esc(shot.title||actor(shot.actor_id)?.name||'关联镜头'):''}${time?' · '+time:''}</span></div></div><p class="issue-message">${esc(issue.message)}</p>${issue.anchor_missing?'<p class="hint warn">原关联镜头或片段已移除，请在当前稿重新核对这个问题。</p>':''}${issue.resolution?`<p class="issue-resolution"><strong>处理记录</strong> ${esc(issue.resolution)}</p>`:''}<div class="row wrap"><button class="btn small" data-action="production-locate" data-stage="${esc(issue.stage)}" data-scene-id="${esc(issue.scene_id||'')}" data-clip-id="${esc(issue.clip_id||'')}"${Number.isFinite(issue.time_seconds)?` data-time="${issue.time_seconds}"`:''}>${icon('edit')} 去对应环节</button><button class="btn small ${resolved?'':'primary'}" data-action="${resolved?'production-reopen':'production-resolve'}" data-id="${esc(issue.id)}">${resolved?'重新打开':status==='needs_recheck'?'复核处理结果':'记录处理结果'}</button><span class="hint">${fmtDate(issue.updated_at||issue.created_at)}</span></div></article>`;
}
function refreshProductionReviewPanel(){
  if(!isDirectorProject()||state.view!=='create')return;
  if(!state.advancedEditor&&state.chatResultView==='desk'){refreshChatFragments();return;}
  if(state.step!=='finish')return;
  const panel=$('#productionReviewPanel');if(panel){panel.outerHTML=productionReviewMarkup();applyIcons();}
  const decision=$('[data-workflow-stage="final"] [data-action="workflow-review"]');
  if(decision)decision.disabled=Boolean(activeProduction()||state.browserExport||!currentTimelineReady()||!productionReviewCurrent()?.report?.ready_for_final);
}
async function loadProductionReview({force=false}={}){
  if(!isDirectorProject())return null;
  const projectId=state.project.id,revision=state.project.revision,current=productionReviewCurrent();
  if(state.dirty||state.productionReviewSaving?.projectId===projectId)return current;
  if(!force&&current)return current;
  const loading=state.productionReviewLoading;if(loading?.projectId===projectId&&loading.revision===revision)return loading.promise;
  const ticket=(state.productionReviewRequest||0)+1;state.productionReviewRequest=ticket;delete state.productionReviewError;
  const promise=(async()=>{
    try{
      const result=await api('/projects/'+encodeURIComponent(projectId)+'/production-review');
      if(ticket!==state.productionReviewRequest||state.project?.id!==projectId||Number(state.project.revision)!==Number(result.project_revision))return null;
      if(result.project_id!==projectId||!Array.isArray(result.issues)||!Number.isInteger(result.review_revision))throw new Error('审片记录回执不完整，请重新读取。');
      state.productionReview=result;if(result.workflow){state.project.workflow=result.workflow;refreshDirectorFeedback();}return result;
    }catch(error){if(ticket===state.productionReviewRequest&&state.project?.id===projectId)state.productionReviewError={projectId,message:error.message||'审片记录暂时无法读取，请重试。'};return null;}
    finally{if(state.productionReviewLoading?.ticket===ticket){state.productionReviewLoading=null;refreshProductionReviewPanel();}}
  })();
  state.productionReviewLoading={projectId,revision,ticket,promise};return promise;
}
function currentReviewTime(){
  if(!state.advancedEditor&&state.chatResultView==='video'){
    const video=$('[data-player-key="final"]');
    return video&&currentFinalMatches(state.project,currentOutput())&&Number.isFinite(video.currentTime)?video.currentTime:null;
  }
  if(state.step==='edit'){const video=$('#timelineVideo'),clip=timelineVideos().find(item=>item.id===video?.dataset?.clipId);if(clip&&clipVideoMedia(clip)&&Number.isFinite(Number(video.currentTime)))return Number(clip.start)+Math.min(Number(clip.duration),Math.max(0,Number(video.currentTime)-(Number(clip.in??clip.trim_start)||0)));return null;}
  const video=$('#renderVideo'),output=currentOutput();
  return state.step==='finish'&&video&&output&&!output.result?.stale&&Number(output.result?.output_revision)===Number(state.project.revision)&&Number.isFinite(Number(video.currentTime))?Number(video.currentTime):null;
}

async function openProductionIssue({stage='final',sceneId='',clipId=''}={}){
  if(!state.advancedEditor&&state.chatResultView==='video')$('[data-player-key="final"]')?.pause?.();
  const projectId=state.project?.id,step=state.step,navigation=state.stageNavigation,request=state.productionDialogRequest=(state.productionDialogRequest||0)+1;await saveNow();if(state.project?.id!==projectId||state.step!==step||state.stageNavigation!==navigation||request!==state.productionDialogRequest)return;
  const review=await loadProductionReview({force:true});if(state.project?.id!==projectId||state.step!==step||state.stageNavigation!==navigation||request!==state.productionDialogRequest)return;if(!review)throw new Error('请先读取当前版本的审片记录。');
  const videoClips=timelineVideos().filter(c=>clipVideoMedia(c)),position=currentReviewTime(),selected=videoClips.find(c=>c.id===clipId),time=selected&&position!==null&&(position<Number(selected.start)||position>Number(selected.start)+Number(selected.duration))?null:position,clip=selected||(time!==null?videoClips.find(c=>Number(c.start)<=time&&Number(c.start)+Number(c.duration)>=time):null);
  state.productionIssueContext={projectId,projectRevision:state.project.revision,reviewRevision:review.review_revision};
  showDialog('记录审片问题',`<form id="productionIssueForm"><p class="hint">当前稿 v${state.project.revision}。写清你实际发现的问题，以及希望修改的方向。</p><div class="two-col"><div class="field"><label for="issueStage">返回哪个环节修改</label><select id="issueStage" name="stage">${Object.entries(productionStageLabels).map(([value,label])=>`<option value="${value}"${value===stage?' selected':''}>${label}</option>`).join('')}</select></div><div class="field"><label for="issueSeverity">处理要求</label><select id="issueSeverity" name="severity"><option value="must_fix">必须修改 · 处理后再确认成片</option><option value="note">观察备注 · 不阻止确认</option></select></div></div><div class="field"><label for="issueScene">关联镜头（可选）</label><select id="issueScene" name="scene_id"><option value="">整部作品 / 不关联单镜头</option>${(state.project.scenes||[]).map((shot,index)=>`<option value="${esc(shot.id)}"${shot.id===(sceneId||clip?.scene_id)?' selected':''}>${index+1} · ${esc(shot.title||actor(shot.actor_id)?.name||'镜头')}</option>`).join('')}</select></div>${videoClips.length?`<div class="field"><label for="issueClip">关联剪辑片段（可选）</label><select id="issueClip" name="clip_id"><option value="">不关联片段</option>${videoClips.map((item,index)=>`<option value="${esc(item.id)}"${item.id===clip?.id?' selected':''}>${index+1} · ${productionTimeLabel(item.start)}–${productionTimeLabel(Number(item.start)+Number(item.duration))} · ${esc(item.title||scene(item.scene_id)?.title||'视频片段')}</option>`).join('')}</select></div><div class="field"><label for="issueTime">当前剪辑时间（秒，可选）</label><input id="issueTime" name="time_seconds" type="number" min="${clip?Number(clip.start):0}" max="${clip?Number(clip.start)+Number(clip.duration):Math.max(0,...videoClips.map(c=>Number(c.start)+Number(c.duration)))}" step="0.01" value="${time===null?'':time.toFixed(2)}"><span class="hint" id="issueTimeHint">${clip?'所选片段范围 '+productionTimeLabel(clip.start)+'–'+productionTimeLabel(Number(clip.start)+Number(clip.duration))+'。':time===null?'可手工填写当前剪辑中的位置。':'已带入当前播放位置；保存前可调整。'}</span></div>`:''}<div class="field"><label for="issueMessage">看见或听见了什么问题</label><textarea id="issueMessage" name="message" rows="4" maxlength="2000" required placeholder="例如：转折前没有看清便签，观众难以理解店主为什么改口。应在第二镜补一个递便签的动作。"></textarea></div></form>`,`<button class="btn" data-action="close-dialog">取消</button><button class="btn primary" type="submit" form="productionIssueForm">保存审片记录</button>`,{view:'production-issue',iconName:'eye',width:650});
}
function syncProductionIssueAnchors(changed){
  const sceneSelect=$('#issueScene'),clipSelect=$('#issueClip'),timeField=$('#issueTime');if(!clipSelect||!sceneSelect)return;
  let clip=timelineVideos().find(item=>item.id===clipSelect.value);
  if(changed==='clip'&&clip?.scene_id)sceneSelect.value=clip.scene_id;
  if(changed==='scene'&&clip?.scene_id&&sceneSelect.value&&clip.scene_id!==sceneSelect.value){clipSelect.value='';clip=null;}
  if(timeField){timeField.min=String(clip?Number(clip.start):0);timeField.max=String(clip?Number(clip.start)+Number(clip.duration):Math.max(0,...timelineVideos().filter(item=>clipVideoMedia(item)).map(item=>Number(item.start)+Number(item.duration))));const hint=$('#issueTimeHint');if(hint)hint.textContent=clip?'所选片段范围 '+productionTimeLabel(clip.start)+'–'+productionTimeLabel(Number(clip.start)+Number(clip.duration))+'。':'可手工填写当前剪辑中的位置。';}
}
async function openProductionResolution(id){
  if(!state.advancedEditor&&state.chatResultView==='video')$('[data-player-key="final"]')?.pause?.();
  const projectId=state.project?.id,step=state.step,navigation=state.stageNavigation,request=state.productionDialogRequest=(state.productionDialogRequest||0)+1;await saveNow();if(state.project?.id!==projectId||state.step!==step||state.stageNavigation!==navigation||request!==state.productionDialogRequest)return;
  const review=await loadProductionReview({force:true});if(state.project?.id!==projectId||state.step!==step||state.stageNavigation!==navigation||request!==state.productionDialogRequest)return;const issue=review?.issues?.find(item=>item.id===id);if(!issue)throw new Error('这条记录已经变化，请刷新后重试。');
  state.productionIssueContext={projectId,projectRevision:state.project.revision,reviewRevision:review.review_revision};
  showDialog('记录处理结果',`<form id="productionResolutionForm"><input type="hidden" name="issue_id" value="${esc(id)}"><p class="issue-message">${esc(issue.message)}</p>${issue.display_status==='needs_recheck'?'<div class="notice warn">相关内容已经变化，请重新核对当前版本，再确认处理结果。</div>':''}<div class="field"><label for="issueResolution">修改了什么，如何核对</label><textarea id="issueResolution" name="resolution" rows="4" maxlength="2000" required placeholder="说明修改位置与复看结果；仅点击完成不会改变视频。">${esc(issue.resolution||'')}</textarea></div><label class="check-item"><input name="checked" type="checkbox" required><span>已在当前稿核对这项问题和处理结果。</span></label></form>`,`<button class="btn" data-action="close-dialog">取消</button><button class="btn primary" type="submit" form="productionResolutionForm">确认已处理</button>`,{view:'production-resolution',iconName:'check',width:620});
}
async function submitProductionReview(action,{issue,issueId,resolution,context=state.productionIssueContext}={}){
  if(!context||context.projectId!==state.project?.id)throw new Error('作品已切换，请重新打开这份作品的审片记录。');
  if(state.dirty||state.saving||Number(context.projectRevision)!==Number(state.project.revision))throw new Error('稿件已有新修改，请关闭面板并重新核对。');
  if(state.productionReviewSaving)throw new Error('审片记录正在保存，请稍候。');
  if(action==='resolve'&&!String(resolution||'').trim())throw new Error('请说明修改内容与核对结果。');
  const projectId=context.projectId,request=(state.productionReviewRequest||0)+1;state.productionReviewRequest=request;state.productionReviewSaving={projectId,request};
  try{
    const result=await api('/projects/'+encodeURIComponent(projectId)+'/production-review',{method:'POST',data:{expected_revision:context.projectRevision,expected_review_revision:context.reviewRevision,action,...(issue?{issue}:{}),...(issueId?{issue_id:issueId}:{}),...(resolution?{resolution}:{})}});
    if(state.project?.id!==projectId||request!==state.productionReviewRequest)return;
    if(result.project_id!==projectId||Number(result.project_revision)!==Number(state.project.revision)||!Array.isArray(result.issues)||!Number.isInteger(result.review_revision))throw new Error('审片记录已提交，回执版本不一致，请刷新核对。');
    state.productionReview=result;if(result.workflow)state.project.workflow=result.workflow;state.dataEpoch=(state.dataEpoch||0)+1;state.dialogDirty=false;state.productionIssueContext=null;
    await closeDialog(true);refreshDirectorFeedback();toast(action==='add'?'审片问题已记录。':action==='resolve'?'处理结果已保存，相关内容再改动时会提示复核。':'问题已重新打开。');
    return result;
  }finally{if(state.productionReviewSaving?.request===request)state.productionReviewSaving=null;refreshProductionReviewPanel();}
}

async function reopenProductionIssue(id){
  const projectId=state.project?.id;await saveNow();if(state.project?.id!==projectId)return;
  const current=await loadProductionReview({force:true});if(!current)throw new Error('请先刷新审片记录。');
  return submitProductionReview('reopen',{issueId:id,context:{projectId,projectRevision:state.project.revision,reviewRevision:current.review_revision}});
}
async function locateProductionFinding({stage='edit',sceneId='',clipId='',time=null,field='',line=null}={}){
  if(state.browserExport)return;
  if(!state.advancedEditor&&state.chatResultView==='desk'){
    if(time!==null&&Number.isFinite(time)&&currentFinalMatches(state.project,currentOutput()))return jumpDeskTime(time);
    const target=sceneId||state.project.clips?.find(c=>c.id===clipId)?.scene_id||(Number.isInteger(line)&&storySceneForLine(line)?.id);
    if(target)return jumpDeskScene(target);
    state.chatResultView=stage==='script'?'script':'video';refreshChatFragments();return;
  }
  const request=state.stageNavigation=(state.stageNavigation||0)+1,projectId=state.project?.id,targetStep=productionStageSteps[stage]||'edit';
  await saveNow();if(request!==state.stageNavigation||state.project?.id!==projectId)return;
  await closeDialog();if(state.dialogDirty||request!==state.stageNavigation||state.project?.id!==projectId)return;
  pause();state.view='create';state.step=targetStep;state.locateScene=null;
  if(!sceneId&&Number.isInteger(line))sceneId=storySceneForLine(line)?.id||'';
  if(targetStep==='edit'){const clips=timelineVideos(),selected=clips.find(c=>c.id===clipId)||clips.find(c=>(!sceneId||c.scene_id===sceneId)&&Number.isFinite(time)&&Number(c.start)<=time&&Number(c.start)+Number(c.duration)>time)||clips.find(c=>sceneId&&c.scene_id===sceneId);if(selected)state.timelineClipId=selected.id;}
  renderEditor();$('#pageScroll').scrollTop=0;
  const fieldKey=String(field).split('.').at(-1),validField=/^[a-z_]+$/.test(fieldKey)?fieldKey:'';
  let target=null;
  if(targetStep==='topic'&&editorialBriefFields.some(([key])=>key===validField))target=$('#editorialBrief_'+validField);
  if(targetStep==='dialogue'&&validField&&validField!=='beats'&&['audience_situation','premise','stake','hook','viewer_promise','setup','turn','payoff','ending'].includes(validField))target=$('#storyDesign_'+validField);
  if(!target&&targetStep==='dialogue'&&validField!=='body'&&Number.isInteger(line)){const index=(state.project.script?.story_design?.beats||[]).findIndex(beat=>Number(beat.line)===line);if(index>=0)target=$('[data-story-beat="'+index+'"]');}
  if(!target&&targetStep==='dialogue'&&validField==='beats')target=$('.story-beats');
  if(!target&&sceneId){const attribute=targetStep==='storyboard'?'boardScene':targetStep==='generate'?'generationScene':targetStep==='dialogue'?'dialogueScene':'';if(attribute)target=$$('[data-'+attribute.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())+']').find(node=>node.dataset[attribute]===sceneId)||null;
    if(target&&targetStep==='storyboard'&&validField&&['blocking','interaction','action','camera','setting','setup','payoff','continuity','shot_size','beat'].includes(validField))target=target.querySelector('[data-scene-field="'+validField+'"]')||target;
  }
  if(!target&&targetStep==='edit'&&clipId)target=$$('[data-caption-clip]').find(node=>node.dataset.captionClip===clipId)||null;
  if(!target&&targetStep==='edit'&&state.timelineClipId)target=$$('[data-edit-clip]').find(node=>node.dataset.editClip===state.timelineClipId)||null;
  if(target){let details=target.closest?.('details');while(details){details.open=true;details=details.parentElement?.closest?.('details');}target.scrollIntoView({block:'center'});target.focus?.();}
  if(targetStep==='edit'&&Number.isFinite(time)){const clip=timelineVideos().find(c=>c.id===state.timelineClipId),video=$('#timelineVideo');if(clip&&video&&clipVideoMedia(clip)){const position=(Number(clip.in??clip.trim_start)||0)+Math.min(Math.max(0,Number(clip.duration)-.04),Math.max(0,time-Number(clip.start))),apply=()=>{if(request===state.stageNavigation&&state.project?.id===projectId&&state.step==='edit'&&$('#timelineVideo')===video&&video.dataset?.clipId===clip.id)video.currentTime=position;};if(video.readyState>=1)apply();else video.addEventListener('loadedmetadata',apply,{once:true});}}
}

function renderDirectorFinish(){const p=state.project,output=currentOutput(),documents=currentJobs().find(j=>j.kind==='package'&&j.status==='completed'&&j.result?.downloads?.length),ready=currentTimelineReady();return `<div class="panel-intro"><span class="section-kicker">审片与交付</span><h2>值得发布，再交付</h2><p>完整播放一遍：人物为何这么做，变化是否可信，观众期待的答案是否得到兑现。</p></div><div class="delivery-checks"><div>${icon('script')}<span><strong>故事</strong><p>开场能进入，因果能接上，反转有铺垫，结尾有落点。</p></span></div><div>${icon('users')}<span><strong>人物与画面</strong><p>同框关系清楚；人物、服装、道具、视线和场景前后一致。</p></span></div><div>${icon('audio')}<span><strong>声音与节奏</strong><p>台词、音色与口型可接受，停顿有作用，字幕时间已对齐。</p></span></div></div>${!ready?'<div class="notice warn" style="margin:16px 0">当前仍有缺失或待更新的镜头，请回到镜头制作完成处理，再导出当前剪辑。</div>':''}${directorQualityMarkup({compact:true})}${productionReviewMarkup()}${stageReviewMarkup('final')}<div class="production-actions"><button class="btn primary" data-action="export"${ready?'':' disabled'}>${icon('download')} 导出当前剪辑 MP4</button><button class="btn" data-step="edit">${icon('scissors')} 返回剪辑</button><button class="btn" data-action="review">${icon('shield')} 事实与内容审核</button></div>${output?`<section class="detail-section"><h3>已保存的视频</h3><div class="row wrap" style="margin-top:12px"><span class="pill${output.result?.stale?' warn':' good'}">${output.result?.stale?'历史成片':'最近输出'}</span><span class="hint">${fmtDate(output.completed_at||output.created_at)}</span><a class="btn small" href="${esc(safeUrl(output.result.video_url))}" download>${icon('download')} 下载这一版</a>${douyinButton(output)}</div></section>`:''}${soundReviewMarkup()}<section class="detail-section"><div class="row spread wrap"><h3>工程与文字资料</h3><button class="btn small" data-action="package">生成资料包</button></div><p class="hint" style="margin:8px 0">包含工程、选题提案、脚本、剧情节拍、分镜、字幕草稿与审片记录；视频单独下载。</p>${documents?downloadLinks(documents):''}</section><div class="panel-actions"><span class="hint">继续修改会产生新版本。</span><button class="btn" data-action="fork-b">${icon('copy')} 另开一个导演稿</button></div>`;}
function previewMarkup(){if(!isDirectorProject())return legacyPreviewMarkup();if(state.step==='edit'){const clips=timelineVideos(),selected=clips.find(c=>c.id===state.timelineClipId)||clips[0];return `<aside class="preview-column timeline-preview" aria-label="当前剪辑预览"><div class="section-row"><h3>当前剪辑预览</h3><span class="pill">9:16</span></div><div id="timelinePreviewFrame" class="preview-frame">${timelinePreviewMediaMarkup(selected)}</div><div class="preview-foot"><span id="timelinePreviewLabel">${selected?esc(selected.title||scene(selected.scene_id)?.title||'当前片段')+(clipVideoMedia(selected)?'':' · 待生成'):'等待素材'}</span><span id="timelinePreviewTime" class="mono">${selected?secondsLabel(selected.start):'0.0s'}</span></div><p class="hint">连续预览按当前裁剪和顺序播放。点击“带包装预览”，查看字幕和画面特效。</p></aside>`;}const out=currentOutput(),cast=currentCast(),design=state.project.script?.story_design||{};if(out&&state.step==='finish')return legacyPreviewMarkup();return `<aside class="preview-column director-preview" aria-label="本片创作概览"><div class="section-row"><h3>本片创作概览</h3><span class="pill">${esc(state.project.format)}</span></div><div class="director-cast-preview">${(cast.length?cast:defaultCast()).slice(0,3).map(id=>{const a=actor(id);return `<figure><img src="${esc(projectActorPortrait(id))}" alt="${esc(a?.name)}参考形象"><figcaption>${esc(a?.name)}</figcaption></figure>`;}).join('')}<div class="reference-label">人物参考 · 生成画面需逐镜验收</div></div><div class="preview-note"><span class="section-kicker">观众为什么继续看</span><p>${esc(design.hook||'先找到一个具体、异常或难以选择的瞬间。')}</p></div><div class="preview-note"><span class="section-kicker">最后带走什么</span><p>${esc(design.payoff||design.ending||'用人物的选择、结果或一个可执行的方法，回应开场。')}</p></div><div class="preview-metrics"><div><strong>${state.project.scenes?.length||0}</strong><span>分镜</span></div><div><strong>${state.project.scenes?.filter(s=>visibleActors(s).length>1).length||0}</strong><span>多人同框</span></div><div><strong>${state.project.scenes?.filter(s=>sceneMedia(s)&&!s.media_stale).length||0}</strong><span>可用镜头</span></div></div>${out?`<button class="btn full" data-action="watch-render" data-id="${esc(out.id)}">${icon('play')} 看已保存视频</button>`:''}</aside>`;}
async function reviewWorkflow(stage){await saveNow();const names={script:'剧本',storyboard:'分镜',final:'成片'},entry=workflowStage(stage),requirementsChanged=isDirectorProject()&&stage==='script'&&needsScriptRewrite();showDialog(`${names[stage]}人工确认`,`<form id="workflowReviewForm"><input type="hidden" name="stage" value="${stage}"><p class="hint">确认记录绑定当前内容；后续修改相关内容会要求重新确认。</p>${requirementsChanged?'<div class="notice warn" style="margin-top:14px">制作要求已经变化。请先完成改稿，再确认剧本符合当前主题、题材、风格和时长。</div>':''}<div class="field" style="margin-top:16px"><label for="workflowNote">审阅备注（可选）</label><textarea id="workflowNote" name="note" rows="4" maxlength="2000" placeholder="记录判断依据、接受的取舍或还要观察的细节。"></textarea></div><label class="check-item"><input name="checked" type="checkbox" required><span>${stage==='final'?'我已完整播放当前剪辑，核对画面、声音和字幕。':stage==='storyboard'?'我已核对出镜角色、站位、互动、视线和衔接。':'我已审读钩子、动机、台词、铺垫、转折和结尾。'}</span></label>${requirementsChanged?'<label class="check-item" style="margin-top:12px"><input name="acknowledge_requirements" type="checkbox" value="true" required><span>已按新的主题、题材、风格和时长要求改稿并核对。</span></label>':''}</form>`,`${entry.status==='approved'?`<button class="btn" data-action="workflow-reopen" data-id="${stage}">标为待审</button>`:''}<button class="btn primary" type="submit" form="workflowReviewForm">确认当前${names[stage]}</button>`,{view:'workflow-review',iconName:'check',width:620});}
async function submitWorkflow(stage,action='approve',note='',{acknowledgeRequirements=false}={}){
  await saveNow();
  const acknowledge=isDirectorProject()&&stage==='script'&&action==='approve'&&acknowledgeRequirements===true;
  if(isDirectorProject()&&stage==='script'&&action==='approve'&&needsScriptRewrite()&&!acknowledge)throw new Error('请先按新要求改稿，并勾选“已按新的主题、题材、风格和时长要求改稿并核对”。');
  const project=await api(`/projects/${encodeURIComponent(state.project.id)}/workflow`,{method:'POST',data:{expected_revision:state.project.revision,action,stage,note,...(acknowledge?{acknowledge_requirements:true}:{})}});
  state.project=project.project||project;state.dirty=false;state.dialogDirty=false;await closeDialog(true);renderEditor();toast(action==='approve'?'当前阶段已确认。':'已标记为待重新审阅。');
}
async function generateScenes(ids){await saveNow();if(!stageApproved('script')||!stageApproved('storyboard'))throw new Error('请先确认当前剧本和分镜，再提交视频生成。');const chosen=[...new Set(ids||[])].filter(id=>scene(id));if(!chosen.length)throw new Error('请先选择需要生成的镜头。');for(const key of ['tts','happywan'])if(!providerReady(key))throw new Error(`请先在设置连接${providerLabel(key)}。`);return submitJob('video',{mode:'ai',video_engine:'happywan',happywan_mode:'audio_track',generation_scope:'scenes',scene_ids:chosen,voice:true,video:true,render:false,resolution:state.project.settings?.happywan_resolution||'720P',...directorOptions(),...contentOptions(),...castingOptions()});}
function invalidateSceneMedia(p,s){
  const related=(p.clips||[]).filter(c=>c.scene_id===s.id),hasVideo=asset(s.video_asset_id)?.kind==='video'||asset(s.asset_id)?.kind==='video'||related.some(c=>c.track==='video'&&asset(c.asset_id)?.kind==='video');
  if(hasVideo)s.media_stale=true;else delete s.media_stale;
  for(const c of related){if(c.track==='video'&&asset(c.asset_id)?.kind==='video')c.stale=true;else delete c.stale;}
  localWorkflowStale(['storyboard','final']);
}
function editSceneField(id,key,value){requireCurrentDraft({manual:true});recordEdit(p=>{const s=p.scenes.find(item=>item.id===id);if(!s)return;const before=s.direction?.[key]??s[key];if(JSON.stringify(before)===JSON.stringify(value))return;s.direction={...s.direction,[key]:value};s[key]=value;invalidateSceneMedia(p,s);p.script={...p.script,scene_directions:p.scenes.map((row,index)=>({line:index+1,actor_id:row.actor_id,...(row.direction||{})}))};});}
function moveScene(id,delta){recordEdit(p=>{const index=p.scenes.findIndex(s=>s.id===id),to=index+delta;if(index<0||to<0||to>=p.scenes.length)return;const bindings=captureStoryLineBindings(p);const [s]=p.scenes.splice(index,1);p.scenes.splice(to,0,s);reindexStoryLines(p,bindings);syncScriptFromDialogues(p);localWorkflowStale(['script','storyboard','final']);},{render:true});}
function linkedCaptions(clip,clips=state.project.clips||[]){return clips.filter(c=>c.track==='text'&&(c.parent_clip_id===clip.id||!c.parent_clip_id&&c.scene_id===clip.scene_id&&Number(c.start)>=Number(clip.start)-.001&&Number(c.start)<Number(clip.start)+Number(clip.duration)-.001));}
function rearrangeTimeline(p,ordered,before){let cursor=0;for(const c of ordered){const old=before.find(x=>x.id===c.id)||c,oldStart=Number(old.start)||0,newDuration=Number(c.duration),trimShift=(Number(c.in??c.trim_start)||0)-(Number(old.in??old.trim_start)||0);for(const text of linkedCaptions(old,p.clips)){const relative=Number(text.start)-oldStart-trimShift,from=Math.max(0,relative),to=Math.min(newDuration,relative+Number(text.duration));text.start=Number((cursor+from).toFixed(4));text.duration=Math.max(.04,Number((to-from).toFixed(4)));if(to<=from)text.enabled=false;else text.enabled=p.settings?.auto_caption===true;text.parent_clip_id=c.id;}c.start=Number(cursor.toFixed(4));cursor+=newDuration;}p.clips=[...p.clips.filter(c=>c.track!=='video'),...ordered];localWorkflowStale(['final']);}
function editClip(id,key,value){if(!Number.isFinite(value))throw new Error('请输入有效数字。');recordEdit(p=>{const ordered=timelineVideos(p),before=clone(ordered),c=ordered.find(item=>item.id===id);if(!c)return;const media=asset(c.asset_id),sourceDuration=Number(media?.duration)||(Number(c.in??c.trim_start)||0)+Number(c.duration);if(key==='volume'){if(value<0||value>1)throw new Error('原声音量为 0–1。');c.volume=value;}else if(key==='trim_start'){if(value<0||value>=sourceDuration-.039)throw new Error('裁剪起点须在源视频内，并保留至少一帧。');c.trim_start=value;delete c.in;c.duration=Math.min(Number(c.duration),sourceDuration-value);}else if(key==='duration'){if(value<.04||value+(Number(c.in??c.trim_start)||0)>sourceDuration+.001)throw new Error('使用时长超出源视频的剩余长度。');c.duration=value;}rearrangeTimeline(p,ordered,before);},{render:true});}
function moveClip(id,delta,targetId){recordEdit(p=>{const ordered=timelineVideos(p),before=clone(ordered),index=ordered.findIndex(c=>c.id===id),to=targetId?ordered.findIndex(c=>c.id===targetId):index+delta;if(index<0||to<0||to>=ordered.length||index===to)return;const [clip]=ordered.splice(index,1);ordered.splice(to,0,clip);rearrangeTimeline(p,ordered,before);},{render:true});}
function splitClip(id,seconds){recordEdit(p=>{const ordered=timelineVideos(p),before=clone(ordered),index=ordered.findIndex(c=>c.id===id),c=ordered[index];if(!c)return;if(!Number.isFinite(seconds)||seconds<.04||seconds>Number(c.duration)-.04)throw new Error('拆分点须位于片段内部，两侧至少保留一帧。');const old=clone(c),tail={...c,id:uid('clip'),trim_start:(Number(c.in??c.trim_start)||0)+seconds,duration:Number(c.duration)-seconds,title:(c.title||'片段')+' · 后半'};delete tail.in;c.duration=seconds;for(const caption of linkedCaptions(old,p.clips)){const rel=Number(caption.start)-Number(old.start),end=rel+Number(caption.duration);if(rel>=seconds){caption.parent_clip_id=tail.id;caption.start=Number(old.start)+rel;}else if(end>seconds){const copy={...caption,id:uid('caption'),parent_clip_id:tail.id,start:Number(old.start)+seconds,duration:end-seconds};caption.parent_clip_id=c.id;caption.duration=seconds-rel;p.clips.push(copy);}else caption.parent_clip_id=c.id;}tail.start=Number(old.start)+seconds;ordered.splice(index+1,0,tail);rearrangeTimeline(p,ordered,[...before,clone(tail)]);},{render:true});}
function rebuildCaptions(){recordEdit(p=>{p.clips=p.clips.filter(c=>c.track!=='text');for(const c of timelineVideos(p)){const s=p.scenes.find(s=>s.id===c.scene_id);if(!s?.text)continue;p.clips.push({id:uid('caption'),track:'text',scene_id:s.id,parent_clip_id:c.id,title:s.text,text:s.text,start:Number(c.start),duration:Number(c.duration),enabled:p.settings?.auto_caption===true,timing_source:'manual_estimate'});}localWorkflowStale(['final']);},{render:true});}
function previewClip(id,play=false){
  let clip=timelineVideos().find(c=>c.id===id);if(!clip)return;
  if(play&&!clipVideoMedia(clip)){const next=nextTimelineVideo(id);if(next)clip=next;else play=false;}
  state.timelineClipId=clip.id;
  pauseOtherMedia();
  const frame=$('#timelinePreviewFrame');if(!frame)return;
  frame.innerHTML=timelinePreviewMediaMarkup(clip);
  const label=$('#timelinePreviewLabel'),time=$('#timelinePreviewTime');
  if(label)label.textContent=(clip.title||scene(clip.scene_id)?.title||'当前片段')+(clipVideoMedia(clip)?'':' · 待生成');
  if(time)time.textContent=secondsLabel(clip.start);
  $$('[data-edit-clip]').forEach(el=>el.classList.toggle('selected',el.dataset.editClip===clip.id));
  $$('.edit-block').forEach(el=>el.classList.toggle('selected',el.dataset.id===clip.id));
  if(clipVideoMedia(clip))bindTimelinePreview(play);
}
function updateTimelinePreview(video){const clip=timelineVideos().find(c=>c.id===video.dataset.clipId);if(!clipVideoMedia(clip))return;const offset=Number(clip.in??clip.trim_start)||0,time=Number(clip.start)+Math.max(0,video.currentTime-offset),label=$('#timelinePreviewTime'),caption=$('#timelineCaption');if(label)label.textContent=secondsLabel(time);if(caption){const active=(state.project.clips||[]).filter(c=>c.track==='text'&&c.enabled!==false&&c.start<=time&&Number(c.start)+Number(c.duration)>time).at(-1);caption.textContent=active?.text||'';caption.hidden=!state.project.settings?.auto_caption||!active?.text;}}
function bindTimelinePreview(play=false){
  const video=$('#timelineVideo');if(!video)return;
  const c=timelineVideos().find(c=>c.id===video.dataset.clipId);if(!clipVideoMedia(c))return;
  const isCurrent=()=>$('#timelineVideo')===video;
  const apply=()=>{if(!isCurrent())return;state.timelineClipId=c.id;video.currentTime=Number(c.in??c.trim_start)||0;video.volume=clamp(c.volume??1,0,1);updateTimelinePreview(video);if(play)void video.play().catch(()=>toast('请点击播放器开始预览。'));};
  if(video.readyState>=1)apply();else video.addEventListener('loadedmetadata',apply,{once:true});
  let changing=false;
  video.addEventListener('timeupdate',()=>{
    if(changing||!isCurrent())return;
    const offset=Number(c.in??c.trim_start)||0;if(video.currentTime<offset-.05){video.currentTime=offset;return;}
    updateTimelinePreview(video);
    if(video.currentTime>=offset+Number(c.duration)-.035){
      const wasPlaying=!video.paused,next=nextTimelineVideo(c.id);changing=true;video.pause();
      if(wasPlaying&&next)previewClip(next.id,true);else video.currentTime=offset+Number(c.duration)-.04;
      changing=false;
    }
  });
  video.addEventListener('ended',()=>{if(!isCurrent())return;const next=nextTimelineVideo(c.id);if(next)previewClip(next.id,true);});
}
async function handleDirectorAction(action,button){const id=button?.dataset?.id;if(action==='production-refresh'){await loadProductionReview({force:true});refreshProductionReviewPanel();return true;}if(action==='production-add'){await openProductionIssue({stage:button.dataset.stage||'final',sceneId:id||'',clipId:button.dataset.clipId||''});return true;}if(action==='production-resolve'){await openProductionResolution(id);return true;}if(action==='production-reopen'){await reopenProductionIssue(id);return true;}if(action==='production-locate'){await locateProductionFinding({stage:button.dataset.stage,sceneId:button.dataset.sceneId||'',clipId:button.dataset.clipId||'',time:button.dataset.time===undefined?null:Number(button.dataset.time),field:button.dataset.field||'',line:button.dataset.line===undefined?null:Number(button.dataset.line)});return true;}if(action==='add-story-beat'){addStoryBeat();return true;}if(action==='remove-story-beat'){removeStoryBeat(Number(id));return true;}if(action==='preview-presentation'){await openPresentationPreview();return true;}if(action==='project-history'){await renderProjectHistory();return true;}if(action==='inspect-version'){inspectProjectVersion(id);return true;}if(action==='restore-version'){await restoreProjectVersion(id);return true;}if(action==='open-script'){state.step='dialogue';renderEditor();return true;}if(action==='workflow-review'){await reviewWorkflow(id);return true;}if(action==='workflow-reopen'){await submitWorkflow(id,'reopen');return true;}if(action==='locate-scene'){await saveNow();state.step='storyboard';state.locateScene=id;renderEditor();return true;}if(action==='generate-scene'){await generateScenes([id]);return true;}if(action==='generate-pending'){await generateScenes(state.project.scenes.filter(s=>!sceneMedia(s)||s.media_stale).map(s=>s.id));return true;}if(action==='generate-selected'){await generateScenes([...(state.selectedScenes||[])]);return true;}if(action==='scene-up'||action==='scene-down'){moveScene(id,action==='scene-up'?-1:1);return true;}if(action==='preview-take'){const media=asset(id),take=state.project.scenes?.flatMap(s=>s.takes||[]).find(t=>t.id===button.dataset.takeId&&t.asset_id===id);if(media)showDialog('镜头素材预览',`<video controls playsinline preload="metadata" src="${esc(slicePreview(media,take))}" style="display:block;width:100%;max-height:60vh" aria-label="历史镜头素材"></video>`,`<button class="btn" data-action="close-dialog">返回镜头</button>`,{view:'take-preview',iconName:'video',width:650});return true;}if(action==='select-take'){await saveNow();const result=await api(`/projects/${encodeURIComponent(state.project.id)}/takes`,{method:'POST',data:{expected_revision:state.project.revision,scene_id:id,take_id:button.dataset.takeId}});state.project=result.project||result;await refreshState(true);toast('镜头版本已采用，请重新审看剪辑。');return true;}if(action==='preview-clip'){previewClip(id,false);return true;}if(action==='timeline-start'){const first=timelineVideos()[0];if(first)previewClip(first.id,true);return true;}if(action==='clip-up'||action==='clip-down'){moveClip(id,action==='clip-up'?-1:1);return true;}if(action==='remove-clip'){recordEdit(p=>{const ordered=timelineVideos(p),before=clone(ordered),c=ordered.find(c=>c.id===id);if(!c)return;const paired=new Set(linkedCaptions(c,p.clips).map(x=>x.id));p.clips=p.clips.filter(x=>x.id!==id&&!paired.has(x.id));rearrangeTimeline(p,ordered.filter(x=>x.id!==id),before);},{render:true});return true;}if(action==='split-clip'){const c=timelineVideos().find(c=>c.id===id);if(c)showDialog('拆分当前片段',`<form id="splitClipForm"><input type="hidden" name="id" value="${esc(id)}"><div class="field"><label for="splitPoint">距片段开始多少秒拆分</label><input id="splitPoint" name="seconds" type="number" step="0.04" min="0.04" max="${Number(c.duration)-.04}" value="${(Number(c.duration)/2).toFixed(2)}" required></div><p class="hint">两段继续引用同一源素材，可各自修剪和调整顺序。</p></form>`,`<button class="btn primary" type="submit" form="splitClipForm">拆分片段</button>`,{view:'split-clip',iconName:'scissors',width:500});return true;}if(action==='rebuild-captions'){if((state.project.clips||[]).some(c=>c.track==='text')&&!await confirmAction('重建字幕草稿？','当前字幕文字与时间将由镜头对白重新生成。','重建草稿'))return true;rebuildCaptions();return true;}return false;}
async function renderProjectHistory(){await saveNow();state.versions=await api(`/projects/${encodeURIComponent(state.project.id)}/versions`);const versions=state.versions.slice().sort((a,b)=>Number(b.project_revision)-Number(a.project_revision));showDialog('稿件历史',`<div class="notice" style="margin-bottom:18px">每次内容保存都会保留上一稿。恢复后可继续修改，镜头素材仍在各自的版本中。</div><form id="projectCheckpointForm"><div class="row wrap"><div class="field grow"><label for="checkpointLabel">给当前稿命名</label><input id="checkpointLabel" name="label" maxlength="200" placeholder="例如：对白定稿 / 导演初剪 / 客户确认稿"></div><button class="btn" type="submit"${canEditCurrent()?'':' disabled'}>保存检查点</button></div></form>${versions.length?`<div class="project-version-list">${versions.slice(0,40).map(v=>`<article class="list-card"><div class="row spread wrap"><div class="grow"><strong>${esc(v.label||`第 ${v.project_revision} 稿`)}</strong><p class="hint">v${v.project_revision} · ${fmtDate(v.created_at)} · ${v.snapshot?.scenes?.length||0} 个镜头</p></div><span class="pill">${v.automatic?'自动存档':'命名检查点'}</span></div><div class="row wrap" style="margin-top:10px"><button class="btn small" data-action="inspect-version" data-id="${esc(v.id)}">查看这一稿</button><button class="btn small" data-action="restore-version" data-id="${esc(v.id)}"${canEditCurrent()?'':' disabled'}>恢复这一稿</button></div></article>`).join('')}</div>`:empty('还没有存档','编辑并保存后会保留上一稿，也可以现在保存一个命名检查点。')}`,`<span class="hint">当前工程 v${state.project.revision}</span><button class="btn" data-action="close-dialog">回到工作台</button>`,{view:'project-history',iconName:'history',width:820});}
function inspectProjectVersion(id){const version=state.versions.find(v=>v.id===id),snapshot=version?.snapshot;if(!snapshot)return;showDialog(version.label||'历史稿件',`<div class="row wrap" style="margin-bottom:16px"><span class="pill">v${version.project_revision}</span><span>${esc(snapshot.format)}</span><span class="hint">${fmtDate(version.created_at)}</span></div><h3>${esc(snapshot.name)}</h3><pre class="version-script">${esc([snapshot.script?.hook,snapshot.script?.body,snapshot.script?.cta].filter(Boolean).join('\n'))}</pre><details class="detail-section"><summary>这一稿的镜头安排</summary>${(snapshot.scenes||[]).map((shot,index)=>`<div class="list-card"><strong>镜头 ${index+1} · ${esc(shot.title)}</strong><p>${esc(shot.text)}</p><p class="hint">${esc(shot.direction?.setting||'')} ${esc(shot.direction?.blocking||'')}</p></div>`).join('')}</details>`,`<button class="btn" data-action="project-history">返回稿件历史</button><button class="btn primary" data-action="restore-version" data-id="${esc(id)}"${canEditCurrent()?'':' disabled'}>恢复这一稿</button>`,{view:'project-version',iconName:'history',width:820});}
async function restoreProjectVersion(id){const version=state.versions.find(v=>v.id===id);if(!version)return;if(!canEditCurrent())throw new Error('当前制作或导出尚未结束，请稍后恢复稿件。');if(!await confirmAction('恢复这份历史稿？',`当前工程将切换为“${version.label||'第 '+version.project_revision+' 稿'}”。当前稿会保留为新存档。`,'恢复稿件'))return;await saveNow();await api(`/projects/${encodeURIComponent(state.project.id)}/versions/${encodeURIComponent(id)}/restore`,{method:'POST',data:{expected_revision:state.project.revision}});state.dialogDirty=false;await closeDialog(true);await boot(state.project.id,{preserveTheme:true});toast('历史稿已恢复，请核对当前镜头与剪辑。');}
function initDirectorEvents(){document.addEventListener('input',e=>{const el=e.target;if(el.dataset.editorialField)editEditorialBrief(el.dataset.editorialField,el.value);if(el.dataset.beatField&&el.tagName==='TEXTAREA')editStoryBeat(Number(el.dataset.id),el.dataset.beatField,el.value);if(el.dataset.storyField){recordEdit(p=>{p.script={...p.script,story_design:{...p.script?.story_design,[el.dataset.storyField]:el.value}};localWorkflowStale(['script','storyboard','final']);});}if(el.dataset.sceneField&&el.tagName==='TEXTAREA')editSceneField(el.dataset.id,el.dataset.sceneField,el.value);if(el.dataset.captionField==='text')recordEdit(p=>{const c=p.clips.find(c=>c.id===el.dataset.id);if(c){c.text=el.value;c.timing_source='manual';localWorkflowStale(['final']);}});});document.addEventListener('change',async e=>{const el=e.target;try{if(el.id==='issueClip'||el.id==='issueScene'){syncProductionIssueAnchors(el.id==='issueClip'?'clip':'scene');return;}if(el.dataset.beatField&&el.tagName==='SELECT'){editStoryBeat(Number(el.dataset.id),el.dataset.beatField,el.value);refreshStoryBeatEditor(Number(el.dataset.id),el.dataset.beatField);return;}if(el.dataset.visibleActor){const s=scene(el.dataset.id),ids=new Set(visibleActors(s));if(el.checked)ids.add(el.dataset.visibleActor);else ids.delete(el.dataset.visibleActor);ids.add(s.actor_id);editSceneField(s.id,'visible_actor_ids',[...ids]);renderCreatePage();}if(el.dataset.sceneField&&el.tagName!=='TEXTAREA'){editSceneField(el.dataset.id,el.dataset.sceneField,el.type==='checkbox'?el.checked:el.value);}if(el.dataset.selectScene){state.selectedScenes||=new Set();if(el.checked)state.selectedScenes.add(el.dataset.selectScene);else state.selectedScenes.delete(el.dataset.selectScene);}if(el.dataset.clipField)editClip(el.dataset.id,el.dataset.clipField,Number(el.value));if(el.dataset.captionField&&el.dataset.captionField!=='text'){const value=Number(el.value),total=Math.max(0,...timelineVideos().map(c=>Number(c.start)+Number(c.duration)));if(!Number.isFinite(value)||value<0)throw new Error('请输入有效字幕时间。');recordEdit(p=>{const c=p.clips.find(c=>c.id===el.dataset.id);if(!c)return;if(el.dataset.captionField==='start'){if(value>=total)throw new Error('字幕起点须在视频内。');c.start=value;c.duration=Math.max(.04,Math.min(Number(c.duration),total-value));}else{if(value<.04||value+Number(c.start)>total+.001)throw new Error('字幕时长超出视频范围。');c.duration=value;}c.timing_source='manual';localWorkflowStale(['final']);});}if(el.dataset.directorToggle){recordEdit(p=>{p.settings[el.dataset.directorToggle]=el.checked;if(el.dataset.directorToggle==='auto_caption')for(const c of p.clips)if(c.track==='text')c.enabled=el.checked;localWorkflowStale(['final']);});}}catch(error){if(el.dataset.beatField&&el.tagName==='SELECT')refreshStoryBeatEditor(Number(el.dataset.id),el.dataset.beatField);formError(error.message);toast(error.message,'error');}});let dragId;document.addEventListener('dragstart',e=>{const row=e.target.closest?.('[data-edit-clip]');if(!row||!canEditCurrent())return;dragId=row.dataset.editClip;e.dataTransfer?.setData('text/plain',dragId);});document.addEventListener('dragover',e=>{if(dragId&&e.target.closest?.('[data-edit-clip]'))e.preventDefault();});document.addEventListener('drop',e=>{const row=e.target.closest?.('[data-edit-clip]');if(!dragId||!row)return;e.preventDefault();moveClip(dragId,0,row.dataset.editClip);dragId=null;});document.addEventListener('dragend',()=>dragId=null);}

// A short-video creator sees one decision at a time. Director controls remain
// available without changing the saved project merely by switching the view.
const simpleKinds=[
  {id:'talk',label:'讲清一个问题',format:'口播',content_type:'business_story',icon:'script'},
  {id:'story',label:'讲个小故事',format:'小故事',content_type:'business_story',icon:'video'},
  {id:'service',label:'介绍我的服务',format:'口播',content_type:'brand_intro',icon:'users'}
];
const simpleExamples=[
  '刚开公司的老板，第一次找代理记账，应该先问清哪些事？',
  '客户说“先干活，月底再一起结算”，我想提醒小老板先确认好交付和付款约定。',
  '介绍我们的财税代理、工商代办服务，让有需要的老板愿意来咨询。'
];
function simpleKind(p=state.project){return p?.settings?.content_type==='brand_intro'?'service':p?.format==='口播'?'talk':'story';}
function simpleStep(){return state.step==='topic'?'topic':['dialogue','storyboard'].includes(state.step)?'dialogue':'generate';}
function scriptSpeakerNames(){
  const names=new Map([['xiaodu','小都'],['小都','小都']]);
  for(const {id,name} of state.actors||[])if(name){names.set(name,name);if(id)names.set(id,name);}
  return names;
}
// Resolve only an exact speaker label at the beginning of a line. Keep the
// underlying draft unchanged for quotation, revision checks and scene matching.
function publicScriptBody(value,streaming=false){
  const names=scriptSpeakerNames();
  let body=String(value||'').replace(/^([ \t]*)([^\r\n：:]{1,80})[：:][ \t]*/gm,(raw,indent,label)=>{
    const name=names.get(label.trim());
    return name?indent+name+'：':raw;
  });
  // An SSE packet can end halfway through an internal actor ID.
  if(streaming)body=body.replace(/(^|[\r\n])([ \t]*)([a-zA-Z0-9_-]+)[ \t]*$/,(raw,br,indent,last)=>
    [...names].some(([id,name])=>id!==name&&String(id).startsWith(last))?br+indent:raw);
  return body;
}
function simpleScriptLines(p=state.project){
  const names=scriptSpeakerNames();
  const script=p?.script||{},raw=String(script.body||'').trim().split(/[\r\n]+/);
  const textOnly=s=>String(s||'').trim().replace(/^([^：:]{1,80})[：:]\s*/u,(all,label)=>names.has(label.trim())?'':all);
  // A summary hook or CTA may mirror a spoken line. Only deduplicate
  // metadata when the board doesn't explicitly stage an extra delivery.
  const staged=(p?.scenes||[]).filter(s=>s.text?.trim()).length;
  const embedded=(summary,line)=>staged<=raw.length&&textOnly(summary)===textOnly(line);
  const source=[embedded(script.hook,raw[0])?'':script.hook,script.body,embedded(script.cta,raw.at(-1))?'':script.cta].filter(Boolean).join('\n');
  const lines=source.split(/[\r\n]+/).map(line=>line.trim()).filter(Boolean).map(text=>{
    const match=/^([^：:]{1,80})[：:]\s*([\s\S]*)$/.exec(text);
    return match&&names.has(match[1].trim())?{speaker:names.get(match[1].trim()),text:match[2]}:{speaker:'',text};
  });
  if(lines.length)return lines;
  return (p?.scenes||[]).map(s=>({speaker:names.get(s.actor_id)||'',text:s.text||''})).filter(row=>row.text.trim());
}
function simpleModelMarkup(){
  const configured=state.settings?.llm?.model||state.capabilities?.llm?.model||'',actual=state.project?.script?.generation?.model||'';
  const label=actual?'本稿使用':configured?'文案模型':'文案模型未连接';
  return `<div class="simple-model">${icon('spark')}<span>${label}${actual||configured?'：<strong>'+esc(actual||configured)+'</strong>':''}</span>${actual&&configured&&actual!==configured?`<span class="hint">下次生成：${esc(configured)}</span>`:''}<button class="text-btn" data-view="settings">设置</button></div>`;
}
function hasRunningProjectJob(job){return state.jobs.some(other=>other.project_id===job.project_id&&['queued','running'].includes(other.status));}
function flexibleDrama(p=state.project){
  return isDirectorProject(p)&&p.settings?.creator_mode==='simple'&&contentType(p)==='business_story'&&['短剧','情景剧','漫剧'].includes(p.format);
}
function dramaPlan(p=state.project){
  const plan=p?.script?.drama_plan;
  if(!plan||!Array.isArray(plan.parts)||!plan.parts.length||!(plan.duration_seconds>0))return null;
  // Don't attach old part numbers to a manually reordered / shortened script.
  if(p.scenes?.length&&plan.parts.at(-1).last_line!==p.scenes.length)return null;
  return plan;
}
function dramaDuration(p=state.project){
  const plan=dramaPlan(p);
  if(!plan)return Number(p?.settings?.planned_duration||30);
  if(p===state.project&&currentTimelineReady()){
    const end=Math.max(0,...p.clips.filter(c=>c.enabled!==false).map(c=>Number(c.start||0)+Number(c.duration||0)));
    if(end)return Math.ceil(end-1e-7);
  }
  return Math.ceil(plan.duration_seconds);
}
function storyTiming(p=state.project){
  const cut=p&&state.project?.id===p.id?currentOutput():null;
  if(cut&&!cut.result.stale&&Number(cut.result.output_revision)===Number(p.revision)&&Number(cut.result.duration)>0)
    return '成片 '+Number(Number(cut.result.duration).toFixed(2))+' 秒';
  const shots=(p?.scenes||[]).reduce((sum,s)=>sum+(Number(s.duration)||0),0);
  if(shots>0)return '分镜约 '+Number(shots.toFixed(1))+' 秒';
  if(flexibleDrama(p)&&!dramaPlan(p)&&!p?.script?.body)return '按剧情分段';
  return '约 '+dramaDuration(p)+' 秒';
}
function caseRole(id){
  const roles=state.project?.script?.case_drama?.roles;
  return roles&&Object.hasOwn(roles,id)&&typeof roles[id]==='string'?roles[id]:'';
}
function caseDirection(text){
  if(typeof text!=='string')return '';
  return text.replace(/\b[a-zA-Z][a-zA-Z0-9_-]*\b/g,id=>caseRole(id)||id);
}
function sceneCastName(a){
  const role=caseRole(a?.id),name=actorDisplayName(a);
  return role&&name&&role!==name?role+'（'+name+' 饰）':role||name;
}
function dramaSummaryMarkup(plan=dramaPlan()){
  if(!plan)return '';
  const count=plan.parts.at(-1).last_line,ready=currentTimelineReady();
  const description=ready?'各段已排入同一条时间轴，可合成一条视频。':'视频按镜头生成并计费，完成后自动合成一条视频。'+backgroundNotice();
  const caseDrama=state.project?.script?.case_drama;
  if(caseDrama){
    const status={accepted:'已采用精修稿',kept:'精修后保留首稿',skipped:'本次未完成精修，已保留首稿',off:'未开启自动精修'}[caseDrama.polish]||'';
    const shots=state.project.scenes?.length;
    return '<div class="drama-summary"><details><summary><strong>普法短剧 · 约 '+dramaDuration()+' 秒 · '+plan.parts.length+' 段</strong> · 制作说明</summary>'+
      '<span>对白为情景演绎。'+description+'</span></details><span>'+esc(status)+'</span>'+
      (shots?'<button type="button" class="text-btn" data-action="chat-result" data-id="scenes">查看 '+shots+' 个分镜 '+icon('forward')+'</button>':'')+'</div>';
  }
  if(state.project?.settings?.comedy_mode==='duo'){
    const groups=plan.parts.map(pt=>pt.first_line===pt.last_line?'第 '+pt.first_line+' 句':'第 '+pt.first_line+'–'+pt.last_line+' 句');
    const actual=new Set(state.project.scenes.filter(s=>s.generated_video).map(s=>s.video_asset_id||s.asset_id)).size;
    return '<div class="drama-summary"><details><summary><strong>双人喜剧 · 约 '+dramaDuration()+' 秒 · '+Number(count)+' 句对白 · '+(ready?actual+' 条原片':'预计连拍 '+groups.length+' 段')+'</strong></summary><span>'+
      (state.project.script?.duo?.polish==='kept'?'试读未通过，已保留首稿。':'')+(ready?'各句共用所在段的原声画面，剪辑可逐句调整。':groups.join(' / ')+'。按实测配音和转场分段，每段单独计费。局部重拍只提交选中的对白。')+'</span></details></div>';
  }
  const unchanged=state.project.script?.dialogue_unchanged?'<span class="drama-restored">对白沿用了初稿，这一轮只安排了表演和分镜。</span>':'';
  const restored=state.project.script?.original_dialogue_restored?'<span class="drama-restored">打磨稿遗漏了情节，已保留原版对白。分镜由系统自动编排，请先确认画面。</span>':unchanged;
  return '<div class="drama-summary"><details><summary><strong>全片约 '+dramaDuration()+' 秒 · '+plan.parts.length+' 段 · '+Number(count)+' 个镜头</strong> · 制作说明</summary><span>'+description+'</span></details>'+restored+'</div>';
}
function originalDramaReply(job){
  if(!job||job.project_id!==state.project?.id||job.result?.stale)return '';
  if(job.kind==='script'&&['completed','failed','cancelled'].includes(job.status))return job.options?.original_drama_text||'';
  if(job.kind!=='creative'||job.status!=='completed')return '';
  const reply=job.result?.reply;
  if(typeof reply!=='string'||!reply.trim())return '';
  if(typeof job.has_original_drama==='boolean')return job.has_original_drama?reply:'';
  // Old replies have no structured cast. Count actual labelled lines, not
  // section headings or names that are merely mentioned in a description.
  let spoken=0;
  const names=new Set();
  for(const m of reply.replace(/[*_`]/g,'').matchAll(/(?:^|[\n\r。？！!?]|\s{2,})[ \t]*[【「]?([\p{L}\d·]{1,12})[】」]?(?:[（(][^（）()\n]{1,24}[）)])?[ \t]*[:：][ \t]*(?=\S)/gu)){
    if(/^(?:经营情景短剧|情景短剧|短剧|标题|剧名|时间|地点|场景|人物|角色|对白|动作|剧情|结尾|旁白|画外音|镜头\d*|分镜\d*|第.{1,3}[幕场段集])$/.test(m[1]))continue;
    names.add(m[1]);spoken++;
  }
  return spoken>=3&&names.size>=2?reply:'';
}
function dramaStageMarkup(plan,row,index,reviewed=false){
  if(!plan&&!reviewed)return '';
  const part=plan?.parts.findIndex(item=>item.first_line===index+1)??-1;
  let heading='';
  if(part>=0&&plan.parts.length>1){
    const section=plan.parts[part];
    heading='<h4 class="drama-part">第 '+(part+1)+' 段<span>'+(state.project?.settings?.comedy_mode==='duo'?'对白 ':'镜头 ')+Number(section.first_line)+'–'+Number(section.last_line)+' · 约 '+Math.ceil(section.duration_seconds)+' 秒</span></h4>';
  }
  // Stage directions are separate from the lines read aloud by each voice.
  const p=state.project,directions=(reviewed||p.script?.case_drama)&&p.script.scene_directions;
  const direction=row?.direction||directions?.[index];
  if(!direction||['default','brief'].includes(direction.source))return heading;
  const previous=p.scenes?.[index-1]?.direction||directions?.[index-1];
  const action=direction.action&&direction.action!==previous?.action?direction.action:'';
  const location=direction.setting&&(index===0||direction.scene_cut)?direction.setting:'';
  const reaction=(reviewed||p.script?.case_drama||p?.settings?.comedy_mode==='duo')&&direction.interaction!==previous?.interaction&&
    !/^(?:当前说话人执行本句动作|用可见的微动作承接剧情|以克制的即时反应承接上一句)/.test(direction.interaction)?direction.interaction:'';
  const note=[...new Set([location,action,reaction].filter(s=>typeof s==='string'&&s.trim()))].join(' · ');
  return heading+(note?'<div class="drama-action">'+esc(p.script?.case_drama?caseDirection(note):reviewed?publicDirection(note):note)+'</div>':'');
}
function publicDirection(value){
  if(typeof value!=='string')return '';
  const names=scriptSpeakerNames();
  return value.trim().replace(/\b[a-zA-Z][a-zA-Z0-9_-]*\b/g,id=>names.get(id)||id);
}
// Reviews belong to a saved screenplay. Keep the author's dialogue and the
// quote-selection range free of editorial or actor-only information.
function writersRoom(p=state.project){
  const script=p?.script,review=script?.writers_room;
  if(review?.version!==1||!script.body||script.mode==='manual'||p.settings?.script_needs_rewrite)return null;
  return review;
}
function polishReportMarkup(p,review){
  const report=review?.polish;
  if(report?.version!==1||!Array.isArray(report.history)||!Array.isArray(report.changes))return '';
  const issue={opening:'开场缘由',motive:'老板的顾虑',service:'顾问交付',proof:'事实依据',reply:'对手戏',choice:'老板的选择'};
  const reason={terms:'数字或期限有变，退回',evidence:'办理前提有疑点，退回',timing:'超过时长，退回',speech:'台词校验未通过',mismatch:'原句不符，退回',
    skipped:'本轮未完成，沿用上版',repeat:'与之前的版本相同，停止',accepted:'对读后采纳',kept:'对读后保留上版',unverified:'对读证据不足，沿用上版',tie:'两版接近，沿用上版',ready:'未发现值得改动的对白'};
  const rows=report.history.slice(0,2).map((row,i)=>{
    if(row?.round!==i+1||!Object.hasOwn(reason,row.result))return '';
    const focus=Object.hasOwn(issue,row.issue)?' · '+issue[row.issue]:'';
    return '<li><strong>第 '+(i+1)+' 轮'+focus+'</strong><span>'+reason[row.result]+'</span></li>';
  }).join('');
  if(!rows)return '';
  const {lines,offset,count,merged}=authoredReading(p),map=review.shot_lines;
  if(map!=null&&!merged&&(!Array.isArray(map)||map.length!==count||map.some((n,i)=>n!==i+1)))return '';
  const changes=[];
  for(const change of report.changes.slice(0,6)){
    if(!Number.isInteger(change?.line)||change.line<1||change.line>count)return '';
    const number=offset+change.line,actual=lines[number-1]?.text;
    if(typeof change.before!=='string'||!change.before.trim()||!actual||actual!==change.after||actual===change.before)return '';
    changes.push('<div class="polish-change"><button type="button" data-action="jump-turn" data-id="'+number+'">读第 '+number+' 句</button>'+
      '<p><b>原句</b>'+esc(change.before)+'</p><p><b>定稿</b>'+esc(actual)+'</p></div>');
  }
  const label=changes.length?'采纳 '+changes.length+' 句':report.stop==='skipped'||report.stop==='invalid'?'本轮未完成，保留原稿':'保留原稿';
  return '<details class="polish-report"><summary><strong>自动精修</strong><span>'+label+'</span>'+icon('chevron-down')+'</summary><ol>'+rows+'</ol>'+changes.join('')+'</details>';
}
function writersReviewMarkup(p=state.project){
  const review=writersRoom(p);
  if(!review)return '';
  const notes=[['客户的委托',review.commission],['经办进展',review.service],['决定的转折',review.turn],['试读意见',review.note]]
    .filter(([,value])=>typeof value==='string'&&value.trim()).map(([label,value])=>'<dt>'+label+'</dt><dd>'+esc(publicDirection(value))+'</dd>').join('');
  const warnings=Array.isArray(review.warnings)?review.warnings.map(publicDirection).filter(Boolean):[];
  const polish=polishReportMarkup(p,review);
  if(!notes&&!warnings.length)return polish;
  const status=warnings.length?'有待核对':[
    Number.isInteger(review.readers)&&review.readers>0?review.readers+' 位角色试读':'',
    Number.isInteger(review.edits)&&review.edits>0?'修改 '+review.edits+' 处':''
  ].filter(Boolean).join(' · ');
  return polish+'<details class="writers-review"><summary><strong>编剧审读</strong>'+
    (status?'<span'+(warnings.length?' class="writers-caution"':'')+'>'+esc(status)+'</span>':'')+
    icon('chevron-down')+'</summary><dl>'+notes+(warnings.length?'<dt class="writers-caution">待核对</dt><dd><ul>'+
      warnings.map(message=>'<li>'+esc(message)+'</li>').join('')+'</ul></dd>':'')+'</dl></details>';
}
// The reader is a projection of the current script. It never stores a working
// draft or submits a generation job. Keep backstage notes out of the projection.
function screenplayEntry(p){
  if(!p?.script?.body||p.settings?.script_needs_rewrite||!['短剧','漫剧','情景剧','小故事'].includes(p.format))return '';
  return '<button type="button" data-action="screenplay-room" class="btn small" aria-haspopup="dialog">'+icon('book')+'编剧室</button>';
}
// A continuous turn of speech may occupy several paid shots. Project only
// the saved author's map onto reading views. All editing stays in shot space.
function authoredReading(p,spoken=simpleScriptLines(p)){
  const script=p?.script||{},map=writersRoom(p)?.shot_lines;
  const body=simpleScriptLines({script:{body:script.body}});
  const offset=simpleScriptLines({script:{hook:script.hook,body:script.body},scenes:p?.scenes}).length-body.length;
  const original={lines:spoken,offset,count:body.length};
  if(!Array.isArray(map)||map.length!==body.length||!map.length||map.at(-1)===map.length||offset<0)return original;
  const raw=String(script.body).split(/[\r\n]+/).filter(row=>row.trim());
  const labels=raw.map(text=>/^\s*([^：:]{1,80})[：:]/u.exec(text)?.[1]?.trim());
  const directions=new Map((Array.isArray(script.scene_directions)?script.scene_directions:[]).map(d=>[d?.line,d?.actor_id]));
  const names=scriptSpeakerNames();
  const lines=spoken.slice(0,offset);
  for(let i=0;i<body.length;i++){
    const row=body[i],display=spoken[offset+i],id=directions.get(i+1);
    if(!Number.isSafeInteger(map[i])||(i===0?map[i]!==1:map[i]!==map[i-1]&&map[i]!==map[i-1]+1)||
      !row.speaker||!row.text||display?.speaker!==row.speaker||display.text!==row.text||
      (id&&id!==labels[i]&&names.get(id)!==row.speaker))return original;
    if(i&&map[i]===map[i-1]){
      if(labels[i]!==labels[i-1]||row.speaker!==body[i-1].speaker||
        (id&&directions.get(i)&&directions.get(i)!==id))return original;
      const previous=lines.at(-1);
      previous.text+=(raw[i-1].match(/[ \t]+$/)?.[0]||'')+row.text;
      previous.lastShot=i;
    }else lines.push({...row,firstShot:i,lastShot:i});
  }
  return {lines:lines.concat(spoken.slice(offset+body.length)),offset,count:map.at(-1),merged:true};
}
function screenplayReading(p){
  const script=p.script,review=writersRoom(p),names=scriptSpeakerNames();
  const roles=new Map(Object.entries(script.case_drama?.roles||{}).map(([id,role])=>[names.get(id),role]));
  const list=value=>Array.isArray(value)?value:[];
  const {lines,offset,count,merged}=authoredReading(p);
  const directions=new Map(list(script.scene_directions).map(d=>[d?.line,d]));
  const beats=new Map(list(script.story_design?.beats).map(b=>[b?.line,b?.role]));
  const turns={pressure:'冲突',turn:'转折',payoff:'兑现',bridge:'转场'};
  const acts=[],speakers=[],changes=[],techniques=[],continuity=[];
  let previous,previousTurn='';
  const rows=lines.map((line,i)=>{
    const number=merged?(line.firstShot??-1)+1:i+1-offset;
    const d=number>0&&(merged||number<=count)?directions.get(number):null;
    const aligned=d&&!['default','brief'].includes(d.source)&&(!line.speaker||line.speaker===names.get(d.actor_id));
    let turn=beats.get(number);
    for(let shot=number;!turn&&shot<=line.lastShot;shot++)turn=beats.get(shot+1);
    if(!acts.length)acts.push('开场');
    // A cut or a shift of dramatic purpose starts a reading section. Render
    // chunks and billing boundaries must never be mistaken for act breaks.
    if(number>1&&(aligned&&d.scene_cut||Object.hasOwn(turns,turn)&&turn!==previousTurn)){
      acts.push(Object.hasOwn(turns,turn)?turns[turn]:'转场');
    }
    if(turn)previousTurn=turn;
    const actorName=line.speaker||names.get(d?.actor_id)||'';
    const speaker=roles.get(actorName)||actorName;
    if(speaker&&!speakers.includes(speaker))speakers.push(speaker);
    const action=aligned?[d.scene_cut||!previous||d.setting!==previous.setting?d.setting:'',
      d.action!==previous?.action?d.action:'',(review||script.case_drama)&&d.interaction!==previous?.interaction?d.interaction:'']
      .map(script.case_drama?caseDirection:publicDirection).filter(value=>value&&!/^(?:当前说话人执行本句动作|用可见的微动作承接剧情|以克制的即时反应承接上一句)/.test(value)):[];
    if(merged&&aligned)for(let shot=number;shot<=line.lastShot;shot++){
      const next=directions.get(shot+1);
      if(!next||['default','brief'].includes(next.source))continue;
      for(const value of [next.action,next.interaction]){
        const text=publicDirection(value);
        if(text&&!/^(?:保持上镜结束时|听者安静看着说话者|听者保留上一拍|视线沿上镜|当前说话人执行本句动作|用可见的微动作承接剧情|以克制的即时反应承接上一句)/.test(text))action.push(text);
      }
    }
    previous=aligned?d:null;
    return {number:i+1,speaker,text:line.text,act:acts.length,action:[...new Set(action)].join(' · '),
      beat:Object.hasOwn(turns,turn)?turn:'',sceneStart:!!(aligned&&d.scene_cut)};
  });
  for(const change of list(review?.changes)){
    if(!Number.isInteger(change?.line)||change.line<1||change.line>count)continue;
    const original=change.before,row=rows[change.line+offset-1];
    if(typeof original==='string'&&original.trim()&&row?.text===change.after&&original!==row.text){
      changes.push({number:row.number,speaker:row.speaker,before:original,after:row.text});
    }
  }
  for(const item of list(review?.continuity)){
    const name=names.get(item?.actor_id),detail=publicDirection(item?.detail);
    if(name&&speakers.includes(name)&&detail)continuity.push({name,detail});
  }
  for(const t of list(review?.techniques)){
    if(!t||typeof t.title!=='string'||!t.title.trim()||!['选题','主笔','试戏','复演','审稿','分镜'].includes(t.stage)||
      !['IBSEN','Zenstory','艾玛编剧','Screenwriting Skills','Scriptforge'].includes(t.source))continue;
    if(!techniques.some(x=>x.stage===t.stage&&x.source===t.source&&x.title===t.title)){
      techniques.push({stage:t.stage,title:t.title,source:t.source});
    }
  }
  const title=String(script.title||p.name||'剧本').replace(/[\r\n]+/g,' ');
  const cast=list(review?.actor_ids).map(id=>names.get(id)).filter(name=>speakers.includes(name));
  const rounds=[1,2].includes(review?.rounds)?review.rounds:0;
  const usage=review||script.case_drama?screenplayUsage(list(script.generation?.attempts)):'';
  const exchanges=screenplayExchanges(rows,offset,count,list(review?.table_read));
  const decision=screenplayDecision(review,lines,rows,offset,count,merged);
  const marks=rehearsalMarks(review,rows,offset,count,merged);
  return {title,rows,speakers,acts,changes,continuity,techniques,cast,rounds,usage,exchanges,decision,marks};
}
// A reference points into the authored body. Never substitute the draft
// synopsis, a guessed narrator, or a physical shot for a missing line.
function screenplayDecision(review,lines,rows,offset,count,merged){
  const d=review?.decision,map=review?.shot_lines;
  if(!d||typeof d!=='object'||Array.isArray(d)||!count||offset<0)return null;
  if(map!=null&&!merged&&(!Array.isArray(map)||map.length!==count||map.some((n,i)=>n!==i+1)))return null;
  const checks=[
    ['goal','老板想办什么','老板今天急着办的事说清了吗？'],
    ['obstacle','哪句话扭转了局面','哪条新发现让原来的办法行不通了？'],
    ['intervention','小都怎么处理','小都亲手替老板解决了哪一步？'],
    ['choice','老板最后怎么选','老板为这个决定做了什么？']
  ];
  if(!checks.some(([key])=>Object.hasOwn(d,key)))return null;
  const entries=checks.map(([key,label,question])=>{
    const n=d[key],i=Number.isSafeInteger(n)&&n>=1&&n<=count?offset+n-1:-1;
    const row=lines[i]?.speaker&&lines[i].text&&rows[i];
    if(key==='intervention'&&row){
      if(/(?:明天|明早|过几天|回头|稍后|下周|等.{1,8}再).{0,10}(?:我|去|问|办|找|算|查|帮|对)/u.test(row.text))label='小都打算下一步做什么';
      else if(/[?？]$/.test(row.text))label='小都追问了什么';
    }
    return {label,question,row:row||null};
  });
  return {entries,calculation:d.calculation_pending===true,open:publicDirection(d.open)};
}
function decisionRewrite(index){
  const tasks=[
    '让第一次见到他们的人从第一轮对话就听懂老板的生意、今天找子都办什么，以及为什么等不得。别让老板自报家门。',
    '把老板最有把握的一句话留到小都当面核实。让观众听到凭什么改口，给老板一次有道理的反驳。',
    '让小都用在场的材料，当面替老板办成一步。用老板接下来的反应证明这一步的用处，少说以后打算做什么。',
    '让老板自己收回开场的主张，用具体行动承担选择的代价。收住话头，别替观众总结道理。'
  ];
  return Number.isInteger(index)&&tasks[index]?'请打磨整集剧本。'+tasks[index]+'保留已有事实、数字、人物关系和原有委托，不能编造新凭证、到账、承诺或第三人的回应。给我完整剧本，不生成视频。':'';
}
function screenplayDecisionMarkup({entries,calculation,open},editable=false){
  const items=entries.map(({label,row,question},index)=>'<section class="screenplay-decision"><header><h3>'+label+'</h3>'+
    (row?'<button type="button" data-action="screenplay-view" data-id="read" data-read-line="'+row.number+'">读第 '+row.number+' 句</button>':'')+'</header>'+
    (row?'<p><strong>'+esc(row.speaker)+'</strong>'+esc(row.text)+'</p>'+(row.action?'<p class="decision-action">'+esc(row.action)+'</p>':''):
      '<p class="decision-gap">没找到对应台词。'+question+'</p>')+(editable?'<button class="decision-fix" type="button" data-action="decision-polish" data-id="'+index+'">'+icon('edit')+' 拟修改要求</button>':'')+'</section>').join('');
  return items+(open?'<aside class="decision-open"><strong>待核实</strong>'+esc(open)+(calculation&&editable?'<button class="decision-fix" type="button" data-action="decision-polish" data-id="4">补这一笔账</button>':'')+'</aside>':'');
}
// Hold back the response and the stage directions until the reader reveals
// them. Use only visible current lines. Hooks, CTAs and scene resets stay out.
function screenplayExchanges(rows,offset,count,notes){
  const body=rows.slice(offset,offset+count);
  if(new Set(body.map(r=>r.speaker).filter(Boolean)).size!==2)return [];
  const pairs=[];
  const match=index=>index>0&&index<body.length&&body[index].speaker&&body[index-1].speaker&&
    body[index].speaker!==body[index-1].speaker&&!body[index].sceneStart&&body[index].beat!=='bridge'&&body[index-1].beat!=='bridge';
  const noteAt=i=>notes.find(n=>Number.isInteger(n?.line)&&n.line===i+1&&
    ['office','assignment','certainty','echo','lecture','yield','close','handback'].includes(n.kind)&&
    typeof n.label==='string'&&n.label.length<=30&&typeof n.suggestion==='string'&&n.suggestion.length<=180);
  const add=(i,label,note)=>{
    if(!match(i)||pairs.some(p=>p.reply===body[i]))return;
    pairs.push({lead:body[i-1],reply:body[i],label,note:note?{label:note.label,suggestion:note.suggestion,line:offset+note.line}:null});
  };
  for(let i=0;i<body.length&&pairs.length<3;i++){
    const note=noteAt(i);
    if(note)add(match(i)?i:i+1,'试读',note);
  }
  for(const [beat,title] of [['turn','转折'],['pressure','交锋'],['payoff','选择']]){
    if(pairs.length>=4)break;
    const i=body.findIndex((r,n)=>r.beat===beat&&match(n));
    if(i>0)add(i,title);
  }
  if(!pairs.length){
    const i=body.findIndex((r,n)=>match(n)&&/[？?！!]$/.test(body[n-1].text));
    add(i>0?i:body.findIndex((r,n)=>match(n)),'接话');
  }
  return pairs.sort((a,b)=>a.reply.number-b.reply.number);
}
function screenplayExchangeMarkup(pairs){
  return pairs.map(({lead,reply,label,note})=>{
    const play=[lead,reply].filter(r=>r.action).map(r=>'<p class="exchange-action"><b>'+esc(r.speaker)+'</b> '+esc(r.action)+'</p>').join('');
    return '<section class="screenplay-exchange"><h3>'+esc(label)+'　·　第 '+lead.number+'–'+reply.number+' 句</h3>'+
      '<p><strong>'+esc(lead.speaker)+'</strong>'+esc(lead.text)+'</p>'+
      '<details><summary>看'+esc(reply.speaker)+'怎么接</summary><p><strong>'+esc(reply.speaker)+'</strong>'+esc(reply.text)+'</p>'+
      play+(note?'<aside>第 '+note.line+' 句　'+esc(note.label)+'<p>'+esc(note.suggestion)+'</p></aside>':'')+
      '</details></section>';
  }).join('');
}
function screenplayUsage(attempts){
  const labels={writer_draft:'初稿',writer_first:'角色试戏',writer_second:'对手试戏',writer_retake_first:'角色复演',writer_retake_second:'对手复演',writer_edit:'审稿',writer_polish1:'精修首轮',writer_vote1:'首次对读',writer_polish2:'精修复查',writer_vote2:'再次对读',writer_stage:'分镜',dialogue_repair:'对白修订',budget_repair:'字数修订'};
  if(state.project?.script?.case_drama)Object.assign(labels,{initial:'案件初稿',case_repair:'补齐案情与分镜',case_polish:'逐镜精修'});
  const rows=[];
  let total=0,reported=0;
  for(const item of attempts){
    if(!Object.hasOwn(labels,item?.kind))continue;
    const level=Object.hasOwn(reasoningLevels,item.reasoning_effort)?'请求思考档位 '+reasoningLevels[item.reasoning_effort]:'';
    const tokens=item.usage?.total_tokens;
    const known=item.status!=='skipped'&&Number.isSafeInteger(tokens)&&tokens>=0;
    if(known){total+=tokens;reported++;}
    const note=item.status==='skipped'?'已跳过':known?tokens.toLocaleString('zh-CN')+' tokens':'用量未返回';
    rows.push('<div><dt>'+labels[item.kind]+'</dt><dd>'+note+(level?'<span>'+level+'</span>':'')+'</dd></div>');
  }
  if(!rows.length)return '';
  return '<details class="screenplay-usage"><summary>文字模型用量'+(reported?' · 已记录 '+total.toLocaleString('zh-CN')+' tokens':'')+'</summary>'+
    '<dl>'+rows.join('')+'</dl><p class="hint">仅统计本稿各阶段返回的用量，实际扣费以服务商账单为准。</p></details>';
}
function screenplayNotes({cast,rounds,continuity,techniques,usage}){
  const castLine=rounds?'<p class="screenplay-cast">'+esc(cast.join('、'))+' 试戏 '+rounds+' 轮'+(rounds===2?'，含一轮复演':'')+'</p>':'';
  const actors=continuity.map(c=>'<div><dt>'+esc(c.name)+'</dt><dd>'+esc(c.detail)+'</dd></div>').join('');
  const craft=techniques.map(t=>'<div><dt>'+esc(t.stage)+'</dt><dd>'+esc(t.title)+'<span>'+esc(t.source)+'</span></dd></div>').join('');
  return '<div class="screenplay-notes">'+castLine+usage+
    (actors?'<h3>人物与动作衔接</h3><dl>'+actors+'</dl>':'')+
    (craft?'<h3>本集用到的编剧方法</h3><dl>'+craft+'</dl>':'')+'</div>';
}
// Seek only by authored dialogue. A long speech can cover several shots.
function rehearsalMarks(review,rows,offset,count,merged){
  const map=review?.shot_lines,proof=review?.payoff;
  if(!count||offset<0||proof?.version!==1||map!=null&&!merged&&
    (!Array.isArray(map)||map.length!==count||map.some((n,i)=>n!==i+1)))return [];
  const marks=[],name=scriptSpeakerNames().get('xiaodu');
  for(const [key,label] of [['defense','老板据理力争'],['turn','小都查明'],['price','老板改口']]){
    const {line,quote}=proof[key]||{};
    if(!Number.isSafeInteger(line)||line<1||line>count||typeof quote!=='string'||
       (quote.match(/[\p{L}\p{N}]/gu)||[]).length<3||Array.from(quote).length>36)return [];
    const row=rows[offset+line-1];
    if(!row?.speaker||!row.text.includes(quote)||(key==='turn')!==(row.speaker===name)||
       (key==='price'&&marks[0].speaker!==row.speaker)||marks.at(-1)?.number>=row.number||
       rows.slice(offset,offset+count).some(r=>r!==row&&r.text.includes(quote)))return [];
    marks.push({number:row.number,label,quote,speaker:row.speaker});
  }
  return marks;
}
function rehearsalMarkup(book,cursor){
  const r=book.rows[cursor-1],last=book.rows.length,mark=book.marks.find(m=>m.number===cursor);
  const go=(n,label,attr='')=>'<button type="button" data-action="screenplay-view" data-id="rehearse" data-cursor="'+n+'" '+attr+(n<1||n>last?' disabled':'')+'>'+label+'</button>';
  const portraits=book.speakers.map(name=>{
    const matches=state.actors.filter(a=>(caseRole(a.id)||a.name)===name);
    const src=matches.length===1?creativeActorPortrait(matches[0]):'';
    return '<div class="rehearse-face'+(r.speaker===name?' speaking':'')+'">'+
      (src?'<img src="'+esc(src)+'" alt="">':'<span>'+esc(Array.from(name)[0])+'</span>')+
      '<strong>'+esc(name)+'</strong></div>';
  }).join('');
  const pins=book.marks.map(m=>go(m.number,'<b>'+String(m.number).padStart(2,'0')+'</b>'+m.label,
    'aria-current="'+(m.number===cursor)+'" title="'+esc(m.quote)+'"')).join('');
  const i=mark?r.text.indexOf(mark.quote):-1;
  const line=i<0?esc(r.text):esc(r.text.slice(0,i))+'<mark>'+esc(mark.quote)+'</mark>'+esc(r.text.slice(i+mark.quote.length));
  return '<article class="rehearse" data-position="'+cursor+'"><div class="rehearse-cast">'+portraits+'</div>'+
    (pins?'<nav aria-label="关键对白">'+pins+'</nav>':'')+
    '<section class="rehearse-dialogue" aria-live="polite" aria-atomic="true"><strong>'+esc(r.speaker||'旁白')+'</strong><p>'+line+'</p>'+
    (r.action?'<aside>'+esc(r.action)+'</aside>':'')+'</section>'+
    '<div class="rehearse-transport">'+go(cursor-1,'上一句','data-step-back')+
    '<div><span>第 '+cursor+' / '+last+' 句</span><progress value="'+cursor+'" max="'+last+'" aria-label="走戏进度"></progress></div>'+
    go(cursor<last?cursor+1:1,cursor<last?'下一句':'从头读','data-step-next')+'</div></article>';
}
function rehearsalKey(e){
  if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.isComposing||!['ArrowRight','ArrowLeft'].includes(e.key)||
    state.dialogView!=='screenplay'||!e.target?.closest?.('#dialogBody,#dialogFooter'))return false;
  const next=e.key==='ArrowRight';
  const go=$('#dialogBody .rehearse '+(next?'[data-step-next]':'[data-step-back]'));
  if(!go||go.disabled||next&&go.dataset.cursor==='1')return false;
  e.preventDefault();go.click();return true;
}
function rehearsalRewrite(book,index){
  const row=book.rows[index-1];
  if(!row?.speaker||!row.text)return '';
  const anchor=book.marks.find(m=>m.number===index);
  const task=anchor?.label==='老板据理力争'?'让老板的一句反驳先赢得观众，给小都一个必须认真接住的事实。':
    anchor?.label==='小都查明'?'让小都用老板认可的依据当场办妥一件事，逼他重新看待自己的决定。':
    anchor?.label==='老板改口'?'让老板自己收回开头的主张，演出他为这个选择放弃了什么。':
    '让这句真能接住对方，把改变带进下一句或紧跟着的动作。';
  return '请打磨整集剧本的对手戏。重点看'+row.speaker+'这句「'+Array.from(row.text).slice(0,160).join('')+'」。'+task+
    '保留人物、事实、数字、时间、承诺和结局。只做必要的前后呼应，不另编证据。先给完整剧本，不生成视频。';
}
function screenplayPages(book){
  return [['read','读剧本'],...(book.speakers.length===2?[['rehearse','走戏']]:[]),['blind','遮名试读'],
    ...(book.exchanges?.length?[['exchange','对手戏']]:[]),
    ...(book.decision?[['decision','委托复盘']]:[]),
    ...(book.changes.length?[['changes','改稿对照']]:[]),
    ...(book.rounds||book.continuity.length||book.techniques.length||book.usage?[['notes','本集手记']]:[])];
}
function screenplayMarkup(book,page,act,role,cursor=1){
  const blind=page==='blind',reading=page==='read'||blind;
  const pages=screenplayPages(book).map(([id,label])=>'<button type="button" data-action="screenplay-view" data-id="'+id+'" aria-pressed="'+(page===id)+'">'+label+'</button>').join('');
  const filter=(key,label,all,items,selected)=>items.length<2?'':'<select data-read-filter="'+key+'" aria-label="'+label+'"><option value="0">'+all+'</option>'+
    items.map((item,i)=>'<option value="'+(i+1)+'"'+(i+1===selected?' selected':'')+'>'+esc(item)+'</option>').join('')+'</select>';
  const filters=reading?filter('act','按幕阅读','全剧',book.acts.map((label,i)=>'第 '+(i+1)+' 幕 · '+label),act)+
    (blind?'':filter('role','按角色阅读','所有角色',book.speakers,role)):'';
  let content='';
  if(page==='rehearse')content=rehearsalMarkup(book,cursor);
  if(page==='notes')content=screenplayNotes(book);
  if(page==='exchange')content=screenplayExchangeMarkup(book.exchanges);
  if(page==='decision')content=screenplayDecisionMarkup(book.decision,state.view==='create'&&state.project?.script?.mode!=='manual'&&!pendingScriptSync()&&!activeProduction()&&!state.browserExport);
  if(page==='changes')content=book.changes.map(c=>'<section class="screenplay-change"><h3>第 '+c.number+' 句　'+esc(c.speaker)+'</h3>'+
    '<div><p><b>初稿</b>'+esc(c.before)+'</p><p><b>定稿</b>'+esc(c.after)+'</p></div></section>').join('');
  if(reading){
    let previousAct;
    for(const row of book.rows){
      if(act&&act!==row.act||role&&book.speakers[role-1]!==row.speaker)continue;
      if(book.acts.length>1&&row.act!==previousAct)content+='<h3 class="screenplay-act">第 '+row.act+' 幕 · '+esc(book.acts[row.act-1])+'</h3>';
      previousAct=row.act;
      const cue=blind?'':(row.speaker?'<b>'+esc(row.speaker)+'</b>':'')+(row.action?'<em>（'+esc(row.action)+'）</em>':'');
      content+='<div class="screenplay-line" data-line="'+row.number+'"><span>'+String(row.number).padStart(2,'0')+'</span><div>'+cue+'<p>'+esc(row.text)+'</p></div></div>';
    }
    if(!content)content='<p class="screenplay-empty">这一幕没有该角色的台词，可以切换到全剧阅读。</p>';
  }
  return '<section class="screenplay-room" data-page="'+page+'" data-act="'+act+'" data-role="'+role+'">'+
    '<div class="screenplay-bar"><div class="screenplay-pages" role="group" aria-label="阅读方式">'+pages+'</div>'+
    (filters?'<div class="screenplay-filters">'+filters+'</div>':'')+'</div>'+
    (blind?'':'<h2>'+esc(book.title)+'</h2>')+content+'</section>';
}
// Force non-Latin Character and Action elements per https://fountain.io/syntax/.
// Export the complete draft, never the notes, rejected takes or internal IDs.
function screenplayFile(book,format,blind=false){
  const fountain=!blind&&format==='fountain';
  const blocks=blind?[]:[(fountain?'Title: ':'')+book.title];
  let previousAct;
  for(const row of book.rows){
    if(book.acts.length>1&&row.act!==previousAct)blocks.push((fountain?'# ':'')+'第 '+row.act+' 幕 · '+book.acts[row.act-1]);
    previousAct=row.act;
    if(blind){blocks.push(row.number+'　'+row.text);continue;}
    if(row.action)blocks.push((fountain?'!':'')+row.action.replace(/[\r\n]+/g,' '));
    const speaker=row.speaker.replace(/[\r\n]+/g,' ');
    blocks.push((fountain?'@'+(speaker||'旁白')+'\n':speaker?speaker+'：':'')+row.text);
  }
  const name=book.title.replace(/[<>:"/\\|?*\u0000-\u001f]/g,'').trim().slice(0,70);
  return {filename:blind?'遮名试读.txt':(name||'剧本')+'-全剧.'+(fountain?'fountain':'txt'),text:blocks.join('\n\n')+'\n'};
}
function readScreenplay(action,button){
  const p=state.project,body=$('#dialogBody'),room=body.querySelector('.screenplay-room'),open=action==='screenplay-room';
  if(!open&&(!room||state.dialogView!=='screenplay'))return;
  if(!screenplayEntry(p)||!open&&(room.dataset.project!==p.id||room.dataset.revision!==String(p.revision))){
    if(!open)void closeDialog(true);
    toast('剧本已更新，请重新打开编剧室。');return;
  }
  const book=screenplayReading(p);
  const page=open?(button?.dataset?.page==='decision'&&book.decision?'decision':button?.dataset?.page==='rehearse'&&book.speakers.length===2?'rehearse':'read'):action==='screenplay-view'?button.dataset.id:room.dataset.page;
  if(!screenplayPages(book).some(([key])=>key===page))return;
  if(action==='screenplay-download'){
    const file=screenplayFile(book,button.dataset.id,page==='blind');
    const url=URL.createObjectURL(new Blob([file.text],{type:'text/plain;charset=utf-8'})),link=document.createElement('a');
    link.href=url;link.download=file.filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
    return;
  }
  const filter=(key,max)=>{
    const value=Number(button?.dataset.readFilter===key?button.value:room?.dataset[key]);
    return !open&&Number.isInteger(value)&&value>0&&value<=max?value:0;
  };
  const jump=page==='read'&&room?.dataset.page==='decision'&&Number(button?.dataset.readLine);
  const position=Number(button?.dataset?.cursor),cursor=Number.isSafeInteger(position)&&position>0&&position<=book.rows.length?position:1;
  const html=screenplayMarkup(book,page,jump?0:filter('act',book.acts.length),page==='read'&&!jump?filter('role',book.speakers.length):0,cursor);
  const rewrite=(page==='exchange'||page==='rehearse')&&state.view==='create'&&p.script.mode!=='manual'&&
    !pendingScriptSync()&&!activeProduction()&&!state.browserExport;
  const footer='<div class="screenplay-files">'+(rewrite&&page==='rehearse'?'<button type="button" class="btn small primary" data-action="rehearse-polish">从这句精修</button>':rewrite?'<button type="button" class="btn small primary" data-action="screenplay-polish">拟整集精修要求</button>':'')+
    '<button type="button" class="btn small" data-action="screenplay-download" data-id="txt">'+
    icon('download')+(page==='blind'?'遮名全文 · TXT':'全剧 · TXT')+'</button>'+
    (page==='blind'?'':'<button type="button" class="btn small" data-action="screenplay-download" data-id="fountain">'+icon('download')+'全剧 · Fountain</button>')+'</div>';
  if(open)showDialog('编剧室',html,footer,{view:'screenplay',iconName:'book',width:796});
  else{
    body.innerHTML=html;
    $('#dialogFooter').innerHTML=footer;applyIcons($('#dialogFooter'));
    body.scrollTop=0;
    const focus=action==='filter'?'[data-read-filter="'+button.dataset.readFilter+'"]':'[aria-pressed="true"]';
    const step=page==='rehearse'&&position&&body.querySelector('.rehearse '+(button.hasAttribute('data-step-back')&&cursor>1?'[data-step-back]':'[data-step-next]'));
    (step||body.querySelector(focus))?.focus({preventScroll:true});
  }
  const panel=body.querySelector('.screenplay-room');
  panel.dataset.project=p.id;panel.dataset.revision=String(p.revision);
  if(jump){
    const line=panel.querySelector('.screenplay-line[data-line="'+jump+'"]');
    if(line){
      line.tabIndex=-1;
      line.focus({preventScroll:true});
      body.scrollTop=Math.max(0,line.getBoundingClientRect().top-panel.querySelector('.screenplay-bar').getBoundingClientRect().bottom-12);
    }
  }
}
function reviewedMaterial(p){
  const s=p?.script;
  return s?.writers_room&&JSON.stringify([s.hook,s.body,s.cta]);
}
function originalDramaForScript(job=latestSimpleTask(['script'])){
  if(!job||job.kind!=='script'||job.project_id!==state.project?.id)return null;
  const id=job.options?.original_drama_job_id||job.options?.source_creative_job_id;
  const source=currentJobs().find(item=>item.id===id);
  return originalDramaReply(source)?source:originalDramaReply(job)?job:null;
}
function originalDramaButton(job){
  if(!originalDramaReply(job))return '';
  if(job.kind==='creative'&&caseWritingRequest(job.options?.user_message)){
    const failed=latestSimpleTask(['script']);
    if((failed?.options?.original_drama_job_id||failed?.options?.source_creative_job_id)===job.id&&failedCaseBrief(failed))return '';
  }
  const busy=dramaRewriteBusy()||state.creativeFollowupBusy||state.creativeFollowups.has(job.id);
  return '<button type="button" class="btn small original-drama" data-action="original-drama" data-id="'+esc(job.id)+'" data-project-id="'+esc(state.project.id)+'" data-revision="'+Number(state.project.revision)+'" title="沿用本条回复的完整剧情和人物，只打磨剧本和分镜"'+(busy?' disabled':'')+'>用原稿打磨短剧</button>';
}
function dramaNeedsCopy(p=state.project){
  return Boolean(!isDirectorProject(p)||currentOutputs().length||currentJobs().some(j=>['video','pipeline','voice'].includes(j.kind))||
    p.clips?.some(c=>['audio','voice'].includes(c.track)&&c.asset_id||c.track==='video'&&c.asset_id&&asset(c.asset_id)?.kind!=='image')||
    p.scenes?.some(s=>s.audio_asset_id||s.reference_audio_asset_id||s.video_asset_id||s.takes?.length||sceneMedia(s)));
}
function dramaRewriteBusy(){
  return Boolean(state.chatSending||state.simpleBusy||state.jobSubmitBusy||state.bForkBusy||state.browserExport||
    state.projectActionBusy||state.autoExportStarting||activeProduction()||pendingPipelineRender()||pendingScriptSync()||
    currentJobs().some(j=>state.jobActionBusy.has(j.id)||state.simpleExportJobs.has(j.id)||state.autoExportJobs.has(j.id)));
}
function unappliedScript(job,preview=chatPreview(job)){
  return Boolean(preview?.body&&(['queued','running','failed','cancelled'].includes(job?.status)||job?.result?.stale||preview.phase==='stale'));
}
function plainRewriteReady(p){
  return Boolean(p?.script?.body?.trim()&&!p.deleted_at&&!state.deletedProjectIds.has(p.id)&&!needsScriptRewrite(p)&&
    !pendingScriptSync()&&!unappliedScript(latestSimpleTask(['script'])));
}
function plainRewriteButton(p){
  if(!plainRewriteReady(p))return '';
  const connected=providerReady('llm');
  return '<button type="button" class="btn" data-action="plain-rewrite" data-project-id="'+esc(p.id)+'" data-revision="'+Number(p.revision)+
    '" title="'+(connected?'确认后另存一份改稿，保留原稿和成片':'请先在模型设置里连接文案模型')+'"'+
    (!connected||dramaRewriteBusy()?' disabled':'')+'>改成大白话</button>';
}
function plainRewriteInstruction(p){
  const extra=p.script.case_drama?'保留案情、核查经过和处理结果，分清怀疑和查实。':
    contentType(p)==='practical_guide'?'口播和图文一起改，步骤顺序不变。':
    ['短剧','情景剧','漫剧'].includes(p.format)?'有对白就让人物顺着对方的话往下接，保留各自的语气和动作，分镜跟着对白改。':'';
  return '把整篇文案改成大白话，像当面跟朋友讲这件事。谁做了什么、结果怎样，直接说。长句拆开，行话换成家常话，必须留的词顺口解释清楚。保留原来的事实、数字、条件、人物和结局。'+extra+'给我完整新稿，不生成视频。';
}
async function rewriteInPlainLanguage(button){
  const {projectId:id,revision}=button.dataset,epoch=state.dataEpoch;
  function checkSource(){
    const p=state.project;
    if(confirmResolve||dramaRewriteBusy()||state.creativeFollowupBusy||state.chatUploadBusy)return false;
    if(state.view!=='create'||state.advancedEditor||epoch!==state.dataEpoch||p?.id!==id||Number(p.revision)!==Number(revision)||!plainRewriteReady(p))
      throw new Error('这稿已更新，请打开当前文案再改。');
    if(state.dirty||state.saving||state.conflict)throw new Error('请先保存当前修改，再改成大白话。');
    if(state.chatDrafts[id]?.trim()||$('#simpleChatInput')?.value?.trim()||state.chatQuotes[id]?.length||state.chatReferences[id]?.length||state.chatTargets[id])
      throw new Error('输入框里还有内容或选中的素材。请先发出或清空，再改整篇。');
    if(!providerReady('llm'))throw new Error('请先在设置连接文案模型。');
    return true;
  }
  if(!checkSource())return;
  const confirmed=await confirmAction('把整篇改成大白话？','小都会另存一份，把长句拆开，行话讲明白。原稿、对话和成片都保留。改稿可能多次调用文字模型，按实际用量计费。不会生成视频。','发送改稿要求');
  if(!confirmed||!checkSource())return;
  state.simpleBusy=true;
  try{
    const body=state.project.script.body;
    await ensureSimpleProject({copy:true});
    const p=state.project;
    if(p.id===id||p.source_project_id!==id||Number(p.source_revision)!==Number(revision)||p.script?.body!==body)
      throw new Error('副本和原稿对不上，已停止改稿。请回到原稿再试。');
    const message=plainRewriteInstruction(p);
    state.chatResultView='script';
    const job=await submitJob('script',{mode:'ai',...contentOptions(p),...directorOptions(p),...castingOptions(p),
      format:p.format,user_message:message,revision_note:message,adaptive_polish:false});
    if(job)trackScriptFollowup(job);
  }finally{state.simpleBusy=false;refreshChatFragments();}
}
function dramaRewriteSource(job){
  const p=state.project;
  if(!p||job&&(job.project_id!==p.id||job.status!=='failed'||job.recovery_project_id||
    !(job.script_recovery||job.drama_requires_rewrite)||jobRevisionConflict(job)||
    job.project_revision!=null&&Number(job.project_revision)!==Number(p.revision)))return null;
  const preview=chatPreview(job),lines=simpleScriptLines(job?{script:preview}:p);
  if(!job?.drama_requires_rewrite&&(!lines.length||new Set(lines.map(l=>l.speaker).filter(Boolean)).size>1))return null;
  const body=lines.map(l=>(l.speaker?l.speaker+'：':'')+l.text).join('\n');
  const title=preview?.title||p.script?.title||p.name;
  return {title,body};
}
function dramaRewriteButton(job=null){
  if(!dramaRewriteSource(job))return '';
  const label=job?.drama_requires_rewrite?'重新写双人短剧':'改成双人短剧';
  return `<button type="button" class="btn small" data-action="drama-rewrite" data-project-id="${esc(state.project.id)}" data-revision="${Number(state.project.revision)}" data-id="${esc(job?.id||'')}" data-retry-count="${Number(job?.retry_count||0)}" title="保留原来的主题、情节和人物，只写双人剧本和分镜"${dramaRewriteBusy()?' disabled':''}>${label}</button>`;
}
function failedCaseBrief(job){
  const p=state.project;
  if(job?.kind!=='script'||job.status!=='failed'||!p||job.project_id!==p.id||job.recovery_project_id||
    job.recovery_job_id||job.diagnostics?.uncertain_external_request||
    job.result?.stale||jobRevisionConflict(job)||job.project_revision!=null&&Number(job.project_revision)!==Number(p.revision)||
    p.settings?.series||p.settings?.comedy_mode||latestSimpleTask(['script'])?.id!==job.id)return '';
  // A follow-up may contain the assistant's discarded dialogue. Only the
  // linked user's request (or the user turn preserved on a fork) is a brief.
  const link=job.options?.original_drama_job_id||job.options?.source_creative_job_id;
  const source=link?currentJobs().find(j=>j.id===link&&j.kind==='creative'&&j.status==='completed'&&!j.result?.stale):job;
  const options=source?.options;
  if(!options||options.target||options.quotes?.length||options.reference_asset_ids?.length)return '';
  if(caseWritingRequest(options.user_message))return options.user_message;
  const turns=options.conversation_context;
  if(!link&&options.original_drama_text&&turns?.length===1&&turns[0].role==='user'&&caseWritingRequest(turns[0].content))return turns[0].content;
  return '';
}
// A saved response alone can also be a rejected draft. These two checkpoints
// prove the script has passed and the same task can finish without rewriting.
function caseResumeStage(job){
  if(job?.kind!=='script'||job.status!=='failed'||job.drama_requires_rewrite||job.script_recovery)return '';
  if(job.phase==='storyboard'||job.steps?.[job.step_index]?.kind==='storyboard'||
    job.steps?.some(step=>step.kind==='script'&&step.status==='completed'))return 'storyboard';
  return job.diagnostics?.skipped_writer_stage==='case_polish'?'case_polish':'';
}
function casePreviewMarkup(job,body,title){
  if(!body)return '';
  return '<details class="chat-recovery"><summary>'+(caseResumeStage(job)?'查看中断时的预览':'查看未采用的草稿')+'</summary>'+chatBodyMarkup(body,title)+'</details>';
}
function caseRecoveryMarkup(job){
  if(!failedCaseBrief(job))return '';
  const busy=dramaRewriteBusy()||state.creativeFollowupBusy;
  const resume=caseResumeStage(job);
  const message=resume==='case_polish'?'精修中断，已保留通过检查的初稿。继续将跳过本次精修，不会重复请求文字模型。':
    resume==='storyboard'?'剧本已写好，分镜尚未保存。继续使用已有剧本，不会重复请求文字模型。':
    '这次未完成。可按你最初提供的案情重写，保留调查经过和处理结果。最多调用 3 次文字模型，按实际用量计费。';
  return '<div class="chat-recovery script-recovery"><p>'+message+'</p>'+
    '<button type="button" class="btn small primary" data-action="'+(resume?'simple-retry':'case-rewrite')+'" data-id="'+esc(job.id)+'" data-project-id="'+esc(job.project_id)+'" data-revision="'+Number(state.project.revision)+'" data-retry-count="'+Number(job.retry_count||0)+'"'+(busy?' disabled':'')+'>'+(resume?'继续整理分镜':'按原案重写、精修并分镜')+'</button>'+
    (job.error?'<details><summary>查看原因</summary><p>'+esc(job.error)+'</p></details>':'')+'</div>';
}
// Reuse an existing request only when the user would be submitting exactly
// these unfinished shots on the same revision. A retake has its own scope.
function pausedVoiceVideo(){
  const task=latestSimpleTask(['voice','video','pipeline']),p=state.project;
  if(!p||!voicePaddingState(task)||task.kind!=='video'||task.recovery_project_id||
    task.project_revision!==p.revision||jobRevisionConflict(task)||state.dirty||state.saving||
    state.conflict||activeProduction()||pendingScriptSync()||needsScriptRewrite())return null;
  const ids=task.options?.scene_ids;
  if(!Array.isArray(ids)||!ids.length)return null;
  const all=(p.scenes||[]).filter(s=>!sceneMedia(s)||s.media_stale);
  return all.length===ids.length&&all.every(s=>ids.includes(s.id))?task:null;
}
function jobRecoveryMarkup(job){
  const padding=voicePaddingState(job);
  if(padding&&!job.recovery_project_id){
    const conflict=Boolean(jobRevisionConflict(job)),busy=state.jobActionBusy.has(job.id)||hasRunningProjectJob(job);
    const label=conflict?'另存并继续制作':padding==='ready'?'继续制作':'补停顿并继续制作';
    const message=voicePaddingMessage(job,padding)+(conflict?'原作品已有修改，将另存为新作品。':'');
    return `<div class="chat-recovery"><p>${esc(message)}</p><button class="btn small primary" data-action="voice-recovery" data-padding="${padding}" data-id="${esc(job.id)}" data-retry-count="${Number(job.retry_count||0)}" data-fork="${conflict}"${busy?' disabled':''}>${label}</button></div>`;
  }
  if(!padding&&(!job||job.status!=='failed'||!['script','pipeline'].includes(job.kind)))return '';
  const caseRecovery=caseRecoveryMarkup(job);
  if(caseRecovery)return caseRecovery;
  if(job.recovery_project_id)return `<div class="chat-recovery"><button class="btn small" data-action="open-project" data-id="${esc(job.recovery_project_id)}">打开已另存的作品</button></div>`;
  const original=originalDramaForScript(job);
  if(original&&(job.drama_requires_rewrite||job.script_recovery)){
    const tooLong=/超过 (?:60 个镜头|600 秒)/.test(job.error||'');
    return '<div class="chat-recovery script-recovery"><p>'+(tooLong?esc(job.error):'这次改写没有保留完整剧情，原稿仍可使用。')+'</p>'+
      (tooLong?'':originalDramaButton(original))+'</div>';
  }
  if(job.drama_requires_rewrite===true){
    const action=job.project_id!==state.project?.id?`<button class="btn small" data-action="open-project" data-id="${esc(job.project_id)}">打开作品</button>`:dramaRewriteButton(job);
    return `<div class="chat-recovery script-recovery"><p>这一稿还没写成两人对话，原作品已保留。</p>${action||'作品已更新，请在当前文案上继续修改。'}</div>`;
  }
  const info=job.script_recovery;if(!info)return '';
  const {target_seconds:target,body_characters:count,budget_characters:limit,extend_seconds:longer}=info;
  const conflict=Boolean(jobRevisionConflict(job));
  const busy=state.jobActionBusy.has(job.id)||hasRunningProjectJob(job);
  const action=(choice,label)=>`<button type="button" class="btn small${choice==='shorten'?' primary':''}" data-action="script-recovery" data-script-action="${choice}" data-id="${esc(job.id)}" data-retry-count="${Number(job.retry_count||0)}" data-fork="${conflict}"${busy?' disabled':''}>${label}</button>`;
  const detail=info.estimated_seconds>target?`这稿逐句排进分镜约 ${esc(info.estimated_seconds)} 秒，超过你指定的 ${esc(target)} 秒。`:`这稿共 ${esc(count)} 个净字，${esc(target)} 秒最多 ${esc(limit)} 个。`;
  const message=`${detail}${longer?'':'即使设为 45 秒也需要精简。'}${conflict?'原作品已更新，选择后将另存为新作品。':''}`;
  return `<div class="chat-recovery script-recovery"><p>${message}</p><div class="script-recovery-actions">${action('shorten','继续精简文案')}${longer?action('extend',`保留原文，延长至 ${esc(longer)} 秒`):''}${dramaRewriteButton(job)}</div></div>`;
}
function simpleTaskMarkup(job){
  if(!job)return '';
  const recovery=jobRecoveryMarkup(job);if(recovery)return `<section class="simple-task" aria-live="polite" data-simple-job="${esc(job.id)}">${recovery}</section>`;
  const busy=['queued','running'].includes(job.status),failed=job.status==='failed',local=job.server_managed!==true&&state.advanceErrors.get(job.id),progress=clamp(job.progress||0,0,100);
  const label=busy?mediaProgress(job)|| (job.kind==='topics'?'正在想几个适合你的选题':job.kind==='script'||job.kind==='storyboard'?'正在写文案、安排画面':'正在制作视频'):failed?'这次制作还没有完成':job.status==='cancelled'?'制作已暂停':'制作已完成';
  const message=failed?/scene_cut/.test(job.error||'')?'上次文案在整理画面时没完成。现在可以重新生成。':/额度|余额|欠费|未配置|未连接|api.?key|凭证|密钥|权限|超时|网络|限流|未核验|资料|官方|模型不支持|不存在/i.test(job.error||'')?String(job.error):'已有内容保留。可以重试，或先修改需求。':busy?'':local?'连接暂时中断，可继续制作。':'';
  return `<section class="simple-task ${failed?'has-error':''}" aria-live="polite" data-simple-job="${esc(job.id)}"><div class="row spread wrap"><strong>${icon(failed?'info':busy?'clock':'check')}${label}</strong>${busy?`<span class="mono small">${progress}%</span>`:''}</div>${busy?`<div class="progress" role="progressbar" aria-label="制作进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}"><span style="width:${progress}%"></span></div>`:''}${message?`<p>${esc(message)}</p>`:''}<div class="row wrap">${busy?`<button class="text-btn" data-action="cancel-job" data-id="${esc(job.id)}">暂停制作</button>`:''}${local?`<button class="btn small" data-action="resume-job" data-id="${esc(job.id)}">继续制作</button>`:''}${failed||job.status==='cancelled'?`<button class="btn small" data-action="${['script','storyboard'].includes(job.kind)?'simple-write':'simple-retry'}" data-id="${esc(job.id)}">${['script','storyboard'].includes(job.kind)?'重新写文案':'从中断处继续'}</button>`:''}</div>${failed||local?`<details class="simple-technical"><summary>查看原因</summary><p>${esc(local||job.error||job.message||'')}</p><span class="hint">${esc(job.id)}</span></details>`:''}</section>`;
}
function latestSimpleTask(kinds){return currentJobs().filter(j=>kinds.includes(j.kind)).slice().sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')))[0]||null;}
function simpleVisibleTask(kinds){const job=latestSimpleTask(kinds);return job&&(['queued','running','failed','cancelled'].includes(job.status)||state.advanceErrors.has(job.id))?job:null;}
function refreshSimpleTask(){
  const node=$('#simpleTask');if(!node)return;
  const kinds=simpleStep()==='topic'?['topics','script']:simpleStep()==='dialogue'?['script','storyboard']:['video','voice','pipeline'];
  const html=simpleTaskMarkup(simpleVisibleTask(kinds));if(node.innerHTML!==html)node.innerHTML=html;
}
function simpleTopicsMarkup(){
  const batch=currentJobs().filter(job=>job.kind==='topics'&&job.status==='completed'&&job.options?.creator_mode==='simple').slice().sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')))[0];
  const latest=Array.isArray(batch?.result?.topics)?batch.result.topics:[];if(!latest.length)return '';
  return `<section class="simple-topics"><div class="row spread"><h3>挑一个你想讲的</h3><button class="text-btn" data-action="simple-topics"${activeProduction()||!providerReady('llm')?' disabled':''}>换一组</button></div><div class="simple-topic-list">${latest.slice(0,6).map(topic=>`<button class="simple-topic" data-action="simple-topic" data-id="${esc(topic.id)}"${activeProduction()?' disabled':''}><strong>${esc(topic.title)}</strong><span>${esc(String(topic.editorial_brief?.viewer_question||topic.conflict||'用这个选题写文案').slice(0,90))}</span></button>`).join('')}</div></section>`;
}
function simpleBriefMarkup(){
  const p=state.project,editable=canEditCurrent(),locked=activeProduction()||state.browserExport;
  return `<div class="simple-intro"><span class="section-kicker">先做一条，让客户认识你</span><h2>这条视频想讲什么？</h2><p>写一句想法就行，选题角度、文案和画面交给 AI。</p></div><div id="simpleTask">${simpleTaskMarkup(simpleVisibleTask(['topics','script']))}</div>${!editable&&!locked?'<div class="simple-history-note">这是以前保存的作品。继续修改时会自动另存一份。</div>':''}<div role="group" aria-label="选题和文案"><label class="sr-only" for="simpleBrief">这条视频想讲什么？</label><textarea id="simpleBrief" rows="4" maxlength="1000" placeholder="例如：我做财税代理，想让刚开公司的小老板了解，找代理记账前要问清哪些事。"${locked?' disabled':''}>${esc(p.settings?.production_brief||'')}</textarea><div class="simple-examples"><span>没想好？试试</span>${['新老板常问的问题','客户沟通小故事','介绍我的服务'].map((label,index)=>`<button type="button" data-action="simple-example" data-id="${index}"${locked?' disabled':''}>${label}</button>`).join('')}</div><div class="simple-choices" role="group" aria-label="视频内容形式">${simpleKinds.map(kind=>`<button type="button" class="simple-choice" data-action="simple-kind" data-id="${kind.id}" aria-pressed="${simpleKind()===kind.id}"${locked?' disabled':''}>${icon(kind.icon)}${kind.label}${simpleKind()===kind.id?icon('check'):''}</button>`).join('')}</div><div class="simple-start-actions"><label class="simple-duration">视频时长<select id="simpleDuration" aria-label="视频时长" data-project-setting="planned_duration"${locked?' disabled':''}>${durationChoices(p).map(seconds=>`<option value="${seconds}"${Number(p.settings?.planned_duration||30)===seconds?' selected':''}>约 ${seconds} 秒</option>`).join('')}</select></label><button class="btn" type="button" data-action="simple-topics"${locked||!providerReady('llm')?' disabled':''}>${icon('spark')} 帮我想选题</button><button class="btn primary" type="button" data-action="simple-write"${locked||!providerReady('llm')?' disabled':''}>生成文案</button></div></div>${!providerReady('llm')?'<p class="simple-connection-note">先在<button class="text-btn" data-view="settings">设置</button>连接文案模型，即可开始。</p>':''}${simpleTopicsMarkup()}`;
}
function simpleScriptMarkup(){
  const p=state.project,lines=authoredReading(p).lines,speakers=new Set(lines.map(row=>row.speaker).filter(Boolean)),multi=speakers.size>1,locked=activeProduction()||state.browserExport,hasText=lines.length>0;
  return `<div class="simple-intro"><span class="section-kicker">文案先看满意，再做视频</span><h2>${hasText?'这条就这样讲':'先让 AI 写一稿'}</h2><p>${hasText?'读起来顺不顺，像不像你会说的话？想怎么改，直接告诉 AI。':'回到“说需求”写一句想法，AI 会把文案和画面一起准备好。'}</p></div><div id="simpleTask">${simpleTaskMarkup(simpleVisibleTask(['script','storyboard']))}</div>${needsScriptRewrite()?'<div class="simple-history-note">想法已经更新。重新写文案后，就能按新想法制作。</div>':''}${hasText?`<article class="simple-script-paper"><div class="simple-paper-meta"><span>${esc(simpleKind()==='story'?'小故事':'口播文案')}</span><span>${storyTiming(p)}</span></div><h3>${esc(p.script?.title||p.name)}</h3><div class="simple-script-copy">${lines.map(row=>`<p>${multi&&row.speaker?`<span class="simple-speaker">${esc(row.speaker)}：</span>`:''}${esc(row.text)}</p>`).join('')}</div></article><section class="simple-revise"><div class="row spread wrap"><h3>想再改改？</h3><span class="hint">改稿会保留上一版</span></div><div class="simple-revise-chips">${originalDramaButton(originalDramaForScript())}${dramaRewriteButton()}${[['口语一些，像与小老板面对面聊天，保留主题和关键事实。','更口语'],['精简重复铺垫，减少总字数，保留开头吸引力与实用信息。','短一点'],['只换一个更具体、更能让目标客户停下来看的开头，不用夸张或恐吓。','换个开头']].map(([note,label])=>`<button class="btn small" data-action="simple-revise" data-note="${esc(note)}"${locked?' disabled':''}>${label}</button>`).join('')}</div><div role="group" aria-label="文案修改意见"><label for="simpleFeedback" class="sr-only">告诉 AI 怎么改</label><div class="simple-feedback"><textarea id="simpleFeedback" rows="2" maxlength="1000" placeholder="例如：别一上来介绍公司，先讲客户最容易忽略的事。"${locked?' disabled':''}>${esc(state.simpleFeedback[p.id]||'')}</textarea><button class="btn" type="button" data-action="simple-revise"${locked||!providerReady('llm')?' disabled':''}>按我的意思改</button></div></div></section><div class="simple-next"><div><strong>文案可以了？</strong><p>画面、配音和剪辑由 AI 安排。生成会使用模型额度。${backgroundNotice()}</p></div><button class="btn primary" data-action="simple-video"${locked||needsScriptRewrite()?' disabled':''}>${icon('video')} 按这份文案生成视频</button></div>`:`<div class="simple-empty">${icon('script')}<button class="btn primary" data-step="topic">去说需求</button></div>`}${simpleModelMarkup()}`;
}
function simpleVideoMarkup(){
  const p=state.project,out=currentOutput(),ready=currentTimelineReady(),active=activeProduction(),lines=simpleScriptLines(),latest=latestSimpleTask(['video','voice','pipeline']),portrait=projectActorPortrait('xiaodu');
  const current=out&&!out.result?.stale&&Number(out.result?.output_revision??out.project_revision)===Number(p.revision);
  return `<div class="simple-intro"><span class="section-kicker">你的短视频</span><h2>${active?'正在把文案变成视频':current?'成片已保存':ready?'视频素材已就绪':'文案满意，就开始制作'}</h2><p>${active?active.server_managed===true?'镜头在后台生成，回到工作台后可合成成片。':'完成后会自动合成。请保持这个页面打开。':current?'先播放看看，满意后下载发布。想改内容，随时回来。':ready?'合成后即可播放、下载，生成过的画面不会重复收费。':'你只需要确认文案，AI 会继续安排画面、声音和剪辑。'}</p></div><div id="simpleTask">${simpleTaskMarkup(simpleVisibleTask(['video','voice','pipeline']))}</div><div class="simple-video-layout"><div class="simple-video-screen">${out?`<video controls playsinline preload="metadata" src="${esc(safeUrl(out.result.video_url))}" aria-label="${esc(p.name)}视频预览"></video>${current?'':'<span class="simple-video-badge">已保存的上一版</span>'}`:`${portrait?`<img src="${esc(portrait)}" alt="小都的人物参考形象">`:icon('video')}<span class="simple-video-badge">${active?'正在制作 · 人物参考':'人物参考 · 视频待生成'}</span>`}</div><div class="simple-video-actions"><h3>${esc(p.script?.title||p.name)}</h3><p>${esc(lines[0]?.text||'先准备一份你满意的文案。')}</p>${current?`<a class="btn primary full" href="${esc(safeUrl(out.result.video_url))}" download>${icon('download')} 下载视频</a>${douyinButton(out,'full')}`:ready?`<button class="btn primary full" data-action="simple-export"${active||state.browserExport?' disabled':''}>${icon('download')} 合成并下载</button>`:pausedVoiceVideo()?'':`<button class="btn primary full" data-action="simple-video"${active||!lines.length||needsScriptRewrite()?' disabled':''}>${icon('video')} 生成视频</button>`}${ready&&out&&!current?`<a class="btn full" href="${esc(safeUrl(out.result.video_url))}" download>下载已保存的上一版</a>`:''}<button class="btn full" data-step="dialogue">${icon('edit')} 返回修改文案</button><button class="text-btn" data-action="advanced-editor" data-stage="edit">调整画面与剪辑</button>${!active&&!current&&latest?.status==='completed'&&!ready?'<p class="hint">画面尚未全部就绪，可继续完成制作。</p>':''}${current?'<p class="hint">发布前看一遍画面、声音和内容。</p>':''}</div></div>`;
}
function renderSimpleStepsPage(){
  const p=state.project,step=simpleStep(),choices=[['topic','说需求'],['dialogue','看文案'],['generate','出视频']];
  $('#pageContent').innerHTML=`<div class="simple-workspace"><header class="simple-page-header"><div><span class="section-kicker">小都说财税 · 短视频创作</span><h1>${step==='topic'?'把客户关心的事，讲明白。':esc(p.script?.title||p.name)}</h1></div><button class="text-btn" data-action="advanced-editor">高级编辑${icon('chevron-right')}</button></header><nav class="simple-steps" role="tablist" aria-label="做一条短视频">${choices.map(([id,label],i)=>`<button role="tab" id="simple-tab-${id}" data-step="${id}" aria-controls="simplePanel" aria-selected="${step===id}" tabindex="${step===id?0:-1}"><span>${i+1}</span>${label}</button>`).join('')}</nav><section id="simplePanel" class="simple-panel" role="tabpanel" aria-labelledby="simple-tab-${step}">${step==='topic'?simpleBriefMarkup():step==='dialogue'?simpleScriptMarkup():simpleVideoMarkup()}</section><footer class="simple-brand-foot"><img src="/brand/logo.webp" alt="小都品牌标识" width="24" height="24"><span>小都说财税</span><span>好内容，让合适的客户找到你。</span><button class="text-btn" data-action="project-history">历史版本</button></footer></div>`;
}
async function createSimpleProject(){return goHome();}
async function ensureSimpleProject({copy=false}={}){
  if(activeProduction()||state.browserExport)throw new Error('当前视频还在制作，完成后可以继续修改。');
  const brief=$('#simpleBrief')?.value,wasTopic=simpleStep()==='topic',sourceId=state.project?.id,epoch=state.dataEpoch;
  await saveNow();
  if(state.project?.id!==sourceId||state.dataEpoch!==epoch)throw new Error('你已切换作品，请在当前作品重新操作。');
  if(copy||!isDirectorProject()){const fork=await forkToB();if(!fork?.id||state.project?.id!==fork.id)throw new Error('没有打开可修改的副本，请从作品页重新打开。');}
  if(!canEditCurrent())throw new Error('当前作品暂时无法修改，请稍后再试。');
  recordEdit(p=>{p.settings.creator_mode='simple';if(typeof brief==='string'&&wasTopic)p.settings.production_brief=brief;});
}
async function simpleWriteScript(note='',userMessage='',sourceCreativeId='',drama=null){
  if(state.simpleBusy||state.jobSubmitBusy)return;
  state.simpleBusy=true;
  try{
    await ensureSimpleProject({copy:drama?.copy});
    if(!drama&&!sourceCreativeId&&state.project.format==='口播'&&state.project.settings?.content_type==='knowledge_explainer')recordEdit(p=>{p.settings.content_type='business_story';});
    const p=state.project,brief=String(drama?.title||p.settings?.production_brief||p.name||'').trim();
    if(!brief||brief==='我的新视频')throw new Error('写一句你想讲的内容，或点“帮我想选题”。');
    if(!providerReady('llm'))throw new Error('请先在设置连接文案模型。');
    if(drama)state.chatResultView='script';
    // A copy has a separate conversation. Carry the entire text across the fork
    // instead of truncating it to the chat context or referencing a foreign job.
    const original=!drama?.original?{}:drama.original.id&&drama.original.projectId===p.id?
      {original_drama_job_id:drama.original.id}:{original_drama_text:drama.original.text};
    const job=await submitJob('script',{mode:'ai',...contentOptions(),...directorOptions(),...(sourceCreativeId?castingOptions():{casting_mode:'auto'}),...(drama?{format:'短剧',content_type:'business_story'}:{format:p.format}),...original,duration:Number(p.settings?.planned_duration||30),angle:brief,topic_id:p.topic_id||null,...(note?{revision_note:String(note).slice(0,1000)}:{}),...(userMessage?{user_message:String(userMessage).slice(0,2000)}:{}),conversation_context:drama?.context||chatConversationContext(),...(sourceCreativeId?{source_creative_job_id:sourceCreativeId}:{})});
    if(job){trackScriptFollowup(job);state.simpleFeedback[p.id]='';state.step='dialogue';renderEditor();}
    return job;
  }finally{state.simpleBusy=false;if(drama)refreshChatFragments();}
}
async function simpleGenerateVideo(userMessage='按这版生成视频',creativeOptions={}){
  if(state.simpleBusy||state.jobSubmitBusy)return;
  if(pendingScriptSync())throw new Error('正在同步已保存文案，请稍等片刻再生成视频。');
  // Resume during the user's click, before the confirmation/save requests.
  let context=creativeOptions.audioContext||preparePipelineAudio();state.simpleBusy=true;
  try{
    await ensureSimpleProject();const requestProjectId=state.project.id,requestEpoch=state.dataEpoch;await saveNow();
    if(state.project?.id!==requestProjectId||state.dataEpoch!==requestEpoch)throw new Error('你已切换作品，请在当前作品重新操作。');
    if(needsScriptRewrite())throw new Error('想法已经更新，请先重新写文案。');
    if(!state.project.scenes?.length)throw new Error('画面还没有准备好，请先点“重新写文案”，AI 会一起准备。');
    for(const key of ['tts','happywan'])if(!providerReady(key))throw new Error(`请先在设置连接${key==='tts'?'声音服务':'视频模型'}。`);
    const projectId=state.project.id,revision=state.project.revision,changeSeq=state.changeSeq,epoch=state.dataEpoch;
    const result=await api(`/projects/${encodeURIComponent(projectId)}/simple-prepare`,{method:'POST',data:{expected_revision:revision,accept_script:true,delegate_visuals:true}});
    if(state.project?.id!==projectId||state.project.revision!==revision||state.changeSeq!==changeSeq||state.dataEpoch!==epoch||state.dirty)throw new Error('作品已切换或更新，请重新打开当前文案再生成。');
    state.project=result.project||result;state.dirty=false;
    const requestedIds=Array.isArray(creativeOptions.scene_ids)?creativeOptions.scene_ids:null,knownIds=new Set(state.project.scenes.map(s=>s.id));if(requestedIds&&(!requestedIds.length||requestedIds.some(id=>!knownIds.has(id))))throw new Error('选中的镜头已变化，请重新选择。');const ids=requestedIds||state.project.scenes.filter(s=>!sceneMedia(s)||s.media_stale).map(s=>s.id);
    if(!ids.length&&currentTimelineReady()){state.step='generate';const audioContext=context;context=null;return await startBrowserExport({engine:'frame',audioContext,expected_project_id:state.project.id,expected_revision:state.project.revision});}
    if(!ids.length)throw new Error('画面还没有排好。请告诉我“重新安排画面”，我会继续处理。');
    const job=await submitJob('video',{mode:'ai',video_engine:'happywan',happywan_mode:'audio_track',generation_scope:'scenes',scene_ids:ids,voice:true,video:true,render:false,...(creativeOptions.source_creative_job_id?{source_creative_job_id:creativeOptions.source_creative_job_id}:{}),user_message:String(userMessage).slice(0,2000),resolution:state.project.settings?.happywan_resolution||'720P',...directorOptions(),...contentOptions(),...castingOptions()});
    if(job?.id){queueSimpleExport(job);if(context){state.pipelineAudio.set(job.id,context);context=null;}state.step='generate';renderEditor();}
    return job;
  }finally{state.simpleBusy=false;if(context&&context.state!=='closed')await context.close().catch(()=>{});}
}
// Only the browser that requested a simple merge may restore it. Store IDs,
// never the script, task data or media. Reopening cannot submit a paid job.
const browserMerges=new Set();
const mergeKey=id=>scopedKey('xiaodu-merge-'+id);
function queueSimpleExport(job){
  state.simpleExportJobs.add(job.id);
  if(job.project_id!==state.project?.id)return;
  if(job.server_managed===true){
    try{
      localStorage.setItem(mergeKey(job.id),job.project_id);
      browserMerges.add(job.id);
      window.sessionStorage?.removeItem(mergeKey(job.id));
      return;
    }catch{}
  }
  if(dramaPlan())try{window.sessionStorage?.setItem(mergeKey(job.id),job.project_id);}catch{}
}
function forgetSimpleExport(id){
  state.simpleExportJobs.delete(id);
  browserMerges.delete(id);
  try{window.sessionStorage?.removeItem(mergeKey(id));}catch{}
  try{localStorage.removeItem(mergeKey(id));}catch{}
}
function restoreDramaExport(){
  for(const job of currentJobs()){
    if(job.kind!=='video')continue;
    let local=false,tab=false;
    try{local=localStorage.getItem(mergeKey(job.id))===job.project_id;}catch{}
    try{tab=window.sessionStorage?.getItem(mergeKey(job.id))===job.project_id;}catch{}
    if(!local&&!tab)continue;
    if(['queued','running'].includes(job.status)||simpleExportMatches(job)){
      if(local){browserMerges.add(job.id);state.simpleExportJobs.add(job.id);}
      else queueSimpleExport(job);
    }
    else forgetSimpleExport(job.id);
  }
}
function simpleExportMatches(job){return Boolean(job?.kind==='video'&&job.status==='completed'&&!job.result?.stale&&job.project_id===state.project?.id&&Number(job.result?.output_revision)===Number(state.project?.revision)&&state.project?.settings?.creator_mode==='simple'&&currentTimelineReady());}
async function maybeSimpleAutoExport(){
  if(state.autoExportStarting||state.browserExport||state.projectActionBusy||state.dialogDirty||state.dirty||state.saving||document.hidden)return;
  const ready=state.jobs.find(job=>state.simpleExportJobs.has(job.id)&&job.status==='completed'&&job.project_id===state.project?.id);if(!ready)return;
  if(browserMerges.has(ready.id)&&(state.view!=='create'||state.advancedEditor))return;
  state.autoExportStarting=true;
  let context=state.pipelineAudio.get(ready.id);state.pipelineAudio.delete(ready.id);
  try{
    if(browserMerges.has(ready.id)){
      const claim=()=>{
        try{
          if(localStorage.getItem(mergeKey(ready.id))!==ready.project_id)return false;
          localStorage.removeItem(mergeKey(ready.id));
          return true;
        }catch{return false;}
      };
      const claimed=window.navigator?.locks?await window.navigator.locks.request(mergeKey(ready.id),claim):claim();
      if(!claimed){state.simpleExportJobs.delete(ready.id);browserMerges.delete(ready.id);return;}
    }
    forgetSimpleExport(ready.id);
    await refreshState(true);const current=state.jobs.find(job=>job.id===ready.id)||ready;
    if(ready.project_id!==state.project?.id||currentFinalMatches(state.project,latestRender()))return;
    if(!simpleExportMatches(current)){toast('这个镜头已保存，其他画面准备好后可以继续合成。');return;}
    state.step='generate';renderEditor();const audioContext=context;context=null;await startBrowserExport({engine:'frame',audioContext,expected_project_id:state.project.id,expected_revision:state.project.revision});
  }catch(error){toast(`画面已保存，合成暂未完成：${error.message}`,'error',8000);}
  finally{if(context&&context.state!=='closed')await context.close().catch(()=>{});state.autoExportStarting=false;}
}
// Rehearse the saved board without creating a project, a job or a media asset.
function sampleStoryboard(){
  if(!state.sampleIndex){
    const rows=[
      ['rider',4,'老板娘，我取餐。尾号六三，怎么没打包？','抬手抹掉头盔上的水，掏出手机','雨夜双人中景'],
      ['cook',4,'没打错。人家说了，让你坐下吃。','把热汤面推到他面前','碗边的蒸汽特写'],
      ['rider',3,'我吃？那我送给谁啊？','低头又核了一遍单号','骑手近景'],
      ['cook',5,'你往下翻。看看备注，谁给你点的？','点了点屏幕下方，把筷子递过去','越肩近景'],
      ['rider',6,'儿子，生日快乐。今天别拿面包凑合了……妈。','念到最后一个字停了一下，低头吸了吸鼻子','正面特写']
    ];
    return {name:'这单，送给我？',format:'短剧',width:1920,height:1080,settings:{},
      scenes:rows.map(([actor_id,duration,text,action,camera],i)=>({id:'noodle-'+i,actor_id,duration,text,direction:{action,camera,setting:'雨夜的面馆'}}))};
  }
  if(state.sampleIndex===1||state.sampleIndex===2){
    const solo=state.sampleIndex===1,host=companySpace()?companyHost()?.id||'xiaodu':'xiaodu';
    const rows=solo?[
      [host,4,'衣柜塞满了，出门还是没衣服穿？','推开柜门，停一下','半身中景'],
      [host,4,'拿件你常穿的衬衫，看看平时配哪条裤子。','一手衬衫，一手裤子','手部近景'],
      [host,5,'把这一套挂一块儿。明早起来，伸手一拿就齐了。','把两只衣架并到一起','衣架特写'],
      [host,4,'先搭三套试试。你看，周一到周三都有了。','把三套衣服依次拨开','正面中景']
    ]:[
      ['owner',4,'你都毕业三年了，怎么还留着这张饭卡？','拿起桌上的旧卡','双人中景'],
      ['xiaodu',3,'爸，你翻过来瞧瞧。','把卡翻过来','手部近景'],
      ['owner',5,'这不是我写的电话号码吗？你那会儿老记不住。','指尖擦过褪色的字','背面特写'],
      ['xiaodu',5,'号码我早背下来了。我想留着的，是你写的那行字。','接过卡，轻轻放回钱包','正面近景']
    ];
    return {name:solo?'出门穿什么？':'一张没扔的饭卡',format:solo?'口播':'小故事',width:1080,height:1920,settings:{},
      scenes:rows.map(([actor_id,duration,text,action,camera],i)=>({id:'local-'+i,actor_id,duration,text,direction:{action,camera,setting:solo?'卧室衣柜旁':'家里餐桌边'}}))};
  }
  const rows=[
    ['owner',4,'我就买了一台冰箱，怎么扣了我两回钱？','把两张小票往桌上一放','双人中景'],
    ['xiaodu',5,'你先看看这两张小票。最底下那串数字，末尾是几？','把两张小票的底边对齐','小票特写'],
    ['owner',4,'三零八六。这张……也是三零八六。','读到第二张时慢了下来','正面近景'],
    ['xiaodu',5,'小票是打了两遍。钱扣了几次，得看你手机里的付款记录。','指了指桌上的手机','越肩中景'],
    ['owner',4,'还真就一笔！幸亏我那条语音还没发出去。','松开手指，取消发送','手机特写']
  ];
  return {name:'这笔钱，扣了两次？',format:'短剧',width:1080,height:1920,settings:{},
    scenes:rows.map(([actor_id,duration,text,action,camera],i)=>({id:'sample-'+i,actor_id,duration,text,direction:{action,camera,setting:'办公室'}}))};
}
function boardAvailable(p){
  return !!p?.scenes?.length&&!needsScriptRewrite(p)&&!pendingScriptSync()&&!unappliedScript(latestSimpleTask(['script']));
}
function homeFilmMarkup(){
  if(!state.projects?.length)return '';
  const row=studioShelfEntries().filter(r=>r.download).sort((a,b)=>b.updated-a.updated)[0];
  if(!row)return '';
  const {p,title,download}=row,output=currentOutputs(p.id).find(o=>o.result.video_url===download);
  const duration=Number(output?.result.duration);
  const tag=Number.isFinite(duration)&&duration>0&&window.FilmRoom?' · '+window.FilmRoom.clock(duration):'';
  return '<div class="fr-latest"><button type="button" data-action="open-film" data-id="'+esc(p.id)+'" aria-haspopup="dialog">'+
    '<i>'+icon('play')+'</i><span><small>最近成片'+tag+'</small><b>'+esc(title)+'</b></span></button>'+
    (comparisonCuts(p).length>=2?'<button type="button" data-action="compare-latest" data-id="'+esc(p.id)+'" aria-haspopup="dialog">两版对比</button>':'')+
    '<a href="'+esc(download)+'" download aria-label="下载最近成片" title="下载最近成片">'+icon('download')+'</a></div>';
}
function freshWorkMarkup(){
  if(!state.projects?.length)return '';
  const rows=studioShelfEntries().sort((a,b)=>Number(b.label==='制作中')-Number(a.label==='制作中')||b.updated-a.updated).slice(0,3);
  if(!rows.length)return '';
  return '<section class="cut-recent" aria-label="最近在做"><div class="section-row"><h2>最近在做</h2><div class="sv-home-links"><button class="text-btn" type="button" data-action="studio-library" data-saved-views aria-haspopup="dialog">常用筛选</button><button class="text-btn" type="button" data-action="studio-library">全部作品 '+icon('forward')+'</button></div></div>'+
    '<div class="cut-list" data-count="'+rows.length+'">'+rows.map(({p,title,label,mode})=>{
      const first=p.scenes?.find(s=>s.actor_id),a=state.actors.find(a=>a.id===(first?.actor_id||p.settings?.presenter_actor_id));
      const thumbnail=(p.scenes||[]).map(s=>asset(s.asset_id)).find(a=>a?.kind==='image'&&safeUrl(a.url));
      const photo=safeUrl(thumbnail?.url),portrait=creativeActorPortrait(a,p);
      const url=photo||portrait||'/creative/'+(p.format==='口播'?'talk-studio':p.format==='小故事'?'story-comic':'brand-film')+'.webp';
      const hero=cutRoomTitle(p)||title;
      return '<button type="button" data-action="open-project" data-id="'+esc(p.id)+'" title="'+esc(hero)+'"><img src="'+esc(url)+'" alt="" loading="lazy"'+(url===portrait||url.includes('/media/seed/actors/')?' data-portrait':'')+'><span><strong>'+esc(hero)+
        '</strong><small><b>'+esc(label)+'</b>'+esc(mode)+(p.scenes?.length?' · '+p.scenes.length+' 镜':'')+'</small></span>'+icon('forward')+'</button>';
    }).join('')+'</div></section>';
}
function openJump(initialScope='all'){
  if(state.dialogView||state.historyOpen||state.homeSending||state.browserExport||(window.StudioLayers?window.StudioLayers.hasOther():document.querySelector('dialog[open]')))return;
  const locator=window.StudioLocator,pid=state.project?.id;
  const local=locator&&pid&&state.view==='create'&&!state.advancedEditor?locator.entries(state.project):[];
  let scope=local.some(r=>r.type===initialScope)?initialScope:'all';
  showDialog('快速查找','<div class="jump-box">'+(local.length?locator.markup(local):'')+'<label>'+icon('search')+'<input id="jumpText" type="search" role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="jumpRows" autocomplete="off" placeholder="搜作品、台词、演员或功能" aria-label="快速查找"></label><div id="jumpRows" role="listbox" aria-label="查找结果"></div></div>',
    '<small class="hint">↑ ↓ 选择　回车打开　Esc 关闭</small>',{view:'jump',iconName:'search',width:640});
  const input=$('#jumpText'),box=$('#jumpRows'),rows=studioShelfEntries(),actors=state.actors;
  const space=workspaceIdentity();
  let pos=0,posts=[],loadingPosts=true,failed=false;
  const actions=[['home','新的创作','plus'],['today','我的工作台 · 今天的安排、草稿、提词录制、审片笔记','calendar'],['accent-studio','声画卡点 · 台词、节拍、音效、伴音、混音、卡点特效','audio'],['pace-studio','节奏剪辑 · 分段变速、语速、动态字幕、高光慢放、目标时长','audio'],['motion-studio','动效剪辑 · 画中画、叠视频、绿幕、按台词穿插、动效工程、智能编排、目标跟踪、画面特效、调色、运镜、动态文字、画中图','spark'],['transcript-cut','按字幕剪 · 看台词选片段、AI 挑句','scissors'],['video-cards','视频转图文 · 抽帧、加标题、下载套图','image'],['scene-split','智能拆镜 · 自动找切点、选片段','slate'],['pause-cut','剪停顿 · 识别低音量、试听并精简','audio'],['cut-suite','视频剪辑台 · 站内版本、对比和暂存','scissors'],['clip-join','拼视频 · 连播、调顺序和截取','video'],['voice-over','给视频配音 · 录旁白、混音','audio'],['subtitle-film','加字幕 · 字幕压进视频','script'],['photo-film','照片成片 · 照片转视频','image'],['reframe','视频改画幅 · 横竖转换','video'],['source-check','对照原文 · 查数字和出处','search'],['import-file','从文件开始 · 本机导入','folder'],['speech-edit','口语精修 · 逐句改稿','edit'],['caption-lab','字幕精修 · 改时间和断句','script'],['plan-board','选题看板 · 安排进度','layout'],['openings','开头对比 · 试试前三秒','spark'],['post-table','批量图文 · 从表格排版','layout'],['brand-colors','品牌配色 · 从图片取色','image'],['wall-picker','分镜墙 · 调整镜头顺序','slate'],['media-sets','素材分组 · 整理素材','folder'],['voice-lab','人声精修 · 截取与导出录音','audio'],['post-studio','图文创作 · 卡片排版','image'],['media-library','素材库 · 图片、视频、音频','folder'],['content-calendar','内容日历 · 排期与选题','calendar'],['rework','一稿多用 · 同时写口播、图文、双人短剧','layers19'],['script-board','原稿分镜 · 台词选角','slate'],['library','作品与复盘','layout'],['actors','演员与试音','users'],['settings','模型设置','settings']];
  if(state.view==='home')actions.push(['delivery-style','节奏与情绪 · 语速','clock'],['outline','填几句，搭个故事','script'],['shoot-collection','我的拍法','book'],['studio-sample','分镜示范','play']);
  if(state.view==='create'&&state.project?.script?.body){
    for(const [key,name]of [['delivery-style','节奏与情绪 · 语速'],['paper-cut','按台词粗剪'],['read-lines','读稿排练'],['delivery-kit','发布资料'],['shot-preview','分镜试映']]){
      if(document.querySelector('.board-tools [data-action="'+key+'"]'))actions.push([key,name,'play']);
    }
  }
  const move=n=>{
    const buttons=box.querySelectorAll('button');
    if(!buttons.length)return;
    pos=(n+buttons.length)%buttons.length;
    buttons.forEach((b,i)=>{b.classList.toggle('jump-focus',i===pos);b.id='jump-option-'+i;b.setAttribute('role','option');b.setAttribute('aria-selected',String(i===pos));});
    input.setAttribute('aria-activedescendant','jump-option-'+pos);
    buttons[pos].scrollIntoView({block:'nearest'});
  };
  const render=(preserve=false)=>{
    const term=input.value.trim().normalize('NFKC').toLowerCase(),parts=term.split(/\s+/);
    const last=preserve?pos:0,scroll=preserve?box.scrollTop:0;
    const matches=s=>parts.every(q=>s.normalize('NFKC').toLowerCase().includes(q));
    const all=scope==='all',hits=local.length&&(term||!all)?locator.find(local,term,scope):[];
    const options=$$('.locate-mode [data-locate]');
    for(const b of options)b.setAttribute('aria-pressed',String(scope===b.dataset.locate));
    const tip=scope==='scenes'?'镜号、台词、时间或待更新':scope==='script'?'第几句、台词或演员名':local.length?'搜台词、第15镜、作品或功能':'搜视频、图文、素材或功能';
    input.placeholder=tip;input.setAttribute('aria-label',tip);
    const line=(name,note,iconName,attrs)=>'<button type="button" '+attrs+'>'+icon(iconName)+'<span>'+esc(name)+'</span><small>'+esc(note)+'</small></button>';
    box.innerHTML=hits.map(row=>locator.label(row)).join('')+(all?actions.filter(([,name])=>matches(name)).map(([act,name,img])=>line(name,'功能',img,'data-jump="'+act+'"')).join('')+
      rows.filter(r=>matches(r.search)).slice(0,40).map(r=>line(r.title,r.label,'script','data-action="open-project" data-id="'+esc(r.p.id)+'"')).join('')+
      (parts[0]?actors.filter(a=>matches(a.name+' '+a.role)).map(a=>line(actorDisplayName(a),'查看演员','users','data-jump="actors" data-name="'+esc(a.name)+'"')).join(''):''):'');
    if(all&&term){
      const extra=posts.filter(p=>window.PostStudio.query(p,term)).slice(0,30)
        .map(p=>line(p.title,'图文 · '+p.pages.length+' 页','image','data-jump="post-studio" data-post-id="'+esc(p.id)+'"'));
      const assets=window.MediaShelf?.filter(state.assets,term,'all',new Set(),'recent')||[];
      for(const a of assets.slice(0,24))extra.push(line(a.name,'素材',a.kind,'data-jump="media-library" data-asset-id="'+esc(a.id)+'"'));
      if(extra.length)box.insertAdjacentHTML('beforeend',extra.join(''));
      if(loadingPosts||failed)box.insertAdjacentHTML('beforeend','<span class="jump-notice" role="status">'+(failed?'图文暂时没加载好，其他内容仍可查找。':'正在查找图文…')+'</span>');
    }
    if(!box.querySelector('button'))input.removeAttribute('aria-activedescendant');
    if(!box.children.length)box.innerHTML='<p class="hint" role="status">没找到，换个词试试。</p>';
    move(last);if(preserve&&scroll)box.scrollTop=scroll;
  };
  for(const b of $$('.locate-mode [data-locate]'))b.onclick=()=>{
    scope=b.dataset.locate;render();input.focus({preventScroll:true});
  };
  input.oninput=e=>{
    const target=!e.isComposing&&locator?.scopeOf?.(input.value);
    if(scope!=='all'&&target&&local.some(r=>r.type===target))scope=target;
    render();
  };
  input.oncompositionend=input.oninput;
  input.onkeydown=e=>{
    if(e.isComposing||e.keyCode===229)return;
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();void closeDialog(true);return;}
    if(['ArrowDown','ArrowUp','Enter'].includes(e.key)){
      e.preventDefault();
      if(e.key==='Enter')box.querySelectorAll('button')[pos]?.click();
      else move(pos+(e.key==='ArrowDown'?1:-1));
    }
  };
  box.onclick=async e=>{
    const b=e.target.closest('[data-jump]');if(!b)return;
    const key=b.dataset.jump;
    try{
      if(!window.StudioLayers||key==='within'||(key==='home'&&state.view==='home'))await closeDialog(true);
      if(key==='within')locator.open(local.find(r=>r.type+'-'+r.index===b.dataset.row),pid);
      else if(key==='home')await (window.StudioLayers&&state.dialogView==='jump'?openStudioComposer():goHome());
      else if(key==='library')await openStudioLibrary();
      else if(key==='actors'||key==='settings'){
        await openView(key);
        if(key==='actors'&&state.view==='actors'){state.actorSearch=b.dataset.name||'';state.serviceActors=false;renderActorsPage();}
      }else if(key==='delivery-style'&&state.view==='home')await window.XiaoduTempo.open(null);
      else if(['delivery-style','paper-cut','read-lines','delivery-kit','shot-preview'].includes(key))document.querySelector('.board-tools [data-action="'+key+'"]')?.click();
      else await handleSimpleAction(key,b);
    }catch(err){toast(err.message);}
  };
  render();input.focus();
  // Keep the original selection while an optional collection is in flight.
  void api('/posts',{signal:window.AbortSignal?.timeout?.(12000)}).then(data=>{
    posts=data.items.filter(p=>!p.deleted_at);
  }).catch(()=>{failed=true;}).finally(()=>{
    loadingPosts=false;
    if(space===workspaceIdentity()&&state.dialogView==='jump'&&input===$('#jumpText')&&input.value.trim()&&scope==='all')render(true);
  });
}
function stripMarkup(p){
  const scenes=p.scenes||[];if(!scenes.length)return '';
  let start=0,finished=0;
  const chips=scenes.map((row,i)=>{
    const media=sceneMedia(row),done=!row.media_stale&&safeUrl(media?.url)&&(media?.kind==='video'||media?.mime?.startsWith('video/'));
    if(done)finished++;
    const name=caseRole(row.actor_id)||actorDisplayName(state.actors.find(a=>a.id===row.actor_id))||'空镜';
    const label='第 '+(i+1)+' 镜 · '+name+' · '+(row.media_stale?'待更新':done?'已有画面':'待拍');
    const item='<button type="button" data-action="desk-scene" data-id="'+esc(row.id)+'" class="'+(row.media_stale?'outdated':done?'made':'')+'" title="'+esc(label)+'" aria-label="'+esc(label)+'">'+
      '<b>'+String(i+1).padStart(2,'0')+'</b><span>'+esc(name)+'</span><small>'+(window.StudioLocator?.clock?.(start)??(Math.floor(start/60)+':'+String(Math.floor(start%60)).padStart(2,'0')))+'</small></button>';
    start+=Math.max(0,Number(row.duration)||0);return item;
  }).join('');
  const nav='<nav aria-label="按时间定位分镜">'+chips+'</nav>';
  const rail=scenes.length>2?'<section class="strip-rail"><button type="button" data-action="scene-page" data-move="prev" aria-label="上一组镜头" disabled>'+icon('chevron-right')+'</button>'+nav+
    '<button type="button" data-action="scene-page" data-move="next" aria-label="下一组镜头">'+icon('chevron-right')+'</button></section>':nav;
  return '<div class="scene-strip"><div><strong>镜头定位</strong><span>按分镜估算 '+Math.ceil(start)+' 秒 · '+finished+'/'+scenes.length+' 镜有视频</span></div>'+rail+'</div>';
}
// Each action is bound to the project visible when its button was drawn.
function cutRoomTitle(p){
  return (p.conversation_title||p.id?.startsWith('project_fork_'))?conversationTitle(p):p.script?.title||conversationTitle(p);
}
function cutRoomActions(p){
  const disabled=state.browserExport?' disabled':'',ctx=toolContext(p);
  return '<div class="edit-branch">'+
    '<button type="button" data-action="project-fork"'+ctx+disabled+' title="保留原稿，在副本上改">'+icon('plus')+'<span>做个副本</span></button>'+
    '<button type="button" data-action="checkpoint"'+ctx+disabled+' title="给现在的版本起个名字">'+icon('history')+'<span>存一版</span></button>'+
    '<button type="button" data-action="compare-scripts"'+ctx+disabled+' title="逐句对照不同版本">'+icon('layout')+'<span>版本对照</span></button></div>';
}
function beginCut(project,button){
  if(state.view!=='create'||!project||state.dirty||state.saving||state.browserExport||state.conflict||project.id!==button.dataset.projectId||
    Number(project.revision)!==Number(button.dataset.revision)||!readyToRead(project))throw Error('请先等这版保存好，再打开粗剪。');
  const input={project,workTitle:cutRoomTitle(project),actors:state.actors,assets:state.assets,output:currentOutput()};
  const revision=project.revision,space=workspaceIdentity();
  const valid=()=>state.view==='create'&&state.project?.id===project.id&&state.project.revision===revision&&!state.dirty&&!state.conflict&&
    workspaceIdentity()===space&&!document.body.hasAttribute?.('data-space-changed');
  for(const el of $$('.creative-canvas video'))el.pause?.();
  window.XiaoduPaperCut.open({...input,space,valid,moments:button.dataset.tab==='moments',onExport:selection=>window.XiaoduLocalCut.download(input,selection,valid)});
}
async function reviewRevision(button){
  const p=state.project;
  if(!p||state.view!=='create'||p.id!==button.dataset.projectId||Number(p.revision)!==Number(button.dataset.revision)||state.browserExport)return;
  await saveNow();
  if(state.dirty||state.conflict||state.project?.id!==p.id||state.project.revision!==p.revision)
    throw Error('稿子刚有变化，请等保存完成后重新打开。');
  const versions=await api('/projects/'+encodeURIComponent(p.id)+'/versions');
  if(state.view!=='create'||state.project?.id!==p.id||state.project.revision!==p.revision||state.dirty||
    state.dialogView&&state.dialogView!=='creative-versions')return;
  state.versions=[...(state.versions||[]).filter(v=>v.project_id!==p.id),...versions];
  if(!window.StudioLayers&&state.dialogView==='creative-versions')await closeDialog(true);
  window.XiaoduCompare.open({project:state.project,workTitle:cutRoomTitle(p),versions,actors:state.actors,assets:state.assets,versionId:button.dataset.versionId});
}
function savePointDialog(action,button){
  const copy=action==='project-fork',source=state.projects.find(row=>row.id===button.dataset.projectId);
  const p=state.project?.id===button.dataset.projectId?state.project:source;
  if(!p||state.browserExport||p.deleted_at||state.homeSending||state.dirty||state.conflict||state.saving||Number(p.revision)!==Number(button.dataset.revision))
    throw Error('作品有变化，请先保存或重新打开，再试一次。');
  const {id,revision}=p,request=uid('fork'),base=cutRoomTitle(p);
  const value=copy?Array.from(base).slice(0,38).join('')+' · 副本':'修改前留底';
  showDialog(copy?'做个副本':'存一版',
    '<div class="point-dialog"><strong>'+esc(base)+'</strong><p>'+(copy?'保留这版的剧本、分镜和剪辑，用同一份素材继续改。原作不动，旧成片和对话留在原作里。':'给当前稿子留个记号，以后可以逐句对照。')+'</p>'+
    '<label>'+(copy?'新作品名字':'版本名')+'<input id="pointName" maxlength="80" value="'+esc(value)+'" autocomplete="off"></label>'+
    '<small>只保存当前已完成的内容，不调用模型。</small><p class="danger" id="pointError" role="alert"></p></div>',
    '<button type="button" class="btn" data-action="close-dialog">取消</button><button type="button" class="btn primary" id="savePoint">'+(copy?'创建并打开':'保存版本')+'</button>',
    {width:510,view:'save-point',iconName:copy?'layout':'history'});
  const field=$('#pointName'),save=$('#savePoint'),error=$('#pointError');
  const visible=()=>field.isConnected&&state.dialogView==='save-point';
  field.focus();field.select?.();
  field.onkeydown=e=>{if(!e.isComposing&&e.key==='Enter'){e.preventDefault();save.click();}};
  save.onclick=async()=>{
    if(save.disabled||!visible())return;
    const name=field.value.trim();if(!name){error.textContent='先起个名字。';field.focus();return;}
    save.disabled=field.disabled=true;error.textContent='';
    try{
      const result=await api('/projects/'+encodeURIComponent(id)+(copy?'/fork':'/versions'),{method:'POST',data:copy?
        {name,expected_revision:revision,request_id:request}:{label:name,expected_revision:revision}});
      if(copy){
        if(!state.projects.some(row=>row.id===result.id))state.projects.unshift(result);
      }else state.versions=[result,...(state.versions||[]).filter(v=>v.id!==result.id)];
      if(!visible()){renderHeader();return;}
      await closeDialog(true);
      if(copy){
        state.chatResultView=null;
        await selectProject(result.id);
        toast(state.project?.id===result.id?'已打开副本，原作已保留':'副本已保存，可从作品库打开');
      }else{refreshChatFragments();toast('已存好，可在「版本对照」里查看');}
    }catch(e){if(visible())error.textContent=e.message;}
    finally{save.disabled=field.disabled=false;}
  };
}
function toolContext(p){
  return ' data-project-id="'+esc(p.id)+'" data-revision="'+Number(p.revision)+'"';
}
function draftTool(kind,p,context=toolContext(p)){
  const read=kind==='read-lines';
  return '<button type="button" data-action="'+kind+'"'+context+' aria-haspopup="dialog">'+icon(read?'book':'download')+(read?'读稿排练':'发布资料')+'</button>';
}
function readyToRead(p){
  return !!(p?.script?.body?.trim?.()||p?.scenes?.some(s=>s.text?.trim()))&&!needsScriptRewrite(p)&&!pendingScriptSync()&&!unappliedScript(latestSimpleTask(['script']));
}
function openDraftTool(action,button){
  const p=state.project;
  if(state.view!=='create'||!p||p.id!==button.dataset.projectId||Number(p.revision)!==Number(button.dataset.revision)||!readyToRead(p))
    throw Error('作品刚有变化，请打开已保存的稿子再试。');
  for(const v of $$('.creative-canvas video'))v.pause?.();
  const space=workspaceIdentity(),account=state.current_user?.id;
  const current=()=>workspaceIdentity()===space&&state.current_user?.id===account&&!document.body.hasAttribute?.('data-space-changed');
  const valid=action==='read-lines'?current:()=>current()&&state.project?.id===p.id&&state.project.revision===p.revision;
  const data={project:p,actors:state.actors,space,account,valid,tab:button.dataset.tab,record:button.dataset.tab==='record'};
  if(action==='read-lines')window.XiaoduRehearsal.open(data);
  else window.XiaoduDeliveryKit.open({...data,api,openCutSuite,assets:state.assets,output:currentOutput(),timelineReady:currentTimelineReady()});
}
function boardTools(p){
  const canRead=readyToRead(p),context=toolContext(p);
  const tempo='<button type="button" class="tempo-start" data-action="delivery-style" aria-haspopup="dialog"'+context+' title="调整语速、情绪，试听成片">'+icon('clock')+'节奏'+(p.settings?.delivery_style?' · '+deliveryLabels[p.settings.delivery_style]:'与情绪')+'</button>';
  const toggle='<button type="button" class="more-tools" data-action="layout-tools" aria-expanded="false">更多工具'+icon('chevron-right')+'</button>';
  const tools=tempo+(canRead?toggle+'<button type="button" data-action="paper-cut" class="paper-open" aria-haspopup="dialog"'+context+' title="选台词、换顺序，剪成一个新视频">'+icon('slate')+'按台词粗剪</button>'+draftTool('read-lines',p,context)+draftTool('delivery-kit',p,context):'');
  if(!boardAvailable(p))return tools?'<div class="board-tools">'+tools+'</div>':'';
  return '<div class="board-tools"><button class="board-play" type="button" data-action="shot-preview"'+context+' aria-haspopup="dialog" title="按当前镜头和台词试映，不调用模型">'+icon('play')+'分镜试映</button>'+
    '<button type="button" data-action="shot-wall" aria-haspopup="dialog"'+context+'>'+icon('layout')+'分镜墙</button>'+tools+'<button type="button" data-action="shooting-sheet"'+context+' title="另存离线拍摄单，可打印为 PDF">'+icon('download')+'下载拍摄单</button></div>';
}
function shotCue(row){
  if(!row?.id)return '';
  const p=state.project,index=p.scenes.indexOf(row);
  if(index<0)return '';
  const person=state.actors.find(a=>a.id===row.actor_id);
  const url=person?creativeActorPortrait(person):'';
  return '<button type="button" class="shot-cue" data-action="shot-preview" data-project-id="'+esc(p.id)+'" data-revision="'+Number(p.revision)+'" data-scene-id="'+esc(row.id)+'" aria-haspopup="dialog" title="从第 '+(index+1)+' 镜试映" aria-label="从第 '+(index+1)+' 镜试映">'+
    (url?'<img loading="lazy" alt="" src="'+esc(url)+'">':'')+icon('play')+'</button>';
}
function showBoardTool(action,button){
  const sample=action==='studio-sample',p=sample?sampleStoryboard():state.project;
  if(sample&&state.view!=='home')return;
  if(!sample&&(state.view!=='create'||p?.id!==button.dataset.projectId||Number(p.revision)!==Number(button.dataset.revision)||!boardAvailable(p)))
    throw new Error('这版分镜已更新，请打开当前作品再试。');
  const data={project:p,actors:sample&&!state.sampleIndex?[{id:'rider',name:'骑手',preview_url:'/creative/noodles.jpg'},{id:'cook',name:'老板娘',preview_url:'/creative/noodles.jpg'}]:state.actors};
  if(action==='shooting-sheet')return window.XiaoduShootingSheet.download(data);
  const startIndex=button.dataset.sceneId?p.scenes.findIndex(s=>s.id===button.dataset.sceneId):0;
  if(startIndex<0)throw new Error('这个镜头已移除。');
  window.XiaoduShotPreview.open({...data,assets:sample?[]:state.assets,startIndex});
}
function stillFor(index){
  return '/creative/'+['noodles.jpg','talk-studio.webp','story-comic.webp',companySpace()?'shop-story.webp':'night.jpg'][index];
}
function sampleCarousel(){
  const labels=['雨夜面馆','生活口播','暖心故事','账单疑云'],n=state.sampleIndex||0;
  return samplePoster()+'<div class="reel-choices" role="group" aria-label="切换分镜示范">'+labels.map((label,i)=>
    '<button type="button" data-action="switch-sample" data-index="'+i+'" aria-label="'+label+'" title="'+label+'" aria-pressed="'+(i===n)+'"><img src="'+stillFor(i)+'" alt=""></button>').join('')+'</div>'+
    '<button type="button" class="reel-copy" data-action="sample-board" title="带入示例台词，自己改词、选演员" aria-haspopup="dialog">'+icon('copy')+'用这份台词</button>';
}
function samplePoster(){
  const demo=sampleStoryboard(),time=demo.scenes.reduce((sum,s)=>sum+s.duration,0);
  return '<img class="reel-image" src="'+stillFor(state.sampleIndex||0)+'" fetchpriority="high" alt="">'+
    '<button type="button" class="reel-play" data-action="studio-sample" aria-haspopup="dialog" title="试映内置分镜，不调用模型" aria-label="试看分镜示范，'+demo.name+'">'+
    '<i>'+icon('play')+'</i><span><strong>'+demo.name+'</strong><small>试映 · '+demo.scenes.length+' 镜 · 00:'+time+'</small></span></button>';
}
function sampleForBoard(){
  const demo=sampleStoryboard(),solo=demo.format==='口播';
  const labels=[{rider:'骑手',cook:'老板娘'},{},{owner:'爸爸',xiaodu:'孩子'},{owner:'顾客',xiaodu:'店员'}][state.sampleIndex||0];
  return {title:demo.name,format:solo?'口播':'短剧',
    text:demo.scenes.map(s=>(solo?'':labels[s.actor_id]+'：')+s.text).join('\n')};
}
function todayContext(){
  const identity=workspaceIdentity(),valid=()=>identity===workspaceIdentity()&&!document.body.hasAttribute('data-space-changed');
  return {esc,icon,api,ask:confirmAction,valid,fail:toast,
    finished:()=>{if(valid()&&state.view==='home')window.StudioToday?.mount(todayContext());},
    get works(){
      return studioShelfEntries().filter(({p,label})=>label!=='制作中'&&!needsScriptRewrite(p)&&
        (p.script?.body?.trim()||p.scenes?.some(s=>s.text?.trim()))).map(({p,title,mode,label,search,lines})=>({
          id:p.id,title:cutRoomTitle(p)||title,label,mode,count:p.scenes?.length||0,search,line:lines[0]?.slice(0,110)||''
        }));
    },
    async open(type,value,extra){
      if(!valid())return;
      const launch=(a,opt={})=>handleSimpleAction(a,{dataset:{},...opt});
      if(type==='calendar'||type==='new')return launch('content-calendar',{startId:value,newToday:type==='new'});
      if(type==='finder')return launch('video-frames');
      if(type==='start')return launch('rework',{blank:true});
      if(type==='board')return launch('script-board');
      if(type==='draft')return launch(value?.content?.mode==='openings'?'openings':'rework',{restore:value});
      if(type==='plan'){
        const brief={title:value.title,text:window.ContentCalendar.writingText(value)};
        return value.kind==='post'?launch('post-studio',{planBrief:brief}):launch('rework',{original:brief});
      }
      if(type==='work'){
        await selectProject(value);
        const p=state.project;
        if(!valid()||state.view!=='create'||p?.id!==value||!extra)return;
        const b={dataset:{projectId:p.id,revision:p.revision,tab:extra}};
        if(extra==='wall')return handleSimpleAction('shot-wall',b);
        if(extra==='quiet')return beginCut(p,b);
        return openDraftTool(extra==='record'?'read-lines':'delivery-kit',b);
      }
    }
  };
}
function editTools(valid){
  const base={valid,ask:confirmAction,icon,esc,fail:toast};
  return {...base,
    aiPick:(data,signal)=>{
      if(!valid()||signal.aborted)throw Error('已取消挑句。');
      if(!providerReady('llm'))throw Error('请先在模型设置里连接文案模型。本机推荐仍可用。');
      return api('/cue-picker',{method:'POST',data,signal});
    },
    onJoin:({file,ranges})=>valid()&&window.ClipJoin.open({...base,assets:state.assets,file,ranges})
  };
}
function editVideoContext(valid){
  const space=workspaceIdentity(),user=state.current_user?.id;
  const current=()=>valid()&&space===workspaceIdentity()&&user===state.current_user?.id&&!document.body.hasAttribute('data-space-changed');
  const pool=()=>!current()?[]:[
    ...studioShelfEntries().filter(r=>r.download).map(r=>({name:r.title,url:r.download,kind:'成片',script:r.p.script?.body||''})),
    ...state.assets.filter(a=>a.kind==='video'&&!a.deleted_at&&a.url?.startsWith('/media/uploads/')).map(a=>window.CutLibrary.entry(a))
  ];
  return {...editTools(current),space,valid:current,pool,ask:confirmAction,fail:toast,assets:state.assets,
    workspace:state.current_user?.company||state.current_user?.username||'当前空间',
    saveVersion:async(body,signal)=>{
      if(!current()||signal.aborted)throw Error('已取消。');
      const row=await api('/assets/upload',{method:'POST',body,signal});
      if(!current()||!row?.id||!row?.cut_version)throw Error('未能确认保存结果，请刷新后查看素材库。');
      if(!state.assets.some(a=>a.id===row.id))state.assets.unshift(row);
      return row;
    }
  };
}
function openCutSuite({files,start,valid=()=>true}={}){
  pause();
  window.CutSuite.open({...editVideoContext(valid),editorContext:()=>editVideoContext(()=>true),files,start});
}
function toolDialogBusy(){return window.StudioLayers?!window.StudioLayers.safeParent():!!state.dialogView;}
async function handleSimpleAction(action,button){
  if(action==='film-tool'){
    const p=state.project,kind=button.dataset.filmTool;
    const cut=comparisonCuts(p).find(c=>c.id===button.dataset.movie&&c.id===currentOutput()?.id);
    const v=$('[data-player-key="final"]');
    if(!cut||!v||v.getAttribute('src')!==cut.url)throw Error('当前成片已切换，请重新选择。');
    v.pause();
    const {initialMs,reviewRange}=filmPosition(p,currentOutput(),v);
    filmActions(p,()=>state.project?.id===p.id&&currentOutput()?.id===cut.id&&v.isConnected)
      .open(kind,cut,initialMs,reviewRange);
    return true;
  }
  if(action==='open-film'||action==='compare-latest'){
    const p=state.projects.find(row=>row.id===button.dataset.id);
    if(!p||state.deletedProjectIds.has(p.id)||p.deleted_at){toast('这部作品已移入回收站。');return true;}
    if(action==='compare-latest')compareFilms(p,null,null,()=>state.view==='home');
    else{
      await selectProject(p.id);
      if(state.project?.id===p.id&&state.view==='create'){
        state.chatResultView='video';state.previewJobId=null;refreshChatFragments();
      }
    }
    return true;
  }
  if(action==='compare-films'){
    const p=state.project;
    compareFilms(p,$('[data-player-key="final"]'),currentOutput()?.id,()=>state.project?.id===p.id);
    return true;
  }
  if(action==='tool-category'){window.EditorDesk.filter(button);return true;}
  if(action==='jump-line'){window.EditorDesk.point(button);return true;}
  if(action==='sample-board'){
    const original=sampleForBoard();
    return handleSimpleAction('script-board',{dataset:{},original,fromOpening:true});
  }
  if(action==='studio-look'){
    const key=lookKey(),valid=()=>key===lookKey()&&!document.body.hasAttribute('data-space-changed');
    window.StudioLook.open({key,valid,tools:homeTools(),icon,esc,done:()=>{
      if(!valid())return;
      const box=$('#launchTools');
      if(box){
        const refocus=box.contains(document.activeElement);
        box.innerHTML=creationLanes();
        if(refocus)box.querySelector('[data-action="studio-look"]')?.focus({preventScroll:true});
      }
    }});
    return true;
  }
  if(action==='media-sets')return handleSimpleAction('media-library',{dataset:{sets:'1'}});
  if(action==='brand-colors')return handleSimpleAction('post-studio',{dataset:{palette:'1'}});
  if(action==='wall-picker')return handleSimpleAction('today',{dataset:{tab:'tools',tool:'wall'}});
  if(action==='shot-wall'){
    const p=state.project,space=workspaceIdentity(),revision=p?.revision;
    if(state.view!=='create'||!p||state.browserExport||state.conflict||state.saving||state.dirty||!boardAvailable(p)||
      p.id!==button.dataset.projectId||Number(revision)!==Number(button.dataset.revision))throw Error('请等这版分镜保存好再打开。');
    pause();
    const valid=()=>space===workspaceIdentity()&&!document.body.hasAttribute('data-space-changed')&&!state.deletedProjectIds.has(p.id);
    await window.ShotWall.open({project:p,actors:state.actors,assets:state.assets,space,valid,icon,esc,api,ask:confirmAction,
      id:()=>uid('board'),openProject:id=>selectProject(id),fail:toast});
    return true;
  }
  if(action==='post-table')return handleSimpleAction('post-studio',{dataset:{table:'1'}});
  if(action==='plan-board')return handleSimpleAction('content-calendar',{dataset:{view:'flow'}});
  if(['accent-studio','pace-studio','motion-studio','transcript-cut','video-cards','scene-split','pause-cut','cut-suite','clip-join','voice-over','subtitle-film','photo-film','source-check','reframe','import-file','speech-edit','caption-lab','openings','voice-lab'].includes(action)){
    if(state.historyOpen)toggleHistory(false);
    if(toolDialogBusy()||state.browserExport||state.homeSending||state.chatUploadBusy||state.chatSending||state.simpleBusy)throw Error('请先等当前操作结束。');
    const space=workspaceIdentity(),valid=()=>space===workspaceIdentity()&&!document.body.hasAttribute('data-space-changed');
    pause();
    const tools=editTools(valid);
    if(action==='pace-studio'||action==='accent-studio'){
      window.PaceStudio.open({...editVideoContext(valid),accent:action==='accent-studio',audioFile:button.audioFile,file:button.file,subtitleFile:button.subtitleFile,subtitleText:button.subtitleText});return true;
    }
    if(action==='motion-studio'){
      window.MotionStudio.open({...editVideoContext(valid),file:button.file,subtitleFile:button.subtitleFile,motionFile:button.motionFile,extraFile:button.extraFile,tab:button.extraFile?'overlay':button.dataset?.fx});return true;
    }
    if(action==='transcript-cut'||action==='video-cards'){
      const editor=action==='transcript-cut'?window.TranscriptCut:window.VideoCards;
      await editor.open({...tools,file:button.file,subtitleFile:button.subtitleFile,subtitleText:button.subtitleText});return true;
    }
    if(action==='cut-suite'){
      const output=button.dataset?.current==='1'&&state.view==='create'?currentOutput():null;
      const pos=output&&filmPosition(state.project,output,$('[data-player-key="final"]'));
      const start=output?{...pos,url:safeUrl(output.result?.video_url),kind:'成片',name:pos.outputName,script:currentFinalMatches(state.project,output)?state.project?.script?.body:''}:null;
      openCutSuite({files:button.files,start});return true;
    }
    if(action==='scene-split'){await window.SceneSplit.open({...tools,file:button.file});return true;}
    if(action==='pause-cut'){await window.PauseCut.open({...tools,file:button.file});return true;}
    if(action==='clip-join'){await window.ClipJoin.open({...tools,files:button.files,assets:state.assets,projectFile:button.projectFile});return true;}
    if(action==='voice-over'){await window.VoiceOver.open({...tools,file:button.file,audioFile:button.audioFile});return true;}
    if(action==='subtitle-film'){await window.SubtitleFilm.open({...tools,file:button.file,url:button.url,cues:button.cues,title:button.titleText});return true;}
    if(action==='import-file'){
      window.LaunchPad.open({...tools,files:button.files,carry:(kind,data)=>handleSimpleAction(kind,{dataset:{},...data})});return true;
    }
    if(action==='photo-film'){
      await window.PhotoFilm.open({...tools,files:button.files,assets:state.assets});return true;
    }
    if(action==='reframe'){
      const output=state.view==='create'?currentOutput():null;
      const preferOutput=button.dataset?.current==='1';
      const pos=preferOutput&&output?filmPosition(state.project,output,$('[data-player-key="final"]')):{};
      await window.Reframe.open({...tools,...pos,assets:state.assets,output,file:button.file,preferOutput});return true;
    }
    if(action==='caption-lab'){window.CaptionLab.open({...tools,cues:button.cues,title:button.titleText,source:button.cues?'导入时间':''});return true;}
    if(action==='voice-lab'){window.VoiceLab.open({valid,blob:button.file,name:button.file?.name});return true;}
    const p=state.project;
    if(button?.dataset?.projectId&&(!p||p.id!==button.dataset.projectId||Number(p.revision)!==Number(button.dataset.revision)||!readyToRead(p)))throw Error('作品有变化，请重新打开已保存的剧本。');
    const source=row=>{
      const text=row.script?.body?.trim()||simpleScriptLines(row).map(l=>row.format==='口播'||!l.speaker?l.text:l.speaker+'：'+l.text).join('\n');
      const parts=[row.script?.hook?.trim(),text,row.script?.cta?.trim()];
      // Keep a staged line even if hook/CTA metadata repeats that speech.
      const line=s=>s.replace(/^[^：:\n]{1,20}[：:]/,'').trim();
      const rows=text.split(/\r?\n/).filter(t=>t.trim());
      if(parts[0]&&line(parts[0])===line(rows[0]||''))parts[0]='';
      if(parts[2]&&line(parts[2])===line(rows.at(-1)||''))parts[2]='';
      return {title:cutRoomTitle(row)||conversationTitle(row),text:parts.filter(Boolean).join('\n'),format:row.format==='口播'?'口播':undefined};
    };
    await (action==='source-check'?window.SourceCheck:action==='speech-edit'?window.SpeechEdit:window.OpeningStudio).open({
      sourceText:button?.sourceText,
      esc,icon,api,ask:confirmAction,valid,space,newDesk:()=>uid('desk'),fail:toast,ready:()=>providerReady('llm'),
      seed:button?.original||(button?.dataset?.projectId?source(p):null),restore:button?.restore,
      home:state.view==='home'?state.homeDraft:'',
      scripts:state.projects.filter(row=>!row.deleted_at&&!state.deletedProjectIds.has(row.id)&&!needsScriptRewrite(row)&&row.script?.body?.trim()).map(source),
      carry:original=>handleSimpleAction(original.format==='图文'?'post-studio':'script-board',{dataset:{},original,fromOpening:true})
    });
    return true;
  }
  if(action==='video-frames')return handleSimpleAction('media-library',{dataset:{videos:'1'}});
  if(action==='today'){
    if(state.historyOpen)toggleHistory(false);
    if(toolDialogBusy()||state.browserExport||state.homeSending||state.chatUploadBusy||state.chatSending||state.simpleBusy)throw Error('请先等当前操作结束。');
    pause();window.StudioToday.open(todayContext(),button?.dataset);return true;
  }
  if(action==='focus-story'){
    if(state.view==='home')$('#simpleChatInput')?.focus();
    else await goHome();
    return true;
  }
  if(action==='delivery-style'){await window.XiaoduTempo.open(button);return true;}
  if(action==='review-link'){if(state.project?.id===button.dataset.projectId)openLinkReview(state.project.settings.production_brief);return true;}
  if(action==='outline'){openOutline();return true;}
  if(action==='compare-scripts'){await reviewRevision(button);return true;}
  if(['project-fork','checkpoint'].includes(action)){savePointDialog(action,button);return true;}
  if(action==='moments'){beginCut(state.project,{dataset:{...button.dataset,tab:'moments'}});return true;}
  if(action==='paper-cut'){beginCut(state.project,button);return true;}
  if(action==='switch-sample'){
    const index=Number(button.dataset.index);
    if(state.view==='home'&&[0,1,2,3].includes(index)){
      state.sampleIndex=index;
      const stage=$('#sampleScreen');stage.innerHTML=sampleCarousel();
      stage.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
    }
    return true;
  }
  if(action==='replay-studio'){
    if(state.historyOpen)toggleHistory(false);
    openReplay('',{});
    return true;
  }
  if(action==='rework'||action==='script-board'){
    if(state.historyOpen)toggleHistory(false);
    if(toolDialogBusy()||state.browserExport||state.homeSending||state.chatUploadBusy||state.chatSending||state.simpleBusy)throw Error('请先等当前操作结束。');
    const identity=workspaceIdentity(),p=state.project;
    const valid=()=>identity===workspaceIdentity()&&!document.body.hasAttribute('data-space-changed');
    const source=row=>({title:cutRoomTitle(row)||conversationTitle(row),kind:'剧本',
      text:simpleScriptLines(row).map(l=>row.format==='口播'||!l.speaker?l.text:l.speaker+'：'+l.text).join('\n')});
    const seed=button?.restore||button?.blank?null:button?.original||(state.view==='create'&&p&&simpleScriptLines(p).length?source(p):null);
    if(button?.dataset?.projectId&&(!p||p.id!==button.dataset.projectId||Number(p.revision)!==Number(button.dataset.revision)))throw Error('作品已更新，请重新打开。');
    pause();
    await window.ReworkStudio.open({
      fromOpening:button?.fromOpening,openings:original=>handleSimpleAction('openings',{dataset:{},original}),
      restore:button?.restore,blank:button?.blank,newDesk:()=>uid('desk'),
      esc,icon,api,ask:confirmAction,space:identity,valid,fail:toast,id:()=>uid('board'),ready:()=>providerReady('llm'),
      mode:action==='script-board'?'board':'write',seed,home:state.view==='home'?state.homeDraft:'',
      actors:state.actors.map(a=>({id:a.id,label:actorDisplayName(a)||a.name||a.id,name:a.name,role:a.role})),host:companyHost()?.id,
      scripts:state.projects.filter(row=>!row.deleted_at&&!state.deletedProjectIds.has(row.id)&&row.script?.body).map(source),
      openProject:id=>selectProject(id),post:original=>handleSimpleAction('post-studio',{dataset:{},original})
    });
    return true;
  }
  if(action==='content-calendar'){
    if(state.historyOpen)toggleHistory(false);
    if(toolDialogBusy()||state.browserExport||state.homeSending||state.chatUploadBusy)throw Error('请先完成当前操作，再打开内容日历。');
    const identity=workspaceIdentity();
    const valid=()=>identity===workspaceIdentity()&&!document.body.hasAttribute('data-space-changed');
    pause();
    window.ContentCalendar.open({
      view:button?.dataset?.view,
      startId:button?.startId,newToday:button?.newToday,finished:todayContext().finished,
      esc,icon,api,ask:confirmAction,fail:toast,valid,ready:()=>providerReady('llm'),
      homeText:state.homeDraft||'',
      videoTitle:p=>cutRoomTitle(p)||conversationTitle(p),
      openSource:s=>s.kind==='video'?selectProject(s.id):handleSimpleAction('post-studio',{dataset:{postId:s.id}}),
      arrange:original=>handleSimpleAction('script-board',{dataset:{},original}),
      post:planBrief=>handleSimpleAction('post-studio',{dataset:{},planBrief}),
      video:async message=>{
        if(window.StudioLayers)return openStudioComposer({message});
        await goHome();if(!valid()||state.view!=='home'||state.homeSending)return;
        const before=state.homeDraft;
        const oldSetup=state.homeReferences.length||state.shootPlan||state.homeCreateRequest||state.homePresenter||state.homeSeriesId;
        if((oldSetup||before?.trim()&&before!==message)&&!await confirmAction('用这条计划另起一稿？',
          oldSetup?'将替换首页输入，取消上次选的附件、演员和拍摄方案。保存过的素材和作品都还在。':'将替换首页还没发送的文字。新稿需要你确认后再发送。','另起一稿'))return;
        if(!valid()||before!==state.homeDraft||state.view!=='home'||state.homeSending||state.chatUploadBusy)return;
        state.homeCreateRequest=null;state.shootPlan=null;state.homePresenter='';state.homeReferences=[];
        state.homeDraft=message;state.homeIdeaKind='';state.homeDirectorMode='';state.homeSeriesId='';state.homeError='';
        refreshHomeFragments();
        const field=$('#simpleChatInput');
        if(field){field.value=message;refreshWritingHint();window.StudioLayout?.meter();field.focus();field.scrollIntoView({block:'center'});}
        toast('已放到首页，确认后再发送。');
      }
    });return true;
  }
  if(action==='media-library'){
    if(state.historyOpen)toggleHistory(false);
    if(state.browserExport||toolDialogBusy()||state.homeSending||state.chatUploadBusy)throw Error('请先完成当前操作再用素材库。');
    pause();window.MediaShelf.open(button?.dataset?.assetId,{videos:button?.dataset?.videos==='1',sets:button?.dataset?.sets==='1'});return true;
  }
  if(action==='post-studio'||action==='post-from-script'){
    if(state.historyOpen)toggleHistory(false);
    if(state.browserExport||toolDialogBusy()||state.homeSending||state.chatUploadBusy)throw Error('请先完成当前操作再做图文。');
    const fromScript=action==='post-from-script',p=state.project;
    if(fromScript&&(!p||p.id!==button.dataset.projectId||Number(p.revision)!==Number(button.dataset.revision)))throw Error('剧本有变化，请重新打开。');
    const prior=workspaceIdentity();
    const textOf=row=>simpleScriptLines(row).map(line=>[line.speaker,line.text].filter(Boolean).join('：')).join('\n');
    pause();
    await window.PostStudio.open({
      space:prior,account:state.current_user?.id,palette:button?.dataset?.palette==='1',
      table:button?.dataset?.table==='1',planBrief:button?.planBrief,postId:button?.dataset?.postId,imageId:button?.dataset?.imageId,libraryOnly:button?.dataset?.collection==='posts',
      api,esc,icon,confirm:confirmAction,valid:()=>prior===workspaceIdentity()&&!document.body.hasAttribute('data-space-changed'),
      ready:()=>providerReady('llm'),
      scripts:()=>state.projects.filter(row=>!row.deleted_at&&!state.deletedProjectIds.has(row.id)&&row.script?.body).map(row=>({id:row.id,title:cutRoomTitle(row),text:textOf(row)})),
      assets:()=>state.assets.filter(a=>a.kind==='image'&&a.origin==='upload'&&safeUrl(a.url)),
      videos:()=>{
        const sources=[];
        for(const row of state.projects){
          if(row.deleted_at||state.deletedProjectIds.has(row.id))continue;
          const output=currentOutputs(row.id).find(j=>currentFinalMatches(row,j));
          if(output)sources.push({name:conversationTitle(row),url:output.result.video_url});
        }
        for(const a of state.assets)if(a.kind==='video'&&a.origin==='upload'&&safeUrl(a.url))sources.push({name:a.name,url:a.url});
        return sources;
      },
      addAsset:a=>{state.assets=[a,...state.assets.filter(item=>item.id!==a.id)];},
      settings:()=>openView('settings'),source:fromScript?{title:cutRoomTitle(p),text:textOf(p)}:button?.original||null,
      homeText:state.view==='home'?state.homeDraft:''
    });return true;
  }
  if(action==='quick-jump'){openJump(button?.dataset?.scope);return true;}
  if(action==='read-lines'||action==='delivery-kit'){openDraftTool(action,button);return true;}
  if(action==='shoot-plan'){openShootPlan();return true;}
  if(action==='shoot-collection'){await openShootCollection();return true;}
  if(action==='shoot-clear'){
    if(!state.homeSending&&state.view==='home'){
      state.shootPlan=null;state.homeIdeaKind='';state.homeCreateRequest=null;state.homeError='';refreshHomeFragments();
    }
    return true;
  }
  if(action==='company-profile'){openCompanyProfile();return true;}
  if(action==='actor-new'){openActorCreate();return true;}
  if(['studio-sample','shot-preview','shooting-sheet'].includes(action)){showBoardTool(action,button);return true;}
  if(action==='swap-examples'){
    if(state.view==='home'&&!state.homeSending){
      state.moreExamples=!state.moreExamples;
      refreshHomeFragments();
      $('[data-action="swap-examples"]')?.focus?.({preventScroll:true});
    }
    return true;
  }
  const id=button?.dataset?.id;
  if(['practical-preview','practical-page','practical-pictures','practical-link','practical-sync'].includes(action)){await lessonAction(action,button);return true;}
  if(action==='practical-switch'){
    if(state.homeSending||state.view!=='home'||id&&!Object.hasOwn(practicalModes,id))return true;
    if(practicalChoice()===id)return true;
    const example=$$('.crisis-choices button').some(b=>b.dataset?.message===state.homeDraft)||practicalModes[practicalChoice()]?.examples.some(([,message])=>message===state.homeDraft);
    if(example){state.homeDraft='';const field=$('#simpleChatInput');if(field)field.value='';}
    state.shootPlan=null;
    state.homeDirectorMode='single';state.homeSeriesId='';state.homeIdeaKind=practicalModes[id]?.label||'短剧';
    state.homeError='';discardHomeInspiration();refreshHomeFragments();refreshHomeInspiration();
    $('#simpleChatInput')?.focus({preventScroll:true});return true;
  }
  if(action==='theme-studio'){
    document.body.dataset.theme=document.body.dataset.theme==='light'?'dark':'light';
    try{localStorage.setItem(scopedKey('xiaodu-creative-theme'),document.body.dataset.theme);}catch{}
    const select=$('#themeSelect');if(select)select.value=document.body.dataset.theme;
    renderHeader();return true;
  }
  if(action==='start-drama'){
    if(state.view==='home'&&!state.homeSending){
      if(!state.homeDraft?.trim()){$('#simpleChatInput')?.focus();toast('先写下老板来找子都办的事。');}
      else await sendHomeMessage(undefined,{direct:true});
    }
    return true;
  }
  if(action==='read-mode'||action==='jump-turn'){
    const copy=$('#simpleResultContent')?.querySelector('.chat-answer-copy[data-reading]');
    if(!copy||state.view!=='create')return true;
    if(action==='read-mode'&&['dialogue','acting'].includes(id)){
      state.readMode=id;
      refreshChatFragments();
      $('#simpleResultContent')?.querySelector('[data-action="read-mode"][data-id="'+id+'"]')?.focus({preventScroll:true});
    }else if(action==='jump-turn'&&/^[1-9]\d*$/.test(id)){
      const target=copy.querySelector('[data-turn="'+id+'"]');
      if(!target)return true;
      target.focus({preventScroll:true});
      target.scrollIntoView({block:'center',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    }
    return true;
  }
  if(action==='decision-open'||action==='rehearse-open'){readScreenplay('screenplay-room',button);return true;}
  if(action==='screenplay-room'||action==='screenplay-view'||action==='screenplay-download'){readScreenplay(action,button);return true;}
  if(action==='market-examples'){await openMarketExamples();return true;}
  if(action==='studio-library'){
    if(state.historyOpen)toggleHistory(false);
    if(window.StudioLayers?.overLibrary()&&!state.dialogView)await window.StudioLayers.dismiss();
    else await openStudioLibrary({organize:button?.dataset?.savedViews!==undefined});
    return true;
  }
  if(action==='works-section'){
    if(state.dialogView!=='studio-library'||!['deleted','tasks'].includes(id)||state.projectActionBusy||state.browserExport)return true;
    await openView('works');
    if(state.view!=='works'||state.dialogView)return true;
    state.worksFilter=id;state.worksSearch='';state.jobsScope='all';
    if(id==='deleted')await loadDeletedProjects({force:true});
    else renderWorksPage();
    return true;
  }
  if(action==='studio-report'&&state.dialogView==='studio-library'){if(!window.StudioLayers)await closeDialog(true);await openProjectOutcomes(id);return true;}
  if(action==='provider-jump'&&serviceKeys.includes(id)){
    const block=$('[data-provider-section="'+id+'"]');
    if(block){block.open=true;block.scrollIntoView({block:'start'});block.querySelector('summary')?.focus({preventScroll:true});}
    return true;
  }
  if(action==='market-use'){await fillMarketIdea(button);return true;}
  if(action==='plain-rewrite'){await rewriteInPlainLanguage(button);return true;}
  if(action==='case-rewrite'){
    if(dramaRewriteBusy()||state.creativeFollowupBusy)return true;
    const p=state.project,failed=currentJobs().find(j=>j.id===id),message=failedCaseBrief(failed);
    if(!message||caseResumeStage(failed)||p.id!==button.dataset.projectId||Number(p.revision)!==Number(button.dataset.revision)||
      Number(failed.retry_count||0)!==Number(button.dataset.retryCount))throw new Error('案情或作品已更新，请重新选择。');
    if(state.dirty||state.saving||state.conflict)throw new Error('请先保存当前修改，再按案情重写。');
    if(!providerReady('llm'))throw new Error('请先在设置连接文案模型。');
    state.simpleBusy=true;
    try{
      await ensureSimpleProject({copy:dramaNeedsCopy(p)});
      state.chatResultView='script';
      const job=await submitJob('script',caseScriptOptions(message,true));
      if(job)trackScriptFollowup(job);
    }finally{state.simpleBusy=false;refreshChatFragments();}
    return true;
  }
  if(action==='original-drama'){
    if(dramaRewriteBusy()||state.creativeFollowupBusy||state.creativeFollowups.has(id))return true;
    const p=state.project,source=currentJobs().find(j=>j.id===id),text=originalDramaReply(source);
    if(!text||p.id!==button.dataset.projectId||Number(p.revision)!==Number(button.dataset.revision))throw new Error('原稿或作品已更新，请重新选择原稿。');
    if(state.dirty||state.saving||state.conflict)throw new Error('请先保存当前修改，再打磨原稿。');
    if(!providerReady('llm'))throw new Error('请先在设置连接文案模型。');
    const message='以这份短剧原稿为准，保留原人物、完整对白、关键数字、动作和情节因果，打磨人物反应与转折。按剧情分段，不要压缩成摘要。只写剧本和分镜，先不制作视频。';
    const title=String(source.options?.user_message||p.script?.title||p.name||'短剧原稿').slice(0,1000);
    const context=source.options?.user_message?[{role:'user',content:source.options.user_message}]:[];
    await simpleWriteScript(message,message,'',{copy:dramaNeedsCopy(p),title,context,original:{id:source.kind==='creative'?id:null,projectId:p.id,text}});
    return true;
  }
  if(action==='drama-rewrite'){
    if(dramaRewriteBusy())return true;
    const p=state.project,job=id?currentJobs().find(item=>item.id===id):null,source=dramaRewriteSource(job);
    if(!source||button.dataset.projectId!==p.id||Number(button.dataset.revision)!==Number(p.revision)||
      id&&(!job||Number(button.dataset.retryCount)!==Number(job.retry_count||0)))throw new Error('这稿已更新，请在当前文案上继续修改。');
    if(state.dirty||state.saving||state.conflict)throw new Error('请先保存当前修改，再处理这稿。');
    if(!providerReady('llm'))throw new Error('请先在设置连接文案模型。');
    // Capture this particular draft before switching to a copy. An unsaved
    // overlength draft is absent from the normal conversation context.
    const context=chatConversationContext(),body=source.body.slice(0,2000),last=context.at(-1);
    if(body&&(last?.role!=='assistant'||publicScriptBody(last.content)!==body))context.push({role:'assistant',content:body});
    const copy=dramaNeedsCopy(p);
    const message='保留这稿的主题、情节和关键事实，改成双人短剧。沿用原方案约定的两位人物，若原方案是老板和小都就保留这两位。缺少对手角色时，选择与主题直接相关的当事人。让两人在具体场景中轮流对话、相互回应。只写剧本和分镜，先不制作视频。';
    await simpleWriteScript(message,message,'',{copy,title:source.title,context:context.slice(-6)});
    return true;
  }
  if(action==='script-recovery'||action==='voice-recovery'){
    const job=state.jobs.find(item=>item.id===id);
    if(!job||state.jobActionBusy.has(id))return true;
    const voice=action==='voice-recovery';
    if(voice&&(!voicePaddingState(job)||button.dataset.padding!==voicePaddingState(job)))
      throw new Error('配音状态已更新，请按当前选项继续。');
    if(Number(button.dataset.retryCount)!==Number(job.retry_count||0)||button.dataset.fork!==String(Boolean(jobRevisionConflict(job)))||job.recovery_project_id)
      throw new Error('这稿已更新，请按当前选项继续。');
    if(state.dirty||state.saving||state.conflict)throw new Error('请先保存当前修改，再处理这稿。');
    if(state.chatSending||state.browserExport||state.jobSubmitBusy||hasRunningProjectJob(job))
      throw new Error('请等当前制作完成后再继续。');
    const simple=state.view==='create'&&!state.advancedEditor;
    try{
      const request=voice&&jobRevisionConflict(job)?forkJob(id,{simple}):retryJob(id,{simple,scriptAction:voice?undefined:button.dataset.scriptAction});
      if(simple)refreshChatFragments();
      await request;
    }finally{
      if(simple&&state.view==='create'&&state.project){refreshSimpleTask();refreshChatFragments();}
      if(state.view==='works'&&state.worksFilter==='tasks')renderJobsDialog();
    }
    return true;
  }
  if(action==='actor-group'){state.serviceActors=id==='service';state.actorSearch='';renderActorsPage();return true;}
  if(action==='series-home'||action==='series-edit'||action==='series-next'){await openSeriesDialog(action.slice(7),id);return true;}
  if(action==='rehearse-polish'||action==='screenplay-polish'||action==='decision-polish'){
    const staging=action==='rehearse-polish',decision=action==='decision-polish';
    const p=state.project,id=p?.id,panel=$('#dialogBody')?.querySelector('.screenplay-room');
    const detail=decision&&screenplayEntry(p)?screenplayReading(p).decision:null;
    let instruction=decision&&button.dataset.id==='4'&&detail?.calculation?
      '请打磨整集剧本。老板请你算清现金缺口，先按原来约定的日期，比一比能用多少钱、必须付多少钱。让老板亲口算出差在哪。实在算不了，小都指出缺哪一项，现场用已有凭据先核清一步。保留现有人物、金额和结局，不能编造到账或假设可以继续预收。给我完整剧本，不生成视频。':decision&&/^[0-3]$/.test(button.dataset.id)?decisionRewrite(Number(button.dataset.id)):'';
    if(!id||state.dialogView!=='screenplay'||panel?.dataset.page!==(staging?'rehearse':decision?'decision':'exchange')||decision&&(!instruction||!detail)||panel.dataset.project!==id||
        panel.dataset.revision!==String(p.revision)||state.view!=='create'||!screenplayEntry(p)||p.script.mode==='manual'||
        pendingScriptSync()||activeProduction()||state.browserExport)
      throw new Error('作品已变化或正在制作，请重新打开编剧室。');
    if(staging){
      const book=screenplayReading(p),n=Number(panel.querySelector('.rehearse')?.dataset.position);
      if(book.speakers.length!==2||!Number.isSafeInteger(n)||!(instruction=rehearsalRewrite(book,n)))throw new Error('请重新打开走戏。');
    }
    if(state.chatDrafts[id]?.trim()||$('#simpleChatInput')?.value?.trim()||state.chatQuotes[id]?.length||
        state.chatReferences[id]?.length||state.chatTargets[id])
      throw new Error('输入框已有内容或修改对象，已保留。请先处理原内容。');
    await closeDialog(true);
    setChatTarget({type:'script'},instruction||'请重新打磨整集剧本，重点排好对手戏。保留两人的身份、业务事实、数字、原有承诺和结局。让一次真正的接话改变老板手上的动作，换掉开会腔，保住老板的脾气和小都的分寸。不要编新证据，不替没在场的人答话。先给我完整剧本，不生成视频。');
    return true;
  }
  if(action==='business-rewrite'){
    const id=state.project?.id;
    if(!id||state.view!=='create'||!businessRevisionMarkup(dramaPlan())||pendingScriptSync()||activeProduction())throw new Error('作品正在更新，请保存完成后再试。');
    if(state.chatDrafts[id]?.trim()||$('#simpleChatInput')?.value?.trim()||state.chatQuotes[id]?.length||state.chatReferences[id]?.length||state.chatTargets[id]&&state.chatTargets[id].type!=='script')
      throw new Error('输入框中的草稿、引用或修改对象已保留，请先处理原内容。');
    const duel=state.project.script?.client_duel===true;
    setChatTarget({type:'script'},duel?'请重新打磨整集剧本，保留原人物、业务事实和结局。让强势老板有让人理解的难处，给小都留一件必须靠经办本事才能做成的事。两人各自只说自己能知道的，靠现场反应和实际损益让决定发生变化。给出完整剧本，先不生成视频。':'请重新打磨整集剧本，保留原人物和委托，修正没有依据的推断。交代老板为什么非得今天做决定，小都能替他办什么，哪些事情还没办完。给出完整新对白和后续分镜，先不生成视频。');
    return true;
  }
  if(action==='opening-rewrite'){
    const id=state.project?.id;
    if(!id||state.view!=='create'||!openingRevisionMarkup(dramaPlan())||pendingScriptSync()||activeProduction())throw new Error('请等作品保存完成后再修改。');
    if(state.chatDrafts[id]?.trim()||$('#simpleChatInput')?.value?.trim()||state.chatQuotes[id]?.length||state.chatReferences[id]?.length||state.chatTargets[id]&&state.chatTargets[id].type!=='script')
      throw new Error('输入框有草稿、引用或其他修改对象，已为你保留。请先处理原内容。');
    setChatTarget({type:'script'},'请打磨这个剧本的开场。从一件正发生的生意入戏。让第一次看到这两个人的观众听懂老板找小都办什么，又别让熟人互相背背景。保留原有人物、业务事实和结局，接顺后文，给我完整剧本。');
    return true;
  }
  if(action==='chat-fill'){
    if(state.homeSending)return true;
    const message=String(button?.dataset?.message||'');
    if(state.view==='home'){
      const draft=String(state.homeDraft||'').trim();
      if(draft&&message.trim()!==draft&&!message.startsWith(state.homeDraft+'\n\n')){
        const prior=state.homeDraft;
        if(!await confirmAction('换一个创作方向？','输入框里已经有内容。继续会把文字换成所选方向的示例。','替换草稿'))return true;
        if(state.homeSending||state.view!=='home'||state.homeDraft!==prior)return true;
      }
      state.homeDraft=message;
      if(button.dataset.inspiration||button.dataset.directorMode||button.classList?.contains('creative-skill')){
        state.homeSeriesId=seriesFor(button.dataset.seriesId)?.id||(button.dataset.inspiration||button.dataset.kind!=='短剧'?'':state.homeSeriesId);
        if(state.shootPlan&&state.shootPlan.kind!=='auto'&&state.shootPlan.kind!==button.dataset.kind)state.shootPlan=null;
        state.homeIdeaKind=button.dataset.kind||'';
        state.homeDirectorMode=button.dataset.directorMode||(state.homeSeriesId?'series':button.dataset.kind==='短剧'&&!button.dataset.inspiration?'single':'');
        refreshHomeFragments();
      }
    }else if(state.project){
      const pid=state.project.id,prior=state.chatDrafts[pid]||$('#simpleChatInput')?.value||'';
      if(prior.trim()&&prior.trim()!==message.trim()){
        if(!await confirmAction('替换还没发出去的文字？','输入框里还有内容。换成这条建议后，你可以继续改，点发送才会提交。','替换文字'))return true;
        if(state.view!=='create'||state.project?.id!==pid||state.chatSending||(state.chatDrafts[pid]||$('#simpleChatInput')?.value||'')!==prior)return true;
      }
      state.chatDrafts[pid]=message;
      window.StudioLayout?.panel('chat');
    }
    const field=$('#simpleChatInput');
    if(field){field.value=message;refreshWritingHint();field.focus({preventScroll:true});$('#simpleChatForm')?.scrollIntoView?.({block:'center',behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches?'auto':'smooth'});}
    return true;
  }
  if(action==='inspiration-refresh'){await loadHomeInspiration();return true;}
  if(action==='inspiration-filter'){
    const kind=['all',...Object.values(practicalModes).map(m=>m.label),'口播','情景剧','短剧','小故事','服务介绍'].includes(id)?id:'all';state.creativeInspirationFilter=kind;
    $$('.inspiration-filter').forEach(item=>item.setAttribute('aria-pressed',String(item.dataset.id===kind)));
    $$('.inspiration-card').forEach(item=>{item.hidden=kind!=='all'&&item.dataset.kind!==kind;});
    return true;
  }
  if(action==='chat-add-quote'||action==='chat-add-selection'){const selected=action==='chat-add-quote'?state.chatQuoteMenu:state.chatSelectionQuote;if(selected?.projectId===state.project?.id)addChatQuote(selected.quote);else closeChatQuoteMenu();return true;}
  if(action==='chat-remove-quote'){removeChatQuote(id);return true;}
  if(action==='creative-target'){
    const pid=state.project?.id,type=button?.dataset?.type||'script',prior=state.chatTargets[pid],draft=state.chatDrafts[pid]||'';
    if(prior&&(prior.type!==type||prior.id!==(id||undefined))&&draft.trim()){
      if(!await confirmAction('这段话要改到别处吗？','原来的修改要求还没发送。切换后，输入框里的文字会用来修改新选的内容。','切换修改对象'))return true;
      if(state.view!=='create'||state.project?.id!==pid||state.chatDrafts[pid]!==draft||state.chatTargets[pid]!==prior||state.chatSending)return true;
    }
    setChatTarget({type,...(id?{id}:{})});return true;
  }
  if(action==='creative-clear-target'){delete state.chatTargets[state.project.id];refreshChatFragments();$('#simpleChatInput')?.focus();return true;}
  if(action==='creative-revise'){
    const job=chatJobs().find(item=>item.id===id&&item.kind==='creative'&&item.creative_requires_revision);
    if(!job||!state.project||state.chatSending)return true;
    const projectId=state.project.id,input=$('#simpleChatInput');
    // Restore only the words, never a stale scene, quote or revision.
    if(!String(state.chatDrafts[projectId]||'').trim()&&!String(input?.value||'').trim()){
      state.chatDrafts[projectId]=String(job.options?.user_message||'');
      if(input)input.value=state.chatDrafts[projectId];
    }
    if(state.project.scenes?.length&&job.options?.target?.type==='scene')state.chatResultView='scenes';
    refreshChatFragments();$('#simpleChatInput')?.focus();return true;
  }
  if(action==='creative-remove-reference'){if(state.homeSending)return true;if(state.view==='home')state.homeReferences=state.homeReferences.filter(value=>value!==id);else state.chatReferences[state.project.id]=(state.chatReferences[state.project.id]||[]).filter(value=>value!==id);refreshChatFragments();return true;}
  if(action==='creative-reference'&&state.view==='actors'&&(!state.actorsFromCreate||!state.project)){
    if(!state.homeReferences.includes(id)){
      if(state.homeReferences.length>=4)throw new Error('一次最多带 4 份参考。');
      state.homeReferences=[...state.homeReferences,id];
    }
    await goHome();$('#simpleChatInput')?.focus();return true;
  }
  if(action==='chat-upload'){if(state.view==='actors'&&(!state.actorsFromCreate||!state.project))await goHome();if(!state.homeSending)$('#creativeReferenceInput')?.click();return true;}
  if(action==='creative-reference'){const refs=state.chatReferences[state.project.id]||[];if(!refs.includes(id)){if(refs.length>=4)throw new Error('一次最多带 4 份参考。');state.chatReferences[state.project.id]=[...refs,id];}await openView('create');refreshChatFragments();$('#simpleChatInput')?.focus();return true;}
  if(action==='creative-actor'&&state.view==='actors'&&(!state.actorsFromCreate||!state.project)){
    const person=state.actors.find(a=>a.id===id);
    if(!person)return true;
    if(companySpace())state.homePresenter=id;
    const cue='请让'+actorDisplayName(person)+'（'+person.role+'）出演。';
    const draft=state.homeDraft||'';
    if(!draft.includes(cue)&&draft.length+cue.length+1>2000){toast('请先精简创作要求，再添加人物。');return true;}
    if(!draft.includes(cue))state.homeDraft=draft+(draft?'\n':'')+cue;
    await goHome();$('#simpleChatInput')?.focus();return true;
  }
  if(action==='creative-actor'){await openView('create');setChatTarget({type:'actor',id});return true;}
  if(action==='layout-pane'){window.StudioLayout?.panel(button.dataset.pane,true);return true;}
  if(action==='layout-tools'){window.StudioLayout?.tools(button);return true;}
  if(action==='creative-canvas-toggle'){if(window.StudioLayout?.expand)window.StudioLayout.expand();else{state.chatCanvasExpanded=!state.chatCanvasExpanded;refreshChatFragments();}return true;}
  if(action==='creative-versions'){await showWorkVersions();return true;}
  if(action==='creative-restore'){await restoreWorkVersion(id,button);return true;}
  if(action==='creative-model'){await sendChatMessage('现在使用什么大模型？',{preserveDraft:true,modelInfo:true});return true;}
  if(action==='creative-continue'){delete state.creativeFollowupErrors[id];state.creativeFollowups.add(id);persistCreativeFollowups();await handleCreativeFollowups();return true;}
  if(action==='chat-send'||action==='chat-topic'){
    const pid=state.project?.id;
    if(state.chatReferences[pid]?.length||state.chatQuotes[pid]?.length||state.chatTargets[pid]){
      window.StudioLayout?.panel('chat',true);
      toast('输入框里还有引用或选中的内容，请先发送或移除。');return true;
    }
    if(action==='chat-send'){
      await sendChatMessage(button?.dataset?.message,{preserveDraft:true});return true;
    }
    if(state.chatSending||state.chatUploadBusy||state.simpleBusy||state.jobSubmitBusy||activeProduction()||state.browserExport||pendingScriptSync()){
      toast('请等当前操作结束，再选择新选题。');return true;
    }
  }
  if(action==='chat-toggle-process'){const job=state.jobs.find(item=>item.id===id);if(job){const opened=button.getAttribute('aria-expanded')==='true';state.chatProcessExpanded.set(id,!opened);refreshChatFragments();}return true;}
  if(action==='chat-history'){state.chatShowHistory=!state.chatShowHistory;refreshChatFragments();return true;}
  if(action==='chat-result'){
    state.chatResultView=['video','scenes','script','desk'].includes(id)?id:'script';
    window.StudioLayout?.panel('canvas');
    refreshChatFragments();
    window.StudioLayout?.focusStage(state.chatResultView);window.WorkPlaces?.changed('canvas');
    if(id==='desk'&&isDirectorProject()&&(currentOutput()||currentTimelineReady()))await loadProductionReview();
    return true;
  }
  if(action==='scene-page'){window.StudioLayout?.step(button.dataset.move);return true;}
  if(action==='desk-scene'){jumpDeskScene(id);return true;}
  if(action==='desk-time'){jumpDeskTime(Number(button.dataset.time));return true;}
  if(action==='chat-example')return handleSimpleAction('chat-fill',{dataset:{message:simpleExamples[0]}});
  if(action==='chat-topic'){const selection=window.getSelection?.();if(selection&&!selection.isCollapsed&&String(selection.toString()).trim())return true;const topic=state.topics.find(item=>item.id===id)||chatJobs().flatMap(job=>job.result?.topics||[]).find(item=>item.id===id);if(!topic)return true;await ensureSimpleProject();recordEdit(p=>{p.topic_id=topic.id;p.name=topic.title;p.settings.production_brief=adoptedBrief(p,topic.angle||topic.title);p.settings.editorial_brief=clone(topic.editorial_brief||{});if(!hasDraftContent(p))p.script={...p.script,source_ids:topic.source_ids||[]};});await sendChatMessage('用“'+topic.title+'”这个选题，写一版文案。',{useCurrentBrief:true,preserveDraft:true});return true;}
  if(action==='chat-retry'){const pending=state.chatPending.find(item=>item.id===id);if(pending&&pending.project_id===state.project?.id)await sendChatMessage(pending.message,{retrySnapshot:pending});return true;}
  if(action==='advanced-editor'){state.advancedEditor=false;await openView('create');setChatTarget({type:button?.dataset?.stage==='edit'?'video':'script'});return true;}
  if(action==='simple-editor'){await saveNow();state.advancedEditor=false;renderEditor();return true;}
  if(action==='simple-write'){await simpleWriteScript();return true;}
  if(action==='simple-revise'){const note=button?.dataset?.note||state.simpleFeedback[state.project.id]||$('#simpleFeedback')?.value||'';if(!note.trim())throw new Error('说一句你希望怎么改。');await simpleWriteScript(note);return true;}
  if(action==='simple-retry'){const next=await retryJob(id,{simple:true});if(next?.kind==='creative'){delete state.creativeFollowupErrors[next.id];state.creativeFollowups.add(next.id);persistCreativeFollowups();}return true;}
  if(action==='simple-video'){await simpleGenerateVideo();return true;}
  if(action==='simple-export'){if(!currentTimelineReady())throw new Error('视频画面还未全部就绪。');await startBrowserExport({engine:'frame'});return true;}
  if(action==='simple-example'){await ensureSimpleProject();recordEdit(p=>{p.settings.production_brief=simpleExamples[Number(id)]||'';p.topic_id=null;p.settings.content_type=Number(id)===2?'brand_intro':'business_story';p.format=Number(id)===1?'小故事':'口播';p.settings.casting_mode='auto';},{render:true});$('#simpleBrief')?.focus();return true;}
  if(action==='simple-kind'){const kind=simpleKinds.find(item=>item.id===id);if(!kind)return true;await ensureSimpleProject();recordEdit(p=>{p.format=kind.format;p.settings.content_type=kind.content_type;p.settings.casting_mode='auto';},{render:true});return true;}
  if(action==='simple-topics'){await ensureSimpleProject();const brief=String(state.project.settings?.production_brief||'').trim();await submitJob('topics',{mode:'ai',creator_mode:'simple',business_goal:state.project.settings?.business_goal||'吸引有需要的客户咨询',count:3,...contentOptions(),...directorOptions(),topic_scope:brief?'focused':'broad',...(brief?{angle:brief}:{}),format:state.project.format});return true;}
  if(action==='simple-topic'){const topic=state.topics.find(item=>item.id===id);if(!topic)return true;await ensureSimpleProject();recordEdit(p=>{p.topic_id=topic.id;p.name=topic.title;p.settings.production_brief=adoptedBrief(p,topic.angle||topic.title);p.settings.editorial_brief=clone(topic.editorial_brief||{});if(!hasDraftContent(p))p.script={...p.script,source_ids:topic.source_ids||[]};},{render:true});await simpleWriteScript();return true;}
  return false;
}

function chatJobs(){return currentJobs().filter(job=>['topics','script','video','pipeline','render','discussion','creative'].includes(job.kind)||voicePaddingState(job)).slice().sort((a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||'')));}
function writerActivity(job){
  if(job?.kind!=='script'||!['running','queued'].includes(job.status))return '';
  if(job.server_managed!==true&&state.advanceErrors.has(job.id))return '写稿已暂停';
  // Only the public stage name can stand in for a missing SSE preview.
  const stage=job.live_preview?.activity||job.steps?.[job.step_index]?.message;
  if(typeof stage!=='string')return '';
  return /^正在(?:写人物和故事|试读第一位当事人的台词|换位试读对手戏|调整动机并复演关键一句|复演对方听后的回应|核对前因和人物改口的理由|听哪句不像平常说话，核对人物为什么改口|从观众视角找出最弱的一处对白|匿名对读两版台词|根据上轮发现再改一处|复核最后一次修改|按定稿安排表演和分镜|核对案情和逐镜打磨对白|补齐案件线索和分镜)$/.test(stage)?stage:'';
}
function chatPreview(job){
  const value=job?.live_preview,activity=writerActivity(job);
  if(!value||typeof value!=='object')return activity?{activity}:null;
  const copy=key=>typeof value[key]==='string'?value[key]:'';
  return {phase:copy('phase')||copy('status'),title:copy('title'),body:copy('body'),assistant_note:copy('assistant_note'),activity:activity||copy('activity').slice(0,80)};
}
function chatPresentationSource(job){
  const preview=chatPreview(job)||{},terminal=['completed','failed','cancelled'].includes(job?.status),saved=job?.status==='completed'&&!job.result?.stale,script=saved?job.result?.project_patch?.script:null;
  const body=job.kind==='script'?script?.body||preview.body||'':saved?job.result?.reply||job.result?.body||preview.body||(job.kind==='topics'?'这几个方向可以先试试。选一个，我继续写文案。':''):preview.body||'';
  const scriptBody=job.kind==='script'||job.script_recovery||job.drama_requires_rewrite;
  return {body:scriptBody?publicScriptBody(body,!terminal):String(body),title:String(script?.title||preview.title||''),note:String((saved?job.result?.assistant_note:'')||preview.assistant_note||'').slice(0,160),activity:preview.activity||(job.status==='queued'?'正在等待开始':terminal?'已完成':'正在理解这条需求'),terminal,cards:saved&&job.kind==='topics'?Math.min(3,job.result?.topics?.length||0):0};
}
function chatPresentationPending(job){const entry=state.chatPresentations.get(job?.id);return Boolean(entry&&(entry.body!==entry.targetBody||entry.note!==entry.targetNote||entry.title!==entry.targetTitle||entry.cardsVisible<entry.targetCards));}
function chatPaintVisible(){return state.view==='create'&&!state.advancedEditor&&state.project&&!document.hidden;}
function syncChatPresentation(job,{seed=false,force=false}={}){
  // A length choice always concerns the last checked draft, even if a longer
  // first response is still being painted for this same job ID.
  if(job?.status==='failed'&&(job.script_recovery||job.drama_requires_rewrite)){state.chatPresentations.delete(job.id);return null;}
  if(!job||!['script','creative','discussion','topics'].includes(job.kind))return null;
  const source=chatPresentationSource(job),now=Date.now();let entry=state.chatPresentations.get(job.id);
  if(!entry){
    if(source.terminal&&!force)return null;
    entry={jobId:job.id,projectId:job.project_id,body:seed?source.body:'',note:seed?source.note:'',title:seed?source.title:'',targetBody:'',targetNote:'',targetTitle:'',activity:source.activity,cardsVisible:0,targetCards:0,terminal:false,done:false,lastTick:now,credits:{body:0,note:0,title:0},nextCardAt:0};
    state.chatPresentations.set(job.id,entry);
  }
  if(entry.projectId!==job.project_id)return null;
  // Reconnects and polling can repeat earlier prefixes. Only a verified final
  // result may replace an already received draft with a corrected version.
  for(const [field,key] of [['body','targetBody'],['note','targetNote'],['title','targetTitle']]){
    const incoming=source[field],previous=entry[key];
    if(incoming===previous)continue;
    if(incoming.startsWith(previous)||!previous){entry[key]=incoming;}
    else if(source.terminal&&job.status==='completed'&&incoming){
      entry[key]=incoming;
      if(!incoming.startsWith(entry[field])){const before=Array.from(entry[field]),after=Array.from(incoming);let keep=0;while(keep<before.length&&before[keep]===after[keep])keep++;entry[field]=after.slice(0,keep).join('');}
    }
  }
  entry.activity=source.activity;
  if(source.terminal&&!entry.terminal){entry.terminal=true;entry.deadline=now+2400;entry.nextCardAt=now+120;}
  entry.targetCards=Math.max(entry.targetCards,source.cards);
  if(seed){entry.body=entry.targetBody;entry.note=entry.targetNote;entry.title=entry.targetTitle;entry.cardsVisible=entry.targetCards;entry.lastTick=now;}
  entry.done=entry.terminal&&!chatPresentationPending(job);
  scheduleChatPaint();return entry;
}
function tickChatPresentations(now=Date.now()){
  if(!chatPaintVisible())return false;let changed=false;
  for(const entry of state.chatPresentations.values()){
    if(entry.projectId!==state.project.id)continue;
    const selection=window.getSelection?.(),selectedMessage=(selection?.anchorNode?.nodeType===1?selection.anchorNode:selection?.anchorNode?.parentElement)?.closest?.('[data-chat-source-job]');if(selection&&!selection.isCollapsed&&selectedMessage?.dataset.chatSourceJob===entry.jobId){if(entry.terminal)entry.deadline+=Math.max(0,now-entry.lastTick);entry.lastTick=now;continue;}
    const elapsed=Math.max(0,Math.min(80,now-entry.lastTick));entry.lastTick=now;
    for(const [field,key,base] of [['note','targetNote',85],['title','targetTitle',95],['body','targetBody',65]]){
      if(entry[field]===entry[key]){entry.credits[field]=0;continue;}
      const target=Array.from(entry[key]),shown=Array.from(entry[field]),remaining=target.length-shown.length;
      const rate=entry.terminal?Math.max(base,remaining/Math.max(.2,(entry.deadline-now)/1000)):Math.max(base,remaining/1.8);
      entry.credits[field]+=rate*elapsed/1000;
      const count=Math.min(remaining,Math.floor(entry.credits[field]));
      if(count>0){entry[field]=target.slice(0,shown.length+count).join('');entry.credits[field]-=count;changed=true;}
    }
    if(entry.terminal&&entry.body===entry.targetBody&&entry.note===entry.targetNote&&entry.title===entry.targetTitle&&entry.cardsVisible<entry.targetCards&&now>=entry.nextCardAt){entry.cardsVisible++;entry.nextCardAt=now+140;entry.structureChanged=true;changed=true;}
    const done=entry.terminal&&entry.body===entry.targetBody&&entry.note===entry.targetNote&&entry.title===entry.targetTitle&&entry.cardsVisible===entry.targetCards;
    if(done!==entry.done){entry.done=done;entry.structureChanged=true;changed=true;}
  }
  return changed;
}
function scheduleChatPaint(){
  if(state.chatPaintTimer!==null||!chatPaintVisible())return;
  if(![...state.chatPresentations.values()].some(entry=>entry.projectId===state.project.id&&(entry.body!==entry.targetBody||entry.note!==entry.targetNote||entry.title!==entry.targetTitle||entry.cardsVisible<entry.targetCards)))return;
  state.chatPaintTimer=setTimeout(()=>{state.chatPaintTimer=null;if(!chatPaintVisible())return;if(tickChatPresentations())paintChatPresentations();scheduleChatPaint();},32);
}
function paintChatPresentations(){
  const messages=$('#simpleChatMessages');if(!messages||!chatPaintVisible())return;
  const stick=messages.scrollHeight-messages.scrollTop-messages.clientHeight<90,scroll=messages.scrollTop;let structural=false;
  for(const entry of state.chatPresentations.values()){
    if(entry.projectId!==state.project.id)continue;
    for(const [attr,field] of [['body','body'],['title','title'],['note','note']]){
      for(const node of [messages.querySelector(`[data-chat-${attr}="${entry.jobId}"]`),$(`[data-canvas-chat-${attr}="${entry.jobId}"]`)])if(node){if(node.textContent!==entry[field])node.textContent=entry[field];if(attr==='title')node.hidden=!entry[field];}
    }
    const waiting=messages.querySelector(`[data-chat-process-wait="${entry.jobId}"]`);if(waiting)waiting.hidden=Boolean(entry.note);
    if(entry.structureChanged){entry.structureChanged=false;structural=true;}
  }
  if(structural)refreshChatFragments();
  messages.scrollTop=stick?messages.scrollHeight:scroll;
}
function chatProcessMarkup(job,entry,preview){
  const busy=['queued','running'].includes(job.status),pending=chatPresentationPending(job),note=entry?entry.note:preview?.assistant_note||job.result?.assistant_note||'';
  if(!entry&&!busy&&!note)return '';
  const expanded=state.chatProcessExpanded.has(job.id)?state.chatProcessExpanded.get(job.id):busy||pending;
  const activity=busy?(preview?.activity||entry?.activity||(job.status==='queued'?'正在等待开始':'正在理解这条需求')):pending?'正在显示回复':job.status==='completed'?'已完成':job.status==='cancelled'?'已暂停':'生成暂时中断';
  return `<section class="chat-process${busy||pending?' is-active':''}" data-chat-process="${esc(job.id)}"><button type="button" class="chat-process-toggle" data-action="chat-toggle-process" data-id="${esc(job.id)}" aria-expanded="${expanded}"><span class="chat-process-dot" aria-hidden="true"></span><strong>${job.kind==='script'?'剧本进度':'创作思路'}</strong><span data-chat-activity="${esc(job.id)}">${esc(activity)}</span>${icon('chevron-down')}</button><div class="chat-process-copy" data-chat-process-copy="${esc(job.id)}"${expanded?'':' hidden'}><p data-chat-note="${esc(job.id)}" data-quote-field="assistant_note" aria-live="off">${esc(note)}</p><p class="chat-process-wait" data-chat-process-wait="${esc(job.id)}"${note||writerActivity(job)?' hidden':''}>${busy?'正在接收创作说明…':'这次没有额外的创作说明。'}</p></div></section>`;
}
function chatStreamBodyMarkup(job,entry){return `<div class="chat-stream-answer${!entry.done?' is-streaming':''}" data-chat-response="${esc(job.id)}" aria-live="off"><h3 data-chat-title="${esc(job.id)}"${entry.title?'':' hidden'}>${esc(entry.title)}</h3><div class="chat-stream-copy" data-chat-body="${esc(job.id)}" data-quote-field="body">${esc(entry.body)}</div></div>`;}
function chatBodyMarkup(body,title='',script=true){
  const lines=script?simpleScriptLines({script:{body}}):String(body).split(/[\r\n]+/).filter(Boolean).map(text=>({text}));
  const multi=new Set(lines.map(line=>line.speaker).filter(Boolean)).size>1;
  return `${title?`<h3>${esc(title)}</h3>`:''}<div class="chat-answer-copy" data-quote-field="body">${lines.map(line=>`<p>${multi&&line.speaker?`<span class="simple-speaker">${esc(line.speaker)}：</span>`:''}${esc(line.text)}</p>`).join('')}</div>`;
}
function chatTopicChoices(topics){return `<div class="chat-topic-choices">${(topics||[]).slice(0,3).map(topic=>`<button data-action="chat-topic" data-id="${esc(topic.id)}" data-quote-field="topic" data-quote-topic-id="${esc(topic.id)}"${activeProduction()?' disabled':''}><strong>${esc(topic.title)}</strong><span>${esc(String(topic.editorial_brief?.viewer_question||topic.conflict||'用这个选题写一版').slice(0,90))}</span></button>`).join('')}${topics?.length&&flexibleDrama()?'<span class="writers-fee">'+writersFee+'</span>':''}</div>`;}
function chatAssistantMarkup(job){
  const preview=chatPreview(job),busy=['queued','running'].includes(job.status),failed=job.status==='failed',saved=job.status==='completed'&&!job.result?.stale,progress=clamp(job.progress||0,0,100),entry=syncChatPresentation(job),pending=chatPresentationPending(job),source=chatPresentationSource(job);
  const recovery=jobRecoveryMarkup(job);
  if(recovery&&failedCaseBrief(job))return casePreviewMarkup(job,source.body,source.title)+'<div data-chat-tail="'+esc(job.id)+'">'+recovery+'</div>';
  if(recovery)return `${source.body?chatBodyMarkup(source.body,source.title):''}<div data-chat-tail="${esc(job.id)}">${recovery}</div>`;
  let text='',tail='';
  if(['script','creative','discussion','topics'].includes(job.kind)){
    const stream=entry&&(!entry.done||job.kind!=='script');
    let answer=stream?chatStreamBodyMarkup(job,entry):source.body?chatBodyMarkup(source.body,job.kind==='script'?source.title:'',job.kind==='script'):'';
    // Preserve actor-labelled dialogue in the chat so a quote can still be
    // verified against the exact source. The screenplay uses dramatic roles.
    if(!stream&&answer&&saved&&job.kind==='script'&&job.result?.project_patch?.script?.case_drama)
      answer='<details class="chat-recovery"><summary>查看演员对白</summary>'+answer+'</details>';
    text=chatProcessMarkup(job,entry,preview)+answer;
    if(job.kind==='script'){
      if(busy&&job.server_managed!==true&&state.advanceErrors.has(job.id)){
        tail+='<div class="chat-recovery"><p>当前步骤的连接中断了。可以继续这次写稿。</p><button class="btn small" type="button" data-action="resume-job" data-id="'+esc(job.id)+'">继续写稿</button></div>';
      }else if(busy){
        if(!writerActivity(job))tail+=`<p class="chat-status" role="status">${icon('clock')}${preview?.phase==='validating'?'正在检查并安排画面…':source.body?'正在写文案…':'正在准备这一稿…'}<span>草稿，完成后保存</span></p>`;
      }
      else if(saved&&!pending){
        tail+=`<p class="chat-status is-complete">${icon('check')}这一稿已保存。你可以继续说怎么改。</p>`;
        if(job.id===latestSimpleTask(['script'])?.id&&source.body===publicScriptBody(state.project?.script?.body)){
          tail+=dramaSummaryMarkup()+originalDramaButton(originalDramaForScript(job))+dramaRewriteButton();
        }
      }
      else if(!saved&&source.body)tail+='<p class="chat-status">这部分还没有保存为正式文案。</p>';
    }
    if(job.kind==='creative'){
      const changes=job.result?.changes||[];
      if(saved&&!pending)tail+=originalDramaButton(job);
      if(saved&&changes.length&&!pending)tail+=`<div class="creative-changes">${changes.map(change=>`<span>${icon('check')}${esc(change)}</span>`).join('')}</div>`;
      if(state.creativeFollowupErrors[job.id])tail+=`<div class="chat-recovery"><p>${esc(state.creativeFollowupErrors[job.id])}</p><button class="btn small" data-action="creative-continue" data-id="${esc(job.id)}">继续这次创作</button></div>`;
    }
    if(job.kind==='topics'&&saved)tail+=chatTopicChoices((job.result?.topics||[]).slice(0,entry?entry.cardsVisible:3));
  }else if(job.kind==='render'&&saved){
    text=`<p>视频已保存。先播放看看，满意后就能下载发布。</p><div class="row wrap"><button class="btn small" data-action="watch-render" data-id="${esc(job.id)}">${icon('play')} 播放</button><a class="btn small" href="${esc(safeUrl(job.result?.video_url))}" download>${icon('download')} 下载视频</a>${douyinButton(job,'small primary')}</div>`;
  }else{
    text=busy?`<p role="status">${esc(mediaProgress(job)||'正在准备声音和画面。')}${job.server_managed&&job.kind==='video'&&state.simpleExportJobs.has(job.id)?'。全部就绪后，回到本机工作台自动合成。':''}</p><div class="chat-job-progress"><div class="progress" role="progressbar" aria-label="制作进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}"><span style="width:${progress}%"></span></div><span>${progress}%</span></div>`:saved?'<p>画面已经生成，可以在右侧继续合成或查看视频。</p>':'';
  }
  if(failed||job.status==='cancelled'){
    const recoverDraft=failed&&job.kind==='creative'&&job.saved_rewrite_available===true&&job.project_revision===state.project?.revision;
    const raw=String(job.error||''),revise=!recoverDraft&&job.kind==='creative'&&job.creative_requires_revision===true;
    const restore=job.kind==='script'&&job.restore_original_available===true;
    const cached=restore||!revise&&['script','creative'].includes(job.kind)&&job.text_response_saved===true;
    const sceneProblem=job.options?.target?.type==='scene'&&/不存在|未匹配|顺序已经变化|已经更新|重新选择/.test(raw);
    const message=recoverDraft?'已保留完整改稿。可以直接找回，不覆盖原分镜，也不重复请求模型。':revise
      ?sceneProblem?(state.project?.scenes?.length?'原作品未改动。请重新选择要修改的镜头，再发送需求。':'当前还没有镜头。请先说明选题或文案需求，再安排画面。'):/镜头修改包含不支持|剪辑时长写进/.test(raw)?'模型返回的镜头参数无法应用，原作品未改动。可以保留原需求重新编辑。':'这次创作指令无法执行，原作品未改动。请调整需求后再发送。'
      :restore?'已找到完整短剧原稿，可以按原对白继续安排分镜，不会重复请求模型。'
      :cached?(job.kind==='creative'?'已保留本次创作回复，可以继续处理。':'文案已经收到，可以继续整理，不需要重新写一稿。')
      :/scene_cut/.test(raw)?'上次文案在整理画面时没完成。现在可以重新生成。':failed&&/额度|余额|欠费|配置|连接|密钥|权限|资料|官方|超时|网络|限流/.test(raw)?raw:failed?'这次制作没有完成，已有内容保留。':'已暂停，已有内容保留。';
    const rewrite=job.kind==='script'&&!cached;
    tail+=`<div class="chat-recovery"><p>${esc(message)}</p><button class="btn small" data-action="${revise?'creative-revise':rewrite?'chat-send':'simple-retry'}"${rewrite?' data-message="重新写一稿"':` data-id="${esc(job.id)}"`}>${recoverDraft?'找回完整改稿':revise?'编辑需求':restore?'用原稿继续':cached?'继续整理':rewrite?'重新写一稿':'继续制作'}</button>${raw?`<details><summary>查看原因</summary><p>${esc(raw)}</p></details>`:''}</div>`;
  }
  return text||tail?`${text}<div data-chat-tail="${esc(job.id)}">${tail}</div>`:'<p>这次制作记录已保存。</p>';
}
function chatMessagesMarkup(){
  const all=chatJobs(),jobs=state.chatShowHistory?all:all.slice(-5),pending=state.chatPending.filter(item=>item.project_id===state.project?.id);
  let html=all.length>5?`<button data-chat-message-key="history-toggle" class="chat-history-toggle text-btn" data-action="chat-history">${state.chatShowHistory?'收起较早对话':`查看较早记录 · ${all.length-5}`}</button>`:'';
  if(!jobs.length){
    const film=currentOutput();
    if(film?.kind==='reference'&&currentFinalMatches(state.project,film)){
      html+='<div class="chat-message assistant" data-chat-message-key="film-'+esc(film.id)+'"><span class="chat-avatar"><img src="/brand/logo.webp" alt="小都"></span>'+
        '<div class="chat-bubble"><p>成片已经做好了。点「成片」就能看，播放和下载都不会重新计费。</p>'+
        '<div class="chat-welcome-actions"><button type="button" data-action="chat-result" data-id="video">看成片</button>'+
        '<a class="btn small" href="'+esc(safeUrl(film.result.video_url))+'" download="'+esc(film.result.name)+'">下载 MP4</a></div></div></div>';
    }else{
    const hasDraft=simpleScriptLines().length>0;html+=`<div class="chat-message assistant" data-chat-message-key="welcome"><span class="chat-avatar"><img src="/brand/logo.webp" alt="小都"></span><div class="chat-bubble"><p>${hasDraft?'想改哪句，直接告诉我。我默认用大白话写。满意后说“按这版生成视频”。':'想拍什么，直接跟我说。我用大白话给你写，没想好也能先帮你想选题。'}</p>${!hasDraft?`<div class="chat-welcome-actions"><button data-action="chat-send" data-message="围绕这条视频的主题，帮我想 3 个大家常遇到的问题当选题，用大白话说。">帮我想选题</button><button data-action="chat-send" data-message="介绍我们的财税代理和工商代办服务，让有需要的小老板愿意来咨询。">介绍我的服务</button></div>`:''}</div></div>`;}
  }
  html+=jobs.map(job=>`${job.options?.user_message?`<div class="chat-message user" data-chat-message-key="user-${esc(job.id)}" data-chat-source-job="${esc(job.id)}" data-chat-source-role="user"><div class="chat-bubble">${chatQuotedPassagesMarkup(job.options?.quotes)}<p data-quote-field="user_message">${esc(job.options.user_message)}</p></div><span class="chat-user-avatar">你</span></div>`:''}<div class="chat-message assistant" data-chat-job="${esc(job.id)}" data-chat-message-key="assistant-${esc(job.id)}" data-chat-source-job="${esc(job.id)}" data-chat-source-role="assistant"><span class="chat-avatar"><img src="/brand/logo.webp" alt="小都"></span><div class="chat-bubble">${chatAssistantMarkup(job)}</div></div>`).join('');
  html+=pending.map(item=>`${item.message?`<div class="chat-message user" data-chat-message-key="pending-user-${esc(item.id)}"><div class="chat-bubble">${chatQuotedPassagesMarkup(item.quotes)}<p>${esc(item.message)}</p></div><span class="chat-user-avatar">你</span></div>`:''}<div class="chat-message assistant" data-chat-message-key="pending-assistant-${esc(item.id)}"><span class="chat-avatar"><img src="/brand/logo.webp" alt="小都"></span><div class="chat-bubble">${item.status==='failed'?`<p>${esc(item.error||'消息暂时没有发送成功，重试时会保留这次请求。')}</p><button class="btn small" data-action="chat-retry" data-id="${esc(item.id)}">重新发送</button>`:item.reply?`<p>${esc(item.reply)}</p>`:'<p class="chat-status" role="status">正在提交你的需求…</p>'}</div></div>`).join('');
  if(state.browserExport?.project_id===state.project?.id)html+=`<div class="chat-message assistant" data-chat-message-key="browser-export"><span class="chat-avatar"><img src="/brand/logo.webp" alt="小都"></span><div class="chat-bubble"><p id="browserExportMessage">${esc(state.browserExport.message||'正在合成视频…')}</p><div class="chat-job-progress"><div id="browserExportProgress" class="progress" role="progressbar" aria-label="视频合成进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(state.browserExport.progress||0)}"><span style="width:${state.browserExport.progress||0}%"></span></div><span id="browserExportPercent">${Math.round(state.browserExport.progress||0)}%</span></div><p class="hint">保持页面打开，完成后就能播放和下载。</p></div></div>`;
  return html;
}
function pendingScriptSync(){
  const revision=Number(state.project?.revision);
  return currentJobs().filter(job=>['script','creative'].includes(job.kind)&&job.status==='completed'&&!job.result?.stale&&chatPreview(job)?.phase!=='stale'&&Number.isInteger(Number(job.result?.output_revision))&&Number(job.result.output_revision)>revision).sort((a,b)=>Number(b.result.output_revision)-Number(a.result.output_revision))[0]||null;
}
function creativeHasSession(){return Boolean(simpleScriptLines().length||chatJobs().length||state.chatPending.some(item=>item.project_id===state.project?.id)||currentOutput());}
function creativeActorPortrait(a,p=state.project){const snapshot=p?.settings?.actor_visual_snapshots?.[a?.id],reference=asset(snapshot?.portrait_asset_id);return safeUrl(reference?.kind==='image'?reference.url:a?.preview_url||a?.portrait_url);}
function creativeProjectImage(p=state.project){const first=(p?.scenes||[]).map(s=>asset(s.asset_id)).find(a=>a?.kind==='image'),host=state.actors.find(a=>a.id==='xiaodu')||state.actors[0];return first?.url?safeUrl(first.url):creativeActorPortrait(host,p);}
function creativeTargetLabel(target=state.chatTargets[state.project?.id]){if(!target)return '';if(target.type==='scene'){const i=state.project.scenes.findIndex(s=>s.id===target.id);return i<0?'已选画面':`第 ${i+1} 个镜头`;}if(target.type==='actor')return actor(target.id)?.name||'所选人物';if(target.type==='version')return '已选历史版本';return target.type==='video'?'当前成片':'当前文案';}
function chatQuoteLabel(quote){return quote.source_role==='user'?'我的消息':quote.source_field==='assistant_note'?'创作思路':quote.source_field==='topic'?'选题内容':'小都的回复';}
function chatQuotedPassagesMarkup(quotes){return Array.isArray(quotes)&&quotes.length?`<div class="chat-quoted-passages" aria-label="本条消息的引用">${quotes.map(quote=>`<blockquote><span>${icon('quote')}${esc(chatQuoteLabel(quote))}</span><p>${esc(quote.text)}</p></blockquote>`).join('')}</div>`:'';}
function chatQuoteChipsMarkup(){const quotes=state.view==='create'?state.chatQuotes[state.project?.id]||[]:[];return quotes.length?`<div class="composer-quotes" aria-label="即将发送的文字引用">${quotes.map(quote=>`<div class="composer-quote" data-quote-id="${esc(quote.id)}"><div><span>${icon('quote')}引用 · ${esc(chatQuoteLabel(quote))}</span><p>${esc(quote.text)}</p></div><button type="button" class="icon-btn" data-action="chat-remove-quote" data-id="${esc(quote.id)}" aria-label="移除引用：${esc(quote.text.slice(0,30))}">${icon('close')}</button></div>`).join('')}</div>`:'';}
function chatAttachmentsMarkup(){const target=state.view==='home'?null:state.chatTargets[state.project?.id],refs=state.view==='home'?state.homeReferences:state.chatReferences[state.project?.id]||[];return `${chatQuoteChipsMarkup()}${target?`<span class="composer-target">${icon(target.type==='actor'?'users':target.type==='scene'?'video':'script')}<span>${esc(creativeTargetLabel(target))}</span><button type="button" class="icon-btn" data-action="creative-clear-target" aria-label="取消修改目标">${icon('close')}</button></span>`:''}${refs.map(id=>{const a=asset(id);return a?`<span class="composer-reference" title="${esc(a.name)}">${a.kind==='image'?`<img src="${esc(safeUrl(a.url))}" alt="">`:icon(a.kind==='audio'?'audio':'video')}<span>${esc(a.name)}</span><button class="icon-btn" type="button" data-action="creative-remove-reference" data-id="${esc(id)}" aria-label="移除参考${esc(a.name)}">${icon('close')}</button></span>`:'';}).join('')}${state.chatUploadBusy?'<span class="composer-upload-status" role="status">正在上传参考…</span>':''}`;}
function setChatTarget(target,message=''){
  const p=state.project;if(!p)return;const selected={...target,project_revision:Number(p.revision)};
  if(target.type==='scene'){const index=p.scenes.findIndex(scene=>scene.id===target.id);if(index<0)throw new Error('这个镜头已变化，请重新选择。');selected.scene_index=index+1;}
  const input=$('#simpleChatInput'),prior=state.chatDrafts[p.id]||input?.value||'';
  window.StudioLayout?.panel('chat');
  if(message&&prior.trim()&&prior.trim()!==message.trim()){
    toast('输入框里还有没发的文字，已为你保留。');input?.focus();return;
  }
  state.chatTargets[p.id]=selected;if(message){state.chatDrafts[p.id]=message;if(input)input.value=message;}refreshChatFragments();input?.focus();
}
function quoteFieldRoot(node){return (node?.nodeType===1?node:node?.parentElement)?.closest?.('[data-quote-field]')||null;}
function collectChatSelectionQuote(selection=window.getSelection?.()){
  if(state.view!=='create'||!state.project||!selection||selection.isCollapsed||!selection.rangeCount)return null;
  const range=selection.getRangeAt(0),root=quoteFieldRoot(range.startContainer),end=quoteFieldRoot(range.endContainer);
  if(!root||root!==end)return null;
  const message=root.closest('[data-chat-source-job]'),job=state.jobs.find(item=>item.id===message?.dataset.chatSourceJob&&item.project_id===state.project.id&&item.status==='completed');
  if(!job||!['user','assistant'].includes(message.dataset.chatSourceRole))return null;
  const text=String(selection.toString()).trim();if(!text)return null;
  if(Array.from(text).length>1000)throw new Error('一次请选择 1000 字以内，长内容可以分段引用。');
  const field=root.dataset.quoteField;if(!['body','assistant_note','user_message','topic'].includes(field))return null;
  return {id:uid('quote'),text,source_job_id:job.id,source_role:message.dataset.chatSourceRole,source_field:field,...(root.dataset.quoteTopicId?{source_topic_id:root.dataset.quoteTopicId}:{}),project_revision:Number(job.result?.output_revision??job.project_revision??state.project.revision)};
}
function addChatQuote(value){
  const p=state.project;if(state.view!=='create'||!p||!value)return null;
  const job=state.jobs.find(item=>item.id===value.source_job_id&&item.project_id===p.id&&item.status==='completed');if(!job)throw new Error('这条引用不属于当前对话，或回复还没有完成。');
  const text=String(value.text||'').trim();if(!text||Array.from(text).length>1000)throw new Error('请选择 1–1000 字的原文。');
  const quotes=state.chatQuotes[p.id]||[],same=quotes.find(quote=>quote.source_job_id===value.source_job_id&&quote.source_role===value.source_role&&quote.source_field===value.source_field&&quote.source_topic_id===value.source_topic_id&&quote.text===text);if(same){closeChatQuoteMenu();return same;}
  if(quotes.length>=3)throw new Error('一次可以引用 3 段，移除一段后再添加。');
  const quote={id:typeof value.id==='string'?value.id:uid('quote'),text,source_job_id:job.id,source_role:value.source_role,source_field:value.source_field,...(value.source_topic_id?{source_topic_id:value.source_topic_id}:{}),project_revision:Number(value.project_revision)};
  window.StudioLayout?.panel('chat');
  state.chatQuotes[p.id]=[...quotes,quote];closeChatQuoteMenu();state.chatSelectionQuote=null;const shortcut=$('#chatSelectionAction');if(shortcut)shortcut.hidden=true;window.getSelection?.()?.removeAllRanges?.();refreshChatControls();$('#simpleChatInput')?.focus();return quote;
}
function removeChatQuote(id){const projectId=state.project?.id;if(!projectId)return;state.chatQuotes[projectId]=(state.chatQuotes[projectId]||[]).filter(quote=>quote.id!==id);refreshChatControls();}
function closeChatQuoteMenu(){state.chatQuoteMenu=null;const menu=$('#chatQuoteMenu');if(menu)menu.hidden=true;}
function openChatQuoteMenu({x,y,anchor}={}){
  const quote=collectChatSelectionQuote();if(!quote)return false;
  closeHistoryMenu({focus:false});closeChatQuoteMenu();const menu=$('#chatQuoteMenu');if(!menu)return false;
  state.chatQuoteMenu={projectId:state.project.id,quote};menu.innerHTML=`<span class="conversation-menu-title">已选 ${Array.from(quote.text).length} 字</span><button type="button" role="menuitem" data-action="chat-add-quote">${icon('quote')}<span>添加引用</span></button>`;menu.hidden=false;
  const rect=anchor?.getBoundingClientRect?.()||window.getSelection?.()?.getRangeAt?.(0)?.getBoundingClientRect?.(),width=window.innerWidth||1280,height=window.innerHeight||900,measured=menu.getBoundingClientRect?.()||{width:216,height:92};
  menu.style.left=`${clamp(Number.isFinite(x)?x:rect?.left||20,8,Math.max(8,width-(measured.width||216)-8))}px`;menu.style.top=`${clamp(Number.isFinite(y)?y:rect?.bottom||80,8,Math.max(8,height-(measured.height||92)-8))}px`;menu.querySelector('button')?.focus();return true;
}
function updateChatSelectionAction(){
  const button=$('#chatSelectionAction');if(!button)return;let quote=null;try{quote=collectChatSelectionQuote();}catch{}
  if(!quote||state.chatQuoteMenu){button.hidden=true;if(!state.chatQuoteMenu)state.chatSelectionQuote=null;return;}
  const range=window.getSelection?.()?.getRangeAt?.(0),rect=range?.getBoundingClientRect?.();if(!rect)return;
  state.chatSelectionQuote={projectId:state.project.id,quote};button.hidden=false;button.style.left=`${clamp(rect.left,8,Math.max(8,(window.innerWidth||1280)-128))}px`;button.style.top=`${clamp(rect.top-42,8,Math.max(8,(window.innerHeight||900)-44))}px`;
}
function handleChatQuoteKey(e){
  if(state.chatQuoteMenu&&(e.key==='Escape'||e.key==='Tab')){if(e.key==='Escape')e.preventDefault();closeChatQuoteMenu();$('#simpleChatInput')?.focus();return true;}
  if(e.key==='ContextMenu'||e.key==='F10'&&e.shiftKey){try{if(openChatQuoteMenu()){e.preventDefault();return true;}}catch(error){toast(error.message,'error');}}
  return false;
}
function sceneForScriptLine(line,index,lines){
  const text=String(line.text||'').trim(),matches=scene=>String(scene.text||'').trim()===text&&(!line.speaker||actor(scene.actor_id)?.name===line.speaker||scene.actor_id===line.speaker),candidates=(state.project.scenes||[]).filter(matches);
  if(candidates.length===1)return candidates[0];
  const spoken=(state.project.scenes||[]).filter(scene=>String(scene.text||'').trim());
  if(spoken.length===lines.length&&spoken.every((scene,i)=>String(scene.text||'').trim()===String(lines[i].text||'').trim()&&(!lines[i].speaker||actor(scene.actor_id)?.name===lines[i].speaker||scene.actor_id===lines[i].speaker)))return spoken[index];
  return null;
}
function creativeSceneMarkup(){const p=state.project,scenes=p.scenes||[],target=state.chatTargets[p.id],busy=activeProduction();if(!scenes.length)return `<div class="chat-result-empty">${icon('video')}<h3>画面会和文案一起准备</h3><p>有了内容之后，我会安排人物、动作和镜头。</p></div>`;return `<div class="creative-scene-heading"><p>想改哪一个镜头，选中后直接说。</p><span>${scenes.length} 个镜头</span></div><div class="creative-scene-grid">${scenes.map((s,i)=>{const media=sceneMedia(s),cast=(s.visible_actor_ids||s.direction?.visible_actor_ids||[s.actor_id]).map(id=>actor(id)).filter(Boolean),video=media?.kind==='video'||media?.mime?.startsWith('video/'),url=safeUrl(media?.url),title=String(sceneCastName(state.actors.find(a=>a.id===s.actor_id))||s.title||`镜头 ${i+1}`).slice(0,42);return `<article class="creative-scene-card${target?.type==='scene'&&target.id===s.id?' selected':''}" data-creative-scene="${esc(s.id)}"><div class="creative-scene-preview">${url&&video?`<video controls playsinline preload="metadata" data-player-key="scene_${esc(s.id)}" src="${esc(url)}" aria-label="第 ${i+1} 个镜头预览"></video>`:url?`<img src="${esc(url)}" alt="第 ${i+1} 个镜头参考">`:`<div class="scene-cast-preview">${cast.slice(0,3).map(a=>`<img src="${esc(creativeActorPortrait(a))}" alt="${esc(a.name)}参考">`).join('')}</div>`}<span class="scene-card-number">${String(i+1).padStart(2,'0')}</span><span class="scene-card-time">${Number(s.duration||0).toFixed(1)}s</span>${!video?'<span class="scene-card-reference">人物参考 · 尚未生成画面</span>':''}</div><div class="creative-scene-copy"><div class="row spread wrap"><h3>${esc(title)}</h3>${cast.length>1?`<span class="scene-cast-names">同框 · ${cast.filter(a=>a.id!==s.actor_id).map(a=>esc(caseRole(a.id)||actorDisplayName(a))).join(' · ')}</span>`:''}${s.media_stale?'<span class="pill">待更新</span>':''}</div><p>${esc(s.text||s.direction?.action||'无台词镜头')}</p>${scenePerformanceMarkup(s)}${actingSceneButton(s)}<button class="btn small" data-action="creative-target" data-type="scene" data-id="${esc(s.id)}"${busy?' disabled':''}>${icon('edit')} 修改这个镜头</button></div></article>`;}).join('')}</div>`;}
function businessRevisionMarkup(plan){
  if(!plan||state.dirty)return '';
  const findings=state.project?.workflow?.quality?.findings||[];
  const issue=findings.find(f=>f.code==='CRAFT_CLIENT_DUEL')||findings.find(f=>f.code==='CRAFT_BUSINESS_DEPENDENCY')||findings.find(f=>f.code==='CRAFT_HANDOFF');
  if(!issue&&!state.project?.script?.dialogue_unchanged)return '';
  return '<div class="notice warn"><strong>'+esc(issue?.message||'对白与初稿相同')+'</strong><p>'+esc(issue?.suggestion||'想继续打磨，可以补足老板改主意的原因，演出小都实际办成的事。')+'</p><button class="btn small" type="button" data-action="business-rewrite">填入改稿建议</button></div>';
}
function openingRevisionMarkup(plan){
  if(!plan||state.dirty||!state.project?.workflow?.quality?.findings?.some(f=>f.code==='CRAFT_OPENING_CONTEXT'))return '';
  return '<div class="notice warn"><strong>开场可能缺一句前因</strong><p>只听开头，能听懂老板遇到了什么事、来找谁帮什么忙吗？</p><button class="btn small" type="button" data-action="opening-rewrite">填入修改建议</button></div>';
}
// A price spoken without a currency marker can sound like a stock count.
// Surface both readings. Never normalize the user's figures or rewrite a shot.
function spokenPriceHints(lines){
  const result=[];
  for(const [i,{text}] of lines.entries()){
    if(!/标价|单价|售价|进货|成本|零售|卖价|卖到|一口价|每[只个件套台箱袋瓶盒双斤]|卖[十百一二三四五六七八九]/u.test(text))continue;
    const price=/(?:^|[，、。；：\s]|零售|标价|一口价|售价|单价|卖价|卖到|卖)([一二两三四五六七八九十百千]{0,5}[十百千])一([只个件套台箱袋瓶盒双斤])(?=$|[，。、；！？\s])/u.exec(text);
    if(!price)continue;
    const [,n,unit]=price;
    result.push('<button type="button" data-action="jump-turn" data-id="'+(i+1)+'">第 '+(i+1)+' 句 · “'+n+'一'+unit+'”听起来也像数量。若是单价，可以说“一'+unit+'卖'+n+'”。</button>');
  }
  return result.length?'<aside class="price-hints" aria-label="试读提醒">'+result.join('')+'</aside>':'';
}
function readingControls(p,entry,reviewed,lines){
  const book=reviewed&&writersRoom(p)?screenplayReading(p):null,decision=book?.decision;
  const marks=decision?.entries.map((item,i)=>({...item,i})).filter(item=>item.row)
    .sort((a,b)=>a.row.number-b.row.number).map(({label,row,i})=>{
      const role=['委托','转折',label.includes('追问')?'小都追问':label.includes('打算')?'下一步':'小都出手','决定'][i];
      return '<button type="button" data-action="jump-turn" data-id="'+row.number+'" title="'+esc(label)+'"><span>'+String(row.number).padStart(2,'0')+'</span>'+role+'</button>';
    }).join('');
  const modes=[['dialogue','台词'],['acting','表演']].map(([key,label])=>
    '<button type="button" data-action="read-mode" data-id="'+key+'" aria-pressed="'+(state.readMode===key)+'">'+label+'</button>').join('');
  return '<div class="script-reader"><div class="read-switch" role="group" aria-label="读稿方式">'+modes+'</div>'+
    (book?.speakers.length===2?'<button type="button" class="btn small" data-action="rehearse-open" data-page="rehearse" aria-haspopup="dialog">走戏</button>':'')+
    (decision?'<button type="button" class="btn small" data-action="decision-open" data-page="decision" aria-haspopup="dialog">看经营判断</button>':'')+entry+'</div>'+
    (marks?'<nav class="turn-rail" aria-label="关键台词">'+marks+'</nav>':'')+spokenPriceHints(lines);
}
function currentLesson(p=state.project){
  const s=p?.script,g=s?.practical;
  if(!s||p.settings?.script_needs_rewrite||p.settings?.content_type!=='practical_guide'||!Array.isArray(g?.steps)||!g.steps.length)return null;
  if(g.steps.map(x=>s.casting?.actor_ids?.[0]+'：'+x?.say).join('\n')!==s.body)return null;
  if(p.scenes?.length&&(p.scenes.length!==g.steps.length||p.scenes.some((row,i)=>row.text!==g.steps[i].say)))return null;
  return g;
}
function lessonTools(){
  const g=currentLesson();
  if(!g)return state.project?.settings?.content_type==='practical_guide'?'<button type="button" class="btn" data-action="practical-sync">按当前口播重编图文</button>':'';
  return '<div class="lesson-tools"><button type="button" class="btn primary" data-action="practical-preview">'+icon('book')+' 查看图文 · '+g.steps.length+' 步</button><button type="button" class="btn" data-action="practical-pictures">'+icon('download')+' 下载图文包</button></div>';
}
function lessonReferences(view){
  const verified=state.knowledge.filter(k=>k.status==='verified');
  const checks=verified.map(k=>'<label class="check-item"><input type="checkbox" name="lessonSource" value="'+esc(k.id)+'"'+(state.project.script.source_ids?.includes(k.id)?' checked':'')+'>'+esc(k.title)+'</label>').join('');
  const options=view.refs.filter(s=>/\.gov\.cn\//.test(s.url)).map(s=>'<option value="'+esc(s.url)+'">'+esc(s.title)+'</option>').join('');
  return '<details class="lesson-sources"'+(view.caution?' open':'')+'><summary>关联已核验的资料</summary>'+
    (checks?checks+'<button type="button" class="btn small" data-action="practical-link">更新引用</button>':'')+
    '<details><summary>添加政府原文</summary><form id="lessonSourceForm" class="stack">'+
    '<label>来源<select name="url">'+options+'<option value="">另填政府原文</option></select></label>'+
    '<input type="url" name="custom" placeholder="其他政府官网 HTTPS 原文地址" aria-label="其他政府原文地址">'+
    '<input name="title" maxlength="300" placeholder="文件名称或条款" required aria-label="文件名称或条款">'+
    '<input name="region" maxlength="60" placeholder="适用地区" required aria-label="适用地区">'+
    '<textarea name="content" rows="3" maxlength="8000" required placeholder="填入支持这份讲解的原文和适用条件" aria-label="依据原文"></textarea>'+
    '<label><input type="checkbox" required> 我已阅读原文，核对过适用地区、主体和有效期</label>'+
    '<button class="btn" type="submit">加入资料并引用</button></form></details></details>';
}
async function saveLessonLinks(ids){
  if(!currentLesson()||!canEditCurrent())throw Error('作品状态已变化，请重新打开图文。');
  recordEdit(p=>{p.script.source_ids=[...new Set(ids)];});
  await saveNow();if(state.conflict||state.dirty)throw Error('引用尚未保存，请检查作品版本。');
  await closeDialog(true);refreshChatFragments();toast('本稿引用已更新。');
}
async function addLessonSource(fd){
  const projectId=state.project?.id;
  if(!currentLesson()||!canEditCurrent())throw Error('请回到可编辑的当前稿件。');
  const url=new URL(String(fd.get('custom')||fd.get('url')));
  if(url.protocol!=='https:'||url.username||url.password||url.port||!/(?:^|\.)gov\.cn$/.test(url.hostname))throw Error('请填写政府官网 HTTPS 原文地址。');
  const data={url:url.href,status:'verified',title:fd.get('title'),content:fd.get('content'),region:fd.get('region')};
  const item=await api('/knowledge',{method:'POST',data});
  if(state.project?.id!==projectId)return;
  state.knowledge.unshift(item);
  await saveLessonLinks([...(state.project.script.source_ids||[]),item.id]);
}
async function lessonAction(action,button){
  if(action==='practical-sync'){
    if(!providerReady('llm'))throw Error('请先连接创作模型。');
    setChatTarget({type:'script'},'按当前口播重编实用图文，保留已修改的事实，逐步对应讲解、做法和验收。');
    return;
  }
  if(action==='practical-link')return saveLessonLinks($$('#lessonSources input[name="lessonSource"]:checked').map(x=>x.value));
  if(!currentLesson())throw Error('口播有变化，请先同步改写图文。');
  const project=state.project,snapshot=JSON.stringify(project.script);
  const mod=await import('./practical-cards.js');
  if(project.id!==state.project?.id||snapshot!==JSON.stringify(state.project.script))throw Error('稿件已变化，请重新打开图文。');
  const view=mod.reader(project.script,state.knowledge);
  if(action==='practical-preview'){
    showDialog(view.label,view.html+'<div id="lessonSources">'+(canEditCurrent()?lessonReferences(view):'')+'</div>',
      '<button class="btn" data-action="practical-page">下载网页版</button><button class="btn primary" data-action="practical-pictures">下载图文包</button>',{width:750,iconName:'book'});
    return;
  }
  if(button.disabled)return;
  button.disabled=true;
  try{
    const pack=action==='practical-pictures';
    const file=pack?await mod.picturePackage(view):new Blob([mod.documentHTML(view)],{type:'text/html;charset=utf-8'});
    if(state.project?.id!==project.id||snapshot!==JSON.stringify(state.project.script))throw Error('稿件已变化，请重新导出图文。');
    const url=URL.createObjectURL(file),a=document.createElement('a');
    a.href=url;a.download=view.title.replace(/[\\/:*?"<>|]/g,'_')+(pack?'.zip':'.html');a.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }finally{button.disabled=false;}
}
function creativeScriptMarkup(body,title,plan=null,current=Boolean(plan)){
  const reviewed=current&&!!writersRoom();
  const spoken=simpleScriptLines({script:{body}});
  const {lines,offset,merged}=reviewed?authoredReading(state.project,spoken):{lines:spoken,offset:0};
  const multi=new Set(lines.map(line=>line.speaker).filter(Boolean)).size>1;
  const entry=current?screenplayEntry(state.project):'',heading=title?`<h3>${esc(title)}</h3>`:'';
  const track=current&&window.EditorDesk&&readyToRead(state.project)&&state.project.scenes?.length?
    window.EditorDesk.track(lines,esc,toolContext(state.project),icon):'';
  return `${track}${entry?`<div class="screenplay-heading">${heading}</div>${readingControls(state.project,entry,reviewed,lines)}`:heading}${current?lessonTools():''}${dramaSummaryMarkup(plan)}${reviewed?writersReviewMarkup():''}${openingRevisionMarkup(plan)||businessRevisionMarkup(plan)}<div class="chat-answer-copy"${entry?` data-reading="${state.readMode}"`:''}>${lines.map((line,index)=>{
    const shot=line.firstShot===undefined?index:line.firstShot+offset;
    const row=line.firstShot===line.lastShot?sceneForScriptLine(line,shot,spoken):null;
    const note=merged&&line.firstShot===undefined?'':dramaStageMarkup(plan,row,line.firstShot??index,reviewed);
    const speaker=current&&caseRole(row?.actor_id)||(line.speaker==='店主'&&row?.actor_id==='owner'&&/厂里|厂子|工厂|印刷厂|咱厂/.test(body)?'老板':line.speaker);
    const cue=entry&&row&&!needsScriptRewrite()?shotCue(row):'';
    return `${note}<div class="creative-copy-paragraph${cue?' has-cue':''}"${current?' data-reading-row="'+(index+1)+'"':''}${entry?` tabindex="-1" data-turn="${index+1}" data-speaker="${['小都','xiaodu'].includes(line.speaker)?'consultant':'client'}"`:''}>${cue}<p>${multi&&line.speaker?`<span class="simple-speaker">${esc(speaker)}：</span>`:''}${esc(line.text)}</p><button class="paragraph-edit" data-action="creative-target" data-type="${row?'scene':'script'}"${row?` data-id="${esc(row.id)}"`:' disabled title="这段没有唯一对应的镜头，请在画面中选择要修改的镜头。"'} aria-label="修改第 ${index+1} 段">${icon('edit')}<span>修改这段</span></button></div>`;
  }).join('')}</div>`;
}
function versionRows(p,query='',named=false){
  const words=workSearchTerms(query);
  return (state.versions||[]).filter(v=>v.project_id===p?.id&&(!named||!v.automatic)&&
    (!words.length||workMatches(words,workSearchText([v.label,'第'+v.project_revision+'稿','v'+v.project_revision,v.snapshot?.script?.title,v.snapshot?.script?.body].join(' ')))))
    .sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||''))||Number(b.project_revision)-Number(a.project_revision));
}
function versionList(p,query='',named=false){
  const rows=versionRows(p,query,named);
  if(!rows.length)return (query||named)?'<p class="hint">没有匹配的版本。换个词或取消筛选试试。</p>':'<p class="hint">还没有存档。点击「存一版」保留当前稿。</p>';
  return '<small class="hint">共 '+rows.length+' 版 · 当前第 '+Number(p.revision)+' 稿</small>'+rows.map(v=>{
    const label=v.label||'第 '+v.project_revision+' 稿';
    return '<div><span><strong>'+esc(label)+'</strong><small>'+esc(fmtDate(v.created_at))+' · '+(v.automatic?'自动':'手动')+
      ' · '+(v.snapshot?.scenes?.length||0)+' 镜</small></span><button class="btn small" data-action="compare-scripts" '+toolContext(p)+
      ' data-version-id="'+esc(v.id)+'">对照</button><button class="btn small" data-action="creative-restore" '+toolContext(p)+
      ' data-id="'+esc(v.id)+'">恢复这一版</button></div>';
  }).join('');
}
function creativeVersionsMarkup(){
  const p=state.project;
  return cutRoomActions(p)+'<div class="version-find"><input id="versionFind" type="search" maxlength="100" autocomplete="off" placeholder="搜版本名、稿号或台词" aria-label="搜索历史版本"><label><input id="versionNamed" type="checkbox">手动存档</label></div>'+
    '<small id="versionNote" class="hint" role="status">正在核对存档…</small><div class="creative-version-list">'+versionList(p)+'</div>';
}
async function showWorkVersions(){
  const p=state.project,epoch=state.dataEpoch;
  if(!p||state.browserExport)return;
  showDialog('版本记录',creativeVersionsMarkup(),'<button class="btn" data-action="close-dialog">返回创作</button>',{view:'creative-versions',iconName:'history',width:620});
  const input=$('#versionFind'),named=$('#versionNamed'),list=$('.creative-version-list'),note=$('#versionNote');
  const current=()=>state.project?.id===p.id&&state.dataEpoch===epoch&&state.dialogView==='creative-versions'&&$('#versionFind')===input;
  const apply=e=>{if(!e?.isComposing&&current())list.innerHTML=versionList(p,input.value,named.checked);};
  input.oninput=apply;input.oncompositionend=apply;named.onchange=apply;
  try{
    const versions=await api('/projects/'+encodeURIComponent(p.id)+'/versions');
    if(!current())return;
    if(!Array.isArray(versions))throw Error('版本记录格式有误');
    state.versions=versions.filter(v=>v.project_id===p.id);note.hidden=true;apply();
  }catch{
    if(current())note.textContent='没能刷新，以下只显示本页已载入的记录。请稍后重开。';
  }
}
async function restoreWorkVersion(id,button){
  const p=state.project,epoch=state.dataEpoch;
  const v=(state.versions||[]).find(v=>v.id===id&&v.project_id===p?.id);
  const ready=()=>v&&state.view==='create'&&state.dialogView==='creative-versions'&&canEditCurrent()&&
    !state.chatSending&&!state.chatUploadBusy&&!state.jobSubmitBusy&&!state.dirty&&!state.conflict&&!state.saving&&
    state.dataEpoch===epoch&&p.id===button.dataset.projectId&&p.id===state.project?.id&&Number(state.project.revision)===Number(button.dataset.revision);
  const unsent=()=>state.chatQuotes[p.id]?.length||state.chatReferences[p.id]?.length||state.chatTargets[p.id]||state.chatDrafts[p.id]?.trim();
  if(!ready())throw Error('当前稿有变化或正在处理，请等保存完成再打开版本记录。');
  if(unsent())throw Error('输入框里有没发的内容，请先处理后再恢复版本。');
  if(!await confirmAction('恢复这一版？','将用「'+(v.label||'第 '+v.project_revision+' 稿')+'」替换当前剧本、分镜和剪辑。不会重新生成视频。','确认恢复'))return;
  if(!ready()||unsent())return;
  const form=$('#workspaceDialog');
  state.restoringVersion=true;form.inert=true;
  try{
    const restored=await api('/projects/'+encodeURIComponent(p.id)+'/versions/'+encodeURIComponent(id)+'/restore',{method:'POST',data:{expected_revision:Number(button.dataset.revision)}});
    if(restored?.id!==p.id)throw Error('没收到恢复回执，请重新打开作品核对。');
    if(epoch!==state.dataEpoch||state.project?.id!==p.id)return;
    state.restoringVersion=false;
    await closeDialog(true);state.chatResultView='script';
    if(await boot(p.id,{preserveTheme:true}))toast('已恢复历史稿，请核对剧本、镜头和剪辑。');
  }finally{state.restoringVersion=false;form.inert=false;}
}

// A read-only view over this exact draft, timeline and provider status.
// Never estimate model charges from story beats or label a generated clip as reviewed.
function directorMode(p){
  const type=p?.settings?.content_type;
  if(p?.script?.case_drama)return '普法短剧';
  if(type==='brand_intro')return '服务介绍';
  if(p?.settings?.comedy_mode==='duo')return '财税反转喜剧';
  if(type==='practical_guide')return practicalModes[p.settings.practical_mode]?.label||'办事指南';
  if(type==='knowledge_explainer')return '知识讲解';
  if(p?.format==='口播')return '口播';
  return directorModes.find(m=>m.id===p?.settings?.director_mode)?.label||(p?.settings?.series?'连续短剧':p?.format||'单集');
}
function scenePerformanceMarkup(s){
  const d=s.direction||{};
  const isCase=Boolean(state.project?.script?.case_drama);
  const framing=isCase?[['地点',d.setting],['机位',d.camera||d.shot_size]]:[];
  const notes=[...framing,['动作',d.action],['站位',d.blocking],['回应',d.interaction],['动机',d.motivation]]
    .filter(([,v])=>typeof v==='string'&&v.trim()&&v!==s.text);
  if(!notes.length)return '';
  return '<details class="scene-performance"'+(isCase?' open':'')+'><summary>'+(isCase?'镜头与表演':'表演与调度')+'</summary>'+notes.map(([title,v])=>'<p><b>'+title+'</b> '+esc(isCase?caseDirection(v):v)+'</p>').join('')+'</details>';
}
function deskSnapshot(p){
  const shots=p.scenes||[],quality=state.dirty?{}:p.workflow?.quality||{},direction=quality.direction||{};
  const ready=shots.filter(s=>{
    const media=sceneMedia(s);
    return !s.media_stale&&safeUrl(media?.url)&&(media?.kind==='video'||media?.mime?.startsWith('video/'));
  }).length;
  return {shots,ready,direction,plan:quality.plan,
    findings:(quality.findings||[]).filter(f=>f.level!=='info'&&f.severity!=='info'),
    draft:!!simpleScriptLines(p).length,stale:shots.filter(s=>s.media_stale).length};
}
function deskCard(plan){
  if(!plan)return '';
  const id=plan.selected_id||plan.ids?.[0];
  const source=marketVideoId(id)?'<a class="text-btn" target="_blank" rel="noopener noreferrer" href="https://www.douyin.com/video/'+id+'">'+(plan.selected_id?'已选原作':'推荐原作')+' ↗</a>':'';
  return '<section class="director-basis"><div><strong>'+esc(plan.mode_label)+' · '+esc(plan.pattern)+'</strong>'+source+'</div><p>'+esc(plan.reason)+'</p></section>';
}
function clientStoryMarkup(p){
  if(!p?.script?.body||p.settings?.content_type!=='business_story'||!['短剧','漫剧','情景剧'].includes(p.format))return '';
  if(p.script.case_drama)return dramaSummaryMarkup(dramaPlan(p));
  if(writersRoom(p))return writersReviewMarkup(p);
  const story=p.script.story_design||{};
  const items=[['老板的委托',story.audience_situation],['他担心失去什么',story.stake],['原来怎么想',story.setup],['哪件事改变了判断',story.turn],['谁做了决定，办到了哪一步',story.payoff]].filter(([,s])=>typeof s==='string'&&s.trim());
  const beats=p.script.client_duel&&Array.isArray(story.beats)?story.beats:[];
  const labels={pressure:'霸总拍板',turn:'小都反制',payoff:'决定有变'};
  const turns=beats.filter(b=>b&&Object.hasOwn(labels,b.role)&&b.change).map(b=>'<li><b>'+labels[b.role]+' · 第 '+esc(b.line)+' 句</b><p>'+esc(b.change)+'</p></li>').join('');
  if(turns){
    const goal=[story.audience_situation,story.stake].filter(Boolean).map(text=>'<p>'+esc(text)+'</p>').join('');
    return '<section><h3>霸总 × 小都</h3>'+goal+'<ol class="desk-cuts">'+turns+'</ol></section>';
  }
  return items.length?'<section><h3>这集为什么值得拍</h3><ol class="desk-cuts">'+items.map(([label,value])=>'<li><b>'+label+'</b><p>'+esc(value)+'</p></li>').join('')+'</ol></section>':'';
}
function directorDesk(p){
  const {shots,ready,direction,plan,findings,draft,stale}=deskSnapshot(p),active=activeProduction(),out=currentOutput();
  const issues=productionReviewCurrent()?.issues||[];
  const open=issues.filter(i=>(i.display_status||i.status)!=='resolved');
  const action=(view,label)=>'<button class="btn small" data-action="chat-result" data-id="'+view+'">'+label+'</button>';
  const summary=[['剧本',needsScriptRewrite()?'修改后待复核':draft?storyTiming(p):'待写稿',action('script','读剧本')],
    ['分镜',shots.length?shots.length+' 镜'+(direction.shared!=null?' · '+direction.shared+' 镜同框':''):'待安排',action('scenes','看分镜')],
    ['画面',active?productionBusyLabel(active):currentTimelineReady()?'时间线已就绪':shots.length?ready+' / '+shots.length+' 镜有视频'+(stale?' · '+stale+' 镜待更新':''):'待制作',action('video','看成片')]];
  const review=productionReviewCurrent();
  const aligned=currentFinalMatches(p,out)&&review?.report?.direction;
  const timeLink=part=>{
    const point=aligned?.parts?.find(r=>r.number===part.number&&r.first===part.first);
    return Number.isFinite(point?.time_seconds)?'<button class="text-btn" data-action="desk-time" data-time="'+point.time_seconds+'">播放位置 '+productionTimeLabel(point.time_seconds)+'</button>':'';
  };
  const rows=(direction.parts||[]).map(part=>`<li><b>第 ${esc(part.number)} 段　镜头 ${esc(part.first)}–${esc(part.last)}</b> ${timeLink(part)}${[['入镜',part.entry],['出镜',part.exit],['核对',part.watch]].filter(([,v])=>v).map(([k,v])=>'<p>'+k+'　'+esc(v)+'</p>').join('')}</li>`).join('');
  const prompts=(direction.manual||[]).map(t=>'<li>'+esc(t)+'</li>').join('');
  const errors=findings.map(f=>`<article><strong>${esc(f.message)}</strong><p>${esc(f.suggestion||'')}</p>${f.scene_id&&shots.some(s=>s.id===f.scene_id)?`<button class="text-btn" data-action="desk-scene" data-id="${esc(f.scene_id)}">定位分镜</button>`:''}</article>`).join('');
  const needProviders=['tts','happywan'].filter(key=>!providerReady(key));
  const remaining=shots.filter(s=>s.media_stale||!sceneMedia(s));
  const seconds=remaining.reduce((sum,s)=>sum+(Number(s.duration)||0),0);
  const readyForVideo=draft&&!needProviders.length&&!needsScriptRewrite()&&!active&&!pendingScriptSync()&&shots.length&&!currentFinalMatches(p,out)&&!currentTimelineReady();
  return `<div class="director-desk">
    ${deskCard(plan)}
    ${clientStoryMarkup(p)}
    <div class="desk-status">${summary.map(([k,v,button])=>'<div><b>'+k+'</b><span>'+esc(v)+'</span>'+button+'</div>').join('')}</div>
    ${active?.id?simpleTaskMarkup(active):''}
    ${!out&&!active&&draft&&needProviders.length&&!currentTimelineReady()?'<div class="desk-next"><span>先连接'+needProviders.map(k=>k==='tts'?'配音':'视频生成').join('和')+'服务。</span><button class="btn small" data-view="settings">模型设置</button></div>':''}
    ${readyForVideo?jobRecoveryMarkup(pausedVoiceVideo())||`<div class="desk-next"><span>还需生成 ${remaining.length} ${state.project?.settings?.comedy_mode==='duo'?'句对白的画面':'镜'}${seconds>0?'，分镜时长约 '+Math.ceil(seconds)+' 秒':''}。模型按实际请求计费。${backgroundNotice()}</span><button class="btn primary" data-action="${dramaPlan()?'simple-video':'chat-send'}" data-message="按这版生成视频">${icon('video')} 生成视频</button></div>`:''}
    ${findings.length?'<section class="desk-alerts"><h3>开拍前核对 · '+findings.length+'</h3>'+errors+'</section>':''}
    ${rows?'<section><h3>叙事分段与接戏</h3><ol class="desk-cuts">'+rows+'</ol></section>':''}
    ${prompts?'<section><h3>看片时人工确认</h3><ul>'+prompts+'</ul></section>':''}
    ${isDirectorProject()&&(out||currentTimelineReady()||review||state.productionReviewError)?productionReviewMarkup():''}
    ${open.length?'<p class="desk-warning">还有 '+open.length+' 条审片记录待核实。</p>':''}
    <section class="desk-services"><h3>本次使用的服务</h3>${serviceChips()}<button class="text-btn" data-view="settings">模型设置</button></section>
  </div>`;
}
function jumpDeskScene(id){
  const match=(state.project?.scenes||[]).find(s=>s.id===id);
  if(!match){toast('分镜已有变化，请重新查看制作检查。');return;}
  state.chatResultView='scenes';refreshChatFragments();
  const node=$$('[data-creative-scene]').find(el=>el.dataset.creativeScene===id);
  if(node&&window.StudioLocator)window.StudioLocator.reveal(node);
  else if(node){node.scrollIntoView({block:'center'});node.querySelector('[data-action="creative-target"]')?.focus({preventScroll:true});}
}
function currentFinalMatches(p,out){
  return Boolean(out&&!out.result?.stale&&out.project_id===p.id&&Number(out.result?.output_revision)===Number(p.revision));
}
function jumpDeskTime(time){
  const out=currentOutput();
  if(!Number.isFinite(time)||time<0||!currentFinalMatches(state.project,out))return toast('请先合成与当前分镜一致的成片。');
  state.chatResultView='video';refreshChatFragments();
  const video=$('[data-player-key="final"]');if(!video)return;
  const seek=()=>{if(video.isConnected&&currentOutput()?.id===out.id&&currentFinalMatches(state.project,out))video.currentTime=Math.min(time,video.duration||time);};
  if(video.readyState)seek();else video.addEventListener('loadedmetadata',seek,{once:true});
  video.focus();
}
function chatResultMarkup(){
  const p=state.project,out=currentOutput(),syncing=pendingScriptSync(),scriptSync=syncing?.result?.project_patch?.script?syncing:null,job=scriptSync||latestSimpleTask(['script']),preview=chatPreview(job),isDraft=unappliedScript(job,preview),savedScript=scriptSync?.result?.project_patch?.script,lines=simpleScriptLines(savedScript?{script:savedScript}:p),body=scriptSync?(savedScript?lines.map(line=>line.speaker?`${line.speaker}：${line.text}`:line.text).join('\n'):preview?.body||''):isDraft?preview.body:lines.map(line=>line.speaker?`${line.speaker}：${line.text}`:line.text).join('\n'),title=scriptSync?(savedScript?.title||preview?.title||p.name):isDraft?preview.title:p.script?.title||p.name;
  const presentation=job?syncChatPresentation(job):null,showLive=Boolean(presentation&&presentation.targetBody&&(['queued','running'].includes(job.status)||chatPresentationPending(job)));
  const view=state.chatResultView||(out?'video':'script'),ready=currentTimelineReady(),active=activeProduction();
  const caseRecovery=caseRecoveryMarkup(job);
  let content='';
  if(view==='desk')content=directorDesk(p);
  else if(caseRecovery&&(view==='script'&&(isDraft||!body)||view==='scenes'&&!p.scenes?.length)){
    content='<article class="creative-document"><h3>普法短剧</h3>'+caseRecovery+
      '<details class="chat-recovery"><summary>查看原始案情</summary><p>'+esc(failedCaseBrief(job))+'</p></details>'+
      (isDraft?casePreviewMarkup(job,body,title):'')+'</article>';
  }
  else if(view==='scenes')content=stripMarkup(p)+creativeSceneMarkup();
  else if(view==='video')content=`${out?filmSelector(out):''}<div class="creative-video-stage">${out?`<video controls playsinline preload="metadata" data-player-key="final" src="${esc(safeUrl(out.result.video_url))}" aria-label="当前视频预览"></video>`:`<div class="creative-video-placeholder">${creativeProjectImage()?`<img src="${esc(creativeProjectImage())}" alt="小都人物参考">`:icon('video')}<div><h3>${active?'正在制作你的作品':'准备把想法变成画面'}</h3><p>${active?esc(mediaProgress(active)||'生成进展会实时出现在对话中。'):'文案确定后，我会继续准备声音与画面。'}</p></div></div>`}</div><div class="creative-video-footer"><div><strong>${esc(title)}</strong><p class="hint">${out?out.result?.stale||Number.isFinite(Number(out.result?.output_revision))&&Number(out.result.output_revision)!==Number(p.revision)?'已保存的上一版 · 当前修改尚未合成':'已保存的成片':'人物参考仅供预览，以生成画面为准'}</p></div><div class="row wrap">${out?`${isDirectorProject(p)&&currentFinalMatches(p,out)?`<button class="btn" data-action="production-add" data-stage="final">${icon('plus')} 记录此处问题</button>`:''}<button class="btn" data-action="chat-result" data-id="desk">审片与回改</button><button class="btn" data-action="creative-target" data-type="video">${icon('edit')} 修改成片</button>${currentFinalMatches(p,out)?plainRewriteButton(p):''}${originalDramaButton(originalDramaForScript(job))}${dramaRewriteButton()}<button class="btn" type="button" data-action="cut-suite" data-current="1" aria-haspopup="dialog">${icon('scissors')} 接着剪</button><button class="btn" type="button" data-action="reframe" data-current="1" aria-haspopup="dialog">${icon('video')} 改画幅</button><a class="btn" href="${esc(safeUrl(out.result.video_url))}" download="${esc(out.result.name||'')}">下载视频</a>${douyinButton(out,'primary')}${consultationButton(p,out)}<button class="btn" data-action="project-outcomes" data-id="${esc(p.id)}">${icon('outcomes')} 作品复盘</button>`:''}${ready&&!active?'<button class="btn" data-action="simple-export">合成当前版本</button>':''}</div></div>`;
  else if(!showLive&&writerActivity(job))content='<div class="chat-result-empty" role="status">'+icon('script')+'<h3>'+esc(writerActivity(job))+'</h3></div>';
  else if(showLive)content=`<article class="creative-document"><span class="chat-draft-label" role="status">${job.status==='completed'?'正在显示已保存文案':esc(writerActivity(job)||'正在写入草稿 · 完成后保存')}</span><h3 data-canvas-chat-title="${esc(job.id)}"${presentation.title?'':' hidden'}>${esc(presentation.title)}</h3><div class="chat-stream-copy canvas-stream-copy" data-canvas-chat-body="${esc(job.id)}" aria-live="off">${esc(presentation.body)}</div></article>`;
  else content=`<article class="creative-document">${body?`${syncing?'<span class="chat-draft-label" role="status">正在同步已保存文案</span>':isDraft?`<span class="chat-draft-label">${job?.result?.stale||preview?.phase==='stale'?'未采用的稿件 · 当前版本已变化':job?.script_recovery?'待确认时长':['failed','cancelled'].includes(job?.status)?'未完成的草稿 · 尚未替换当前文案':'正在写入草稿 · 完成后保存'}</span>`:''}${job?.script_recovery||job?.drama_requires_rewrite?chatBodyMarkup(body,title):creativeScriptMarkup(body,title,isDraft||syncing?null:dramaPlan(),!isDraft&&!syncing)}${isDraft?originalDramaButton(originalDramaForScript(job))||dramaRewriteButton(job):''}`:continuationIntro(p)||`<div class="chat-result-empty">${icon('script')}<h3>从一个想法开始</h3><p>说说想拍什么，小都用大白话写给你看。</p></div>`}${body&&!isDraft?`<div class="creative-document-actions wrap"><button class="btn" data-action="creative-target" data-type="script"${syncing?' disabled':''}>${icon('edit')} 修改文案</button>${plainRewriteButton(p)}<button type="button" class="btn" data-action="source-check" aria-haspopup="dialog" ${toolContext(p)}${syncing?' disabled':''}>${icon('search')} 对照原文</button><button type="button" class="btn" data-action="speech-edit" aria-haspopup="dialog" ${toolContext(p)}${syncing?' disabled':''}>${icon('edit')} 口语精修</button><button type="button" class="btn" data-action="openings" aria-haspopup="dialog" ${toolContext(p)}${syncing?' disabled':''}>${icon('spark')} 开头对比</button><button type="button" class="btn" data-action="rework" aria-haspopup="dialog" ${toolContext(p)}${syncing?' disabled':''}>${icon('layers19')} 一稿多用</button><button type="button" class="btn" data-action="post-from-script" aria-haspopup="dialog" ${toolContext(p)}${syncing?' disabled':''}>${icon('image')} 转成图文</button><button class="btn" data-action="chat-result" data-id="desk">制作检查</button>${syncing?'':consultationButton(p)}${originalDramaButton(originalDramaForScript(job))}${dramaRewriteButton()}${jobRecoveryMarkup(pausedVoiceVideo())||`${!active&&!dramaPlan()&&state.server_media_queue===true?'<span class="hint">按量计费。'+backgroundNotice()+'</span>':''}<button class="btn primary" data-action="${dramaPlan()?'simple-video':'chat-send'}" data-message="按这版生成视频"${active||syncing||needsScriptRewrite()?' disabled':''}>${icon('video')} 生成视频</button>`}</div>`:''}</article>`;
  return `<div class="creative-canvas-toolbar"><div class="chat-result-tabs" role="group" aria-label="作品内容"><button data-action="chat-result" data-id="script" aria-pressed="${view==='script'}">${icon('script')} 剧本</button><button data-action="chat-result" data-id="scenes" aria-pressed="${view==='scenes'}">${icon('layout')} 分镜${p.scenes?.length?`<span>${p.scenes.length}</span>`:''}</button><button data-action="chat-result" data-id="desk" aria-pressed="${view==='desk'}">${icon('check')} 制作检查</button><button data-action="chat-result" data-id="video" aria-pressed="${view==='video'}">${icon('play')} 成片</button></div>${!showLive&&!isDraft&&!syncing?boardTools(p):''}<div class="row">${!showLive&&!isDraft&&!syncing&&(view==='scenes'&&p.scenes?.length>3||view==='script'&&lines.length>3)?`<button type="button" class="locate-open" data-action="quick-jump" data-scope="${view}" aria-haspopup="dialog" aria-label="在本片中定位${view==='scenes'?'镜头':'台词'}" title="查找镜头或台词">${icon('search')}定位</button>`:''}<button class="icon-btn creative-canvas-toggle" data-action="creative-canvas-toggle" aria-label="${state.chatCanvasExpanded?'收起画布':'展开画布'}" title="${state.chatCanvasExpanded?'收起画布':'展开画布'}" aria-pressed="${Boolean(state.chatCanvasExpanded)}">${icon(state.chatCanvasExpanded?'panel':'expand')}</button><button class="icon-btn" data-action="creative-versions" title="版本记录与副本" aria-label="查看作品版本">${icon('history')}<span class="cut-versions-label">版本</span></button></div></div><div class="creative-canvas-content">${content}</div><div class="creative-canvas-status"><span>${esc(p.format||'口播')} · ${storyTiming(p)}</span><span>${syncing?'保存同步中':`版本 ${Number(p.revision||1)}`}</span></div>`;
}
function chatQuickActionsMarkup(active=activeProduction(),hasDraft=simpleScriptLines().length>0){active=active||pendingScriptSync();
  if(window.XiaoduReference?.has(state.project?.settings?.production_brief))return '<button type="button" data-action="review-link" '+toolContext(state.project)+(active?' disabled':'')+'>核对原链接，另写一版</button>';
  const rehearse=flexibleDrama()&&!state.chatTargets[state.project.id]&&!state.chatQuotes[state.project.id]?.length;
  if(hasDraft&&state.project?.script?.case_drama&&rehearse){
    return [['打磨对白','打磨这部普法短剧的对白。用大白话，像当面问话，有人追问，有人躲闪。保留原案的线索、查证过程、关键数字和处理结果，给出完整剧本和分镜，先不制作视频。'],
      ['打磨分镜','请按现有对白打磨分镜。用动作和特写呈现关键证据，区分风险线索与调查结论，保留案情和处理结果，先不制作视频。']]
      .map(([label,message])=>'<button type="button" data-action="chat-fill" data-message="'+esc(message)+'"'+(active?' disabled':'')+'>'+label+'</button>').join('');
  }
  if(state.project?.settings?.content_type==='practical_guide'){
    const actions=hasDraft?[
      ['带入一个例子','请改写整篇口播和配套图文，用一个贯穿始终、能重复核对的小例子说明。保留原题和关键条件。'],
      ['补上卡点','请改写整篇口播和配套图文，补充最容易卡住的那一步，给出排查顺序和仍未解决时可以照着问的话。'],
      ['逐步核对','请打磨整篇口播和配套图文。把每一步改成实际可做的动作，写清手头的文件或页面出现什么结果再继续。']
    ]:[['写口播和图文','请根据当前实用内容的要求写一版完整口播和配套图文。']];
    return actions.map(([label,message])=>'<button type="button" data-action="chat-fill" data-message="'+esc(message)+'"'+(active?' disabled':'')+'>'+label+'</button>').join('');
  }
  const suggest=rehearse?'请打磨整集剧本。用大白话，保留人物、事实和结局。让两个人各自按知道的事情接话，留住没说透的顾虑，修好突然改口和替观众解释背景的地方。给出完整新稿，先不生成视频。':'用大白话改写文案，像当面跟朋友讲，短句说清楚，不念套话。';
  return hasDraft?`<button type="button" data-action="chat-fill" data-message="${esc(suggest)}"${active?' disabled':''}>${rehearse?'打磨对白':'更口语'}</button><button type="button" data-action="chat-fill" data-message="第二个镜头让两个人同框，动作自然一点。"${active?' disabled':''}>改画面</button><button type="button" data-action="chat-fill" data-message="字幕小一点，放下面，画面干净一些。"${active?' disabled':''}>调字幕</button>`:`<button type="button" data-action="chat-send" data-message="围绕这条视频的主题，帮我想 3 个大家常遇到的问题当选题，用大白话说。"${active?' disabled':''}>帮我想选题</button><button type="button" data-action="chat-example">试试一个想法</button>`;}
function chatSubmitMarkup(active=activeProduction()){if(state.browserExport)return `<button class="btn small creative-stop" type="button" data-action="cancel-browser-export">${icon('stop')} 停止合成</button>`;return active?`<button class="btn small creative-stop" type="button" data-action="cancel-job" data-id="${esc(active.id)}">${icon('stop')} 停止</button>`:`<button class="btn primary chat-send" type="submit"${state.chatSending||state.chatUploadBusy||pendingScriptSync()?' disabled':''}>${pendingScriptSync()?'同步中':state.chatSending?'发送中':'发送'}</button>`;}
// Series choices are explicit. Browsing the catalogue or starting a sequel never queues a job.
function consultationButton(p,job){
  if(p?.script?.case_drama)return '';
  if(job&&!douyinButton(job))return '';
  if(!job&&(!p.script?.body||(p.settings?.content_type||p.script.content_type||'business_story')!=='business_story'))return '';
  return `<button class="btn" data-action="consultation" data-project="${esc(p.id)}" data-revision="${Number(p.revision)}" data-job="${esc(job?.id||'')}">引流与接待</button>`;
}
function consultationCurrent({project,revision}){
  return state.view==='create'&&state.project?.id===project&&Number(state.project.revision)===Number(revision)&&!state.deletedProjectIds.has(project);
}
async function openConsultation(context){
  if(state.dialogView||state.browserExport)return;
  const epoch=state.dataEpoch;
  const {consultationFor}=await import('./douyin.js');
  if(epoch!==state.dataEpoch||state.dialogView||state.browserExport||!consultationCurrent(context))return;
  const p=state.project,job=context.job?currentJobs().find(j=>j.id===context.job):null;
  if(context.job&&(!job||!douyinButton(job)))throw new Error('成片已变化，请重新打开。');
  renderConsultation(p,consultationFor(p,job),Boolean(job));
}
function renderConsultation(p,{title,current,guide},video=false){
  const tips=current&&!state.dirty?(p.workflow?.quality?.findings||[]).filter(f=>/^CRAFT_(?:TRUST_|PROMO_ENDING|MARKET_)/.test(f.code)):[];
  const review=tips.length?`<section class="client-review"><h4>发布前再看一眼</h4>${tips.map(f=>
    `<p><strong>${Number.isInteger(f.line)?'第 '+f.line+' 句 · ':''}${esc(f.message)}</strong> ${esc(f.suggestion)}</p>`).join('')}</section>`:'';
  const row=(id,label,text)=>`<section class="client-answer"><div class="row spread"><h4>${label}</h4><button type="button" class="text-btn" data-action="consultation-copy" data-id="${id}" aria-label="复制${label}">复制</button></div><p id="client-${id}" tabindex="0">${esc(text)}</p></section>`;
  const response=guide||{
    comment:'如果是你的公司，办这件事时最想先弄清哪一步？只聊情况，别贴单据或个人信息。',
    reply:'您好，您做哪一行？眼下最着急办成的事情是什么，办到哪一步了？先说个大概，不用发账号、密码或单据。',
    next:'您想先自己了解，还是考虑委托子都办理？如果需要，咱们约个时间，先把能办的范围和费用聊清楚。'
  };
  const body=`<div class="client-guide"><h3>${esc(title)}</h3>
    ${!current?'<p>根据这条旧成片的发布文案提供建议。</p>':''}${review}
    ${row('comment',guide?'置顶评论':'通用提问，可按剧情改写',response.comment)}
    <div class="client-private"><h4>客户主动私信后 · 仅供接待</h4>
    ${row('reply','先听客户说',response.reply)}${row('next','确认需求后再邀约',response.next)}</div></div>`;
  const rewrite=!video&&['短剧','情景剧','漫剧'].includes(p.format)&&p.script?.body&&p.scenes?.length?
    `<button class="btn primary" data-action="consultation-rewrite" data-project="${esc(p.id)}" data-revision="${Number(p.revision)}">填入剧本打磨建议</button>`:'';
  showDialog('引流与接待',body,'<button class="btn" data-action="close-dialog">关闭</button>'+rewrite,{view:'consultation',iconName:'outcomes',width:640});
}
async function copyConsultation(id){
  if(state.dialogView!=='consultation'||!['comment','reply','next'].includes(id))return;
  const node=$('#client-'+id);if(!node)return;
  try{await navigator.clipboard.writeText(node.textContent);toast('已复制');}
  catch{node.focus();window.getSelection?.()?.selectAllChildren(node);toast('请手动复制这段话');}
}
async function prepareConsultationRewrite(context){
  if(state.dialogView!=='consultation')return;
  if(!consultationCurrent(context)||state.dirty||pendingScriptSync()||activeProduction())throw new Error('作品正在更新，请在保存完成后重新打开。');
  const id=context.project;
  if(state.chatDrafts[id]?.trim()||$('#simpleChatInput')?.value?.trim()||state.chatQuotes[id]?.length||state.chatReferences[id]?.length||state.chatTargets[id]&&state.chatTargets[id].type!=='script')
    throw new Error('输入框有草稿、引用或其他修改对象，已为你保留。请先处理原内容。');
  await closeDialog(true);
  if(consultationCurrent(context))setChatTarget({type:'script'},'继续打磨整集剧本，保留人物、场地、事实、对白篇幅和结局。把老板不敢交给外人办的顾虑藏在反应里。让观众亲眼看到子都怎样替他办事，客户可以如何核实，哪些还没办完。去掉推销和自夸，给有同样难题的老板一个愿意咨询的理由。本轮写完整剧本，先不制作视频。');
}
const outcomeFields=[['views','累计播放'],['inquiries','有效咨询'],['appointments','预约'],['contracts','签约']];
function outcomeRate(total,views){
  if(!views)return '无';
  const rate=total*1000/views;
  return rate>0&&rate<.01?'<0.01':rate.toFixed(2);
}
function outcomeInputs(form){
  const values={};
  for(const [field] of outcomeFields){
    const raw=$('input[name="'+field+'"]',form).value.trim();
    if(!/^\d+$/.test(raw)||!Number.isSafeInteger(Number(raw)))return null;
    values[field]=Number(raw);
  }
  return values;
}
function compareOutcomes(others){
  const projects=new Map(state.projects.filter(p=>!p.deleted_at).map(p=>[p.id,conversationTitle(p)]));
  const rows=others.filter(item=>projects.has(item.project_id));
  if(!rows.length)return '';
  return `<details class="outcome-compare"><summary>其他作品的每千次播放表现（${rows.length}）</summary>
    <div><table><thead><tr><th scope="col">作品</th><th scope="col">累计播放</th><th scope="col">有效咨询</th><th scope="col">预约</th><th scope="col">签约</th></tr></thead>
    <tbody>${rows.map(row=>`<tr><th scope="row">${esc(projects.get(row.project_id))}</th><td>${esc(row.views)}</td>${outcomeFields.slice(1).map(([key])=>`<td>${esc(outcomeRate(row[key],row.views))}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
}
let outcomeOpenSequence=0;
async function openProjectOutcomes(id){
  const project=state.projects.find(p=>p.id===id&&!p.deleted_at);
  if(!project||state.deletedProjectIds.has(id))throw new Error('作品已删除，请先恢复。');
  if(state.browserExport)throw new Error('请等待导出结束再打开作品复盘。');
  const epoch=state.dataEpoch,view=state.view,from=state.dialogView,owner=$('#workspaceDialog');
  const sequence=++outcomeOpenSequence,shelf=$('#studioShelf'),space=workspaceIdentity();
  const current=()=>sequence===outcomeOpenSequence&&shelf===$('#studioShelf')&&space===workspaceIdentity()&&!document.body.hasAttribute?.('data-space-changed');
  let report;
  try{report=await api('/projects/'+encodeURIComponent(id)+'/outcomes',{signal:globalThis.AbortSignal?.timeout?.(15000)});}
  catch(error){if(current())throw error;return;}
  if(!current())return;
  if(epoch!==state.dataEpoch||view!==state.view||state.dialogView!==from||owner!==$('#workspaceDialog')||
     (from&&from!=='studio-library')||state.deletedProjectIds.has(id)||state.browserExport)return;
  if(report.project_id!==id)throw new Error('复盘数据与作品不符，请重新打开。');
  const body=`<form id="outcomesForm" data-id="${esc(id)}" data-version="${esc(report.version)}">
    <h3>${esc(conversationTitle(project))}</h3>
    <div class="outcome-inputs">${outcomeFields.map(([key,label])=>`<label class="field">${label}<input name="${key}" value="${esc(report[key])}" inputmode="numeric" pattern="[0-9]+" maxlength="16" autocomplete="off" required></label>`).join('')}</div>
    <section class="outcome-summary" aria-live="polite"><h4>每千次播放带来</h4>
      <div>${outcomeFields.slice(1).map(([key,label])=>`<span>${label}<output data-rate="${key}"></output></span>`).join('')}</div>
    </section>
    <p class="hint">填这部作品发布以来的累计数。有效咨询按有明确委托需求的客户去重。</p>
    ${compareOutcomes(report.others)}
  </form>`;
  showDialog('作品复盘',body,'<button class="btn" data-action="close-dialog">取消</button><button class="btn primary" form="outcomesForm" type="submit">保存复盘</button>',{view:'outcomes',iconName:'outcomes',width:680});
  const form=$('#outcomesForm');
  form.oninput=()=>{
    const totals=outcomeInputs(form);
    for(const output of $$('[data-rate]',form))output.textContent=totals?outcomeRate(totals[output.dataset.rate],totals.views):'—';
  };
  form.oninput();
}
async function saveProjectOutcomes(form){
  if(state.dialogView!=='outcomes'||form!==$('#outcomesForm'))return;
  const id=form.dataset.id,totals=outcomeInputs(form);
  if(!totals)throw new Error('四项数字都需要填写零或正整数。');
  const inputs=$$('input',form);
  inputs.forEach(input=>input.disabled=true);
  try{
    const saved=await api('/projects/'+encodeURIComponent(id)+'/outcomes',{method:'PATCH',data:{...totals,expected_version:Number(form.dataset.version)}});
    if(form===$('#outcomesForm')&&state.dialogView==='outcomes'){await closeDialog(true);if(state.dialogView==='studio-library'){const owner=$('#workspaceDialog');owner.dispatchEvent(new CustomEvent('shelf-report',{detail:saved}));}toast('已保存作品复盘');}
  }finally{inputs.forEach(input=>input.disabled=false);}
}
function seriesFor(id){return state.series_catalog?.find(s=>s.id===id);}
function seriesBranch(info){return info?.branch==='A'?'结局甲':info?.branch==='B'?'结局乙':'';}
function episodeTag(p){
  const info=p?.settings?.series,s=seriesFor(info?.id);
  return s?`${s.title} · 第 ${info.episode} 集${seriesBranch(info)?' · 承接'+seriesBranch(info):''}`:'';
}
function seriesOptions(selected,none='单集创作'){
  const groups=new Map();
  for(const s of state.series_catalog){
    if(!groups.has(s.group))groups.set(s.group,[]);
    groups.get(s.group).push(`<option value="${esc(s.id)}"${s.id===selected?' selected':''}>${esc(s.title)}</option>`);
  }
  return `<option value=""${selected?'':' selected'}>${esc(none)}</option>`+[...groups].map(([label,items])=>
    label?`<optgroup label="${esc(label)}">${items.join('')}</optgroup>`:items.join('')).join('');
}
function hasEpisode(p){
  const info=p?.settings?.series;
  return Boolean(p&&(hasDraftContent(p)||p.scenes?.length||info?.facts?.trim()||info?.threads?.trim()));
}
function hasSequels(p){return p&&state.projects.some(x=>!x.deleted_at&&x.settings?.series?.parent_id===p.id);}
// The form edits a local selection only. A project is still created by the
// first message, or by the separate idempotent sequel action.
const directorModes=[
  {id:'auto',label:'AI 导演',icon:'spark',hint:'按想法安排整集',plan:'说说想拍什么。小都用大白话写台词，再把每个镜头怎么拍写清楚。',apply:'启用 AI 导演'},
  {id:'single',label:'单集短剧',icon:'video',hint:'独立讲完一件事',plan:'谁碰到什么难事？他怎么选的？最后怎么样了？',apply:'创作单集'},
  {id:'series',label:'连续短剧',icon:'book',hint:'开新系列或接上集',plan:'选一条故事线，查看本集的委托、人物和拍法。',apply:'选定系列'},
  {id:'trend',label:'热门选题',icon:'outcomes',hint:'借鉴高互动作品',plan:'先从同行样本提炼选题，比较各自的开场与看点，再选一个展开。',apply:'先找选题'},
  {id:'leads',label:'精准获客',icon:'users',hint:'围绕客户委托',plan:'告诉小都想接哪类业务。让客户看到子都能查什么、交付什么，结尾留一个具体的咨询问题。',apply:'围绕业务创作'},
  {id:'reference',label:'同行参考',icon:'search',hint:'挑一条原作研究',plan:'按点赞、收藏或粉丝筛选，选中后把写法带回草稿。人物和情节重新创作。',apply:'挑选同行样本'}
];
function directorModeFor(id,seriesId){
  return directorModes.find(item=>item.id===id)||directorModes.find(item=>item.id===(seriesId?'series':'auto'));
}
function seriesHomeControl(){
  if(companySpace())return '';
  const selected=seriesFor(state.homeSeriesId);
  const active=directorModeFor(state.homeDirectorMode,selected?.id);
  if(practicalChoice())return '<button type="button" class="series-home-trigger" data-action="practical-switch" data-id=""'+(state.homeSending?' disabled':'')+'>'+icon('refresh')+' 回到短剧</button>';
  const title=selected?.title||(active.id==='auto'?'创作模式':active.label);
  return `<button type="button" class="series-home-trigger" data-action="series-home" aria-label="短剧创作中心，当前${esc(title)}" title="短剧创作中心" aria-haspopup="dialog"${state.homeSending?' disabled':''}>${icon(active.icon)}<span>${esc(title)}</span>${icon('chevron-down')}</button>`;
}
function directorModePicker(active){
  return `<fieldset class="director-picker">
    <legend>这次想怎么创作？</legend>
    <div class="director-mode-grid">${directorModes.map(item=>`<label class="director-mode" data-option="${item.id}">
      <input type="radio" name="directorMode" value="${item.id}"${active.id===item.id?' checked':''}${item.id==='series'&&!state.series_catalog.length?' disabled':''}>
      <span class="director-mode-face"><span class="director-mode-icon">${icon(item.icon)}</span>
      <span class="director-mode-title">${item.label}</span><span class="director-mode-mark">${icon('check')}</span>
      <span class="director-mode-hint">${item.hint}</span></span>
    </label>`).join('')}</div>
  </fieldset><p class="director-plan" id="directorPlan" role="status"></p>`;
}
function changeDirectorMode(form,id){
  const active=directorModeFor(id);
  const source=form.querySelector('#seriesSource'),choice=form.querySelector('#seriesChoice');
  const series=active.id==='series',canLink=series||active.id==='reference';
  if(form.dataset.director==='series'&&source?.value)form._lastSource=source.value;
  if(!source?.value&&choice.value)form._lastSeries=choice.value;
  if(source)source.value=series&&seriesSource(form._lastSource)?form._lastSource:'';
  choice.value=canLink?seriesFor(form._lastSeries)?.id||'':'';
  form.dataset.director=active.id;
  if(source?.value&&!seriesSource(source.value)?.settings?.series)choice.value='';
  updateSeriesSelection(form);
}
async function loadSeriesPicks(form,button){
  const panel=button.closest('.director-picks');
  if(!panel||!form.contains(panel)||button.disabled||button.getAttribute('aria-busy')==='true')return;
  const status=panel.querySelector('[role="status"]'),list=panel.querySelector('.director-pick-list');
  const id=form.querySelector('#seriesChoice').value;
  const current=()=>state.dialogView==='series'&&form===$('#seriesForm')&&form.contains(panel)&&
    String(state.dataEpoch)===form.dataset.epoch&&form.querySelector('#seriesChoice').value===id;
  const expand=show=>{
    list.hidden=!show;
    button.setAttribute('aria-expanded',String(show));
    button.innerHTML=icon('outcomes')+(show?'收起系列推荐':'查看系列推荐');
  };
  if(form._picks){expand(list.hidden);return;}
  button.setAttribute('aria-busy','true');status.textContent='正在读取样本…';
  try{
    const data=await api('/market-examples');
    if(!current())return;
    const ids=data?.series_picks?.[id];
    if(!Array.isArray(ids)||!Array.isArray(data?.examples))throw new Error();
    const rows=new Map(data.examples.filter(item=>marketVideoId(item?.id)&&typeof item.use==='string').map(item=>[item.id,item]));
    const picks=[...new Set(ids)].map(key=>rows.get(key)).filter(Boolean).slice(0,3);
    form._picks=new Map(picks.map(row=>[row.id,row]));
    const blocked=state.homeCreateRequest||marketMarker.test(state.homeDraft||'');
    status.textContent=!picks.length?'暂无可核对的样本，可继续创作。':blocked?'先保留已有草稿与选择。':'';
    list.innerHTML=(picks.length&&!blocked?'<label class="director-pick-auto"><input type="radio" name="directorSeries" value="" checked>由小都匹配本系列写法</label>':'')+
      picks.map(item=>`<article>
        <div class="director-pick-meta"><a href="https://www.douyin.com/video/${item.id}" target="_blank" rel="noopener noreferrer" aria-label="在新窗口查看${esc(item.title)}">${esc(item.title)} ${icon('external')}</a>
        <span>${esc(item.author)} · 赞 ${marketCount(item.likes)} · 收藏 ${marketCount(item.saves)}</span></div>
        <${blocked?'div':'label'} class="director-pick-choice">
        ${blocked?'':`<input type="radio" name="directorSeries" value="${item.id}" aria-label="选用《${esc(item.title)}》的${esc(item.pattern)}写法">`}
        <span><strong>${esc(item.pattern)}</strong>　${esc(item.use)}</span></${blocked?'div':'label'}>
      </article>`).join('');
    expand(true);
  }catch{
    if(current()){
      button.textContent='重新读取';
      status.textContent='样本暂时无法读取，仍可按本系列创作。';
    }
  }finally{button.removeAttribute('aria-busy');}
}
function seriesActions(p){
  if(!state.series_catalog.length||!p||p.deleted_at)return '';
  const title=episodeTag(p),busy=state.jobs.some(j=>j.project_id===p.id&&['queued','running'].includes(j.status))||state.browserExport;
  return `<button type="button" class="btn small series-edit" data-action="series-edit" aria-label="${esc(title?title+'，':'')}系列设定" data-id="${esc(p.id)}"${busy?' disabled':''}>${icon('book')}<span>${esc(title||'系列设定')}</span></button>
    ${hasEpisode(p)?`<button type="button" class="btn small" data-action="series-next" data-id="${esc(p.id)}"${busy?' disabled':''}>续写下一集${icon('arrow')}</button>`:''}`;
}
function seriesPreview(s,p){
  if(!s)return '';
  const cast=s.cast?.map(id=>state.actors.find(a=>a.id===id)).filter(Boolean)||[];
  return `<section class="series-intro">
    <h3>${esc(s.premise||s.title)}</h3>
    ${s.engine?`<p>${esc(s.engine)}</p>`:''}
    ${s.dual?'<div class="series-fork"><strong>同一个开场</strong><span>选择甲 → 结局甲</span><span>选择乙 → 结局乙</span></div>':''}
    ${cast.length?`<h4>推荐搭档</h4><ul class="series-team">${cast.map(a=>`<li><img src="${esc(creativeActorPortrait(a,p))}" alt=""><div><strong>${esc(actorDisplayName(a))}</strong><p>${esc(a.relationship||a.role)}</p></div></li>`).join('')}</ul>`:''}
    ${s.season?.length?`<details><summary>第一季故事线 · ${s.season.length} 集</summary><ol>${s.season.map(line=>`<li>${esc(line)}</li>`).join('')}</ol></details>`:''}
    ${s.examples?.length?`<details><summary>故事示例</summary><ul>${s.examples.map(line=>`<li>${esc(line)}</li>`).join('')}</ul></details>`:''}
  </section>`;
}
function seriesMemory(p){
  const memory=p?.series_memory;
  if(!memory?.length)return p?.settings?.series?.parent_id?'<p>暂时读不到前作，可先核对上集是否在已删除作品中。</p>':'';
  return `<section class="series-memory"><h3>前情回顾</h3>${memory.map((m,i)=>{
    const names=(m.cast||[]).map(id=>actorDisplayName(state.actors.find(a=>a.id===id))).filter(Boolean);
    return `<details${i===0?' open':''}><summary>第 ${esc(m.episode)} 集　${esc(m.title)}${seriesBranch(m)?' · 承接'+seriesBranch(m):''}</summary>
      ${actingNotes([['出场',names.join('、')],['剧情',m.recap],['已发生',m.facts],['伏笔',m.threads]])}</details>`;
  }).join('')}</section>`;
}
function continuationIntro(p){
  const s=seriesFor(p?.settings?.series?.id);
  if(!s)return '';
  const next=p.settings.series.parent_id;
  const branch=seriesBranch(p.settings.series);
  const prompt=next?`接着上一集${branch}写这一集的完整短剧。沿用人物关系，让新观众听懂上次的选择给今天带来什么麻烦。这回让老板和小都面对新的取舍，靠不同的经办能力改变局面。`:'帮我写这个系列的第一集完整短剧，围绕一位老板委托子都办理的具体业务展开。强势老板有本事也有顾虑，让小都从自己能查到的情况里找到出路。';
  return `<div class="series-start"><h3>${esc(episodeTag(p))}</h3>
    ${seriesMemory(p)||seriesPreview(s,p)}
    <button type="button" class="btn" data-action="chat-fill" data-message="${esc(prompt)}">${icon('edit')} ${next?'接着上集写':'写第一集'}</button></div>`;
}
function seriesSource(id){
  if(!id)return null;
  return [state.project,...state.projects].find(p=>p?.id===id&&!p.deleted_at&&!state.deletedProjectIds.has(id));
}
function seriesUnavailable(p){
  return state.homeSending||state.chatSending||state.browserExport||state.jobSubmitBusy||state.chatUploadBusy||state.simpleBusy||state.conflict||
    (p&&(state.jobs.some(j=>j.project_id===p.id&&['queued','running'].includes(j.status))||p.id===state.project?.id&&pendingScriptSync()));
}
function updateSeriesSelection(form,sourceChanged=false){
  const mode=form.dataset.mode,source=form.querySelector('#seriesSource');
  const p=source?seriesSource(source.value):state.seriesTarget;
  const select=form.querySelector('#seriesChoice'),info=p?.settings?.series;
  const home=mode==='home';
  if(home&&(p||select.value&&form.dataset.director!=='reference'))form.dataset.director='series';
  const active=directorModeFor(form.dataset.director);
  const episodic=home&&active.id==='series';
  const next=mode==='next'||mode==='home'&&Boolean(p),linked=info&&hasSequels(p);
  const locked=Boolean(info&&(next||info.parent_id||linked));
  if(sourceChanged){
    form._lastSource=p?.id||'';
    select.value=info?.id||(p?'':form._lastSeries||state.homeSeriesId||'');
  }
  if(locked)select.value=info.id;
  const visible=!home||episodic||active.id==='reference'&&state.series_catalog.length>0;
  select.disabled=locked||!visible;
  if(home){
    for(const input of form.querySelectorAll('[name="directorMode"]'))input.checked=input.value===active.id;
    if(source){source.disabled=!episodic;source.closest('.field').hidden=!episodic;}
    select.required=episodic&&!locked;
    select.closest('.field').hidden=!visible;
    form.querySelector('.director-series-fields').hidden=!visible;
    form.querySelector('#directorPlan').textContent=active.plan+(['auto','single','series','leads'].includes(active.id)?writersFee:'');
    const first=select.querySelector('option');
    first.textContent=episodic?'请选择系列':'单集创作';
    if(!p&&visible)form._lastSeries=select.value;
  }
  const s=seriesFor(select.value);
  form.dataset.projectId=p?.id||'';
  form.dataset.revision=p?String(p.revision):'';
  form.dataset.version=String(p?.settings?.series_version||0);
  form._picks=null;
  const pickable=episodic&&s&&!p;
  form.querySelector('#seriesPreview').innerHTML=(pickable?`<section class="director-picks">
    <button type="button" class="btn small" data-pick-series aria-controls="directorPickList" aria-expanded="false">${icon('outcomes')} 查看系列推荐</button>
    <span role="status"></span><div class="director-pick-list" id="directorPickList" role="group" aria-label="采用哪条写法" hidden></div></section>`:'')+seriesPreview(s,p);
  const note=form.querySelector('#seriesNote');
  note.textContent=next?`将另建第 ${Number(info?.episode||1)+1} 集草稿，沿用这条故事线，保留原稿。${!s?'请选择系列。':''}`
    :seriesBranch(info)?'本集承接上集的'+seriesBranch(info)+'。'
    :linked?'已有续集，系列已锁定。仍可更新本集事实和伏笔。'
    :mode==='edit'&&!s&&info?'改为单集将移除本集的系列信息和伏笔。':'';
  note.hidden=!note.textContent;
  const fields=form.querySelector('#seriesFacts');
  if(fields)fields.hidden=!s;
  const branch=form.querySelector('#seriesBranch');
  branch.disabled=!(next&&seriesFor(info?.id)?.dual);
  branch.closest('.field').hidden=branch.disabled;
  if(sourceChanged||branch.disabled)branch.value='';
  $('#seriesSubmit').textContent=next?'新建续集草稿':home?active.apply:'保存设定';
}
async function openSeriesDialog(mode,id){
  if(!state.series_catalog.length&&mode!=='home'||state.seriesBusy)return;
  if(seriesUnavailable(seriesSource(id)))throw new Error('请先结束当前操作，再打开系列设定。');
  if(state.dirty||state.saving)await saveNow();
  const epoch=state.dataEpoch,view=state.view;
  const p=!id?null:state.project?.id===id?state.project:await api('/projects/'+encodeURIComponent(id));
  if(epoch!==state.dataEpoch||view!==state.view||state.dialogView)return;
  if(id&&(!p||p.id!==id||p.deleted_at||seriesUnavailable(p)))throw new Error('作品状态已变化，请刷新后再试。');
  if(mode==='next'&&!hasEpisode(p))throw new Error('请先写好这一集的文案或补充本集事实。');
  state.seriesTarget=p;
  const info=p?.settings?.series,home=mode==='home',editing=mode==='edit';
  const sources=home?state.projects.map(x=>x.id===state.project?.id?state.project:x).filter(x=>!x.deleted_at&&!state.deletedProjectIds.has(x.id)&&hasEpisode(x)&&!seriesUnavailable(x)):[];
  const selected=info?.id||(home?state.homeSeriesId:'');
  const active=directorModeFor(state.homeDirectorMode,selected);
  const title=editing?'系列设定':home?'短剧创作中心':'续写下一集';
  const body=`<form id="seriesForm" data-mode="${mode}" data-epoch="${epoch}" data-director="${active.id}">
    ${home?directorModePicker(active):''}
    ${p?`<h3>${esc(p.name)}</h3>`:''}
    <div class="director-series-fields">
      ${sources.length?`<div class="field"><label for="seriesSource">故事起点</label><select id="seriesSource" name="source">
        <option value="">从第一集开始</option>${sources.map(x=>`<option value="${esc(x.id)}">续写 · ${esc(x.name)}${episodeTag(x)?' · '+esc(episodeTag(x)):''}</option>`).join('')}</select></div>`:''}
      <div class="field"><label for="seriesChoice">创作系列</label><select name="series" id="seriesChoice">${seriesOptions(selected,mode==='next'?'请选择系列':'单集创作')}</select></div>
    </div>
    <div class="field" hidden><label for="seriesBranch">从上一集的哪个结局继续？</label><select id="seriesBranch" name="branch" disabled required>
      <option value="">选择一条故事线</option><option value="A">延续结局甲</option><option value="B">延续结局乙</option>
    </select></div>
    <p id="seriesNote" role="status"></p>
    ${editing?`<div id="seriesFacts">
      <div class="field"><label for="seriesEvents">第 ${Number(info?.episode||1)} 集 · 已发生的事</label>
        <textarea rows="2" maxlength="600" id="seriesEvents" name="facts" placeholder="例如，阿岚答应照旧给老券加量。">${esc(info?.facts)}</textarea></div>
      <div class="field"><label for="seriesThreads">留给后续的伏笔</label>
        <textarea rows="2" maxlength="600" id="seriesThreads" name="threads" placeholder="例如，那笔每周一出现的退款是谁操作的？">${esc(info?.threads)}</textarea></div>
      ${seriesMemory(p)}</div>`:''}
    <div id="seriesPreview"></div>
  </form>`;
  showDialog(title,body,'<button class="btn" data-action="close-dialog">取消</button><button class="btn primary" form="seriesForm" type="submit" id="seriesSubmit">选定</button>',{view:'series',iconName:home?'spark':'book',width:home?804:670});
  const form=$('#seriesForm');
  if(home){
    form._lastSeries=selected;
    form._draft=state.homeDraft||'';
    form.querySelector('#seriesChoice').value=selected;
    form.addEventListener('change',event=>{
      const target=event.target;
      if(target.getAttribute('name')==='directorMode')changeDirectorMode(form,target.value);
      if(target.getAttribute('name')==='directorSeries'){
        const picked=form._picks?.get(target.value);
        form.querySelector('.director-picks [role="status"]').textContent=picked?'已选《'+picked.title+'》':'';
        $('#seriesSubmit').textContent=picked?(form._draft?'追加到草稿':'带入创作框'):'选定系列';
      }
    });
    form.addEventListener('click',event=>{
      const button=event.target.closest('[data-pick-series]');
      if(button)void loadSeriesPicks(form,button);
    });
  }
  updateSeriesSelection(form);
  if(home)form.querySelector(`[name="directorMode"][value="${form.dataset.director}"]`)?.focus({preventScroll:true});
}
async function saveSeriesForm(form,value){
  const mode=form.dataset.mode,id=form.dataset.projectId,p=mode==='home'?seriesSource(id):state.seriesTarget;
  const stale=()=>form!==$('#seriesForm')||state.dialogView!=='series'||String(state.dataEpoch)!==form.dataset.epoch;
  if(state.seriesBusy||stale()||seriesUnavailable(p)||id&&(!p||p.id!==id||String(p.revision)!==form.dataset.revision||String(p.settings?.series_version||0)!==form.dataset.version))throw new Error('作品状态已变化，请重新打开系列设定。');
  const info=p?.settings?.series,locked=info&&(mode!=='edit'||info.parent_id||hasSequels(p));
  const selected=locked?info.id:value('series'),s=seriesFor(selected);
  if(selected&&!s)throw new Error('请选择现有系列。');
  if(mode==='home'&&!p){
    const intent=value('directorMode')||form.dataset.director;
    const active=directorModeFor(intent,selected);
    if(active.id==='series'&&!s&&value('directorMode'))throw new Error('请选择系列。');
    const sampleId=value('directorSeries');
    const sample=form._picks?.get(sampleId);
    let message;
    if(sampleId){
      const draft=state.homeDraft||'';
      if(!sample||!s||s.id!==form.querySelector('#seriesChoice').value||state.homeCreateRequest||marketMarker.test(draft)||
        draft!==form._draft||draft!==$('#simpleChatInput')?.value)throw new Error('草稿或选样已变化，请重新打开创作中心。');
      message=marketIdeaText(draft,sample.id,sample.use);
      if(message.length>2000)throw new Error('加上参考写法会超过 2000 字，已保留原稿。请先精简草稿。');
    }
    if(state.homeSeriesId!==selected||state.homeDirectorMode!==active.id)state.homeIdeaKind='';
    state.homeSeriesId=selected;
    state.shootPlan=null;
    state.homeDirectorMode=sample?'reference':active.id==='series'&&!s?'single':active.id;
    await closeDialog(true);
    if(message){state.homeDraft=message;state.homeIdeaKind='短剧';}
    refreshHomeFragments();
    if(message)await handleSimpleAction('chat-fill',{dataset:{message}});
    else if(active.id==='reference')await openMarketExamples();
    else $('#simpleChatInput')?.focus();
    return;
  }
  if(!p||state.dirty||state.saving||p.id===state.project?.id&&p.revision!==state.project.revision)throw new Error('作品有了新改动，请重新打开系列设定。');
  const path='/projects/'+encodeURIComponent(id);
  state.seriesBusy=true;
  try{
    if(mode==='edit'){
      const series=s?{id:selected,episode:info?.episode||1,parent_id:info?.parent_id||null,...(info?.branch?{branch:info.branch}:{}),facts:value('facts').trim(),threads:value('threads').trim()}:null;
      if(series&&(series.facts.length>600||series.threads.length>600))throw new Error('剧情和伏笔各限 600 字。');
      if(!series&&!info){await closeDialog(true);return;}
      const saved=await api(path,{method:'PATCH',data:{expected_revision:p.revision,expected_series_version:Number(p.settings?.series_version||0),settings:{series}}});
      if(stale())return;
      if(saved.id!==id)throw new Error('未收到完整的保存结果，请刷新核对。');
      if(state.project?.id===id)state.project=saved;
      state.projects=state.projects.map(item=>item.id===id?saved:item);
      await closeDialog(true);renderEditor();toast(series?'本集设定已保存。':'已改为单集。');return;
    }
    if(!s)throw new Error('请先为续集选择系列。');
    const dual=seriesFor(info?.id)?.dual,branch=dual?value('branch'):'';
    if(dual&&!['A','B'].includes(branch))throw new Error('请选择延续结局甲或结局乙。');
    const expected_series_version=Number(p.settings?.series_version||0);
    const key=JSON.stringify([id,p.revision,expected_series_version,selected,branch]);
    if(!state.seriesRequests.has(key))state.seriesRequests.set(key,crypto.randomUUID());
    const draft=await api(path+'/next-episode',{method:'POST',data:{expected_revision:p.revision,expected_series_version,request_id:state.seriesRequests.get(key),series_id:selected,...(branch?{branch}:{})}});
    if(stale())return;
    if(!draft?.id||draft.id===id)throw new Error('未收到新稿，请重试。');
    await closeDialog(true);
    state.advancedEditor=false;state.chatResultView='script';state.chatShowHistory=false;
    await selectProject(draft.id);
    if(state.project?.id===draft.id){state.seriesRequests.delete(key);toast('续集草稿已打开，告诉小都接下来想怎么写。');}
  }finally{state.seriesBusy=false;}
}

const marketMarker=/参考样本\s*[：:]?\s*\d{17,20}(?!\d)/;
const marketVideoId=value=>typeof value==='string'&&/^\d{17,20}$/.test(value);
function marketCount(value){
  return Number.isFinite(value)&&value>=0?value.toLocaleString('zh-CN'):'—';
}
function marketResults(row){
  if(!row||!(row.works>0))return '';
  const rates=outcomeFields.slice(1).map(([key,label])=>{
    const rate=row.views>0&&Number.isFinite(row[key])?outcomeRate(row[key],row.views):'—';
    return `<span>${label} <b>${esc(rate)}</b></span>`;
  }).join(' ');
  return `<div class="market-results"><strong>我的 ${marketCount(row.works)} 部作品 · ${marketCount(row.views)} 次播放</strong>
    <div>每千播放 ${rates}</div>仅汇总已填复盘，不能据此判断样本带来的效果。</div>`;
}
function marketCard(item,result,metric,draft,blocked){
  const counts=[['likes','作品点赞'],['saves','作品收藏'],['followers','账号粉丝']];
  const interactions=[['comments','评论'],['shares','分享']].filter(([key])=>Number.isFinite(item[key])&&item[key]>=0)
    .map(([key,label])=>label+' '+marketCount(item[key])).join(' · ');
  return `<article class="market-card">
    <div class="market-head"><h3>${esc(item.title)}</h3><span class="pill accent">${esc(item.signal)}</span></div>
    <p class="market-author">${esc(item.author)}${item.date?' · '+esc(item.date)+' 发布':''}</p>
    <div class="market-counts">${counts.map(([key,label])=>`<span${key===metric?' class="selected"':''}>${label} <b>${marketCount(item[key])}</b></span>`).join('')}</div>
    <p class="market-use"><strong>${esc(item.pattern)}</strong> ${esc(item.use)}</p>
    ${marketResults(result)}
    <div class="market-foot">
      <details><summary>观察依据 · ${esc(item.source)}</summary>
        ${interactions?`<p>${interactions}</p>`:''}
        ${item.observation?`<p>${esc(item.observation)}</p>`:''}${item.limit?`<p>${esc(item.limit)}</p>`:''}
        ${marketVideoId(item.shipin)?`<p><a href="https://www.douyin.com/shipin/${item.shipin}" target="_blank" rel="noopener noreferrer">查看抖音聚合文稿 ↗</a></p>`:''}
      </details>
      <a href="https://www.douyin.com/video/${item.id}" target="_blank" rel="noopener noreferrer" aria-label="在抖音查看${esc(item.title)}，新窗口打开">抖音原作 ↗</a>
      <button type="button" class="btn small" data-action="market-use" data-id="${item.id}" data-use="${esc(item.use)}"${blocked?' disabled':''}>${draft?'追加到草稿':'按此方向写'}</button>
    </div>
  </article>`;
}
async function openMarketExamples(){
  const epoch=state.dataEpoch;
  const available=()=>state.view==='home'&&state.dataEpoch===epoch&&!state.dialogView&&!state.homeSending&&!state.browserExport;
  if(!available())return;
  const data=await api('/market-examples');
  if(!available())return;
  // Douyin IDs exceed the safe integer range. Only link to a known video path.
  const examples=data.examples.filter(row=>marketVideoId(row?.id));
  const results=new Map((data.results||[]).map(row=>[row.id,row]));
  const dehui=data.benchmarks?.dehui,series=seriesFor(state.homeSeriesId);
  const draft=$('#simpleChatInput')?.value||state.homeDraft||'';
  const blocked=state.homeCreateRequest?'上一条创作尚未提交完成。':marketMarker.test(draft)?'草稿中已有参考样本。更换前请先移除原来的参考要求。':'';
  const preview=draft?Array.from(draft).slice(0,60).join('')+(Array.from(draft).length>60?'…':''):series?.premise||'老板带着难题委托子都，小都查明原因，帮老板做决定。';
  const body=`<section class="market-examples" data-epoch="${epoch}">
    <p class="market-context"><strong>${esc(series?.title||'本集方向')}</strong> ${esc(preview)}</p>
    <details class="market-notice"><summary>${esc(data.as_of)} 公开数据快照 · 查看样本口径</summary>
      <p>${esc(data.notice)}</p><p>— 代表未获取。粉丝数属于账号，作品互动量不代表获客效果。</p>
      ${dehui?`<p>海南德汇财税的 ${marketCount(dehui.total)} 条样本中，点赞中位数为 ${marketCount(dehui.median)}，前三条占这批作品点赞的 ${marketCount(dehui.top3_share)}%。</p>`:''}
    </details>
    <div class="market-tools">
      <input type="search" id="marketSearch" aria-label="搜索账号、主题或写法" placeholder="搜索账号、主题或写法" maxlength="80">
      <select id="marketOrder" aria-label="按数值从高到低排序"><option value="likes">作品点赞 ↓</option><option value="saves">作品收藏 ↓</option><option value="followers">账号粉丝 ↓</option></select>
    </div>
    <p id="marketMessage" role="status">${esc(blocked||'选择写法后只填入创作框，确认后再发送。')}</p>
    <div id="marketList"></div>
  </section>`;
  const footer=`<nav class="market-pages" aria-label="样本翻页"><span id="marketCount" aria-live="polite"></span>
    <button class="btn small" id="marketPrevious" type="button">上一页</button><button class="btn small" id="marketNext" type="button">下一页</button></nav>`;
  showDialog('同行样本',body,footer,{view:'market-examples',iconName:'outcomes',width:780});
  const list=$('#marketList'),search=$('#marketSearch'),order=$('#marketOrder'),previous=$('#marketPrevious'),next=$('#marketNext');
  const size=5;
  let page=0;
  function draw(index){
    const query=search.value.trim().toLowerCase(),metric=order.value||'likes';
    const rows=examples.filter(row=>[row.author,row.title,row.pattern,row.use,row.signal].join(' ').toLowerCase().includes(query));
    rows.sort((a,b)=>(b[metric]??-1)-(a[metric]??-1));
    const pages=Math.ceil(rows.length/size);
    page=Math.max(0,Math.min(index,pages-1));
    list.innerHTML=rows.slice(page*size,(page+1)*size).map(item=>marketCard(item,results.get(item.id),metric,draft,blocked)).join('')||
      '<p>没有找到样本，试试其他关键词。</p>';
    $('#marketCount').textContent=rows.length?`${rows.length} 条 · ${page+1} / ${pages} 页`:'0 条';
    previous.disabled=!page;next.disabled=page+1>=pages;
    $('#dialogBody').scrollTop=0;
  }
  list._draft=draft;
  previous.onclick=()=>draw(page-1);next.onclick=()=>draw(page+1);
  search.oninput=order.onchange=()=>draw(0);
  draw(0);
}
function marketIdeaText(draft,id,use){
  return `${draft?draft+'\n\n':''}帮我写一集经营短剧，老板委托子都处理具体的财税或工商难题。老板有本事也有顾虑，让小都凭实际经办能力改变这门生意的走向。两人只说自己有理由知道的事，情绪和选择要接得上。${use}
请原创人物经历、冲突、对白和结局，只借鉴叙事方法。编号仅用于匹配，剧本和发布文案中不得出现样本编号或来源。参考样本 ${id}`;
}
function adoptedBrief(p,value){
  const pattern=new RegExp(marketMarker.source,'g');
  const source=[...new Set(((p.settings.production_brief||'').match(pattern)||[]).map(s=>s.match(/\d+$/)[0]))];
  const clean=String(value||'').replace(pattern,'').trim();
  const tail=source.length===1?'\n参考样本 '+source[0]:'';
  return clean.slice(0,1000-tail.length)+tail;
}
async function fillMarketIdea(button){
  const list=$('#marketList'),input=$('#simpleChatInput'),id=button?.dataset.id;
  if(state.dialogView!=='market-examples'||state.view!=='home'||!list?.contains(button)||button.disabled||
    list.closest('.market-examples').dataset.epoch!==String(state.dataEpoch)||!marketVideoId(id))return;
  const draft=list._draft;
  if(state.homeSending||state.homeCreateRequest||state.browserExport||!input||input.value!==draft||state.homeDraft!==draft){
    $('#marketMessage').textContent='创作状态已变化，已保留原稿。请重新打开同行样本。';return;
  }
  const message=marketIdeaText(draft,id,button.dataset.use);
  if(message.length>2000){$('#marketMessage').textContent='加上参考要求会超过 2000 字，已保留原稿。请先精简草稿。';return;}
  await closeDialog(true);
  state.shootPlan=null;state.homeIdeaKind='短剧';state.homeDirectorMode='reference';
  await handleSimpleAction('chat-fill',{dataset:{message}});refreshHomeFragments();
}

const practicalModes={
  duo:{label:'财税反转喜剧',heading:'老板刚拍板，小都翻开了账。',lead:'两个人用大白话聊一笔生意，半分钟讲个反转。',placeholder:'老板正准备做什么？小都查到了什么？也可以只给一个行业。',examples:[
    ['直播庆功酒','上周女装直播成交80万，退了40万。买家留下的衣服进价30万，上一场投流12万。老板开庆功酒，今晚准备再投12万。子都对账时查出光这几项就差两万。最后让老板把瓶口的金箔按回去。'],
    ['押金交两回','眼镜店老板接到新版加盟通知，准备再交一次开店保证金。小都拿签约时的回单核对同一家、同一笔保证金。拿老板刚盖好的付款章收尾。'],
    ['老客户免版费','包装厂老板给老客户拍胸脯说免版费，可这次换了新图。小都受托核价，翻出重新制版的报价。让老板亲手改掉那块免单牌。']
  ]},
  guide:{label:'办事指南',heading:'这件事，谁来办？',lead:'用大白话讲清楚，谁来办、带什么、去哪儿办，怎么算办好了。',placeholder:'例如，深圳公司开户前，怎么判断受益所有人备案的办理方式？',examples:[
    ['深圳受益人备案','深圳公司准备开对公户，银行问到受益所有人备案。怎么判断是否适用承诺免报？用股东里有一家公司的反例讲透条件，给深圳入口，区分开户和登记。'],
    ['换代账交接','小公司月中换代账，原代账交了几个压缩包。怎么按月份验收凭证、报表、回执，哪些缺件需要写进交接单？'],
    ['新店开账','新开一家花店，装修款有老板垫的，也有公司付的。第一次交资料给代账，怎么分开整理、标注缺失项，避免重复报销？']
  ]},
  answer:{label:'常见解惑',heading:'哪件事容易弄混？',lead:'先用大白话给个答案，再举个例子讲清楚。',placeholder:'例如，供应商要付款凭据，为什么不能直接把整月流水发过去？',examples:[
    ['流水还是回单','代账要上月完整流水，供应商只想核对昨天那笔货款。对公账户流水和电子回单能相互替代吗？拿同一笔定金做例子，说明给谁看什么，发错了怎么补。'],
    ['到账少了一笔','店铺后台显示一百笔订单，银行为什么只有一笔入账？用同一个结算批次解释合并打款与漏结的区别，给一个反例。'],
    ['退款算两遍','电商订单退款，平台结算已经扣过，财务又在对账表里减了一次。怎么从同一个订单号看出重复扣减？']
  ]},
  tutorial:{label:'跟做教学',heading:'跟着做一遍',lead:'一步一句大白话。做完看哪儿，卡住了怎么办。',placeholder:'想学什么？比如手机里的照片太多，怎么按月份整理？',examples:[
    ['邮储下载回单','教出纳用邮储企业手机银行找到昨天付给供应商的那一笔电子回单并下载，同一天给同一家付了两笔，怎样不拿错？没看到入口怎么查？'],
    ['网店对账','我接手一家网店，怎么用结算单和银行流水核清上月第一笔到账？给一个有退款和平台费的具体例子。'],
    ['找重复报销','教文具批发老板把两份报销表合在一起，怎么用日期、金额、票号筛出疑似重复项？用一笔同日同额但不是重复的例子验收。']
  ]}
};
function practicalChoice(kind=state.homeIdeaKind){
  return Object.keys(practicalModes).find(k=>practicalModes[k].label===kind)||'';
}
function practicalIntent(message,kind=state.homeIdeaKind,series=state.homeSeriesId,director=state.homeDirectorMode){
  if(series||!['','single','auto'].includes(director||''))return '';
  const explicit=practicalChoice(kind);
  if(explicit||kind)return explicit;
  const text=String(message||'').replace(/\s+/g,'').replace(/(?:别|不要|不做|不用|不写|不拍|不想|不要用|拒绝)(?:写|做|拍|用|搞)?(?:成|一[个篇条])?(?:经营短剧|短剧|故事|指南|解惑|教学|教程|办事指南|操作指南|跟做教学|常见解惑)/g,'');
  if(!companySpace()&&/(?:财税|经营)?反转喜剧/.test(text)&&!/(?:别|不要|不写|不拍|不做|不用|不想).{0,6}反转喜剧/.test(text))return 'duo';
  if(/短剧|对戏|情景剧|品牌介绍|经营故事/.test(text))return '';
  return /(?:答疑|解惑|常见问答)/.test(text)?'answer':/(?:教学|操作教程|实操演示|一步步教|手把手教|跟做|教程)/.test(text)?'tutorial':/(?:指南|办事攻略|操作手册)/.test(text)?'guide':'';
}
function practicalSwitcher(active){
  return '<div class="practical-switch" role="group" aria-label="创作形式">'+[['','自由创作'],...Object.entries(practicalModes).filter(([key])=>!companySpace()||key!=='duo').map(([key,m])=>[key,key==='duo'?'反转喜剧':m.label])].map(([key,label])=>
    '<button type="button" data-action="practical-switch" data-id="'+key+'" aria-pressed="'+(key===active)+'"'+(state.homeSending?' disabled':'')+'>'+label+'</button>').join('')+'</div>';
}
function practicalOverview(active,slot){
  const m=practicalModes[active];
  const heading='<h1>'+m.heading+'</h1><p>'+m.lead+'</p>';
  if(slot==='heading')return heading;
  return (slot==='options'?'':heading)+'<div class="crisis-choices practical-examples">'+m.examples.map(([label,message])=>
    '<button type="button" data-action="chat-fill" data-kind="'+m.label+'" data-director-mode="single" data-message="'+esc(message)+'"'+(state.homeSending?' disabled':'')+'>'+label+icon('chevron-right')+'</button>').join('')+'</div>';
}
function studioOverview(slot='all'){
  const mode=directorModeFor(state.homeDirectorMode,state.homeSeriesId),s=seriesFor(state.homeSeriesId);
  const active=practicalChoice(),switcher=!s&&['single','auto'].includes(mode.id)?practicalSwitcher(active):'';
  if(active&&switcher)return (slot==='heading'?'':switcher)+practicalOverview(active,slot);
  const copy={
    single:'一条视频讲清一件事。小都默认用大白话写。',
    series:s?.premise||'选一个系列，延续角色关系和未完的事。',
    auto:'给小都一个想法，用大白话写稿、排分镜。',
    trend:'先看看同行怎么拍、大家怎么评，再选你想讲的。',
    leads:'说说你想接什么活，小都帮你讲清能帮客户做什么。',
    reference:'借鉴你选的讲法，换一组人物，讲个新故事。'
  };
  const heading=companySpace()?'<h1>这次想拍点什么？</h1><p>'+esc(state.current_user.company)+' · 按你的行业和演员，用大白话写。</p>':
    '<h1>'+esc(s?.title||'今天拍什么？')+'</h1><p>'+esc(s?.premise||copy[mode.id])+'</p>';
  if(slot==='heading')return heading;
  const head=slot==='options'?'':heading;
  if(companySpace()){
    const examples=state.moreExamples?[
      ['幕后花絮','写一条轻松的短剧。员工第一次独自接待客人，看着熟练，转身却偷偷看了一眼手心的笔记。'],
      ['客户常问','写一条口播，挑顾客第一次接触我们时容易误会的事，用身边的东西打个比方。只说我提供过的事实。','口播'],
      ['品牌故事','拍一条公司介绍，讲一件顾客最关心的事，用我们实际做过的事解释。没提供的经历别编。','服务介绍']
    ]:[
      ['顾客进门','写条短剧，顾客进门就问多少钱。店员没有急着报个价，先问他打算怎么用。用一个细节让两个人都换个想法。'],
      ['演示产品','做一条口播，选我们产品的一个功能，像在柜台边教朋友一样说怎么用、哪里容易弄错。','口播'],
      ['生活故事','写条生活短剧。妈妈说旧手机用得好好的，不肯换。直到儿子发现，那里面留着一段爸爸的语音。']
    ];
    return switcher+head+
      '<div class="crisis-choices">'+examples.map(([label,message,kind='短剧'])=>'<button type="button" data-action="chat-fill" data-kind="'+kind+'" data-director-mode="single" data-message="'+esc(message)+'"'+(state.homeSending?' disabled':'')+'>'+label+'</button>').join('')+
      '<button type="button" data-action="swap-examples"'+(state.homeSending?' disabled':'')+'>'+icon('refresh')+'换示例</button></div>';
  }
  const themes=!state.moreExamples?[
    ['千里接单','把《千里接单》的建筑公司之谜写成税务普法短剧。三家建筑公司注册在深圳，工程都在两千多公里外，开票额都接近 500 万元，开票 IP 一样。异地施工本身很常见，这些只是疑点。稽查人员查到注册地没人办公，三家公司没干工程却开了发票。钱进账后很快又转走，扣掉手续费后转进税务代理的账户。她先辩解是客户需求、合理筹划，最后承认想多挣点钱。税务代理被移送公安机关，139 家下游企业同步立案检查。用大白话演出他们怎么一步步查清楚，保留处理结果。'],
    ['爸爸学拍照','写一条家庭短剧。爸爸一直催女儿教他用手机拍照。直到她看见爸爸的相册才明白，他想给一直在拍全家福的她，补一张照片。对白像家里人聊天，结尾用一个动作。'],
    ['收衣服的窍门','写一条口播，衣服晾了一天，袖口怎么还湿着？拿一件衬衫做给我看，说清怎么晾、怎么摸一摸检查。用大白话。','口播']
  ]:[
    ['逃税追责','帮我写一集经营短剧，老板隐瞒销售、虚假申报，怕因逃税坐牢。让他在最害怕的时候做出一次自私的选择。子都的小都受托查账，当面拿出他无法回避的证据，逼他自己承担后果。用新的行业和人物经历，不预判刑责。'],
    ['破产危机','帮我写一集经营短剧，老板一次错误决策让公司濒临破产。他又想孤注一掷，子都的小都当面查清这笔生意的资金缺口。让老板亲手放弃他最舍不得的东西。换个行业和具体业务，不靠突然到账解围。'],
    ['出狱之后','帮我写一集经营短剧。老板因逃税罪被法院判刑，判决已生效，服刑完毕后他第一次来子都办交接。他以为自己那笔账还清了。小都翻出一笔替他撑住公司的钱，迫使他当面承认另一个人的付出，改掉一个自私的决定。原创行业和经历，只演老板与小都，不推算刑期。']
  ];
  const choices=!s&&['single','auto'].includes(mode.id)?'<div class="crisis-choices">'+themes.map(([label,message,kind='短剧'])=>
    '<button type="button" data-action="chat-fill" data-kind="'+kind+'" data-director-mode="single" data-message="'+esc(message)+'"'+(state.homeSending?' disabled':'')+'>'+esc(label)+'</button>').join('')+
    '<button type="button" data-action="swap-examples" title="切换内置示例，不调用模型"'+(state.homeSending?' disabled':'')+'>'+icon('refresh')+'换示例</button></div>':'';
  return switcher+head+choices;
}
function studioModelLinks(){
  return '<div class="studio-model-nav" aria-label="选择服务">'+[['llm','剧本创作','script'],['tts','人物配音','audio'],['happywan','视频生成','video']].map(([id,label,symbol])=>
    '<button type="button" class="studio-model-link" data-action="provider-jump" data-id="'+id+'">'+icon(symbol)+'<span>'+label+'</span><b data-service-badge="'+id+'">'+esc(providerConnectionLabel(id))+'</b></button>').join('')+'</div>';
}
function studioLedger(reports){
  const totals={views:0,inquiries:0,appointments:0,contracts:0,count:0};
  for(const r of reports){
    if(!r?.views||!outcomeFields.every(([k])=>Number.isSafeInteger(r[k])&&r[k]>=0))continue;
    totals.count++;
    for(const [k] of outcomeFields)totals[k]+=r[k];
  }
  return totals;
}
function studioStatistics(entries){
  const totals=studioLedger(entries.map(row=>row.report));
  if(!totals.count)return '<p class="studio-empty">在作品发布后填写播放量、有效咨询、预约和签约，查看每千次播放带来的业务。</p>';
  return '<div class="studio-totals">'+outcomeFields.map(([k,label])=>'<div><span>'+label+'</span><strong>'+marketCount(totals[k])+'</strong><small>'+(k==='views'?totals.count+' 部已填播放量':esc(outcomeRate(totals[k],totals.views))+' / 千次播放')+'</small></div>').join('')+'</div>';
}
// The library uses the same workspace metadata and revision checks as history.
// No video requests or model work are needed to search or sort the list.
function studioShelfEntries(){
  const actors=new Map(state.actors.map(a=>[a.id,a.name]));
  const active=new Set(state.jobs.filter(j=>['running','queued'].includes(j.status)).map(j=>j.project_id));
  return sortedConversations().filter(p=>!state.deletedProjectIds.has(p.id)).map(p=>{
    const outputs=currentOutputs(p.id);
    const unsaved=state.project?.id===p.id&&(state.dirty||state.conflict||state.saving);
    const final=!unsaved&&outputs.find(out=>currentFinalMatches(p,out));
    const scenes=p.scenes||[],script=p.script||{},title=conversationTitle(p),mode=directorMode(p);
    const label=active.has(p.id)?'制作中':final?'有成片':outputs.length?'有旧版':scenes.length?'有分镜':script.body?'有剧本':'构思中';
    const group=[episodeTag(p),mode].filter(Boolean).join(' · ');
    const cast=new Set([...(p.settings?.cast_actor_ids||[]),p.settings?.presenter_actor_id]);
    for(const s of scenes){
      cast.add(s.actor_id);
      for(const id of s.direction?.visible_actor_ids||[])cast.add(id);
    }
    const names=[...cast].map(id=>actors.get(id)).filter(Boolean);
    const lines=[script.title,script.hook,script.body,script.cta,...scenes.map(s=>s.text),p.settings?.production_brief,p.name,...names]
      .filter(s=>typeof s==='string'&&s.trim()&&s.trim()!==title);
    const imports=outputs.filter(o=>o.kind==='reference');
    const search=workSearchText([title,group,p.format,...lines,script.replay?.source?.id,script.replay?.source?.title,...imports.map(o=>o.result.name)].join(' '));
    const date=value=>Date.parse(value)||0;
    return {p,label,title,group,mode,search,lines,download:safeUrl(final?.result?.video_url),
      updated:Math.max(date(p.updated_at||p.created_at),...imports.map(o=>date(o.created_at))),created:date(p.created_at)};
  }).sort((a,b)=>a.p.pinned_at||b.p.pinned_at?
    Number(Boolean(b.p.pinned_at))-Number(Boolean(a.p.pinned_at)):b.updated-a.updated);
}
function studioShelfSnippet(lines,terms){
  const line=terms.length?lines.find(s=>terms.some(t=>s.toLowerCase().includes(t))):null;
  const text=(line||lines[0]||'').trim().replace(/\s+/g,' ');
  const index=line?Math.min(...terms.map(t=>text.toLowerCase().indexOf(t)).filter(i=>i>=0)):0;
  const start=Math.max(0,index-12);
  return (start?'…':'')+text.slice(start,start+96)+(text.length>start+96?'…':'');
}
function projectArtwork(p){
  const image=(p.scenes||[]).map(s=>asset(s.asset_id)).find(a=>a?.kind==='image'&&safeUrl(a.url));
  const person=p.scenes?.find(s=>s.actor_id)?.actor_id||p.settings?.presenter_actor_id;
  const portrait=creativeActorPortrait(state.actors.find(a=>a.id===person),p);
  const url=safeUrl(image?.url)||portrait;
  return {url,portrait:!!url&&(url===portrait||url.includes('/media/seed/actors/'))};
}
function studioShelfCard(row,terms,reportState,sort){
  const {p,label,title,group,lines,download,report}=row;
  const id=esc(p.id),name=esc(title),pinned=Boolean(p.pinned_at),pinLabel=pinned?'取消置顶':'置顶';
  const symbol={'有成片':'play','制作中':'clock','有分镜':'slate','有旧版':'history','构思中':'spark','有剧本':'script'}[label];
  const date=sort==='created'?p.created_at:row.updated?new Date(row.updated).toISOString():p.updated_at||p.created_at;
  const meta=[group,p.scenes?.length?p.scenes.length+' 镜':'',date?(sort==='created'?'创建于 ':'')+fmtDate(date):''].filter(Boolean);
  const note=studioShelfSnippet(lines,terms);
  const metrics=row.filled?`<small class="shelf-metrics">${marketCount(report.views)} 次播放 · ${marketCount(report.inquiries)} 次咨询</small>`:'';
  return `<article class="shelf-work" data-stage="${label}">
    ${window.Showroom?.poster(row,projectArtwork,icon,esc,note)||''}
    <button type="button" class="shelf-stage" data-action="open-project" data-id="${id}" aria-label="打开${name}，${label}">${icon(symbol)}${label}</button>
    <div class="shelf-copy">
      <button type="button" class="studio-title" data-action="open-project" data-id="${id}" title="${name}">${name}</button>
      ${note?`<p>${esc(note)}</p>`:''}
      <small>${esc(meta.join(' · '))}</small>${metrics}
    </div>
    <button type="button" class="shelf-pin" data-shelf-pin="${id}" aria-pressed="${pinned}" title="${pinLabel}" aria-label="${pinLabel}${name}"${state.historyMetadataBusy.has(p.id)?' disabled':''}>${icon('pin')}</button>
    <div class="shelf-actions">
      <button type="button" data-action="project-fork" ${toolContext(p)}>做个副本</button>
      ${download?`<a href="${esc(download)}" aria-label="下载${name}当前成片" title="下载当前成片" download>${icon('download')}下载</a>`:''}
      <button type="button" data-action="studio-report" data-id="${id}">${reportState!=='ready'?'复盘':row.filled?'查看复盘':'填复盘'}</button>
      <button type="button" class="shelf-open" data-action="open-project" data-id="${id}">${download||label==='制作中'?'打开作品':'继续创作'}${icon('chevron-right')}</button>
    </div></article>`;
}
async function openStudioLibrary({resume=false,organize=false}={}){
  if(state.dialogView&&!(window.StudioLayers&&state.dialogView==='jump')||state.browserExport||state.homeSending)return;
  const view=state.view,space=workspaceIdentity();
  let entries=studioShelfEntries(),reports=new Map(),reportState=entries.length?'loading':'ready';
  const options=items=>items.map(name=>'<option value="'+esc(name)+'">'+esc(name)+'</option>').join('');
  const body=`<div id="studioShelf" class="studio-library${entries.length?'':' no-works'}">
    <aside class="sv-rail" aria-label="作品导航">
      <strong class="sv-heading">制作进度</strong>
      <div id="shelfStages" class="shelf-stages" role="group" aria-label="按进度快速查看"></div>
      <div class="sv-views">
        <button type="button" data-sv="manage" aria-haspopup="dialog">${icon('folder')}常用筛选<span></span>${icon('chevron-right')}</button>
        <div id="svSaved"></div>
      </div>
      <div class="ms-links"><button type="button" data-action="content-calendar">${icon('calendar')}内容日历</button><button type="button" data-action="post-studio" data-collection="posts">${icon('image')}我的图文</button><button type="button" data-action="media-library">${icon('folder')}素材库</button></div>
    </aside>
    <section class="sv-results" aria-label="查找作品">
    <div id="shelfHistory" hidden>
      <span id="shelfHistoryText"></span>
      <button type="button" id="shelfResume">${icon('history')}回到上次</button>
      <button type="button" id="shelfForget" aria-label="忘记上次的作品筛选和位置">忘记</button>
    </div>
    <div class="shelf-filters">
      <label class="shelf-search">${icon('search')}<input id="studioSearch" type="search" maxlength="100" autocomplete="off" placeholder="搜标题、台词、演员或系列" aria-label="搜标题、台词、演员或系列"></label>
      <select id="studioMode" aria-label="按创作方向筛选"><option value="">全部方向</option>${options([...new Set(entries.map(r=>r.mode))])}</select>
      <select id="studioFilter" aria-label="按制作阶段筛选"><option value="">全部进度</option>${options(['构思中','有剧本','有分镜','制作中','有成片','有旧版'])}<option data-needs-report disabled>已填复盘</option><option data-needs-report disabled>待填复盘</option></select>
      <select id="studioOrder" aria-label="作品排序"><option value="">置顶优先</option><option value="updated">最近修改</option><option value="created">最近创建</option><option value="views" data-needs-report disabled>播放最多</option><option value="inquiries" data-needs-report disabled>咨询最多</option></select>
    </div>
    <div class="shelf-controls">
      <button type="button" id="studioPins" aria-pressed="false">${icon('pin')}只看置顶 <span></span></button>
      ${window.Showroom?.selector(icon)||''}
      <span id="studioCount" role="status"></span><button type="button" id="studioClear" hidden>清空筛选</button>
      <button type="button" data-sv="new" aria-haspopup="dialog" hidden>${icon('plus')}保存筛选</button>
    </div>
    <div id="studioSummary"></div><div id="studioProjects"></div></section>
  </div>`;
  toggleHistory(false);
  const footer='<button type="button" class="btn" data-action="works-section" data-id="tasks">'+icon('clock')+'制作任务</button>'+
    '<button type="button" class="btn" data-action="works-section" data-id="deleted">'+icon('trash')+'已删除</button>'+
    '<button type="button" class="btn" data-action="close-dialog">关闭</button>';
  showDialog('作品与复盘',body,footer,{view:'studio-library',iconName:'outcomes',width:1240});
  const shelf=$('#studioShelf'),search=$('#studioSearch'),filter=$('#studioFilter'),mode=$('#studioMode'),order=$('#studioOrder');
  const pins=$('#studioPins'),clear=$('#studioClear'),summary=$('#studioSummary'),projects=$('#studioProjects');
  const current=()=>state.dialogView==='studio-library'&&shelf===$('#studioShelf')&&view===state.view&&space===workspaceIdentity()&&!document.body.hasAttribute?.('data-space-changed');
  window.Showroom?.attach({shelf,key:scopedKey('xiaodu-work-view')+'@'+(state.current_user?.id||''),entries:()=>entries,
    valid:()=>shelf.isConnected&&space===workspaceIdentity()&&!document.body.hasAttribute?.('data-space-changed'),icon,esc,ask:confirmAction,fail:toast,cover:projectArtwork,enter:selectProject,
    cut:(valid,start)=>openCutSuite({valid,start}),
    compare:(p,video,valid)=>compareFilms(p,video,null,valid),
    canCompare:p=>comparisonCuts(p).length>1,
    review:(row,valid,initialMs,onReviewPosition)=>{
      const p=row.p;
      const same=()=>valid()&&workspaceIdentity()===space&&!state.deletedProjectIds.has(p.id)&&
        state.projects.some(item=>item.id===p.id&&item.revision===p.revision)&&
        !(state.project?.id===p.id&&(state.dirty||state.conflict||state.saving));
      const output=row.download&&currentOutputs(p.id).find(j=>currentFinalMatches(p,j)&&safeUrl(j.result?.video_url)===row.download);
      if(!same()||row.download&&!output)return toast('作品刚有变化，保存后重新打开作品库再试。');
      const clips=timelineVideos(p),timelineReady=!!clips.length&&clips.every(c=>clipVideoMedia(c)&&!p.scenes?.find(s=>s.id===c.scene_id)?.media_stale&&!c.stale);
      window.XiaoduDeliveryKit.open({project:p,actors:state.actors,assets:state.assets,account:state.current_user?.id,
        space,valid:same,output,timelineReady,initialMs,onReviewPosition,api,openCutSuite,tab:'notes'});
    },
    source:p=>({title:cutRoomTitle(p)||conversationTitle(p),format:p.format==='口播'?'口播':undefined,
      text:simpleScriptLines(p).map(l=>p.format==='口播'||!l.speaker?l.text:l.speaker+'：'+l.text).join('\n')}),
    check:original=>handleSimpleAction('source-check',{dataset:{},original})});
  let page=1;
  const pageSize=18;
  let savedViews;
  const render=anchor=>{
    const terms=workSearchTerms(search.value),kind=filter.value;
    const pinned=pins.getAttribute('aria-pressed')==='true';
    const available=entries.filter(r=>(!pinned||r.p.pinned_at)&&(!mode.value||r.mode===mode.value)&&terms.every(t=>r.search.includes(t)));
    const stages=$('#shelfStages');
    if(stages){
      const counts=new Map();
      for(const r of available)counts.set(r.label,(counts.get(r.label)||0)+1);
      const stage=(label,value,n)=>'<button type="button" data-stage-filter="'+value+'" aria-pressed="'+(kind===value)+'">'+icon(({'构思中':'spark','有剧本':'script','有分镜':'slate','制作中':'clock','有成片':'play','有旧版':'history'})[value]||'layout')+label+' <b>'+n+'</b></button>';
      stages.innerHTML=stage('全部','',available.length)+['构思中','有剧本','有分镜','制作中','有成片','有旧版']
        .filter(name=>counts.has(name)||name===kind).map(name=>stage(name,name,counts.get(name)||0)).join('');
      stages.hidden=!entries.length;
    }
    const rows=available.map(r=>{
        const report=reports.get(r.p.id);
        return {...r,report,filled:Boolean(report?.version>0||report?.views>0)};
      }).filter(r=>!kind||r.label===kind||(kind==='已填复盘'&&r.filled)||(kind==='待填复盘'&&r.label==='有成片'&&!r.filled));
    const sort=order.value;
    if(sort==='updated'||sort==='created')rows.sort((a,b)=>b[sort]-a[sort]);
    if(sort==='views'||sort==='inquiries')rows.sort((a,b)=>(b.report?.[sort]||0)-(a.report?.[sort]||0)||Number(b.filled)-Number(a.filled)||b.updated-a.updated);
    $('span',pins).textContent=String(entries.filter(r=>r.p.pinned_at).length);
    $('#studioCount').textContent=rows.length===entries.length?'共 '+entries.length+' 部':'找到 '+rows.length+' / '+entries.length+' 部';
    clear.hidden=!(terms.length||kind||mode.value||pinned||order.value);
    savedViews?.sync();
    for(const el of $$('[data-needs-report]',shelf))el.disabled=reportState!=='ready';
    summary.innerHTML=reportState==='loading'?'<span role="status">正在读取复盘…</span>':reportState==='error'?
      '<span role="status">暂时没读到复盘，作品仍可打开。</span> <button type="button" data-shelf-retry>重新读取</button>':
      rows.some(r=>r.report?.views>0)?studioStatistics(rows):'';
    const index=anchor?rows.findIndex(row=>row.p.id===anchor):-1;
    if(index>=0)page=Math.floor(index/pageSize)+1;
    const batch=workBatch(rows,page,pageSize);page=batch.page;
    projects.innerHTML=batch.rows.map(r=>studioShelfCard(r,terms,reportState,sort)).join('')+workPager(batch,'作品与复盘')||
      (entries.length?'<div class="studio-empty">没找到作品，换个关键词试试。<button type="button" data-shelf-reset>清空筛选</button></div>':
      '<div class="studio-empty first-work"><strong>还没有视频作品</strong><p>开始创作后，剧本、分镜和成片都会留在这里。</p><button type="button" data-action="go-home">开始创作</button></div>');
  };
  const history=window.LibraryResume?.attach({shelf,projects,scroll:$('#dialogBody'),search,filter,mode,order,pins,
    current,space,entries:()=>entries,page:()=>page,status:()=>reportState,
    restore:(value,id)=>{page=value;render(id);},resume});
  let reportPending=false,needsPaint=false;
  async function loadReports(){
    if(!entries.length||reportPending)return;
    reportPending=true;reportState='loading';render();
    try{
      const result=await api('/outcomes',{signal:globalThis.AbortSignal?.timeout?.(15000)});
      const items=result.reports||[result,...result.others];
      const next=new Map(items.map(item=>[item.project_id,item]));
      // A save can complete while an older aggregate is still in flight.
      for(const [id,item] of reports)if(item.version>(next.get(id)?.version||0))next.set(id,item);
      reports=next;reportState='ready';
    }catch{
      reportState='error';
    }finally{
      reportPending=false;
    }
    if(!current()){needsPaint=true;return;}
    render();history?.ready();
  }
  const applyFilters=e=>{if(e?.isComposing)return;page=1;render();$('#dialogBody').scrollTop=0;history?.changed();};
  const reset=()=>{
    search.value=filter.value=mode.value=order.value='';
    pins.setAttribute('aria-pressed','false');
    applyFilters();search.focus();
  };
  $('#shelfStages')?.addEventListener('click',ev=>{
    const b=ev.target.closest('[data-stage-filter]');if(!b||!current())return;
    filter.value=b.dataset.stageFilter;applyFilters();
    $('#shelfStages [aria-pressed=true]')?.focus({preventScroll:true});
  });
  search.addEventListener('input',applyFilters);
  search.addEventListener('compositionend',applyFilters);
  for(const el of [filter,mode,order])el.addEventListener('change',applyFilters);
  pins.addEventListener('click',()=>{
    pins.setAttribute('aria-pressed',String(pins.getAttribute('aria-pressed')!=='true'));applyFilters();
  });
  clear.addEventListener('click',reset);
  summary.addEventListener('click',event=>{if(event.target.closest('[data-shelf-retry]'))return loadReports();});
  projects.addEventListener('click',async event=>{
    if(event.target.closest('[data-shelf-reset]'))return reset();
    const pager=event.target.closest('[data-work-page]');
    if(pager&&!pager.disabled&&current()){
      page=Number(pager.dataset.workPage);render();$('#dialogBody').scrollTop=0;history?.changed();
      $('.studio-title',projects)?.focus({preventScroll:true});return;
    }
    const button=event.target.closest('[data-shelf-pin]');
    if(!button||button.disabled||!current())return;
    const id=button.dataset.shelfPin;
    button.disabled=true;
    try{await toggleConversationPin(id);}
    catch(error){if(current())toast(error.message);}
    if(!current())return;
    const refocus=button===document.activeElement||document.activeElement===document.body;
    entries=studioShelfEntries();
    if(order.value===''&&entries.find(row=>row.p.id===id)?.p.pinned_at)page=1;
    render();
    if(refocus)($$('[data-shelf-pin]',projects).find(el=>el.dataset.shelfPin===id)||pins).focus();
  });
  const owner=$('#workspaceDialog');
  const refreshShelf=()=>{
    if(!current())return;
    const fresh=studioShelfEntries();
    const changed=fresh.length!==entries.length||fresh.some((e,i)=>{
      const old=entries[i];
      return old.p.id!==e.p.id||old.p.revision!==e.p.revision||old.p.pinned_at!==e.p.pinned_at||
        old.label!==e.label||old.title!==e.title||old.mode!==e.mode||old.download!==e.download||
        old.updated!==e.updated||old.search!==e.search;
    });
    if(changed){
      entries=fresh;
      const prior=mode.value;
      mode.innerHTML='<option value="">全部方向</option>'+options([...new Set([...entries.map(r=>r.mode),prior].filter(Boolean))]);
      mode.value=prior;
      shelf.classList.toggle('no-works',!entries.length);
    }
    if(changed||needsPaint){
      needsPaint=false;render();if(!reportPending)history?.ready();
    }
    savedViews?.sync();
  };
  shelf.addEventListener('shelf-jobs',refreshShelf);
  if(owner?._shelfResume)owner.removeEventListener('studio-resume',owner._shelfResume);
  if(owner?._shelfReport)owner.removeEventListener('shelf-report',owner._shelfReport);
  if(owner){
    owner.addEventListener?.('studio-resume',owner._shelfResume=refreshShelf);
    owner.addEventListener?.('shelf-report',owner._shelfReport=({detail:item})=>{
      if(!current()||!item?.project_id)return;
      reports.set(item.project_id,item);render();
      if(reportState==='error')void loadReports();
    });
  }
  savedViews=window.ShelfViews?.attach({shelf,api,icon,esc,search,filter,order,mode,pins,applyFilters,current,
    reportState:()=>reportState,loadReports,organize,entries:()=>entries,reports:()=>reports,terms:workSearchTerms});
  if(entries.length)await loadReports();else render();
}
function creativeInspirationMarkup(){
  const skills=[
    {title:'口播创作',note:'像聊天一样讲清楚',tone:'cyan',image:'talk-studio',symbol:'audio',message:'帮我用大白话写一条口播。明明衣柜塞满了，出门怎么还是找不到衣服穿？就拿一件常穿的衬衫举例，讲讲怎么收拾才好找。'},
    {title:'情景短剧',note:'看小都怎样扳回局面',tone:'violet',image:'shop-story',symbol:'video',message:'帮我写一条经营情景短剧，让两位人物同框互动。一位强势老板请子都办一件具体的财税或工商业务，小都是受托的外部财税顾问。老板敢这样做有自己的道理，也有一件不愿明说的难处。让小都靠专业经办拿回主动，让观众看得出老板为什么改变决定。说话像生意场上的熟人，留一点没说破的心思。'},
    {title:'小故事',note:'小事里藏个转折',tone:'amber',image:'story-comic',symbol:'book',message:'用大白话讲个小故事。搬家那天，女儿想扔掉一把旧椅子，爸爸怎么也不肯。直到她把椅子翻过来，看见了底下那行字。'},
    {title:'服务介绍',note:'让客户认识你',tone:'mint',image:'brand-film',symbol:'spark',message:'帮我写一条服务介绍，围绕客户的真实需要说明财税代理或工商代办能提供的帮助。'},
    {title:'从参考开始',note:'带上图片或素材',tone:'rose',image:'brand-film',symbol:'image',action:'chat-upload'},
    {title:'找选题',note:'一起找创作方向',tone:'blue',image:'talk-studio',symbol:'search',message:'帮我想 3 个适合财税账号起号的选题。从不同行业老板委托子都做的具体业务中选，换掉重复的误判、人物关系和解决方式。写出老板急着要办什么，最怕失去什么，为什么需要找子都。'}
  ];
  if(companySpace()){
    skills[1].note='把一件小事演出来';
    skills[1].message='拍一条情景短剧。新来的员工第一次接待顾客，没想到被问住了。用一个动作演出他后来是怎么想明白的。';
    skills[3].message='按我的公司资料写一条服务介绍，有人上门问具体能帮什么忙，举个例子说清楚。不虚构案例、价格或资质。';
    skills[5].message='根据本公司介绍和目标观众，帮我想三个不同角度的短视频选题。';
  }
  return `<div class="creative-inspiration creative-discovery">
    <section class="creative-skills" aria-labelledby="creativeSkillsTitle">
      <div class="section-row"><h2 id="creativeSkillsTitle">选择内容形式</h2><button type="button" class="btn small studio-ideas" data-action="chat-fill" data-director-mode="trend" data-kind="短剧" data-message="${esc(skills[5].message)}">${icon('search')} 找选题</button>${companySpace()?'':`<button type="button" class="btn small market-open" data-action="market-examples" aria-haspopup="dialog">${icon('outcomes')} 同行样本</button>`}</div>
      <div class="creative-skill-grid">${[skills[1],skills[0],skills[2],skills[3]].map(skill=>`<button type="button" data-kind="${esc(skill.title==='情景短剧'?'短剧':skill.title==='口播创作'?'口播':skill.title)}" class="creative-skill" data-tone="${skill.tone}" data-action="${skill.action||'chat-fill'}"${skill.message?` data-message="${esc(skill.message)}"`:''}><img class="skill-photo" src="/creative/${skill.image}.webp" alt="" loading="lazy"><span class="skill-visual"><span class="skill-symbol">${icon(skill.symbol)}</span></span><span class="skill-copy"><strong>${skill.title}</strong><small>${skill.note}</small></span></button>`).join('')}</div>
    </section>
    <section class="creative-gallery" aria-labelledby="creativeGalleryTitle" id="homeInspirationFeed">${homeInspirationFeedMarkup()}</section>
  </div>`;
}
function emptyHomeInspiration(){return {items:[],loading:false,error:'',controller:null};}
function discardHomeInspiration(){
  const feed=state.homeInspiration;
  state.inspirationSeriesId='';
  state.inspirationIndustryId='';
  if(!feed.loading&&!feed.items.length&&!feed.error)return;
  state.homeInspiration=emptyHomeInspiration();
  state.creativeInspirationFilter='all';
  feed.controller?.abort();
}
function homeInspirationFeedMarkup(){
  const feed=state.homeInspiration,filter=state.creativeInspirationFilter||'all';
  const lesson=practicalChoice(),chosen=!lesson&&seriesFor(state.inspirationSeriesId),selected=chosen?.id||'';
  const industry=state.inspirationIndustryId,changedIndustry=industry!==(feed.industry_id||'');
  const switching=changedIndustry||selected!==(feed.series_id||'');
  const ready=providerReady('llm');
  const seriesSelector=!lesson&&state.series_catalog.length?`<select class="series-filter" id="inspirationSeries" aria-label="按系列筛选灵感"${feed.loading?' disabled':''}>${seriesOptions(selected,'全部系列')}</select>`:'';
  const industrySelector=state.industry_catalog.length?`<select class="series-filter" id="inspirationIndustry" aria-label="选择灵感行业"${feed.loading?' disabled':''}><option value="">跨行业</option>${state.industry_catalog.map(item=>`<option value="${esc(item.id)}"${item.id===industry?' selected':''}>${esc(item.name)}</option>`).join('')}</select>`:'';
  const label=feed.loading?'生成中…':changedIndustry?'生成灵感':switching&&chosen?'生成本系列':feed.error?'重新生成':feed.items.length?'换一组':'生成灵感';
  const action=ready
    ?`<button type="button" class="btn small inspiration-refresh" data-action="inspiration-refresh" aria-disabled="${feed.loading}"${feed.loading?' disabled':''}>${icon(feed.items.length||feed.error?'refresh':'spark')} ${label}</button>`
    :'<button type="button" class="btn small" data-view="settings">模型设置</button>';
  const heading=`<div class="section-row series-idea-heading"><h2 id="creativeGalleryTitle">${lesson?practicalModes[lesson].label+' · ':''}灵感参考</h2>${industrySelector}${seriesSelector}${action}</div>`;
  if(!ready)return heading+'<div class="idea-notice">连接创作模型后，就能生成灵感。</div>';
  if(feed.error&&!switching)return heading+`<div class="idea-notice" role="alert">${esc(feed.error)}</div>`;
  if(feed.loading)return heading+'<div class="idea-notice" role="status">小都正在生成新灵感…</div>';
  if(changedIndustry)return heading+'<div class="idea-notice" role="status">点击「生成灵感」按当前选择创作。</div>';
  const items=feed.items.filter(item=>!chosen||item.series_id===selected);
  if(!items.length&&lesson)return heading+'<div class="idea-notice">点击「生成灵感」，按当前行业写六个能实际解决的问题。</div>';
  if(!items.length)return heading+(chosen?`<div class="idea-notice">${esc(chosen.premise)}　点击「生成本系列」查看新灵感。</div>`:'<div class="idea-notice">点击「生成灵感」后才会调用创作模型，按实际用量计费。</div>');
  const tones={'财税反转喜剧':'amber','办事指南':'mint','常见解惑':'violet','跟做教学':'cyan','口播':'cyan','情景剧':'violet','短剧':'rose','小故事':'mint','服务介绍':'amber'};
  const kinds=Object.keys(tones).filter(k=>items.some(item=>item.kind===k));
  return heading+`
    <div class="creative-gallery-filters" role="group" aria-label="灵感类型"${kinds.length>1?'':' hidden'}>${['all',...kinds].map(value=>`<button type="button" class="inspiration-filter" data-action="inspiration-filter" data-id="${value}" aria-pressed="${filter===value}">${value==='all'?'全部':value}</button>`).join('')}</div>
    <div class="creative-gallery-grid live-ideas">${items.map(item=>`
      <button type="button" class="inspiration-card" data-tone="${tones[item.kind]}" data-kind="${esc(item.kind)}" data-inspiration="${esc(item.id)}" data-series-id="${esc(item.series_id)}" data-action="chat-fill" data-message="${esc(item.message)}"${filter!=='all'&&filter!==item.kind?' hidden':''}>
        <span class="idea-kind">${esc([item.industry,item.kind,seriesFor(item.series_id)?.title].filter(Boolean).join(' · '))}${icon('spark')}</span>
        <strong>${esc(item.title)}</strong><span class="idea-summary">${esc(item.note)}</span>
      </button>`).join('')}</div>`;
}
function refreshHomeInspiration(){
  if(state.view!=='home')return;
  const node=$('#homeInspirationFeed');if(!node)return;
  const refocus=node.contains?.(document.activeElement)&&document.activeElement?.dataset?.action==='inspiration-refresh';
  node.innerHTML=homeInspirationFeedMarkup();
  if(refocus)node.querySelector?.('[data-action="inspiration-refresh"]')?.focus({preventScroll:true});
}
// This paid operation is invoked only by the inspiration button.
async function loadHomeInspiration(){
  if(state.view!=='home'||state.homeSending)return;
  if(!providerReady('llm')){discardHomeInspiration();refreshHomeInspiration();return;}
  const feed=state.homeInspiration;
  if(feed.loading)return;
  const avoid=feed.items.map(item=>item.title);
  const previous_industries=[...new Set(feed.items.map(item=>item.industry).filter(Boolean))];
  const lesson=practicalChoice(),series_id=lesson?undefined:seriesFor(state.inspirationSeriesId)?.id;
  const industry_id=state.inspirationIndustryId;
  feed.series_id=series_id;feed.industry_id=industry_id;state.creativeInspirationFilter='all';
  feed.controller=typeof AbortController==='function'?new AbortController():null;
  feed.loading=true;feed.error='';feed.items=[];refreshHomeInspiration();
  try{
    const data=await api('/inspiration',{method:'POST',data:{avoid,...(lesson==='duo'?{comedy_mode:'duo'}:lesson?{practical_mode:lesson}:{}),...(state.homeDirectorMode?{director_mode:state.homeDirectorMode}:{}),...(series_id?{series_id}:{}),...(industry_id?{industry_id}:previous_industries.length?{previous_industries}:{})},signal:feed.controller?.signal});
    if(feed!==state.homeInspiration||state.view!=='home')return;
    if(!Array.isArray(data?.items)||!data.items.length||data.items.some(item=>!(lesson?[practicalModes[lesson].label]:['口播','情景剧','短剧','小故事','服务介绍']).includes(item?.kind)||!item.title||!item.message||series_id&&item.series_id!==series_id))
      throw new Error('本次灵感不完整，请重新生成。');
    feed.items=data.items;
  }catch(error){
    if(feed!==state.homeInspiration||state.view!=='home')return;
    feed.error=error.message||'灵感生成失败，请重试。';
  }finally{
    if(feed===state.homeInspiration){feed.controller=null;feed.loading=false;refreshHomeInspiration();}
  }
}
// Only an actual brief may skip discussion. A pasted case can also be a
// reference for brainstorming, fact checking or a question about the law.
function caseWritingRequest(message){
  const text=String(message||'').trim();
  if(!text||text.length>2000||!window.CloudCaseIntent?.matches(text))return false;
  const request=text.replace(/\s+/g,'');
  const discussing=/(?:先|只|暂时|单纯|想|请|帮我)(?:聊|谈|讨论|分析|核实|查证|看看|问|咨询|评估)|(?:求|只要)(?:建议|思路|分析|选题)/.test(request);
  const ideas=/(?:给我|帮我|出|想|找|推荐|列|要|征集|提供|生成)[^，。！？；]{0,14}(?:选题|话题|点子|灵感)/.test(request);
  const question=/(?:是否|怎么|如何|能否|可否|能不能).{0,6}(?:改编|拍摄|写成|写好)|(?:可以吗|合适吗|违法吗|真实吗|靠谱吗|对吗|怎么看)[？?]?$/.test(request);
  const hold=/(?:不|别|不要|不用|暂缓)(?:急着|直接|马上|先)?(?:写|拍|做|生成|改编|编剧)(?:剧本|稿|短剧|文案|分镜|[，。！？；,]|$)/.test(request);
  return !discussing&&!ideas&&!question&&!hold;
}
// A shoot plan is opt-in. Merely opening the picker never creates a project or queues a model.
const shootKinds={auto:'自动判断',短剧:'短剧',口播:'口播',小故事:'小故事',漫剧:'漫剧'};
const shootShapes={auto:'按内容选',portrait:'竖屏 9:16',landscape:'横屏 16:9',square:'方形 1:1'};
const shootTones={auto:'自然说话',grounded:'生活日常',warm:'温暖走心',dry_comedy:'轻松幽默',suspense:'悬念反转',documentary:'纪实讲述'};
function freeShoot(){
  return !state.homeSeriesId&&!practicalChoice()&&['','single','auto'].includes(state.homeDirectorMode||'')&&
    ['','情景剧',...Object.keys(shootKinds)].includes(state.homeIdeaKind||'');
}
function currentShoot(){
  return freeShoot()?state.shootPlan:null;
}
const deliveryLabels={lively:'明快',punchy:'激情',natural:'自然'};
function shootDefaults(){
  return {kind:state.homeIdeaKind==='情景剧'?'短剧':freeShoot()&&state.homeIdeaKind||'auto',tone:'auto',shape:'auto',delivery_style:state.homeDelivery||'lively',cast:[],brief:state.homeDraft||'',name:''};
}
function applyShootPlan(data,plan){
  data.settings.delivery_style=state.homeDelivery||plan?.delivery_style||'lively';
  if(!plan)return data;
  const size={portrait:[1080,1920],landscape:[1920,1080],square:[1080,1080]}[plan.shape];
  if(size)[data.width,data.height]=size;
  if(plan.tone!=='auto')data.settings.narrative_style=plan.tone;
  if(plan.cast?.length){
    if(plan.kind==='口播')data.settings.presenter_actor_id=plan.cast[0];
    else Object.assign(data.settings,{casting_mode:'manual',cast_actor_ids:[...plan.cast]});
  }
  return data;
}
function checkShoot(plan,format){
  if(!plan)return;
  if(plan.kind!=='auto'&&format!==plan.kind&&!(plan.kind==='短剧'&&format==='情景剧'))
    throw Error('文字里提到的形式和选的拍法不一样。改一下文字，或打开「拍法」重新选。');
  if(plan.cast.some(id=>!state.actors.some(a=>a.id===id)))throw Error('选过的演员有变动，请打开「拍法」重新选。');
}
function shootLabel(p){
  return [p.kind!=='auto'?p.kind:'',p.shape!=='auto'?shootShapes[p.shape]:'',p.tone!=='auto'?shootTones[p.tone]:'',
    ...p.cast.map(id=>actorDisplayName(state.actors.find(a=>a.id===id))||'待重选')].filter(Boolean).join(' · ')||'自动选角和画幅';
}
function shootControls(){
  const plan=currentShoot(),disabled=state.homeSending?' disabled':'';
  return '<div class="shoot-controls">'+(freeShoot()?'<button type="button" data-action="shoot-plan" aria-haspopup="dialog"'+disabled+'>'+icon('users')+
    '<span>'+(plan?'拍法 · '+esc(shootLabel(plan)):'选演员、画幅和风格')+'</span></button>':'')+
    (plan?'<button type="button" data-action="shoot-clear" title="清除拍法，保留文字" aria-label="清除拍法，保留文字"'+disabled+'>'+icon('close')+'</button>':'')+
    '<button type="button" class="tempo-start" data-action="delivery-style" aria-haspopup="dialog"'+disabled+'>'+icon('clock')+'节奏 · '+deliveryLabels[state.homeDelivery||'lively']+'</button>'+
    '<button type="button" data-action="shoot-collection" aria-haspopup="dialog"'+disabled+'>'+icon('book')+'我的拍法</button></div>';
}
function fromExistingShoot(p){
  const kind=p.format==='情景剧'?'短剧':Object.hasOwn(shootKinds,p.format)?p.format:'auto';
  const shape=p.width>p.height?'landscape':p.width<p.height?'portrait':'square';
  const tone=Object.hasOwn(shootTones,p.settings?.narrative_style)?p.settings.narrative_style:'auto';
  const roster=new Set(state.actors.map(a=>a.id));
  const known=(ids)=>[...new Set(ids.filter(id=>roster.has(id)))];
  const spoken=known((p.scenes||[]).map(s=>s.actor_id));
  let cast=kind==='口播'?known([p.settings?.presenter_actor_id,...spoken]).slice(0,1):
    known([...spoken,...(p.settings?.cast_actor_ids||[])]);
  if(kind!=='口播'){
    if(!companySpace()&&cast.length&&roster.has('xiaodu'))cast=known(['xiaodu',...cast]);
    if(kind==='auto'||cast.length<2||cast.length>6)cast=[];
  }
  return {kind,tone,shape,cast,...(p.settings?.delivery_style?{delivery_style:p.settings.delivery_style}:{})};
}
function openShootPlan(existing=null){
  if(state.view!=='home'||state.homeSending)return;
  const plan=existing||{...shootDefaults(),...currentShoot(),brief:state.homeDraft||''};
  const selected=new Set(plan.cast),host='xiaodu';
  const fields=(key,labels,label)=>'<label>'+label+'<select name="'+key+'">'+Object.entries(labels).map(([id,name])=>'<option value="'+id+'"'+(plan[key]===id?' selected':'')+'>'+name+'</option>').join('')+'</select></label>';
  const past=sortedConversations().filter(p=>!state.deletedProjectIds.has(p.id)&&p.scenes?.length);
  const reuse=past.length&&!existing?'<label>沿用已有作品<select id="shootFrom"><option value="">带入形式、画幅、讲法、节奏和演员</option>'+
    past.map((p,i)=>'<option value="'+i+'">'+esc(p.script?.title||conversationTitle(p))+'</option>').join('')+'</select></label>':'';
  showDialog(existing?'编辑拍法':'这条怎么拍',
    '<div class="shoot-panel" id="shootPanel">'+reuse+'<div class="shoot-fields">'+fields('kind',shootKinds,'形式')+fields('shape',shootShapes,'画幅')+fields('tone',shootTones,'讲法')+fields('delivery_style',deliveryLabels,'节奏')+
    '</div><div class="shoot-roles"><strong>谁来演</strong><button class="text-btn" id="shootAuto" type="button">自动选角</button></div>'+
    '<p class="hint" id="shootHelp"></p><div id="shootCast" class="shoot-cast"></div>'+
    '<label>想拍什么<textarea rows="3" maxlength="2000" placeholder="比如，开头从顾客问价演起。用大白话，别夸自己。">'+esc(plan.brief)+'</textarea></label>'+
    '<label>拍法名字<input type="text" maxlength="48" placeholder="要存下来再填，比如 门店日常" value="'+esc(plan.name)+'"></label>'+
    '<p class="hint">保存后，本账号换台设备也能用。只存上面的文字和选项，不带附件，不调用模型。</p><p id="shootError" class="danger" role="alert"></p></div>',
    '<button class="btn" type="button" id="shootSave">'+(existing?'保存修改':'存到我的拍法')+'</button><button class="btn primary" id="shootUse" type="button">用这套拍法</button>',
    {view:'shoot-plan',width:730,iconName:'layout'});
  const panel=$('#shootPanel'),query=s=>panel.querySelector(s);
  const kind=query('[name=kind]'),save=$('#shootSave'),use=$('#shootUse'),error=query('#shootError');
  const renderCast=()=>{
    const auto=kind.value==='auto',solo=kind.value==='口播';
    query('#shootHelp').textContent=auto?'先选短剧或口播，就可以自己挑演员。':solo?'可以指定一位主讲人。留空沿用默认主讲。':
      (companySpace()?'手动选 2 到 6 人，留空让系统选。':'小都出演，另选 1 到 5 位搭档。留空让系统选。');
    query('#shootAuto').hidden=auto;
    query('#shootCast').innerHTML=auto?'':state.actors.slice().sort((a,b)=>Number(selected.has(b.id)||b.id===host)-Number(selected.has(a.id)||a.id===host)).map(a=>{
      const fixed=!companySpace()&&!solo&&a.id===host;
      const src=creativeActorPortrait(a,null);
      return '<button type="button" data-person="'+esc(a.id)+'" aria-pressed="'+(fixed||selected.has(a.id))+'"'+(fixed?' disabled':'')+'>'+
        (src?'<img src="'+esc(src)+'" loading="lazy" alt="">':'')+'<span>'+esc(actorDisplayName(a))+'</span>'+icon('check')+'</button>';
    }).join('');
  };
  const source=query('#shootFrom');
  if(source)source.onchange=()=>{
    if(!source.value)return;
    const next=fromExistingShoot(past[Number(source.value)]);
    for(const key of ['kind','shape','tone','delivery_style'])query('[name='+key+']').value=next[key]||'lively';
    selected.clear();next.cast.forEach(id=>selected.add(id));renderCast();state.dialogDirty=true;
    error.textContent=next.cast.length?'':'原班人马不适合直接带入，已改为自动选角。';
  };
  kind.onchange=()=>{selected.clear();renderCast();};
  panel.oninput=e=>{state.dialogDirty=true;error.textContent='';if(source&&e.target!==source&&e.target.tagName==='SELECT')source.value='';};
  query('#shootAuto').onclick=()=>{selected.clear();state.dialogDirty=true;renderCast();};
  query('#shootCast').onclick=e=>{
    const hit=e.target.closest('[data-person]');if(!hit||hit.disabled)return;
    const id=hit.dataset.person;
    if(source)source.value='';
    if(selected.has(id))selected.delete(id);
    else{
      if(kind.value==='口播')selected.clear();
      if(!companySpace()&&kind.value!=='口播')selected.add(host);
      if(selected.size>=6){error.textContent='手动选角最多 6 位。';return;}
      selected.add(id);
    }
    if(!companySpace()&&kind.value!=='口播'&&selected.size===1&&selected.has(host))selected.clear();
    error.textContent='';state.dialogDirty=true;
    for(const b of panel.querySelectorAll('[data-person]'))b.setAttribute('aria-pressed',String(b.disabled||selected.has(b.dataset.person)));
  };
  renderCast();
  async function finish(store){
    if(!panel.isConnected||save.disabled||state.view!=='home'||state.homeSending)return;
    error.textContent='';
    const value={kind:kind.value,delivery_style:query('[name=delivery_style]').value,shape:query('[name=shape]').value,tone:query('[name=tone]').value,cast:[...selected],
      brief:query('textarea').value.trim(),name:query('input').value.trim()};
    if(store&&!value.name){error.textContent='先给这套拍法取个名字。';query('input').focus();return;}
    if(value.kind!=='口播'&&value.cast.length===1){error.textContent='再选一个搭档，或者点「自动选角」。';return;}
    try{
      checkShoot(value,value.kind);
      if(store){
        save.disabled=use.disabled=true;
        const controls=panel.querySelectorAll('input,textarea,select,button:not(:disabled)');
        controls.forEach(el=>el.disabled=true);
        try{
          await api('/recipes'+(existing?'/'+existing.id:''),{method:existing?'PATCH':'POST',data:existing?{...value,revision:existing.revision}:value});
          if(!panel.isConnected||state.dialogView!=='shoot-plan')return;
          state.dialogDirty=false;toast('已存到我的拍法');
          return await openShootCollection();
        }finally{controls.forEach(el=>el.disabled=false);save.disabled=use.disabled=false;}
      }
      await useShootPlan(value,!!existing);
    }catch(e){error.textContent=e.message;}
  }
  save.onclick=()=>finish(true);use.onclick=()=>finish(false);
}
async function useShootPlan(plan,fromLibrary){
  if(state.view!=='home'||state.homeSending)return;
  checkShoot(plan,plan.kind);
  const prior=state.homeDraft,replace=fromLibrary&&prior?.trim()&&plan.brief&&prior.trim()!==plan.brief;
  if(replace&&!await confirmAction('用拍法里的文字？','这会换掉输入框里原来的文字，已经选好的附件会保留。','替换文字'))return;
  if(state.homeDraft!==prior||state.view!=='home'||state.homeSending)return;
  if(state.homeCreateRequest?.projectId)toast('上次的草稿保留在历史对话里。');
  state.homeCreateRequest=null;
  state.homeDraft=fromLibrary&&!plan.brief?prior:plan.brief;
  state.homeSeriesId='';state.homeDirectorMode='single';state.homePresenter='';
  state.homeIdeaKind=plan.kind==='auto'?'':plan.kind;state.homeError='';
  state.homeDelivery=plan.delivery_style||'lively';
  state.shootPlan={kind:plan.kind,tone:plan.tone,shape:plan.shape,cast:[...plan.cast],name:plan.name};
  await closeDialog(true);refreshHomeFragments();
  const field=$('#simpleChatInput');
  if(field){field.value=state.homeDraft;field.focus();}
}
async function openShootCollection(){
  if(state.view!=='home'||state.homeSending)return;
  showDialog('我的拍法','<div id="shootList" class="shoot-list" role="region" aria-label="已存拍法">正在找你的拍法…</div>',
    '<button type="button" class="btn" data-action="close-dialog">关闭</button><button type="button" class="btn primary" data-action="shoot-plan">新建拍法</button>',{width:730,view:'shoot-library',iconName:'book'});
  const list=$('#shootList');
  try{
    const {items}=await api('/recipes');
    if(!list.isConnected)return;
    const render=()=>{
      list.innerHTML=items.map((p,i)=>'<article><div><strong>'+esc(p.name)+'</strong><p>'+esc(shootLabel(p))+'</p><p>'+esc(p.brief.slice(0,130))+(p.brief.length>130?'…':'')+'</p></div><div class="row">'+
        [['use','使用'],['edit','修改'],['remove','删除']].map(([op,label])=>'<button type="button" class="btn small" data-item="'+i+'" data-op="'+op+'">'+label+'</button>').join('')+'</div></article>').join('')||
        '<div class="shoot-empty">'+icon('book')+'<h3>下次不用从头交代了</h3><p>把常用的演员、画幅、语气和要求存下来。下次点「使用」，改个题目就能拍。</p></div>';
    };
    render();
    list.onclick=async e=>{
      const b=e.target.closest('[data-item]');if(!b||b.disabled)return;
      const index=Number(b.dataset.item),p=items[index];if(!p)return;
      try{
        if(b.dataset.op==='edit')return openShootPlan(p);
        if(b.dataset.op==='use')return await useShootPlan(p,true);
        if(!await confirmAction('删除这套拍法？','之前用它做过的作品都会保留。','删除拍法'))return;
        if(!list.isConnected||items[index]!==p)return;
        b.disabled=true;
        await api('/recipes/'+p.id,{method:'DELETE',data:{revision:p.revision}});
        const at=items.indexOf(p);if(at>=0)items.splice(at,1);render();
      }catch(err){b.disabled=false;toast(err.message);}
    };
  }catch(e){list.textContent=e.message;}
}
function homeCaseAvailable(message=state.homeDraft){
  return !state.homeReferences?.length&&!state.homeSeriesId&&['','single','auto','trend'].includes(state.homeDirectorMode||'')&&
    ['','短剧'].includes(state.homeIdeaKind||'')&&providerReady('llm')&&caseWritingRequest(message)&&
    !practicalIntent(message)&&homeProjectData(message,'').format==='短剧';
}
function caseScriptOptions(message,polish){
  return {mode:'ai',format:'短剧',content_type:'business_story',user_message:message,adaptive_polish:Boolean(polish)};
}
function directStoryAvailable(message=state.homeDraft){
  if(window.CloudCaseIntent?.matches(message)&&!caseWritingRequest(message))return false;
  return !state.homeReferences?.length&&!state.homeSeriesId&&['','single','auto'].includes(state.homeDirectorMode||'')&&
    ['','短剧','情景剧'].includes(state.homeIdeaKind||'')&&providerReady('llm')&&
    (!message||['短剧','情景剧'].includes(homeProjectData(message,'').format));
}
function homePolishMarkup(){
  if(window.XiaoduReference?.has(state.homeDraft))return '';
  if(practicalIntent(state.homeDraft)==='duo'&&!state.homeReferences?.length&&providerReady('llm'))return '<label class="polish-option"><input type="checkbox" id="homePolish"'+(state.homePolish?' checked':'')+(state.homeSending||state.homeCreateRequest?.direct?' disabled':'')+'><strong>双人试读</strong><span>听听对白顺不顺，核对细节，最多加 1 次文字调用</span></label>';
  if(homeCaseAvailable())return '<label class="polish-option"><input type="checkbox" id="homePolish"'+(state.homePolish?' checked':'')+(state.homeSending||state.homeCreateRequest?.direct?' disabled':'')+'><strong>自动精修</strong><span>核对案情，把对白改得像当面聊天，多 1 次文字调用</span></label>';
  if(!directStoryAvailable())return '';
  return '<label class="polish-option"><input type="checkbox" id="homePolish"'+(state.homePolish?' checked':'')+
    (state.homeSending||state.homeCreateRequest?.direct?' disabled':'')+'><strong>自动精修</strong><span>对白更顺口，最多加 4 次付费文字调用</span></label>';
}
function unsentDrafts(){
  return Boolean(state.homeDraft?.trim()||Object.values(state.chatDrafts||{}).some(v=>v?.trim()));
}
window.onTempoAccepted=(id,suggested)=>{
  if(!suggested||!window.XiaoduTempo||!(id?state.view==='create'&&state.project?.id===id:state.view==='home'))return;
  const value=(id?state.chatDrafts[id]:state.homeDraft)||'';
  if(window.XiaoduTempo.intent(value.trim())!==suggested)return;
  if(id)state.chatDrafts[id]='';else state.homeDraft='';
  window.RescuePanel?.sent(id||window.RescuePanel.key(),value);
  const input=$('#simpleChatInput');if(input&&input.value===value)input.value='';
  refreshWritingHint();
};
function homeSubmitMarkup(){
  const disabled=state.homeSending||state.chatUploadBusy?' disabled':'';
  if(!state.homeReferences?.length&&window.XiaoduTempo?.intent(state.homeDraft||''))return '<button class="btn primary chat-send" type="submit"'+disabled+'>调节奏'+icon('clock')+'</button>';
  if(window.XiaoduReference?.has(state.homeDraft))return '<button class="btn primary chat-send" type="submit"'+disabled+'>核对链接'+icon('forward')+'</button>';
  if(homeCaseAvailable())return '<button class="btn primary chat-send" type="submit"'+disabled+'>'+(state.homeSending?'正在打开':state.homePolish?'写剧本、精修并分镜':'写剧本和分镜')+icon('forward')+'</button>';
  if(practicalIntent(state.homeDraft)==='duo'&&!state.homeReferences?.length&&providerReady('llm'))return '<button class="btn primary chat-send" type="submit"'+disabled+'>'+(state.homeSending?'正在打开':'写反转喜剧')+icon('forward')+'</button>';
  if(practicalIntent(state.homeDraft)&&!state.homeReferences?.length&&providerReady('llm'))return '<button class="btn primary chat-send" type="submit"'+disabled+'>'+(state.homeSending?'正在打开':'写口播和图文')+icon('forward')+'</button>';
  if(directStoryAvailable())return '<button class="btn discuss-first" type="submit"'+disabled+'>先聊想法</button>'+
    '<button class="btn primary chat-send" data-action="start-drama" type="button"'+disabled+'>'+(state.homeSending?'正在打开':state.homePolish?'写稿并精修':'直接写短剧')+icon('forward')+'</button>';
  return '<button class="btn primary chat-send" type="submit"'+disabled+'>'+(state.homeSending?'发送中':state.homeDirectorMode==='trend'?'给我选题':'开始创作')+icon('forward')+'</button>';
}
const writersFee='多角色短剧分轮写稿、试戏、审稿和分镜，通常调用 5 次，按需复演再加 2 次。按文字模型实际用量计费。';
function writingFeeHint(){
  const home=state.view==='home',id=state.project?.id;
  const draft=String((home?state.homeDraft:state.chatDrafts[id])||'').trim();
  if(draft&&window.XiaoduTempo?.intent(draft)&&!(home?state.homeReferences?.length:state.chatReferences[id]?.length||state.chatTargets[id]||state.chatQuotes[id]?.length))return '<span class="writers-fee">只调节奏，不调用模型。</span>';
  if(!draft||!providerReady('llm')||state.chatSending||state.homeSending)return '';
  if(window.XiaoduReference?.has(draft))return '<span class="writers-fee">先核对抖音作品内容，这一步不调用模型。</span>';
  if(home&&homeCaseAvailable(draft))return '<span class="writers-fee">普法短剧 · 保留案情和处理结果。首稿不合格时最多再修订 1 次，按文字模型实际用量计费。</span>';
  if(home&&state.homeDirectorMode==='trend')return '';
  if(!home){
    const target=state.chatTargets[id];
    if(target&&target.type!=='script'||state.chatQuotes[id]?.length||activeProduction())return '';
    if(!target&&state.project?.script?.body&&!/写|剧本|改稿|台词|对白|打磨|润色|一集/.test(draft))return '';
    if(state.project?.script?.case_drama)return '<span class="writers-fee">如需重写普法短剧，按文字模型实际用量计费。</span>';
  }
  if(home&&practicalIntent(draft))return '<span class="writers-fee">口播和图文一起写 · 内容不完整时最多再修订一次</span>';
  const format=home?homeProjectData(draft,'').format:state.project?.format;
  return ['短剧','情景剧','漫剧'].includes(format)?'<span class="writers-fee">'+writersFee+'</span>':'';
}
function homeNoticeMarkup(){
  const connection=!providerReady('llm')?'<span>先<button class="text-btn" type="button" data-view="settings">连接模型</button>，就可以开始创作。</span>':'';
  return state.homeError?`<span role="alert">${esc(state.homeError)} 输入和参考已保留，可以直接重试。</span>${connection}`:state.homeSending?'正在打开这次创作…':connection||writingFeeHint();
}
function refreshWritingHint(){
  window.StudioLayout?.meter();window.RescuePanel?.sync();
  const home=state.view==='home',node=home?$('#homeChatNotice'):$('#writingHint');
  if(home){
    const controls=$('#chatSubmitControls'),buttons=homeSubmitMarkup();
    const box=$('#polishChoice'),option=homePolishMarkup();
    if(box&&box._chatMarkup!==option){const focused=document.activeElement?.id==='homePolish';box.innerHTML=option;box._chatMarkup=option;if(focused)box.querySelector('#homePolish')?.focus?.({preventScroll:true});}
    if(controls&&controls._chatMarkup!==buttons){controls.innerHTML=buttons;controls._chatMarkup=buttons;}
  }
  if(!node)return;
  const markup=home?homeNoticeMarkup():writingFeeHint();
  if(node._chatMarkup!==markup){node.innerHTML=markup;node._chatMarkup=markup;}
}
const launchStyles=[
  ['先问一句','从大家最想问的话开场。别急着回答，用一个看得见的细节让人先猜。'],
  ['先看结果','第一镜先给出意外的结果，然后回到事情刚发生的时候，最后让人明白为什么。'],
  ['从小事说起','从一件具体的小事或手上的东西开始，拍清一个动作，再说它和这件事的关系。']
];
function assembleOutline({kind,who,event,ending,style}){
  const subject=event.trim();
  if(!subject)return '';
  return ['请写一条'+kind+'，用大白话。',who.trim()?'主角是'+who.trim()+'。':'',subject,
    launchStyles[style]?.[1]||'',ending.trim()?'结尾要求是'+ending.trim()+'。':'结尾让观众看见事情有了什么变化。',
    '给出完整台词和分镜。保留原有事实、数字、条件和结论，不编没发生的事。先不生成视频。'].filter(Boolean).join('\n');
}
function openOutline(){
  if(state.view!=='home'||state.homeSending)return;
  const existing=currentShoot(),formats=['短剧','口播','小故事','漫剧'];
  const kind=[existing?.kind,state.homeIdeaKind].find(k=>formats.includes(k))||'短剧';
  const start=state.homeDraft||'';
  showDialog('填几句，搭个故事',
    '<div class="outline-dialog" id="outlinePanel"><div class="outline-inputs">'+
    '<div class="outline-pair"><label>想拍成<select id="outlineKind">'+formats.map(x=>'<option'+(x===kind?' selected':'')+'>'+x+'</option>').join('')+'</select></label>'+
    '<label>谁的故事<input id="outlineWho" maxlength="72" placeholder="比如，跑夜班的骑手"></label></div>'+
    '<label>发生了什么<textarea id="outlineStory" maxlength="2000" rows="4" placeholder="比如，赶着送最后一单，老板娘却让他坐下吃面。">'+esc(start)+'</textarea></label>'+
    '<label>结尾想让大家记住什么<input id="outlineEnd" maxlength="240" placeholder="比如，让他发现是妈妈给他点的生日面"></label>'+
    '<fieldset><legend>开头怎么讲</legend>'+launchStyles.map(([label],i)=>'<button type="button" data-start="'+i+'" aria-pressed="'+(i===0)+'">'+label+'</button>').join('')+'</fieldset></div>'+
    '<div class="outline-sheet"><strong>准备发给编剧的话</strong><p id="outlineOutput"></p><small id="outlineCount"></small></div></div>'+
    '<p class="hint">填入创作框后还能改。这里只整理想法，不会自动写稿或扣费。</p>',
    '<button class="btn" type="button" data-action="close-dialog">取消</button><button class="btn primary" type="button" id="useOutline">填入创作框</button>',
    {view:'outline',width:820,iconName:'script'});
  const panel=$('#outlinePanel'),use=$('#useOutline'),story=$('#outlineStory');
  let style=0;
  const value=()=>({kind:$('#outlineKind').value,who:$('#outlineWho').value,event:story.value,ending:$('#outlineEnd').value,style});
  function update(){
    const draft=assembleOutline(value());
    $('#outlineOutput').textContent=draft||'在「发生了什么」里填一句，就能预览。';
    const count=$('#outlineCount'),changed=existing?.cast.length&&existing.kind!==value().kind;
    count.textContent=draft.length>2000?'再删 '+(draft.length-2000)+' 个字就能放下。':(changed?'形式已变化，将改用自动选角。 ':'')+draft.length+' / 2000 字符';
    count.classList.toggle('danger',draft.length>2000);use.disabled=!draft||draft.length>2000;
  }
  panel.oninput=()=>{state.dialogDirty=true;update();};
  panel.onclick=e=>{
    const b=e.target.closest('[data-start]');if(!b)return;
    style=Number(b.dataset.start);
    for(const el of panel.querySelectorAll('[data-start]'))el.setAttribute('aria-pressed',String(el===b));
    state.dialogDirty=true;update();
  };
  use.onclick=async()=>{
    if(use.disabled||!panel.isConnected||state.homeDraft!==start)return;
    const draft=assembleOutline(value());
    if(!draft||draft.length>2000)return;
    const next=value().kind;
    try{
      await useShootPlan({...shootDefaults(),...existing,brief:draft,kind:next,cast:existing?.kind===next?existing.cast:[]},false);
    }catch(error){
      if(panel.isConnected){
        const hint=$('#outlineCount');hint.classList.add('danger');hint.textContent=error.message;
      }
    }
  };
  update();story.focus();
}
function homeTools(){
  return [
    ['speech-edit','口语精修','edit','逐句改到顺口'],['caption-lab','字幕精修','script','改字幕、对时间'],
    ['plan-board','选题看板','layout','跟进每条进度'],['wall','分镜墙','slate','按画面排镜头'],['brand-colors','品牌配色','pigment','从图片提取配色'],
    ['media-sets','素材分组','folder','把素材分组收藏'],['openings','开头对比','spark','试试前三秒'],
    ['rework','一稿多用','layers19','口播、图文、短剧'],['script-board','原稿分镜','script','贴台词，选演员'],
    ['replay-studio','参考复拍','slate','导入原片，逐镜配音'],['post-table','批量图文','layout','表格一行一页'],['record','提词录制','mic','看着稿子拍'],
    ['voice-lab','人声精修','levels','截一段，调音量'],['finder','视频找画面','video','挑出好镜头'],
    ['quiet','剪空白','scissors','去掉长停顿'],['notes','审片笔记','edit','按秒记意见'],
    ['cover','封面工坊','image','出高清封面'],['package','发布资料','download','字幕和配文'],
    ['content-calendar','内容日历','calendar','安排发布日']
  ];
}
function lookKey(){return scopedKey('xiaodu-studio-look-v1')+'@'+(state.current_user?.id||'');}
function creationLanes(){
  const all=homeTools(),list=window.StudioLook?.arrange(all,lookKey())||all;
  return '<section class="launcher"><div class="launch-title"><h2>创作工具</h2><button type="button" data-action="studio-look" aria-haspopup="dialog">'+icon('sliders22')+'自定义</button></div>'+
    (window.EditorDesk?.filters()||'')+'<nav aria-label="创作工具">'+list.map(([key,label,img,hint])=>{
      const pick=['wall','record','quiet','notes','cover','package'].includes(key);
      const action=pick?'today':key==='finder'?'video-frames':key;
      return '<button type="button" aria-haspopup="dialog" data-action="'+action+'" data-tool="'+key+'"'+(pick?' data-tab="tools"':'')+' title="'+hint+'"><i>'+icon(img)+'</i><strong>'+label+'</strong><small>'+hint+'</small></button>';
    }).join('')+'</nav></section>';
}
function homeNav(){
  const projects=state.projects.filter(p=>!p.deleted_at&&!state.deletedProjectIds.has(p.id));
  const busy=new Set(state.jobs.filter(j=>['queued','running'].includes(j.status)).map(j=>j.project_id));
  const tasks=projects.filter(p=>busy.has(p.id));
  return '<div class="work-head"><div class="entry-choice">'+
    '<button type="button" class="workspace-mode" data-action="focus-story">'+icon('plus')+'新建一条</button>'+
    '<button type="button" class="workspace-mode post-launch" aria-haspopup="dialog" data-action="post-studio">'+icon('image')+'做图文</button>'+
    '<button type="button" class="workspace-mode" data-action="studio-library">'+icon('layout')+'接着做<span>'+projects.length+'</span></button></div>'+

    '<button type="button" class="day-saved" data-action="today" data-tab="drafts" aria-haspopup="dialog">'+icon('folder')+'我的草稿</button>'+
    (tasks.length?'<button type="button" data-action="open-project" class="work-busy" data-id="'+esc(tasks[0].id)+'"><i></i>'+tasks.length+' 个作品制作中 '+icon('forward')+'</button>':
      '<button type="button" class="work-starter" data-action="outline"'+(state.homeSending?' disabled':'')+'>'+icon('spark')+'不会写？填几句'+icon('forward')+'</button>')+'</div>';
}
function renderHomePage(){
  const previous=$('.creative-workspace');
  if(previous?.dataset?.view==='home'&&$('#simpleChatForm')){refreshHomeFragments();refreshHomeInspiration();return;}
  $('#pageContent').innerHTML=`<div class="creative-workspace is-welcome" data-view="home"><header class="reel">${window.LaunchPad?.editHero?.(icon)||''}<div id="sampleScreen">${sampleCarousel()}</div><div id="studioOverview">${studioOverview('heading')}</div></header>${window.LaunchPad?.markup(icon)||''}<div class="mise"><section class="writing-desk"><div id="homeFilm">${homeFilmMarkup()}</div><div id="workHead">${homeNav()}</div><div id="resumeRail" hidden></div><div id="storyOptions">${studioOverview('options')}</div><div class="creative-layout"><aside class="chat-conversation" aria-label="开始一段新的创作"><form id="simpleChatForm" class="chat-composer"><div id="creativeAttachments" class="composer-attachments">${chatAttachmentsMarkup()}</div><label class="sr-only" for="simpleChatInput">这次想创作什么？</label><textarea id="simpleChatInput" rows="3" maxlength="2000" placeholder="想讲给谁听？发生了什么？说一两句就行。"${state.homeSending?' readonly':''}>${esc(state.homeDraft)}</textarea><div class="sl-meter"><button type="button" id="rescueEntry" aria-haspopup="dialog" hidden>${icon('history')}找回输入</button><small id="draftMeter" hidden></small></div><div id="shootControls">${shootControls()}</div><div id="polishChoice">${homePolishMarkup()}</div><div class="chat-composer-bottom"><div class="chat-composer-tools"><button class="icon-btn" type="button" data-action="chat-upload" title="上传参考" aria-label="上传图片、视频或声音参考"${state.chatUploadBusy||state.homeSending?' disabled':''}>${icon('plus')}</button><span id="seriesHomeControl">${seriesHomeControl()}</span></div><span id="chatSubmitControls">${homeSubmitMarkup()}</span></div></form><p id="homeChatNotice" class="chat-composer-hint" role="status">${homeNoticeMarkup()}</p></aside></div></section><div class="home-rail"><div id="dayGlance" aria-label="今日安排"></div><div id="launchTools">${creationLanes()}</div></div></div><div id="lastTake">${freshWorkMarkup()}</div><div id="companyTools">${companyControls()}</div>${creativeInspirationMarkup()}</div>`;
  refreshHomeFragments();window.CutSuite?.badge();window.StudioToday?.mount(todayContext());
}
function refreshHomeFragments(){
  if(state.view!=='home')return;
  const skills=$('.creative-skills');if(skills)skills.hidden=!!practicalChoice();
  window.StudioLayout?.meter();
  const workspaceTitle=$('#workspaceTitle');if(workspaceTitle)workspaceTitle.textContent=practicalModes[practicalChoice()]?.label||'创作中心';
  for(const [selector,html] of [['#workHead',homeNav()],['#shootControls',shootControls()],['#companyTools',companyControls()],['#homeFilm',homeFilmMarkup()],['#lastTake',freshWorkMarkup()],['#studioOverview',studioOverview('heading')],['#storyOptions',studioOverview('options')],['#creativeAttachments',chatAttachmentsMarkup()],['#seriesHomeControl',seriesHomeControl()],['#polishChoice',homePolishMarkup()],['#chatSubmitControls',homeSubmitMarkup()],['#homeChatNotice',homeNoticeMarkup()]]){
    const node=$(selector);if(node&&node._chatMarkup!==html){node.innerHTML=html;node._chatMarkup=html;}
  }
  const input=$('#simpleChatInput');
  if(input){
    input.readOnly=state.homeSending;
    input.placeholder=practicalChoice()?practicalModes[practicalChoice()].placeholder:state.homeDirectorMode==='trend'?'输入行业或业务，先比较三个选题…':state.homeDirectorMode==='leads'?'例如，想接刚换代账的电商老板，手里只有两份对不上的结算单…':'想讲给谁听？发生了什么？说一两句就行。';
  }
  const upload=$('#simpleChatForm [data-action="chat-upload"]');if(upload)upload.disabled=state.chatUploadBusy||state.homeSending;
  window.RescuePanel?.sync();window.WorkPlaces?.sync();
}
function renderSimpleCreatePage(){
  const p=state.project,active=activeProduction(),hasDraft=simpleScriptLines().length>0,previous=$('#simpleChatMessages'),sameProject=previous?.dataset?.projectId===p.id,previousTop=previous?.scrollTop||0,stick=!sameProject||previous.scrollHeight-previous.scrollTop-previous.clientHeight<90;
  if(sameProject&&$('#simpleChatForm')){refreshChatFragments();syncChatStream();return;}
  for(const job of chatJobs())syncChatPresentation(job,{seed:true});
  window.StudioLayout?.remember();
  $('#pageContent').innerHTML=`<div class="creative-workspace has-session${state.chatCanvasExpanded?' canvas-expanded':''}" data-project-id="${esc(p.id)}"><header class="creative-page-heading"><div class="creative-home-heading"><span>小都创作空间</span><h1>今天，想拍点什么？</h1><p>说个想法，小都默认用大白话写。</p></div><div class="creative-work-heading"><div class="creative-work-title"><span id="creativeWorkEyebrow" class="creative-work-eyebrow">${icon('spark')}<span>${esc(directorMode(p))} · ${storyTiming(p)}</span></span><h1 id="creativeWorkTitle" title="${esc(cutRoomTitle(p))}">${esc(cutRoomTitle(p))}</h1></div><div class="series-actions" id="seriesWorkActions">${cutRoomActions(p)}${seriesActions(p)}</div></div></header><div class="creative-layout"><section class="creative-canvas" aria-label="作品画布" id="workCanvas"><div id="simpleResultContent">${chatResultMarkup()}</div></section><aside id="workChat" class="chat-conversation" aria-label="和小都对话"><div class="creative-chat-heading"><span><img src="/brand/logo.webp" alt="">${companySpace()?'创作助手':'小都'}</span><button class="icon-btn" data-action="creative-model" title="当前使用的模型" aria-label="查看当前模型">${icon('info')}</button></div><div id="simpleChatMessages" class="chat-messages" data-project-id="${esc(p.id)}" aria-live="polite" aria-relevant="additions text">${chatMessagesMarkup()}</div><form id="simpleChatForm" class="chat-composer"><div id="creativeAttachments" class="composer-attachments">${chatAttachmentsMarkup()}</div><label class="sr-only" for="simpleChatInput">告诉小都你的需求或修改意见</label><textarea id="simpleChatInput" rows="3" maxlength="2000" placeholder="${hasDraft?'想改哪句？选中它，说说怎么改。':'说个想法，或传张参考图。小都用大白话写。'}">${esc(state.chatDrafts[p.id]||'')}</textarea><div class="sl-meter"><button type="button" id="rescueEntry" aria-haspopup="dialog" hidden>${icon('history')}找回输入</button><small id="draftMeter" hidden></small></div><div class="chat-composer-bottom"><div class="chat-composer-tools"><button class="icon-btn" type="button" data-action="chat-upload" title="上传参考" aria-label="上传图片、视频或声音参考"${state.chatUploadBusy?' disabled':''}>${icon('plus')}</button><button type="button" class="icon-btn" data-action="media-library" title="从素材库选择" aria-label="从素材库选择参考">${icon('folder')}</button></div><span id="chatSubmitControls">${chatSubmitMarkup(active)}</span></div><div id="writingHint">${writingFeeHint()}</div><div class="chat-quick-actions">${chatQuickActionsMarkup(active,hasDraft)}</div>${!providerReady('llm')?'<p class="chat-composer-hint">先<button class="text-btn" type="button" data-view="settings">连接模型</button>，就可以开始创作。</p>':''}</form></aside></div><div class="work-switch" role="group" aria-label="工作台视图"><button type="button" data-action="layout-pane" data-pane="canvas" aria-controls="workCanvas">${icon('layout')}作品画布</button><button type="button" data-action="layout-pane" data-pane="chat" aria-controls="workChat">${icon('edit')}<span>${companySpace()?'和助手聊':'和小都聊'}</span><i aria-hidden="true"></i></button></div></div>`;
  window.StudioLayout?.mount(hasDraft||p.scenes?.length||currentOutput());
  window.StudioLayout?.meter();window.StudioLayout?.sync();window.RescuePanel?.sync();window.WorkPlaces?.mount();
  const messages=$('#simpleChatMessages');if(messages){messages._chatMarkup=chatMessagesMarkup();messages.scrollTop=stick?messages.scrollHeight:previousTop;}
  const result=$('#simpleResultContent');if(result)result._chatMarkup=chatResultMarkup();
  const quick=$('#simpleChatForm .chat-quick-actions');if(quick)quick._chatMarkup=chatQuickActionsMarkup(active,hasDraft);
  const controls=$('#chatSubmitControls');if(controls)controls._chatMarkup=chatSubmitMarkup(active);
  const attachments=$('#creativeAttachments');if(attachments)attachments._chatMarkup=chatAttachmentsMarkup();
  syncChatStream();
}
function patchChatMessage(current,next){
  const before=current.querySelector?.('.chat-bubble'),after=next.querySelector?.('.chat-bubble');
  if(!before||!after){if(current.innerHTML!==next.innerHTML)current.innerHTML=next.innerHTML;return;}
  const liveBefore=before.querySelector('[data-chat-response]'),liveAfter=after.querySelector('[data-chat-response]');
  if(!liveBefore||!liveAfter){if(before.innerHTML!==after.innerHTML)before.innerHTML=after.innerHTML;return;}
  for(const selector of ['[data-chat-body]','[data-chat-title]','[data-chat-note]','[data-chat-activity]','[data-chat-process-wait]']){
    const old=before.querySelector(selector),fresh=after.querySelector(selector);if(!old||!fresh)continue;
    if(old.textContent!==fresh.textContent)old.textContent=fresh.textContent;old.hidden=fresh.hidden;
  }
  liveBefore.className=liveAfter.className;
  const oldProcess=before.querySelector('[data-chat-process]'),newProcess=after.querySelector('[data-chat-process]');
  if(oldProcess&&newProcess){oldProcess.className=newProcess.className;const oldToggle=oldProcess.querySelector('.chat-process-toggle'),newToggle=newProcess.querySelector('.chat-process-toggle');if(oldToggle&&newToggle)oldToggle.setAttribute('aria-expanded',newToggle.getAttribute('aria-expanded'));}
  const oldCopy=before.querySelector('[data-chat-process-copy]'),newCopy=after.querySelector('[data-chat-process-copy]');if(oldCopy&&newCopy)oldCopy.hidden=newCopy.hidden;
  const oldTail=before.querySelector('[data-chat-tail]'),newTail=after.querySelector('[data-chat-tail]');if(oldTail&&newTail&&oldTail.innerHTML!==newTail.innerHTML)oldTail.innerHTML=newTail.innerHTML;
}
function reconcileChatMessages(messages,html){
  if(messages._chatMarkup===html)return;
  const template=document.createElement('template');template.innerHTML=html;
  if(!template.content?.children){messages.innerHTML=html;messages._chatMarkup=html;return;}
  const previous=new Map(Array.from(messages.children).map(node=>[node.dataset.chatMessageKey,node]));
  const incoming=Array.from(template.content.children);let index=0;
  for(const fresh of incoming){
    const key=fresh.dataset.chatMessageKey,current=key?previous.get(key):null,node=current||fresh;
    if(current){patchChatMessage(current,fresh);previous.delete(key);}
    if(messages.children[index]!==node)messages.insertBefore(node,messages.children[index]||null);
    index++;
  }
  for(const node of previous.values())node.remove();
  messages._chatMarkup=html;
}
function refreshChatFragments(){
  if(state.view==='home'){refreshHomeFragments();return;}
  if(state.view!=='create'||state.advancedEditor)return;
  const workspace=$('.creative-workspace');if(workspace){workspace.classList.toggle('has-session',true);workspace.classList.toggle('is-welcome',false);workspace.classList.toggle('canvas-expanded',Boolean(state.chatCanvasExpanded));}
  const heading=$('#creativeWorkTitle');if(heading)heading.title=heading.textContent=cutRoomTitle(state.project);
  const actions=$('#seriesWorkActions'),actionHtml=cutRoomActions(state.project)+seriesActions(state.project);
  if(actions&&actions._seriesMarkup!==actionHtml){actions.innerHTML=actionHtml;actions._seriesMarkup=actionHtml;}
  const eyebrow=$('#creativeWorkEyebrow');if(eyebrow)eyebrow.innerHTML=`${icon('spark')}<span>${esc(directorMode(state.project))} · ${storyTiming()}</span>`;
  const messages=$('#simpleChatMessages');
  if(messages){const stick=messages.scrollHeight-messages.scrollTop-messages.clientHeight<90,scroll=messages.scrollTop,html=chatMessagesMarkup();if(messages._chatMarkup!==html){reconcileChatMessages(messages,html);messages.scrollTop=stick?messages.scrollHeight:scroll;}}
  const result=$('#simpleResultContent');if(result){const html=chatResultMarkup();if(result._chatMarkup!==html){window.StudioLayout?.remember();const players=Array.from(result.querySelectorAll?.('video')||[]);result.innerHTML=html;result._chatMarkup=html;for(const player of players){const source=player.getAttribute('src'),key=player.getAttribute('data-player-key')||player.getAttribute('aria-label');const replacement=Array.from(result.querySelectorAll?.('video')||[]).find(item=>item.getAttribute('src')===source&&(item.getAttribute('data-player-key')||item.getAttribute('aria-label'))===key);if(source&&replacement&&replacement!==player){const playing=!player.paused;replacement.replaceWith(player);if(playing&&player.paused)void player.play().catch(()=>{});}}window.StudioLayout?.restore();}}
  refreshChatControls();
  window.StudioLayout?.sync();
}
function refreshChatControls(){
  if(state.view==='home'){refreshHomeFragments();return;}
  const active=activeProduction(),hasDraft=simpleScriptLines().length>0,quick=$('#simpleChatForm .chat-quick-actions'),controls=$('#chatSubmitControls'),attachments=$('#creativeAttachments');
  refreshWritingHint();
  for(const [node,html] of [[quick,chatQuickActionsMarkup(active,hasDraft)],[controls,chatSubmitMarkup(active)],[attachments,chatAttachmentsMarkup()]])if(node&&node._chatMarkup!==html){node.innerHTML=html;node._chatMarkup=html;}
  const input=$('#simpleChatInput');if(input)input.placeholder=state.chatTargets[state.project.id]?`说说${creativeTargetLabel()}怎么改…`:hasDraft?'想改哪句？选中它，说说怎么改。':'说个想法，或传张参考图。小都用大白话写。';
}

function stopChatStream(){if(!chatPaintVisible()&&state.chatPaintTimer!==null){clearTimeout(state.chatPaintTimer);state.chatPaintTimer=null;}if(state.chatStream){state.chatStream.source.close();state.chatStream=null;}if(state.chatStreamReconnect){clearTimeout(state.chatStreamReconnect);state.chatStreamReconnect=null;}}
function syncChatStream(){
  const EventSourceClass=window.EventSource;
  if(!EventSourceClass||state.view!=='create'||state.advancedEditor){stopChatStream();return;}
  const job=currentJobs().find(item=>!state.chatStreamStopped.has(item.id)&&['queued','running'].includes(item.status)&&['topics','script','video','pipeline','discussion','creative'].includes(item.kind));
  if(!job){stopChatStream();return;}if(state.chatStream?.jobId===job.id&&state.chatStream?.epoch===state.dataEpoch)return;stopChatStream();
  const projectId=state.project.id,epoch=state.dataEpoch,source=new EventSourceClass(`/api/jobs/${encodeURIComponent(job.id)}/events`);
  state.chatStream={source,jobId:job.id,projectId,epoch,lastEventId:''};
  const receive=event=>{
    if(state.chatStream?.source!==source||state.project?.id!==projectId||state.dataEpoch!==epoch){source.close();if(state.chatStream?.source===source)state.chatStream=null;return;}
    let next;try{next=JSON.parse(event.data)?.job;}catch{return;}
    if(next?.id!==job.id||next.project_id!==projectId)return;
    if(event.lastEventId&&state.chatStream.lastEventId===event.lastEventId)return;
    state.chatStream.lastEventId=event.lastEventId||'';
    const current=state.jobs.find(item=>item.id===next.id);
    if(current&&['completed','failed','cancelled'].includes(current.status)&&['queued','running'].includes(next.status))return;
    if(current?.updated_at&&next.updated_at&&next.updated_at<current.updated_at)return;
    if(current)state.jobs=state.jobs.map(item=>item.id===next.id?next:item);else state.jobs.unshift(next);
    syncChatPresentation(next,{force:true});refreshChatFragments();renderStatus();
    if(['completed','failed','cancelled'].includes(next.status)){source.close();state.chatStream=null;void refreshState(!state.dirty&&!state.saving).then(()=>handleCreativeFollowups()).catch(()=>{});}
  };
  source.addEventListener('job',receive);source.addEventListener('final',receive);source.addEventListener('closed',()=>{source.close();state.chatStreamStopped.add(job.id);if(state.chatStream?.source===source)state.chatStream=null;});
  const reconnect=()=>{source.close();if(state.chatStream?.source!==source)return;state.chatStream=null;state.chatStreamReconnect=setTimeout(()=>{state.chatStreamReconnect=null;syncChatStream();},1500);};
  source.addEventListener('reconnect',reconnect);source.onerror=reconnect;
}
function chatConversationContext(){
  const turns=[];
  for(const job of chatJobs()){
    if(job.options?.user_message)turns.push({role:'user',content:String(job.options.user_message).slice(0,2000)});
    if(job.status!=='completed'||job.result?.stale)continue;
    const reply=job.result?.reply||job.result?.project_patch?.script?.body||chatPreview(job)?.body;
    if(reply)turns.push({role:'assistant',content:String(reply).slice(0,2000)});
  }
  return turns.slice(-6);
}
function chatIntent(message){const text=String(message||'').trim();if(/(?:大模型|模型)/.test(text)&&/(什么|哪个|哪种|当前|现在|用的|使用)/.test(text)&&!/(换成|改成|切换)/.test(text))return 'model';if(/^(先|暂时|现在)?(别|不要|不用|不)(改稿|改文案|重写|修改|改|生成视频|制作视频)[，,。！!\s]*(我先看看|先看看|等一下|我想再看看|$)/.test(text))return 'hold';return 'creative';}
function persistCreativeFollowups(){try{localStorage.setItem(scopedKey('xiaodu-creative-pending'),JSON.stringify([...state.creativeFollowups].slice(-30)));}catch{}}
function restoreCreativeFollowups(){try{const saved=JSON.parse(localStorage.getItem(scopedKey('xiaodu-creative-pending'))||'[]');for(const id of Array.isArray(saved)?saved:[])if(typeof id==='string'&&/^job_[\w-]{8,100}$/.test(id))state.creativeFollowups.add(id);}catch{}}
function forgetCreativeFollowup(id){state.creativeFollowups.delete(id);const context=state.pipelineAudio.get(id);state.pipelineAudio.delete(id);if(context&&context.state!=='closed')void context.close().catch(()=>{});persistCreativeFollowups();}
async function handleCreativeFollowups(){
  if(state.creativeFollowupBusy||state.chatSending||state.jobSubmitBusy||state.simpleBusy||state.dirty||state.saving||state.conflict||state.browserExport||activeProduction())return;
  state.creativeFollowupBusy=true;
  try{
    for(const id of [...state.creativeFollowups]){
      const job=state.jobs.find(j=>j.id===id);if(!job||job.project_id!==state.project?.id||state.creativeFollowupErrors[id])continue;
      if(['failed','cancelled'].includes(job.status)||job.result?.stale){forgetCreativeFollowup(id);continue;}
      if(job.status!=='completed')continue;
      const action=job.result?.next_action,revision=Number(job.result?.output_revision);
      if(!action||!['script','topics','video','export'].includes(action.type)){forgetCreativeFollowup(id);continue;}
      if(state.jobs.some(next=>next.id!==id&&next.project_id===job.project_id&&next.options?.source_creative_job_id===id)){forgetCreativeFollowup(id);continue;}
      if(!Number.isInteger(revision)){state.creativeFollowupErrors[id]='修改已保存。请告诉我下一步想做什么。';forgetCreativeFollowup(id);continue;}
      if(revision>Number(state.project.revision))continue;
      if(revision<Number(state.project.revision)){state.creativeFollowupErrors[id]='这条请求之后，作品已有新修改。已暂停后续制作，你可以按当前版本继续。';forgetCreativeFollowup(id);continue;}
      try{
        let next;const options=action.options||{};
        if(action.type==='script'){state.chatResultView='script';next=await simpleWriteScript(options.revision_note||job.options?.user_message||'','',id);}
        else if(action.type==='topics'){next=await submitJob('topics',{mode:'ai',creator_mode:'simple',business_goal:state.project.settings?.business_goal||'吸引有需要的客户咨询',count:Math.min(3,Number(options.count)||3),...contentOptions(),...directorOptions(),topic_scope:'focused',angle:String(options.angle||job.options?.user_message||'').slice(0,2000),format:state.project.format,source_creative_job_id:id});}
        else if(action.type==='video'){state.chatResultView='video';const audioContext=state.pipelineAudio.get(id);state.pipelineAudio.delete(id);next=await simpleGenerateVideo('',{source_creative_job_id:id,audioContext,...(Array.isArray(options.scene_ids)?{scene_ids:options.scene_ids}:{})});}
        else{state.chatResultView='video';if(!currentTimelineReady())throw new Error('还有画面没有准备好。请告诉我“继续生成缺少的画面”。');const audioContext=state.pipelineAudio.get(id);state.pipelineAudio.delete(id);forgetCreativeFollowup(id);next=await startBrowserExport({engine:'frame',audioContext,expected_project_id:job.project_id,expected_revision:revision});}
        if(next?.id||action.type==='export')forgetCreativeFollowup(id);
      }catch(error){state.creativeFollowupErrors[id]=error.message||'这一步暂时没有完成，可以继续。';}
      break;
    }
  }finally{state.creativeFollowupBusy=false;refreshChatFragments();}
}
async function uploadCreativeReferences(files){
  if(state.chatUploadBusy||state.homeSending||!files.length)return;
  const fromHome=state.view==='home',projectId=fromHome?null:state.project?.id,existing=fromHome?state.homeReferences:state.chatReferences[projectId]||[];
  if(!fromHome&&!projectId)return;
  if(existing.length+files.length>4)throw new Error('一次最多带 4 份参考，请先移除不需要的。');
  for(const file of files){if(!/^(image|audio|video)\//.test(file.type))throw new Error('请选择图片、声音或视频文件。');if(!file.size||file.size>40*1024*1024)throw new Error('单个参考文件不能超过 40 MB。');}
  state.chatUploadBusy=true;refreshChatFragments();
  try{
    for(const file of files){
      const metadata=await CloudExport.inspectMedia(file),form=new FormData();form.append('file',file);form.append('metadata',JSON.stringify(metadata));
      const uploaded=await api('/assets/upload',{method:'POST',body:form});if(!uploaded?.id)throw new Error('没有收到上传结果，请再试一次。');
      if(!state.assets.some(item=>item.id===uploaded.id))state.assets.unshift(uploaded);
      if(fromHome)state.homeReferences=[...state.homeReferences,uploaded.id];else state.chatReferences[projectId]=[...(state.chatReferences[projectId]||[]),uploaded.id];
    }
    if(fromHome&&state.view==='home'||!fromHome&&state.view==='create'&&state.project?.id===projectId){refreshChatFragments();$('#simpleChatInput')?.focus();}

    toast('参考已加入。说说你想用在哪里。');
  }finally{state.chatUploadBusy=false;refreshChatFragments();}
}
function homeProjectData(message,requestId,seriesId=state.homeSeriesId,kind=state.homeIdeaKind,directorMode=state.homeDirectorMode){
  const s=seriesFor(seriesId),series=s?{id:s.id,episode:1,parent_id:null,facts:'',threads:''}:null;
  const director_mode=directorModeFor(directorMode,series?.id).id;
  // Episode structure and presentation format are separate choices. Default
  // to drama even for a single episode unless the creator specifies another.
  const knowledgeMode=kind==='知识讲解'||kind==='财税知识讲解';
  let content_type=kind==='服务介绍'||kind==='品牌介绍'?'brand_intro':knowledgeMode?'knowledge_explainer':'business_story';
  let format=content_type!=='business_story'?'口播':['短剧','情景剧','小故事','口播','漫剧'].includes(kind)?kind:'短剧';
  const request=String(message).replace(/\s+/gu,'');
  // A general explanation uses the regular voiceover lane. The dedicated
  // knowledge mode requires a verified official source for every script.
  const subject=request.replace(/(?:不要|不讲|不做|不是|不用|不涉及|别讲)(?:财税|税务|会计|税收|政策|法律|法规)(?:知识)?(?:讲解|科普)?/gu,'');
  const officialSubject=/税|发票|开票|财务|会计|记账|报销|社保|公积金|五险一金|工商|营业执照|注册资本|行政许可|政策|法规|法律|法条|民法典|公司法|劳动法|劳动合同|普法|知识讲解模式/u.test(subject);
  for(const match of request.matchAll(/情景短剧|短剧|情景剧|漫剧|小故事|口播|双人对话|双人对戏|品牌介绍|服务介绍|介绍(?:一下)?(?:子都|小都)(?:的)?(?:品牌|公司|服务)|知识讲解|知识科普|(?:财税|税务|法律|政策|生活|日常|科学)科普|科普视频|科普一下/gu)){
    const before=request.slice(0,match.index).split(/[。？！?！、，,；;]|而是/u).at(-1);
    const after=request.slice(match.index+match[0].length);
    if(/(?:不要|(?<!特)别|不用|不想|不是|不做|不写|不拍|不能|不再|而非|取消|去掉|避免|拒绝).{0,8}$/u.test(before)||/^(?:行业|公司|制作公司|平台|市场|培训|演员|从业者|不要了|不合适|不行)/u.test(after))continue;
    const word=match[0];
    if(word.includes('介绍')){format='口播';content_type='brand_intro';}
    else if(/科普|讲解/u.test(word)){format='口播';content_type=knowledgeMode||officialSubject?'knowledge_explainer':'business_story';}
    else if(word==='口播')format=word;
    else {format=['情景短剧','双人对话','双人对戏'].includes(word)?'短剧':word;content_type='business_story';}
  }
  const name=Array.from(message.replace(marketMarker,'').replace(/\s+/g,' ').trim()).slice(0,30).join('')||'新的创作';
  const lesson=practicalIntent(message,kind,seriesId,directorMode);
  if(lesson==='duo'){
    const vertical=/竖(?:屏|版)|9[：:]16/.test(request);
    return {request_id:requestId,name,format:'短剧',width:vertical?1080:1920,height:vertical?1920:1080,
      settings:{creator_mode:'simple',director_mode:'single',business_goal:'让同行老板能对照自己的生意，理解子都怎样查清问题',production_brief:message,
        video_engine:'happywan',happywan_mode:'audio_track',brand_ai_label:false,brand_bookends:false,brand_motto:false,brand_mark:false,auto_caption:false,show_title:false,
        story_workflow_version:2,content_type:'business_story',content_region:'national',comedy_mode:'duo',narrative_style:'dry_comedy',opening_strategy:'auto',ending_strategy:'payoff',
        effects_style:'subtle',planned_duration:30,casting_mode:'manual',cast_actor_ids:['owner','xiaodu']}};
  }
  if(lesson){format='口播';content_type='practical_guide';}
  const business_goal=lesson?'让观众能独立完成操作并核对结果':
    content_type==='brand_intro'||director_mode==='leads'?'吸引有需要的客户咨询':'把观众想听的事讲清楚，让人一听就懂。';
  return {request_id:requestId,name,format,
    settings:{...(series?{series}:{}),...(companySpace()&&format==='口播'&&companyHost()?{presenter_actor_id:companyHost().id}:{}),creator_mode:'simple',director_mode,business_goal,production_brief:message,video_engine:'happywan',happywan_mode:'audio_track',auto_caption:false,show_title:false,brand_mark:false,brand_ai_label:false,brand_motto:false,effects_style:'subtle',brand_bookends:false,story_workflow_version:2,opening_strategy:'auto',ending_strategy:'auto',narrative_style:'grounded',planned_duration:lesson?45:30,casting_mode:'auto',content_type,content_region:lesson&&/深圳/.test(message)?'shenzhen':'national',...(lesson?{practical_mode:lesson}:{})}
  };
}
function openReplay(message,{url='',copy='',item=null}={}){
  const space=workspaceIdentity(),user=state.current_user?.id;
  const valid=()=>workspaceIdentity()===space&&state.current_user?.id===user&&!document.body.hasAttribute('data-space-changed');
  pause();
  return window.ReplayStudio.open({url,copy,item,api,valid,ready:()=>providerReady('llm'),esc,
    actors:state.actors.map(a=>({id:a.id,name:actorDisplayName(a)||a.id,voice:a.voice?.label||a.voice?.voiceId||'待配置',portrait:creativeActorPortrait(a)})),
    works:ref=>ref?state.projects.filter(p=>!p.deleted_at&&!state.deletedProjectIds.has(p.id)&&p.script?.replay?.source?.id===ref)
      .map(p=>({id:p.id,name:p.name,
        shots:p.scenes?.length===p.script.replay.spans?.length?p.scenes.map((s,i)=>({start:p.script.replay.spans[i][0],text:String(s.text||'')})):[],
        films:referenceFilms(p)}))
      .sort((a,b)=>Number(!!b.films.length)-Number(!!a.films.length)):[],
    productionReady:()=>providerReady('tts')&&providerReady('happywan'),
    onJob:job=>{if(valid()&&!state.jobs.some(j=>j.id===job.id))state.jobs.unshift(job);},
    host:companyHost()?.id,knowledge:state.knowledge||[],onSource:k=>{if(valid())state.knowledge.unshift(k);},
    onSaved:async id=>{
      if(!valid())return;
      const row=await api('/projects/'+encodeURIComponent(id));
      if(!valid())return;
      state.projects=[row,...state.projects.filter(p=>p.id!==id)];
      if(state.view==='home')refreshHomeFragments();
    },enter:async(id,filmId)=>{
      await selectProject(id);
      if(!filmId||state.project?.id!==id||state.view!=='create')return;
      if(!currentOutputs(id).some(f=>f.id===filmId))return toast('这版成片已不可用，请重新打开作品。');
      state.chatResultView='video';state.previewJobId=filmId;refreshChatFragments();
    },fail:toast});
}
function openLinkReview(message){
  const ref=window.XiaoduReference;
  const fromHome=state.view==='home',projectId=state.project?.id,space=workspaceIdentity(),initialDraft=fromHome?state.homeDraft:state.chatDrafts[projectId];
  const plan=fromHome?currentShoot():null;
  const initialKind=(plan?.kind&&plan.kind!=='auto'?plan.kind:message.match(/口播|短剧|小故事|漫剧/u)?.[0]||
    (fromHome?state.homeIdeaKind:state.project?.format))||'口播';
  const valid=()=>workspaceIdentity()===space&&!document.body.hasAttribute?.('data-space-changed')&&
    (fromHome?state.view==='home'&&state.homeDraft===initialDraft:state.view==='create'&&state.project?.id===projectId&&state.chatDrafts[projectId]===initialDraft);
  const saved=state.homeCreateRequest?.checked;
  const resume=fromHome&&saved&&saved.space===space&&saved.source===message?saved:null;
  if(window.ReplayStudio&&!resume){
    const links=ref.links(message);
    if(links.length===1&&(/复刻|复拍|照着拍|按原片|同款|还原|模仿/.test(message)||window.ReplayStudio.example(links[0])||message.trim()===links[0])){
      return openReplay(message,{url:links[0]});
    }
  }
  return ref.open({message,initialKind,valid,resume,replay:options=>openReplay(message,options),ready:()=>providerReady('llm'),
    lookup:url=>api('/douyin-reference',{method:'POST',data:{url}}),
    submit:async checked=>{
      if(!valid()||state.homeSending||state.chatSending||state.chatUploadBusy||state.simpleBusy||state.jobSubmitBusy||state.browserExport)throw Error('请等当前操作完成后再试。');
      if(fromHome&&state.homeReferences?.length)throw Error('核对模式只读文字。请先移除附件再试，原文件仍留在素材库。');
      if(!fromHome&&(state.homeDraft?.trim()||state.homeReferences?.length||state.homeCreateRequest))throw Error('首页还有没发的内容，请先处理后再另建作品。');
      if(fromHome)checkShoot(plan,checked.kind);
      await closeDialog(true);
      if(!valid())return;
      state.homeDraft=message;
      const accepted=await sendHomeMessage(checked.message,{direct:true,checked:{...checked,source:message,space}});
      if(!accepted&&state.view==='home'&&state.homeDraft===checked.message){
        state.homeDraft=message;refreshHomeFragments();
      }
      if(accepted&&!fromHome&&state.chatDrafts[projectId]===message){state.chatDrafts[projectId]='';window.RescuePanel?.sent(projectId,message);}
    }});
}
async function sendHomeMessage(provided,{direct=false,checked=null}={}){
  const message=String(provided??state.homeDraft??'').trim();
  if(!message||message.length>2000||state.homeSending||state.chatSending||state.chatUploadBusy||state.simpleBusy||state.jobSubmitBusy)return;
  if(state.browserExport){state.homeError='上一条视频仍在合成，请等它完成后发送。';refreshHomeFragments();return;}
  if(!checked&&!state.homeReferences.length&&window.XiaoduTempo?.intent(message))
    return window.XiaoduTempo.open(null,window.XiaoduTempo.intent(message));
  if(!checked&&window.XiaoduReference?.has(message))return openLinkReview(message);
  const references=[...state.homeReferences];
  const seriesId=checked?null:state.homeSeriesId;
  const lesson=checked?null:practicalIntent(message),caseDrama=!checked&&homeCaseAvailable(message),shoot=lesson||checked&&state.view!=='home'?null:currentShoot();
  try{checkShoot(shoot,checked?.kind||homeProjectData(message,'').format);}
  catch(error){state.homeError=error.message;refreshHomeFragments();return;}
  if(caseDrama||lesson&&!references.length&&providerReady('llm'))direct=true;
  if(direct&&!checked&&!caseDrama&&!lesson&&!directStoryAvailable(message)){
    state.homeError='当前需求不适合直接写单集短剧，请用“开始创作”继续。';
    refreshHomeFragments();return;
  }
  const priorCheck=state.homeCreateRequest?.checked;
  const sameReview=(!priorCheck&&!checked)||(priorCheck&&checked&&priorCheck.source===checked.source&&
    priorCheck.space===checked.space&&priorCheck.message===checked.message);
  if(state.homeCreateRequest&&(!sameReview||JSON.stringify(state.homeCreateRequest.shoot||null)!==JSON.stringify(shoot||null)||Boolean(state.homeCreateRequest.direct)!==direct||state.homeCreateRequest.seriesId!==seriesId||
    (state.homeCreateRequest.delivery||'lively')!==(state.homeDelivery||'lively')||(state.homeCreateRequest.directorMode||'')!==state.homeDirectorMode||
    (state.homeCreateRequest.kind||'')!==state.homeIdeaKind)){
    if(state.homeCreateRequest.projectId)toast('原草稿已保留在历史对话中，这次按新方向另开一集。');
    state.homeCreateRequest=null;
  }
  const request=state.homeCreateRequest||(state.homeCreateRequest={direct,shoot,checked,delivery:state.homeDelivery||'lively',polish:!checked&&direct&&(!lesson||lesson==='duo')&&state.homePolish,requestId:uid('home'),projectId:null,message,references,seriesId,kind:state.homeIdeaKind,directorMode:state.homeDirectorMode});
  state.homeDraft=message;state.homeError='';state.homeSending=true;refreshHomeFragments();
  let returnToDraft;
  const rescueId=window.RescuePanel?.key();
  try{
    await saveNow();if(state.conflict)throw new Error('请先处理上一份作品的保存冲突。');
    if(!request.projectId){
      const data=applyShootPlan(checked?homeProjectData('写一条'+checked.kind,request.requestId,null,checked.kind,'single'):
        homeProjectData(request.message,request.requestId,request.seriesId,request.kind,request.directorMode),request.shoot);
      if(checked){
        data.name=Array.from(checked.body.split(/[。？！\n]/u)[0]).slice(0,32).join('')||'参考内容改写';
        data.format=checked.kind;
        Object.assign(data.settings,{production_brief:message,planned_duration:checked.seconds,content_type:'business_story'});
        if(checked.kind==='口播'&&!data.settings.presenter_actor_id&&companyHost())data.settings.presenter_actor_id=companyHost().id;
      }
      if(caseDrama)data.settings.business_goal='按所给案情演绎调查经过和处理结果，区分风险线索与已核实的事实';
      const created=await api('/projects',{method:'POST',data});
      if(!created?.id)throw new Error('没有收到创作回执，请再试一次。');
      request.projectId=created.id;
      if(!state.projects.some(p=>p.id===created.id))state.projects.unshift(created);
    }
    const loaded=await boot(request.projectId,{preserveTheme:true});
    if(!loaded||state.project?.id!==request.projectId)throw new Error('这次创作已建立，暂时未能打开。');
    // A delayed/lost task receipt must reopen the same first conversation, not submit it twice.
    const delivered=state.jobs.find(job=>job.project_id===request.projectId&&job.kind===(direct?'script':'creative')&&job.options?.user_message===request.message);
    const sameSubmission=message===request.message&&JSON.stringify(references)===JSON.stringify(request.references||[]);
    returnToDraft=window.StudioLayers?.sent();
    state.advancedEditor=false;state.view='create';state.chatResultView=null;state.chatShowHistory=false;
    state.chatDrafts[request.projectId]=delivered&&sameSubmission?'':message;
    state.chatReferences[request.projectId]=delivered&&sameSubmission?[]:references;
    state.chatPending=state.chatPending.filter(item=>!(item.project_id===request.projectId&&item.status==='failed'&&item.message===request.message));
    renderEditor();
    let accepted=delivered;
    if(delivered){
      if(direct)trackScriptFollowup(delivered);
      else{state.creativeFollowups.add(delivered.id);persistCreativeFollowups();syncChatStream();void handleCreativeFollowups();}
      if(!sameSubmission)toast('上次消息已经送达，你的新修改已放在对话框里。');
    }else if(direct){
      if(state.project.script?.body||activeProduction())throw new Error('作品已经有稿件或正在制作，请在历史对话中打开。');
      if(!sameSubmission){
        request.message=message;
        request.scriptRequestId=uid('direct');
      }
      const project=state.project;
      const options=checked?{mode:'ai',format:checked.kind,user_message:message,duration:checked.seconds,content_type:'business_story'}:caseDrama?caseScriptOptions(message,request.polish):{mode:'ai',format:project.format,user_message:message,...(request.polish?{adaptive_polish:true}:{})};
      accepted=await submitJob('script',options,{requestId:request.scriptRequestId||('write_'+request.requestId)});
      if(!accepted?.id)throw new Error('没有收到写稿回执，请检查工作台任务。');
      trackScriptFollowup(accepted);
      if(state.project?.id===request.projectId){
        if(state.chatDrafts[project.id]===message)state.chatDrafts[project.id]='';
        const field=$('#simpleChatInput');if(field?.value?.trim()===message)field.value='';
        refreshChatFragments();
      }
    }else{
      request.message=message;request.references=references;
      accepted=await sendChatMessage(message);
      if(!accepted){const failed=state.chatPending.find(item=>item.project_id===request.projectId&&item.status==='failed'&&item.message===message);throw new Error(failed?.error||'这条消息暂时没有送达。');}
    }
    window.RescuePanel?.sent(rescueId,checked?.source||message);
    if(state.homeDraft===message){state.shootPlan=null;state.homePresenter='';state.homeDraft='';state.homeSeriesId='';state.homeIdeaKind='';state.homeDirectorMode='';}
    state.homeReferences=state.homeReferences.filter(id=>!references.includes(id));state.homeCreateRequest=null;state.homeError='';
    toggleHistory(false);renderHeader();return accepted;
  }catch(error){
    returnToDraft?.();
    state.homeError=error.message||'暂时无法开始创作。';state.view='home';renderEditor();return null;
  }finally{state.homeSending=false;refreshChatFragments();}
}
async function sendChatMessage(provided,{useCurrentBrief=false,retrySnapshot=null,preserveDraft=false,modelInfo=false}={}){
  if(state.view==='home')return retrySnapshot?null:sendHomeMessage(provided);
  const projectId=state.project?.id,message=String(provided??state.chatDrafts[projectId]??$('#simpleChatInput')?.value??'').trim();
  if(!message||state.chatSending||state.chatUploadBusy||state.simpleBusy||state.jobSubmitBusy||activeProduction()||state.browserExport||pendingScriptSync())return;
  if(message.length>2000||retrySnapshot&&retrySnapshot.project_id!==projectId)return;
  if(window.XiaoduReference?.has(message))return openLinkReview(message);
  const targetAtSend=retrySnapshot?retrySnapshot.targetAtSend:state.chatTargets[projectId],target=clone(retrySnapshot?retrySnapshot.target||null:targetAtSend||null),targetScene=retrySnapshot?retrySnapshot.targetScene:target?.type==='scene'?JSON.stringify(state.project.scenes.find(scene=>scene.id===target.id)):null,quotes=clone(retrySnapshot?retrySnapshot.quotes||[]:state.chatQuotes[projectId]||[]),references=[...(retrySnapshot?retrySnapshot.references||[]:state.chatReferences[projectId]||[])],pending=retrySnapshot||{id:uid('chat'),project_id:projectId,message,quotes,target,targetAtSend,targetScene,references,status:'sending'},intent=modelInfo?'model':quotes.length?'creative':chatIntent(message);
  if(!retrySnapshot&&!target&&!references.length&&!quotes.length){
    const style=window.XiaoduTempo?.intent(message);
    if(style)return window.XiaoduTempo.open(null,style);
  }
  pending.status='sending';delete pending.error;
  if(!retrySnapshot){
    state.chatPending.push(pending);
    const input=$('#simpleChatInput'),unsent=String(state.chatDrafts[projectId]||input?.value||'').trim();
    if(!preserveDraft||unsent===message){
      state.chatDrafts[projectId]='';
      if(input)input.value='';
    }
  }
  const delivered=()=>{if(!preserveDraft)window.RescuePanel?.sent(projectId,message);};
  state.chatSending=true;refreshChatFragments();let creativeAudio=intent==='creative'?preparePipelineAudio():null;
  try{
    if(intent==='model'){const configured=state.settings?.llm?.model||'',actual=state.project?.script?.generation?.model||'',label=configured.startsWith('doubao-seed-2-1-pro')?'豆包 Seed 2.1 Pro（'+configured+'）':configured;pending.status='answered';pending.reply=configured?'现在由 '+label+' 负责理解需求、写文案和安排画面。'+(actual?'这份文案的实际生成模型是 '+actual+'。':'当前文案还没有模型生成回执。'):'当前还没有连接文案模型。';delivered();return {accepted:true,local:true};}
    if(intent==='hold'){pending.status='answered';pending.reply='好的，先保留当前内容。想改哪里，随时告诉我。';delivered();return {accepted:true,local:true};}
    await ensureSimpleProject();
    if((target||quotes.length)&&state.project.id!==projectId)throw new Error('当前作品已另存为新版本，请在新版本重新选择引用。');
    const submissionProjectId=state.project.id,submissionEpoch=state.dataEpoch;
    await saveNow();
    if(state.project?.id!==submissionProjectId||state.dataEpoch!==submissionEpoch)throw new Error('你已切换对话，这条消息保留在原对话中。');
    if(target&&!Number.isInteger(pending.expected_revision)){if(target.type==='scene'){const index=state.project.scenes.findIndex(scene=>scene.id===target.id);if(index<0||JSON.stringify(state.project.scenes[index])!==targetScene)throw new Error('选中的镜头已有变化，请重新选择后发送。');target.scene_index=index+1;}target.project_revision=Number(state.project.revision);}
    pending.project_id=submissionProjectId;pending.target=clone(target);pending.quotes=clone(quotes);pending.references=[...references];pending.expected_revision ??= Number(state.project.revision);pending.conversation_context ||= clone(chatConversationContext());
    const job=await submitJob('creative',{mode:'ai',user_message:message,conversation_context:pending.conversation_context,...(target?{target}:{}),...(quotes.length?{quotes}:{}),...(references.length?{reference_asset_ids:references}:{})},{requestId:pending.request_id,expectedRevision:pending.expected_revision,onRequestId:id=>{pending.request_id=id;}});
    if(job?.id){state.creativeFollowups.add(job.id);persistCreativeFollowups();if(creativeAudio){state.pipelineAudio.set(job.id,creativeAudio);creativeAudio=null;}const known=state.jobs.find(item=>item.id===job.id);if(known)known.options={...known.options,user_message:message};state.chatPending=state.chatPending.filter(item=>item.id!==pending.id);if(state.chatTargets[projectId]===targetAtSend)delete state.chatTargets[projectId];state.chatReferences[projectId]=(state.chatReferences[projectId]||[]).filter(id=>!references.includes(id));state.chatQuotes[projectId]=(state.chatQuotes[projectId]||[]).filter(quote=>!quotes.some(sent=>sent.id===quote.id));delivered();return job;}
    else throw new Error('没有收到这次请求的回执，请重试。');
  }catch(error){pending.status='failed';pending.error=error.message||'暂时没有发送成功，请重试。';const field=$('#simpleChatInput');if(!retrySnapshot&&state.project?.id===pending.project_id&&!String(state.chatDrafts[pending.project_id]||field?.value||'').trim()){state.chatDrafts[pending.project_id]=message;if(field)field.value=message;}}
  finally{if(creativeAudio&&creativeAudio.state!=='closed')await creativeAudio.close().catch(()=>{});state.chatSending=false;refreshChatFragments();syncChatStream();void handleCreativeFollowups();}
}

let checkedReplayRoute=false;
window.addEventListener?.('hashchange',()=>{
  if(!state.connected||!/^#(?:film=asset_\w+|replay=[1-9]\d{14,19})$/.test(window.location.hash))return;
  checkedReplayRoute=false;checkReplayRoute();
});
function checkReplayRoute(){
  if(checkedReplayRoute)return;
  checkedReplayRoute=true;
  // A deep link opens a dialog once and never starts a paid task.
  const film=/^#film=(asset_\w+)$/.exec(window.location?.hash||'')?.[1];
  if(film){
    const p=state.projects.find(row=>referenceFilms(row).some(f=>f.id===film));
    if(!p)return toast('当前空间没有这份成片，请核对登录账号。');
    void selectProject(p.id).then(()=>{
      if(state.project?.id!==p.id||state.view!=='create')return;
      state.chatResultView='video';state.previewJobId=film;refreshChatFragments();
    }).catch(error=>toast(error.message));
    return;
  }
  const ref=/^#replay=([1-9]\d{14,19})$/.exec(window.location?.hash||'')?.[1];
  if(ref&&window.ReplayStudio)openReplay('',{url:'https://www.douyin.com/video/'+ref});
}
applyIcons();initEvents();boot().then(()=>{setInterval(poll,2000);});

'use strict';
/* 小都工作台 · 原生 JavaScript / 服务端持久化 / 所有生成状态来自真实任务 */
const $ = (s,root=document)=>root.querySelector(s);
const $$ = (s,root=document)=>Array.from(root.querySelectorAll(s));
const esc = value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone = value=>JSON.parse(JSON.stringify(value));
const uid = prefix=>`${prefix}_${crypto.randomUUID().replace(/-/g,'').slice(0,12)}`;
const clamp=(n,a,b)=>Math.min(b,Math.max(a,Number(n)||0));
const icons={
 plus:'M12 5v14M5 12h14',minus:'M5 12h14',close:'m6 6 12 12M6 18 18 6',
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
 video:'M3 5h13v14H3zM16 10l5-4v12l-5-4',
 audio:'M9 18V5l11-2v13M9 5l11-2M9 17a3 3 0 1 0-3 3c2 0 3-1 3-3Zm11-2a3 3 0 1 0-3 3c2 0 3-1 3-3Z',
 check:'m5 12 4 4L19 6',arrow:'M4 12h16m-6-6 6 6-6 6',refresh:'M20 4v6h-6M4 20v-6h6M20 10a8 8 0 0 0-14-5M4 14a8 8 0 0 0 14 5',
 edit:'m15 4 5 5M4 16 16 4a2 2 0 0 1 3 3L7 19l-4 1 1-4Z',copy:'M8 8h13v13H8zM3 16V3h13',
 clock:'M12 7v5l3 2',folder:'M3 6h7l2 3h9v12H3V6Z',file:'M5 3h9l5 5v13H5zM14 3v6h5',stop:'M5 5h14v14H5z',info:'M12 11v6M12 7h.01',eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z',external:'M14 3h7v7m0-7L10 14M10 3H3v18h18v-7',
};

const jobNames={topics:'生成选题',script:'生成对白脚本',storyboard:'整理角色对白',voice:'准备对白配音',video:'生成有声视频',pipeline:'B 版自动生产',render:'导出成片',review:'内容检查',package:'工程与字幕草稿'};
const statusNames={queued:'排队中',running:'执行中',completed:'已完成',failed:'需要处理',cancelled:'已取消',pending:'待审核',approved:'已通过',rejected:'需修改',draft:'草稿',idea:'备选',selected:'使用中',archived:'已归档',verified:'已人工核验',unverified:'未核验'};
const state={project:null,projects:[],actors:[],assets:[],topics:[],knowledge:[],jobs:[],reviews:[],versions:[],settings:{},capabilities:{},view:'create',step:'topic',dirty:false,changeSeq:0,saving:false,conflict:false,dialogView:null,dialogDirty:false,pageDirty:false,actorEditor:null,editingKnowledge:null,connected:false,seenJobs:new Map(),polling:false,providerDiscovery:{},providerVerification:{},providerBusy:new Set(),advanceBusy:false,advanceErrors:new Map(),advanceLast:new Map(),autoExportJobs:new Set(),pipelineAudio:new Map(),autoExportStarting:false,jobActionBusy:new Set(),jobDetailsOpen:new Map(),jobRequests:new Map(),jobSubmitBusy:false,bForkRequest:null,bForkBusy:false,browserExport:null,lastBrowserExport:null,previewJobId:null,actorSearch:'',worksSearch:'',worksFilter:'all',jobsScope:'current',deletedProjects:[],deletedProjectsLoaded:false,deletedProjectsLoading:false,deletedProjectsError:'',appearanceBusy:false,deletedProjectIds:new Set(),projectActionBusy:false,dataEpoch:0,draftSceneRows:null,scriptFollowups:new Set(),scriptFollowupBusy:false,brand_profile:null,brandIntroBusy:false,brandIntroRequest:null};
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

function toast(message,type='info',timeout=4300){const el=document.createElement('div');el.className=`toast ${type==='error'?'error':''}`;el.id=`toast-${++toastCounter}`;el.innerHTML=icon(type==='error'?'info':'check')+`<span>${esc(message)}</span>`;$('#toastStack').append(el);setTimeout(()=>el.remove(),timeout);}

async function api(path,{method='GET',data,body,signal}={}){const headers={};let payload=body;if(data!==undefined){headers['Content-Type']='application/json';payload=JSON.stringify(data);}const res=await fetch(`/api${path}`,{method,headers,body:payload,signal,cache:'no-store'});if(!res.ok){let err;try{err=await res.json();}catch{err={detail:`请求失败 (${res.status})`};}let msg=typeof err.detail==='string'?err.detail:JSON.stringify(err.detail||err);const e=new Error(msg);e.status=res.status;throw e;}return res.status===204?null:res.json();}

function showError(message){$('#errorText').textContent=message;$('#errorStrip').hidden=false;}

function setSaveState(label,kind=''){const el=$('#saveState');el.className=`save-state ${kind}`;$('#saveText').textContent=label;}

function queueSave(){clearTimeout(saveTimer);if(state.conflict)return;setSaveState('正在保存更改…','is-saving');saveTimer=setTimeout(()=>saveNow().catch(()=>{}),650);}

async function saveNow(){clearTimeout(saveTimer);if(savePromise){await savePromise;if(state.dirty&&!state.conflict)return saveNow();return;}if(state.conflict)throw new Error('请先处理项目保存冲突，避免覆盖本地改动。');if(!state.dirty||!state.project)return;const seq=state.changeSeq,id=state.project.id,patch={...editable(),expected_revision:state.project.revision};state.saving=true;setSaveState('正在保存更改…','is-saving');savePromise=(async()=>{try{const saved=await api(`/projects/${encodeURIComponent(id)}`,{method:'PATCH',data:patch});if(state.project?.id!==id)return;state.project.revision=saved.revision;state.project.updated_at=saved.updated_at;state.project.review_status=saved.review_status||'pending';if(state.changeSeq===seq){state.project=saved;state.dirty=false;}state.projects=state.projects.map(x=>x.id===id?{...x,name:saved.name,revision:saved.revision}:x);setSaveState(state.dirty?'仍有更改待保存':`所有更改已保存 · v${saved.revision}`,state.dirty?'is-saving':'');renderHeader();renderStatus();}catch(e){if(e.status===409){state.conflict=true;setSaveState('检测到更新冲突','has-conflict');showError('项目已有新版本，本地改动已保留。请下载本地改动后重新载入，再合并编辑。');}else{setSaveState('保存失败，可重试','has-conflict');showError(`保存失败：${e.message}`);}throw e;}finally{state.saving=false;savePromise=null;}})();await savePromise;if(state.dirty&&!state.conflict)return saveNow();}

function downloadLocal(){const blob=new Blob([JSON.stringify({schema_version:1,application:'xiaodu-studio',project:state.project},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`${state.project.name}_本地改动.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}

function confirmAction(title,message,label='确认'){return new Promise(resolve=>{confirmResolve=resolve;$('#confirmTitle').textContent=title;$('#confirmText').textContent=message;$('#confirmAccept').textContent=label;$('#confirmDialog').showModal();});}

function resolveConfirm(value){$('#confirmDialog').close();if(confirmResolve){confirmResolve(value);confirmResolve=null;}}

function awaitingRender(job){return Boolean(job&&!['failed','cancelled'].includes(job.status)&&job.result?.awaiting_browser_render&&!job.result?.final_render_job_id&&!job.result?.stale);}

function jobRevisionConflict(job){
  if(!job)return null;
  const diagnostic=job.diagnostics||{};
  if(diagnostic.revision_conflict===true)return diagnostic;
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
  // Resume during the original user gesture, before saving/reading media asynchronously.
  const AudioContextClass=window.AudioContext||window.webkitAudioContext;
  const audioContext=options.audioContext||new AudioContextClass();const audioReady=audioContext.resume();const format=capability.container==='mp4'?'MP4':'WebM';
  try{await audioReady;await saveNow();}catch(error){await audioContext.close().catch(()=>{});throw error;}
  pause();
  const snapshot=clone({project:state.project,actors:state.actors,assets:state.assets});
  const controller=new AbortController();state.browserExport={controller,project_id:snapshot.project.id,progress:0,message:'准备导出…'};
  state.dialogDirty=false;
  showDialog(`正在导出 ${format}`,`<div class="notice" style="margin-bottom:20px"><strong>${esc(snapshot.project.name)}</strong><p style="margin-top:6px">版本 v${snapshot.project.revision} · ${capability.engine==='frame'?'逐帧处理固定时间戳，请保持页面打开。':'兼容合成，请保持页面在前台。'}</p></div><div class="row spread"><span id="browserExportMessage" class="muted small">正在准备素材…</span><span id="browserExportPercent" class="mono">0%</span></div><div id="browserExportProgress" class="progress" role="progressbar" aria-label="浏览器导出进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span style="width:0%"></span></div><p class="hint">保留 HappyWan 原生声音，使用固定帧时间戳导出。合成不会再次叠加参考配音。</p>`,`<span class="hint">完成后保存到私人工作区</span><button class="btn" data-action="cancel-browser-export">取消导出</button>`,{view:'browser-export',iconName:'download',width:680});
  const progress=detail=>{
    if(!state.browserExport)return;
    state.browserExport.progress=detail.progress;state.browserExport.message=detail.message;
    const bar=$('#browserExportProgress'),label=$('#browserExportMessage'),percent=$('#browserExportPercent');
    if(bar){bar.setAttribute('aria-valuenow',Math.round(detail.progress));$('span',bar).style.width=`${detail.progress}%`;}
    if(label)label.textContent=detail.message;if(percent)percent.textContent=`${Math.round(detail.progress)}%`;
    $('#statusJobs').textContent=detail.message;$('#queueProgress').style.width=`${detail.progress}%`;
  };
  try{
    const output=await CloudExport.record(snapshot,{...options,engine:capability.engine,audioContext,signal:controller.signal,onProgress:progress});
    const actualFormat=output.container==='mp4'?'MP4':'WebM',actualEncoding=browserEncodingLabel(output);
    const filename=`${snapshot.project.name.replace(/[\\/:*?"<>|]/g,'_')}_v${snapshot.project.revision}.${output.container||'webm'}`;
    state.lastBrowserExport={...output,filename,project_id:snapshot.project.id,revision:snapshot.project.revision};
    if(controller.signal.aborted)throw controller.signal.reason;
    progress({progress:94,message:'合成已完成，正在保存视频、字幕和脚本…'});
    const fd=new FormData();fd.append('file',output.blob,filename);fd.append('project_id',snapshot.project.id);fd.append('expected_revision',String(snapshot.project.revision));
    fd.append('metadata',JSON.stringify({width:output.width,height:output.height,fps:output.fps,duration:output.duration,renderer:output.renderer,container:output.container,mime:output.mime,requested_mime:output.requested_mime,recorder_mime:output.recorder_mime,chunk_mime:output.chunk_mime,video_codec:output.video_codec,audio_codec:output.audio_codec,codec_source:output.codec_source,target_fps:output.target_fps||output.fps,render_stats:output.render_stats,export_engine:output.export_engine,has_audio:true}));
    if(options.source_job_id)fd.append('source_job_id',options.source_job_id);
    const response=await api('/jobs/client-render',{method:'POST',body:fd,signal:controller.signal});
    const job=response.job||response;
    if(job.status!=='completed'||!job.result?.video_url)throw new Error('视频已上传，但服务端未返回完整导出记录，请在作品页的制作记录中检查。');
    progress({progress:100,message:'导出已保存到私人工作区'});
    state.browserExport=null;state.seenJobs.set(job.id,'completed');
    await refreshState(false);
    if(!state.jobs.some(j=>j.id===job.id))state.jobs.unshift(job);
    showDialog(`${actualFormat} 导出完成`,`<div class="notice" style="margin-bottom:16px">真实导出文件已保存。编码：${esc(actualEncoding)}。可预览成片，或下载视频、字幕及脚本。<br>来源项目：${esc(snapshot.project.name)} · v${snapshot.project.revision}</div>${jobCard(job)}`,`<button class="btn" data-action="download-browser-export">${icon('download')} 下载本次 ${actualFormat}</button><button class="btn primary" data-action="watch-render" data-id="${esc(job.id)}">${icon('play')} 查看成片</button>`,{view:'export-result',iconName:'check',width:760});
    toast(`${actualEncoding}、字幕和脚本已保存`);
    return job;
  }catch(error){
    state.browserExport=null;
    const cancelled=error?.name==='AbortError';
    renderExport();
    const message=cancelled?'已取消导出。若文件已提交保存，可在作品页的制作记录中核对。':error?.message||'浏览器导出失败，请重试。';
    formError(message);toast(message,cancelled?'info':'error',7000);
    if(state.lastBrowserExport?.project_id===snapshot.project.id&&state.lastBrowserExport.revision===snapshot.project.revision&&error?.status===409)formError('导出期间项目已更新，本次文件没有登记为新版本成片。可下载已合成文件，或重新载入当前项目后再导出。');
  }finally{state.browserExport=null;if(audioContext.state!=='closed')await audioContext.close().catch(()=>{});renderStatus();}
}

function providerLabel(key){return {llm:'脚本模型',tts:'对白配音',happywan:'HappyWan 模型'}[key]||key;}

function detectedProvider(key){
  const d=state.providerDiscovery[key]||state.settings?.discoveries?.[key];
  if(d?.provider)return typeof d.provider==='string'?d.provider:(d.provider.name||d.provider.label||d.provider.id);
  const address=state.settings?.[key]?.base_url||'';
  if(key==='happywan')return /\.maas\.aliyuncs\.com(?:\/|$)/.test(address)?'阿里云百炼 · HappyWan':'HappyWan · 待填写业务空间地址';
  if(address.includes('ark.'))return '火山引擎 · 方舟';
  if(address.includes('voice.')||address.includes('openspeech.'))return '火山引擎 · 豆包语音';
  return address?'兼容模型服务':'尚未识别';
}

function modelOptions(key,filter='',current){
  const d=state.providerDiscovery[key]||state.settings?.discoveries?.[key]||{};
  const selected=current??state.settings?.[key]?.model??'';
  const all=Array.isArray(d.models)?d.models:key==='happywan'?happywanOfficialModels:[];
  const matches=all.filter(m=>!filter||`${m.name||m.label||''} ${m.id} ${m.vendor||m.owned_by||''}`.toLowerCase().includes(filter.toLowerCase()));
  const found=all.some(m=>m.id===selected);
  let html=`<option value="">${key==='tts'?(all.length?'请选择语音模型':'保存后自动识别语音模型'):(all.length?'请选择已发现的模型':'保存密钥后自动获取模型')}</option>`;
  if(selected&&!found)html+=`<option value="${esc(selected)}" selected>${esc(selected)} · ${key==='tts'?'已保存，待验证':'已保存，目录待核对'}</option>`;
  for(const m of matches){html+=`<option value="${esc(m.id)}"${m.id===selected?' selected':''}>${esc(m.name||m.label||m.id)}${(m.name||m.label)&&m.name!==m.id&&m.label!==m.id?' · '+esc(m.id):''}</option>`;}
  if(found&&!matches.some(m=>m.id===selected)){const m=all.find(m=>m.id===selected);html+=`<option value="${esc(selected)}" selected>${esc(m.name||m.label||selected)} · 当前选择</option>`;}
  return html;
}

function modelCountText(key){
  if(state.providerBusy.has(key))return '正在刷新';
  if(key==='happywan'&&!state.providerDiscovery[key]?.models&&!state.settings?.discoveries?.[key]?.models)return '3 个官方型号';
  const discovery=state.providerDiscovery[key]||state.settings?.discoveries?.[key];
  return Array.isArray(discovery?.models)?`${discovery.models.length} 个模型`:'';
}

function updateModelDetail(key){
  const select=$(`#modelSelect_${key}`),target=$(`#modelDetail_${key}`);if(!select||!target)return;
  const discovery=state.providerDiscovery[key]||state.settings?.discoveries?.[key]||{},model=(discovery.models||[]).find(m=>m.id===select.value);
  if(key==='happywan'){target.textContent='来源：阿里云 HappyWan 官方接口；型号自动列出，账号权限以实际生成结果为准。';return;}
  if(discovery.source==='official_protocol'){target.textContent='来源：豆包语音官方接口；支持 2.0 / 3.0，按演员绑定的音色与模型配音，实际权限以验证结果为准。';return;}
  if(!model){target.textContent=key==='tts'?'保存后自动识别语音服务，沿用演员已保存的参考音色参数。':select.value?'当前选择尚未在目录中确认，可点击验证模型。':'保存密钥后会自动获取模型列表。';return;}
  const vendor=model.vendor||model.owned_by||model.owner||model.manufacturer;
  const name=typeof vendor==='object'?(vendor.name||vendor.id):vendor;
  target.textContent=`模型厂商：${name||'服务目录未提供'}${model.task_type?' · '+model.task_type:''}${model.description?' · '+String(model.description).slice(0,120):''}`;
}

function providerStatusMarkup(key){
  const discovery=state.providerDiscovery[key]||state.settings?.discoveries?.[key],verified=state.providerVerification[key]||state.settings?.verifications?.[key];
  const cap=state.capabilities?.[key]||{},secret='api_key';
  const saved=Boolean(state.settings?.[key]?.[secret+'_configured']);
  const busy=state.providerBusy.has(key);
  const checks=[`<span class="pill ${saved?'good':''}">${saved?'密钥已保存':'密钥未保存'}</span>`];
  if(discovery)checks.push(`<span class="pill ${discovery.authenticated?'good':discovery.error?'bad':''}">${discovery.authenticated?'目录已连接':discovery.error?'目录读取失败':discovery.source==='official_protocol'?'官方接口识别':discovery.source==='official_catalog'?'官方模型目录':'目录已获取'}</span>`);
  if(verified){const configurationOnly=verified.ok&&verified.level==='configuration';checks.push(`<span class="pill ${configurationOnly?'':verified.ok?'good':'bad'}">${configurationOnly?'配置格式已检查':verified.ok&&verified.level==='generation'?'实际生成已验证':verified.ok?'验证通过':'验证未通过'}</span>`);}
  else if(cap.verified)checks.push('<span class="pill good">实际调用已验证</span>');
  const detail=busy?'正在连接已配置的服务…':verified?.message||discovery?.message||(key==='happywan'?'请填写百炼业务空间地址与 API Key；模型型号按官方文档列出，实际生成成功后才标记已验证。':key==='tts'?'保存后按语音服务的官方接口识别模型，沿用演员已保存的参考音色参数；实际配音权限需验证。':'保存后自动获取模型目录；实际验证结果单独显示。');
  return `<div class="row wrap" style="margin-bottom:6px">${checks.join('')}</div><div class="hint ${discovery?.error||verified?.ok===false?'danger':''}" role="status">${esc(detail)}</div>${discovery?.checked_at?`<div class="hint">最近获取：${fmtDate(discovery.checked_at)}</div>`:''}`;
}

function providerConnectionLabel(key){
  if(!providerReady(key))return '待配置';
  const verification=state.providerVerification[key]||state.settings?.verifications?.[key]||state.capabilities?.[key]?.verification;
  const verified=verification?verification.ok===true&&verification.level==='generation':state.capabilities?.[key]?.verified===true;
  return verified?'已验证':'已配置';
}

function renderHappyWanSettings(){
  const key='happywan',config=state.settings.happywan||{},busy=state.providerBusy.has(key);
  return `<section class="provider-block" data-provider-section="happywan"><div class="section-row"><div class="row"><span class="provider-symbol">${icon('video')}</span><div><h3>HappyWan · 音画一体</h3><p class="hint">人物参考图 + 完整对白参考，生成整段有声视频。</p></div></div><span id="providerBadge_happywan" class="pill ${providerConnectionLabel(key)==='已验证'?'good':''}">${providerConnectionLabel(key)}</span></div><div class="provider-identity"><span class="hint">调用平台 · 自动识别</span><strong id="providerName_happywan">${esc(detectedProvider(key))}</strong><span class="hint">官方型号自动列出 · 账号权限以真实生成结果为准</span></div><div class="form-grid"><div class="field span-2"><label for="providerUrl_happywan">百炼业务空间服务地址</label><input id="providerUrl_happywan" type="url" name="happywan.base_url" value="${esc(config.base_url||'')}" placeholder="https://你的业务空间ID.cn-beijing.maas.aliyuncs.com"><span class="hint">在百炼业务空间复制完整地址，地域应与 Key 一致。HappyWan 使用业务空间专属域名。</span><div class="row wrap"><a href="https://bailian.console.aliyun.com/" target="_blank" rel="noopener noreferrer">打开百炼控制台</a><a href="https://help.aliyun.com/zh/model-studio/happywan-video-generation-api-reference" target="_blank" rel="noopener noreferrer">查看官方接入说明</a></div></div><div class="field span-2"><div class="row spread"><label for="modelSelect_happywan">HappyWan 型号 <span id="modelCount_happywan" class="hint">${modelCountText(key)}</span></label><button class="btn small" type="button" data-action="discover-provider" data-id="happywan"${busy?' disabled':''}>${icon('refresh')} 刷新官方型号</button></div><select id="modelSelect_happywan" name="happywan.model" aria-label="HappyWan 模型型号">${modelOptions(key,'',config.model||'happywan-prime')}</select><div id="modelDetail_happywan" class="hint">来源：阿里云 HappyWan 官方接口；无需手动填写厂商或型号。</div></div><div class="field"><label for="providerKey_happywan">API Key <span>${config.api_key_configured?'已保存 · 留空保留':'未保存'}</span></label><input id="providerKey_happywan" type="password" autocomplete="new-password" name="happywan.api_key" value="" placeholder="${config.api_key_configured?'替换时填写新 Key':'加密保存在站点服务端'}"></div><div class="field" style="justify-content:flex-end"><div class="row spread"><label class="check-item"><input type="checkbox" name="happywan.api_key_clear"><span>清除密钥</span></label><button class="btn small" type="button" data-action="test-provider" data-id="happywan"${busy?' disabled':''}>检查 HappyWan 配置</button></div></div></div><div class="provider-status" id="providerResult_happywan">${providerStatusMarkup(key)}</div><p class="hint">配置检查不创建付费视频。完成配置后，回到创作页生成有声视频。</p></section>`;
}

function renderSettingsPage(){
  const section=(key,title,description)=>{const config=state.settings[key]||{},busy=state.providerBusy.has(key);return `<section class="provider-block" data-provider-section="${key}"><div class="section-row"><div class="row"><span class="provider-symbol">${icon(key==='tts'?'audio':'script')}</span><div><h3>${title}</h3><p class="hint">${description}</p></div></div><span id="providerBadge_${key}" class="pill ${providerConnectionLabel(key)==='已验证'?'good':''}">${providerConnectionLabel(key)}</span></div><div class="provider-identity"><span class="hint">调用平台 · 自动识别</span><strong id="providerName_${key}">${esc(detectedProvider(key))}</strong><span class="hint">${key==='tts'?'语音模型按官方接口识别，参考音色沿用角色绑定':'型号来自服务目录，已有选择会保留'}</span></div><div class="field"><div class="row spread"><label for="modelSelect_${key}" class="field-label">${key==='tts'?'语音模型':'脚本模型'} <span id="modelCount_${key}" class="hint">${modelCountText(key)}</span></label><button class="btn small" type="button" data-action="discover-provider" data-id="${key}"${busy?' disabled':''}>${icon('refresh')} 刷新模型</button></div><div class="model-picker"><input type="search" data-model-search="${key}" aria-label="搜索${providerLabel(key)}" placeholder="搜索模型名称"><select id="modelSelect_${key}" name="${key}.model" aria-label="${providerLabel(key)}型号">${modelOptions(key)}</select></div><div id="modelDetail_${key}" class="hint"></div></div><div class="two-col"><div class="field"><label for="providerKey_${key}">API Key <span>${config.api_key_configured?'已保存 · 留空保留':'未保存'}</span></label><input id="providerKey_${key}" type="password" autocomplete="new-password" name="${key}.api_key" placeholder="${config.api_key_configured?'仅替换时填写':'加密保存在站点服务端'}" value=""></div><div class="field" style="justify-content:flex-end"><button class="btn" type="button" data-action="test-provider" data-id="${key}"${busy?' disabled':''}>验证${providerLabel(key)}</button></div></div><details class="provider-advanced"><summary>连接地址与高级设置</summary><div class="field"><label for="providerUrl_${key}">服务地址</label><input id="providerUrl_${key}" type="url" name="${key}.base_url" value="${esc(config.base_url||'')}"></div><div class="field"><label for="manualModel_${key}">手动模型 / Endpoint ID</label><input id="manualModel_${key}" data-manual-model="${key}" placeholder="仅目录未列出时填写" value=""></div><label class="check-item"><input type="checkbox" name="${key}.api_key_clear"><span>清除这项服务的已保存密钥</span></label></details><div class="provider-status" id="providerResult_${key}">${providerStatusMarkup(key)}</div></section>`;};
  renderSettingsShell('模型与偏好',`<form id="settingsForm">${section('llm','脚本与选题','从主题生成中文选题和角色对白。')}${section('tts','对白参考配音','使用角色绑定音色，逐句准备完整对白参考。')}${renderHappyWanSettings()}</form>`,`<span class="hint">密钥留空保留；服务连接与实际生成分别记录。</span><button class="btn primary" form="settingsForm" type="submit">${icon('check')} 保存并获取模型</button>`);
  for(const key of ['llm','tts','happywan'])updateModelDetail(key);
}
function refreshProviderUI(key){
  if(state.view!=='settings')return;
  const selected=$(`#modelSelect_${key}`),current=selected?.value;
  if(selected)selected.innerHTML=modelOptions(key,$(`[data-model-search="${key}"]`)?.value||'',current||state.settings[key]?.model);
  const title=$(`#providerName_${key}`);if(title)title.textContent=detectedProvider(key);
  const count=$(`#modelCount_${key}`);if(count)count.textContent=modelCountText(key);
  const badge=$(`#providerBadge_${key}`);if(badge){badge.textContent=providerConnectionLabel(key);badge.className=`pill ${badge.textContent==='已验证'?'good':''}`;}
  const result=$(`#providerResult_${key}`);if(result)result.innerHTML=providerStatusMarkup(key);updateModelDetail(key);
  $$(`[data-provider-section="${key}"] button[data-action]`).forEach(b=>b.disabled=state.providerBusy.has(key));
}

async function discoverProvider(key,{save=false,silent=false}={}){
  if(!['llm','tts','happywan'].includes(key)||state.providerBusy.has(key))return;
  if(save)await saveSettingsForm($('#settingsForm'),false,{only:key,discover:false});
  state.providerBusy.add(key);refreshProviderUI(key);
  try{
    const result=await api('/settings/discover',{method:'POST',data:{provider:key}});
    state.providerDiscovery[key]=result;
    if(result.settings){state.settings=result.settings;state.capabilities=result.settings.capabilities||state.capabilities;}
    if(!silent)toast(result.message||`已获取 ${result.models?.length||0} 个模型`,result.error?'error':'info');
    return result;
  }catch(error){state.providerDiscovery[key]={...(state.providerDiscovery[key]||{}),error:true,authenticated:false,message:error.message,checked_at:new Date().toISOString()};if(!silent)toast(error.message,'error');}
  finally{state.providerBusy.delete(key);refreshProviderUI(key);renderServiceState();}
}

async function discoverConfiguredProviders(){
  for(const key of ['llm','tts','happywan'])if(state.settings[key]?.api_key_configured&&!state.providerDiscovery[key])await discoverProvider(key,{silent:true});
}

async function verifyProvider(key){
  if(state.providerBusy.has(key))return;
  await saveSettingsForm($('#settingsForm'),false,{only:key,discover:false});
  const voiceSignature=()=>JSON.stringify(['provider','model','voiceId','speed','volume','pitch'].map(field=>actor('xiaodu')?.voice?.[field]));
  const testedVoice=key==='tts'?voiceSignature():null;
  state.providerBusy.add(key);refreshProviderUI(key);
  try{const result=await api('/settings/test',{method:'POST',data:{provider:key}});if(key==='tts'&&(result.stale_result||testedVoice!==voiceSignature())){delete state.providerVerification.tts;await refreshState(false);toast('参考音色已更新，请重新测试当前音色。');return;}state.providerVerification[key]=result;if(result.settings){state.settings=result.settings;state.capabilities=result.settings.capabilities||state.capabilities;}toast(`${providerLabel(key)}：${result.message||'验证完成'}`,result.ok?'info':'error',6500);}
  catch(error){state.providerVerification[key]={ok:false,message:error.message};toast(error.message,'error',6500);}
  finally{state.providerBusy.delete(key);refreshProviderUI(key);}
}

async function saveSettingsForm(form,rerender=true,{only,discover=true}={}){
  if(!form)return;
  const fd=new FormData(form),payload={},keys=only?[only]:['llm','tts','happywan'];
  for(const provider of keys){payload[provider]={};for(const [key,value] of fd.entries()){if(!key.startsWith(provider+'.'))continue;const field=key.split('.')[1];payload[provider][field]=field.endsWith('_clear')?true:String(value).trim();}}
  const previous=state.settings;const saved=await api('/settings',{method:'PATCH',data:payload});state.settings=saved;state.capabilities=saved.capabilities||state.capabilities;
  for(const key of keys){
    const block=$(`[data-provider-section="${key}"]`,form);block?.querySelectorAll('input[type=password]').forEach(i=>i.value='');block?.querySelectorAll('input[name$="_clear"]').forEach(i=>i.checked=false);
    const value=payload[key]||{},secret='api_key',address='base_url';
    const connectionChanged=Boolean(value[secret]||value[secret+'_clear']||(value[address]!==undefined&&value[address]!==previous[key]?.[address]));
    if(connectionChanged)delete state.providerDiscovery[key];
    if(connectionChanged||(value.model!==undefined&&value.model!==previous[key]?.model))delete state.providerVerification[key];
  }
  state.dialogDirty=false;state.pageDirty=false;
  if(rerender)renderSettingsPage();
  if(discover)await discoverConfiguredProviders();
  if(rerender){renderServiceState();toast('设置已保存；模型列表与调用验证分别记录。');}
  return saved;
}

function preparePipelineAudio(){
  const AudioClass=window.AudioContext||window.webkitAudioContext;if(!AudioClass)return null;
  try{const context=new AudioClass();void context.resume().catch(()=>{});return context;}catch{return null;}
}

async function forkJob(id){
  if(state.jobActionBusy.has(id))return;
  const original=state.jobs.find(j=>j.id===id);
  if(!original||!['failed','cancelled'].includes(original.status)||!jobRevisionConflict(original))throw new Error('只有明确发生项目版本冲突的任务可以另存工程恢复。');
  state.jobActionBusy.add(id);
  let audioContext=original.options?.render?preparePipelineAudio():null,next;
  try{
    renderJobsDialog();
    if(state.dirty||state.saving)await saveNow();
    const recoveryId=original.recovery_job_id||original.result?.recovery_job_id;
    const response=recoveryId?await api(`/jobs/${encodeURIComponent(recoveryId)}`):await api(`/jobs/${encodeURIComponent(id)}/fork`,{method:'POST'});
    next=response.job||response;
    if(!next.id||!next.project_id)throw new Error('恢复服务未返回完整工程记录，请刷新作品页的制作记录核对。');
    original.recovery_job_id=next.id;original.recovery_project_id=next.project_id;
    state.autoExportJobs.delete(id);state.advanceErrors.delete(id);
    const previousAudio=state.pipelineAudio.get(id);if(previousAudio&&previousAudio!==audioContext)void previousAudio.close().catch(()=>{});state.pipelineAudio.delete(id);
    state.dialogDirty=false;
    const loaded=await boot(next.project_id,{preserveTheme:true});
    if(!loaded||state.project?.id!==next.project_id)throw new Error('恢复工程已创建，但载入失败。请到作品页查找恢复工程，或在原任务的制作记录中继续恢复。');
    if(!state.jobs.some(j=>j.id===next.id))state.jobs.unshift(next);
    state.seenJobs.set(next.id,next.status);state.advanceErrors.delete(next.id);
    if(next.options?.render&&(['queued','running'].includes(next.status)||awaitingRender(next))){state.autoExportJobs.add(next.id);if(audioContext){state.pipelineAudio.set(next.id,audioContext);audioContext=null;}}
    renderJobsDialog();renderStatus();toast('已打开恢复工程；继续执行未完成步骤，已有产物会复用。');
    void advanceQueue();void maybeAutoExport();return next;
  }finally{
    if(audioContext&&audioContext.state!=='closed')await audioContext.close().catch(()=>{});
    state.jobActionBusy.delete(id);if(state.dialogView==='jobs')renderJobsDialog();
  }
}

async function retryJob(id){
  if(state.jobActionBusy.has(id))return;
  const job=state.jobs.find(j=>j.id===id);if(!job)return;
  if(jobRevisionConflict(job))throw new Error('此任务已有项目版本冲突，请点击“保留已生成内容另存新项目继续”。');
  if(job.kind==='publish')throw new Error('当前版本不再提供外部发布功能。');
  state.jobActionBusy.add(id);let audioContext=job.options?.render?preparePipelineAudio():null;
  try{
    renderJobsDialog();const response=await api(`/jobs/${encodeURIComponent(id)}/retry`,{method:'POST'}),next=response.job||response;
    trackScriptFollowup(next);
    state.advanceErrors.delete(id);await refreshState(!state.dirty&&!state.saving);
    if(next.options?.render){state.autoExportJobs.add(next.id);if(audioContext){state.pipelineAudio.set(next.id,audioContext);audioContext=null;}}
    state.seenJobs.set(next.id,next.status);renderJobsDialog();void advanceQueue();return next;
  }catch(error){await refreshState(!state.dirty&&!state.saving).catch(()=>{});renderJobsDialog();throw error;}
  finally{if(audioContext&&audioContext.state!=='closed')await audioContext.close().catch(()=>{});state.jobActionBusy.delete(id);if(state.dialogView==='jobs')renderJobsDialog();}
}

async function continuePipelineRender(id,exportOptions={}){
  const job=state.jobs.find(j=>j.id===id);if(!job||!awaitingRender(job))return;
  const audioContext=state.pipelineAudio.get(id)||preparePipelineAudio();state.pipelineAudio.delete(id);state.autoExportJobs.delete(id);
  try{await saveNow();if(job.project_id!==state.project.id)await selectProject(job.project_id);else await refreshState(true);const refreshed=state.jobs.find(j=>j.id===id)||job,strictSource=refreshed.kind==='pipeline'&&(refreshed.options?.video_engine==='happywan'||refreshed.result?.video_engine==='happywan');if(state.project?.id!==job.project_id)throw new Error('未能打开这条任务对应的作品，请重新打开作品后继续导出。');if(strictSource&&!pipelineRenderMatches(refreshed)||refreshed.result?.output_revision!=null&&Number(refreshed.result.output_revision)!==Number(state.project.revision))throw new Error('当前作品版本或原片与待导出任务不一致，请刷新后从当前作品重新导出。');return await startBrowserExport({...job.options,...exportOptions,audioContext,source_job_id:id});}
  catch(error){if(audioContext&&audioContext.state!=='closed')await audioContext.close().catch(()=>{});throw error;}
}

async function advanceQueue(){
  if(state.advanceBusy||state.browserExport||state.projectActionBusy||document.hidden)return;
  const candidate=state.jobs.filter(j=>['queued','running'].includes(j.status)&&!['publish','render'].includes(j.kind)&&!state.advanceErrors.has(j.id)&&(Date.now()-(state.advanceLast.get(j.id)||0)>2500)).sort((a,b)=>(state.advanceLast.get(a.id)||0)-(state.advanceLast.get(b.id)||0)||String(a.created_at).localeCompare(String(b.created_at)))[0];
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

function actorAppearanceMarkup(a){
  const versions=Array.isArray(a?.visual_versions)?a.visual_versions:[];if(versions.length<2)return '';
  return `<section class="appearance-panel" aria-label="${esc(a.name)}形象版本"><div class="row spread"><h3>形象版本</h3><span class="hint">声音设置独立保留</span></div><div class="appearance-grid">${versions.map(v=>{const active=v.id===a.active_visual_version_id;return `<article class="appearance-version${active?' selected':''}"><img src="${esc(safeUrl(v.preview_url||v.portrait_url))}" alt="${esc(a.name+' · '+v.label)}" loading="lazy"><div class="appearance-caption"><strong>${esc(v.label)}</strong>${active?'<span class="pill accent">当前使用</span>':`<button class="btn small" type="button" data-action="use-appearance" data-id="${esc(a.id)}" data-version-id="${esc(v.id)}"${state.appearanceBusy?' disabled':''}>使用此形象</button>`}</div></article>`;}).join('')}</div><p class="hint">切换后用于之后生成的视频，已保存的成片保留原样。</p></section>`;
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
  return `<div class="field"><label for="actorVoicePreset">官方音色预设</label><select id="actorVoicePreset" name="voice_preset"${disabled}><option value="custom"${preset==='custom'?' selected':''}>自定义 / 当前参数</option>${actorVoicePresets.map(p=>`<option value="${p.id}"${preset===p.id?' selected':''}>${esc(p.optionLabel)}</option>`).join('')}</select><p class="hint">选择预设会同步音色、适用模型与建议朗读参数。保存角色后生效，再锁定参考参数。</p></div><div class="field"><label for="actorVoiceLabel">参考音色名称</label><input id="actorVoiceLabel" name="voice_label" value="${esc(v.label)}"${disabled}></div><div class="field"><label for="actorVoiceId">Voice ID</label><input id="actorVoiceId" name="voice_id" value="${esc(v.voiceId)}" class="mono"${disabled}></div><div class="field"><label for="actorVoiceModel">语音合成模型</label><select id="actorVoiceModel" name="voice_model"${disabled}>${actorVoiceModelOptions(v.model||'')}</select></div><div class="three-col"><div class="field"><label>语速</label><input name="voice_speed" type="number" min="0.5" max="2" step="0.01" value="${v.speed??1}"${disabled}></div><div class="field"><label>音量</label><input name="voice_volume" type="number" min="0.5" max="2" step="0.01" value="${v.volume??1}"${disabled}></div><div class="field"><label>音调</label><input name="voice_pitch" type="number" min="-12" max="12" step="1" value="${v.pitch||0}"${disabled}></div></div>`;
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
  state.appearanceBusy=true;
  try{await saveNow();const updated=await api(`/actors/${encodeURIComponent(id)}/appearance`,{method:'POST',data:{version_id:versionId,expected_active_id:a.active_visual_version_id||null}});if(updated?.id!==id||updated.active_visual_version_id!==versionId)throw new Error('形象切换回执不完整，请重新载入角色核对。');state.actors=state.actors.map(x=>x.id===id?updated:x);state.dialogDirty=false;await refreshState(false);state.appearanceBusy=false;if(state.dialogView==='actors'&&state.actorEditor===id)renderActorsDialog(id);toast(`已使用「${version.label}」，下一次生成将采用新形象。`);}
  finally{state.appearanceBusy=false;}
}
function renderActorsDialog(id){if(id)state.actorEditor=id;const a=actor(state.actorEditor);if(!a)return;state.actorEditor=a?.id;const v=a?.voice||{},locked=Boolean(v.locked);showDialog('固定演员与参考音色',`<div class="two-col" style="grid-template-columns:250px minmax(0,1fr)"><div><div class="searchbox">${icon('search')}<input id="actorManageSearch" placeholder="搜索演员姓名 / 职业" aria-label="搜索演员"></div><div id="actorManageList" class="stack" style="gap:6px;max-height:570px;overflow:auto">${state.actors.map(x=>`<button class="scene-card ${x.id===a.id?'selected':''}" style="margin:0;padding:8px" data-action="edit-actor" data-id="${esc(x.id)}" data-search="${esc(x.name+x.role)}"><div class="row"><img src="${esc(safeUrl(x.preview_url))}" alt="" style="width:38px;height:42px;object-fit:cover;border-radius:4px"><div class="grow"><div class="asset-name">${esc(x.name)}</div><span class="hint">${esc(x.voice?.label)}</span></div>${x.voice?.locked?icon('lock'):''}</div></button>`).join('')}</div></div><div>${actorAppearanceMarkup(a)}<div class="actor-detail"><div><img class="portrait" src="${esc(safeUrl(a.portrait_url||a.preview_url))}" alt="${esc(a.name)}"><p class="hint" style="margin-top:8px">当前制作形象 · ${esc(a.visual_versions?.find(x=>x.id===a.active_visual_version_id)?.label||`资产 v${a.asset_version||1}`)}</p><div class="divider"></div><p class="hint">展开下方“声音核对”，对照原始样音、本片参考配音与成片声轨。</p></div><form id="actorForm" class="grow"><input type="hidden" name="id" value="${esc(a.id)}"><div class="two-col"><div class="field"><label>角色名称</label><input name="name" value="${esc(a.name)}" required></div><div class="field"><label>角色职业</label><input name="role" value="${esc(a.role)}"></div></div><div class="field"><label>形象描述</label><textarea name="look" rows="2">${esc(a.look)}</textarea></div><div class="field"><label>适用场景</label><input name="scenes" value="${esc(a.scenes)}"></div><div class="field"><label>表演与说话方式</label><textarea name="performance" rows="2">${esc(a.performance)}</textarea></div><div class="divider"></div><div class="section-row"><h3>参考音色设置</h3><div class="row">${locked?'<span class="pill">参考参数已锁定</span>':'<span class="pill warn">参考参数可编辑</span>'}<button class="btn small" type="button" data-action="toggle-actor-lock" data-id="${esc(a.id)}">${icon(locked?'unlock':'lock')}${locked?'解锁参考参数':'锁定参考参数'}</button></div></div>${actorVoiceFieldsMarkup(a)}<p class="hint" style="margin:-4px 0 16px">语速与音量为 0.5–2 倍，音调为 −12 至 12 的整数。参数只用于参考配音。</p><div class="field"><label>主形象素材</label><select name="portrait_asset_id"><option value="">保留当前形象</option>${state.assets.filter(x=>x.kind==='image').map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></div><div class="row"><button class="btn primary" type="submit">保存角色</button><button class="btn" type="button" data-action="upload-portrait" data-id="${esc(a.id)}">上传角色图片</button></div></form></div><div class="notice" style="margin-top:18px">锁定仅防止参考配音的音色、模型与朗读参数被修改。HappyWan 会参考对白重新生成原声，可能重新演绎声线；成片仍需对照试听。手动保存角色资料或音色会使相关项目重新待审核；形象版本切换仅用于后续制作。</div>${soundReviewMarkup({actorId:a.id})}</div></div>`,`<span class="hint">${state.actors.length} 位固定演员 · 资产按角色 ID 持久保存</span><button class="btn" data-action="close-dialog">完成</button>`,{view:'actors',iconName:'users'});}

function renderKnowledgeDialog(){const k=state.knowledge.find(k=>k.id===state.editingKnowledge);showDialog('引用资料',`<div class="notice warn" style="margin-bottom:18px">引用资料为脚本提供可追溯依据。“已人工核验”由你确认，不代表系统作出了税务或法律认定。地域、有效期、适用对象应与视频内容相符。</div><div class="two-col" style="grid-template-columns:350px minmax(0,1fr)"><form id="knowledgeForm"><h3 style="margin-bottom:14px">${k?'编辑资料':'新增资料'}</h3><input type="hidden" name="id" value="${esc(k?.id||'')}"><div class="field"><label>资料名称</label><input name="title" required maxlength="200" value="${esc(k?.title||'')}" placeholder="政策原文、办理指南、已核实案例"></div><div class="field"><label>原始来源网址</label><input name="url" type="url" value="${esc(k?.url||'')}" placeholder="https://…"></div><div class="field"><label>适用地域</label><input name="region" value="${esc(k?.region||'')}" placeholder="如：全国 / 上海"></div><div class="two-col" style="gap:10px"><div class="field"><label>生效日期</label><input name="effective_date" type="date" value="${esc(k?.effective_date||'')}"></div><div class="field"><label>到期日期（可选）</label><input name="expiry_date" type="date" value="${esc(k?.expiry_date||'')}"></div></div><div class="field"><label>内容与适用边界</label><textarea name="content" rows="7" required>${esc(k?.content||'')}</textarea></div><div class="field"><label>核验状态</label><select name="status"><option value="unverified"${k?.status!=='verified'?' selected':''}>尚未核验</option><option value="verified"${k?.status==='verified'?' selected':''}>我已人工核验来源与适用范围</option></select></div><div class="row"><button class="btn primary" type="submit">保存资料</button>${k?'<button class="btn" type="button" data-action="new-knowledge">取消编辑</button>':''}</div></form><div><div class="section-row"><h3>资料列表</h3><span class="pill">${state.knowledge.length} 条</span></div>${state.knowledge.length?state.knowledge.map(k=>`<div class="list-card"><div class="row spread"><h3>${esc(k.title)}</h3>${badge(k.status)}</div><div class="hint">${esc(k.region||'未填地域')} · ${esc(k.effective_date||'未填生效日期')}${k.expiry_date?` 至 ${esc(k.expiry_date)}`:''}</div><p class="knowledge-content" style="margin-top:10px">${esc(k.content)}</p><div class="row spread" style="margin-top:10px">${/^https?:\/\//.test(k.url||'')?`<a href="${esc(k.url)}" target="_blank" rel="noopener noreferrer" class="small">查看原始来源 ${icon('external')}</a>`:'<span class="hint">未填写来源 URL</span>'}<div class="row"><button class="btn small" data-action="edit-knowledge" data-id="${esc(k.id)}">编辑</button><button class="icon-btn" data-action="delete-knowledge" data-id="${esc(k.id)}" title="删除资料" aria-label="删除资料">${icon('trash')}</button></div></div></div>`).join(''):empty('暂时没有资料','先维护你审核过的原始资料，再给脚本绑定引用。')}</div></div>`,`<span class="hint">资料变更会使引用它的项目重新进入待审核状态。</span><button class="btn" data-action="close-dialog">完成</button>`,{view:'knowledge',iconName:'book'});}

function renderReviewDialog(){const latestCheck=state.jobs.find(j=>j.project_id===state.project.id&&j.kind==='review'&&j.status==='completed');const reviews=state.reviews.filter(r=>r.project_id===state.project.id);const findings=latestCheck?.result?.review?.findings||reviews[0]?.findings||[];showDialog('内容审核',`<div class="row spread" style="margin-bottom:16px"><div class="row"><strong>${esc(state.project.name)}</strong>${badge(state.project.review_status||'pending')}<span class="pill">v${state.project.revision}</span></div><button class="btn" data-action="run-review">${icon('shield')} 运行内容检查</button></div><div class="two-col"><div><h3 style="margin-bottom:12px">检查结果</h3>${findings.length?`<div class="review-findings">${findings.map(f=>`<div class="finding ${esc(f.level)}">${icon(f.level==='error'?'info':f.level==='warning'?'info':'check')}<div><div>${esc(f.message)}</div><div class="hint mono">${esc(f.code||'')}</div></div></div>`).join('')}</div>`:empty('尚无检查结果','运行检查可发现来源缺失、字幕与素材等问题。')}<div class="notice warn" style="margin-top:14px">自动检查不能替代财税专业判断。请核对政策原文、适用地域、有效期、角色台词与最终成片，审核通过后再安排发布。</div></div><form id="reviewForm"><h3 style="margin-bottom:12px">人工审核结论</h3><div class="field"><label>审核人</label><input name="reviewer" required value="${esc(localStorage.getItem('xiaodu-reviewer')||'本机审核员')}" maxlength="100"></div><div class="field"><label>审核意见</label><textarea name="note" rows="6" required placeholder="记录已核对的依据、适用范围和需要修改之处。"></textarea></div><div class="field"><label>结论</label><select name="decision"><option value="approved">通过当前版本</option><option value="rejected">退回修改</option></select></div><label class="check-item" style="margin-bottom:12px"><input name="checked" type="checkbox" required><span>我已核对当前版本内容及相关依据</span></label><button class="btn primary" type="submit">${icon('check')} 提交审核结论</button></form></div><div class="divider"></div><h3 style="margin-bottom:12px">审核记录</h3>${reviews.length?`<table class="content-table"><thead><tr><th>时间 / 版本</th><th>审核人</th><th>结论</th><th>备注</th></tr></thead><tbody>${reviews.map(r=>`<tr><td>${fmtDate(r.created_at)}<br><span class="hint">v${r.project_revision}</span></td><td>${esc(r.reviewer||'自动检查')}</td><td>${badge(r.status)}</td><td>${esc(r.note||'—')}</td></tr>`).join('')}</tbody></table>`:empty('暂无人工审核记录','每次审核都绑定具体项目版本。')}`,`<span class="hint">项目、角色或引用资料变更后，需要重新审核。</span><button class="btn" data-action="export">${icon('download')} 导出成片</button>`,{view:'review',iconName:'shield'});}

function showLogin(){state.dialogDirty=false;$('#loadingScreen').hidden=true;showDialog('登录私人工作区',`<div class="notice">访问此站点需要使用有权限的 ChatGPT 账号登录。登录后，云端保存的项目和演员资产会自动载入。</div>`,`<span class="hint">使用站点的 ChatGPT 登录入口</span><a class="btn primary" href="/signin-with-chatgpt" target="_top">登录 ChatGPT</a>`,{view:'login',iconName:'lock',width:520});}

/* B 版应用：创作、作品、角色、设置。只保留完整对白参考生产。 */
const stages=[['topic','确定主题','主题与剧情选角'],['dialogue','编辑对白','逐句确认与试听'],['generate','生成视频','完整对白参考'],['finish','检查与导出','原声成片']];
function isBProject(p=state.project){return p?.settings?.video_engine==='happywan'&&p?.settings?.happywan_mode==='audio_track';}
function currentJobs(){return state.jobs.filter(j=>j.project_id===state.project?.id&&!state.deletedProjectIds.has(j.project_id));}
function activeProduction(){return currentJobs().find(j=>['queued','running'].includes(j.status)&&!['review','package'].includes(j.kind));}
function hasNativeOutput(p=state.project){return Boolean(p?.clips?.some(c=>c.track==='video'&&c.enabled!==false&&(c.native_audio||c.pipeline_audio==='native_happywan')));}
function canEditCurrent(){return isBProject()&&!state.project?.deleted_at&&!state.projectActionBusy&&!hasNativeOutput()&&!activeProduction()&&!state.browserExport;}
function knownCast(ids=[]){return [...new Set(Array.isArray(ids)?ids:[])].filter(id=>state.actors.some(a=>a.id===id));}
const contentTypeLabels={business_story:'经营情景故事',knowledge_explainer:'财税知识讲解',brand_intro:'品牌介绍'};
const contentRegionLabels={national:'全国',shenzhen:'深圳'};
function contentType(p=state.project){return Object.hasOwn(contentTypeLabels,p?.settings?.content_type)?p.settings.content_type:'business_story';}
function contentRegion(p=state.project){return Object.hasOwn(contentRegionLabels,p?.settings?.content_region)?p.settings.content_region:'national';}
function contentOptions(p=state.project){return {content_type:contentType(p),content_region:contentRegion(p)};}
function brandLaunchMarkup(){
  const profile=state.brand_profile;if(!profile?.company?.name)return '';
  return `<div class="row spread wrap brand-launch" style="margin-bottom:16px"><div class="grow"><strong>${esc(profile.company.name)}</strong><p class="hint">${esc(profile.brand?.name||'小都说财税')} · ${esc(profile.brand?.motto||'先说条件，再说财税')}</p></div><button class="btn small" data-action="brand-intro"${state.brandIntroBusy||state.browserExport?' disabled':''}>${icon('script')} 制作品牌介绍 EP000</button></div>`;
}
function brandProfileMarkup(){
  const profile=state.brand_profile;if(!profile?.company?.name)return '';
  const host=state.actors.find(a=>a.id===(profile.brand?.host_actor_id||'xiaodu')),visual=host?.visual_versions?.find(item=>item.id===host.active_visual_version_id),portrait=safeUrl(host?.preview_url||host?.portrait_url),logo=safeUrl(profile.logo_url||profile.visual?.logo_url);
  const voice=actorVoicePresets.find(item=>item.voiceId===host?.voice?.voiceId)?.label||host?.voice?.label||'沿用角色已配置音色';
  const platform=profile.publishing?.preferred_platform==='douyin'?'抖音':profile.publishing?.preferred_platform||'发布平台';
  return `<section class="provider-block brand-profile" aria-label="品牌资料"><div class="section-row"><div class="row">${logo?`<img src="${esc(logo)}" alt="子都品牌标识" style="width:36px;height:36px;object-fit:contain">`:icon('shield')}<div><h3>${esc(profile.brand?.name||'小都说财税')}</h3><p class="hint">${esc(profile.company.name)}</p></div></div><span class="pill">品牌资料</span></div><div class="row gap16" style="align-items:flex-start">${portrait?`<img src="${esc(portrait)}" alt="小都当前形象参考" style="width:88px;height:112px;object-fit:contain;border:1px solid var(--border-subtle);border-radius:6px;background:var(--bg-canvas)">`:''}<div class="grow"><strong>${esc(profile.brand?.motto||'先说条件，再说财税')}</strong><p class="hint" style="margin-top:6px">主营：${esc((profile.company.services||[]).join(' / '))}</p><p class="hint">形象：${esc(visual?.label||'当前角色资产')} · 新人物待样片确认</p><p class="hint">参考音色：${esc(voice)} · 品牌读音：${esc(profile.brand?.pronunciation?.display||'xiǎo dū')}</p><div class="row wrap" style="margin-top:8px"><span class="pill warn">${esc(platform)} · 待接入发布</span><span class="hint">目前生成与导出素材，未自动发布。</span></div></div></div><div class="row spread wrap" style="margin-top:14px"><span class="hint">品牌介绍模板会新建独立草稿，片头片尾保持栏目文案。</span><button class="btn small" type="button" data-action="brand-intro"${state.brandIntroBusy||state.browserExport?' disabled':''}>${icon('plus')} 制作品牌介绍 EP000</button></div></section>`;
}
function brandDraftMarkup(){return state.project?.settings?.template_id==='EP000'&&state.project?.script?.mode!=='ai'&&!hasNativeOutput()?'<div class="notice" style="margin-bottom:16px"><strong>EP000 · 启动包品牌草稿</strong><p>这份文字草稿基于公司与品牌资料整理，可先查看对白，再生成视频。</p></div>':'';}
function contentSetupMarkup(p=state.project){
  const type=contentType(p),region=contentRegion(p),profile=state.brand_profile;
  return `<div class="two-col"><div class="field"><label for="contentType">内容类型</label><select id="contentType" data-project-setting="content_type">${Object.entries(contentTypeLabels).map(([id,label])=>`<option value="${id}"${type===id?' selected':''}>${esc(profile?.content_types?.[id]?.label||label)}</option>`).join('')}</select></div><div class="field"><label for="contentRegion">知识适用范围</label><select id="contentRegion" data-project-setting="content_region">${Object.entries(contentRegionLabels).map(([id,label])=>`<option value="${id}"${region===id?' selected':''}>${esc(profile?.regions?.[id]?.label||label)}</option>`).join('')}</select></div></div><p class="hint" style="margin:-4px 0 16px">${type==='knowledge_explainer'?`按${region==='shenzhen'?'深圳当地口径':'全国范围'}组织讲解；先说明适用条件、主体与时间，再解释财税事项。具体结论需有已核对的引用资料。`:type==='brand_intro'?'由小都单人介绍公司与服务。使用已确认的品牌资料；可通过上方 EP000 入口创建启动包品牌草稿。':'围绕人物目标和经营冲突展开故事，AI 根据剧情匹配配角。地区用于限定涉及的知识口径。'}</p>`;
}
function hasDraftContent(p=state.project){return Boolean((p?.scenes||[]).some(s=>String(s.text||'').trim())||[p?.script?.hook,p?.script?.body,p?.script?.cta].some(text=>String(text||'').trim()));}
function needsScriptRewrite(p=state.project){return isBProject(p)&&p?.settings?.script_needs_rewrite===true;}
function creativeInputs(p){return JSON.stringify([String(p?.name||'').trim(),p?.format||'',p?.topic_id||null,String(p?.settings?.production_brief||'').trim(),Number(p?.settings?.planned_duration||30),contentType(p),contentRegion(p)]);}
function requireCurrentDraft(){if(needsScriptRewrite())throw new Error('主题或制作要求已更新，请先按新要求生成对白脚本；旧稿与参考配音已保留。');}
function draftUpdateMarkup(){return needsScriptRewrite()?`<div class="notice warn" style="margin-bottom:16px" role="status"><strong>旧稿待更新</strong><p>主题、故事方向或制作要求已改变。下方保留上一稿供参考；下一次制作会重新编剧、匹配演员并整理场景，成功后再替换旧稿。</p><button class="btn small" style="margin-top:8px" data-action="write-script"${canEditCurrent()&&providerReady('llm')?'':' disabled'}>${icon('script')} 按新要求更新脚本</button></div>`:'';}
function updateDraftNotice(){const node=$('#draftUpdateNotice');if(node)node.innerHTML=draftUpdateMarkup();if(!activeProduction())$$('[data-action="make-video"]').forEach(button=>{button.innerHTML=icon('spark')+' '+esc(createActionLabel());});}
function rememberCurrentProject(id){try{if(id)localStorage.setItem('xiaodu-current-project',id);}catch{}}
function rememberedProjectId(){try{const id=localStorage.getItem('xiaodu-current-project');return typeof id==='string'&&/^[-\w]{1,160}$/.test(id)?id:null;}catch{return null;}}
function castingMode(p=state.project){return p?.settings?.casting_mode==='manual'?'manual':'auto';}
function currentCast(p=state.project){const scenes=knownCast((p?.scenes||[]).map(s=>s.actor_id));if(scenes.length)return scenes;const planned=knownCast(p?.script?.casting?.actor_ids);return planned.length?planned:hasNativeOutput(p)?knownCast(p?.settings?.cast_actor_ids):[];}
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
function topicGroups(){
  const active=state.topics.filter(t=>t.status!=='archived').slice().sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')));
  if(!active.length)return {latest:[],older:[]};
  let latest;
  if(active[0].batch_id)latest=active.filter(t=>t.batch_id===active[0].batch_id);
  else{const job=state.jobs.filter(j=>j.kind==='topics'&&j.status==='completed'&&j.result?.topics?.some?.(t=>t.id===active[0].id)).sort((a,b)=>String(b.completed_at||b.created_at||'').localeCompare(String(a.completed_at||a.created_at||'')))[0],ids=new Set(job?.result?.topics?.map(t=>t.id)||[]);latest=ids.size?active.filter(t=>ids.has(t.id)):active.slice(0,6);}
  const ids=new Set(latest.map(t=>t.id));return {latest,older:active.filter(t=>!ids.has(t.id))};
}
function topicCardMarkup(topic,editable){
  const categories={company:'工商与公司治理',partnership:'合伙合作',employment:'用工管理',contract:'客户沟通与合同',operations:'经营决策',finance:'财税流程'};
  const structures={reversal:'反转',misunderstanding:'误会',choice:'两难选择',deadline:'限时推进',negotiation:'协商冲突',discovery:'线索发现',chain_reaction:'连锁反应',parallel:'双线对照'};
  const hooks={dialogue:'对白开场',action:'动作开场',result_first:'结果先行',object_clue:'物件线索',sudden_change:'突发变故',choice_question:'两难提问',countdown:'倒计时',contradiction:'反差开场'};
  const category=categories[topic.category],details=[structures[topic.story_structure],hooks[topic.hook_type]].filter(Boolean).join(' · ')||topic.format||'剧情故事';
  return `<button class="topic-option ${state.project.topic_id===topic.id?'selected':''}" data-action="use-topic" data-id="${esc(topic.id)}"${editable?'':' disabled'}><div class="grow"><div class="row wrap topic-tags">${category?`<span class="pill">${category}</span>`:''}${topic.content_type&&topic.content_type!=='business_story'?`<span class="pill">${esc(contentTypeLabels[topic.content_type]||topic.content_type)}</span>`:''}${topic.content_region==='shenzhen'?'<span class="pill">深圳</span>':''}<span class="hint">${esc(details)}</span></div><strong>${esc(topic.title)}</strong><p class="topic-conflict">${esc(topic.conflict||topic.angle||topic.audience||'经营场景')}</p></div>${icon('plus')}</button>`;
}
function topicSuggestionsMarkup(editable){
  const {latest,older}=topicGroups();if(!latest.length)return '';
  return `<section class="detail-section topic-results" aria-label="选题建议"><div class="row spread"><h3>最新一组选题</h3><span class="pill">${latest.length} 条故事</span></div><div class="topic-suggestions">${latest.map(t=>topicCardMarkup(t,editable)).join('')}</div>${older.length?`<details class="detail-section"><summary>较早选题 · ${older.length} 条</summary><div class="topic-suggestions older-topics">${older.map(t=>topicCardMarkup(t,editable)).join('')}</div></details>`:''}</section>`;
}
function currentOutputs(projectId=state.project?.id){return state.jobs.filter(j=>j.project_id===projectId&&j.status==='completed'&&safeUrl(j.result?.video_url)&&(j.kind==='render'||j.options?.video_engine==='happywan')).sort((a,b)=>String(b.completed_at||b.updated_at||b.created_at).localeCompare(String(a.completed_at||a.updated_at||a.created_at)));}
function latestRender(){return currentOutputs().find(j=>j.kind==='render'&&!j.result?.stale)||null;}
function latestPreviewOutput(){return currentOutputs().find(j=>!j.result?.stale)||currentOutputs()[0]||null;}
function currentOutput(){return currentOutputs().find(j=>j.id===state.previewJobId)||latestPreviewOutput();}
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
function readOnlyMessage(){const active=activeProduction();return !isBProject()?'这是一份历史作品。复制为 B 版后，可沿用原剧本继续创作。':active?`${productionBusyLabel(active)}，完成后可继续检查或编辑。`:hasNativeOutput()?'这份作品已有成片。另做一版可修改对白，保留当前成片。':state.browserExport?'成片正在导出，完成后可继续检查。':'当前操作处理中，完成后可继续检查或编辑。';}
function pauseOtherMedia(current=null){$$('audio,video').forEach(media=>{if(media!==current&&!media.paused)media.pause();});}
function pause(){pauseOtherMedia();}
function recordEdit(mutator,{render=false}={}){if(!state.project||!canEditCurrent())return;const before=JSON.stringify(editable()),inputs=creativeInputs(state.project),hadDraft=hasDraftContent();mutator(state.project);if(JSON.stringify(editable())===before)return;if(hadDraft&&inputs!==creativeInputs(state.project))state.project.settings={...state.project.settings,script_needs_rewrite:true};state.project.review_status='pending';state.dirty=true;state.changeSeq++;if(String(state.project.name||'').trim())queueSave();else{clearTimeout(saveTimer);setSaveState('请填写作品主题','is-saving');}if(render)renderEditor();else updateDraftNotice();}
function syncScriptFromDialogues(p){p.script={...p.script,title:p.name,hook:'',body:p.scenes.map(s=>`${actor(s.actor_id)?.name||'角色'}：${s.text}`).join('\n'),cta:'',mode:'manual'};delete p.script.casting;delete p.script.scene_directions;p.settings={...p.settings,cast_actor_ids:[...new Set(p.scenes.map(s=>s.actor_id))],auto_caption:false};}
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
function editDialogue(id,field,value){requireCurrentDraft();recordEdit(p=>{const s=p.scenes.find(s=>s.id===id);if(!s||brandRole(s))return;if(s[field]===value)return;if(['text','actor_id'].includes(field)){clearAutomaticDialoguePrompt(s);if(s.direction){delete s.direction;s.prompt='';}}s[field]=value;s.caption=s.text;s.title=`对白 ${String(p.scenes.indexOf(s)+1).padStart(2,'0')} · ${actor(s.actor_id)?.name||'角色'}`;s.audio_asset_id=null;delete s.reference_audio_asset_id;delete s.pipeline_audio;delete s.caption_timing;p.clips=[];syncScriptFromDialogues(p);});}
function renderHeader(){if(!state.project)return;const select=$('#projectSelect');if(select&&document.activeElement!==select)select.innerHTML=state.projects.map(p=>`<option value="${esc(p.id)}"${p.id===state.project.id?' selected':''}>${esc(p.name)}</option>`).join('');$$('.nav-item[data-view]').forEach(b=>{b.classList.toggle('active',b.dataset.view===state.view);if(b.dataset.view===state.view)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});}
function renderStatus(){const active=state.jobs.filter(j=>['queued','running'].includes(j.status));const connection=$('#connectionStatus'),label=$('#statusJobs'),bar=$('#queueProgress');if(connection)connection.textContent=state.connected?'私人工作区 · 已连接':'连接暂时中断';if(label)label.textContent=state.browserExport?.message||(active.length?`${active.length} 个任务正在制作`:'作品已保存');if(bar)bar.style.width=`${state.browserExport?.progress??(active[0]?.progress||0)}%`;}
function renderServiceState(){const el=$('#serviceChips');if(el)el.innerHTML=serviceChips();}
function renderEditor(){if(!state.project)return;rememberJobDetails();renderHeader();renderStatus();if(state.view==='create')renderCreatePage();else if(state.view==='works')renderWorksPage();else if(state.view==='actors')renderActorsPage();else renderSettingsPage();applyIcons();}
async function boot(projectId,{preserveTheme=false}={}){const theme=document.body.dataset.theme;projectId ||= rememberedProjectId();try{pause();const data=await api(`/bootstrap${projectId?`?project_id=${encodeURIComponent(projectId)}`:''}`);clearTimeout(saveTimer);Object.assign(state,data);state.settings=data.settings||{};state.capabilities=data.capabilities||data.settings?.capabilities||{};state.dirty=false;state.conflict=false;state.pageDirty=false;state.previewJobId=null;state.connected=true;rememberCurrentProject(state.project?.id);rememberLegacyScriptFollowups();state.step=hasNativeOutput()||currentOutputs().length?'finish':activeProduction()?'generate':needsScriptRewrite()?'topic':state.project.scenes?.length?'dialogue':'topic';const selectedTheme=(preserveTheme&&theme)||localStorage.getItem('xiaodu-theme')||state.project.settings?.theme||'dark';document.body.dataset.theme=selectedTheme;state.jobs.forEach(j=>state.seenJobs.set(j.id,j.status));$('#loadingScreen').hidden=true;$('#errorStrip').hidden=true;setSaveState(`已保存 · v${state.project?.revision||1}`);renderEditor();return data;}catch(e){if(e.status===401){showLogin();return;}$('#loadingScreen').hidden=false;$('#loadError').hidden=false;$('#loadError').textContent=`连接工作区失败：${e.message}`;$('#retryLoadBtn').hidden=false;state.connected=false;renderStatus();}}
async function refreshState(includeProject=true){const epoch=state.dataEpoch,projectId=state.project?.id;const data=await api(`/bootstrap${projectId?'?project_id='+encodeURIComponent(projectId):''}`);if(epoch!==state.dataEpoch||projectId!==state.project?.id)return data;for(const key of ['projects','actors','assets','topics','knowledge','jobs','reviews','versions','settings','capabilities','brand_profile'])if(data[key]!==undefined)state[key]=data[key];if(includeProject&&!state.dirty&&!state.saving){state.project=data.project;if(!state.conflict)setSaveState(`已保存 · v${state.project.revision}`);}renderHeader();renderStatus();if(!state.pageDirty&&!state.dialogDirty)renderEditor();return data;}
async function selectProject(id){if(id===state.project?.id)return;await guardUnsavedPage();await saveNow();if(state.conflict)throw new Error('请先处理保存冲突。');await closeDialog(true);state.view='create';await boot(id,{preserveTheme:true});}
async function guardUnsavedPage(){if(!state.pageDirty)return;if(!(await confirmAction('离开未保存的设置？','当前设置表单尚未保存。','离开')))throw new Error('已保留当前表单，请先保存。');state.pageDirty=false;}
async function openView(view){if(!['create','works','actors','settings'].includes(view))return;if(state.browserExport){toast('成片正在导出，请等待完成或先取消。');return;}if(view===state.view&&!state.dialogView)return;await guardUnsavedPage();if(state.dialogDirty&&!(await confirmAction('关闭未保存的表单？','当前面板中的修改尚未提交。','关闭面板')))return;await saveNow();await closeDialog(true);pause();state.view=view;renderEditor();$('#pageScroll').scrollTop=0;if(view==='settings')void discoverConfiguredProviders();}
function brandRole(scene){return ['intro','outro'].includes(scene?.brand_role)?scene.brand_role:null;}
function brandBookendsMarkup(){
  const p=state.project;if(!isBProject(p))return '';
  const recorded=p.settings?.brand_bookends===true&&p.scenes?.some(s=>brandRole(s)==='intro')&&p.scenes?.some(s=>brandRole(s)==='outro');
  if(hasNativeOutput(p)&&!recorded)return '<p class="hint brand-history-note">这份历史成片保留原来的开场与结尾；另做一版时会加入固定片头片尾。</p>';
  return `<section class="brand-bookends" aria-label="固定片头片尾"><div class="row spread"><strong>${icon('lock')} 固定片头片尾</strong><span class="pill">小都 · ${recorded?'已加入对白':'制作时自动加入'}</span></div><div class="bookend-lines"><div><span class="bookend-tag">开场</span><p>大家好，我是小都。</p><span class="hint">署名卡扫光入场 · 轻转场音效</span></div><div><span class="bookend-tag">收尾</span><p>关注小都，企业经营不迷路。</p><span class="hint">关注卡文字上浮 · 轻提示音</span></div></div><p class="hint">片头片尾计入总时长，预留约 7 秒。正文最多 8 句，完整对白最多 45 秒，以实际配音为准。固定包装始终保留。</p></section>`;
}
function sceneDirectionMarkup(scene){
  const direction=scene?.direction;if(!direction||typeof direction!=='object')return '';
  const fields=[['setting','场景'],['action','动作'],['camera','镜头'],['effect_hint','特效要求']].filter(([key])=>typeof direction[key]==='string'&&direction[key].trim());
  if(!fields.length)return '';
  const summary=direction.setting?.trim()||'本句画面安排';
  return `<details class="detail-section dialogue-direction" style="grid-column:2 / -1;margin-top:0;padding-top:8px"><summary>${esc(summary)}</summary>${fields.filter(([key])=>key!=='setting'||!direction.setting?.trim()).map(([key,label])=>`<p class="hint"><strong>${label}：</strong>${esc(direction[key])}</p>`).join('')}</details>`;
}
function dialogueBudget(p=state.project){
  const target=Number(p?.settings?.planned_duration||30),budget=Number.isFinite(target)&&target>=15&&target<=45?Math.floor((target-7)*3.5):null;
  const fromScenes=Boolean(p?.scenes?.length),text=fromScenes?p.scenes.filter(scene=>!brandRole(scene)).map(scene=>String(scene.text||'')):String(p?.script?.body||'').split(/[\r\n]+/).filter(line=>line.trim()).map(line=>{
    const match=/^([^：:]+)[：:](.*)$/.exec(line.trim());
    return match&&state.actors.some(a=>[a.id,a.name,String(a.name||'').replace(/[（(][^）)]*[）)]/g,'').trim()].includes(match[1].trim()))?match[2]:line;
  });
  const body=text.filter(line=>!['大家好我是小都','关注小都企业经营不迷路'].includes(line.replace(/[\p{P}\s]/gu,''))),characters=body.reduce((count,line)=>count+Array.from(line.replace(/[\p{P}\s]/gu,'')).length,0);
  return {characters,budget,target,segments:body.length,fromScenes,overBudget:budget!==null&&characters>budget};
}
function dialogueBudgetMarkup(){
  const info=dialogueBudget(),hasBody=info.segments>0;
  if(!hasBody)return '';
  return `<div class="dialogue-budget" style="margin:12px 0"><div class="row wrap"><span class="pill${info.overBudget?' warn':''}">正文 ${info.characters}${info.budget!==null?' / '+info.budget:''} 净字</span><span class="hint">${info.segments} 段正文 · 固定片头片尾另计${info.fromScenes?'':' · 待整理为角色对白'}</span></div><p class="hint" style="margin-top:6px">目标 ${Number.isFinite(info.target)?info.target:30} 秒，净字数不含角色名、标点和空白；实际时长以配音为准。</p>${info.overBudget?`<p class="warning" style="margin-top:6px;font-size:12px">正文超过当前目标的建议预算 ${info.characters-info.budget} 净字。请精简台词或延长目标时长，避免配音挤满故事。</p>`:''}</div>`;
}
function dialogueRowMarkup(s,i,editable){const role=brandRole(s),label=role==='intro'?'固定片头':'固定片尾';return `<div class="dialogue-row${role?' brand-dialogue':''}" data-scene-id="${esc(s.id)}">${role?`<div class="dialogue-kind">${icon('lock')}${label}<span>小都 · 固定栏目文案</span></div>`:''}<span class="dialogue-index">${String(i+1).padStart(2,'0')}</span><select data-dialogue-field="actor_id" data-id="${esc(s.id)}" aria-label="第 ${i+1} 句说话角色"${editable&&!role?'':' disabled'}>${state.actors.map(a=>`<option value="${esc(a.id)}"${a.id===s.actor_id?' selected':''}>${esc(a.name)}</option>`).join('')}</select><textarea data-dialogue-field="text" data-id="${esc(s.id)}" aria-label="第 ${i+1} 句对白${role?' · '+label:''}" rows="3"${!editable?' disabled':role?' readonly':''}>${esc(s.text)}</textarea><button class="icon-btn" data-action="remove-dialogue" data-id="${esc(s.id)}" aria-label="删除第 ${i+1} 句对白"${role?' title="固定片头片尾由栏目统一维护"':''}${editable&&!role?'':' disabled'}>${icon(role?'lock':'trash')}</button>${dialogueAudio(s)}${sceneDirectionMarkup(s)}</div>`;}
function pageHeader(title,description,actions=''){return `<div class="page-header"><div><div class="eyebrow" style="margin-bottom:6px">小都说财税 · HappyWan B</div><h1>${esc(title)}</h1><p>${esc(description)}</p></div><div class="row">${actions}</div></div>`;}
function createActionLabel(){return needsScriptRewrite()?'按新要求重写并制作':state.project?.scenes?.some(s=>s.text?.trim())?'按当前对白生成':'一键制作 B 版';}
function failedDraftTaskMarkup(kinds){
  const seen=new Set(),jobs=currentJobs().filter(j=>kinds.includes(j.kind)).sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')));
  const failed=jobs.find(j=>{if(seen.has(j.kind))return false;seen.add(j.kind);return j.status==='failed';});
  return failed?`<div style="margin-bottom:16px">${jobCard(failed)}</div>`:'';
}
function renderCreatePage(){rememberJobDetails();const p=state.project,active=activeProduction();const done={topic:Boolean(p.topic_id||p.script?.body),dialogue:Boolean(p.scenes?.length)&&!needsScriptRewrite(p),generate:hasNativeOutput(),finish:Boolean(latestRender())};const actions=!canEditCurrent()&&!active?`<button class="btn primary" data-action="fork-b">${icon('copy')} ${isBProject()?'另做一版':'复制为 B 版'}</button>`:`<button class="btn primary" data-action="make-video"${active?' disabled':''}>${icon('spark')} ${active?esc(productionBusyLabel(active)):createActionLabel()}</button>`;const body=state.step==='topic'?renderTopicStep():state.step==='dialogue'?renderDialogueStep():state.step==='generate'?renderGenerateStep():renderFinishStep();$('#pageContent').innerHTML=pageHeader(p.name,'完整对白参考 · 固定人物 · 原生有声视频',actions)+(!canEditCurrent()?`<div class="notice${active?'':' warn'}" style="margin-bottom:18px">${esc(readOnlyMessage())}${active?'<span class="hint"> 请保持页面打开以推进任务。</span>':''}</div>`:'')+brandLaunchMarkup()+brandDraftMarkup()+`<div id="draftUpdateNotice">${draftUpdateMarkup()}</div><div class="stepper" role="tablist" aria-label="创作步骤">${stages.map(([id,name,note],i)=>`<button class="step-tab ${done[id]?'completed':''}" role="tab" aria-selected="${state.step===id}" data-step="${id}"><span class="step-number">${done[id]&&state.step!==id?icon('check'):i+1}</span><span><span class="step-title">${name}</span><span class="step-note">${note}</span></span></button>`).join('')}</div><div class="create-grid"><section class="creation-panel" aria-label="${esc(stages.find(s=>s[0]===state.step)?.[1]||'创作内容')}">${body}</section>${previewMarkup()}</div>`;}
function renderTopicStep(){const p=state.project,editable=canEditCurrent();return `<div class="panel-intro"><h2>从一个经营场景开始</h2><p>写下你想讲的事，点击“一键制作 B 版”即可走完整个流程。</p></div>${failedDraftTaskMarkup(['topics'])}${brandBookendsMarkup()}<form id="topicSetupForm"><fieldset${editable?'':' disabled'} style="border:0;padding:0;margin:0">${contentSetupMarkup(p)}<div class="field"><label for="projectName">作品主题</label><input id="projectName" data-project-field="name" value="${esc(p.name)}" maxlength="160" required placeholder="例如：月底对账，总有一笔退款对不上"></div><div class="field"><label for="productionBrief">故事方向</label><textarea id="productionBrief" data-project-setting="production_brief" rows="3" placeholder="谁遇到了什么麻烦？希望小都讲清楚哪件事？">${esc(p.settings?.production_brief||'')}</textarea></div><div class="two-col"><div class="field"><label for="storyFormat">内容形式</label><select id="storyFormat" data-project-field="format"${contentType(p)==='brand_intro'?' disabled':''}>${['情景剧','短剧','小故事','口播'].map(f=>`<option${p.format===f?' selected':''}>${f}</option>`).join('')}</select></div><div class="field"><label for="plannedDuration">目标时长</label><select id="plannedDuration" data-project-setting="planned_duration">${[15,20,30,40,45].map(n=>`<option value="${n}"${Number(p.settings?.planned_duration||30)===n?' selected':''}>${n} 秒</option>`).join('')}</select></div></div>${castingSetupMarkup()}<div class="two-col"><div class="field"><label for="effectsStyle">特效风格</label><select id="effectsStyle" data-project-setting="effects_style">${[['auto','自动匹配场景'],['subtle','克制专业'],['story','剧情增强'],['off','关闭剧情特效']].map(([v,n])=>`<option value="${v}"${(p.settings?.effects_style||'auto')===v?' selected':''}>${n}</option>`).join('')}</select></div><div class="field"><label for="happywanResolution">生成画质</label><select id="happywanResolution" data-project-setting="happywan_resolution"><option value="720P"${p.settings?.happywan_resolution!=='1080P'?' selected':''}>720P</option><option value="1080P"${p.settings?.happywan_resolution==='1080P'?' selected':''}>1080P</option></select></div></div><details class="detail-section"><summary>特殊剧情与引用资料</summary><div class="field"><label for="storyNotes">剧情要求</label><textarea id="storyNotes" data-project-setting="effects_brief" maxlength="1000" rows="2" placeholder="例如：找到漏记的退款时，给一个克制的发现提示。">${esc(p.settings?.effects_brief||'')}</textarea></div>${sourceChecks()}<button type="button" class="btn small" data-action="sources">${icon('book')} 管理引用资料</button></details><details class="detail-section"><summary>指定选题方向（可选）</summary><div class="field"><label for="topicDirection">选题方向</label><textarea id="topicDirection" rows="2" maxlength="1000" data-project-setting="topic_direction" placeholder="留空时，从财税、工商与企业经营中生成 6 条不同故事；也可指定：新开餐饮店、人事用工、股东合作…">${esc(p.settings?.topic_direction||'')}</textarea><span class="hint">这个方向只用于“帮我想选题”。每次会生成不同冲突、结构和开场的故事。</span></div></details></fieldset><div class="panel-actions"><button type="button" class="btn" data-action="suggest-topics"${editable&&providerReady('llm')&&!activeProduction()?'':' disabled'}>${icon('spark')} 帮我想选题</button><button type="button" class="btn" data-action="write-script"${editable&&providerReady('llm')&&!activeProduction()?'':' disabled'}>${icon('script')} 先生成对白脚本</button></div></form>${topicSuggestionsMarkup(editable)}`;}
function castChoice(a,cast){const fixed=a.id==='xiaodu'&&isBProject();return `<label class="cast-option${fixed?' cast-fixed':''}"${fixed?' title="小都负责固定开场与收尾"':''}><input type="checkbox" name="cast_actor_ids" value="${esc(a.id)}"${cast.has(a.id)?' checked':''}${fixed?' disabled':''}><img src="${esc(safeUrl(a.preview_url||a.portrait_url))}" alt=""><span>${esc(a.name)}</span></label>`;}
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
function renderFinishStep(){const output=currentOutput(),p=state.project,pending=pendingPipelineRender(),waiting=output&&pending?.id===output.id,documents=currentJobs().find(j=>j.kind==='package'&&j.status==='completed'&&j.result?.downloads?.length);return `<div class="panel-intro"><h2>${output?waiting?'原片已生成，等待最终导出':'成片已就绪':'等待你的第一条成片'}</h2><p>${output?'直接播放右侧视频，检查对白、音色、嘴型与人物细节。':'完成制作后，原片和导出结果会保存在这里。'}</p></div>${output?`<div class="row wrap" style="margin-bottom:18px">${badge(p.review_status||'pending')}<span class="pill">当前项目 v${p.revision}</span><span class="pill">${output.kind==='render'?'工作台导出':'HappyWan 原片'}</span></div>${castingResultMarkup()}<div class="checklist"><div class="row">${icon('audio')}<span>成片声轨：${esc(outputSoundLabel(output))}。</span></div><div class="row">${icon('info')}<span>请对照样音与本片参考配音，核对声线、台词与嘴型。</span></div><div class="row">${icon('script')}<span class="muted">字幕草稿按剧本估算，校准后再使用。</span></div></div>${soundReviewMarkup()}<div class="row wrap"><button class="btn" data-action="review">${icon('shield')} 检查与审核</button><button class="btn primary" data-action="export">${icon('download')} ${pending?'继续导出成片':'导出 MP4'}</button><a class="btn" href="${esc(safeUrl(output.result.video_url))}" download>${icon('download')} 下载${output.kind==='render'?'成片':'原片'}</a></div><div class="detail-section"><div class="row spread"><h3>工程与文字资料</h3><button class="btn small" data-action="package">生成资料包</button></div><p class="hint" style="margin:8px 0">包含工程、脚本与待校准字幕；视频单独下载。</p>${documents?downloadLinks(documents):''}</div><div class="panel-actions"><span class="hint">修改对白会另存作品，保留当前成片。</span><button class="btn" data-action="fork-b">${icon('copy')} 另做一版</button></div>`:empty('还没有生成视频','从主题开始，或用已确定的对白制作第一版。','go-generate','前往制作')}`;}
function previewMarkup(){const out=currentOutput(),a=actor(defaultCast()[0]),outputs=currentOutputs();return `<aside class="preview-column" aria-label="视频预览"><div class="section-row"><h3>成片预览</h3><span class="pill">9:16</span></div><div class="preview-frame">${out?`<video id="renderVideo" src="${esc(safeUrl(out.result.video_url))}" controls playsinline preload="metadata" aria-label="${esc(state.project.name)}成片预览"></video>`:`<div class="preview-placeholder">${a?`<img src="${esc(safeUrl(a.portrait_url||a.preview_url))}" alt="${esc(a.name)}人物参考图">`:icon('video')}<strong>故事准备就绪后，画面会动起来</strong><p>当前仅为人物参考图。真实视频生成后在这里播放。</p></div>`}</div><div class="preview-foot"><span>${out?out.kind==='render'?'已导出成片':'HappyWan 原片':'人物参考'}</span><span class="preview-version">${out?fmtDate(out.completed_at||out.created_at):'完整对白参考'}</span></div>${out?`<p class="hint preview-sound">声轨：${esc(outputSoundLabel(out))}</p>`:''}${outputs.length>1?`<label class="sr-only" for="previewOutputSelect">切换成片版本</label><select id="previewOutputSelect" class="preview-select">${outputs.map(j=>`<option value="${esc(j.id)}"${j.id===out?.id?' selected':''}>${j.kind==='render'?'导出成片':'HappyWan 原片'} · ${fmtDate(j.created_at)}${j.result?.stale?' · 历史版本':''}</option>`).join('')}</select>`:''}${out?.result?.stale?'<p class="hint warning" style="margin-top:8px">这是历史版本结果，与当前剧本可能不同。</p>':''}</aside>`;}
function downloadLinks(job){return (job.result?.downloads||[]).filter(d=>safeUrl(d.url)).map(d=>`<a class="btn small" href="${esc(safeUrl(d.url))}" download>${icon('download')} ${esc(d.name)}</a>`).join('');}
// Keep task disclosures stable while status polling refreshes their contents.
function rememberJobDetails(root=document){$$('details[data-job-detail]',root).forEach(detail=>{const jobId=detail.closest('[data-job-id]')?.dataset.jobId;if(jobId)state.jobDetailsOpen.set(JSON.stringify([jobId,detail.dataset.jobDetail]),detail.open);});}
function jobDetailAttributes(jobId,type,initialOpen=false){const key=JSON.stringify([jobId,type]),open=state.jobDetailsOpen.has(key)?state.jobDetailsOpen.get(key):initialOpen;return ` data-job-detail="${type}"${open?' open=""':''}`;}
function jobCard(j){const waiting=awaitingRender(j),localError=state.advanceErrors.get(j.id),conflict=jobRevisionConflict(j),progress=waiting?94:clamp(j.progress||0,0,100),busy=state.jobActionBusy.has(j.id);const steps=(j.steps||[]).map((s,i)=>`<li class="pipeline-step ${esc(s.status||'pending')}"><span class="step-state">${s.status==='completed'?icon('check'):i+1}</span><div class="grow"><strong>${esc(s.label||jobNames[s.kind]||'制作步骤')}</strong>${s.message?`<p class="hint">${esc(s.message)}</p>`:''}</div><span class="hint">${(s.status||'pending')==='pending'?'待执行':esc(statusNames[s.status]||s.status)}</span></li>`).join('');return `<article class="list-card" data-job-id="${esc(j.id)}"><div class="row spread wrap"><div class="job-title">${icon(j.kind==='render'?'download':'spark')}<strong>${esc(jobNames[j.kind]||'历史任务')}</strong>${waiting?'<span class="pill warn">等待导出</span>':badge(j.status)}</div><span class="hint">${fmtDate(j.created_at)}</span></div><div class="row spread" style="margin-top:10px"><span class="hint">${esc(localError||j.message||'等待制作')}</span><span class="mono small">${progress}%</span></div><div class="progress" role="progressbar" aria-label="任务进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}"><span style="width:${progress}%"></span></div>${steps?`<details class="history-summary"${jobDetailAttributes(j.id,'steps',['running','queued'].includes(j.status))}><summary>查看制作步骤</summary><ol class="pipeline-steps" role="list">${steps}</ol></details>`:''}${j.error?`<p class="job-error" role="alert">${esc(j.error)}</p>`:''}${conflict?'<div class="notice warn">项目已被修改。已生成内容仍保留，可另存工程继续，避免覆盖新版本。</div>':''}${j.result?.stale?'<p class="hint warning">此结果对应历史版本。</p>':''}<div class="row wrap" style="margin-top:12px">${localError?`<button class="btn small" data-action="resume-job" data-id="${esc(j.id)}">继续推进</button>`:''}${['queued','running'].includes(j.status)||waiting?`<button class="btn small" data-action="cancel-job" data-id="${esc(j.id)}"${busy?' disabled':''}>${waiting?'停止自动导出':'停止制作'}</button>`:''}${['failed','cancelled'].includes(j.status)&&j.kind!=='publish'?`<button class="btn small" data-action="${conflict?'fork-job':'retry-job'}" data-id="${esc(j.id)}"${busy?' disabled':''}>${conflict?'另存工程继续':'从可恢复步骤重试'}</button>`:''}${waiting?`<button class="btn primary small" data-action="continue-render" data-id="${esc(j.id)}">继续导出成片</button>`:''}${safeUrl(j.result?.video_url)?`<button class="btn small" data-action="watch-render" data-id="${esc(j.id)}">${icon('play')} 预览成片</button><a class="btn small" href="${esc(safeUrl(j.result.video_url))}" download>${icon('download')} 下载视频</a>`:''}${j.project_id!==state.project.id?`<button class="btn small" data-action="open-project" data-id="${esc(j.project_id)}">打开作品</button>`:''}</div>${j.result?.downloads?.length?`<div class="job-output">${downloadLinks(j)}</div>`:''}<details class="history-summary"${jobDetailAttributes(j.id,'record')}><summary>任务记录</summary><p class="mono hint">${esc(j.id)}</p>${j.kind==='render'?`<p class="hint">${esc(browserEncodingLabel(j.result))}</p>`:''}</details></article>`;}
function renderJobsDialog(){if(state.dialogView==='browser-export')return;state.view='works';state.worksFilter='tasks';renderEditor();}
function projectDeleteBlock(projectId){
  if(state.browserExport?.project_id===projectId)return '此作品正在导出，完成或取消导出后再删除。';
  if(state.autoExportStarting)return '正在准备成片导出，请稍候再删除。';
  const job=state.jobs.find(j=>j.project_id===projectId&&(['queued','running'].includes(j.status)||awaitingRender(j)));
  if(job)return awaitingRender(job)?'原片已生成，正在等待最终导出；完成或停止该任务后再删除。':'此作品有任务正在制作，完成或停止任务后再删除。';
  return '';
}
async function loadDeletedProjects({force=false}={}){
  if(state.deletedProjectsLoading||state.deletedProjectsLoaded&&!force)return;
  state.deletedProjectsLoading=true;state.deletedProjectsError='';const epoch=state.dataEpoch;if(state.view==='works')renderWorksPage();
  try{const rows=await api('/projects?scope=deleted');if(epoch!==state.dataEpoch)return;if(!Array.isArray(rows))throw new Error('已删除作品列表返回不完整。');state.deletedProjects=rows.filter(p=>p.deleted_at);state.deletedProjectsLoaded=true;state.deletedProjects.forEach(p=>state.deletedProjectIds.add(p.id));}
  catch(error){state.deletedProjectsError=error.message;throw error;}
  finally{state.deletedProjectsLoading=false;if(state.view==='works')renderWorksPage();}
}
async function forgetProjectTasks(projectId){
  const ids=new Set(state.jobs.filter(j=>j.project_id===projectId).map(j=>j.id)),closing=[];
  for(const id of ids){state.autoExportJobs.delete(id);state.advanceErrors.delete(id);state.advanceLast.delete(id);state.seenJobs.delete(id);state.jobDetailsOpen.delete(id);state.scriptFollowups?.delete(id);const context=state.pipelineAudio.get(id);if(context&&context.state!=='closed')closing.push(context.close());state.pipelineAudio.delete(id);}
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
    if(id===state.project?.id){await saveNow();p=state.project;}
    if(!(await confirmAction('删除这份作品？',`「${p.name}」将移入“已删除”，可随时恢复。已保存的视频、配音与角色素材会保留。`,'删除作品')))return;
    const changed=projectDeleteBlock(id);if(changed)throw new Error(changed);
    const result=await api(`/projects/${encodeURIComponent(id)}`,{method:'DELETE',data:{expected_revision:p.revision}});
    if(!result?.ok||result.project?.id!==id||!result.project?.deleted_at)throw new Error('删除回执不完整，请刷新作品列表核对。');
    state.dataEpoch++;state.deletedProjectIds.add(id);state.projects=state.projects.filter(p=>p.id!==id);
    state.deletedProjects=[result.project,...state.deletedProjects.filter(p=>p.id!==id)];
    await forgetProjectTasks(id);
    const current=id===state.project?.id;
    if(current){pause();clearTimeout(saveTimer);state.project=null;state.dirty=false;state.conflict=false;state.pageDirty=false;state.previewJobId=null;state.bForkRequest=null;await boot(result.next_project_id||undefined,{preserveTheme:true});}
    else await refreshState(false);
    state.view='works';renderEditor();toast('作品已移入“已删除”，可在作品页恢复。');
  }finally{state.projectActionBusy=false;if(state.view==='works'&&state.project)renderWorksPage();}
}
async function restoreProject(id){
  if(state.projectActionBusy)return;
  const p=state.deletedProjects.find(p=>p.id===id);if(!p)return;
  state.projectActionBusy=true;
  try{const restored=await api(`/projects/${encodeURIComponent(id)}/restore`,{method:'POST',data:{expected_revision:p.revision}});if(restored?.id!==id||restored.deleted_at)throw new Error('恢复回执不完整，请刷新作品列表核对。');state.dataEpoch++;state.deletedProjectIds.delete(id);state.deletedProjects=state.deletedProjects.filter(p=>p.id!==id);state.projects=[restored,...state.projects.filter(p=>p.id!==id)];await refreshState(false);state.worksFilter='all';state.worksSearch='';state.view='works';renderEditor();toast(`已恢复「${restored.name}」，原有成片可继续查看。`);}
  finally{state.projectActionBusy=false;if(state.view==='works')renderWorksPage();}
}
function workCard(p,{deleted=false}={}){
  if(deleted)return `<article class="project-card deleted-project"><div class="row spread"><span class="pill">已删除</span><span class="hint">可恢复</span></div><h3>${esc(p.name)}</h3><p class="hint">${esc(p.format)} · v${p.revision}</p><p class="hint">删除于 ${fmtDate(p.deleted_at)}</p><div class="card-actions"><button class="btn small" data-action="restore-project" data-id="${esc(p.id)}" aria-label="恢复作品：${esc(p.name)}"${state.projectActionBusy?' disabled':''}>${icon('undo')} 恢复作品</button><span class="spacer"></span><span class="hint">成片与素材保留</span></div></article>`;
  const latest=currentOutputs(p.id)[0],inProgress=state.jobs.find(j=>j.project_id===p.id&&['queued','running'].includes(j.status)),blocked=projectDeleteBlock(p.id);
  return `<article class="project-card ${p.id===state.project?.id?'current':''}"><div class="row spread"><span class="pill${isBProject(p)?' accent':''}">${isBProject(p)?'HappyWan B':'历史作品'}</span><div class="row">${inProgress?badge(inProgress.status):badge(p.review_status||'pending')}<button class="icon-btn delete-work" data-action="delete-project" data-id="${esc(p.id)}" aria-label="删除作品：${esc(p.name)}" title="${esc(blocked||'删除作品，可恢复')}"${blocked||state.projectActionBusy?' disabled':''}>${icon('trash')}</button></div></div><h3>${esc(p.name)}</h3><p class="hint">${esc(p.format)} · v${p.revision} · ${fmtDate(p.updated_at||p.created_at)}</p>${blocked?`<p class="hint deletion-block">${esc(blocked)}</p>`:''}<div class="card-actions"><button class="btn small" data-action="open-project" data-id="${esc(p.id)}">${latest?'查看作品':'继续创作'}</button>${latest?`<a class="btn small" href="${esc(safeUrl(latest.result.video_url))}" download>下载成片</a>`:''}<span class="spacer"></span><span class="hint">${latest?'已有视频':'草稿'}</span></div></article>`;
}
function renderWorksPage(){
  rememberJobDetails();const active=state.jobs.filter(j=>['queued','running'].includes(j.status)).length,search=state.worksSearch.toLowerCase(),deleted=state.worksFilter==='deleted',tasks=state.worksFilter==='tasks',all=state.projects.filter(p=>!p.deleted_at&&!state.deletedProjectIds.has(p.id)),projects=(deleted?state.deletedProjects:all).filter(p=>String(p.name).toLowerCase().includes(search)),jobs=state.jobs.filter(j=>!state.deletedProjectIds.has(j.project_id)&&(state.jobsScope==='all'||j.project_id===state.project?.id));
  const deletedNotice=deleted?'<div class="notice compact-notice">删除的作品可在这里恢复，原有视频和素材会保留。</div>':'';
  const emptyList=deleted?empty(state.deletedProjectsError?'暂时无法读取已删除作品':search?'没有匹配的已删除作品':'没有已删除的作品',state.deletedProjectsError||'移入这里的作品可以随时恢复。',state.deletedProjectsError?'refresh-deleted-projects':'',state.deletedProjectsError?'重新读取':''):empty('没有匹配的作品','尝试其他名称，或新建一份作品。','new-project','新建作品');
  $('#pageContent').innerHTML=pageHeader('作品','项目、成片和制作记录集中在这里。',`<button class="btn primary" data-action="new-project">${icon('plus')} 新建作品</button>`)+`<div class="works-toolbar"><div class="segmented works-scopes"><button data-works-filter="all" aria-pressed="${state.worksFilter==='all'}">全部作品 · ${all.length}</button><button data-works-filter="tasks" aria-pressed="${tasks}">制作记录${active?' · '+active+' 进行中':''}</button><button data-works-filter="deleted" aria-pressed="${deleted}">${icon('trash')} 已删除${state.deletedProjectsLoaded?' · '+state.deletedProjects.length:''}</button></div>${!tasks?`<div class="searchbox" style="max-width:300px">${icon('search')}<input id="worksSearch" type="search" aria-label="搜索作品" placeholder="${deleted?'搜索已删除作品':'搜索作品名称'}" value="${esc(state.worksSearch)}"></div>`:`<div class="segmented"><button data-jobs-scope="current" aria-pressed="${state.jobsScope==='current'}">当前作品</button><button data-jobs-scope="all" aria-pressed="${state.jobsScope==='all'}">全部</button></div>`}</div>${tasks?`<div id="jobList">${jobs.length?jobs.map(jobCard).join(''):empty('还没有制作记录','从创作页开始第一条 B 版作品。','go-create','开始创作')}</div>`:`${deletedNotice}${deleted&&state.deletedProjectsLoading?'<div class="loading-works" role="status">正在读取已删除作品…</div>':`<div class="project-grid" id="projectGrid">${projects.map(p=>workCard(p,{deleted})).join('')}</div>${projects.length?'':emptyList}`}`}`;
}
function renderActorsPage(){const search=state.actorSearch.toLowerCase(),actors=state.actors.filter(a=>`${a.name}${a.role}${a.voice?.label}`.toLowerCase().includes(search));$('#pageContent').innerHTML=pageHeader('固定角色','人物参考与对白配音参数，在所有作品中统一使用。')+`<div class="works-toolbar" style="margin-top:0"><span class="pill">${state.actors.length} 位演员</span><div class="searchbox" style="max-width:320px">${icon('search')}<input id="actorSearch" type="search" aria-label="搜索角色" placeholder="姓名、职业或音色" value="${esc(state.actorSearch)}"></div></div><div class="actor-grid">${actors.map(a=>`<button class="actor-card" data-action="edit-actor" data-id="${esc(a.id)}"><img src="${esc(safeUrl(a.preview_url||a.portrait_url))}" alt="${esc(a.name)}人物参考图" loading="lazy"><div class="actor-info"><h3>${esc(a.name)}</h3><p>${esc(a.role)}</p><span class="pill" title="${a.voice?.locked?'参考参数已锁定；成片声线需对照试听':'参考参数可编辑'}">${a.voice?.locked?icon('lock'):icon('audio')}参考 · ${esc(a.voice?.label||'待配置')}</span></div></button>`).join('')}</div>${actors.length?'':empty('没有匹配的角色','尝试角色姓名、职业或绑定音色。')}`;}
function renderSettingsShell(title,body,footer){state.view='settings';$('#pageContent').innerHTML=pageHeader(title,'只保留 B 版创作需要的三项服务。')+`<div class="settings-layout">${brandProfileMarkup()}<section class="provider-block"><div class="section-row"><div><h3>工作台外观</h3><p class="hint">只影响你的界面，不改变作品内容。</p></div><select id="themeSelect" aria-label="工作台主题" style="width:180px"><option value="dark"${document.body.dataset.theme==='dark'?' selected':''}>专业深色</option><option value="light"${document.body.dataset.theme==='light'?' selected':''}>明亮协作</option><option value="creator"${document.body.dataset.theme==='creator'?' selected':''}>创作者荧光绿</option></select></div></section>${body}<div class="panel-actions">${footer}</div></div>`;renderHeader();}
function showDialog(title,body,footer='',{view='custom',iconName='layout',badgeHtml='',width=900}={}){pause();state.dialogView=view;state.dialogDirty=false;$('#dialogTitle').textContent=title;$('#dialogIcon').innerHTML=icon(iconName);$('#dialogBadge').innerHTML=badgeHtml;$('#workspaceDialog .dialog-head [data-action=close-dialog]').hidden=view==='login';$('#dialogBody').innerHTML=body;$('#dialogFooter').innerHTML=footer||'<button class="btn" data-action="close-dialog">完成</button>';$('#workspaceDialog').style.width=`${width}px`;if(!$('#workspaceDialog').open)$('#workspaceDialog').showModal();$('#dialogBody').scrollTop=0;applyIcons($('#workspaceDialog'));}
async function closeDialog(force=false){if(state.browserExport){toast('导出进行中，请先取消导出。');return;}if(state.dialogView==='login'&&!force)return;if(!force&&state.dialogDirty&&!(await confirmAction('关闭未保存的表单？','面板中还有未提交的修改。','关闭面板')))return;$('#workspaceDialog').close();state.dialogView=null;state.dialogDirty=false;}
function formError(message){if(!$('#workspaceDialog').open){showError(message);return;}let el=$('#dialogBody .error-message');if(!el){el=document.createElement('div');el.className='error-message';el.setAttribute('role','alert');$('#dialogBody').prepend(el);}el.textContent=message;el.scrollIntoView({block:'nearest'});}
function renderNewProject(){showDialog('新建 B 版作品',`<form id="newProjectForm"><div class="field"><label for="newProjectName">作品主题</label><input id="newProjectName" name="name" required maxlength="160" placeholder="例如：藏在退款记录里的那笔差额"></div><div class="field"><label for="newProjectFormat">内容形式</label><select id="newProjectFormat" name="format"><option>情景剧</option><option>小故事</option><option>短剧</option><option>口播</option></select></div><p class="hint">小都固定主角，AI 按剧情从演员库自动匹配配角，再用完整对白参考制作有声视频。</p></form>`,`<button class="btn" data-action="close-dialog">取消</button><button class="btn primary" type="submit" form="newProjectForm">创建作品</button>`,{view:'new-project',iconName:'plus',width:520});}
function renderExport(){const out=latestPreviewOutput(),support=window.CloudExport?.support({engine:'frame'})||{ok:false,reason:'导出器未载入，请刷新。'};showDialog('导出成片',`<form id="exportForm"><div class="notice"><strong>${esc(state.project.name)}</strong><p style="margin-top:8px">逐帧导出 MP4，保留原声与已配置的品牌角标。字幕草稿默认关闭。</p></div><div class="two-col" style="margin-top:18px"><div class="field"><label for="exportResolution">成片尺寸</label><select id="exportResolution" name="resolution"><option value="1080,1920">1080 × 1920</option><option value="720,1280">720 × 1280</option></select><span class="hint">导出尺寸不代表源视频的原生生成画质。</span></div><div class="field"><label for="exportFps">帧率</label><select id="exportFps" name="fps"><option value="25">25 fps</option><option value="24">24 fps</option><option value="30">30 fps</option></select></div></div><p class="hint">导出期间保持页面打开。生成的原片也可直接下载。</p>${support.ok?'':`<div class="error-message" style="margin-top:12px">${esc(support.reason)} 请使用支持逐帧编码的 Chrome / Edge，或直接下载原片。</div>`}${state.lastBrowserExport?'<button class="btn small" type="button" data-action="download-browser-export">下载上次导出文件</button>':''}</form>`,`<span class="hint">已保存项目 · v${state.project.revision}</span>${out?`<a class="btn" href="${esc(safeUrl(out.result.video_url))}" download>下载现有视频</a>`:''}<button class="btn primary" type="submit" form="exportForm"${support.ok&&out?'':' disabled'}>${icon('download')} 开始逐帧导出</button>`,{view:'export',iconName:'download',width:650});}
async function forkToB(){if(state.bForkBusy)return;state.bForkBusy=true;try{await saveNow();if(state.conflict)throw new Error('请先解决保存冲突。');const signature=`${state.project.id}:${state.project.revision}`;if(state.bForkRequest?.signature!==signature)state.bForkRequest={signature,id:crypto.randomUUID()};const result=await api(`/projects/${encodeURIComponent(state.project.id)}/happywan-b`,{method:'POST',data:{expected_revision:state.project.revision,request_id:state.bForkRequest.id}});if(!result.project?.id)throw new Error('复制结果不完整，请刷新作品列表核对。');state.bForkRequest=null;state.dialogDirty=false;await closeDialog(true);state.view='create';await boot(result.project.id,{preserveTheme:true});state.step=state.project.scenes?.length?'dialogue':'topic';renderEditor();toast('已另存 B 版草稿，原作品与成片保留。');return result.project;}finally{state.bForkBusy=false;}}
function pipelineOptions(){const p=state.project,rewrite=needsScriptRewrite(p),hasScript=Boolean([p.script?.hook,p.script?.body,p.script?.cta].some(t=>String(t||'').trim())),hasDialogue=Boolean(p.scenes?.some(s=>String(s.text||'').trim()));return {mode:'ai',video_engine:'happywan',happywan_mode:'audio_track',video:true,voice:true,render:true,resolution:p.settings?.happywan_resolution||'720P',width:1080,height:1920,fps:25,duration:Math.min(45,Math.max(6,Number(p.settings?.planned_duration||30))),...contentOptions(p),...castingOptions(),format:p.format,topic_id:p.topic_id||null,angle:p.settings?.production_brief||p.name,generate_topic:!rewrite&&!hasScript&&!hasDialogue&&!p.topic_id&&Boolean(p.settings?.production_brief),regenerate_script:rewrite||!hasScript&&!hasDialogue,regenerate_storyboard:rewrite||!hasDialogue};}
async function submitJob(kind,options={}){
  if(state.jobSubmitBusy)return;if(kind==='render')return startBrowserExport({...options,engine:'frame'});
  if(['voice','video','storyboard'].includes(kind))requireCurrentDraft();
  if(['pipeline','video','voice','script','storyboard'].includes(kind)&&!canEditCurrent())throw new Error(activeProduction()?'当前作品已有制作任务。':'请先另存 B 版，再修改或重新制作。');
  const projectId=state.project.id,epoch=state.dataEpoch,isCurrentProject=()=>state.project?.id===projectId&&state.dataEpoch===epoch;
  state.jobSubmitBusy=true;let context=kind==='pipeline'&&options.render?preparePipelineAudio():null;
  try{
    await saveNow();
    // Saving and task creation can finish after the user has opened another work.
    if(!isCurrentProject())return;
    if(state.conflict)throw new Error('请先处理项目保存冲突。');
    const revision=state.project.revision,signature=JSON.stringify({project:projectId,revision,kind,options});
    let requestId=state.jobRequests.get(signature);if(!requestId){requestId=crypto.randomUUID();state.jobRequests.set(signature,requestId);}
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
    if(!videoInFlight)state.step=kind==='topics'?'topic':['script','storyboard','voice'].includes(kind)?'dialogue':'generate';
    if(['completed','failed'].includes(job.status))await refreshState(!state.dirty);
    if(isCurrentProject()){renderEditor();toast(`${jobNames[kind]||'任务'}已创建`);}
    void advanceQueue();return job;
  }finally{if(context&&context.state!=='closed')await context.close().catch(()=>{});state.jobSubmitBusy=false;}
}
async function makeVideo(){if(!isBProject()||hasNativeOutput())throw new Error('请先点击“另做一版”，保留当前作品后再制作。');const options=pipelineOptions();if(options.casting_mode==='manual'&&!options.actor_ids?.length)throw new Error('手动选角至少需要一位参演角色。');if(!options.regenerate_script&&state.project.scenes?.some(s=>!String(s.text||'').trim()))throw new Error('请补全空白对白，或删除不需要的对白行。');for(const key of ['tts','happywan'])if(!providerReady(key))throw new Error(`请先在设置连接${providerLabel(key)}。`);if(options.regenerate_script&&!providerReady('llm'))throw new Error('请先连接脚本模型，或手动填写对白。');return submitJob('pipeline',options);}
async function prepareVoice(){return submitJob('voice',{mode:'ai',video_engine:'happywan',happywan_mode:'audio_track',voice:true,video:false,render:false,...castingOptions()});}
async function writeScript(){await saveNow();if(!providerReady('llm'))throw new Error('请先连接脚本模型。');if(state.project.scenes?.length&&!needsScriptRewrite()&&!(await confirmAction('重新生成对白脚本？','当前草稿对白会由新脚本替换；已经生成的视频不受影响。','重新生成')))return;const job=await submitJob('script',{mode:'ai',...contentOptions(),...castingOptions(),format:state.project.format,duration:Number(state.project.settings?.planned_duration||30),angle:state.project.settings?.production_brief||state.project.name,topic_id:state.project.topic_id||null});trackScriptFollowup(job);return job;}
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
    await guardUnsavedPage();await saveNow();state.brandIntroRequest ||= {request_id:crypto.randomUUID(),project_id:null};
    if(!state.brandIntroRequest.project_id){const response=await api('/projects/brand-intro',{method:'POST',data:{request_id:state.brandIntroRequest.request_id}}),project=response.project||response;if(!project?.id)throw new Error('品牌草稿回执不完整，请重试读取。');state.brandIntroRequest.project_id=project.id;}
    const id=state.brandIntroRequest.project_id;await closeDialog(true);state.view='create';const loaded=await boot(id,{preserveTheme:true});
    if(!loaded||state.project?.id!==id)throw new Error('品牌草稿已建立，暂时未能打开。再次点击可继续载入。');
    state.brandIntroRequest=null;state.step=state.project.scenes?.length?'dialogue':'topic';renderEditor();toast('已建立 EP000 启动包品牌草稿；检查后可继续制作。');return state.project;
  }finally{state.brandIntroBusy=false;$$('[data-action="brand-intro"]').forEach(button=>button.disabled=Boolean(state.browserExport));}
}
async function uploadPortrait(file){if(!file)return;if(!file.type.startsWith('image/'))throw new Error('角色形象请选择图片。');if(file.size>40*1024*1024)throw new Error('图片不能超过 40 MB。');const metadata=await CloudExport.inspectMedia(file),form=new FormData();form.append('file',file);form.append('metadata',JSON.stringify(metadata));const a=await api('/assets/upload',{method:'POST',body:form});state.assets.unshift(a);const select=$('#actorForm [name=portrait_asset_id]');if(select){const option=document.createElement('option');option.value=a.id;option.textContent=a.name;select.append(option);select.value=a.id;state.dialogDirty=true;}toast('图片已上传，保存角色后生效。');}
async function handleAction(action,button){const id=button?.dataset?.id;switch(action){
case 'new-project':await saveNow();return renderNewProject();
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
case 'suggest-topics':{const direction=String(state.project.settings?.topic_direction||'').trim();return submitJob('topics',{mode:'ai',count:6,...contentOptions(),topic_scope:direction?'focused':'broad',...(direction?{angle:direction}:{}),format:state.project.format});}
case 'use-topic':{const t=state.topics.find(t=>t.id===id);if(!t||!canEditCurrent()||state.project.topic_id===t.id)return;recordEdit(p=>{p.topic_id=t.id;p.name=t.title;p.format=t.format||p.format;p.settings.production_brief=t.angle||'';if(Object.hasOwn(contentTypeLabels,t.content_type))p.settings.content_type=t.content_type;if(Object.hasOwn(contentRegionLabels,t.content_region))p.settings.content_region=t.content_region;if(contentType(p)==='brand_intro'){p.format='口播';p.settings.casting_mode='auto';}if(!hasDraftContent(p))p.script={...p.script,source_ids:t.source_ids||[]};});await saveNow();renderEditor();return;}
case 'write-script':return writeScript();
case 'split-dialogue':return submitJob('storyboard',{mode:'ai',...castingOptions(),duration:Number(state.project.settings?.planned_duration||30)});
case 'prepare-voice':return prepareVoice();
case 'add-dialogue':requireCurrentDraft();recordEdit(p=>{if(p.scenes.filter(s=>!brandRole(s)).length>=8)throw new Error('正文最多 8 句，请合并相邻对白后继续。');const end=p.scenes.findIndex(s=>brandRole(s)==='outro');p.scenes.splice(end<0?p.scenes.length:end,0,{id:uid('scene'),actor_id:defaultCast()[0]||state.actors[0]?.id,title:`对白 ${p.scenes.length+1}`,text:'',caption:'',prompt:'',duration:4});p.clips=[];syncScriptFromDialogues(p);},{render:true});return;
case 'remove-dialogue':requireCurrentDraft();if(brandRole(scene(id)))return;recordEdit(p=>{p.scenes=p.scenes.filter(s=>s.id!==id);p.clips=[];syncScriptFromDialogues(p);},{render:true});return;
case 'go-generate':state.step='generate';state.view='create';return renderEditor();
case 'go-create':return openView('create');
case 'open-project':return selectProject(id);
case 'delete-project':return deleteProject(id);
case 'restore-project':return restoreProject(id);
case 'refresh-deleted-projects':return loadDeletedProjects({force:true});
case 'edit-actor':return renderActorsDialog(id);
case 'use-appearance':return useActorAppearance(id,button?.dataset?.versionId);
case 'upload-portrait':$('#assetFileInput').click();return;
case 'toggle-actor-lock':{const a=actor(id);if(!a)return;await api(`/actors/${encodeURIComponent(id)}`,{method:'PATCH',data:{voice:{locked:!a.voice?.locked},...(a.voice?.locked?{unlock_voice:true}:{})}});state.dialogDirty=false;await refreshState();return renderActorsDialog(id);}
case 'sources':return renderKnowledgeDialog();
case 'new-knowledge':state.editingKnowledge=null;return renderKnowledgeDialog();
case 'edit-knowledge':state.editingKnowledge=id;return renderKnowledgeDialog();
case 'delete-knowledge':if(!(await confirmAction('删除这条引用资料？','引用该资料的作品会重新进入待审核状态。','删除资料')))return;await api(`/knowledge/${encodeURIComponent(id)}`,{method:'DELETE'});state.dialogDirty=false;await refreshState();return renderKnowledgeDialog();
case 'review':await saveNow();return renderReviewDialog();
case 'run-review':return submitJob('review',{});
case 'export':await saveNow();return renderExport();
case 'package':return submitJob('package',{});
case 'cancel-browser-export':state.browserExport?.controller.abort(new DOMException('已取消导出','AbortError'));return;
case 'download-browser-export':return downloadBrowserExport();
case 'watch-render':{const j=state.jobs.find(j=>j.id===id);if(!j?.result?.video_url)return;if(j.project_id!==state.project.id)await selectProject(j.project_id);await closeDialog(true);state.previewJobId=id;state.step='finish';state.view='create';renderEditor();return;}
case 'cancel-job':{if(state.jobActionBusy.has(id))return;state.jobActionBusy.add(id);state.autoExportJobs.delete(id);const context=state.pipelineAudio.get(id);state.pipelineAudio.delete(id);if(context&&context.state!=='closed')await context.close().catch(()=>{});try{await api(`/jobs/${encodeURIComponent(id)}/cancel`,{method:'POST'});state.advanceErrors.delete(id);await refreshState(!state.dirty);toast('任务已停止，已有结果保留。');}finally{state.jobActionBusy.delete(id);}return;}
case 'resume-job':state.advanceErrors.delete(id);void advanceQueue();return;
case 'retry-job':return retryJob(id);
case 'fork-job':return forkJob(id);
case 'continue-render':return continuePipelineRender(id);
case 'discover-provider':return discoverProvider(id,{save:true});
case 'test-provider':return verifyProvider(id);
case 'refresh-jobs':return refreshState(!state.dirty);
}}
async function handleSubmit(form){const fd=new FormData(form),value=k=>String(fd.get(k)||'');switch(form.getAttribute('id')){
case 'loginForm':location.assign('/signin-with-chatgpt');return;
case 'newProjectForm':{await saveNow();const p=await api('/projects',{method:'POST',data:{name:value('name').trim(),format:value('format'),settings:{video_engine:'happywan',happywan_mode:'audio_track',auto_caption:false,show_title:false,brand_mark:true,effects_style:'auto',brand_bookends:true,brand_bookends_version:1,planned_duration:30,casting_mode:'auto',content_type:'business_story',content_region:'national'}}});state.dialogDirty=false;await closeDialog(true);state.view='create';await boot(p.id,{preserveTheme:true});toast('B 版作品已创建。');return;}
case 'settingsForm':return saveSettingsForm(form);
case 'actorForm':{const id=value('id'),a=actor(id),payload={name:value('name'),role:value('role'),look:value('look'),scenes:value('scenes'),performance:value('performance')};if(!a.voice?.locked)payload.voice={label:value('voice_label'),voiceId:value('voice_id'),...((value('voice_model')||a.voice?.model!=null)?{model:value('voice_model')}:{}),speed:Number(value('voice_speed')),volume:Number(value('voice_volume')),pitch:Number(value('voice_pitch'))};if(value('portrait_asset_id')){payload.portrait_asset_id=value('portrait_asset_id');payload.preview_asset_id=value('portrait_asset_id');}const voiceChanged=id==='xiaodu'&&payload.voice&&['provider','model','voiceId','speed','volume','pitch'].some(key=>key in payload.voice&&JSON.stringify(payload.voice[key])!==JSON.stringify(a.voice?.[key]));await saveNow();await api(`/actors/${encodeURIComponent(id)}`,{method:'PATCH',data:payload});if(voiceChanged)delete state.providerVerification.tts;state.dialogDirty=false;await refreshState();toast('角色已保存。');return renderActorsDialog(id);}
case 'knowledgeForm':{const id=value('id'),data=Object.fromEntries(['title','content','url','region','effective_date','expiry_date','status'].map(k=>[k,value(k)]));await api(`/knowledge${id?'/'+encodeURIComponent(id):''}`,{method:id?'PATCH':'POST',data});state.editingKnowledge=null;state.dialogDirty=false;await refreshState();toast('引用资料已保存。');return renderKnowledgeDialog();}
case 'reviewForm':await saveNow();await api(`/projects/${encodeURIComponent(state.project.id)}/review`,{method:'POST',data:{decision:value('decision'),note:value('note'),reviewer:value('reviewer'),expected_revision:state.project.revision}});localStorage.setItem('xiaodu-reviewer',value('reviewer'));state.dialogDirty=false;await refreshState();toast('审核结论已保存。');return renderReviewDialog();
case 'exportForm':{const [width,height]=value('resolution').split(',').map(Number),options={width,height,fps:Number(value('fps'))||25,engine:'frame'};state.dialogDirty=false;const source=!state.dirty&&!state.saving&&!state.conflict?pendingPipelineRender():null;return source?continuePipelineRender(source.id,options):startBrowserExport(options);}
case 'topicSetupForm':await saveNow();return makeVideo();
}}
async function poll(){if(state.polling||state.projectActionBusy||!state.project)return;state.polling=true;const epoch=state.dataEpoch;try{const response=await api('/jobs');if(epoch!==state.dataEpoch)return;const jobs=response.filter(j=>!state.deletedProjectIds.has(j.project_id));state.connected=true;let terminalChange=false,reviewChange=false;for(const j of jobs){if(['completed','failed','cancelled'].includes(j.status))state.advanceErrors.delete(j.id);const old=state.seenJobs.get(j.id);if(old&&old!==j.status&&['completed','failed','cancelled'].includes(j.status)){if(j.project_id===state.project.id){terminalChange=true;reviewChange=j.kind==='review';}if(j.status==='completed')toast(awaitingRender(j)?'视频已生成，正在准备导出':`${jobNames[j.kind]||'任务'}已完成`);if(j.status==='failed')toast(`${jobNames[j.kind]||'任务'}：${j.error||j.message}`,'error',8000);if(['failed','cancelled'].includes(j.status)){state.autoExportJobs.delete(j.id);const context=state.pipelineAudio.get(j.id);if(context){void context.close().catch(()=>{});state.pipelineAudio.delete(j.id);}}}state.seenJobs.set(j.id,j.status);}state.jobs=jobs;if(terminalChange){if(!state.dirty&&!state.saving){await refreshState(true);if(hasNativeOutput()&&!activeProduction())state.step='finish';if(state.view==='create')renderCreatePage();if(reviewChange&&state.dialogView==='review'&&!state.dialogDirty)renderReviewDialog();}else{await refreshState(false);showError('生成任务有新结果，请先保存当前编辑再载入。');}}rememberJobDetails();renderHeader();renderStatus();if(state.view==='works'&&state.worksFilter==='tasks'){const node=$('#jobList'),list=state.jobs.filter(j=>state.jobsScope==='all'||j.project_id===state.project.id),html=list.map(jobCard).join('');if(node&&node.innerHTML!==html)node.innerHTML=html;}if(state.view==='create'&&state.step==='generate'){const task=$('#currentTask'),j=currentJobs().find(j=>['pipeline','voice','video'].includes(j.kind));if(task&&j){const html=jobCard(j);if(task.innerHTML!==html)task.innerHTML=html;}}await handleScriptFollowups();}catch(e){state.connected=false;renderStatus();}finally{state.polling=false;}void advanceQueue();void maybeAutoExport();}
function initEvents(){
 document.addEventListener('play',e=>{if(['AUDIO','VIDEO'].includes(e.target?.tagName))pauseOtherMedia(e.target);},true);
 document.addEventListener('click',async e=>{const el=e.target.closest('button,a[data-action]');if(!el||el.disabled||el.getAttribute('aria-busy')==='true')return;try{if(el.dataset.action){e.preventDefault();el.setAttribute('aria-busy','true');await handleAction(el.dataset.action,el);}else if(el.dataset.view){e.preventDefault();await openView(el.dataset.view);}else if(el.dataset.step){e.preventDefault();await saveNow();pause();state.step=el.dataset.step;renderCreatePage();}else if(el.dataset.worksFilter){state.worksFilter=el.dataset.worksFilter;renderWorksPage();if(state.worksFilter==='deleted')await loadDeletedProjects({force:true});}else if(el.dataset.jobsScope){state.jobsScope=el.dataset.jobsScope;renderWorksPage();}}catch(err){formError(err.message);toast(err.message,'error',6500);}finally{el.removeAttribute('aria-busy');}});
 document.addEventListener('submit',async e=>{e.preventDefault();const form=e.target;if(form.dataset.busy==='true')return;form.dataset.busy='true';const controls=[...$$('button[type=submit]',form),...$$(`button[form="${form.getAttribute('id')}"]`)];controls.forEach(b=>b.disabled=true);try{await handleSubmit(form);}catch(err){formError(err.message);toast(err.message,'error',6500);}finally{form.dataset.busy='false';controls.forEach(b=>b.disabled=false);}});
 document.addEventListener('input',e=>{const el=e.target;if(el.closest('#workspaceDialog form')&&!['actorManageSearch'].includes(el.id))state.dialogDirty=true;if(el.closest('#settingsForm')&&!el.dataset.modelSearch)state.pageDirty=true;if(el.dataset.modelSearch){const key=el.dataset.modelSearch,select=$(`#modelSelect_${key}`);if(select)select.innerHTML=modelOptions(key,el.value,select.value);return;}if(el.dataset.projectField&&el.tagName!=='SELECT')recordEdit(p=>p[el.dataset.projectField]=el.value);if(el.dataset.projectSetting&&el.tagName==='TEXTAREA')recordEdit(p=>p.settings[el.dataset.projectSetting]=el.value);if(el.dataset.scriptField&&!needsScriptRewrite())recordEdit(p=>p.script={...p.script,[el.dataset.scriptField]:el.value});if(el.hasAttribute('data-script-raw')&&!needsScriptRewrite())recordEdit(p=>{p.script={...p.script,title:p.name,hook:'',body:el.value,cta:'',mode:'manual'};delete p.script.casting;});if(el.dataset.dialogueField==='text')editDialogue(el.dataset.id,'text',el.value);if(el.id==='actorManageSearch')$$('#actorManageList [data-search]').forEach(row=>row.hidden=!row.dataset.search.toLowerCase().includes(el.value.toLowerCase()));if(el.id==='actorSearch'||el.id==='worksSearch'){const pos=el.selectionStart;if(el.id==='actorSearch'){state.actorSearch=el.value;renderActorsPage();}else{state.worksSearch=el.value;renderWorksPage();}const next=$('#'+el.id);next?.focus();next?.setSelectionRange(pos,pos);}});
 document.addEventListener('change',async e=>{const el=e.target;try{const voiceForm=el.closest?.('#actorForm');if(voiceForm&&el.name==='voice_preset'){applyActorVoicePreset(voiceForm,el.value);return;}if(voiceForm&&['voice_id','voice_model'].includes(el.name)){const choice=voiceForm.querySelector('[name=voice_preset]');if(choice)choice.value=actorVoicePresetId({voiceId:voiceForm.querySelector('[name=voice_id]')?.value,model:voiceForm.querySelector('[name=voice_model]')?.value});state.dialogDirty=true;return;}if(el.id==='projectSelect')return await selectProject(el.value);if(el.id==='themeSelect'){document.body.dataset.theme=el.value;localStorage.setItem('xiaodu-theme',el.value);return;}if(el.id==='previewOutputSelect'){state.previewJobId=el.value;renderCreatePage();return;}if(el.dataset.projectField&&el.tagName==='SELECT')recordEdit(p=>p[el.dataset.projectField]=el.value);if(['content_type','content_region'].includes(el.dataset.projectSetting)&&el.tagName==='SELECT'){recordEdit(p=>{const key=el.dataset.projectSetting;p.settings[key]=el.value;if(key==='content_type'&&el.value==='brand_intro'){p.format='口播';p.settings.casting_mode='auto';}},{render:true});return;}if(el.dataset.projectSetting&&el.tagName==='SELECT')recordEdit(p=>p.settings[el.dataset.projectSetting]=el.dataset.projectSetting==='planned_duration'?Number(el.value):el.value);if(el.dataset.dialogueField==='actor_id'){editDialogue(el.dataset.id,'actor_id',el.value);renderCreatePage();}if(el.name==='manual_casting'){setCastingMode(el.checked?'manual':'auto');return;}if(el.name==='cast_actor_ids'){const selected=$$('#topicSetupForm [name=cast_actor_ids]:checked').map(n=>n.value);setCastingMode('manual',selected);return;}if(el.name==='source_ids'){const selected=$$('#pageContent [name=source_ids]:checked').map(n=>n.value);recordEdit(p=>p.script={...p.script,source_ids:selected});}if(el.dataset.manualModel){const key=el.dataset.manualModel,select=$(`#modelSelect_${key}`);if(select&&el.value.trim()){const value=el.value.trim();if(!Array.from(select.options).some(o=>o.value===value)){const option=document.createElement('option');option.value=value;option.textContent=value+' · 手动端点';select.append(option);}select.value=value;state.pageDirty=true;}return;}if(el.id?.startsWith('modelSelect_')){updateModelDetail(el.id.slice(12));return;}if(el.id==='assetFileInput'){await uploadPortrait(el.files[0]);el.value='';}}catch(err){formError(err.message);toast(err.message,'error',6500);}});
 document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();if(state.view==='settings')saveSettingsForm($('#settingsForm')).catch(err=>formError(err.message));else saveNow().then(()=>toast('作品已保存')).catch(()=>{});}});
 $('#workspaceDialog').addEventListener('cancel',e=>{e.preventDefault();closeDialog();});$('#confirmDialog').addEventListener('cancel',e=>{e.preventDefault();resolveConfirm(false);});document.addEventListener('visibilitychange',()=>{if(!document.hidden)void poll();});window.addEventListener('beforeunload',e=>{if(state.dirty||state.pageDirty||state.dialogDirty||state.browserExport||state.autoExportJobs.size){e.preventDefault();e.returnValue='';}});
}
applyIcons();initEvents();boot().then(()=>{setInterval(poll,2000);});

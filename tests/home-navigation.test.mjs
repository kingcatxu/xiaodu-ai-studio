import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

// Run the production navigation and submission code; only transport, DOM and
// background media execution are replaced. No live project or paid job is made.
const raw=readFileSync(new URL('../web/app.js',import.meta.url),'utf8');
const startup='applyIcons();initEvents();boot().then(()=>{setInterval(poll,2000);});';
assert(raw.includes(startup),'Suppress only the application startup call');
const source=raw.replace(startup,'');
const plain=value=>JSON.parse(JSON.stringify(value));
const message='给刚开餐饮店的老板做一条关于月底对账的短视频';

function project(id,changes={}){
  return {
    id,name:id==='old-work'?'已经做过的旧作品':'新创作',format:'口播',revision:3,
    width:1080,height:1920,fps:25,review_status:'pending',updated_at:'2026-12-12T04:00:00Z',
    settings:{creator_mode:'simple',story_workflow_version:2,planned_duration:30,casting_mode:'auto',content_type:'business_story',content_region:'national',video_engine:'happywan',happywan_mode:'audio_track',auto_caption:false},
    script:{title:'旧作品标题',body:'小都：这是旧作品里的内容。',source_ids:[]},
    scenes:[{id:'old-scene',actor_id:'xiaodu',text:'这是旧作品里的内容。',duration:5}],clips:[],
    ...changes
  };
}

function harness(){
  const nodes=new Map(),events=new Map(),storage=new Map(),requests=[];
  function node(key){
    if(key==='#projectSelect'||key==='#simpleBrief')return null;
    if(nodes.has(key))return nodes.get(key);
    const attrs=new Map(),classes=new Set();
    const n={
      id:key.startsWith('#')?key.slice(1):'',innerHTML:'',textContent:'',value:'',dataset:{},style:{},
      hidden:false,disabled:false,open:false,paused:true,readyState:0,scrollTop:0,scrollHeight:0,clientHeight:0,
      selectionStart:0,selectionEnd:0,options:[],tagName:key.includes('Input')?'TEXTAREA':'DIV',
      classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k),toggle(k,on){const enabled=on??!classes.has(k);if(enabled)classes.add(k);else classes.delete(k);return enabled;}},
      setAttribute:(k,v)=>attrs.set(k,String(v)),getAttribute:k=>attrs.get(k)??null,removeAttribute:k=>attrs.delete(k),hasAttribute:k=>attrs.has(k),
      querySelector:s=>node(key+' '+s),querySelectorAll:()=>[],closest:()=>null,
      append(){},prepend(){},remove(){},scrollIntoView(){},click(){},pause(){this.paused=true;},
      focus(){box.document.activeElement=this;},setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b;},
      showModal(){this.open=true;},close(){this.open=false;},addEventListener:(type,fn)=>events.set(key+':'+type,fn)
    };
    nodes.set(key,n);return n;
  }
  class FormDataDouble{
    constructor(form){this.values=Array.isArray(form?.entries)?form.entries.map(entry=>[...entry]):[];}
    entries(){return this.values[Symbol.iterator]();}
    get(key){return this.values.find(([name])=>name===key)?.[1]??null;}
    append(key,value){this.values.push([key,value]);}
    has(key){return this.values.some(([name])=>name===key);}
  }
  const serverProjects=new Map([['old-work',project('old-work')]]),creationKeys=new Map(),jobKeys=new Map();
  const assets=[{id:'old-ref',kind:'image',url:'/media/old.webp'},{id:'home-ref',kind:'image',url:'/media/home.webp'}];
  const serverJobs=[{id:'job_old_completed',project_id:'old-work',kind:'creative',status:'completed',options:{user_message:'这是上一个作品的私有上下文'},result:{reply:'仅属于旧作品的回复'}}];
  let handler=null;
  function bootstrap(id='old-work'){
    return plain({project:serverProjects.get(id)||serverProjects.get('old-work'),projects:[...serverProjects.values()],assets,
      actors:[{id:'xiaodu',name:'小都',role:'财税顾问',portrait_url:'/media/xiaodu.webp',voice:{}}],topics:[],knowledge:[],jobs:serverJobs,reviews:[],versions:[],
      settings:{llm:{model:'text-model',api_key_configured:true},tts:{api_key_configured:true},happywan:{api_key_configured:true}},
      capabilities:{llm:{configured:true,supported:true},tts:{configured:true,supported:true},happywan:{configured:true,supported:true}}});
  }
  async function normal(path,options={}){
    const method=options.method||'GET',data=options.data||{};
    if(path.startsWith('/bootstrap'))return bootstrap(new URL(path,'https://workspace.invalid').searchParams.get('project_id')||'old-work');
    if(path==='/inspiration'&&method==='POST')return {items:[{id:'new-1',title:'月底对账',message,kind:'口播',note:'从关店前的最后一笔开始'}]};
    if(path==='/projects'&&method==='POST'){
      if(data.request_id&&creationKeys.has(data.request_id))return plain(serverProjects.get(creationKeys.get(data.request_id)));
      const id='new-work-'+serverProjects.size;
      const created=project(id,{...plain(data),id,revision:1,script:{},scenes:[],clips:[]});
      serverProjects.set(id,created);if(data.request_id)creationKeys.set(data.request_id,id);return plain(created);
    }
    if(path.startsWith('/projects/')&&method==='PATCH'){
      const id=decodeURIComponent(path.slice('/projects/'.length)),current=serverProjects.get(id);
      if(!current)throw new Error('Unknown project '+id);
      const saved={...current,...plain(data),revision:current.revision+1};delete saved.expected_revision;serverProjects.set(id,saved);return plain(saved);
    }
    if(path==='/jobs'&&method==='POST'){
      if(data.request_id&&jobKeys.has(data.request_id))return plain(jobKeys.get(data.request_id));
      const job={id:'job_new_'+String(serverJobs.length).padStart(8,'0'),project_id:data.project_id,kind:data.kind,status:'queued',options:plain(data.options||{})};
      serverJobs.push(job);if(data.request_id)jobKeys.set(data.request_id,job);return plain(job);
    }
    if(path==='/jobs')return plain(serverJobs);
    if(path==='/assets/upload'&&method==='POST')return {id:'uploaded-ref',kind:'image',url:'/media/uploaded.webp'};
    throw new Error('Unexpected request: '+method+' '+path);
  }
  async function transport(path,options={}){
    requests.push({path,method:options.method||'GET',data:options.data?plain(options.data):undefined});
    return handler?handler(path,options,normal):normal(path,options);
  }
  const box={
    console,crypto:globalThis.crypto,URL,Blob,structuredClone,AbortController,DOMException,Date,FormData:FormDataDouble,
    setTimeout:()=>1,clearTimeout(){},setInterval:()=>1,clearInterval(){},
    document:{activeElement:null,hidden:false,body:node('body'),querySelector:node,querySelectorAll:()=>[],createElement:key=>node('new:'+key),addEventListener:(type,fn)=>events.set(type,fn)},
    window:{addEventListener:(type,fn)=>events.set('window:'+type,fn),matchMedia:()=>({matches:false}),CloudExport:{support:()=>({ok:true,engine:'frame',container:'mp4'}),describeEncoding:()=>({label:'MP4'})}},
    CloudExport:{inspectMedia:async()=>({width:320,height:240,duration:0})},
    localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,String(value)),removeItem:key=>storage.delete(key)},
    transport,initial:bootstrap()
  };
  box.document.body.dataset.theme='dark';
  vm.createContext(box);vm.runInContext(source,box);
  const run=code=>vm.runInContext(code,box);
  run(`
    Object.assign(state,initial);state.advancedEditor=false;
    state.chatDrafts['old-work']='旧作品还没有发出的修改意见';state.chatReferences['old-work']=['old-ref'];
    api=transport;queueSave=()=>{};toast=()=>{};preparePipelineAudio=()=>null;
    advanceQueue=async()=>{};handleCreativeFollowups=async()=>{};
  `);
  return {run,plain:code=>plain(run(code)),node,nodes,events,storage,requests,box,serverProjects,serverJobs,normal,
    setTransport(fn){handler=fn;},posts(path){return requests.filter(r=>r.method==='POST'&&r.path===path);}};
}

function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};}
async function reached(check){for(let i=0;i<40;i++){if(check())return;await new Promise(resolve=>setImmediate(resolve));}assert.fail('Expected async checkpoint was not reached');}

test('reload opens the home page without creating a conversation or showing a remembered work',async()=>{
  const h=harness();h.storage.set('xiaodu-current-project','old-work');
  h.run(`state.project=null;state.projects=[];`);
  await h.run('boot()');
  assert.equal(h.run('state.view'),'home');
  assert.equal(h.posts('/projects').length,0);assert.equal(h.posts('/jobs').length,0);
  assert.match(h.node('#pageContent').innerHTML,/今天|想拍|创作/);
  assert(!h.node('#pageContent').innerHTML.includes('这是旧作品里的内容。'));
});

test('an empty workspace stays project-free until the first home message is actually sent',async()=>{
  const h=harness();h.serverProjects.clear();h.serverJobs.splice(0);
  h.run(`state.project=null;state.projects=[];state.jobs=[];`);
  h.setTransport(async(path,options,normal)=>{
    if(path==='/bootstrap')return {...plain(h.box.initial),project:null,projects:[],jobs:[],versions:[]};
    return normal(path,options);
  });
  await h.run('boot()');
  assert.equal(h.run('state.view'),'home');assert.equal(h.run('state.project'),null);
  assert.match(h.node('#pageContent').innerHTML,/simpleChatInput/);
  await h.run(`handleAction('new-project',{dataset:{}})`);
  assert.equal(h.posts('/projects').length,0);
  await h.run(`sendChatMessage(${JSON.stringify(message)})`);
  assert.equal(h.posts('/projects').length,1);assert.equal(h.posts('/jobs').length,1);
  assert.equal(h.run('state.view'),'create');assert.equal(h.run('state.project.id'),h.posts('/jobs')[0].data.project_id);
});

test('repeated create actions on home preserve its draft and references without any new project',async()=>{
  const h=harness();
  h.run(`state.homeDraft='首页里尚未提交的想法';state.homeReferences=['home-ref'];state.homeInspiration.items=[{id:'kept-card',title:'已经看中的选题'}];`);
  const recommendations=h.plain('state.homeInspiration');
  h.node('#simpleChatInput').value='首页里尚未提交的想法';
  await h.run(`handleAction('new-project',{dataset:{}})`);
  await h.run(`handleAction('new-project',{dataset:{}})`);
  await h.run('createSimpleProject()');
  assert.equal(h.run('state.view'),'home');assert.equal(h.run('state.homeDraft'),'首页里尚未提交的想法');
  assert.deepEqual(h.plain('state.homeReferences'),['home-ref']);
  assert.deepEqual(h.plain('state.homeInspiration'),recommendations);
  assert.equal(h.posts('/projects').length,0);assert.equal(h.posts('/jobs').length,0);
  assert.equal(h.requests.length,0,'An already open home page must not even refresh its recommendations');
});

test('create from an existing conversation returns home and preserves the previous work and home draft',async()=>{
  const h=harness(),before=h.plain('state.project');
  h.run(`state.view='create';state.homeDraft='另一个想法';state.homeReferences=['home-ref'];`);
  await h.run(`handleAction('new-project',{dataset:{}})`);
  assert.equal(h.run('state.view'),'home');assert.deepEqual(h.plain('state.project'),before);
  assert.equal(h.run('state.homeDraft'),'另一个想法');assert.deepEqual(h.plain('state.homeReferences'),['home-ref']);
  assert.equal(h.posts('/projects').length,0);assert.equal(h.posts('/jobs').length,0);
});

test('the first home message submits only to its newly created project with isolated references and context',async()=>{
  const h=harness(),before=plain(h.serverProjects.get('old-work'));
  h.run(`state.homeReferences=['home-ref'];state.homeDraft=${JSON.stringify(message)};`);
  await h.run('sendChatMessage()');
  const creates=h.posts('/projects'),jobs=h.posts('/jobs');
  assert.equal(creates.length,1);assert.equal(jobs.length,1);assert(creates[0].data.request_id);
  assert.equal(creates[0].data.settings.casting_mode,'auto');assert(!('cast_actor_ids' in creates[0].data.settings));
  assert.notEqual(jobs[0].data.project_id,'old-work');assert.equal(h.run('state.project.id'),jobs[0].data.project_id);
  assert.equal(jobs[0].data.options.user_message,message);
  assert.deepEqual(jobs[0].data.options.reference_asset_ids,['home-ref']);
  assert(!JSON.stringify(jobs[0].data.options).includes('仅属于旧作品'));
  assert(!JSON.stringify(jobs[0].data.options).includes('上一个作品的私有上下文'));
  assert.deepEqual(h.serverProjects.get('old-work'),before);
  assert(!h.requests.some(r=>r.method==='PATCH'&&r.path==='/projects/old-work'));
  assert.equal(h.run("state.chatDrafts['old-work']"),'旧作品还没有发出的修改意见');
  assert.deepEqual(h.plain("state.chatReferences['old-work']"),['old-ref']);
  assert.equal(h.run('state.view'),'create');assert.equal(h.run('state.homeDraft'),'');
});

test('rapid duplicate sends wait for the same project creation and create only one job',async()=>{
  const h=harness(),gate=deferred();
  h.setTransport(async(path,options,normal)=>path==='/projects'&&options.method==='POST'?gate.promise:normal(path,options));
  const first=h.run(`sendChatMessage(${JSON.stringify(message)})`);
  await reached(()=>h.posts('/projects').length===1);
  const second=h.run(`sendChatMessage(${JSON.stringify(message)})`);
  await second;
  gate.resolve(await h.normal('/projects',{method:'POST',data:h.posts('/projects')[0].data}));
  await first;
  assert.equal(h.posts('/projects').length,1);assert.equal(h.posts('/jobs').length,1);
  assert.equal(h.run('state.homeSending'),false);
});

test('a lost creation response retries the same idempotency key and retains the unsent message',async()=>{
  const h=harness();let lost=true;
  h.run(`state.homeReferences=['home-ref'];state.homeDraft=${JSON.stringify(message)};`);
  h.setTransport(async(path,options,normal)=>{
    const result=await normal(path,options);
    if(path==='/projects'&&options.method==='POST'&&lost){lost=false;throw new Error('创建回执连接中断');}
    return result;
  });
  await h.run('sendChatMessage()');
  assert.equal(h.run('state.homeSending'),false);assert.equal(h.run('state.view'),'home');
  assert.equal(h.run('state.homeDraft'),message);assert.deepEqual(h.plain('state.homeReferences'),['home-ref']);
  assert.equal(h.posts('/jobs').length,0);
  await h.run('sendChatMessage()');
  const creates=h.posts('/projects');assert.equal(creates.length,2);
  assert.equal(creates[0].data.request_id,creates[1].data.request_id);
  assert.equal(h.serverProjects.size,2,'A retry cannot create an extra empty conversation');
  assert.equal(h.posts('/jobs').length,1);
});

test('a failed new-project bootstrap cannot send into the old project and retries without recreating',async()=>{
  const h=harness();let fail=true;
  h.run(`state.homeDraft=${JSON.stringify(message)};state.homeReferences=['home-ref'];`);
  h.setTransport(async(path,options,normal)=>{
    if(path.startsWith('/bootstrap?project_id=new-work')&&fail){fail=false;throw new Error('新会话暂未载入');}
    return normal(path,options);
  });
  await h.run('sendChatMessage()');
  assert.equal(h.posts('/jobs').length,0);assert.equal(h.run('state.view'),'home');
  assert.equal(h.run('state.homeDraft'),message);assert.deepEqual(h.plain('state.homeReferences'),['home-ref']);
  await h.run('sendChatMessage()');
  assert.equal(h.posts('/projects').length,1);assert.equal(h.posts('/jobs').length,1);
  assert.notEqual(h.posts('/jobs')[0].data.project_id,'old-work');
});

test('a failed first job submission retains the same new project, references and request key for retry',async()=>{
  const h=harness();let fail=true;
  h.run(`state.homeDraft=${JSON.stringify(message)};state.homeReferences=['home-ref'];`);
  h.setTransport(async(path,options,normal)=>{
    if(path==='/jobs'&&options.method==='POST'&&fail){fail=false;throw new Error('请求暂未提交');}
    return normal(path,options);
  });
  await h.run('sendChatMessage()');
  assert.equal(h.run('state.view'),'home');assert.equal(h.run('state.homeDraft'),message);
  assert.deepEqual(h.plain('state.homeReferences'),['home-ref']);assert.equal(h.run('state.homeSending'),false);
  await h.run('sendChatMessage()');
  const jobs=h.posts('/jobs');assert.equal(h.posts('/projects').length,1);assert.equal(jobs.length,2);
  assert.equal(jobs[0].data.project_id,jobs[1].data.project_id);assert.notEqual(jobs[1].data.project_id,'old-work');
  assert.equal(jobs[0].data.request_id,jobs[1].data.request_id);
  assert.equal(h.serverJobs.filter(job=>job.project_id===jobs[1].data.project_id).length,1);
  assert.equal(h.run('state.view'),'create');assert.equal(h.run('state.homeDraft'),'');
});

test('a lost first job response resumes the accepted job after retry instead of submitting another',async()=>{
  const h=harness();let lost=true;
  h.run(`state.homeDraft=${JSON.stringify(message)};state.homeReferences=['home-ref'];`);
  h.setTransport(async(path,options,normal)=>{
    const result=await normal(path,options);
    if(path==='/jobs'&&options.method==='POST'&&lost){lost=false;throw new Error('任务已提交但回执中断');}
    return result;
  });
  await h.run('sendChatMessage()');
  assert.equal(h.run('state.view'),'home');assert.equal(h.run('state.homeDraft'),message);
  await h.run('sendChatMessage()');
  assert.equal(h.posts('/projects').length,1);assert.equal(h.posts('/jobs').length,1);
  assert.equal(h.run('state.view'),'create');assert.equal(h.run('state.homeDraft'),'');
  assert.equal(h.run('state.project.id'),h.posts('/jobs')[0].data.project_id);
});

test('opening the current project from history still leaves home without discarding the separate home draft',async()=>{
  const h=harness();h.run(`state.homeDraft='尚未发送的下一条想法';state.homeReferences=['home-ref'];`);
  await h.run(`selectProject('old-work')`);
  assert.equal(h.run('state.view'),'create');assert.equal(h.run('state.project.id'),'old-work');
  assert.equal(h.run('state.homeDraft'),'尚未发送的下一条想法');assert.deepEqual(h.plain('state.homeReferences'),['home-ref']);
  assert.equal(h.posts('/projects').length,0);assert.equal(h.posts('/jobs').length,0);
});

test('inspiration waits for an explicit request on boot, poll, rerender and upload',async()=>{
  const h=harness();let count=0;
  h.setTransport((path,options,normal)=>{
    if(path==='/inspiration')return {items:[{id:'batch-'+(++count),kind:'口播',title:'新的标题'+count,note:'说清一个角度',message:'帮我写第'+count+'条'}]};
    return normal(path,options);
  });
  await h.run('boot()');
  assert.equal(h.posts('/inspiration').length,0);
  assert.match(h.node('#pageContent').innerHTML,/data-action="inspiration-refresh"[^>]*>[\s\S]*生成灵感/);
  assert.doesNotMatch(h.node('#pageContent').innerHTML,/小都正在生成新灵感/);
  h.run("state.homeDraft='原有草稿';state.homeReferences=['home-ref'];renderEditor();");
  await h.run("poll()");
  await h.run("uploadCreativeReferences([{type:'image/png',size:64}])");
  assert.equal(h.posts('/inspiration').length,0);
  await h.run("handleSimpleAction('inspiration-refresh',{dataset:{}})");
  assert.deepEqual(h.posts('/inspiration')[0].data,{avoid:[]});
  assert.match(h.node('#homeInspirationFeed').innerHTML,/换一组/);
  h.run('renderEditor()');
  await h.run('poll()');
  assert.equal(h.posts('/inspiration').length,1);
  await h.run("handleSimpleAction('inspiration-refresh',{dataset:{}})");
  assert.equal(h.posts('/inspiration').length,2);
  assert.deepEqual(h.posts('/inspiration')[1].data,{avoid:['新的标题1']});
  assert.equal(h.run('state.homeInspiration.items[0].title'),'新的标题2');
  assert.equal(h.run('state.homeDraft'),'原有草稿');
  assert.deepEqual(h.plain('state.homeReferences'),['home-ref','uploaded-ref']);
  assert.doesNotMatch(JSON.stringify([...h.storage]),/新的标题|帮我写第/);
  assert.equal(h.posts('/projects').length+h.posts('/jobs').length,0);
});

test('repeated clicks share one request and returning home leaves it idle even after a late response',async()=>{
  const h=harness(),gate=deferred();let calls=0;
  h.setTransport((path,options,normal)=>path==='/inspiration'&&++calls===1?gate.promise:normal(path,options));
  h.run('renderEditor()');
  const generate=()=>h.run("handleSimpleAction('inspiration-refresh',{dataset:{}})");
  const late=generate();
  assert.match(h.node('#homeInspirationFeed').innerHTML,/小都正在生成新灵感/);
  assert.match(h.node('#homeInspirationFeed').innerHTML,/data-action="inspiration-refresh"[^>]* disabled/);
  await generate();
  assert.equal(calls,1);
  await h.run("selectProject('old-work')");
  assert.deepEqual(h.plain('state.homeInspiration'),h.plain('emptyHomeInspiration()'));
  await h.run('goHome()');
  assert.equal(calls,1);
  assert.doesNotMatch(h.run('homeInspirationFeedMarkup()'),/小都正在生成新灵感/);
  await generate();
  assert.equal(calls,2);
  gate.resolve({items:[{id:'late',kind:'口播',title:'不能显示',message:'旧的想法'}]});
  await late;
  assert.equal(h.run('state.homeInspiration.items[0].title'),'月底对账');
  await h.run("selectProject('old-work')");
  assert.deepEqual(h.plain('state.homeInspiration'),h.plain('emptyHomeInspiration()'));
});

test('no static fallback or silent retries when the model is missing or fails',async()=>{
  const h=harness();
  h.run('state.capabilities.llm.configured=false;renderEditor()');
  assert.equal(h.posts('/inspiration').length,0);
  assert.match(h.run('homeInspirationFeedMarkup()'),/data-view="settings"/);
  assert.doesNotMatch(h.run('homeInspirationFeedMarkup()'),/inspiration-card/);
  h.setTransport(async()=>{throw new Error('生成失败 <script>');});
  h.run('state.capabilities.llm.configured=true;renderEditor()');
  assert.equal(h.posts('/inspiration').length,0);
  await h.run("handleSimpleAction('inspiration-refresh',{dataset:{}})");
  h.run('renderEditor();renderEditor()');
  assert.equal(h.posts('/inspiration').length,1);
  assert.match(h.run('homeInspirationFeedMarkup()'),/重新生成/);
  assert.doesNotMatch(h.run('homeInspirationFeedMarkup()'),/inspiration-card|<script>/);
  await h.run("handleSimpleAction('inspiration-refresh',{dataset:{}})");
  assert.equal(h.posts('/inspiration').length,2);
});

test('home inspiration and reference actions edit only the home composer',async()=>{
  const h=harness();h.run(`state.homeReferences=['home-ref'];`);
  await h.run(`handleSimpleAction('chat-fill',{dataset:{message:'首页灵感带来的新想法'}})`);
  assert.equal(h.run('state.homeDraft'),'首页灵感带来的新想法');
  assert.equal(h.run("state.chatDrafts['old-work']"),'旧作品还没有发出的修改意见');
  await h.run(`handleSimpleAction('creative-remove-reference',{dataset:{id:'home-ref'}})`);
  assert.deepEqual(h.plain('state.homeReferences'),[]);assert.deepEqual(h.plain("state.chatReferences['old-work']"),['old-ref']);
  assert.equal(h.posts('/projects').length,0);
});

test('typing on home is isolated and a late reference upload cannot attach to an opened old work',async()=>{
  const h=harness(),gate=deferred();
  h.run('initEvents()');
  const input=h.node('#simpleChatInput');input.value='首页刚打下的想法';
  h.events.get('input')({target:input});
  assert.equal(h.run('state.homeDraft'),'首页刚打下的想法');
  assert.equal(h.run("state.chatDrafts['old-work']"),'旧作品还没有发出的修改意见');
  h.setTransport(async(path,options,normal)=>path==='/assets/upload'?gate.promise:normal(path,options));
  const upload=h.run(`uploadCreativeReferences([{name:'参考.webp',type:'image/webp',size:1200}])`);
  await reached(()=>h.posts('/assets/upload').length===1);
  await h.run(`selectProject('old-work')`);
  gate.resolve({id:'uploaded-ref',kind:'image',url:'/media/uploaded.webp'});await upload;
  assert.deepEqual(h.plain('state.homeReferences'),['uploaded-ref']);
  assert.deepEqual(h.plain("state.chatReferences['old-work']"),['old-ref']);
  assert.equal(h.run('state.view'),'create');assert.equal(h.run('state.project.id'),'old-work');
  assert.equal(h.posts('/projects').length,0);assert.equal(h.posts('/jobs').length,0);
});

test('navigation has no project dropdown or duplicate work list and exposes history on mobile',()=>{
  const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
  assert(!/id=["']projectSelect["']/.test(html));
  assert(!/data-view=["']works["']/.test(html));
  assert.equal((html.match(/(?:data-action=["']new-project["']|data-view=["']home["'])/g)||[]).length,1);
  assert.match(html,/data-action=["'](?:toggle-history|open-history)["']/);
  assert.match(html,/id=["']recentConversations["']/);
  assert.match(html,/aria-controls=["'][^"']+["']/);
});

test('settings back button returns to the originating screen and disappears on exit',async()=>{
  const h=harness(),back=h.node('#settingsBack');
  h.run("state.view='create';discoverConfiguredProviders=async()=>{};renderSettingsPage=()=>{};renderCreatePage=()=>{};renderHomePage=()=>{};");
  await h.run("openView('settings')");
  assert.equal(back.hidden,false);
  assert.equal(back.dataset.view,'create');
  await h.run("openView($('#settingsBack').dataset.view)");
  assert.equal(h.run('state.view'),'create');
  assert.equal(back.hidden,true);
  assert.equal(back.dataset.view,undefined);
  await h.run("goHome()");
  await h.run("openView('settings')");
  assert.equal(back.dataset.view,'home');
});

test('mobile history opens and closes accessibly without changing the home composer',async()=>{
  const h=harness(),toggle=h.node('.topbar .history-toggle'),close=h.node('#workspaceSidebar [data-action="close-history"]');
  h.box.document.querySelectorAll=selector=>selector==='.history-toggle'?[toggle,close]:[];
  h.run(`initEvents();state.homeDraft='打开历史时还没发出的想法';state.homeReferences=['home-ref'];`);
  await h.run(`handleAction('toggle-history',{dataset:{}})`);
  assert.equal(h.run('state.historyOpen'),true);assert.equal(h.node('.history-scrim').hidden,false);
  assert.equal(toggle.getAttribute('aria-expanded'),'true');
  let prevented=false;h.events.get('keydown')({key:'Escape',target:toggle,preventDefault(){prevented=true;}});
  assert.equal(prevented,true);assert.equal(h.run('state.historyOpen'),false);assert.equal(h.node('.history-scrim').hidden,true);
  assert.equal(toggle.getAttribute('aria-expanded'),'false');
  assert.equal(h.run('state.homeDraft'),'打开历史时还没发出的想法');assert.deepEqual(h.plain('state.homeReferences'),['home-ref']);
  assert.equal(h.requests.length,0);
});

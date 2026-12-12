import test from 'node:test';
import assert from 'node:assert/strict';
import {harness,job,project,deferred,reached} from './creative-ui-harness.mjs';

const original='【经营情景短剧：卖得越多，怎么越不赚钱？】\n\n场景：小餐馆收档，柜台前摆着小票。\n阿岚：周哥，套餐卖了86单！\n老周：可冰柜里的牛肉少了一大半。\n阿岚：页面写着加量30%呢。\n老周：供应商今天每斤还涨了四块。\n小都：补贴今晚结束，咱们再算一次。';
const short={title:'团购爆单',body:'owner：牛肉空了？\nlan：套餐加量呀。\nxiaodu：先算到手价。'};
const source=job('first',{status:'completed',created_at:'2026-12-12T01:30:00Z',options:{user_message:'帮我写一条经营情景短剧。'},result:{reply:original}});
const compressed=job('second',{kind:'script',status:'completed',options:{source_creative_job_id:source.id},result:{project_patch:{script:short}}});
const selector='[data-action="original-drama"]';
function open(jobs=[source,compressed],script=short,scenes=[]){
  const h=harness({jobs});
  h.box.data={script,scenes};
  h.run("Object.assign(state.project,data,{format:'短剧'});state.actors=[{id:'owner',name:'老周'},{id:'lan',name:'阿岚'},{id:'xiaodu',name:'小都'}];renderEditor()");
  h.chat=h.node('#simpleChatMessages');h.canvas=h.node('#simpleResultContent');
  h.click=button=>{assert.ok(button);h.box.button=button;return h.run('handleAction(button.dataset.action,button)');};
  return h;
}
test('the original and compressed reply reference the same original, one click writes a script only',async()=>{
  const h=open(),gate=deferred();
  const buttons=[...h.chat.querySelectorAll(selector),h.canvas.querySelector(selector)];
  assert.equal(buttons.length,3);
  for(const button of buttons){assert.equal(button.textContent,'用原稿打磨短剧');assert.equal(button.dataset.id,source.id);}
  h.setTransport(async(path,options,normal)=>{if(path==='/jobs'&&options.method==='POST')await gate.promise;return normal(path,options);});
  const first=h.click(buttons[0]);await reached(()=>h.posts('/jobs').length===1);
  await h.click(buttons[2]);gate.resolve();await first;
  assert.deepEqual(h.requests.filter(r=>r.method==='POST').map(r=>r.path),['/jobs']);
  const {kind,options}=h.posts('/jobs')[0].data;
  assert.equal(kind,'script');assert.equal(options.original_drama_job_id,source.id);
  assert.equal(options.original_drama_text,undefined);assert.equal(options.source_creative_job_id,undefined);
  assert.equal(options.format,'短剧');assert.match(options.user_message,/完整对白.*只写剧本和分镜/);
  assert.equal(h.run("state.jobs.find(j=>j.id==='first').result.reply"),original);
  assert.deepEqual(h.plain('state.project.script'),short);
});

test('after a stopped video, only the new copy receives the full text, even past the chat context threshold',async()=>{
  const full=original+'\n阿岚：'+('先看看那份核销单。'.repeat(220))+'\n老周：明天限量五十份。';
  assert.ok(full.length>2000);
  const h=open([{...source,has_original_drama:true,result:{reply:full}},compressed,job('video',{status:'cancelled',kind:'video'})]);
  const before=h.plain('state.project');
  h.serverProjects.set('current',before);
  h.setTransport(async(path,options,normal)=>{
    if(path==='/projects/current/happywan-b'){
      const copy=project('copy',{script:short});h.serverProjects.set('copy',copy);return {project:copy};
    }
    return normal(path,options);
  });
  await h.click(h.canvas.querySelector(selector));
  assert.equal(h.posts('/projects/current/happywan-b').length,1);
  const {kind,project_id,options}=h.posts('/jobs')[0].data;
  assert.equal(kind,'script');assert.equal(project_id,'copy');assert.equal(options.original_drama_job_id,undefined);
  assert.equal(options.original_drama_text,full);assert.deepEqual(h.serverProjects.get('current'),before);
});

test('only a full same-project dialogue can be adopted and a stale button cannot be submitted',async()=>{
  const h=open(),button=h.canvas.querySelector(selector);
  h.run('state.project.revision++');
  await assert.rejects(h.click(button),/重新选择/);
  assert.equal(h.requests.filter(r=>r.method==='POST').length,0);
  for(const changed of [{has_original_drama:false},{project_id:'other'},{result:{stale:true,reply:original}},
    {result:{reply:'场景：餐馆。\n时间：下午。\n道具：收据。\n老周：算算看。'}}]){
    const f=open([{...source,...changed},compressed]);
    assert.equal(f.chat.querySelector(selector),null);assert.equal(f.canvas.querySelector(selector),null);
  }
  const busy=open([source,compressed,job('video',{kind:'video'})]);
  const locked=busy.canvas.querySelector(selector);assert.ok(locked.disabled);await busy.click(locked);
  assert.equal(busy.posts('/jobs').length,0);
});

function planned(){
  const scenes=Array.from({length:50},(_,i)=>({
    id:'shot_'+i,actor_id:i%2?'owner':'lan',text:'小票上的第'+(i+1)+'笔。',duration:i%2?4:5,
    direction:{source:'llm',setting:'柜台',action:'递上第'+(i+1)+'张小票。'}
  }));
  const parts=Array.from({length:5},(_,i)=>({first_line:1+i*10,last_line:(i+1)*10,duration_seconds:45}));
  const script={title:'打烊以后',body:scenes.map(s=>s.actor_id+'：'+s.text).join('\n'),
    drama_plan:{duration_seconds:225,line_seconds:scenes.map(s=>s.duration),parts}};
  return {scenes,script};
}
test('five parts show the full duration, cost basis, stage directions and restored-original notice',()=>{
  const {script,scenes}=planned();script.original_dialogue_restored=true;
  const h=open([],script,scenes),canvas=h.canvas;
  assert.match(canvas.textContent,/全片约 225 秒 · 5 段 · 50 个镜头/);
  assert.match(canvas.textContent,/按镜头生成并计费.*自动合成一条视频/);
  assert.match(canvas.textContent,/已保留原版对白.*分镜由系统自动编排/);
  assert.equal(canvas.querySelectorAll('.drama-part').length,5);
  assert.match(canvas.textContent,/第 5 段镜头 41–50/);
  assert.match(canvas.textContent,/递上第50张小票。/);
  assert.doesNotMatch(canvas.textContent,/约 30 秒/);
  assert.match(h.node('#creativeWorkEyebrow').textContent,/约 225 秒/);
  assert.doesNotMatch(h.run('dialogueBudgetMarkup()'),/精简台词|超过当前目标/);
  assert.doesNotMatch(h.run('state.project.script.body'),/递上/);
});

test('full drama generation queues every scene once in order and registers a single final export',async()=>{
  const {script,scenes}=planned(),h=open([],script,scenes);
  h.setTransport((path,options,normal)=>path==='/projects/current/simple-prepare'?{project:h.plain('state.project')}:normal(path,options));
  await h.click(h.canvas.querySelector('[data-action="simple-video"]'));
  assert.equal(h.posts('/jobs').length,1);
  const {kind,options}=h.posts('/jobs')[0].data;
  assert.equal(kind,'video');assert.equal(options.generation_scope,'scenes');
  assert.deepEqual(options.scene_ids,scenes.map(s=>s.id));
  assert.equal(h.run('state.simpleExportJobs.size'),1);
});

test('refreshing the same tab resumes only the planned local merge, never the paid requests',async()=>{
  const {script,scenes}=planned(),pending=job('video',{kind:'video',status:'running'}),h=open([pending],script,scenes);
  const store=new Map();
  h.box.window.sessionStorage={setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k),getItem:k=>store.get(k)};
  h.run('queueSimpleExport(state.jobs[0]);state.simpleExportJobs.clear()');
  assert.deepEqual([...store.values()],['current']);
  h.serverProjects.set('current',h.plain('state.project'));
  await h.run("boot('current')");
  assert.equal(h.run('state.simpleExportJobs.size'),1);
  h.run(`state.jobs[0].status='completed';state.jobs[0].result={output_revision:4};
    state.assets=state.project.scenes.map(s=>({id:s.id,kind:'video',url:'/media/'+s.id+'.mp4'}));
    state.project.clips=state.project.scenes.map((s,i)=>({id:'clip_'+i,scene_id:s.id,asset_id:s.id,start:5*i,duration:5,track:'video',enabled:true}));
    refreshState=async()=>{};globalThis.calls=[];
    startBrowserExport=async options=>calls.push(options);`);
  assert.equal(h.run('dramaDuration()'),250,'the assembled timeline replaces the estimate');
  await h.run('Promise.all([maybeSimpleAutoExport(),maybeSimpleAutoExport()])');
  assert.equal(h.run('calls.length'),1);assert.equal(h.run('calls[0].engine'),'frame');
  assert.equal(store.size,0);assert.equal(h.posts('/jobs').length,0);
});

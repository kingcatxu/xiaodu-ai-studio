import assert from 'node:assert/strict';
import test from 'node:test';
import {harness,job,project} from './creative-ui-harness.mjs';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudAPI} from '../worker/api.js';
import {CloudProviders} from '../worker/providers.js';

const action='[data-action="plain-rewrite"]';
function open(jobs=[]){
  const h=harness({jobs,reducedMotion:true});
  h.run('renderEditor()');
  h.button=()=>h.node('#simpleResultContent').querySelector(action);
  h.box.button=h.button();
  h.click=()=>h.run('handleAction(button.dataset.action,button)');
  return h;
}

test('plain speech is visible by default, with no paid actions on open, preview or cancel',async()=>{
  const h=open();
  assert.equal(h.button().textContent,'改成大白话');
  const first=h.click();
  assert.equal(h.node('#confirmDialog').open,true);
  assert.match(h.node('#confirmText').textContent,/原稿、对话和成片都保留.*按实际用量计费.*不会生成视频/);
  await h.click();
  assert.equal(h.requests.length,0);
  h.run('resolveConfirm(false)');
  await first;
  h.run("state.view='home';state.homeDirectorMode='single';renderEditor()");
  assert.match(h.node('#studioOverview').textContent,/大白话/);
  h.box.card=h.node('#pageContent').querySelector('.creative-skill[data-kind="口播"]');
  await h.run("handleAction('chat-fill',card)");
  assert.match(h.run('state.homeDraft'),/大白话.*衣柜/);
  assert.doesNotMatch(h.run('state.homeDraft'),/财税|老板|委托/);
  assert.match(h.run("homeProjectData(state.homeDraft,'demo').settings.business_goal"),/一听就懂/);
  assert.match(h.run("homeProjectData('服务介绍','demo','','服务介绍').settings.business_goal"),/客户咨询/);
  assert.equal(h.requests.length,0);
});

test('the action excludes incomplete scripts and older cuts, and checks unsent input and revision again on confirm',async()=>{
  const h=open();
  const accepted=h.click();
  h.run('state.project.revision++;resolveConfirm(true)');
  await assert.rejects(accepted,/已更新/);
  h.run('state.project.revision--;state.chatDrafts.current="先别替我发送"');
  await assert.rejects(h.click(),/输入框/);
  assert.equal(h.run('state.chatDrafts.current'),'先别替我发送');
  h.run('state.chatDrafts.current="";state.dirty=true');
  await assert.rejects(h.click(),/保存/);
  h.run('state.dirty=false;state.chatTargets.current={type:"scene",id:"shot"}');
  await assert.rejects(h.click(),/选中的素材/);
  h.run('delete state.chatTargets.current;state.project.settings.script_needs_rewrite=true;refreshChatFragments()');
  assert.equal(h.button(),null);
  assert.equal(h.requests.length,0);
  assert.equal(open([job('failed',{kind:'script',status:'failed',live_preview:{body:'这稿没写完。'}})]).button(),null);
  assert.equal(open([job('old',{kind:'render',status:'completed',result:{video_url:'/media/old.mp4',output_revision:3}})]).button(),null);
  assert.equal(open([job('working')]).button().disabled,true);
});

test('everyday explanations use ordinary voiceover while selected knowledge mode and policy topics retain source checks',()=>{
  const h=harness();
  for(const [message,kind,expected] of [
    ['科普视频，为什么一开冰箱门眼镜就起雾','','business_story'],
    ['知识讲解，雨后为什么会有彩虹？','','business_story'],
    ['生活科普，毛衣怎么起静电了？','','business_story'],
    ['不要财税知识讲解，科普一下为什么玻璃杯会出汗。','','business_story'],
    ['科普视频，为什么一开冰箱门眼镜就起雾','知识讲解','knowledge_explainer'],
    ['科普一下小规模纳税人怎么开票','','knowledge_explainer'],
    ['先来一集财税知识讲解','','knowledge_explainer'],
    ['知识科普，深圳公积金提取新政策','','knowledge_explainer'],
    ['法律科普，劳动合同怎么签？','','knowledge_explainer']
  ]){
    Object.assign(h.box,{message,kind});
    const p=h.plain("homeProjectData(message,'demo','',kind)");
    assert.equal(p.format,'口播',message);
    assert.equal(p.settings.content_type,expected,message);
    assert.equal(p.settings.production_brief,message);
  }
  assert.deepEqual(h.requests,[]);
});

const brief='“千里接单”的建筑公司之谜 #税务普法短剧。三家公司注册在深圳，业务在外地，开票额接近五百万，开票 IP 相同。税务代理拆分业务，用空壳公司虚开发票。稽查发现资金回流，移送公安机关，139 家下游企业立案检查。';
const variants=[
  ['普法短剧','短剧',{production_brief:brief},{case_drama:{roles:{taxGu:'稽查员',accountantChen:'税务代理'}}},x=>x.previous.body],
  ['双人喜剧','短剧',{comedy_mode:'duo'},{},x=>x.previous_script],
  ['生活短剧','短剧',{production_brief:'妈妈和女儿搬家时发现了旧相册。'},{body:'妈妈：我小时候就住这儿。\n女儿：这树还在吗？'},x=>x.original_script.body],
  ['实用图文','口播',{content_type:'practical_guide',practical_mode:'guide'},{practical:{steps:[{say:'先找回单。'}]}},x=>x.original.body],
  ['普通口播','口播',{content_type:'knowledge_explainer'},{},x=>x.original_script.body]
];
for(const [name,format,settings,script,readOriginal] of variants){
  test(name+' sends one script job on a copy, carrying the original all the way to the writer',async t=>{
    const env=await createLocalEnv({memory:true});t.after(()=>env.DB.close());
    await CloudDB.ensureSeed(env);
    const api=async(path,{method='GET',data}={})=>{
      const res=await CloudAPI.handle(new Request('https://studio.example/api'+path,{method,
        headers:{'content-type':'application/json'},body:JSON.stringify(data)}),env,{});
      const result=await res.json();
      assert(res.ok,JSON.stringify(result).slice(0,200));
      return result;
    };
    await api('/settings',{method:'PATCH',data:{llm:{api_key:'test-only',model:'local-test'}}});
    const source=project();
    source.format=format;
    Object.assign(source.settings,{content_type:'business_story',production_brief:'这笔钱收到了吗？'},settings);
    Object.assign(source.script,script);
    const original=await CloudDB.put(env,'projects',source);
    const chat=await CloudDB.put(env,'jobs',job('prior',{status:'completed',options:{user_message:'这一句先留着。'},result:{reply:'已经记下。'}}));
    const output=await CloudDB.put(env,'jobs',job('finished',{kind:'render',status:'completed',result:{video_url:'/media/keep.mp4',output_revision:4}}));
    let payload;
    t.mock.method(CloudProviders,'chatJSON',async(_config,_system,request)=>{
      payload=request;
      throw new Error('End test at the local model boundary');
    });
    const h=open([chat,output]);
    h.setTransport(api);
    h.box.original=structuredClone(original);
    h.run('state.project=original;refreshChatFragments()');
    h.box.button=h.button();
    assert.ok(h.box.button.closest('.creative-video-footer'));
    const accepted=h.click();
    assert.equal(h.requests.length,0);
    h.run('resolveConfirm(true)');
    await accepted;
    assert.equal(h.posts('/projects/current/happywan-b').length,1);
    assert.equal(h.posts('/jobs').length,1);
    const {project_id,kind,options}=h.posts('/jobs')[0].data;
    assert.notEqual(project_id,source.id);
    assert.equal(kind,'script');
    assert.equal(options.format,format);
    assert.equal(options.content_type,source.settings.content_type);
    assert.equal(options.adaptive_polish,false);
    assert.match(options.user_message,/改成大白话/);
    assert.equal(options.user_message,options.revision_note);
    assert.equal(h.run('state.chatResultView'),'script');
    assert.equal(payload,undefined);
    let task=h.plain('currentJobs()[0]');
    for(let i=0;i<6&&!payload&&['queued','running'].includes(task.status);i++)
      task=await api('/jobs/'+task.id+'/advance',{method:'POST'});
    assert(payload,task.error);
    assert.equal(readOriginal(payload),original.script.body);
    assert.match(payload.revision||payload.request||payload.revision_note,/改成大白话/);
    if(script.practical)assert.deepEqual(payload.original.steps,script.practical.steps);
    if(script.case_drama)assert.equal(payload.case_material,brief);
    assert.deepEqual(await CloudDB.get(env,'projects',source.id),original);
    assert.deepEqual(await CloudDB.get(env,'jobs',chat.id),chat);
    assert.deepEqual(await CloudDB.get(env,'jobs',output.id),output);
  });
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {harness,deferred,reached} from './creative-ui-harness.mjs';

function studio(){
  const ui=harness({reducedMotion:true}),el=ui.node;
  const config={
    llm:{base_url:'https://ark.cn-beijing.volces.com/api/v3',model:'first',api_key_configured:true},
    tts:{base_url:'https://voice.cn-beijing.volces.com',model:'speech',api_key_configured:true},
    happywan:{base_url:'',model:'happywan-prime',api_key_configured:false},
    discoveries:{llm:{models:[{id:'first'},{id:'second'}]}},
    capabilities:{llm:{configured:true},tts:{configured:true},happywan:{configured:false}}
  };
  ui.box.config=structuredClone(config);
  ui.run('state.settings=config;state.capabilities=config.capabilities;renderSettingsPage();initEvents()');
  const form=el('#settingsForm');
  for(const provider of ['llm','tts','happywan'])el('#modelSelect_'+provider).value=config[provider].model;
  Object.defineProperty(form,'entries',{get:()=>form.querySelectorAll('input, select')
    .filter(field=>field.hasAttribute('name')&&!field.disabled&&(field.getAttribute('type')!=='checkbox'||field.checked))
    .map(field=>[field.getAttribute('name'),field.value])});
  const edit=(selector,value)=>{
    const field=el(selector);
    field.value=value;
    ui.events.get('input')({target:field});
    return field;
  };
  const save=()=>ui.run("saveSettingsForm(document.querySelector('#settingsForm'),true,{discover:false})");
  return {ui,form,el,edit,config,save};
}

test('搜索模型时回车只定位到选择框，中文组词期间不拦截',()=>{
  const {ui,form,el,edit}=studio();
  const target=edit('[data-model-search="llm"]','不存在');
  assert.match(el('#searchResult_llm').textContent,/没找到/);
  let prevented=0;
  const e={target,key:'Enter',preventDefault(){prevented++;}};
  form.onkeydown({...e,isComposing:true});
  assert.equal(prevented,0);
  form.onkeydown(e);
  assert.equal(prevented,1);
  edit('[data-model-search="llm"]','second');
  assert.match(el('#searchResult_llm').textContent,/1 个模型/);
  assert.equal(ui.run('state.pageDirty'),false);
  assert.equal(ui.requests.length,0);
});

test('整页保存只发修改项，不把其他服务的旧配置写回',async()=>{
  const {ui,el,edit,config,save}=studio();
  await save();
  assert.equal(ui.requests.length,0);
  edit('#modelSelect_llm','second');
  assert.equal(el('[data-service-badge="llm"]').textContent,'待保存');
  assert.match(el('#settingsChanges').textContent,/1 项/);
  ui.setTransport(async(path,options)=>{
    assert.equal(path,'/settings');
    assert.deepEqual(Object.keys(options.data),['llm']);
    return {...config,llm:{...config.llm,model:'second'},tts:{...config.tts,model:'new-speech'}};
  });
  await save();
  assert.equal(ui.requests.length,1);
  assert.equal(el('#providerModel_tts').textContent,'new-speech');
  assert.equal(el('#settingsChanges').hidden,true);
  assert.equal(ui.run('state.pageDirty'),false);
});

test('撤销单项先询问，保留其他项未保存的修改',async()=>{
  const {ui,el,edit}=studio();
  edit('#manualModel_llm','first-draft');
  edit('#providerUrl_tts','https://openspeech.bytedance.com');
  const btn=el('[data-restore-provider="llm"]');
  assert.equal(btn.hidden,false);
  ui.run('confirmAction=async()=>false');
  await btn.onclick();
  assert.equal(el('#manualModel_llm').value,'first-draft');
  ui.run('confirmAction=async()=>true');
  await btn.onclick();
  assert.equal(btn.hidden,true);
  assert.equal(el('#manualModel_llm').value,'');
  assert.equal(el('#providerUrl_tts').value,'https://openspeech.bytedance.com');
  assert.equal(ui.run('state.pageDirty'),true);
  assert.equal(ui.requests.length,0);
});

test('更新或切换空间后旧验证和旧目录不覆盖当前设置',async()=>{
  for(const check of ["verifyProvider('llm')","discoverProvider('llm',{save:true})"]){
    const {ui,config}=studio();
    const pending=deferred();
    ui.setTransport(async()=>pending.promise);
    const work=ui.run(check);
    await reached(()=>ui.requests.length===1);
    assert.notEqual(ui.requests[0].method,'PATCH');
    ui.run("state.dataEpoch=37;state.settings={...config,llm:{...config.llm,model:'fresh'}}");
    pending.resolve({ok:true,level:'generation',settings:config,models:[{id:'old'}]});
    await work;
    assert.equal(ui.run('state.settings.llm.model'),'fresh');
    assert.equal(ui.run('state.providerDiscovery.llm||state.providerVerification.llm'),undefined);
    assert.equal(ui.run('state.providerBusy.size'),0);
  }
});

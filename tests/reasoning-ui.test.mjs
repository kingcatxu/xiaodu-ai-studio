import test from 'node:test';
import assert from 'node:assert/strict';
import {harness, deferred, reached} from './creative-ui-harness.mjs';
import {CloudReasoning} from '../worker/reasoning.js';

const recommended={topics:'high',script:'high',rewrite:'high',storyboard:'high',performance:'high',review:'high',chat:'medium',edit:'low'};
const ark='https://ark.cn-beijing.volces.com/api/v3';
const seed='doubao-seed-2-1-pro-260915';
const verified={ok:true,level:'generation'};

function settingsUI(overrides={}){
  const ui=harness(),el=ui.node;
  const config={
    ...ui.box.initial.settings,
    llm:{model:seed,base_url:ark,api_key_configured:true,...overrides},
    verifications:{llm:verified},capabilities:ui.box.initial.capabilities
  };
  ui.box.config=structuredClone(config);
  ui.run('state.settings=config;renderSettingsPage();initEvents()');
  const form=el('#settingsForm');
  // The DOM double needs browser select defaults and successful form controls.
  el('#modelSelect_llm').value=config.llm.model;
  Object.defineProperty(form,'entries',{get:()=>form.querySelectorAll('input, select')
    .filter(field=>field.hasAttribute('name')&&!field.disabled&&(field.getAttribute('type')!=='checkbox'||field.checked))
    .map(field=>[field.getAttribute('name'),field.value])});
  function edit(selector,value){
    const target=el(selector);
    if(typeof value==='boolean')target.checked=value;else target.value=value;
    ui.events.get('input')({target});
  }
  const profiles=()=>Object.fromEntries(form.querySelectorAll('[data-reasoning-task]').map(field=>[field.dataset.reasoningTask,field.value]));
  const reset=()=>ui.events.get('click')({target:el('[data-action="reset-reasoning"]'),preventDefault(){}});
  const save=()=>ui.run("saveSettingsForm(document.querySelector('#settingsForm'),false,{only:'llm',discover:false})");
  return {ui,el,config,form,edit,profiles,reset,save};
}

test('supported Ark models expose eight labelled task controls with clear costs and no claims of tested reasoning',()=>{
  const {ui,el,form,profiles}=settingsUI();
  assert.equal(form.querySelectorAll('.reasoning-settings').length,1);
  assert.equal(el('.reasoning-settings').hidden,false);
  assert.match(el('#reasoningHelp').textContent,/最高档.*时间.*用量.*分镜和表演随剧本档位/);
  assert.doesNotMatch(el('.reasoning-settings').textContent,/已验证|实测/);
  assert.deepEqual(profiles(),recommended);
  assert.deepEqual(profiles(),CloudReasoning.defaults);
  for(const task of Object.keys(recommended)){
    assert.ok(form.querySelector('label[for="reasoning_'+task+'"]'));
    assert.deepEqual(el('#reasoning_'+task).querySelectorAll('option').map(option=>option.value),['high','medium','low','disabled']);
  }
  assert.equal(el('[data-action="reset-reasoning"]').disabled,true);
  assert.equal(ui.run('state.pageDirty'),false);
  assert.equal(ui.requests.length,0);
});

test('switching addresses, models or manual endpoints gates reasoning without losing the active draft',async()=>{
  const {ui,el,config,edit,profiles,save}=settingsUI();
  edit('#reasoning_script','low');
  for(const address of ['http://ark.cn-beijing.volces.com',ark.replace('.com/','.com.other/'),'https://other.example/ark.cn-beijing.volces.com',ark+ '?key=bad','https://ark.cn-other.volces.com']){
    edit('#providerUrl_llm',address);
    assert.equal(el('.reasoning-settings').hidden,true);
    assert.equal(el('#reasoning_script').disabled,true);
    assert.equal(el('.reasoning-switch').hidden,false);
  }
  edit('#providerUrl_llm',ark.replace('beijing','shanghai'));
  for(const model of ['doubao-seed-2-1-pro','DOUBAO-SEED-2-1-LITE','doubao-seed-2-1-turbo','doubao-seed-2-0-code-preview','doubao-seed-2-0-mini-260215','doubao-seed-character']){
    edit('#modelSelect_llm',model);
    assert.equal(el('.reasoning-settings').hidden,false);
  }
  for(const model of ['doubao-seed-2-1-pro-preview','custom-doubao-seed-2-1-pro','ep-manual']){
    edit('#manualModel_llm',model);
    assert.equal(el('.reasoning-settings').hidden,true);
  }
  edit('#modelSelect_llm',seed);
  assert.equal(el('#manualModel_llm').value,'');
  assert.equal(el('#reasoning_script').disabled,false);
  assert.equal(el('.reasoning-switch').hidden,true);
  assert.deepEqual(profiles(),{...recommended,script:'low'});
  edit('#manualModel_llm','ep-manual');
  ui.setTransport(async()=>({...config,llm:{...config.llm,model:'ep-manual'}}));
  await save();
  assert.equal(ui.requests[0].data.llm.model,'ep-manual');
  assert.equal(Object.hasOwn(ui.requests[0].data.llm,'reasoning_profiles'),false);
  assert.equal(el('.reasoning-settings').hidden,true);
  assert.equal(el('.reasoning-switch').hidden,true);
});

test('a reasoning-only change saves a nested profile, preserves the stored key and keeps connection checks separate',async()=>{
  const {ui,el,config,edit,profiles,save}=settingsUI();
  const expected={...recommended,rewrite:'medium',chat:'disabled'};
  edit('#reasoning_rewrite','medium');
  edit('#reasoning_chat','disabled');
  edit('[data-model-search="llm"]','another');
  assert.equal(el('#providerBadge_llm').textContent,'待保存');
  assert.equal(ui.run('state.pageDirty'),true);
  assert.equal(el('#keyState_llm').textContent,'已保存');
  const checkpoint=deferred();
  ui.setTransport(async()=>checkpoint.promise);
  const pending=save();
  await reached(()=>ui.requests.length===1);
  assert.deepEqual(ui.requests[0],{path:'/settings',method:'PATCH',data:{llm:{base_url:ark,model:seed,api_key:'',reasoning_profiles:expected}}});
  assert.equal(el('#reasoning_rewrite').disabled,true);
  assert.equal(el('[data-action="reset-reasoning"]').disabled,true);
  checkpoint.resolve({...config,llm:{...config.llm,reasoning_profiles:expected}});
  await pending;
  assert.equal(el('#reasoning_rewrite').disabled,false);
  assert.equal(el('#providerBadge_llm').textContent,'已验证');
  assert.equal(el('.reasoning-state').textContent,'自定义');
  assert.equal(ui.run('state.pageDirty'),false);
  ui.run('renderSettingsPage()');
  assert.deepEqual(profiles(),expected);
});

test('reset restores recommendations locally, tracks unsaved state and retains drafts on failed save',async()=>{
  const {ui,el,edit,profiles,reset,save}=settingsUI({reasoning_profiles:{script:'disabled',edit:'high'}});
  assert.deepEqual(profiles(),{...recommended,script:'disabled',edit:'high'});
  await reset();
  assert.deepEqual(profiles(),recommended);
  assert.equal(el('.reasoning-state').textContent,'待保存');
  assert.equal(ui.requests.length,0);
  assert.equal(ui.run('state.pageDirty'),true);
  edit('#providerKey_llm','draft-key');
  ui.setTransport(async()=>{throw new Error('保存失败');});
  await assert.rejects(save(),/保存失败/);
  assert.deepEqual(ui.requests[0].data.llm.reasoning_profiles,recommended);
  assert.equal(el('#providerKey_llm').value,'draft-key');
  assert.deepEqual(profiles(),recommended);
  edit('#providerKey_llm','');
  edit('#reasoning_script','disabled');
  edit('#reasoning_edit','high');
  assert.equal(ui.run('state.pageDirty'),false);
});

test('verification saves the current model profile first and leaves other pending service edits intact',async()=>{
  const {ui,el,config,edit,profiles}=settingsUI({model:'other'});
  assert.equal(el('.reasoning-settings').hidden,true);
  edit('#providerUrl_tts','https://example.test');
  edit('#manualModel_llm',seed);
  edit('#reasoning_performance','medium');
  const expected={...recommended,performance:'medium'};
  const saved={...config,llm:{...config.llm,model:seed,reasoning_profiles:expected}};
  ui.setTransport(async path=>path==='/settings'?saved:{...verified,settings:saved});
  await ui.run("verifyProvider('llm')");
  assert.deepEqual(ui.requests.map(request=>request.path),['/settings','/settings/test']);
  assert.deepEqual(ui.requests[0].data.llm.reasoning_profiles,expected);
  assert.equal(ui.requests[0].data.tts,undefined);
  assert.deepEqual(ui.requests[1].data,{provider:'llm'});
  assert.deepEqual(profiles(),expected);
  assert.equal(el('#providerBadge_tts').textContent,'待保存');
  assert.equal(ui.run('state.pageDirty'),true);
});

test('discarding a change or clearing a key never overwrites an unchanged profile',async()=>{
  const {ui,el,config,edit,profiles,reset}=settingsUI();
  edit('#reasoning_topics','low');
  await reset();
  assert.equal(ui.run('state.pageDirty'),false);
  assert.deepEqual(profiles(),recommended);
  edit('#providerKey_llm','discard-key');
  edit('#clearKey_llm',true);
  assert.equal(el('#providerKey_llm').value,'');
  ui.setTransport(async()=>({...config,llm:{...config.llm,api_key_configured:false}}));
  await ui.run("saveSettingsForm(document.querySelector('#settingsForm'),true,{discover:false})");
  assert.deepEqual(ui.requests[0].data.llm,{model:seed,base_url:ark,api_key_clear:true});
  assert.equal(el('#providerBadge_llm').textContent,'待配置');
  assert.deepEqual(profiles(),recommended);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {harness,deferred,reached} from './creative-ui-harness.mjs';
import {CloudProviders} from '../worker/providers.js';

const llm='doubao-seed-2-1-pro-260915';
const verified={ok:true,level:'generation',message:'实际生成已验证'};
const directory={authenticated:true,provider:{name:'火山方舟'},models:[
  {id:llm,name:'doubao-seed-2-1-pro',task_type:['text_generation','visual_question_answering']},
  {id:'model_b',name:'另一模型'}
]};
function providerUI({configured=true}={}){
  const ui=harness();
  const config={
    llm:{base_url:'https://ark.cn-beijing.volces.com/api/v3',model:llm,api_key_configured:configured},
    tts:{base_url:'https://voice.cn-beijing.volces.com',model:'voice-v2',api_key_configured:true},
    happywan:{base_url:'',model:'happywan-prime',api_key_configured:false},
    discoveries:configured?{llm:directory}:{},verifications:configured?{llm:verified}:{},
    capabilities:{llm:{configured},tts:{configured:true},happywan:{configured:false}}
  };
  ui.box.config=structuredClone(config);
  ui.run('state.settings=config;state.capabilities=config.capabilities;renderSettingsPage();initEvents()');
  const el=ui.node;
  const form=el('#settingsForm');
  // Reproduce browser select defaults and successful form controls in the shared DOM double.
  for(const provider of ['llm','tts','happywan'])el('#modelSelect_'+provider).value=config[provider].model;
  Object.defineProperty(form,'entries',{get:()=>form.querySelectorAll('input, select')
    .filter(field=>field.hasAttribute('name')&&!field.disabled&&(field.getAttribute('type')!=='checkbox'||field.checked))
    .map(field=>[field.getAttribute('name'),field.value])});
  const edit=(selector,value)=>{
    const field=el(selector);
    if(typeof value==='boolean')field.checked=value;else field.value=value;
    ui.events.get('input')({target:field});
  };
  const label=key=>el('#providerBadge_'+key).textContent;
  return {ui,form,el,edit,label,config};
}

test('HappyWan settings extract only the validated workspace origin from pasted service paths',async()=>{
  const root='https://ws-demotest12345.cn-beijing.maas.aliyuncs.com';
  for(const address of ['ws-demotest12345',root+'/compatible-mode/v1',root+'/api/v1/services/aigc/video-generation/video-synthesis',root.slice(8)]){
    const {ui,el,edit,config}=providerUI();
    edit('#providerUrl_happywan',address);
    edit('#providerKey_happywan','demo-value');
    ui.setTransport(async(path,options)=>{
      assert.equal(path,'/settings');
      const provider=options.data.happywan;
      assert.equal(provider.base_url,root);
      assert.equal(CloudProviders.normalizeHappyWanBase(provider.base_url),root);
      return {...config,happywan:{...config.happywan,base_url:root,api_key_configured:true}};
    });
    await ui.run("saveSettingsForm(document.querySelector('#settingsForm'),false,{only:'happywan',discover:false})");
    assert.equal(el('#providerUrl_happywan').value,'ws-demotest12345');
    assert.equal(el('#providerKey_happywan').value,'');
    edit('#providerUrl_happywan','ws-demotest12345');
    assert.equal(ui.run('state.pageDirty'),false);
  }
});

test('HappyWan shows saved Beijing workspace IDs directly and preserves other regions',()=>{
  const {ui,el}=providerUI();
  const abroad='https://ws-demo.ap-southeast-1.maas.aliyuncs.com';
  ui.box.remoteRegion=abroad;
  ui.run("state.settings.happywan.base_url=remoteRegion;refreshProviderUI('happywan')");
  assert.equal(el('#providerUrl_happywan').value,abroad);
  ui.run("state.settings.happywan.base_url='https://ws-demo.cn-beijing.maas.aliyuncs.com';renderSettingsPage()");
  assert.equal(el('#providerUrl_happywan').value,'ws-demo');
});

test('invalid workspace address stays editable with an inline error and no server request',async()=>{
  const {ui,el,edit}=providerUI();
  const root='llm-demo.cn-beijing.maas.aliyuncs.com';
  edit('#providerKey_happywan','demo-value');
  for(const bad of ['',root+'.example.org','https://name@'+root,'http://'+root,root+':8080',root+'/api?key=draft',root+'/#draft','https://dashscope.aliyuncs.com']){
    edit('#providerUrl_happywan',bad);
    await assert.rejects(ui.run("saveSettingsForm(document.querySelector('#settingsForm'),false,{only:'happywan',discover:false})"),/业务空间/);
    assert.equal(el('#workspaceUrlError').hidden,false);
    assert.equal(el('#providerKey_happywan').value,'demo-value');
    assert.equal(ui.requests.length,0);
  }
  edit('#providerUrl_happywan',root);
  assert.equal(el('#workspaceUrlError').hidden,true);
});

test('first model verification synchronizes the saved key, catalog, and verified badge without printing the key or raw metadata',async()=>{
  const {ui,el,edit,label,form,config}=providerUI({configured:false});
  assert.equal(label('llm'),'待配置');
  edit('#providerKey_llm','fake-private-value');
  assert.equal(label('llm'),'待保存');
  const saved={...config,llm:{...config.llm,api_key_configured:true},capabilities:{...config.capabilities,llm:{configured:true}}};
  const checkpoint=deferred();
  ui.setTransport(async(path,options)=>{
    if(path==='/settings'){
      assert.deepEqual(Object.keys(options.data),['llm']);
      assert.equal(options.data.llm.api_key,'fake-private-value');
      return saved;
    }
    assert.equal(path,'/settings/test');
    return checkpoint.promise;
  });
  const work=ui.run("verifyProvider('llm')");
  await reached(()=>ui.requests.length===2);
  assert.equal(el('#providerKey_llm').value,'');
  assert.equal(el('#keyState_llm').textContent,'已保存');
  assert.match(el('#providerKey_llm').placeholder,/留空保留/);
  assert.equal(label('llm'),'连接中…');
  assert.equal(el('#providerKey_llm').disabled,true);
  await ui.run("verifyProvider('llm')");
  assert.equal(ui.requests.length,2);
  checkpoint.resolve({...verified,settings:{...saved,discoveries:{llm:directory},verifications:{llm:verified}}});
  await work;
  assert.equal(label('llm'),'已验证');
  assert.equal(el('#clearKeyLabel_llm').hidden,false);
  assert.equal(el('#providerKey_llm').disabled,false);
  assert.equal(ui.run('state.pageDirty'),false);
  assert.equal(el('#providerName_llm').textContent,'火山方舟');
  assert.doesNotMatch(form.innerHTML,/未保存|fake-private-value|text_generation|visual_question_answering|服务目录未提供/);
  assert.doesNotMatch(el('#modelSelect_llm').textContent,/doubao-seed-2-1-pro · doubao-seed-2-1-pro/);
});

test('draft credentials and model changes invalidate only their own badge and do not discard edits in other sections',async()=>{
  const {ui,el,edit,label,config}=providerUI();
  assert.equal(label('llm'),'已验证');
  edit('#providerKey_llm','pending-replacement');
  assert.equal(label('llm'),'待保存');
  assert.equal(el('#keyState_llm').textContent,'待替换');
  edit('#providerKey_llm','');
  assert.equal(label('llm'),'已验证');
  edit('#providerUrl_tts','https://openspeech.bytedance.com');
  edit('#modelSelect_llm','model_b');
  assert.equal(label('llm'),'待保存');
  assert.equal(label('tts'),'待保存');
  ui.setTransport(async(path,options)=>{
    assert.equal(path,'/settings');assert.equal(options.data.llm.model,'model_b');
    assert.equal(options.data.tts,undefined);
    return {...config,llm:{...config.llm,model:'model_b'},verifications:{}};
  });
  await ui.run("saveSettingsForm(document.querySelector('#settingsForm'),false,{only:'llm',discover:false})");
  assert.equal(label('llm'),'已配置');
  assert.equal(label('tts'),'待保存');
  assert.equal(ui.run('state.pageDirty'),true);
  assert.equal(el('#providerUrl_tts').value,'https://openspeech.bytedance.com');
  assert.equal(el('#providerModel_llm').textContent,'model_b');
});

test('clearing a saved key requires an explicit save and never sends the draft key',async()=>{
  const {ui,el,edit,label,config}=providerUI();
  edit('#providerKey_llm','discard-this');
  edit('#clearKey_llm',true);
  assert.equal(el('#keyState_llm').textContent,'待清除');
  assert.equal(el('#providerKey_llm').value,'');
  assert.equal(el('#providerKey_llm').disabled,true);
  assert.equal(el('[data-action="test-provider"][data-id="llm"]').disabled,true);
  ui.setTransport(async(path,options)=>{
    assert.equal(path,'/settings');
    assert.equal(options.data.llm.api_key_clear,true);
    assert(!Object.hasOwn(options.data.llm,'api_key'));
    return {...config,llm:{...config.llm,api_key_configured:false},verifications:{},discoveries:{}};
  });
  await ui.run("saveSettingsForm(document.querySelector('#settingsForm'),true,{discover:false})");
  assert.equal(label('llm'),'待配置');
  assert.equal(el('#providerKey_llm').disabled,false);
  assert.equal(el('#keyState_llm').textContent,'待填写');
  assert.equal(el('#clearKeyLabel_llm').hidden,true);
  assert.equal(el('#clearKey_llm').checked,false);
});

test('manual endpoint wins on save, search is non-destructive and a failed save keeps the draft',async()=>{
  const {ui,el,edit,label}=providerUI();
  edit('[data-model-search="llm"]','another');
  assert.equal(ui.run('state.pageDirty'),false);
  assert.match(el('#modelSelect_llm').textContent,/当前选择/);
  edit('#manualModel_llm','ep-manual');
  edit('#providerKey_llm','private-draft');
  ui.setTransport(async()=>{throw new Error('未能保存');});
  await assert.rejects(ui.run("saveSettingsForm(document.querySelector('#settingsForm'),false,{only:'llm',discover:false})"),/未能保存/);
  assert.equal(ui.requests[0].data.llm.model,'ep-manual');
  assert.equal(ui.run('state.pageDirty'),true);
  assert.equal(el('#providerKey_llm').value,'private-draft');
  assert.equal(el('#manualModel_llm').value,'ep-manual');
  assert.equal(label('llm'),'待保存');
  assert.equal(el('#saveModelSettings').disabled,false);
});

test('rejected credentials do not overwrite a previous valid verification when edits are discarded',async()=>{
  const {ui,el,edit,label}=providerUI();
  edit('#providerKey_llm','invalid key');
  ui.setTransport(async()=>{throw new Error('密钥格式错误');});
  await ui.run("verifyProvider('llm')");
  assert.equal(ui.requests.length,1);
  assert.equal(ui.requests[0].method,'PATCH');
  assert.equal(label('llm'),'待保存');
  assert.equal(el('#providerKey_llm').value,'invalid key');
  edit('#providerKey_llm','');
  assert.equal(label('llm'),'已验证');
  assert.equal(ui.run('state.pageDirty'),false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {harness,deferred,reached} from './creative-ui-harness.mjs';
import {CloudSeries} from '../worker/series.js';
import {CloudMarket} from '../worker/market.js';
import {CloudCreative} from '../worker/creative.js';

const market=CloudMarket.catalog();
const start=(draft='',data=market)=>{
  const h=harness();
  Object.assign(h.box,{catalog:CloudSeries.catalog,cast:CloudSeries.characters,draft});
  h.run("state.view='home';state.series_catalog=catalog;state.actors=cast;state.homeDraft=draft;state.homeReferences=['kept'];$('#simpleChatInput').value=draft;initEvents()");
  h.setTransport((path,options,normal)=>path==='/market-examples'?data:normal(path,options));
  h.open=()=>h.run("openSeriesDialog('home')");
  h.form=()=>h.node('#seriesForm');
  h.select=(id,value)=>{
    const target=h.node(id);
    target.value=value;
    return h.events.get('change')({target});
  };
  h.pickMode=mode=>{
    const form=h.form(),control=form.querySelector('[name="directorMode"][value="'+mode+'"]');
    h.events.get(form.key+':change')({target:control});
  };
  h.submit=values=>{
    const form=h.form();
    form.entries=Object.entries({directorMode:form.dataset.director,series:form.querySelector('#seriesChoice').value,...values});
    h.box.submitting=form;
    return h.run('handleSubmit(submitting)');
  };
  h.samples=()=>h.events.get(h.form().key+':click')({target:h.form().querySelector('[data-pick-series]')});
  h.work=()=>h.plain("homeProjectData(state.homeDraft,'req')");
  return h;
};

test('new episodes default to drama; plain requests, format choices and explicit exclusions survive project creation',()=>{
  const h=start();
  const cases=[
    ['先写一集','','短剧','business_story'],
    ['小都查账','','短剧','business_story'],
    ['不要口播，写个短剧','','短剧','business_story'],
    ['写个短剧，不要口播','','短剧','business_story'],
    ['先做一集，别拍成口播','','短剧','business_story'],
    ['先做一集讲店里的事','情景剧','情景剧','business_story'],
    ['写小故事','短剧','小故事','business_story'],
    ['写个漫剧','','漫剧','business_story'],
    ['讲清这笔生意','口播','口播','business_story'],
    ['不要短剧，改成口播','短剧','口播','business_story'],
    ['先来一集财税知识讲解','','口播','knowledge_explainer'],
    ['给我做一条服务介绍','','口播','brand_intro'],
    ['我们能提供哪些帮助','服务介绍','口播','brand_intro']
  ];
  for(const [message,kind,format,type] of cases){
    Object.assign(h.box,{message,kind});
    const p=h.plain("homeProjectData(message,'req','',kind)");
    assert.equal(p.format,format,message);
    assert.equal(p.settings.content_type,type,message);
    assert.equal(p.settings.director_mode,'auto');
    assert.equal(p.settings.production_brief,message);
  }
  assert.equal(h.plain("homeProjectData('帮我写口播','req','partners')").format,'口播');
  assert.equal(h.plain("homeProjectData('写第一集','req','partners')").settings.director_mode,'series');
  assert.equal(h.plain("homeProjectData('写第一集','req','','','__proto__')").settings.director_mode,'auto');
  assert.deepEqual(h.requests,[]);
});

test('six native modes change the actual brief while cancelling, selecting, or discussing never creates or charges a project',async()=>{
  const h=start('老板请子都帮忙对账，先写一集');
  await h.open();
  assert.equal(h.node('#dialogTitle').textContent,'短剧创作中心');
  assert.equal(h.form().querySelectorAll('[type="radio"][name="directorMode"]').length,6);
  assert.equal(h.form().querySelector('[value="auto"]').checked,true);
  assert.equal(h.node('#seriesChoice').disabled,true);
  h.pickMode('series');
  assert.equal(h.node('#seriesChoice').required,true);
  await assert.rejects(h.submit(),/选择系列/);
  await h.select('#seriesChoice','trade');
  await h.run('closeDialog(true)');
  assert.equal(h.run('state.homeSeriesId'),'');
  assert.equal(h.run('state.homeDirectorMode'),'');
  for(const mode of ['single','trend','leads','auto']){
    await h.open();
    h.pickMode(mode);
    assert.equal(h.node('#seriesChoice').disabled,true);
    await h.submit();
    const project=h.work();
    assert.equal(project.format,'短剧');
    assert.equal(project.settings.director_mode,mode);
    assert.equal(project.settings.series,undefined);
    assert.equal(project.settings.production_brief,'老板请子都帮忙对账，先写一集');
    assert.deepEqual(h.plain('state.homeReferences'),['kept']);
    assert.equal(CloudMarket.plan(project).mode,mode);
  }
  assert.equal(h.requests.length,0);
});

test('switching away from a continuation cannot create a sequel accidentally',async()=>{
  const h=start('把上面的想法写好');
  await h.open();
  h.pickMode('series');
  await h.select('#seriesSource','current');
  await h.select('#seriesChoice','risk');
  assert.equal(h.form().dataset.projectId,'current');
  h.pickMode('single');
  assert.equal(h.form().dataset.projectId,'');
  assert.equal(h.node('#seriesSource').disabled,true);
  await h.submit();
  assert.equal(h.work().settings.director_mode,'single');
  assert.equal(h.work().settings.series,undefined);
  assert.equal(h.requests.length,0);
});

test('the reference mode opens the original sample browser and keeps an optional series and the exact user draft',async()=>{
  const h=start('  原文不改\n保留开场');
  await h.open();
  h.pickMode('reference');
  await h.select('#seriesChoice','loss');
  await h.submit();
  assert.equal(h.run('state.dialogView'),'market-examples');
  assert.equal(h.run('state.homeSeriesId'),'loss');
  assert.equal(h.run('state.homeDraft'),'  原文不改\n保留开场');
  assert.equal(h.work().settings.director_mode,'reference');
  assert.deepEqual(h.requests,[{method:'GET',path:'/market-examples'}]);
});

test('an explicit pick for every series stays linked to the episode, its prefilled brief and local writing guide',async()=>{
  for(const s of CloudSeries.catalog){
    const h=start('我需要老板来找子都办件事。');
    await h.open();
    h.pickMode('series');
    await h.select('#seriesChoice',s.id);
    assert.equal(h.requests.length,0);
    h.samples();
    await reached(()=>h.form()._picks?.size);
    const panel=h.form().querySelector('.director-pick-list');
    const pick=market.series_picks[s.id][1];
    const selected=market.examples.find(row=>row.id===pick);
    assert.equal(panel.querySelectorAll('article').length,3);
    assert.ok(panel.textContent.includes(selected.title));
    assert.ok(panel.querySelector('[value="'+pick+'"]'));
    h.samples();
    assert.equal(panel.hidden,true);
    h.samples();
    assert.equal(panel.hidden,false);
    await h.submit({directorSeries:pick});
    const p=h.work(),message=p.settings.production_brief;
    assert.equal(p.settings.series.id,s.id);
    assert.equal(p.settings.director_mode,'reference');
    assert.equal(p.format,'短剧');
    assert.ok(message.startsWith('我需要老板来找子都办件事。\n\n'));
    assert.ok(message.endsWith('参考样本 '+pick));
    assert.equal(h.node('#simpleChatInput').value,message);
    assert.equal(CloudMarket.plan(p).selected_id,pick);
    const request=CloudCreative.request(p,{user_message:message},{series_context:CloudSeries.context(p)});
    assert.ok(request.task.includes(selected.pattern));
    assert.ok(!request.task.includes(pick));
    assert.deepEqual(h.requests,[{method:'GET',path:'/market-examples'}]);
  }
});

test('all sample briefs from the shared picker keep the exact technique without routing to a presenter',()=>{
  const h=start();
  for(const row of market.examples){
    h.box.row=row;
    const p=h.plain("homeProjectData(marketIdeaText('',row.id,row.use),'req','','短剧','reference')");
    assert.equal(p.format,'短剧',row.id);
    assert.equal(CloudMarket.plan(p).selected_id,row.id);
    assert.ok(CloudCreative.request(p,{user_message:p.settings.production_brief}).task.includes(row.pattern),row.id);
  }
  assert.equal(h.requests.length,0);
});

test('recommendations are local to the current choice and cannot overwrite a draft, forge a selection or accept stale responses',async()=>{
  const wait=deferred(),h=start('刚写的开场',wait.promise);
  await h.open();
  h.pickMode('series');
  await h.select('#seriesChoice','risk');
  h.samples();
  await h.select('#seriesChoice','trade');
  wait.resolve(market);
  await new Promise(done=>setImmediate(done));
  assert.equal(h.form()._picks,null);
  h.samples();
  await reached(()=>h.form()._picks?.size);
  await assert.rejects(h.submit({directorSeries:market.series_picks.partners[0]}),/选样已变化/);
  const selected={directorSeries:market.series_picks.trade[0]};
  h.run("state.homeDraft='出现了新要求'");
  await assert.rejects(h.submit(selected),/选样已变化/);
  assert.equal(h.run('state.homeDraft'),'出现了新要求');
  assert.equal(h.requests.filter(req=>req.method!=='GET').length,0);
});

test('a recommendation outage leaves the series and independent draft usable without an automatic retry',async()=>{
  const h=start('接着写',null);
  await h.open();
  h.pickMode('series');
  await h.select('#seriesChoice','family');
  h.samples();
  await reached(()=>h.form().querySelector('[data-pick-series]').textContent==='重新读取');
  await h.submit();
  assert.equal(h.work().settings.series.id,'family');
  assert.equal(h.requests.length,1);
  assert.equal(h.run('state.homeDraft'),'接着写');
});

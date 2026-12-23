import assert from 'node:assert/strict';
import test from 'node:test';
import {harness,project,deferred,reached} from './creative-ui-harness.mjs';
import {CloudSeries} from '../worker/series.js';
import {CloudGuestCast} from '../worker/guest-cast.js';

const catalog=[
  {id:'case',title:'小都查账',premise:'每周一出现的退款',engine:'跟着票据找线索',cast:['xiaodu','marketLuo'],examples:['第一笔退款是谁处理的？'],season:['小票','账本']},
  {id:'dual',title:'同一件事，两种结局',premise:'一笔大订单',dual:true,cast:['xiaodu'],examples:[]}
];
const cast=[
  {id:'xiaodu',name:'小都',role:'顾问',relationship:'每周到餐馆核账',portrait_url:'/media/x.png'},
  {id:'marketLuo',name:'罗科长',role:'市场监管',aliases:['工商局'],relationship:'解答店铺登记问题 <script>',portrait_url:'/media/m.png'}
];
const meta={id:'case',episode:1,parent_id:null,facts:'收到了退款通知',threads:'周一店里没人'};
function studio({view='create',linked=false}={}){
  const h=harness();
  h.box.catalog=catalog;h.box.cast=cast;
  h.run(`state.view='${view}';state.series_catalog=catalog;state.actors=cast;initEvents()`);
  if(linked){
    h.box.info=meta;
    h.run('Object.assign(state.project.settings,{series:info,series_version:2});state.projects[0]=state.project;');
    h.serverProjects.set('current',h.plain('state.project'));
  }
  h.setTransport(async(path,options,normal)=>{
    if(path==='/inspiration'){
      const series_id=options.data.series_id;
      return {items:[{id:'a',series_id:series_id||'case',kind:'短剧',title:'意外账单',note:'来自小店的意外',message:'核对账单'},
        {id:'b',series_id:series_id||'dual',kind:'情景剧',title:'合同',message:'新到的合同'}]};
    }
    if(path==='/projects'&&options.method==='POST'){
      const draft=project('new',options.data);
      h.serverProjects.set('new',draft);return draft;
    }
    if(path==='/projects/current'&&options.method==='PATCH'){
      const p=h.serverProjects.get('current'),saved={...p,settings:{...p.settings,...options.data.settings,series_version:(p.settings.series_version||0)+1}};
      h.serverProjects.set('current',saved);return saved;
    }
    return normal(path,options);
  });
  return h;
}
function change(h,field,value){
  const node=h.node(field);node.value=value;
  return h.events.get('change')({target:node});
}
async function open(h,mode,id=''){
  h.box.target={dataset:{id}};
  await h.run(`handleAction('series-${mode}',target)`);
  return h.node('#seriesForm');
}
async function submit(h,values={}){
  const form=h.node('#seriesForm');
  form.entries=Object.entries(values);h.box.form=form;
  return h.run('handleSubmit(form)');
}
async function generateInspiration(h){
  h.box.generate=h.node('#homeInspirationFeed').querySelector('[data-action="inspiration-refresh"]');
  assert.ok(h.box.generate&&!h.box.generate.disabled);
  await h.run('handleAction(generate.dataset.action,generate)');
}

test('selecting a series, industry or content type before the first click does not call the model',async()=>{
  const h=studio({view:'home'});
  h.run("state.industry_catalog=[{id:'logistics',name:'物流运输'}];renderEditor();renderEditor()");
  await change(h,'#inspirationSeries','dual');
  await change(h,'#inspirationIndustry','logistics');
  const feed=h.node('#homeInspirationFeed');
  assert.equal(h.posts('/inspiration').length,0);
  assert.match(feed.textContent,/生成灵感/);
  assert.doesNotMatch(feed.textContent,/小都正在生成新灵感/);
  await generateInspiration(h);
  assert.deepEqual(h.posts('/inspiration').map(req=>req.data),[{avoid:[],series_id:'dual',industry_id:'logistics'}]);
  for(const id of ['guide','answer','tutorial','duo','']){
    h.box.mode=id;
    await h.run("handleSimpleAction('practical-switch',{dataset:{id:mode}})");
    h.run('renderEditor()');
    assert.equal(h.posts('/inspiration').length,1);
    assert.equal(h.node('#homeInspirationFeed').querySelectorAll('[data-inspiration]').length,0);
    assert.doesNotMatch(h.node('#homeInspirationFeed').textContent,/小都正在生成新灵感/);
  }
});

test('industry and series compose in memory, with one call only on regeneration',async()=>{
  const h=studio({view:'home'});
  h.run("state.industry_catalog=[{id:'logistics',name:'物流运输'}];renderEditor()");
  const cards=()=>h.node('#homeInspirationFeed').querySelectorAll('[data-inspiration]');
  assert.equal(cards().length,0);
  assert.equal(h.posts('/inspiration').length,0);
  await generateInspiration(h);
  assert.equal(cards().length,2);
  await change(h,'#inspirationSeries','dual');
  await change(h,'#inspirationIndustry','logistics');
  assert.equal(cards().length,0);
  assert.equal(h.posts('/inspiration').length,1);
  await generateInspiration(h);
  assert.deepEqual(h.posts('/inspiration')[1].data,{avoid:['意外账单','合同'],series_id:'dual',industry_id:'logistics'});
  assert.equal(cards().length,2);
  await change(h,'#inspirationIndustry','');
  assert.equal(cards().length,0);
  await change(h,'#inspirationIndustry','logistics');
  assert.equal(cards().length,2);
  assert.equal(h.posts('/inspiration').length,2);
  h.run("state.homeInspiration.items.forEach(item=>item.industry='物流运输')");
  await change(h,'#inspirationIndustry','');
  await generateInspiration(h);
  assert.deepEqual(h.posts('/inspiration')[2].data.previous_industries,['物流运输']);
  h.run('discardHomeInspiration()');
  assert.equal(h.run('state.inspirationIndustryId'),'');
  assert.equal(h.run('state.homeInspiration.items.length'),0);
});

test('series filtering is local until explicit regeneration; choosing an idea carries the exact format into one new project',async()=>{
  const h=studio({view:'home'});
  const storage=[],original=h.box.localStorage.setItem;
  h.box.localStorage.setItem=(key,value)=>{storage.push([key,value]);original(key,value);};
  h.run('renderEditor()');
  assert.equal(h.posts('/inspiration').length,0);
  await generateInspiration(h);
  assert.equal(h.node('#homeInspirationFeed').querySelectorAll('[data-inspiration]').length,2);
  assert.equal(h.posts('/inspiration').length,1);
  assert.deepEqual(h.posts('/inspiration')[0].data,{avoid:[]});
  await change(h,'#inspirationSeries','dual');
  const feed=h.node('#homeInspirationFeed');
  assert.equal(feed.querySelectorAll('[data-inspiration]').length,1);
  assert.match(feed.textContent,/新到的合同|合同/);
  assert.match(feed.textContent,/生成本系列/);
  assert.equal(h.posts('/inspiration').length,1);
  await generateInspiration(h);
  assert.deepEqual(h.posts('/inspiration')[1].data,{avoid:['意外账单','合同'],series_id:'dual'});
  h.box.card=feed.querySelector('[data-inspiration="b"]');
  await h.run("handleSimpleAction('chat-fill',card)");
  assert.match(h.node('#seriesHomeControl').textContent,/同一件事，两种结局/);
  assert.equal(h.run('state.homeDraft'),'新到的合同');
  assert.equal(h.posts('/jobs').length,0);
  await h.run('sendHomeMessage()');
  assert.equal(h.posts('/projects')[0].data.format,'情景剧');
  assert.deepEqual(h.posts('/projects')[0].data.settings.series,{id:'dual',episode:1,parent_id:null,facts:'',threads:''});
  assert.equal(h.posts('/jobs').length,1);
  assert.equal(h.run('state.homeSeriesId'),'');
  assert.deepEqual(h.plain('state.homeInspiration.items'),[]);
  assert(!JSON.stringify(storage).includes('意外账单'));
});

test('independent creation remains available, catalogue previews include relationships, seasons and parallel endings',async()=>{
  const h=studio({view:'home'}),form=await open(h,'home');
  assert.equal(form.dataset.mode,'home');
  await change(h,'#seriesChoice','case');
  const preview=h.node('#seriesPreview');
  assert.match(preview.textContent,/推荐搭档/);
  assert.match(preview.textContent,/罗科长/);
  assert.match(preview.textContent,/第一季故事线/);
  assert.match(preview.textContent,/第一笔退款/);
  assert.equal(preview.querySelector('script'),null);
  await change(h,'#seriesChoice','dual');
  assert.match(preview.textContent,/选择甲.*选择乙/s);
  await submit(h,{series:'dual'});
  assert.equal(h.run('state.homeSeriesId'),'dual');
  assert.equal(h.run("homeProjectData('做一集','1').format"),'短剧');
  await open(h,'home');
  await submit(h,{series:''});
  assert.equal(h.run("homeProjectData('聊聊想法','2').settings.series"),undefined);
  assert.equal(h.requests.length,0);
});

test('current and older scripts can store facts and unresolved threads with a separate version guard',async()=>{
  const h=studio();
  h.run('renderEditor()');
  assert.match(h.node('#seriesWorkActions').textContent,/系列设定.*续写下一集/s);
  await open(h,'edit','current');
  await change(h,'#seriesChoice','case');
  assert.equal(h.node('#seriesFacts').hidden,false);
  await submit(h,{series:'case',facts:'  收到了退款通知  ',threads:'周一店里没人'});
  const update=h.requests.find(r=>r.method==='PATCH');
  assert.deepEqual(update.data,{expected_revision:4,expected_series_version:0,settings:{series:meta}});
  assert.match(h.node('#seriesWorkActions').textContent,/小都查账 · 第 1 集/);
  assert.equal(h.run('state.project.revision'),4);
  h.run("state.view='works';renderWorksPage()");
  assert.match(h.node('#projectGrid').textContent,/小都查账 · 第 1 集/);
  await open(h,'edit','current');
  await submit(h,{series:''});
  assert.deepEqual(h.requests.filter(r=>r.method==='PATCH').at(-1).data,{expected_revision:4,expected_series_version:1,settings:{series:null}});
  assert.equal(h.posts('/jobs').length,0);
});

test('continuation only opens a fresh draft once, with parent context isolated and a stable request on retry',async()=>{
  const h=studio({linked:true});
  const before=h.plain('state.project'),gate=deferred();
  let attempts=0;
  h.setTransport(async(path,options,normal)=>{
    if(path==='/projects/current/next-episode'){
      if(!attempts++)throw new Error('断开连接');
      await gate.promise;
      const p=project('next',{script:{body:'',title:''},series_memory:[{episode:1,title:before.name,recap:'小店退款',facts:meta.facts,threads:meta.threads,cast:['xiaodu']}],
        settings:{...before.settings,series:{id:'case',episode:2,parent_id:'current',facts:'',threads:''}}});
      h.serverProjects.set('next',p);return p;
    }
    if(path.startsWith('/bootstrap'))return {...await normal(path,options),actors:cast,series_catalog:catalog};
    return normal(path,options);
  });
  await open(h,'next','current');
  assert.equal(h.node('#seriesChoice').disabled,true);
  await assert.rejects(submit(h),/断开连接/);
  const saving=submit(h,{series:'dual'});
  await reached(()=>h.posts('/projects/current/next-episode').length===2);
  await assert.rejects(submit(h),/作品状态/);
  gate.resolve();await saving;
  const calls=h.posts('/projects/current/next-episode');
  assert.equal(calls.length,2);
  assert.equal(calls[0].data.request_id,calls[1].data.request_id);
  assert.equal(calls[1].data.series_id,'case');
  assert.equal(calls[1].data.expected_series_version,2);
  assert.equal(h.run('state.project.id'),'next');
  assert.equal(h.posts('/jobs').length,0);
  assert.deepEqual(h.serverProjects.get('current'),before);
  const canvas=h.node('#simpleResultContent');
  assert.match(canvas.textContent,/前情回顾/);
  assert.match(canvas.textContent,/周一店里没人/);
  assert.match(canvas.textContent,/接着上集写/);
  assert.match(canvas.textContent,/小都查账 · 第 2 集/);
});

test('home continuation takes its source from the selected work, stale forms and busy projects cannot submit',async()=>{
  const h=studio({view:'home',linked:true});
  const form=await open(h,'home');
  await change(h,'#seriesSource','current');
  assert.equal(h.node('#seriesChoice').disabled,true);
  assert.equal(form.dataset.projectId,'current');
  await change(h,'#seriesSource','other');
  assert.equal(h.node('#seriesChoice').disabled,false);
  await assert.rejects(submit(h),/选择系列/);
  h.run('state.dataEpoch++');
  await assert.rejects(submit(h,{series:'dual'}),/作品状态/);
  h.run("state.jobs=[{id:'running',status:'queued',project_id:'current'}]");
  await assert.rejects(open(h,'next','current'),/先结束当前操作/);
  assert.equal(h.requests.length,0);
});

test('actor library searches the office aliases and exposes the character relationship',async()=>{
  const h=studio();
  h.run("state.view='actors';state.actorSearch='工商局';renderActorsPage()");
  const grid=h.node('#pageContent');
  assert.equal(grid.querySelectorAll('.actor-card').length,1);
  assert.match(grid.textContent,/罗科长/);
  h.box.button=grid.querySelector('[data-action="acting-actor"]');
  await h.run("handleAction('acting-actor',button)");
  assert.match(h.node('#dialogBody').textContent,/人物关系/);
  assert.match(h.node('#dialogBody').textContent,/解答店铺登记/);
  assert.equal(h.node('#dialogBody').querySelector('script'),null);
});

test('all seven recurring professional characters are accessible as a group and by familiar office names',async()=>{
  const h=studio();
  h.box.guests=CloudGuestCast.actors.map(a=>({...a,aliases:CloudGuestCast.aliases(a.id)}));
  h.run("state.actors=[cast[0],...guests];state.view='actors';renderActorsPage()");
  const grid=h.node('#pageContent');
  assert.match(grid.textContent,/政务与法律 · 7/);
  await h.run("handleAction('actor-group',{dataset:{id:'service'}})");
  assert.equal(grid.querySelectorAll('.actor-card').length,7);
  const roles={税务局:'顾老师',工商局:'罗科长',公安:'沈警官',城管:'高队长',律师:'林律师',劳动局:'秦老师',人社局:'苏老师'};
  for(const [word,name] of Object.entries(roles)){
    h.box.word=word;
    h.run('state.actorSearch=word;renderActorsPage()');
    assert(grid.querySelectorAll('.actor-card h3').some(heading=>heading.textContent===name));
  }
});

test('live catalogue presents all series and partners, including the ten-episode season',async()=>{
  const h=studio({view:'home'});
  h.box.catalog=CloudSeries.catalog;
  h.box.people=CloudSeries.characters;
  h.run('state.series_catalog=catalog;state.actors=people');
  const form=await open(h,'home');
  assert.equal(form.querySelectorAll('#seriesChoice option').length,14);
  assert.equal(form.querySelectorAll('#seriesChoice optgroup').length,6);
  for(const s of CloudSeries.catalog){
    await change(h,'#seriesChoice',s.id);
    assert.equal(h.node('#seriesPreview').querySelectorAll('.series-team li').length,s.cast.length);
    assert(h.node('#seriesPreview').textContent.includes(s.premise));
    if(s.id==='partners')assert.equal(h.node('#seriesPreview').querySelectorAll('ol li').length,10);
  }
  assert.equal(h.requests.length,0);
});

test('fork continuation requires a branch, keeps the chosen thread on edit and distinguishes retries',async()=>{
  const h=studio();
  h.box.catalog=CloudSeries.catalog;
  h.run("state.series_catalog=catalog;state.project.settings.series={id:'fork',episode:1,parent_id:null,facts:'',threads:''};state.projects[0]=state.project");
  h.setTransport(async(path,options,normal)=>{
    if(path.endsWith('/next-episode'))throw new Error('网络断开');
    if(path==='/projects/current'&&options.method==='PATCH'){
      const result=h.plain('state.project');Object.assign(result.settings,options.data.settings);return result;
    }
    return normal(path,options);
  });
  await open(h,'next','current');
  assert.equal(h.node('#seriesBranch').disabled,false);
  await assert.rejects(submit(h),/结局甲或结局乙/);
  await assert.rejects(submit(h,{branch:'A'}),/网络断开/);
  await assert.rejects(submit(h,{branch:'B'}),/网络断开/);
  const requests=h.posts('/projects/current/next-episode');
  assert.deepEqual(requests.map(r=>r.data.branch),['A','B']);
  assert.notEqual(requests[0].data.request_id,requests[1].data.request_id);
  await h.run('closeDialog(true)');
  h.run("state.project.settings.series={id:'fork',episode:2,parent_id:'other',branch:'B',facts:'',threads:''}");
  assert.match(h.run('continuationIntro(state.project)'),/上一集结局乙/);
  await open(h,'edit','current');
  assert.equal(h.node('#seriesChoice').disabled,true);
  assert.equal(h.node('#seriesBranch').disabled,true);
  await submit(h,{threads:'明天货款能到账吗？'});
  assert.equal(h.requests.at(-1).data.settings.series.branch,'B');
  assert.equal(h.posts('/jobs').length,0);
});

test('editing an existing parent keeps linked series identity; unrelated autosaves never echo episode notes',async()=>{
  const h=studio({linked:true});
  h.run("state.projects[1].settings.series={id:'case',episode:2,parent_id:'current'}");
  await open(h,'edit','current');
  assert.equal(h.node('#seriesChoice').disabled,true);
  assert.match(h.node('#seriesNote').textContent,/已有续集/);
  await submit(h,{series:'dual',threads:'周一'});
  assert.equal(h.requests.at(-1).data.settings.series.id,'case');
  await h.run("state.project.name='新片名';state.dirty=true;saveNow()");
  assert(!('series' in h.requests.at(-1).data.settings));
  assert(!('series_version' in h.requests.at(-1).data.settings));
});

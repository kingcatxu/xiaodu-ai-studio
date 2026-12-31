import test from 'node:test';
import assert from 'node:assert/strict';
import {harness,project,job,deferred} from './creative-ui-harness.mjs';

test('复拍成片在作品库和成片页可见，旧稿、其他空间素材和重复视频不会冒充当前成片',()=>{
  const h=harness(),p=project('film',{revision:1,script:{body:'明明考了九十五分',replay:{source:{id:'7724990645533756723'}}}});
  const asset=(id,name,date,extra={})=>({id:'asset_'+id,reference_project_id:p.id,kind:'video',name,
    created_at:'2026-12-13T0'+date+':00:00Z',url:'/media/uploads/asset_'+id+'.mp4',...extra});
  h.box.data={project:p,projects:[p],assets:[asset(1,'配音版',1),asset(2,'人物演绎版',2,{reference_revision:1}),
    asset(3,'其他项目',3,{reference_project_id:'elsewhere'}),asset(4,'普通上传',4,{reference_project_id:null}),
    asset(5,'错误路径',5,{url:'/media/uploads/asset_2.mp4'})],jobs:[]};
  h.run('Object.assign(state,data)');
  const row=()=>h.run('studioShelfEntries()[0]');
  assert.equal(row().label,'有成片');
  assert.equal(row().download,h.box.data.assets[1].url);
  assert.match(row().search,/人物演绎版/);
  assert.match(row().search,/7724990645533756723/);
  assert.equal(h.run('currentOutputs().length'),2);
  assert.equal(h.run('currentOutput().kind'),'reference');
  assert.equal(h.run('latestRender()'),null);
  assert.match(h.run('chatResultMarkup()'),/data-player-key="final" src="\/media\/uploads\/asset_2.mp4"/);
  h.run("state.previewJobId='asset_1'");
  assert.equal(h.run('currentOutput().result.video_url'),h.box.data.assets[0].url);
  assert.equal(h.run('state.jobs.length'),0);
  h.run('state.project.revision=2');
  assert.equal(row().label,'有旧版');
  assert.equal(row().download,'');
  h.run("state.jobs.push({kind:'render',status:'completed',project_id:'film',result:{video_url:state.assets[1].url,output_revision:2}})");
  assert.equal(h.run('currentOutputs().length'),2);
  assert.equal(row().label,'有成片');
  h.run("state.deletedProjectIds.add('film')");
  assert.equal(row(),undefined);
});

function shelf(){
  const h=harness({reducedMotion:true});
  const active=project('current',{revision:7,name:'春天种花',script:{body:'小桃：<img src=x>带回家的花，怎么养？'},
    settings:{cast_actor_ids:['mei']},updated_at:'2026-12-09T08:02:00Z',pinned_at:'2026-12-12T04:00:00Z'});
  const next=project('other',{format:'短剧',name:'最初的片名',conversation_title:'一家烘焙店',
    script:{title:'蛋糕',body:'奶油怎么打发？'},scenes:[{text:'今天几点打烊？',actor_id:'song'}]});
  const rows=[active,next,project('old',{name:'旧片',created_at:'2026-12-10T07:00:00Z',updated_at:'2026-12-10T07:00:00Z'}),
    project('gone',{name:'回收站',deleted_at:'2026-12-11T16:00:00Z'}),project('removed',{name:'已移走'})];
  h.serverProjects.clear();
  for(const p of rows)h.serverProjects.set(p.id,p);
  h.box.shelfRecords={projects:rows,project:active,actors:[{id:'mei',name:'阿梅'},{id:'song',name:'老宋'}],
    jobs:[
      job('final1',{project_id:'current',kind:'render',status:'completed',result:{video_url:'/media/final1.mp4',output_revision:7}}),
      job('final2',{project_id:'old',kind:'render',status:'completed',result:{video_url:'/media/old.mp4',output_revision:3}})
    ]};
  h.run("Object.assign(state,shelfRecords);state.view='home';state.deletedProjectIds.add('removed');");
  h.report={project_id:'current',version:1,views:80,inquiries:6,appointments:2,contracts:1,others:[
    {project_id:'other',version:1,views:100,inquiries:2,appointments:1,contracts:0},
    {project_id:'old',version:1,views:0,inquiries:0,appointments:0,contracts:0},
    {project_id:'gone',version:1,views:2000,inquiries:45,appointments:3,contracts:2}]};
  h.setTransport((path,options,normal)=>path.endsWith('/outcomes')?h.report:normal(path,options));
  h.open=()=>h.run('openStudioLibrary()');
  h.list=()=>h.node('#studioProjects');
  h.titles=()=>h.list().querySelectorAll('.studio-title').map(el=>el.textContent);
  h.send=(id,type,target)=>{
    const el=h.node('#studio'+id);
    return h.events.get(el.key+':'+type)({target:target||el});
  };
  h.set=(id,value)=>{
    h.node('#studio'+id).value=value;
    return h.send(id,id==='Search'?'input':'change');
  };
  return h;
}

test('full-text search matches title, script, cast and shots only in the active collection',async()=>{
  const h=shelf();await h.open();
  assert.deepEqual(h.titles(),['春天种花','一家烘焙店','旧片']);
  assert.equal(h.list().querySelector('img'),null);
  assert.match(h.list().innerHTML,/&lt;img/);
  for(const q of ['一家 打烊','最初的片名','老宋','奶油','蛋糕']){
    h.set('Search',q);assert.deepEqual(h.titles(),['一家烘焙店']);
  }
  h.set('Search','阿梅 养');
  assert.deepEqual(h.titles(),['春天种花']);
  assert.match(h.node('#studioSummary').textContent,/75\.00/);
  h.set('Search','已移走');assert.deepEqual(h.titles(),[]);
  assert.equal(h.node('#studioSummary').textContent,'');
  h.send('Clear','click');
  assert.equal(h.titles().length,3);
  assert.equal(h.requests.length,1);assert.equal(h.requests[0].method,'GET');
});

test('sorts by date, reach or inquiries and filters progress and direction without mixing totals',async()=>{
  const h=shelf();await h.open();
  assert.match(h.node('#studioSummary').textContent,/44\.44/);
  h.set('Order','updated');assert.deepEqual(h.titles(),['一家烘焙店','旧片','春天种花']);
  h.set('Order','views');assert.equal(h.titles()[0],'一家烘焙店');
  h.set('Order','inquiries');assert.equal(h.titles()[0],'春天种花');
  h.set('Filter','有分镜');assert.deepEqual(h.titles(),['一家烘焙店']);
  h.set('Mode','口播');assert.deepEqual(h.titles(),[]);
  h.set('Filter','已填复盘');assert.deepEqual(h.titles(),['春天种花','旧片']);
  h.set('Filter','有旧版');assert.deepEqual(h.titles(),['旧片']);
  h.set('Filter','有成片');assert.deepEqual(h.titles(),['春天种花']);
  assert.equal(h.requests.length,1);
});

test('only a current final has a download link and an unreported current video is pending review',async()=>{
  const h=shelf();h.report.views=0;h.report.version=0;
  await h.open();
  assert.deepEqual(h.list().querySelectorAll('a').map(a=>a.getAttribute('href')),['/media/final1.mp4']);
  h.set('Filter','待填复盘');assert.deepEqual(h.titles(),['春天种花']);
  for(const mutation of ['state.dirty=true','state.dirty=false;state.jobs[0].result.stale=true']){
    await h.run('closeDialog(true)');
    h.run(mutation);await h.open();
    assert.equal(h.list().querySelector('a'),null);
  }
});

test('pin/unpin uses the versioned history endpoint and keeps current scope and revision',async()=>{
  const h=shelf();await h.open();
  h.send('Pins','click');assert.deepEqual(h.titles(),['春天种花']);
  await h.send('Projects','click',h.list().querySelector('[data-shelf-pin]'));
  assert.deepEqual(h.titles(),[]);
  assert.deepEqual(h.requests.at(-1),{path:'/projects/current/conversation',method:'PATCH',data:{pinned:false,expected_version:0}});
  h.send('Clear','click');
  await h.send('Projects','click',h.list().querySelector('[data-shelf-pin="current"]'));
  assert.deepEqual(h.requests.at(-1).data,{pinned:true,expected_version:1});
  assert.equal(h.run('state.project.revision'),7);
  assert.equal(h.run('sortedConversations()[0].id'),'current');
});

test('reports are optional and late data cannot change a replacement dialog',async()=>{
  const h=shelf();const gate=deferred();let reads=0;
  h.setTransport(()=>{if(++reads===1)throw new Error('offline');return gate.promise;});
  await h.open();assert.match(h.node('#studioSummary').textContent,/重新读取/);
  assert.equal(h.titles().length,3);
  h.set('Search','蛋糕');
  const pending=h.send('Summary','click',h.node('#studioSummary').querySelector('[data-shelf-retry]'));
  assert.deepEqual(h.titles(),['一家烘焙店']);
  await h.run('closeDialog(true)');
  const html=h.node('#studioSummary').innerHTML;
  gate.resolve(h.report);await pending;
  assert.equal(h.node('#studioSummary').innerHTML,html);
});

test('empty libraries offer a new creation without making any request',async()=>{
  const h=shelf();h.run('state.projects=[]');await h.open();
  assert.match(h.list().innerHTML,/data-action="go-home"/);
  assert.equal(h.requests.length,0);
});

test('selecting the filtered title opens that project in the editor with no paid action',async()=>{
  const h=shelf();await h.open();
  h.set('Search','老宋');
  h.box.target=h.list().querySelector('.studio-title');
  await h.run('handleAction(target.dataset.action,target)');
  assert.equal(h.run('state.dialogView'),null);
  assert.equal(h.run('state.project.id'),'other');
  assert.equal(h.run('state.view'),'create');
  assert.equal(h.requests.some(r=>r.method!=='GET'),false);
});

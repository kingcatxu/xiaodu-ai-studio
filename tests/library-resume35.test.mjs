import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {harness,project,deferred} from './creative-ui-harness.mjs';

const source=readFileSync(new URL('../web/library-resume.js',import.meta.url),'utf8');
function studio(){
  const h=harness();
  h.box.files=Array.from({length:40},(_,i)=>project('p'+i,{name:'街角 '+i,scenes:[{text:'老地方 '+i}]}));
  h.run("state.view='home';state.current_user={id:'root',enabled:true};state.projects=files;state.project=files[0]");
  h.box.window.sessionStorage=h.box.localStorage;
  h.run(source);
  h.setTransport(()=>({project_id:'p0',others:[]}));
  h.open=(resume=false)=>h.run('openStudioLibrary({resume:'+resume+'})');
  h.close=()=>h.run('closeDialog(true)');
  h.fire=(s,type='click',target=h.node(s))=>h.events.get(h.node(s).key+':'+type)({target});
  h.search=text=>{h.node('#studioSearch').value=text;h.fire('#studioSearch','input');};
  h.available=()=>h.box.window.LibraryResume.available();
  return h;
}

test('shelf restores search and anchors by identity even after a reordering; default remains unfiltered',async()=>{
  const h=studio();await h.open();
  assert.equal(h.available(),false);
  h.search('老地方');
  h.fire('#studioProjects','click',h.node('#studioProjects').querySelector('[data-work-page="2"]'));
  const item=h.node('#studioProjects').querySelector('.shelf-open');
  h.fire('#studioShelf','click',item);await h.close();
  h.box.selected=item.dataset.id;
  h.run("state.projects.find(p=>p.id===selected).pinned_at='2027-01-01T12:00:00Z'");
  await h.open();
  assert.equal(h.node('#studioSearch').value,'');
  assert.equal(h.node('#shelfHistory').hidden,false);
  h.fire('#shelfResume');
  assert.equal(h.node('#studioSearch').value,'老地方');
  assert.match(h.node('#studioProjects').querySelector('.works-pages').textContent,/1 \/ 3/);
  assert.equal(h.box.document.activeElement.dataset.id,item.dataset.id);
  assert.equal(h.box.document.activeElement.closest('.shelf-work').hasAttribute('data-shelf-restored'),true);
  h.fire('#shelfForget');assert.equal(h.available(),false);
  assert.equal(h.node('#studioSearch').value,'老地方');
  assert.deepEqual(h.requests.map(r=>r.method),['GET','GET']);
});

test('the explicit shortcut restores page and order after reports; typing during the read wins',async()=>{
  const h=studio();await h.open();
  h.search('老地方');h.node('#studioOrder').value='views';h.fire('#studioOrder','change');
  h.fire('#studioProjects','click',h.node('#studioProjects').querySelector('[data-work-page="2"]'));
  await h.close();await h.open(true);
  assert.equal(h.node('#studioOrder').value,'views');
  assert.equal(h.node('#studioSearch').value,'老地方');
  assert.match(h.node('#studioProjects').querySelector('.works-pages').textContent,/2 \/ 3/);
  await h.close();
  const report=deferred();h.setTransport(()=>report.promise);
  const loading=h.open(true);h.search('别的关键词');report.resolve({project_id:'p0',others:[]});await loading;
  assert.equal(h.node('#studioSearch').value,'别的关键词');
  h.fire('#studioClear');assert.equal(h.available(),false);
});

test('records are bounded to the signed-in space and expire, and blocked storage does not break searching',async()=>{
  const h=studio();await h.open();h.search('街角');
  assert.ok(h.available());await h.tick(24*3600*1000+1);assert.ok(!h.available());
  h.search('正文');h.run("state.current_user.id='other'");assert.ok(!h.available());
  h.run("state.current_user.id='root'");assert.ok(!h.available());
  await h.close();
  Object.defineProperty(h.box.window,'sessionStorage',{get(){throw Error('blocked');}});
  await h.open(true);h.search('街角');
  assert.equal(h.node('#studioSearch').value,'街角');
  assert.ok(!h.available());
  await h.close();h.run('state.current_user=null');await h.open();
  assert.equal(h.node('#shelfHistory').hidden,true);
});

test('pause leaves the prior search accessible and forget still works; parked scrolling cannot repopulate it',async()=>{
  const h=studio();await h.open();h.search('街角');
  const body=h.node('#dialogBody');
  const oldScroll=h.events.get(body.key+':scroll');
  await h.close();
  h.box.window.WorkPlaces={paused:()=>true};
  await h.open();h.search('未记录');
  assert.equal(h.node('#shelfHistory').hidden,false);
  h.fire('#shelfResume');
  assert.equal(h.node('#studioSearch').value,'街角');
  h.fire('#shelfForget');assert.equal(h.available(),false);
  h.search('仍未记录');assert.equal(h.available(),false);
  h.box.window.WorkPlaces.paused=()=>false;
  body.scrollTop=500;oldScroll();
  assert.equal(h.available(),false);
  h.search('接着看');assert.ok(h.available());
});

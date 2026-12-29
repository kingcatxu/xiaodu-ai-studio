import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudJobs} from '../worker/jobs.js';
import {CloudAPI} from '../worker/api.js';

const project={id:'main',revision:8};
async function fixture(t,user){
  const directory=await mkdtemp(join(tmpdir(),'xiaodu-shelf-'));
  const env=await createLocalEnv({memory:true,directory});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  if(user)env.XIAODU_USER={id:user,username:user,company:user,role:'user',enabled:true};
  await CloudDB.ensureSeed(env);
  return env;
}
const recent=()=>Array.from({length:100},(_,i)=>({
  id:'text_'+i,project_id:project.id,kind:'script',status:'completed'
}));
function video(id,day,revision=8,stale=false){
  return {id,project_id:project.id,kind:'render',status:'completed',
    completed_at:new Date(Date.UTC(2026,0,day)).toISOString(),
    result:{video_url:'/media/'+id+'.mp4',output_revision:revision,stale}};
}

test('initial task history counts only active projects, keeps running and waiting work and sanitizes it',()=>{
  const head=recent(),base={project_id:project.id,kind:'pipeline',status:'completed'};
  const jobs=[{...base,id:'gone',project_id:'deleted'},{...base,id:'unknown',project_id:'absent'},...head,
    {...base,id:'old'},{...base,id:'running',status:'running',_draft:{title:'private'}},
    {...base,id:'queued',status:'queued'},{...base,id:'waiting',result:{awaiting_browser_render:true,token:'private'}},
    {...base,id:'stale',result:{awaiting_browser_render:true,stale:true}},
    {...base,id:'rendered',result:{awaiting_browser_render:true,final_render_job_id:'done'}},
    {...base,id:'deleted-active',project_id:'deleted',status:'running'}];
  const items=CloudJobs.shelfJobs(jobs,[project,{id:'deleted',deleted_at:'2026-01-02'}]);
  assert.deepEqual(items.map(j=>j.id),[...head.map(j=>j.id),'running','queued','waiting']);
  assert.doesNotMatch(JSON.stringify(items),/private/);
});

test('the shelf retains both a late stale render and the newest matching download, with stable ties',()=>{
  const other={id:'other',revision:2};
  const latest={...video('current',4,'8'),kind:'pipeline',options:{video_engine:'happywan'}};
  latest.result.video_url='/api/videos/current';
  const jobs=[...recent(),video('older',1),video('behind',2,7),video('late',5,8,true),latest,
    video('tie',4),{...video('unsafe',10),result:{video_url:'https://example.org/a',output_revision:8}},
    {...video('partial',9),kind:'video'},{...video('failed',8),status:'failed'},
    {...video('other-old',3,1),project_id:'other'}];
  const result=CloudJobs.shelfJobs(jobs,[project,other]);
  assert.deepEqual(result.slice(100).map(j=>j.id),['late','current','other-old']);
  assert.deepEqual(CloudJobs.shelfJobs([latest,...recent(),video('old',2)],[project]).map(j=>j.id),
    ['current',...recent().slice(0,99).map(j=>j.id)]);
});

test('bootstrap immediately exposes old downloads but the full task endpoint still returns older messages',async t=>{
  const env=await fixture(t);
  const saved=await CloudDB.put(env,'projects',CloudDB.createProject('千里接单'));
  for(const item of [video('original',1,saved.revision),{...recent()[0],id:'archived'},...recent()]){
    const created_at=item.id.startsWith('text_')?'2026-02-01T00:00:00Z':'2026-01-01T00:00:00Z';
    await CloudDB.put(env,'jobs',{...item,project_id:saved.id,created_at});
  }
  async function load(path){
    const res=await CloudAPI.handle(new Request('https://studio.example/api/'+path+'?project_id='+saved.id),env,{});
    assert.equal(res.status,200);
    return res.json();
  }
  const {jobs}=await load('bootstrap');
  assert.equal(jobs.find(j=>j.id==='original')?.result.video_url,'/media/original.mp4');
  assert.equal(jobs.some(j=>j.id==='archived'),false);
  const history=await load('jobs');
  assert.equal(history.length,102);
  assert.equal(history.some(j=>j.id==='archived'),true);
});

test('the outcomes index includes only saved totals for live projects from the bound company database',async t=>{
  const first=await fixture(t,'company-a'),other=await fixture(t,'company-b');
  const totals={version:1,views:100,inquiries:3,appointments:2,contracts:1};
  async function read(env){
    const res=await CloudAPI.handle(new Request('https://studio.example/api/outcomes'),env,{});
    assert.equal(res.status,200);
    assert.equal(res.headers.get('cache-control'),'no-store');
    return res.json();
  }
  assert.deepEqual(await read(first),{reports:[]});
  for(const env of [first,other]){
    await CloudDB.put(env,'projects',{...CloudDB.createProject('同名作品'),id:'same'});
    await CloudDB.put(env,'project_outcomes',{...totals,id:'same',views:env===first?100:500,comment:'not public'});
  }
  await CloudDB.put(first,'projects',CloudDB.createProject('未填复盘'));
  await CloudDB.put(first,'project_outcomes',{...totals,id:'orphan'});
  const gone=await CloudDB.put(first,'projects',CloudDB.createProject('已删除'));
  await CloudDB.put(first,'project_outcomes',{...totals,id:gone.id});
  await CloudDB.setProjectDeleted(first,gone.id,gone.revision,true);
  assert.deepEqual(await read(first),{reports:[{...totals,project_id:'same'}]});
  assert.deepEqual(await read(other),{reports:[{...totals,project_id:'same',views:500}]});
});

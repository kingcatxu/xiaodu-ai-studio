import test from 'node:test';
import assert from 'node:assert/strict';
import {harness,project} from './creative-ui-harness.mjs';

test('a hidden idle tab skips full job polling but queued work and visible tabs still sync',async()=>{
  const h=harness();
  h.box.active=project('film');
  h.run("state.projects=[active];state.project=active;state.jobs=[];document.hidden=true");
  let reads=0;
  h.setTransport((path,options,normal)=>{
    if(path==='/jobs'){reads++;return [];}
    return normal(path,options);
  });
  await h.run('poll()');assert.equal(reads,0);
  await h.run("state.jobs=[{id:'new',status:'queued',project_id:'film'}];poll()");
  assert.equal(reads,1);
  await h.run('document.hidden=false;poll()');assert.equal(reads,2);
});

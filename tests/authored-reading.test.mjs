import test from 'node:test';
import assert from 'node:assert/strict';
import {harness} from './creative-ui-harness.mjs';

function sample(){
  return {mode:'ai',title:'请你再看一回',
    body:'owner：这笔货款，\nowner：我昨天就核过了。\nowner：你再查查。\nxiaodu：看这张签收单。',
    writers_room:{version:1,shot_lines:[1,1,2,3],changes:[
      {line:1,before:'我查过。',after:'这笔货款，我昨天就核过了。'},
      {line:3,before:'核一下。',after:'看这张签收单。'}]},
    story_design:{beats:[{line:1,role:'hook'},{line:4,role:'turn'}]},
    scene_directions:[{line:1,actor_id:'owner',action:'合上账本'},
      {line:2,actor_id:'owner',interaction:'小都没接话'},
      {line:3,actor_id:'owner'},{line:4,actor_id:'xiaodu',action:'摊开签收单'}]};
}
function open(script=sample()){
  const h=harness({reducedMotion:true});
  h.box.script=script;
  h.run("state.actors=[{id:'owner',name:'方总'},{id:'xiaodu',name:'小都'}];state.project.format='短剧';state.project.script=script;state.project.scenes=[]");
  return h;
}
test('read, blind, TXT and Fountain restore authored turns while keeping beats and adopted changes',()=>{
  const script=sample();
  script.hook='开门前。';script.cta='灯灭了。';
  const h=open(script),book=h.plain('screenplayReading(state.project)');
  assert.deepEqual(book.rows.map(x=>x.text),['开门前。','这笔货款，我昨天就核过了。','你再查查。','看这张签收单。','灯灭了。']);
  assert.deepEqual(book.changes.map(x=>x.number),[2,4]);
  assert.deepEqual(book.rows.map(x=>x.act),[1,1,1,2,2]);
  assert.match(book.rows[1].action,/合上账本.*小都没接话/);
  assert.match(book.rows[3].action,/摊开签收单/);
  for(const arg of ["'txt'","'txt',true","'fountain'"]){
    assert.match(h.run('screenplayFile(screenplayReading(state.project),'+arg+').text'),/这笔货款，我昨天就核过了。/);
  }
  assert.deepEqual(h.plain('state.project.script'),script);
});
test('multi-shot preview restores the line but never targets a single shot for it',()=>{
  const h=open();
  h.run("state.project.scenes=simpleScriptLines().map((r,i)=>({id:'s'+i,text:r.text,actor_id:i===3?'xiaodu':'owner'}));renderCreatePage()");
  const el=h.node('#simpleResultContent');
  assert.equal(el.querySelectorAll('.creative-copy-paragraph').length,3);
  assert.match(el.querySelector('.creative-copy-paragraph').textContent,/这笔货款，我昨天就核过了。/);
  assert.equal(el.querySelectorAll('.paragraph-edit')[0].disabled,true);
  assert.equal(el.querySelectorAll('.paragraph-edit')[1].dataset.id,'s2');
  assert.equal(h.run('simpleScriptLines().length'),4);
  assert.match(h.run('simpleScriptMarkup()'),/这笔货款，我昨天就核过了。/);
  assert.equal(h.run("creativeScriptMarkup(script.body,'',null,false).includes('这笔货款，我昨天就核过了。')"),false);
  assert.equal(h.requests.length,0);
});
test('a note on a joined line refers to authored numbers even with a hook and a CTA',()=>{
  const script=sample();
  script.hook='开门前。';script.cta='灯灭了。';
  script.writers_room.table_read=[{line:3,kind:'office',label:'口气',suggestion:'换个说法。'}];
  const h=open(script);
  const [pair]=h.plain('screenplayReading(state.project).exchanges');
  assert.equal(pair.note.line,4);
  assert.equal(pair.reply.text,'看这张签收单。');
  assert.equal(pair.lead.text,'你再查查。');
});
test('a stale, malformed or cross-speaker mapping never causes partial merges',()=>{
  const h=open();
  for(const map of [undefined,'test',[1,1,2],[0,1,2,3],[1,1,3,4],[1,2,1,2],[1,1,2,2],[1,1,2,'3']]){
    h.box.mapping=map;
    assert.equal(h.run('script.writers_room.shot_lines=mapping;screenplayReading(state.project).rows.length'),4);
  }
  h.run("script.writers_room.shot_lines=[1,1,2,3];script.scene_directions[1].actor_id='xiaodu'");
  assert.equal(h.run('screenplayReading(state.project).rows.length'),4);
});

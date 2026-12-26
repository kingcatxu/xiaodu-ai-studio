import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {harness} from './creative-ui-harness.mjs';

function room(){
  const h=harness({reducedMotion:true});
  h.run(readFileSync(new URL('../web/locator.js',import.meta.url),'utf8'));
  h.run(`
    state.actors=[{id:'xiaodu',name:'小都'},{id:'owner',name:'店主'}];
    state.project.script.body='一笔钱到账。\\n钱又转走了！\\n扣掉手续费，还剩多少？';
    state.project.scenes=Array.from({length:24},(_,i)=>({id:'shot_'+(i+1),actor_id:i%2?'xiaodu':'owner',duration:i===14?1.5:3.5,media_stale:i===14,text:i===15?'扣掉手续费，还剩多少？':i===14?'钱又转走了！':'到账'}));
    state.project.scenes[0].text='<img src=x onerror=alert(1)>';
    const locator=window.StudioLocator,rows=locator.entries(state.project);
  `);
  return h;
}
test('本片查找支持镜号、中文序号、时间边界和状态，镜头与台词不串号',()=>{
  const h=room();
  const ids=(term,mode='all')=>h.plain('locator.find(rows,'+JSON.stringify(term)+','+JSON.stringify(mode)+').map(x=>x.type+x.index)');
  for(const s of ['第十五镜','第 15 镜头','#15','第１５镜','００：４９','49秒','00:50.49','待更新'])assert.deepEqual(ids(s),['scenes15'],s);
  assert.deepEqual(ids('00:50.5'),['scenes16']);
  assert.deepEqual(ids('00:48.99'),['scenes14']);
  assert.deepEqual(ids('01:22'),[]);
  assert.deepEqual(ids('第3句'),['script3']);
  assert.deepEqual(ids('第3句','scenes'),[]);
  assert.deepEqual(ids('手续费'),['scenes16','script3']);
  assert.deepEqual(ids('手续费 小都','scenes'),['scenes16']);
  assert.deepEqual(ids('15','scenes'),['scenes15']);
  assert.deepEqual(ids('2','script'),['script2']);
  assert.deepEqual(ids('第0镜'),[]);
});
test('查找显示转义后的用户文字，不执行标记',()=>{
  const html=room().run('locator.label(rows[0])');
  assert.doesNotMatch(html,/<img/);assert.match(html,/&lt;img/);
});
test('切换作品或分镜内容更新时，旧的定位按钮无法带走当前页面',()=>{
  const h=room();
  h.run("state.chatResultView='desk';locator.open(rows[14],'another')");
  assert.equal(h.run("state.chatResultView"),'desk');
  h.run("state.project.scenes[14].text='重写过';locator.open(rows[14],'current')");
  assert.equal(h.run("state.chatResultView"),'desk');
});
test('带未发修改切换镜头先确认，取消后修改对象和文字不动',async()=>{
  const h=room();
  h.run("state.chatTargets.current={type:'scene',id:'shot_15'};state.chatDrafts.current='这里快一点';confirmAction=async()=>false");
  await h.run("handleSimpleAction('creative-target',{dataset:{type:'scene',id:'shot_16'}})");
  assert.equal(h.run('state.chatTargets.current.id'),'shot_15');
  h.run('confirmAction=async()=>true');
  await h.run("handleSimpleAction('creative-target',{dataset:{type:'scene',id:'shot_16'}})");
  assert.equal(h.run('state.chatTargets.current.id'),'shot_16');
  assert.equal(h.run('state.chatDrafts.current'),'这里快一点');
  assert.equal(h.posts('/jobs').length,0);
});

function library(){
  const h=room();
  h.run(`state.versions=Array.from({length:12},(_,index)=>({id:'v'+index,label:'Archive '+index,project_id:'current',project_revision:index+1,automatic:index%2===0,snapshot:{script:{body:'一句台词'+index}}}));
    state.versions.push({id:'outside',project_id:'other',label:'Other'});state.dialogView='creative-versions';
    const trigger={dataset:{projectId:'current',revision:'4'}};`);
  return h;
}
test('版本记录可查第七份以后的稿子，不包含其他作品或空间',()=>{
  const h=library();
  assert.equal(h.run("versionRows(state.project).length"),12);
  assert.equal(h.run("versionRows(state.project,'',true).length"),6);
  assert.deepEqual(h.plain("versionRows(state.project,'archive 台词0').map(v=>v.id)"),['v0']);
  assert.equal(h.run("versionRows(state.project,'OTHER').length"),0);
});
test('取消恢复、切到其他版本或有未发稿时不提交',async()=>{
  const h=library();
  h.run("confirmAction=async()=>false");
  await h.run("restoreWorkVersion('v1',trigger)");
  h.run("confirmAction=async()=>{state.project.revision=5;return true}");
  await h.run("restoreWorkVersion('v1',trigger)");
  h.run("state.project.revision=4;state.chatDrafts.current='要保留'");
  await assert.rejects(h.run("restoreWorkVersion('v1',trigger)"),/没发/);
  assert.equal(h.requests.length,0);
});
test('确认后通过已保存的版本直接恢复，不交给模型',async()=>{
  const h=library();
  h.run("confirmAction=async()=>true;boot=async()=>true");
  h.setTransport(async(path,o)=>{assert.equal(path,'/projects/current/versions/v0/restore');assert.equal(o.data.expected_revision,4);return {id:'current',revision:5};});
  await h.run("restoreWorkVersion('v0',trigger)");
  assert.equal(h.requests.length,1);
  assert.equal(h.posts('/jobs').length,0);
  assert.equal(h.run("state.restoringVersion"),false);
  assert.equal(h.node('#workspaceDialog').inert,false);
});

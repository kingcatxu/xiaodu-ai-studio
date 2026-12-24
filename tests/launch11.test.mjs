import test from 'node:test';
import assert from 'node:assert/strict';
import {harness,job} from './creative-ui-harness.mjs';

function home(options={}){
  const h=harness({reducedMotion:true,...options});
  h.run(`state.view='home';state.current_user={id:'b'.repeat(32),role:'user',company:'雨夜面馆',enabled:true};
    state.actors=[{id:'cook',name:'老板娘'},{id:'rider',name:'小哥'}];
    state.homeDraft='第 3 单，收了 12.50 元。\\n原话是“这份给你”。';
    state.homeReferences=['slip'];renderEditor()`);
  return h;
}

function outline(h){
  h.run('openOutline()');
  const panel=h.node('#outlinePanel'),kind=h.node('#outlineKind');
  // Supply the two browser properties the lightweight DOM double doesn't implement.
  panel.isConnected=true;
  kind.value=kind.querySelector('option[selected]').textContent;
  panel.oninput();
  return {panel,kind,use:h.node('#useOutline'),story:h.node('#outlineStory'),preview:h.node('#outlineOutput')};
}

test('the three openings preview the same facts and ending in everyday speech without submitting',async()=>{
  const h=home(),original=h.run('state.homeDraft');
  const {panel,kind,use,story,preview}=outline(h);
  assert.equal(kind.value,'短剧');
  assert.equal(story.value,original);
  h.node('#outlineWho').value='  骑手和老板娘  ';
  h.node('#outlineEnd').value='让他看见妈妈写的备注';
  for(const [index,hook] of [/最想问/,/先给出意外的结果/,/具体的小事/].entries()){
    const button=panel.querySelector('[data-start="'+index+'"]');
    panel.onclick({target:button});
    assert.equal(button.getAttribute('aria-pressed'),'true');
    assert.equal(panel.querySelectorAll('[aria-pressed=true]').length,1);
    const text=preview.textContent;
    assert.match(text,hook);
    assert.match(text,/短剧.*大白话/);
    assert.match(text,/骑手和老板娘/);
    assert.ok(text.includes(original));
    assert.match(text,/让他看见妈妈写的备注/);
    assert.match(text,/完整台词和分镜/);
    assert.equal(h.run('state.homeDraft'),original);
  }
  const chosen=preview.textContent;
  await use.onclick();
  await h.tick(5000);
  assert.equal(h.run('state.homeDraft'),chosen);
  assert.equal(h.node('#simpleChatInput').value,chosen);
  assert.deepEqual(h.plain('state.homeReferences'),['slip']);
  assert.deepEqual(h.requests,[]);
});

test('empty or oversized drafts stay in the dialog, including when the generated instructions push them over the limit',async()=>{
  const h=home(),original=h.run('state.homeDraft');
  const {story,panel,preview,use}=outline(h);
  for(const text of ['   ','面'.repeat(1999)]){
    story.value=text;panel.oninput();
    assert.equal(use.disabled,true);
    await use.onclick();
    assert.equal(h.run('state.homeDraft'),original);
    assert.equal(h.run('state.dialogView'),'outline');
  }
  assert.ok(preview.textContent.length>2000);
  story.value='面'.repeat(1999-(preview.textContent.length-2000));
  panel.oninput();
  assert.equal(preview.textContent.length,2000);
  assert.equal(use.disabled,false);
  await use.onclick();
  assert.equal(h.run('state.homeDraft.length'),2000);
  assert.deepEqual(h.requests,[]);
});

test('a detached or outdated outline cannot overwrite newer input or a pending submission',async()=>{
  const h=home(),original=h.run('state.homeDraft'),plan=h.run('state.shootPlan');
  const {panel,use}=outline(h);
  panel.isConnected=false;
  await use.onclick();
  assert.equal(h.run('state.homeDraft'),original);
  panel.isConnected=true;
  h.run('state.homeSending=true');
  await use.onclick();
  assert.equal(h.run('state.homeDraft'),original);
  h.run("state.homeSending=false;state.homeDraft='另一版开头'");
  await use.onclick();
  assert.equal(h.run('state.homeDraft'),'另一版开头');
  assert.equal(h.run('state.shootPlan'),plan);
  assert.deepEqual(h.requests,[]);
});

test('an existing choice of format keeps its cast, framing and tone when an outline is applied',async()=>{
  for(const format of ['口播','短剧','小故事','漫剧']){
    const h=home();
    h.box.plan={name:'晚班',cast:format==='口播'?['cook']:['cook','rider'],kind:format,tone:'warm',shape:'square',brief:''};
    await h.run('useShootPlan(plan,true)');
    const {kind,use,preview}=outline(h);
    assert.equal(kind.value,format);
    assert.ok(preview.textContent.includes(format));
    await use.onclick();
    assert.deepEqual(h.plain('currentShoot().cast'),h.box.plan.cast);
    assert.deepEqual(h.plain('[state.homeIdeaKind,currentShoot().shape,currentShoot().tone]'),[format,'square','warm']);
    assert.deepEqual(h.requests,[]);
  }
});

test('changing a two-person drama to a monologue warns and clears the cast without losing the shoot choices',async()=>{
  const h=home();
  await h.run("useShootPlan({name:'雨夜',kind:'短剧',tone:'suspense',shape:'landscape',cast:['cook','rider'],brief:state.homeDraft},false)");
  const {kind,panel,use}=outline(h);
  kind.value='口播';panel.oninput();
  assert.match(h.node('#outlineCount').textContent,/自动选角/);
  await use.onclick();
  assert.deepEqual(h.plain('currentShoot()'),{name:'雨夜',kind:'口播',tone:'suspense',shape:'landscape',cast:[]});
  assert.deepEqual(h.requests,[]);
});

test('a removed actor leaves the draft intact and displays a useful error inside the outline dialog',async()=>{
  const h=home(),original=h.run('state.homeDraft');
  await h.run("useShootPlan({name:'晚班',kind:'短剧',tone:'warm',shape:'portrait',cast:['cook','rider'],brief:state.homeDraft},false)");
  const {use}=outline(h);
  h.run('state.actors.pop()');
  await use.onclick();
  assert.match(h.node('#outlineCount').textContent,/演员.*重新选/);
  assert.equal(h.run('state.dialogView'),'outline');
  assert.equal(h.run('state.homeDraft'),original);
  assert.deepEqual(h.requests,[]);
});

test('switching all four demo reels is local and does not mix the demo actors or media into a company project',async()=>{
  const h=home();
  const before=h.plain('[state.actors,state.projects,state.homeDraft,state.homeReferences]');
  const samples=[];
  h.box.window.XiaoduShotPreview={open:data=>samples.push(data)};
  h.run("state.assets=[{id:'slip',url:'/media/uploads/slip'}]");
  for(let i=0;i<4;i++){
    await h.run("handleSimpleAction('switch-sample',{dataset:{index:'"+i+"'}})");
    await h.run("handleSimpleAction('studio-sample',{dataset:{}})");
    assert.equal(samples[i].assets.length,0);
    assert.equal(samples[i].startIndex,0);
  }
  assert.equal(new Set(samples.map(s=>s.project.name)).size,4);
  const first=samples[0];
  assert.equal(first.project.scenes.length,5);
  assert.equal(first.project.scenes.reduce((total,row)=>total+row.duration,0),22);
  assert.ok(first.project.scenes.every(row=>first.actors.some(actor=>actor.id===row.actor_id)));
  assert.deepEqual(h.plain('[state.actors,state.projects,state.homeDraft,state.homeReferences]'),before);
  assert.deepEqual(h.requests,[]);
});

test('the resume shortcut counts active projects once each and hides removed work',()=>{
  const h=home({jobs:[job('done',{status:'completed'}),job('q',{status:'queued'}),job('run'),job('hidden',{project_id:'other'})]});
  h.run("state.deletedProjectIds.add('other')");
  const nav=h.run('homeNav()');
  assert.match(nav,/接着做<span>1<\/span>/);
  assert.match(nav,/data-id="current"/);
  assert.match(nav,/1 个作品制作中/);
  assert.doesNotMatch(nav,/data-id="other"/);
  assert.deepEqual(h.requests,[]);
});

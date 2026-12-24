import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../web/shooting-sheet.js', import.meta.url), 'utf8');
function browser() {
  let file, clicked, timer, revoked;
  const anchor = {click() { clicked = {url: this.href, name: this.download}; }};
  const window = {};
  vm.runInNewContext(source, {
    window, Blob,
    document: {createElement(tag) { assert.equal(tag, 'a'); return anchor; }},
    URL: {
      createObjectURL(blob) { file = blob; return 'blob:local'; },
      revokeObjectURL(url) { revoked = url; }
    },
    setTimeout(fn, delay) { assert.ok(delay > 0); timer = fn; }
  });
  return async options => {
    window.XiaoduShootingSheet.download(options);
    assert.equal(clicked.url, 'blob:local');
    assert.equal(file.type, 'text/html;charset=utf-8');
    assert.equal(revoked, undefined);
    timer();
    assert.equal(revoked, clicked.url);
    return {name: clicked.name, html: await file.text()};
  };
}

const actors = [{id:'xiaodu', name:'小都'}, {id:'owner', name:'店主'}];
test('exports the actual shots, roles, shared frame, exact dialogue and cumulative milliseconds', async () => {
  const project = {
    width:1080, height:1920, format:'短剧',
    script:{title:'回单上的名字', body:'旧台词', case_drama:{roles:{xiaodu:'检查员', owner:'代理人'}}},
    scenes:[
      {id:'a',duration:59.875,actor_id:'xiaodu',text:'路远有啥稀奇的？\n我问的是，谁干的活？',
        direction:{visible_actor_ids:['xiaodu','owner','owner'], action:'xiaodu 把回单推到桌上。', camera:'推近回单', shot_size:'双人中景', emotion:'疑惑', intensity:2}},
      {id:'b',duration:.125,actor_id:'owner',text:'我没去。', direction:{scene_cut:true, blocking:'靠窗坐着'}},
      {id:'c',duration:3.01,actor_id:'owner',text:'我没去。'},
      {id:'d',duration:2,text:'',direction:{action:'拉远到空房间。'}}
    ],
    clips:[{start:100,duration:888}],
    workflow:{performance_plan:[{scene_id:'b',emotion:'犹豫',intensity:3,action:'把纸对折。'}]}
  };
  const snapshot = structuredClone(project);
  const {name,html} = await browser()({project,actors});
  assert.deepEqual(project,snapshot);
  assert.equal(name,'回单上的名字-拍摄单.html');
  for (const label of ['普法短剧','竖屏','4 个镜头','65.01 秒','00:59.875 – 01:00','01:00 – 01:03.01',
    '01:03.01 – 01:05.01','小都 饰','店主 饰','同框　代理人','检查员 把回单推到桌上。','推近回单','双人中景','疑惑 · 轻微',
    '犹豫 · 清楚可见','靠窗坐着','把纸对折。','换场','无台词','拉远到空房间。',project.scenes[0].text])
    assert.ok(html.includes(label),label);
  assert.equal(html.match(/我没去。/g).length,2);
  assert.equal(html.match(/type="checkbox"/g).length,4);
  assert.doesNotMatch(html,/旧台词|888 秒|xiaodu|owner/);
});

test('a printable HTML file escapes untrusted values and never embeds prompts, assets, configuration or links', async () => {
  const project = {
    id:'project_hidden', settings:{api_key:'internal-token',production_brief:'internal-brief'},
    script:{title:'</title><script>danger()</script>?*', case_drama:{roles:{a:'<img src=x>'}}, notes:'private-notes'},
    scenes:[{id:'scene_hidden',actor_id:'a',duration:3,text:'</p><script>alert(1)</script> 3 < 5 & 6 > 4，500 万。',
      caption:'stale-caption',prompt:'private-prompt',direction:{action:'<video> https://example.test/demo.mp4',setting:'C:\\secret\\file.txt',prompt:'private-prompt'}}]
  };
  const {name,html} = await browser()({project,actors:[{id:'a',name:'<svg onload=test>'}],assets:[{url:'/media/private-file'}]});
  assert.doesNotMatch(name,/[\\/:*?"<>|]/);
  assert.match(html,/&lt;script&gt;alert\(1\)&lt;\/script&gt; 3 &lt; 5 &amp; 6 &gt; 4，500 万。/);
  assert.match(html,/Content-Security-Policy/);
  assert.match(html,/@media print/);
  assert.match(html,/地址已隐藏/);
  assert.doesNotMatch(html,/<(?:script|img|video|svg|a\b|iframe|link)\b|https?:|secret|example\.test|private-|internal-|project_hidden|scene_hidden|stale-caption/i);
});

test('teaching cards are printed only when their order and speech are still current', async () => {
  const steps = ['先拿一张纸。','把纸折成两半。','再把纸打开。'].map((say,i)=>({
    label:'折纸'+i, say, check:'看看折痕'+i, visual:'拿起纸'+i, detail:'把边对齐'+i
  }));
  const project = {name:'折纸',format:'口播',settings:{content_type:'practical_guide'},
    script:{casting:{actor_ids:['xiaodu']},body:steps.map(s=>'xiaodu：'+s.say).join('\n'),practical:{steps,prepare:'一张白纸'}},
    scenes:steps.map(s=>({duration:3,text:s.say,actor_id:'xiaodu'}))};
  const {html} = await browser()({project,actors});
  assert.match(html,/图文教程/);
  assert.match(html,/一张白纸/);
  assert.match(html,/第 2 步 · 折纸1/);
  assert.match(html,/拿起纸1/);
  assert.match(html,/把边对齐1/);
  assert.match(html,/看看折痕2/);
  project.scenes[1].text='换一张纸。';
  const edited = await browser()({project,actors});
  assert.match(edited.html,/换一张纸。/);
  assert.doesNotMatch(edited.html,/图文教程|把边对齐1|看看折痕2|一张白纸|把纸折成两半/);
});

test('missing timing and missing cast do not invent a timecode or expose internal identifiers', async () => {
  await assert.rejects(browser()({project:{scenes:[]}}),/分镜/);
  const {html} = await browser()({project:{format:'口播', scenes:[
    {text:'先等等。',actor_id:'unknown_internal_id',duration:undefined},
    {text:'找到了。',actor_id:'unknown_internal_id',duration:3.25}
  ]}});
  assert.match(html,/口播/);
  assert.match(html,/分镜总时长<b>待定/);
  assert.match(html,/00:00 – 待定/);
  assert.match(html,/待定 – 待定/);
  assert.match(html,/3\.25 秒/);
  assert.match(html,/演员 1/);
  assert.doesNotMatch(html,/unknown_internal_id|undefined|NaN/);
});

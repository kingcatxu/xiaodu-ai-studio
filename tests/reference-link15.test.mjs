import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {harness} from './creative-ui-harness.mjs';

const source=readFileSync(new URL('../web/reference-link.js',import.meta.url),'utf8');
const link='https://www.douyin.com/video/7722536841794161960';
const copy='小林赶去送面时，才知道这碗生日面是远在外地的妈妈订的。';
const next='楼下那家店打烊了，小林推开门，厨房里居然还有人。';
function setup({message=link,lookup=async()=>null,submit}={}){
  const h=harness({reducedMotion:true});
  h.run(source);
  const ref=h.box.window.XiaoduReference,sent=[];
  ref.open({message,initialKind:'口播',lookup,ready:()=>true,valid:()=>true,submit:submit||((v)=>sent.push(v))});
  const panel=h.node('#refPanel'),story=h.node('#refCopy'),write=h.node('#refWrite');
  panel.isConnected=true;
  for(const name of ['#refSeconds','#refKind']){
    const n=h.node(name),chosen=n.querySelector('option[selected]');
    n.value=chosen.getAttribute('value')||chosen.textContent;
  }
  const edit=text=>{story.value=text;panel.oninput({target:story});};
  const upload=(text,name='稿件.txt')=>h.node('#refFile').onchange({target:{files:[{size:128,name,text}]}});
  return {h,ref,sent,panel,story,write,edit,upload};
}
function delay(){let resolve;const promise=new Promise(res=>resolve=res);return {promise,resolve};}

test('字幕导入保留普通文字中的箭头，识别连在一起的字幕和老式换行',()=>{
  const {ref}=setup();
  assert.equal(ref.subtitles('取单 --> 派送\r\n请保留这一行'),'取单 --> 派送\n请保留这一行');
  const srt='1\r00:00:00,000 --> 00:00:01,000\r<i>小林</i>\r2\r00:00:01,400 --> 00:00:03,000\r迟到了。';
  assert.equal(ref.subtitles(srt),'小林\n迟到了。');
  const vtt='WEBVTT\n\nNOTE\n00:00.000 --> 00:03.000\n注释\n\n00:03.000 --> 00:05.000 align:start\n<v 店长>这份饭 &lt; 20 元。</v>';
  assert.equal(ref.subtitles(vtt),'这份饭 < 20 元。');
});

test('标题再长也不能单独写稿，识别整分钟且不把 130 秒改成 1',async()=>{
  const ui=setup({message:'讲1.5分钟 '+link,lookup:async()=>({kind:'title',title:copy})});
  await ui.h.tick(0);
  assert.equal(ui.h.node('#refSeconds').value,'90');
  ui.edit(copy);assert.ok(ui.write.disabled);
  ui.edit(next);assert.ok(!ui.write.disabled);
  const other=setup({message:'要讲130秒 '+link});
  assert.equal(other.h.node('#refAsk').value,'要讲130秒');
});

test('等待链接期间可以改用手贴材料，迟到的文字不会覆盖或重复发起任务',async()=>{
  const network=delay(),ui=setup({lookup:()=>network.promise});
  ui.edit(copy);assert.ok(ui.write.disabled);
  ui.h.node('#refManual').onclick();assert.ok(!ui.write.disabled);
  network.resolve({kind:'reviewed',body:next});await ui.h.tick(0);
  assert.equal(ui.story.value,copy);assert.equal(ui.sent.length,0);
  await ui.write.onclick();ui.edit(next);await ui.write.onclick();
  assert.equal(ui.sent.length,1);assert.equal(ui.sent[0].body,copy);
});

test('读取本地文件期间禁用写稿，晚回来的公开简介不覆盖文件；用户改字优先',async()=>{
  const network=delay(),ui=setup({lookup:()=>network.promise}),file=delay();
  const importing=ui.upload(()=>file.promise);
  network.resolve({kind:'reviewed',body:next});await ui.h.tick(0);
  await ui.write.onclick();assert.equal(ui.sent.length,0);
  file.resolve(copy);await importing;
  assert.equal(ui.story.value,copy);assert.equal(ui.write.disabled,false);
  const second=delay(),pending=ui.upload(()=>second.promise);
  assert.ok(ui.write.disabled);
  ui.edit('修改后'+copy);ui.edit(copy);
  second.resolve(next);await pending;
  assert.equal(ui.story.value,copy);assert.equal(ui.write.disabled,false);
});

test('先选的文件读得慢时，以最后选中的文件为准，无效文件保留原文',async()=>{
  const ui=setup(),late=delay();await ui.h.tick(0);
  const slow=ui.upload(()=>late.promise);
  await ui.upload(async()=>next);
  late.resolve(copy);await slow;
  assert.equal(ui.story.value,next);
  await ui.upload(async()=>copy,'时间缺失.srt');
  assert.equal(ui.story.value,next);assert.match(ui.h.node('#refNotice').textContent,/时间码/);
});

test('贴入字幕后需先清理，撤销前保护手改内容，背景上传时不提交',async()=>{
  const ui=setup();await ui.h.tick(0);
  const raw='1\n00:00:00,000 --> 00:00:09,000\n'+copy;
  ui.edit(raw);assert.ok(ui.write.disabled);
  ui.h.node('#refTidy').onclick();assert.equal(ui.story.value,copy);assert.ok(!ui.write.disabled);
  ui.edit(next);ui.h.run('confirmAction=async()=>false');
  await ui.h.node('#refUndo').onclick();assert.equal(ui.story.value,next);
  ui.h.run('confirmAction=async()=>true');await ui.h.node('#refUndo').onclick();
  assert.equal(ui.story.value,raw);assert.equal(ui.write.disabled,true);
  ui.edit(next);ui.h.run('state.chatUploadBusy=true');
  await ui.write.onclick();assert.equal(ui.sent.length,0);
  ui.h.run('state.chatUploadBusy=false');await ui.write.onclick();assert.equal(ui.sent.length,1);
});

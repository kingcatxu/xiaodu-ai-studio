import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {harness} from './creative-ui-harness.mjs';

const source=readFileSync(new URL('../web/version-compare.js',import.meta.url),'utf8');
const actors=[{id:'owner',name:'店主',active_visual_version_id:'owner_noir_v8'},{id:'agent',name:'小梅（讲解员）'}];
const script=(body,patch={})=>({id:'p',format:'短剧',revision:4,name:'门店',script:{body},...patch});
const record=(p,rev)=>({id:'v'+rev,project_id:p.id,project_revision:rev,snapshot:{...p,revision:rev},created_at:'2026-12-0'+rev+'T10:00:00Z'});
function init(){
  const h=harness();h.run(source);
  const api=h.box.window.XiaoduCompare;
  const $=s=>h.box.document.body.querySelector(s);
  const fire=(el,type,e={})=>h.events.get(el.key+':'+type)({target:el,stopPropagation(){},preventDefault(){},...e});
  const click=sel=>fire($(sel),'click');
  return {h,api,$,fire,click};
}

test('history stays within the current project and prefers the latest preceding draft',()=>{
  const {api,$,h}=init(),project=script('当前');
  const versions=[record(script('旧稿'),2),record(project,4),record(script('最近'),3),
    record(script('别人的作品',{id:'q'}),5),{...record(project,6),snapshot:{id:'q',script:{body:'不属于这里'}}}];
  const before=structuredClone({project,versions});
  api.open({project,versions});
  assert.equal($('#vc-pick').value,'1');
  assert.match($('.vc-results').textContent,/最近/);
  assert.doesNotMatch($('.xd-compare').textContent,/不属于这里|别人的作品/);
  assert.deepEqual({project,versions},before);
  assert.equal(h.requests.length,0);
  api.close();
  api.open({project,versions,versionId:'v2'});
  assert.match($('.vc-results').textContent,/旧稿/);
});
test('a missing or empty history does not invent a prior manuscript',()=>{
  const {api,$,h,fire}=init();
  const button=h.box.document.createElement('button');button.isConnected=true;button.focus();
  api.open({project:script('还没写完'),versions:[]});
  assert.match($('.vc-empty').textContent,/没有可对照/);
  assert.equal($('#vc-pick'),null);
  fire($('.xd-compare'),'keydown',{key:'Escape'});
  assert.equal($('.xd-compare'),null);
  assert.equal(h.box.document.activeElement,button);
});
test('added sentences do not push later lines out of alignment, including duplicate dialogue',()=>{
  const {api}=init();
  const a=script('店主：收到。\nagent：好。\n店主：收到。\n小梅：说完了。');
  const b=script('店主：收到。\n小梅：那先等等！\nagent：好。\n店主：收到。\n店主：说完了。');
  const rows=api.compare(a,b,actors).spoken;
  assert.equal(rows.map(r=>r.status).join(','),'same,add,same,same,edit');
  assert.equal(rows[4].speaker,true);
  assert.equal(rows[4].b.speaker,'老板');
  assert.equal(rows[4].a.speaker,'小梅');
  assert.equal(api.compare(b,a,actors).spoken[1].status,'remove');
});
test('compare keeps roles tied to their draft and colons inside speech intact',()=>{
  const {api}=init();
  const a=script('');a.script={body:'agent：开门时间：8:30。\n店主：知道了。',case_drama:{roles:{agent:'稽查员',owner:'经办人'}}};
  const b=structuredClone(a);b.script.case_drama.roles.agent='负责人';
  const rows=api.compare(a,b,actors).spoken;
  assert.equal(rows[0].a.speaker,'稽查员');assert.equal(rows[0].b.speaker,'负责人');
  assert.equal(rows[0].b.text,'开门时间：8:30。');
  assert.equal(rows[1].status,'same');
  const v=script('一段话。第二句！',{format:'口播'});
  assert.equal(api.compare(v,v,actors).spoken.length,2);
});
test('a deleted turn beside a rewritten reply retains the matching actor',()=>{
  const {api}=init();
  const rows=api.compare(script('店主：我去过。\n小梅：你拍照了吗？'),script('小梅：能给我看看照片吗？'),actors).spoken;
  assert.equal(rows.map(r=>r.status).join(','),'remove,edit');
  assert.equal(rows[1].speaker,false);
});
test('word-level marks preserve grapheme clusters and markup never executes',()=>{
  const {api,$,click,fire,h}=init();
  const a=script('店主：你好👨‍👧！\n小梅：<img src=oops>');
  const b=script('店主：你好👨‍👦！\n小梅：<img src=oops>',{name:'<script>坏</script>'});
  api.open({project:b,versions:[record(a,2)],actors});
  assert.equal($('.vc-results del').textContent,'👨‍👧');
  assert.equal($('.vc-results ins').textContent,'👨‍👦');
  assert.equal($('.xd-compare img'),null);
  assert.equal($('.xd-compare script'),null);
  $('#vc-changed').checked=true;fire($('#vc-changed'),'change');
  assert.equal($('.vc-results').querySelectorAll('.vc-pair').length,1);
  click('[data-vc-move="1"]');assert.match($('#vc-progress').textContent,/1 \/ 1/);
  $('#vc-person').value='小梅';fire($('#vc-person'),'change');
  assert.match($('.vc-empty').textContent,/没有变化/);
  assert.equal(h.requests.length,0);
});
test('a shot-only change opens the shot view, showing the different camera, duration and media without asset IDs',()=>{
  const {api,$,click}=init();
  const a=script('店主：来了。',{scenes:[{id:'s',actor_id:'owner',text:'来了。',duration:4,asset_id:'asset_secret',direction:{setting:'会议室',camera:'中景'}}]});
  const b=structuredClone(a);Object.assign(b.scenes[0],{duration:3,asset_id:'asset_private',direction:{setting:'会议室',camera:'特写'}});
  api.open({project:b,actors,versions:[record(a,2)]});
  assert.equal($('[data-vc-view="shots"]').getAttribute('aria-pressed'),'true');
  const rows=$('.vc-results').textContent;
  assert.match(rows,/4 秒.*中景.*3 秒.*特写/);
  assert.doesNotMatch(rows,/asset_private|asset_secret/);
  click('[data-vc-view="spoken"]');
  assert.equal($('.vc-badge').textContent,'相同');
});
test('one-click copying uses only the chosen speaker’s earlier lines',async()=>{
  const {api,$,h,fire,click}=init();
  const values=[];h.box.navigator={clipboard:{writeText:async value=>values.push(value)}};
  api.open({project:script('小梅：新台词'),actors,versions:[record(script('店主：去看看。\n小梅：就来。'),1)]});
  $('#vc-person').value='老板';fire($('#vc-person'),'change');
  await click('#vc-whole');
  fire($('.vc-results'),'click',{target:$('[data-vc-line="0"]')});
  assert.deepEqual(values,['老板：去看看。','去看看。']);
  assert.equal(h.requests.length,0);
});
test('large imports are paged and next change targets the correct page',()=>{
  const {api,$,click}=init(),lines=Array.from({length:720},(_,i)=>'句子'+i);
  const a=script(lines.join('\n'));lines[650]='变更在后面';
  api.open({project:script(lines.join('\n')),actors,versions:[record(a,1)]});
  assert.equal($('.vc-results').querySelectorAll('.vc-pair').length,32);
  click('[data-vc-move="1"]');assert.match($('.vc-active').textContent,/变更在后面/);
});

test('a blocked clipboard offers the complete previous script as selected plain text',async()=>{
  const {api,$,h,click}=init();
  h.box.navigator={clipboard:{writeText:async()=>{throw Error('blocked');}}};
  api.open({project:script('小梅：新台词'),actors,versions:[record(script('店主：去看看。\n小梅：就来。'),1)]});
  await click('#vc-whole');
  assert.equal($('#vc-fallback').value,'老板：去看看。\n小梅：就来。');
  assert.equal($('#vc-fallback').selectionEnd,$('#vc-fallback').value.length);
  click('[data-vc-view="shots"]');
  assert.equal($('#vc-fallback'),null);
});

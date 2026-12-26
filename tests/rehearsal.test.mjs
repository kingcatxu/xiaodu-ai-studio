import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {harness} from './creative-ui-harness.mjs';

const source=readFileSync(new URL('../web/rehearsal.js',import.meta.url),'utf8');
const actors=[{id:'a',name:'小禾（主讲人）'},{id:'b',name:'阿远'}];
const script={hook:'怎么又扣了一遍？',body:'a：怎么又扣了一遍？\n阿远：你先看一下付款记录。\n小禾：就一笔！',cta:'就一笔！',
  case_drama:{roles:{a:'顾客',b:'店员'}}};
function screen(project={script}){
  const h=harness(),doc=h.box.document;
  const outside=doc.createElement('button');
  outside.isConnected=true;
  doc.body.append(outside);
  outside.focus();
  const before=structuredClone({project,actors});
  h.run(source);
  const api=h.box.window.XiaoduRehearsal;
  const handle=api.open({project,actors});
  const $=selector=>doc.body.querySelector(selector);
  const dialog=$('.xd-rehearsal');
  const button=name=>$('[data-rh="'+name+'"]');
  const fire=(el,type,options={})=>h.events.get(el.key+':'+type)({target:el,stopPropagation(){},preventDefault(){},...options});
  const click=key=>fire(button(key),'click');
  const key=key=>fire(dialog,'keydown',{key});
  const select=(selector,value)=>{
    const el=$(selector);
    el.value=value;
    fire(el,'change');
  };
  return {h,doc,api,handle,dialog,$,button,click,key,select,fire,outside,check(){
    assert.deepEqual({project,actors},before);
    assert.equal(h.requests.length,0);
    assert.equal(h.streams.length,0);
  }};
}

test('silent rehearsal deduplicates mirrored hook and CTA, maps exact case roles and filters with partner cue',async()=>{
  const {h,$,click,select,check}=screen();
  const seek=$('.rh-seek');
  await h.tick(800);
  assert.equal(seek.value,'0');
  assert.equal($('.rh-speaker').textContent,'顾客');
  assert.equal($('.rh-cue p').textContent,'怎么又扣了一遍？');
  assert.equal($('.rh-index').textContent,'第 1 / 3 句');
  const full=Number(seek.max);
  click('play');
  await h.tick(320);
  select('.rh-role select','店员');
  await h.tick(320);
  assert.equal(seek.value,'0');
  assert.ok(Number(seek.max)<full);
  assert.equal($('.rh-index').textContent,'第 1 / 1 句');
  assert.equal($('.rh-cue p').textContent,'你先看一下付款记录。');
  assert.match($('.rh-context b').textContent,/顾客.*怎么又扣了一遍/);
  select('.rh-role select','');
  assert.equal(Number(seek.max),full);
  check();
});

test('seek, step pause, speed, replay, keyboard navigation and visibility all use the local reading clock',async()=>{
  const {h,click,key,select,button,$,doc,fire,check}=screen({script:{body:'a：一\nb：二\nb：三'}});
  const seek=$('.rh-seek');
  assert.equal(Number(seek.max),4.5);
  select('.rh-speed select','2');
  assert.match($('.rh-clock').textContent,/预计 00:03/);
  click('step');
  key(' ');
  await h.tick(1100);
  assert.equal(Number(seek.value),1.5);
  assert.equal(button('play').getAttribute('aria-label'),'继续');
  assert.equal($('.rh-cue p').textContent,'二');
  key('ArrowRight');
  assert.equal(Number(seek.value),3);
  assert.equal(button('next').disabled,true);
  key('ArrowLeft');
  seek.value='2.2';
  fire(seek,'input');
  click('step');
  click('play');
  await h.tick(160);
  const at=Number(seek.value);
  assert.ok(Math.abs(at-2.52)<1e-9);
  doc.hidden=true;
  h.events.get('visibilitychange')();
  await h.tick(80);
  assert.equal(Number(seek.value),at);
  doc.hidden=false;
  key(' ');
  await h.tick(1200);
  assert.equal(Number(seek.value),4.5);
  assert.equal(button('play').getAttribute('aria-label'),'再练一次');
  click('play');
  assert.equal(Number(seek.value),0);
  check();
});

test('font and viewport changes repaginate long monologues without losing glyphs, time or mixed punctuation',()=>{
  const words='几点？14:30。记得把材料带齐，全家一起去！👨‍👨‍👦'.repeat(7);
  const {h,click,button,$,check}=screen({format:'口播',settings:{presenter_actor_id:'b'},script:{body:words}});
  const seek=$('.rh-seek'),seconds=seek.max;
  assert.equal($('.rh-speaker').textContent,'阿远');
  assert.equal($('.rh-role select').disabled,true);
  const firstSize=parseFloat($('.rh-cue p').style.fontSize);
  click('larger');
  assert.ok(parseFloat($('.rh-cue p').style.fontSize)>firstSize);
  click('smaller');
  assert.equal(parseFloat($('.rh-cue p').style.fontSize),firstSize);
  $('.rh-cue').clientWidth=244;
  $('.rh-cue').clientHeight=90;
  h.events.get('window:resize')();
  assert.equal(seek.max,seconds);
  const results=[];
  for(let i=0;i<100;i++){
    results.push($('.rh-cue p').textContent);
    if(button('next').disabled)break;
    click('next');
  }
  assert.ok(results.length>7);
  assert.equal(results.join(''),words);
  assert.equal(results.filter(s=>s.includes('👨‍👨‍👦')).length,7);
  check();
});

test('a stale board cannot overwrite new script text or speakers, while scenes alone are usable',()=>{
  const scenes=[{actor_id:'a',text:'旧台词'},{actor_id:'b',text:'第二句'}];
  const a=screen({scenes,script:{body:'注意：别把旧稿带进来。\n这才是新稿。'}});
  assert.equal(a.$('.rh-cue p').textContent,'注意：别把旧稿带进来。');
  assert.equal(a.$('.rh-speaker').textContent,'旁白');
  a.check();
  const b=screen({scenes,script:{hook:'只存了开场摘要'}});
  assert.equal(b.$('.rh-speaker').textContent,'小禾');
  b.click('next');
  assert.equal(b.$('.rh-speaker').textContent,'阿远');
  assert.equal(b.$('.rh-cue p').textContent,'第二句');
  b.check();
});

test('a full page of text never leaves a single punctuation mark as the final cue',()=>{
  const line='开'.repeat(32)+'。';
  const {click,$,button}=screen({script:{body:line}});
  const first=$('.rh-cue p').textContent;
  click('next');
  const second=$('.rh-cue p').textContent;
  assert.equal(first+second,line);
  assert.ok(second.length>1);
  assert.equal(button('next').disabled,true);
});

test('the dialog treats project values as text, discards previous content and restores focus on close',async()=>{
  const {h,api,dialog,handle,doc,outside,$,click,key,check}=screen({script:{
    title:'<img src="/media/private">',
    body:'a：<script>bad()</script>',
    case_drama:{roles:{a:'<video src="x">'}}}});
  assert.equal($('img,video,script,audio'),null);
  assert.equal($('.rh-speaker').textContent,'<video src="x">');
  assert.equal($('.rh-cue p').textContent,'<script>bad()</script>');
  click('play');
  key('Escape');
  await h.tick(1000);
  assert.equal(dialog.open,false);
  assert.equal(doc.activeElement,outside);
  assert.equal($('.xd-rehearsal'),null);
  assert.equal(h.timers.size,0);
  assert.equal(api.open({project:{script:{body:'   '}}}),null);
  assert.ok(api.open({project:{script:{body:'新项目'}}}));
  handle.close();
  assert.equal($('.rh-cue p').textContent,'新项目');
  h.events.get('window:pagehide')();
  assert.equal($('.xd-rehearsal'),null);
  check();
});

test('the rehearsal clock follows matched delivery plans and ignores stale line speeds',()=>{
  const project={script:{body:'a：这是我们今天要交付给客户的一项内容。'},scenes:[
    {id:'s',actor_id:'a',text:'这是我们今天要交付给客户的一项内容。'}
  ]};
  const duration=value=>Number(screen(value).$('.rh-seek').max);
  const base=duration(project);
  project.settings={delivery_style:'punchy'};
  project.workflow={performance_plan:[{scene_id:'s',tts:{speed:1.25}}]};
  assert.equal(duration(project),base/1.25);
  project.scenes[0].text='旧分镜里的词。';
  assert.equal(duration(project),base);
});

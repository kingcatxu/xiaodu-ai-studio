import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {harness} from './creative-ui-harness.mjs';

function setup(film=false){
  const h=harness(),{document,window}=h.box;
  const body=document.body,q=s=>body.querySelector(s);
  document.querySelector=q;
  const create=document.createElement;
  // The harness parses innerHTML independently of document.createElement.
  function browserNode(node){
    Object.defineProperty(node,'isConnected',{get:()=>body.contains(node)});
    if(node.tagName==='VIDEO')node.load=()=>{};
  }
  document.createElement=tag=>{
    const node=create(tag);
    browserNode(node);
    if(tag==='dialog'){
      const html=Object.getOwnPropertyDescriptor(node,'innerHTML');
      Object.defineProperty(node,'innerHTML',{...html,set(value){
        html.set.call(this,value);
        for(const el of this.querySelectorAll('button,video'))browserNode(el);
      }});
    }
    if(tag==='option')node.cloneNode=()=>Object.assign(create('option'),{value:node.value,textContent:node.textContent});
    return node;
  };
  const lines=['怎么多了笔钱？','先看看回单。','日期写错了？','看看这家公司。'];
  const project={id:'one',name:'回单',revision:1,scenes:Array.from({length:24},(_,i)=>({
    text:lines[i%4],id:'s'+i,duration:2,speaker:i%2?'老板':'小都'
  }))};
  for(const name of ['paper-cut','moment-cuts'])h.run(readFileSync(new URL('../web/'+name+'.js',import.meta.url),'utf8'));
  const output=film?{project_id:project.id,status:'completed',result:{video_url:'/media/uploads/test.mp4',output_revision:1}}:null;
  let signal;
  const {dialog}=window.XiaoduPaperCut.open({project,output,onExport:input=>new Promise(done=>{
    signal=input.signal;signal.addEventListener('abort',()=>done());
  })});
  const fire=(el,type,ev={})=>h.events.get(el.key+':'+type)({preventDefault(){},stopPropagation(){},...ev});
  const pc=name=>q('[data-pc="'+name+'"]');
  const click=name=>fire(dialog,'click',{target:pc(name)});
  const moment=name=>fire(q('#momentCuts'),'click',{target:q('[data-mc="'+name+'"]')});
  const cancel=d=>fire(d,'cancel');
  return {document,dialog,q,pc,click,moment,cancel,fire,signal:()=>signal};
}

test('reviewing an extract keeps the suggestion, length, search and scroll until applied',()=>{
  const {document,dialog,q,pc,click,moment,cancel,fire}=setup();
  const rail=q('.pc-rows'),picker=q('.pc-picker');
  rail.scrollTop=140;
  click('moments');
  const list=q('#momentCuts'),field=q('#momentCuts input'),main=q('#momentCuts main');
  field.value='回单';fire(field,'input');
  const length=q('[data-n="30"]');
  fire(list,'click',{target:length});
  main.scrollTop=79;
  const card=q('[data-mc="inspect"]');
  moment('inspect');
  assert.ok(dialog.open&&list.open&&picker.open);
  assert.equal(pc('back').getAttribute('aria-label'),'返回候选');
  cancel(picker);
  assert.ok(!picker.open&&list.open&&dialog.open);
  assert.equal(document.activeElement.key,card.key);
  assert.equal(main.scrollTop,79);
  assert.equal(field.value,'回单');
  assert.equal(length.getAttribute('aria-pressed'),'true');
  moment('manual');
  click('back');
  assert.equal(document.activeElement.key,q('[data-mc="manual"]').key);
  cancel(list);
  assert.equal(rail.scrollTop,140);
  assert.ok(dialog.open);
  click('moments');moment('inspect');click('extract');
  assert.equal(q('#momentCuts'),null);
  assert.ok(dialog.open&&!picker.open&&!pc('undo').disabled);
  click('undo');
  assert.ok(pc('undo').disabled);
});

test('cancel only exits the open range or silence editor and leaves the timeline intact',()=>{
  const {document,dialog,q,pc,click,cancel}=setup();
  const rail=q('.pc-rows');
  for(const [action,selector] of [['pick','.pc-picker'],['scan','.pc-quiet']]){
    rail.scrollTop=117;click(action);
    assert.ok(q(selector).open);
    cancel(q(selector));
    assert.equal(q(selector).open,false);
    assert.equal(rail.scrollTop,117);
    assert.equal(document.activeElement.key,pc(action).key);
    assert.ok(dialog.open);
  }
  cancel(dialog);
  assert.equal(dialog.open,false);
});

test('a back request and repeated Escape do not abort an export or discard the edit',async()=>{
  const {dialog,click,cancel,fire,signal}=setup(true);
  click('export');
  cancel(dialog);
  click('close');
  fire(dialog,'keydown',{key:'Escape',repeat:true});
  assert.equal(signal().aborted,false);
  assert.ok(dialog.open);
  click('cancel');
  assert.ok(signal().aborted);
  await new Promise(done=>setImmediate(done));
  assert.ok(dialog.open);
  cancel(dialog);
  assert.equal(dialog.open,false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../web/resume-position.js',import.meta.url),'utf8');
function fixture(stage='script'){
  const state={view:'create',project:{id:'a',revision:3,scenes:[{id:'one'},{id:'two'}]}};
  const out={id:'j1',project_id:'a'};
  const player=Object.assign(new EventTarget(),{
    readyState:0,duration:9,isConnected:true,paused:false,currentTime:0,
    pause(){this.paused=true;}
  });
  const column=()=>({
    dataset:{},scrollTop:160,clientHeight:200,clientWidth:400,scrollHeight:700,
    getBoundingClientRect(){return {top:80,bottom:80+this.clientHeight,height:this.clientHeight};},
    querySelectorAll(){return [];}
  });
  const view=column(),chat=column(),rail={scrollLeft:90};
  function row(container,y,dataset){
    const marks=new Set();
    return {
      dataset,marks,textContent:'输入的台词不应被保存',contains:()=>false,
      classList:{add:key=>marks.add(key),remove:key=>marks.delete(key)},
      matches:()=>marks.has('is-located'),
      getBoundingClientRect(){
        const top=y+container.getBoundingClientRect().top-container.scrollTop;
        return {top,bottom:top+80,height:80};
      }
    };
  }
  const nodes=[row(view,120,{creativeScene:'one',readingRow:'1'}),row(view,230,{creativeScene:'two',readingRow:'2'})];
  nodes[1].classList.add('is-located');
  const msg=row(chat,200,{chatMessageKey:'assistant-job'});
  chat.querySelectorAll=()=>[msg];
  view.querySelectorAll=key=>key==='.is-located'?nodes.filter(n=>n.matches()):nodes;
  view.querySelector=key=>key.includes('nav')?rail:key.includes('player')?player:nodes.find(n=>key.includes('"'+n.dataset.readingRow+'"'));
  const room={
    dataset:{projectId:'a',panel:'canvas'},contains:()=>false,
    querySelector:s=>s.includes('tabs')?{dataset:{id:stage}}:s.includes('Messages')?chat:view
  };
  const document={body:{hasAttribute:()=>false},querySelector:()=>room};
  const window={StudioLayout:{panel(id){room.dataset.panel=id;},remember(){},trackRow(){}}};
  runInNewContext(source,{window,state,document,currentOutput:()=>out,AbortController,setTimeout,clearTimeout});
  return {state,view,chat,room,document,nodes,rail,msg,out,player,...window.ResumePosition};
}

test('positions are numeric and identifier-only, malformed values and cross-stage fields are discarded',()=>{
  const {clean,capture}=fixture();
  const saved=capture();
  assert.equal(saved.line,2);
  assert.equal(saved.chatKey,'assistant-job');
  assert.doesNotMatch(JSON.stringify(saved),/台词/);
  for(const bad of [{id:'../other'},{stage:'title'},{panel:'history'},{revision:1.2}])
    assert.equal(clean({...saved,...bad}),null);
  const sanitized=clean({...saved,chatKey:'assistant-/api/private',offset:Infinity,line:NaN,
    message:'private',sceneId:'ignored',seconds:7,url:'/media/private'});
  for(const key of ['chatKey','offset','line','message','sceneId','seconds','url'])assert.ok(!(key in sanitized));
});

test('same-revision scene anchors follow IDs across layout changes and restore the horizontal strip',()=>{
  const {capture,restore,nodes,view,rail}=fixture('scenes');
  const saved=capture();
  assert.equal(saved.sceneId,'two');
  assert.equal(saved.sceneIndex,2);
  nodes.reverse();
  const moved=nodes[0],rect=moved.getBoundingClientRect;
  moved.getBoundingClientRect=()=>({...rect(),top:rect().top+55});
  view.scrollTop=0;rail.scrollLeft=0;
  assert.ok(restore(saved));
  assert.equal(rail.scrollLeft,90);
  assert.equal(view.scrollTop,215);
  assert.ok(moved.marks.has('is-located'));
  moved.dataset.creativeScene='another';
  restore(saved);
  assert.equal(view.scrollTop,0);
  assert.ok(!moved.marks.has('is-located'));
});

test('visible pane wins, and a hidden pane only inherits compatible positions',()=>{
  const {capture,restore,view,chat,room,state}=fixture();
  const saved=capture({panel:'chat'});
  assert.equal(saved.panel,'chat');
  chat.clientHeight=0;
  const canvas=capture({panel:'chat',previous:saved});
  assert.equal(canvas.panel,'canvas');
  assert.equal(canvas.chatY,saved.chatY);
  view.clientHeight=0;chat.clientHeight=200;
  const hidden=capture({panel:'canvas',previous:canvas});
  assert.equal(hidden.line,saved.line);
  assert.equal(hidden.panel,'chat');
  state.project.revision++;
  assert.equal(capture({previous:canvas}).line,undefined);
  view.clientHeight=200;
  assert.equal(restore(hidden),false);
  assert.equal(room.dataset.panel,'chat');
  assert.equal(view.scrollTop,0);
});

test('production check scroll adapts to new height and chat follows its last message',()=>{
  const {capture,restore,view,chat}=fixture('desk');
  chat.scrollTop=500;
  const saved=capture();
  view.scrollHeight=1200;chat.scrollHeight=1800;
  restore(saved);
  assert.equal(view.scrollTop,320);
  assert.equal(chat.scrollTop,1800);
});

test('no position reads or writes when another workspace, project or stage is visible',()=>{
  const {capture,restore,state,room,document,view}=fixture();
  const saved=capture();view.scrollTop=12;
  assert.equal(restore({...saved,stage:'desk'}),false);
  room.dataset.projectId='b';
  assert.equal(capture(),null);
  assert.equal(restore(saved),false);
  room.dataset.projectId='a';document.body.hasAttribute=()=>true;
  assert.equal(capture(),null);
  assert.equal(restore(saved),false);
  state.view='home';
  assert.equal(capture(),null);
  assert.equal(view.scrollTop,12);
});

test('only the same video may seek after metadata, without starting playback',()=>{
  const {capture,restore,player}=fixture('video');
  const saved={...capture(),seconds:4.6};
  restore(saved);
  assert.equal(player.currentTime,0);
  assert.equal(player.paused,true);
  player.readyState=1;
  player.dispatchEvent(new Event('loadedmetadata'));
  assert.equal(player.currentTime,4.6);
  assert.equal(capture().seconds,4.6);
  restore({...saved,seconds:13});
  assert.equal(player.currentTime,9);
});

test('a new output, a manual seek or leaving the editor cancels delayed video restoration',()=>{
  for(const action of ['new','seeking','play','pointerdown','disconnect','changed']){
    const {capture,restore,out,state,player}=fixture('video');
    restore({...capture(),seconds:8.2});
    if(action==='new')out.id='next';
    else if(action==='changed')state.project.revision++;
    else if(action==='disconnect')player.isConnected=false;
    else player.dispatchEvent(new Event(action));
    player.dispatchEvent(new Event('loadedmetadata'));
    assert.equal(player.currentTime,0);
  }
});

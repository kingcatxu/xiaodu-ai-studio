import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const settle=()=>new Promise(resolve=>setImmediate(resolve));
function desk(){
  const nodes=new Map(),listeners=new Map(),opens=[];
  let returned,finished=0,valid=true,cancelled=false;
  const document={body:{append(){}},documentElement:{},querySelector:()=>null,createElement:()=>dialog};
  const dialog={
    setAttribute(){},showModal(){this.open=true;},close(){this.open=false;},remove(){this.removed=true;},
    addEventListener(type,handler){listeners.set(type,handler);},
    contains(el){return !!el?.isConnected;},
    querySelector(selector){
      if(!nodes.has(selector))nodes.set(selector,{isConnected:true,classList:{toggle(){}},focus(){document.activeElement=this;}});
      return nodes.get(selector);
    }
  };
  const get=selector=>dialog.querySelector(selector);
  const window={StudioLayers:{returning(parent,fn){
    assert.equal(parent,dialog);returned=fn;
    return ()=>{cancelled=true;returned=null;};
  }}};
  class MutationObserver{observe(){} disconnect(){}}
  runInNewContext(readFileSync(new URL('../web/today.js',import.meta.url),'utf8'),{window,document,MutationObserver});
  const plans=['小店开张','财务对账'].map((title,i)=>({
    id:'id'+i,title,date:window.StudioToday.key(),kind:'video',status:'idea',time:'',updated_at:new Date().toISOString(),brief:'今日要拍'
  }));
  const ctx={
    valid:()=>valid,icon:()=>'',esc:String,works:[],finished(){finished++;},
    open(...args){opens.push(args);},
    api:async path=>{assert.equal(path,'/plans');return {items:structuredClone(plans)};}
  };
  window.StudioToday.open(ctx);
  return {ctx,dialog,plans,get,opens,
    click(dy,id){listeners.get('click')({stopPropagation(){},target:{closest:()=>({dataset:{dy,id}})}});return settle();},
    search(value){listeners.get('input')({stopPropagation(){},target:Object.assign(get('#dyFind'),{id:'dyFind',value})});},
    back:()=>returned(),switchSpace(){valid=false;},
    finished:()=>finished,cancelled:()=>cancelled
  };
}

test('工作台打开日历后保留搜索、滚动位置，返回时能读到改过的计划',async()=>{
  const d=desk();await settle();
  d.search('小店');d.get('.dy-main').scrollTop=220;
  await d.click('edit','id0');
  assert.equal(d.dialog.open,true);assert.equal(d.finished(),0);
  assert.deepEqual(d.opens,[['calendar','id0',undefined]]);
  d.plans[0].title='小店开张第二天';
  await d.back();
  assert.match(d.get('#dyItems').innerHTML,/小店开张第二天/);
  assert.doesNotMatch(d.get('#dyItems').innerHTML,/财务对账/);
  assert.equal(d.get('.dy-main').scrollTop,220);
  await d.click('close');
  assert.equal(d.dialog.open,false);assert.equal(d.finished(),1);
});

test('子窗口打开失败留在工作台，取消刷新并提示错误',async()=>{
  const d=desk();await settle();
  d.ctx.open=async()=>{throw Error('打开失败');};
  await d.click('calendar');
  assert.equal(d.cancelled(),true);assert.equal(d.finished(),0);
  assert.equal(d.dialog.open,true);assert.equal(d.get('#dyNote').textContent,'打开失败');
});

test('关闭子窗口后切换空间，旧工作台不再请求或显示其他空间的数据',async()=>{
  const d=desk();await settle();await d.click('calendar');
  d.switchSpace();let called=false;d.ctx.api=async()=>{called=true;};
  await d.back();
  assert.equal(called,false);
});

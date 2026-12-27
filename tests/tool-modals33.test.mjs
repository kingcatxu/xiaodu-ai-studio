import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

function intake(){
  const window={},document={body:{append(){}},documentElement:{},querySelector:()=>null};
  const nodes=new Map(),events=new Map();
  class Element{
    dataset={};
    children=[];
    querySelector(selector){
      if(!nodes.has(selector))nodes.set(selector,new Element());
      return nodes.get(selector);
    }
    addEventListener(type,fn){events.set(type,fn);}
    setAttribute(name,value){this[name]=value;}
    removeAttribute(name){delete this[name];}
    replaceChildren(){this.children=[];}
    append(child){this.children.push(child);}
    closest(){return this;}
    focus(){document.activeElement=this;}
    showModal(){this.open=true;}
    close(){this.open=false;}
    remove(){this.removed=true;}
  }
  const dialog=new Element();
  document.createElement=tag=>tag==='dialog'?dialog:new Element();
  class MutationObserver{observe(){} disconnect(){}}
  runInNewContext(readFileSync(new URL('../web/launchpad.js',import.meta.url),'utf8'),{window,document,MutationObserver});
  const click=target=>events.get('click')({target,stopPropagation(){}});
  return {dialog,document,open:window.LaunchPad.open,click};
}

test('从同一批文件换工具，不重选文件，不重复响应连点，子工具出错仍可返回',async()=>{
  const {dialog,document,open,click}=intake();
  const video={name:'测试.mp4',size:80000};
  const calls=[],errors=[];
  let done;
  open({icon:()=>'',valid:()=>true,files:[video],fail:msg=>errors.push(msg),carry:(name,args)=>{
    calls.push([name,args]);
    if(calls.length===1)return new Promise(resolve=>{done=resolve;});
    if(calls.length===2)throw Error('工具暂不可用');
  }});
  await new Promise(resolve=>setImmediate(resolve));
  const choices=dialog.querySelector('#lpOptions').children;
  const pending=click(choices[0]);
  await click(choices[0]);
  assert.equal(calls.length,1);
  assert.equal(calls[0][1].files[0],video);
  assert.equal(document.activeElement,choices[0]);
  done();await pending;
  assert.equal(dialog.open,true);
  await click(choices[1]);
  assert.deepEqual(errors,['工具暂不可用']);
  assert.equal(dialog.open,true);
  await click(choices[2]);
  assert.equal(calls[2][1].file,video);
  assert.equal(document.activeElement,choices[2]);
  await click({closest:()=>({dataset:{lp:'close'}})});
  assert.equal(dialog.open,false);
  assert.equal(dialog.removed,true);
});

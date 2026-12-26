import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {harness} from './creative-ui-harness.mjs';

function lookup(){
  const h=harness();
  h.run(readFileSync(new URL('../web/locator.js',import.meta.url),'utf8'));
  h.run(`state.project.scenes=[3.5,3.055,1.2,1.2,3.045,4].map((duration,i)=>({duration,id:String(i+1),text:'一段台词'}));
    const locator=window.StudioLocator,rows=locator.entries(state.project).filter(r=>r.type==='scenes')`);
  return h;
}

test('每个显示的分镜时间复用时定位到原镜头，保留毫秒和小数进位',()=>{
  const h=lookup();
  assert.deepEqual(h.plain('rows.map(r=>locator.clock(r.start))'),['00:00','00:03.5','00:06.555','00:07.755','00:08.955','00:12']);
  assert.deepEqual(h.plain("rows.map(r=>locator.find(rows,locator.clock(r.start),'scenes').map(v=>v.index))"),[[1],[2],[3],[4],[5],[6]]);
  assert.deepEqual(h.plain("['00:00:06,555','6.555秒','0分6.555秒','００：０６．５５５'].map(term=>locator.find(rows,term).at(0)?.index)"),[3,3,3,3]);
  assert.equal(h.run("locator.clock(59.99999999)"),'01:00');
  assert.equal(h.run("locator.clock(3600.055)"),'01:00:00.055');
});
test('明确指明镜头、台词或时间的查找可切换搜索范围，数字和普通关键词按当前范围查找',()=>{
  const h=lookup();
  assert.deepEqual(h.plain("['第 5 镜','第十五句台词','00:49','1分10秒','15','#2','卖15件'].map(term=>locator.scopeOf(term))"),
    ['scenes','script','scenes','scenes',null,null,null]);
});

function ui(){
  const handlers=new Map(),observers=[];
  class ResizeObserver{
    constructor(fn){this.fn=fn;observers.push(this)}
    observe(el){this.el=el}
    disconnect(){this.el=null}
  }
  const button={setAttribute(k,v){this[k]=v},focus(){this.focused=true}};
  const room={classList:{toggle(key,value){this[key]=value}},querySelector:()=>button};
  const state={chatCanvasExpanded:false};
  const window={};
  const document={
    querySelector(s){if(s==='.creative-workspace.has-session'||s==='.has-session')return room},
    addEventListener(k,cb){if(!handlers.has(k))handlers.set(k,[]);handlers.get(k).push(cb)}
  };
  vm.runInNewContext(readFileSync(new URL('../web/workspace-ui.js',import.meta.url),'utf8'),
    {window,document,ResizeObserver,state,icon:key=>key,matchMedia:()=>({matches:false,addEventListener(){}})});
  return {layout:window.StudioLayout,room,button,state,resize(view){observers.find(o=>o.el===view)?.fn()},key(e){for(const fn of handlers.get('keydown'))fn({preventDefault(){},target:{closest:()=>null},...e})}};
}
test('手机横竖屏切换保留定位点，手动滚走后不会强制返回',()=>{
  const u=ui();
  const node={isConnected:true,getBoundingClientRect:()=>({top:80,height:80})};
  const view={clientWidth:320,clientHeight:200,scrollTop:300,contains:()=>true,
    getBoundingClientRect(){return {top:20,height:this.clientHeight}},addEventListener(k,fn){this.scroll=fn},removeEventListener(){this.scroll=null}};
  u.layout.trackRow(view,node);
  view.clientWidth=560;view.clientHeight=110;
  u.resize(view);assert.equal(view.scrollTop,345);
  view.scrollTop=15;view.scroll();view.clientWidth=320;u.resize(view);
  assert.equal(view.scrollTop,15);
});
test('桌面画布按 Esc 后恢复双栏和焦点，修饰键不触发切换',()=>{
  const u=ui();
  u.layout.expand();
  assert.equal(u.room.classList['canvas-expanded'],true);
  assert.equal(u.button['aria-pressed'],'true');
  u.key({key:'Escape',ctrlKey:true});assert.equal(u.state.chatCanvasExpanded,true);
  u.key({key:'Escape'});assert.equal(u.state.chatCanvasExpanded,false);
  assert.equal(u.button.focused,true);assert.equal(u.button['aria-pressed'],'false');
});

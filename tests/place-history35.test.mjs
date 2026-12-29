import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

function fixture(){
  let t=1000000000,stored,timer,changed=false,user='root';
  const storage={
    getItem:()=>stored,
    setItem:(_,s)=>{stored=s;},
    removeItem:()=>{stored=undefined;}
  };
  const state={current_user:{id:'root'}};
  const context=vm.createContext({
    window:{sessionStorage:storage},state,document:{body:{hasAttribute:()=>changed}},
    workspaceIdentity:()=>user,Date:{now:()=>t},
    clearTimeout:()=>{timer=null;},setTimeout:(fn,delay)=>{timer={fn,at:t+delay};return 1;}
  });
  for(const file of ['resume-position','place-history'])
    vm.runInContext(readFileSync(new URL('../web/'+file+'.js',import.meta.url),'utf8'),context);
  return {h:context.window.PlaceHistory,storage,state,
    tick(ms){t+=ms;if(timer&&timer.at<=t)timer.fn();},
    switchTo(value){user=value;},lock(){changed=true;}};
}
const place=(id='p',line=1)=>({id,revision:1,stage:'script',panel:'canvas',line,
  url:'https://example.org/private',title:'标题',text:'保密台词'});

test('only the most recent eight distinct projects survive, without scene text or URLs',()=>{
  const {h,storage}=fixture();
  for(let i=0;i<=8;i++)assert.equal(h.add(place('p'+i)),true);
  assert.ok(!h.read().recent.some(r=>r.position.id==='p0'));
  h.add(place('p1',8));
  const {recent}=h.read();
  assert.equal(recent.length,8);
  assert.equal(recent[0].position.line,8);
  assert.doesNotMatch(storage.getItem(),/标题|保密台词|private/);
});

test('manual bookmarks survive movements and pause, deduplicate, and never silently evict',()=>{
  const {h}=fixture();
  h.add(place());h.pause(true);
  assert.equal(h.add(place('another')),false);
  for(let i=1;i<=12;i++)assert.equal(h.add(place('p',i),true),true);
  assert.equal(h.add(place('p',1),true),true);
  assert.equal(h.add(place('p',13),true),'full');
  h.drop(h.read().pins[0],true);
  assert.equal(h.add(place('p',13),true),true);
  assert.equal(h.read().pins.length,12);
  h.clear();
  assert.ok(h.read().paused);
  assert.equal(h.read().recent.length+h.read().pins.length,0);
  h.pause(false);h.add(place('p'));h.add(place('p'),true);h.add(place('q'),true);
  h.forget('p');
  assert.equal(h.read().recent.length,0);
  assert.equal(h.read().pins[0].position.id,'q');
});

test('the tab prunes only expired rows after 24 hours, even while idle',()=>{
  const {h,tick,storage}=fixture();
  h.add(place(),true);tick(1000);
  h.add(place('b'));tick(86400000-1000);
  assert.equal(JSON.parse(storage.getItem()).pins.length,0);
  assert.equal(h.read().recent.length,1);
  tick(1000);
  assert.equal(storage.getItem(),undefined);
});

test('switching companies, mismatched identity, disabled accounts and locked pages cannot read previous places',()=>{
  const {h,state,switchTo,lock,storage}=fixture();
  h.add(place());switchTo('member');
  assert.equal(h.read().recent.length,0);
  state.current_user.id='member';
  assert.equal(h.read().recent.length,0);
  assert.equal(storage.getItem(),undefined);
  state.current_user.enabled=false;
  assert.equal(h.add(place()),false);
  state.current_user.enabled=true;
  assert.ok(h.add(place()));
  lock();
  assert.equal(h.read().recent.length,0);
  assert.equal(h.add(place(),true),false);
});

test('corrupt or blocked storage falls back to a usable empty history',()=>{
  const {h,storage}=fixture();
  storage.setItem(null,'{');
  assert.equal(h.read().recent.length,0);
  assert.equal(h.add(place('/bad')),false);
  storage.setItem=()=>{throw Error('full');};
  assert.equal(h.add(place()),false);
});

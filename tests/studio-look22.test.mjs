import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const load = name => readFileSync(new URL('../web/'+name,import.meta.url),'utf8');
const app=load('app.js');
const fn = name => {
  const i=app.indexOf('function '+name+'(');
  assert.ok(i>=0,name);
  return app.slice(i,app.indexOf('\n}',i)+2);
};
function setup(){
  const db=new Map(),body={dataset:{}},state={};
  const scope={window:{},localStorage:{getItem:k=>db.get(k)},document:{body},state,
    companySpace:()=>true,companyHost:()=>({id:'actorA'})};
  vm.runInNewContext([load('studio-look.js'),fn('homeTools'),fn('sampleStoryboard'),fn('sampleForBoard')].join('\n'),scope);
  return {db,body,state,look:scope.window.StudioLook,tools:scope.homeTools(),sample:scope.sampleForBoard};
}
const plain=data=>JSON.parse(JSON.stringify(data));

test('Studio preferences ignore unknown tools and malformed local data',()=>{
  const {look,tools}=setup();
  assert.deepEqual(plain(look.clean({color:'constructor',small:1,pins:['wall','wall','oops',{},'media-sets']},tools)),
    {color:'iris',small:false,pins:['wall','media-sets']});
  assert.deepEqual(plain(look.clean(null,tools)),{color:'iris',small:false,pins:[]});
});

test('All 18 tools stay available regardless of pin order, limited to six shortcuts',()=>{
  const {look,tools}=setup();
  const keys=Array.from(tools,t=>t[0]);
  assert.equal(new Set(keys).size,18);
  assert.ok(tools.every(t=>t.length===4&&t.every(Boolean)));
  const reverse=keys.toReversed(), sorted=Array.from(look.order(tools,{pins:reverse}),t=>t[0]);
  assert.deepEqual(sorted,[...reverse.slice(0,6),...keys.slice(0,-6)]);
  assert.deepEqual(Array.from(tools,t=>t[0]),keys);
});

test('Switching space or account restores its own layout even after a broken entry',()=>{
  const {db,body,look,tools}=setup();
  db.set('companyA@a',JSON.stringify({color:'lake',small:true,pins:['notes','wall']}));
  db.set('companyB@a','{');
  for(const [key,first,hue,mode] of [['companyA@a','notes','lake','small'],['companyB@a','speech-edit','iris','wide'],
    ['companyA@b','speech-edit','iris','wide'],['companyA@a','notes','lake','small']]){
    look.apply(key);
    assert.equal(look.arrange(tools,key)[0][0],first);
    assert.deepEqual(body.dataset,{hue,cinema:mode});
  }
});

test('Directly reuse any example without actor IDs, media or unrelated actions',()=>{
  const {sample,state}=setup();
  for(const [idx,speakers,count] of [[0,['骑手','老板娘'],5],[1,[],4],[2,['爸爸','孩子'],4],[3,['顾客','店员'],5]]){
    state.sampleIndex=idx;
    const draft=sample();
    assert.deepEqual(Object.keys(draft),['title','format','text']);
    assert.equal(draft.format,idx===1?'口播':'短剧');
    assert.doesNotMatch(draft.text,/undefined|actorA|xiaodu|\.jpg/);
    const lines=draft.text.split('\n');
    assert.equal(lines.length,count);
    lines.forEach((line,i)=> speakers.length?assert.ok(line.startsWith(speakers[i%2]+'：')):assert.doesNotMatch(line,/：/));
  }
});

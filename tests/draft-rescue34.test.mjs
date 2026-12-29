import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const source=readFileSync(new URL('../web/draft-rescue.js',import.meta.url),'utf8');
const key='xiaodu:draft-rescue:1';
const plain=value=>JSON.parse(JSON.stringify(value));
function field(tab=new Map(),id='root'){
  let now=1800000000000,space=id,changed=false,notify,scheduled;
  const state={current_user:{id,enabled:true}};
  const body={hasAttribute:k=>k==='data-space-changed'&&changed};
  class MutationObserver{
    constructor(cb){notify=cb;}
    observe(target,options){
      assert.equal(target,body);assert.equal(options.attributeFilter[0],'data-space-changed');
    }
  }
  const window={
    sessionStorage:{
      getItem:k=>tab.get(k),removeItem:k=>tab.delete(k),setItem:(k,v)=>tab.set(k,v)
    },
    setTimeout(fn,ms){scheduled={fn,at:now+ms};return scheduled;},
    clearTimeout(token){if(token===scheduled)scheduled=null;}
  };
  runInNewContext(source,{document:{body},state,workspaceIdentity:()=>space,
    window,MutationObserver,Date:{now:()=>now}});
  return {draft:window.DraftRescue,state,tab,window,
    move(ms){now+=ms;if(scheduled&&scheduled.at<=now)scheduled.fn();},
    switchSpace(){changed=true;notify();},stale(){space='other';}
  };
}

test('刷新能找到整条未发送文字，返回值不能改写缓存，不自行恢复到输入框',()=>{
  const {draft,tab,state}=field();
  state.homeDraft='已在编辑的内容';
  const text='  我讲一个故事 👋\n就从这里开始。';
  for(let i=1;i<=text.length;i++)draft.save(null,text.slice(0,i));
  assert.equal(draft.list(null).length,1);
  assert.equal(draft.list(null,text.trim()).length,0);
  assert.equal(draft.peek(null,'另一个开场').text,text);
  draft.peek(null).text='改坏了';
  assert.equal(draft.peek(null).text,text);
  assert.equal(state.homeDraft,'已在编辑的内容');
  assert.equal(field(tab).draft.peek(null).text,text);
  assert.equal(field().draft.peek(null),null);
});

test('整段清空和逐字退格都保留退格前的版本，重新起草和回填不重复堆叠',()=>{
  const {draft}=field();
  const text='开头先让观众猜猜发生了什么';
  draft.save('p1',text);
  for(let i=text.length-1;i>=0;i--)draft.save('p1',text.slice(0,i));
  assert.deepEqual(plain(draft.list('p1')).map(r=>r.text),[text]);
  draft.save('p1','换个故事');
  draft.save('p1','');
  assert.equal(draft.peek('p1').text,'换个故事');
  draft.save('p1',text);
  assert.deepEqual(plain(draft.list('p1')).map(r=>r.text),[text,'换个故事']);
  draft.save('p1','换个故事');
  assert.equal(draft.sent('p1',' 换个故事 '),true);
  assert.equal(draft.peek('p1').text,text);
});

test('一分钟断点、大幅改写保留快照，发送回执只清对应版本和旧残段',()=>{
  const {draft,move}=field();
  draft.save('p1','一起看看');
  move(60000);
  draft.save('p1','一起看看账本');
  assert.equal(draft.list('p1').length,2);
  draft.save('p1','十秒说明原委');
  assert.equal(draft.list('p1').length,3);
  assert.equal(draft.sent('p1','一起看看账本'),true);
  assert.deepEqual(plain(draft.list('p1')).map(r=>r.text),['十秒说明原委']);
  draft.save('p1','十秒说明原委，再给个例子');
  draft.sent('p1','十秒说明原委');
  assert.equal(draft.peek('p1').text,'十秒说明原委，再给个例子');
  draft.sent('p1',draft.peek('p1').text);
  assert.equal(draft.peek('p1'),null);
});

test('整句重写不会因结尾同为句号就一起清除，改一个字也不留下零碎内容',()=>{
  const {draft}=field();
  draft.save(null,'她');
  draft.save(null,'他');
  draft.save(null,'他接到一通陌生电话。');
  draft.save(null,'送货师傅拉开了车门。');
  assert.deepEqual(plain(draft.list(null)).map(r=>r.text),['送货师傅拉开了车门。','他接到一通陌生电话。']);
  draft.sent(null,'送货师傅拉开了车门。');
  assert.equal(draft.peek(null).text,'他接到一通陌生电话。');
});

test('首页、临时创作、不同作品隔离，删除和退出不动无关浏览器数据',()=>{
  const {draft,tab}=field();
  tab.set('other-app','保留');
  for(const id of [null,'local:composer','p1','p2'])draft.save(id,'同一句');
  assert.deepEqual(plain(draft.keys()),['p2','p1','local:composer',null]);
  draft.clear('p1');
  draft.sent(null,'同一句');
  assert.deepEqual(plain(draft.keys()),['p2','local:composer']);
  assert.equal(draft.peek(undefined),null);
  assert.equal(draft.clear(undefined),false);
  draft.reset();
  assert.deepEqual([...tab],[['other-app','保留']]);
});

test('服务端身份缺失、登录账号变化和跨空间切换时拒绝读写上一空间',()=>{
  const a=field();
  a.draft.save('a','私有草稿');
  const pending=field(a.tab);
  pending.state.current_user=null;
  assert.equal(pending.draft.peek('a'),null);
  assert.equal(pending.draft.save(null,'未登录'),false);
  const b=field(a.tab,'company2');
  assert.deepEqual(plain(b.draft.keys()),[]);
  assert.equal(a.tab.has(key),false);
  b.draft.save('b','新空间录入');
  b.stale();
  assert.equal(b.draft.peek('b'),null);
  assert.equal(b.draft.save(null,'错误账号'),false);
  assert.equal(a.tab.has(key),false);
  a.draft.save(null,'不会泄漏');
  a.switchSpace();
  assert.equal(a.tab.has(key),false);
  assert.equal(a.draft.save(null,'过期页面'),false);
  a.state.current_user.enabled=false;
  assert.deepEqual(plain(a.draft.keys()),[]);
});

test('24 小时逐条过期，包括静置时和重新加载后的读取',()=>{
  const {draft,tab,move}=field();
  draft.save('p1','第一份');
  move(60000);
  draft.save('p2','第二份');
  const reopened=field(new Map(tab));
  reopened.move(86400000);
  assert.deepEqual(plain(reopened.draft.keys()),['p2']);
  move(86400000-60000);
  assert.equal(tab.get(key).includes('第一份'),false);
  assert.equal(draft.peek('p2').text,'第二份');
  move(60000);
  assert.equal(tab.has(key),false);
});

test('最多三版、全标签 24 份，只接收输入框长度范围内的纯文字',()=>{
  const {draft}=field();
  for(let i=0;i<5;i++){draft.save(null,'想法'+i);draft.save(null,'');}
  assert.deepEqual(plain(draft.list(null)).map(r=>r.text),['想法4','想法3','想法2']);
  for(let i=1;i<=24;i++)draft.save('p'+i,'第'+i+'份');
  assert.equal(draft.list(null).length,0);
  assert.equal(draft.keys().length,24);
  assert.equal(draft.save('p1','好'.repeat(2000)),true);
  assert.equal(draft.save('p1','好'.repeat(2001)),false);
  assert.equal(draft.save('p1',{text:'附件',image:'私有路径'}),false);
  assert.equal(draft.save('p1',['不能折算成文字']),false);
  assert.equal(draft.peek('p1').text.length,2000);
  assert.equal(draft.save('','不可用'),false);
});

test('浏览器储存损坏、被禁用或容量不足时不妨碍创作',()=>{
  const {draft,tab,window}=field();
  tab.set(key,'{');
  assert.equal(draft.peek(null),null);
  assert.equal(tab.has(key),false);
  draft.save(null,'原来的输入');
  window.sessionStorage.setItem=()=>{throw Error('quota');};
  assert.equal(draft.save(null,'新输入'),false);
  assert.equal(draft.peek(null).text,'原来的输入');
  Object.defineProperty(window,'sessionStorage',{get(){throw Error('blocked');}});
  assert.equal(draft.save(null,'无法存入'),false);
  assert.deepEqual(plain(draft.keys()),[]);
  assert.equal(draft.reset(),false);
});

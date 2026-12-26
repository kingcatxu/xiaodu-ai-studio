import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {ShotRhythm} from '../web/shot-rhythm.js';

const window={};
runInNewContext(readFileSync(new URL('../web/rework.js',import.meta.url),'utf8'),{window});
const {analyze,infer,castRows,suggestCast}=window.ReworkStudio;

test('双人短剧按停顿和换行拆镜，保留句末引号、问号与数字',()=>{
  const text='小李：我问他：“8:30 就到？”他点了头。\r\n老陈：再给他打个电话吧。';
  assert.equal(infer(text),'短剧');
  const group=analyze(text,'短剧');
  assert.equal(group.rows.length,3);
  assert.equal(group.rows[0].text,'我问他：“8:30 就到？”');
  assert.equal(group.rows[2].role,'老陈');
  assert.equal(analyze(text,'短剧',false).rows.length,2);
  assert.equal(infer('8:30，我刚出门。\n我心想：还早呢。'),'口播');
});
test('超过口播镜数自动合并相邻短句，不删字不改变顺序',()=>{
  const text=Array.from({length:22},(_,i)=>'第'+(i+1)+'次去看海。').join('');
  const a=analyze(text,'口播');
  assert.equal(a.rows.length,10);
  assert.equal(a.merged,12);
  assert.equal(a.rows.map(r=>r.text).join(''),text);
  assert.throws(()=>analyze(('好。\n').repeat(11),'口播',false),/10 镜/);
  assert.throws(()=>analyze(('年'.repeat(91)+'。\n').repeat(11),'口播'),/分集/);
});
test('短剧缺说话者、超过角色上限、超长行和链接都不能直接建作品',()=>{
  for(const [text,error] of [['店员：请拿好。\n没人说这句话',/第 2 行/],['李：好。',/2 到 6/],['https://example.com/',/原文/],['李：'+'字'.repeat(121),/120/],
    [Array.from('甲乙丙丁戊己庚',s=>s+'：你好').join('\n'),/2 到 6/],
    ['A：好。\nB：好。\n'.repeat(31),/60 镜/]])assert.throws(()=>analyze(text,'短剧'),error);
});
test('先保留点名的演员和上次选角，剩余角色补齐，不准同一人扮演两角',()=>{
  const actors=[{id:'a',name:'阿文'},{id:'b',name:'小张',role:'店员'}];
  const {rows,roles}=analyze('顾客：多少钱？\n阿文：我看一眼。','短剧');
  const map=suggestCast(roles,actors,new Map());
  assert.equal(map.get('阿文'),'a');
  assert.equal(castRows(rows,map)[0].actor_id,'b');
  assert.equal(suggestCast(roles,actors,new Map([['阿文','b']])).get('顾客'),'a');
  assert.throws(()=>castRows(rows,new Map()),/演员/);
  map.set('顾客','a');
  assert.throws(()=>castRows(rows,map),/同一位/);
});
test('景别和表演提示跟随问句、回应、转折和结尾，不改台词',()=>{
  const {rows}=analyze('老板：真到账了？\n店员：我看见短信了。\n老板：可是谁给你发的？\n店员：我得再查一下。','短剧');
  const before=JSON.stringify(rows),cues=ShotRhythm.plan(rows,'短剧');
  assert.equal(cues.map(c=>c.beat).join(','),'开场追问,回应,转折,收尾');
  assert.equal(JSON.stringify(rows),before);
  assert.match(cues[1].action,/吸气/);
});

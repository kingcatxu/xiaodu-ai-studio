import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const window={};
runInNewContext(readFileSync(new URL('../web/content-calendar.js',import.meta.url),'utf8'),{window,TextEncoder});
const {dates,addDays,monthStart,filtered,writingText,calendarText,validate}=window.ContentCalendar;
const sample={title:'小店的第一天',brief:'从第一碗面说起。',kind:'post',status:'draft',date:'2028-02-29',time:'08:20',updated_at:'2027-06-01',id:'plan_123',revision:2};
const inbox={...sample,id:'plan_456',date:'',time:''};
const deleted={...sample,deleted_at:'2026-01-01',id:'plan_789'};

test('日历按当地日期从周一排到周日，支持四至六周、闰月与跨年',()=>{
  assert.equal(dates('2021-02-01').length,28);
  const leap=dates('2028-02-29');
  assert.equal(leap[0],'2028-01-31');
  assert.equal(leap.at(-1),'2028-03-05');
  assert.equal(dates('2026-03-01').length,42);
  assert.equal(monthStart('2026-01-31',1),'2026-02-01');
  assert.equal(monthStart('2026-01-31',-1),'2025-12-01');
  assert.equal(addDays('2028-12-31',1),'2029-01-01');
  assert.equal(addDays('2028-03-01',-1),'2028-02-29');
});
test('时间必须有日期，文字长度和实际公历日期都要合法',()=>{
  for(const row of [sample,inbox,{...sample,time:'00:00'},{...sample,time:'23:59'}])assert.equal(validate(row),'');
  for(const bad of [{time:'24:00'},{time:'13:60'},{date:''},{date:'2026-02-29'},{date:'2026-04-31'},{date:'0000-05-01'},{title:'  '},{title:'字'.repeat(81)},{brief:'字'.repeat(2001)}])assert.ok(validate({...sample,...bad}));
});
test('多词可跨标题和正文查找，未排期和回收站互不混淆',()=>{
  const list=[inbox,deleted,sample,{...sample,id:'plan_abc',title:'AI 访谈',kind:'video',time:'08:00'}];
  const ids=q=>filtered(list,q).map(t=>t.id);
  assert.deepEqual(ids({}),['plan_abc',sample.id,inbox.id]);
  assert.deepEqual(ids({term:' 小店  一碗   图文',stage:'draft',kind:'post'}),[sample.id,inbox.id]);
  assert.deepEqual(ids({term:'ＡＩ 视频',kind:'video'}),['plan_abc']);
  assert.deepEqual(ids({view:'inbox'}),[inbox.id]);
  assert.deepEqual(ids({view:'trash'}),[deleted.id]);
  assert.deepEqual(ids({stage:'published'}),[]);
  assert.equal(list[0],inbox);
});
test('视频和图文的创作框都带上主题，已有标题不重复',()=>{
  assert.equal(writingText(sample),sample.title+'\n\n'+sample.brief);
  assert.equal(writingText({...sample,brief:'  '}),sample.title);
  const brief=sample.title+'\n开业第一单';
  assert.equal(writingText({...sample,brief}),brief);
});
test('导出只含已排期的有效条目，日期和时间采用当地时钟',()=>{
  const row={...inbox,date:'2028-03-01'};
  const s=calendarText([sample,row,inbox,deleted],new Date('2027-01-02T01:02:03Z'));
  assert.equal(s.split('BEGIN:VEVENT').length,3);
  assert.match(s,/UID:plan_123@xiaodu.zidutax.com\r\nDTSTAMP:20270102T010203Z\r\nSEQUENCE:2/);
  assert.match(s,/DTSTART:20280229T082000\r\n/);
  assert.match(s,/DTSTART;VALUE=DATE:20280301\r\n/);
  assert.doesNotMatch(s,/plan_789/);
  assert.ok(s.endsWith('END:VCALENDAR\r\n'));
});
test('日历文本转义换行和分隔符，中文与表情按 UTF-8 字节折行',()=>{
  const title='📷面馆'.repeat(24);
  const s=calendarText([{...sample,title,brief:'第一行,\r\nEND:VEVENT\n第二行;\\'}]);
  assert.ok(s.split('\r\n').every(v=>Buffer.byteLength(v)<=75));
  assert.ok(!s.includes('\uFFFD'));
  assert.equal(s.split('\r\nEND:VEVENT').length,2);
  const raw=s.replaceAll('\r\n ','');
  assert.ok(raw.includes(title));
  assert.ok(raw.includes('第一行\\,\\nEND:VEVENT\\n第二行\\;\\\\'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=file=>readFileSync(new URL('../web/'+file+'.js',import.meta.url),'utf8');
const code=source('voice-lab'),window={};
runInNewContext(code,{window});
const {polish,measure,wave,checkFile,nameFor}=window.VoiceLab;
const rate=24000;
const tone=(amplitude,hz=320,seconds=1)=>Float32Array.from({length:rate*seconds},(_,i)=>Math.sin(i/rate*2*Math.PI*hz)*amplitude);
const rms=track=>measure([track],rate).rms;

test('精修只在本机工作，不上传、录制或持久化',()=>{
  assert.doesNotMatch(code,/\b(fetch|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|MediaRecorder|getUserMedia|WebSocket|indexedDB)\b/);
  assert.match(source('take-booth'),/VoiceLab.open\(\{blob:take.blob/);
  assert.match(source('media-library'),/VoiceLab.open\(\{valid,name:asset.name,read/);
  assert.doesNotThrow(()=>window.VoiceLab.open({valid:()=>false}));
});
test('关闭全部效果后精确还原，处理不改变输入',()=>{
  const a=tone(.1),before=a.slice();
  const [b]=polish([a],rate,{level:false,rumble:false,quiet:false});
  assert.notEqual(a,b);assert.deepEqual(Array.from(b),Array.from(before));
  polish([a],rate);assert.deepEqual(a,before);
});
test('削低频对低频嗡鸣作用更大，较高频段能保留',()=>{
  const opts={level:false,quiet:false};
  const lo=tone(.5,20),hi=tone(.5,600);
  assert.ok(rms(polish([lo],rate,opts)[0])<rms(lo)*.15);
  assert.ok(rms(polish([hi],rate,opts)[0])>rms(hi)*.97);
});
test('轻声与重音差距变小，突发尖峰压到上限以下，左右声道使用同一条变化曲线',()=>{
  const a=tone(.06,440,4);a.set(tone(.5,440,2),rate*2);a[rate*3]=1.2;
  const b=a.map(x=>x/2);
  const [l,r]=polish([a,b],rate,{rumble:false,quiet:false});
  const ratio=t=>rms(t.slice(3*rate))/rms(t.slice(rate,rate*2));
  assert.ok(ratio(l)<ratio(a)*.8);
  assert.ok(measure([l],rate).peak<=.892);
  assert.ok(l.every((x,i)=>x===2*r[i]));
});
test('停顿中的噪声变小，正常说话音量保留',()=>{
  const a=tone(.3,380,4);
  a.set(tone(.003,220,2),rate);
  const [b]=polish([a],rate,{level:false,rumble:false});
  const center=x=>rms(x.slice(rate*1.5,rate*2.5));
  assert.ok(center(b)<center(a)*.4);
  assert.ok(rms(b.slice(0,rate*.8))>rms(a.slice(0,rate*.8))*.98);
});
test('全静音不会放大，拒绝无效采样和多声道',()=>{
  const blank=new Float32Array(500);
  assert.equal(measure(polish([blank],rate),rate).peak,0);
  assert.throws(()=>measure([new Float32Array([NaN])],rate),/异常/);
  assert.throws(()=>measure([blank,blank,blank],rate),/单声道/);
  assert.throws(()=>wave([blank,blank.slice(1)],rate),/双声道/);
});
test('WAV 选段长度按采样点精确计算，PCM 正负满幅饱和且双声道交织',()=>{
  const left=new Float32Array([0,-2,.5,.1]),right=new Float32Array([0,2,-.5,.2]);
  const data=Buffer.from(wave([left,right],rate,1,3));
  assert.equal(data.length,52);assert.equal(data.subarray(0,4).toString(),'RIFF');
  assert.equal(data.readUInt32LE(4),data.length-8);assert.equal(data.subarray(8,16).toString(),'WAVEfmt ');
  assert.equal(data.readUInt16LE(20),1);assert.equal(data.readUInt16LE(22),2);
  assert.equal(data.readUInt32LE(24),rate);assert.equal(data.readUInt32LE(28),rate*4);
  assert.equal(data.readUInt16LE(34),16);assert.equal(data.readUInt32LE(40),8);
  assert.deepEqual([44,46,48,50].map(i=>data.readInt16LE(i)),[-32768,32767,16384,-16384]);
  assert.throws(()=>wave([left],rate,1,1),/起点/);
  assert.throws(()=>wave([left],rate,0,5),/起点/);
});
test('限制单个文件大小，导出文件名保留选择范围和试听版本',()=>{
  checkFile({name:'读取.M4A',size:160*1024*1024});
  assert.throws(()=>checkFile({name:'空.mp4',size:0}),/160/);
  assert.throws(()=>checkFile({name:'大.mp4',size:160*1024*1024+1}),/160/);
  assert.throws(()=>checkFile({name:'music.wav.exe',size:4000}),/WAV/);
  assert.equal(nameFor('读稿/一.mp4',.5,1.25,true),'读稿_一-精修-0.50-1.25.wav');
  assert.match(nameFor('试音.wav',1,9,false),/原声/);
});

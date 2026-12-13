import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CloudJobs} from '../worker/jobs.js';
import {CloudVoicePadding as padding} from '../worker/voice-padding.js';

const text=s=>new TextEncoder().encode(s);
const frames=(bytes,mime)=>CloudJobs.audioDuration(bytes,mime);
const check=(input,mime)=>{
  const unchanged=new Uint8Array(input);
  const r=padding.pad(input,mime);
  assert.ok(r);
  assert.deepEqual(new Uint8Array(input),unchanged);
  assert.ok(r.duration>=2&&r.duration<=2.15);
  assert.ok(Math.abs(frames(r.bytes,mime)-r.duration)<1e-9);
  assert.ok(Math.abs(frames(input,mime)-r.original_duration)<1e-9);
  assert.equal(padding.pad(r.bytes,mime),null);
  return r;
};

// 160 kbps, MPEG-2 Layer III, mono, 24 kHz. Same header and frame count
// as a 1.872 s voice response. Include the service's ID3v2 prefix.
function tts(count=78){
  const b=new Uint8Array(45+count*480);
  b.set([73,68,51,4,0,0,0,0,0,35]);
  for(let p=45;p<b.length;p+=480)b.set([255,243,228,196],p);
  return b;
}

test('short Doubao MP3 receives nine real, independent silent frames',()=>{
  const b=tts(),{bytes,duration,padding_ms}=check(b,'audio/mpeg');
  assert.equal(bytes.length,41805);
  assert.equal(duration,2.088);
  assert.equal(padding_ms,216);
  assert.deepEqual(bytes.subarray(0,b.length),b);
  for(let p=b.length;p<bytes.length;p+=480){
    assert.deepEqual([...bytes.subarray(p,p+4)],[255,243,228,196]);
    assert.equal(bytes.subarray(p+4,p+480).every(x=>!x),true);
  }
});

test('a real MPEG-1 voice sample, ID3 tags and unaligned buffers retain every speech byte',()=>{
  const voice=readFileSync(new URL('../assets/seed/演员/店主/台词试听.mp3',import.meta.url));
  const input=Buffer.concat([Buffer.alloc(3),voice,Buffer.from('TAG'),Buffer.alloc(125)]).subarray(3);
  const {bytes}=check(input,'audio/mp3');
  assert.deepEqual(bytes.subarray(0,voice.length),new Uint8Array(voice));
  assert.deepEqual(bytes.subarray(-128),new Uint8Array(input.subarray(-128)));
});

test('Xing frame counts, byte totals and index track the longer file',()=>{
  const b=tts(),info=45+4+9;
  b.set(text('Xing'),info);
  new DataView(b.buffer).setUint32(info+4,7);
  const {bytes}=check(b,'audio/mpeg'),view=new DataView(bytes.buffer);
  assert.equal(view.getUint32(info+8),(bytes.length-45)/480-1);
  assert.equal(view.getUint32(info+12),bytes.length-45);
  assert.ok(bytes[info+16+99]>240);
  assert.deepEqual(bytes.subarray(525,b.length),b.subarray(525));
});

function wave({bits=16,channels=1,count=8000}={}){
  const align=bits/8*channels,n=count*align,tail=44+n+n%2;
  const b=new Uint8Array(tail+12),v=new DataView(b.buffer);
  for(const [p,s] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data'],[tail,'fact']])b.set(text(s),p);
  for(const [p,x] of [[4,b.length-8],[16,16],[24,8000],[28,8000*align],[40,n],[tail+4,4],[tail+8,count]])v.setUint32(p,x,true);
  for(const [p,x] of [[20,1],[22,channels],[32,align],[34,bits]])v.setUint16(p,x,true);
  b.fill(43,44,44+n);
  return b;
}

test('WAV silence preserves samples and updates trailing metadata at the correct chunk boundary',()=>{
  for(const opts of [{bits:8,count:7999},{bits:16,channels:2,count:7800},{bits:24,count:8001}]){
    const b=wave(opts),align=opts.bits/8*(opts.channels||1),originalEnd=44+opts.count*align;
    const {bytes}=check(b,'audio/wav'),v=new DataView(bytes.buffer);
    assert.deepEqual(bytes.subarray(44,originalEnd),b.subarray(44,originalEnd));
    assert.equal(v.getUint32(4,true),bytes.length-8);
    assert.equal(v.getUint32(40,true),16640*align);
    assert.equal(v.getUint32(bytes.length-4,true),16640);
    assert.deepEqual(bytes.subarray(-12,-8),text('fact'));
    assert.ok(bytes.subarray(originalEnd,-12).every(sample=>sample===(opts.bits===8?128:0)));
  }
});

test('no extension or inferred success for long, malformed or unsupported media',()=>{
  const bad=tts();bad[45+480]=0;
  for(const b of [tts(84),tts(1),tts().subarray(0,-1),bad,Uint8Array.of(1,2,3),new Uint8Array(100)])assert.equal(padding.pad(b,'audio/mpeg'),null);
  const compressed=wave();compressed[20]=6;
  for(const b of [wave({count:16000}),compressed,wave().subarray(0,-2),tts()])assert.equal(padding.pad(b,'audio/wav'),null);
  assert.equal(padding.pad(tts(),'audio/aac'),null);
});

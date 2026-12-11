import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {inspectMP4} from '../worker/mp4.js';

const audioVideo=await readFile(new URL('./fixtures/native-audio.mp4',import.meta.url));
const silentVideo=await readFile(new URL('./fixtures/silent-video.mp4',import.meta.url));

test('real H264/AAC MP4 reports its actual video clock, dimensions and audio track',()=>{
  const result=inspectMP4(audioVideo);
  assert.equal(result.duration,1);
  assert.equal(result.width,180);assert.equal(result.height,320);
  assert.equal(result.has_audio,true);assert.equal(result.audio_duration,1);
  assert.equal(result.video_codec,'avc1');assert.equal(result.audio_codec,'mp4a');
  assert.equal(result.video_frames,24);assert.equal(result.fps,24);
});

test('a successful but silent provider video is distinguishable from native voiced output',()=>{
  const result=inspectMP4(silentVideo);
  assert.equal(result.has_audio,false);assert.equal(result.audio_codec,null);
  assert.equal(result.video_frames,24);assert.equal(result.duration,1);
});

test('an empty audio track is not accepted as a voiced result',()=>{
  const emptyTrack=Buffer.from(audioVideo);
  const tkhd=emptyTrack.lastIndexOf(Buffer.from('tkhd'))+4;
  const mdhd=emptyTrack.lastIndexOf(Buffer.from('mdhd'))+4;
  const stts=emptyTrack.lastIndexOf(Buffer.from('stts'))+4;
  emptyTrack.writeUInt32BE(0,tkhd+20);
  emptyTrack.writeUInt32BE(0,mdhd+16);
  emptyTrack.writeUInt32BE(0,stts+4);
  const result=inspectMP4(emptyTrack);
  assert.equal(result.has_audio,false);assert.equal(result.audio_duration,0);assert.equal(result.audio_samples,0);
});

test('metadata parser honors Uint8Array offsets without copying the full media',()=>{
  const wrapped=new Uint8Array(audioVideo.length+31);wrapped.set(audioVideo,17);
  assert.deepEqual(inspectMP4(wrapped.subarray(17,17+audioVideo.length)),inspectMP4(audioVideo));
});

test('truncation and malformed clocks are rejected rather than replaced by request values',()=>{
  for(const length of [0,4,12,80,audioVideo.length-1])assert.throws(()=>inspectMP4(audioVideo.subarray(0,length)),error=>error.provider_code==='invalid_mp4_metadata');
  const invalidClock=Buffer.from(audioVideo),mvhd=invalidClock.indexOf(Buffer.from('mvhd'));
  assert.ok(mvhd>0);invalidClock.writeUInt32BE(0,mvhd+4+12);
  assert.throws(()=>inspectMP4(invalidClock),/时间基准为零/);
  const invalidSize=Buffer.from(audioVideo);invalidSize.writeUInt32BE(0xffffffff,0);
  assert.throws(()=>inspectMP4(invalidSize),/媒体盒长度/);
});

test('portrait display rotation is read from the actual track matrix',()=>{
  const rotated=Buffer.from(audioVideo),tkhd=rotated.indexOf(Buffer.from('tkhd'))+4;
  rotated.writeInt32BE(0,tkhd+40);rotated.writeInt32BE(65536,tkhd+44);
  rotated.writeInt32BE(-65536,tkhd+52);rotated.writeInt32BE(0,tkhd+56);
  const result=inspectMP4(rotated);assert.equal(result.width,320);assert.equal(result.height,180);
});

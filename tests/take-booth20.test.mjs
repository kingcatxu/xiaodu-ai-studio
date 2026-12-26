import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=name=>readFileSync(new URL('../web/'+name+'.js',import.meta.url),'utf8');
const code=source('take-booth');
const window={};
runInNewContext(code,{window});
const B=window.XiaoduTakeBooth;

test('提词录制只在本机处理，不读屏、不联网、不持久化',()=>{
  assert.doesNotMatch(code,/\b(fetch|XMLHttpRequest|sendBeacon|getDisplayMedia|captureStream|localStorage|sessionStorage|indexedDB|WebSocket)\b/);
  assert.equal(code.match(/getUserMedia\(/g).length,1);
  assert.equal(B.open({rows:[]}),null);
  assert.equal(B.open({rows:[{}],valid:()=>false}),null);
  B.close();
});

test('首页直达复用排练的当前稿、角色、分屏和空间校验，不覆盖正在录制的窗口',()=>{
  const api={};
  let data,closed=0;
  const booth={close(){closed++},open(input){data=input;this.active={};return this.active}};
  api.XiaoduTakeBooth=booth;
  runInNewContext(source('rehearsal'),{window:api});
  const project={script:{title:'小店',body:'李姐：这份账单怎么来的？\n老张：我去查查。'},scenes:[{text:'旧版提词'}]};
  const valid=()=>true;
  const input={project,actors:[{id:'1',name:'李姐'},{id:'2',name:'老张'}],record:true,space:'demo',valid};
  const opened=api.XiaoduRehearsal.open(input);
  assert.equal(data.title,'小店');
  assert.equal(data.space,'demo');
  assert.equal(data.valid,valid);
  const pages=data.paginate(data.rows,'老张',12);
  assert.equal(pages.length,1);
  assert.equal(pages[0].text,'我去查查。');
  assert.equal(api.XiaoduRehearsal.open(input),opened);
  assert.equal(closed,1);
  api.XiaoduRehearsal.close();
  assert.equal(closed,2);
});

test('下载名与实际录制类型匹配，去除不安全的文件名字符',()=>{
  for(const [type,video,extension] of [
    ['video/mp4;codecs=avc1.42E01E,mp4a.40.2',true,'mp4'],
    ['video/webm;codecs=vp8,opus',true,'webm'],
    ['audio/mp4',false,'m4a'],['audio/webm',false,'webm'],['audio/ogg',false,'ogg']
  ]){
    const name=B.filename('小店/?<>:*|\n',{number:2,video,blob:{type}});
    assert.doesNotMatch(name,/[\\/<>:*?|\n]/u);
    assert.ok(name.endsWith((video?'视频':'录音')+'-02.'+extension));
  }
});

test('不转换原始设备流，浏览器拒绝首选编码时切到下一种或默认编码',()=>{
  const stream={};
  class Recorder{
    static isTypeSupported(){return true}
    constructor(input,options){
      this.input=input;
      if(options?.mimeType.includes('mp4'))throw Error('unsupported');
      this.mime=options?.mimeType;
    }
  }
  const video=B.makeRecorder(stream,true,Recorder);
  assert.equal(video.input,stream);
  assert.match(video.mime,/^video\/webm/);
  const audio=B.makeRecorder(stream,false,Recorder);
  assert.equal(audio.input,stream);
  assert.match(audio.mime,/^audio\//);
  Recorder.isTypeSupported=()=>false;
  assert.equal(B.makeRecorder(stream,false,Recorder).mime,undefined);
});

test('说明权限、设备和占用错误，每个媒体轨道均能关闭',()=>{
  assert.match(B.explain({name:'NotAllowedError'}),/权限/);
  assert.match(B.explain({name:'NotFoundError'}),/连接/);
  assert.match(B.explain({name:'NotReadableError'}),/占用/);
  const stops=[];
  B.release({getTracks:()=>['video','audio'].map(type=>({stop(){stops.push(type)}}))});
  B.release(null);
  assert.deepEqual(stops,['video','audio']);
});

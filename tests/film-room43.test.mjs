import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={};
runInNewContext(readFileSync(new URL('../web/film-room.js',import.meta.url),'utf8'),{window});
const {spans,cuts,clock}=window.FilmRoom;
test('对比仅允许成片路径与真实关联视频，不重复同一文件',()=>{
  const ref={kind:'reference',id:'asset_ab',status:'completed',result:{name:'演绎版.mp4',video_url:'/media/uploads/asset_ab.mp4',output_revision:1}};
  const clip={kind:'render',id:'job_ok',status:'completed',result:{video_url:'/media/outputs/job_ok/video.webm'}};
  const versions=cuts([ref,ref,{...ref,id:'asset_different'},clip,{...ref,status:'running'},
    {...clip,result:{video_url:'https://example.org/video.mp4'}},{...clip,result:{video_url:'/media/uploads/asset_c.mp4'}}],
    [{id:'asset_ab',reference_shots:[2]}]);
  assert.equal(versions.length,2);
  assert.equal(versions[0].name,'演绎版');
  assert.deepEqual(versions[0].marks,[2]);
  assert.equal(versions[1].ref,false);
});
test('同稿台词限制在两片共同区间内，跨稿和错误时间不套用镜头',()=>{
  const project={revision:1,scenes:[{text:'甲'},{text:'乙'},{text:'丙'}],script:{replay:{spans:[[0,10],[10,18],[18,24]]}}};
  const pair=[{rev:1,marks:[]},{rev:1,marks:[2]}];
  const lines=spans(project,pair,16);
  assert.equal(lines.length,2);
  assert.equal(lines[1].text,'乙');
  assert.equal(lines[1].end,16);
  assert.equal(lines[1].marked,true);
  assert.equal(clock(125.7),'02:05');
  assert.equal(spans({...project,revision:2},pair,24).length,0);
  project.script.replay.spans[1][0]=7;
  assert.equal(spans(project,pair,24).length,0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { harness } from './creative-ui-harness.mjs';

function room(file){
  const h=harness(),doc=h.box.document;
  h.box.window.removeEventListener=()=>{};
  h.run(readFileSync(new URL('../web/'+file+'.js',import.meta.url),'utf8'));
  const $=s=>doc.body.querySelector(s);
  const fire=(s,t='click')=>{
    const element=$(s);
    return h.events.get(element.key+':'+t)({target:element,stopPropagation(){},preventDefault(){}});
  };
  const set=(s,value,event='change')=>{$(s).value=value;fire(s,event);};
  return {h,$,set,fire,window:h.box.window};
}
const actors=[{id:'a',name:'林姐'},{id:'b',name:'阿杰'}];

test('one-line stops do not interrupt a long cue halfway across a narrow screen',async()=>{
  const {h,$,window,fire}=room('rehearsal');
  window.XiaoduRehearsal.open({actors,project:{script:{body:'林姐：'+'喝'.repeat(36)+'\n阿杰：好'}}});
  $('.rh-cue').clientWidth=220;$('.rh-cue').clientHeight=92;
  h.events.get('window:resize')();
  assert.match($('.rh-index').textContent,/第 1 \/ 2 句 · 1\//);
  fire('[data-rh=step]');fire('[data-rh=play]');
  await h.tick(4500);
  assert.equal($('[data-rh=play]').title,'暂停');
  await h.tick(4100);
  assert.equal($('.rh-cue p').textContent,'好');
  assert.equal($('[data-rh=play]').title,'继续');
});

test('picking a line and switching roles preserves its source, even for repeated text',()=>{
  const {$,window,set}=room('rehearsal');
  window.XiaoduRehearsal.open({actors,project:{script:{body:'林姐：昨天\n阿杰：好\n林姐：今天\n阿杰：好'}}});
  set('.rh-picker select','2');
  set('.rh-role select','阿杰');
  assert.equal($('.rh-picker select').value,'3');
  assert.match($('.rh-context b').textContent,/今天/);
  set('.rh-role select','');
  assert.equal($('.rh-index').textContent,'第 4 / 4 句');
});

test('shot loop repeats the selected shot, then resumes the sequence on release',async()=>{
  const {$,window,h,fire}=room('shot-preview');
  window.XiaoduShotPreview.open({project:{scenes:[{text:'开头',duration:.5},{text:'结尾',duration:1}]}});
  fire('.sp-repeat');fire('[data-sp=play]');await h.tick(700);
  assert.equal($('.sp-subtitles p').textContent,'开头');
  fire('.sp-repeat');await h.tick(650);
  assert.equal($('.sp-subtitles p').textContent,'结尾');
  fire('.sp-repeat');await h.tick(1200);
  assert.equal($('.sp-subtitles p').textContent,'结尾');
  assert.equal($('[data-sp=play]').title,'暂停');
  window.XiaoduShotPreview.close();
  assert.equal(h.timers.size,0);
});

test('removed media is never previewed or used as a rough-cut export source',()=>{
  const input={project:{scenes:[{id:'s',asset_id:'a',text:'<b>开头</b> --> 新行',duration:2}],clips:[{track:'video',scene_id:'s',asset_id:'a',duration:2,start:0}]},
    assets:[{id:'a',kind:'video',url:'/media/uploads/a.mp4',deleted_at:'yesterday'}]};
  const {$,window}=room('shot-preview');
  window.XiaoduShotPreview.open(input);
  assert.equal($('video'),null);
  const cut=room('paper-cut').window.XiaoduPaperCut;
  const view=cut.editor(cut.source(input)).snapshot();
  assert.equal(view.exportable,false);
  assert.equal(cut.subtitles(view).match(/-->/gu).length,1);
  assert.doesNotMatch(cut.subtitles(view),/<b>/);
});

test('caption corrections keep timings, recover locally and cannot erase a cue silently',async()=>{
  const {$,window,fire,set}=room('delivery-kit');
  const kit=window.XiaoduDeliveryKit;
  const project={revision:4,script:{title:'作品'},scenes:[{text:'原句',duration:3.575}]};
  const field='.dk-correction textarea';
  kit.open({project});fire('.dk-edit');
  set(field,'  ','input');
  assert.equal($('.dk-zip').disabled,true);
  assert.equal($('.dk-download').disabled,true);
  set(field,'校对后','input');
  fire('#dk-copy');set('.dk-text','我的简介','input');
  kit.close();kit.open({project});
  assert.equal($(field).value,'校对后');
  fire('#dk-copy');assert.equal($('.dk-text').value,'我的简介');
  fire('#dk-captions');fire('.dk-edit');
  await fire('.dk-clipboard');
  assert.match($('.dk-text').value,/00:00:03,575\r\n校对后/);
  assert.equal(project.scenes[0].text,'原句');
  kit.close();project.revision++;kit.open({project});
  assert.equal($(field),null);
  fire('.dk-edit');assert.equal($(field).value,'原句');
  set(field,'临时修改','input');fire('.dk-correction button');
  assert.equal($(field).value,'原句');
});

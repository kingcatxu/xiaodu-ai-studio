import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {Blob,File} from 'node:buffer';

const env={window:{},TextEncoder,TextDecoder,Blob};
for(const name of ['join-project','clip-join']){
  vm.runInNewContext(readFileSync(new URL('../web/'+name+'.js',import.meta.url),'utf8'),env);
}
const {ClipJoin:join,JoinProject:port}=env.window;
const source=Buffer.from('000000146674797069736f6d0000000069736f6d','hex');
const file=new Blob([source]);
const clip=(duration=1,kind=null,d=.6)=>({
  start:0,end:duration,duration,file,name:'test.mp4',fill:true,focus:.5,sound:true,
  transition:kind?{kind,duration:d}:null
});
const project=clips=>port.pack(clips,'9:16',0).then(blob=>new File([blob],'test.xdcut'));

test('直切不增加渲染，也不改变旧工程格式',async()=>{
  for(const n of [1,2]){
    const movie=await project(Array.from({length:n},()=>clip()));
    assert.equal(await movie.slice(0,8).text(),'XDCUT00'+n);
    const data=await port.read(movie);
    const target={duration:1,audio:true,player:{},transition:{kind:'slide',duration:1}};
    port.apply(target,data.clips[0]);
    assert.equal(target.transition,null);
    const {clips}=join.schedule(data.clips);
    assert.equal(join.phase(clips,0,.96),null);
    assert.equal(join.phase(clips,n-1,0),null);
  }
});

test('转场不会挪动原片、改变原声开关或改变音视频长度',()=>{
  const items=[clip(1.017),{...clip(2,'wipe'),start:.251,sound:false},clip(1.03,'dip')];
  const ref=join.schedule(items.map(c=>({...c,transition:null})));
  const edit=join.schedule(items);
  assert.equal(edit.seconds,3.796);
  assert.equal(edit.seconds,ref.seconds);
  edit.clips.forEach((c,i)=>{
    const {transition,...rest}=c;
    const {transition:old,...expected}=ref.clips[i];
    assert.deepEqual(rest,expected);
  });
});

test('转场包住切口，两边各占一半',()=>{
  const {clips}=join.schedule([clip(),clip(1,'blend',.8)]);
  assert.equal(join.phase(clips,0,.59),null);
  const left=join.phase(clips,0,.8);
  assert.equal(left.incoming,false);
  assert.ok(Math.abs(left.p-.25)<1e-8);
  const middle=join.phase(clips,1,0);
  assert.equal(middle.kind,'blend');
  assert.equal(middle.incoming,true);
  assert.equal(middle.p,.5);
  assert.equal(join.phase(clips,1,.2).p,.75);
  assert.equal(join.phase(clips,1,.4),null);
});

test('短镜头两侧效果自动收短，互不重叠，原设置不变',()=>{
  const items=[clip(),clip(.2,'zoom',1.2),clip(1,'dip',1)];
  const {clips}=join.schedule(items);
  assert.equal(clips[1].transition.duration,.2);
  assert.equal(clips[2].transition.duration,.2);
  assert.equal(join.phase(clips,1,.08).kind,'zoom');
  assert.equal(join.phase(clips,1,.10),null);
  assert.equal(join.phase(clips,1,.12).kind,'dip');
  assert.equal(items[1].transition.duration,1.2);
  assert.equal(items[2].transition.duration,1);
});

test('保存五种转场，重开恢复逐切口样式与时长，共用源片只写一次',async()=>{
  const items=[clip(),clip(1,'blend',.2),clip(1,'slide'),clip(1,'wipe',1.2),clip(1,'dip'),clip(1,'zoom'),clip()];
  const movie=await project(items),bytes=Buffer.from(await movie.arrayBuffer());
  assert.equal(bytes.toString('ascii',0,8),'XDCUT003');
  assert.ok(bytes.subarray(12+bytes.readUInt32LE(8)).equals(source));
  const data=await port.read(movie);
  data.clips.forEach((stored,i)=>{
    assert.strictEqual(stored.file,data.clips[0].file);
    const target={duration:1,audio:true,player:{}};
    port.apply(target,stored);
    assert.deepEqual(target.transition&&{...target.transition},items[i].transition);
  });
});

test('拒绝伪造的转场、非法时长和第一段入口效果',async()=>{
  const bytes=Buffer.from(await (await project([clip(),clip(1,'slide')])).arrayBuffer());
  const end=12+bytes.readUInt32LE(8);
  function tamper(value,index=1){
    const info=JSON.parse(bytes.toString('utf8',12,end));
    info.clips[index].transition=value;
    const meta=Buffer.from(JSON.stringify(info)),header=Buffer.from(bytes.subarray(0,12));
    header.writeUInt32LE(meta.length,8);
    return new File([header,meta,bytes.subarray(end)],'bad.xdcut');
  }
  for(const kind of ['cut','constructor','__proto__','unknown',['slide'],null]){
    await assert.rejects(port.read(tamper({kind,duration:.6})),/转场参数/);
  }
  for(const duration of [.199,1.201,NaN,'0.6',.55555]){
    await assert.rejects(port.read(tamper({kind:'blend',duration})),/转场参数/);
  }
  await assert.rejects(port.read(tamper({kind:'blend',duration:.6,x:1})),/转场参数/);
  await assert.rejects(port.read(tamper({kind:'blend',duration:.6},0)),/转场参数/);
});

test('中点合成的透明度、横推位置、擦除边缘与变焦范围',()=>{
  function render(kind){
    const calls=[];
    const ctx={
      canvas:{width:720,height:1280},globalAlpha:1,
      save(){calls.push('save');},restore(){calls.push('restore');},
      drawImage(img,x,y,w,h){calls.push([img,this.globalAlpha,x,y,w,h]);},
      beginPath(){},clip(){},rect(...r){calls.push(['rect',...r]);},
      fillRect(){calls.push('black');}
    };
    join.blend(ctx,'a','b',kind,.5);
    assert.equal(calls.shift(),'save');
    assert.equal(calls.pop(),'restore');
    return calls;
  }
  assert.equal(render('blend')[1][1],.5);
  assert.deepEqual(render('slide').map(c=>c[2]),[-360,360]);
  assert.deepEqual(render('wipe')[1],['rect',0,0,360,1280]);
  assert.equal(render('dip')[0],'black');
  assert.equal(render('dip')[1][1],0);
  assert.ok(render('zoom').every(c=>c[4]>720&&c[5]>1280));
});

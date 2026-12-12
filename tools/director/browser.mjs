import * as lib from '/vendor/mediabunny.min.mjs';

const post=async(key,body='')=>{const r=await fetch('/'+key,{method:'POST',body});if(!r.ok)throw Error('Save failed: '+key+' '+r.status);};
const canvas=(width,height)=>Object.assign(document.createElement('canvas'),{width,height});
const jpg=c=>new Promise((resolve,reject)=>c.toBlob(blob=>blob?resolve(blob):reject(Error('Image encoding failed')),'image/jpeg',.95));
const use=(data,path)=>post(path,JSON.stringify(data,null,2));
const cap=(n,low,high)=>Math.max(low,Math.min(n,high));

// Real WebCodecs-generated local fixture. No actor data or downloaded media.
async function sample(input){
  const {project,assets}=input;
  const fullRun=input.publicity.checkShots===16;
  const width=fullRun?720:360,height=fullRun?1280:640,fps=24,seconds=fullRun?7.5:11;
  if(fullRun){
    project.width=width;project.height=height;
    const original=input.mixLines;
    input.mixLines=Array.from({length:16},(_,index)=>original[index%3]);
  }
  const screen=canvas(width,height),ctx=screen.getContext('2d');
  const target=new lib.BufferTarget(),output=new lib.Output({format:new lib.Mp4OutputFormat({fastStart:'in-memory'}),target});
  const avc=await lib.canEncodeVideo('avc',{width,height,frameRate:fps,bitrate:800000}),aac=await lib.canEncodeAudio('aac',{sampleRate:48000,numberOfChannels:2,bitrate:128000});
  await post('status','Browser codecs AVC '+avc+' AAC '+aac);
  const video=new lib.CanvasSource(screen,{codec:avc?'avc':'vp9',bitrate:800000}),audio=new lib.AudioBufferSource({codec:aac?'aac':'opus',bitrate:128000});
  output.addVideoTrack(video,{frameRate:fps});output.addAudioTrack(audio);await output.start();
  const buffer=new AudioBuffer({numberOfChannels:2,length:seconds*48000,sampleRate:48000});
  for(let k=0;k<2;k++){const b=buffer.getChannelData(k);for(let i=0;i<b.length;i++){
    const t=i/48000,gate=t<.48||t>seconds-.71||t>2.63&&t<3.02||t>5.45&&t<5.62;
    b[i]=Math.sin(i*2*Math.PI*330/48000)*.14*(gate?.001:.78+.22*Math.sin(t*17));
  }}
  await Promise.all([
    (async()=>{await audio.add(buffer);audio.close();})(),
    (async()=>{for(let i=0;i<fps*seconds;i++){
      const gradient=ctx.createLinearGradient(0,0,360,640);gradient.addColorStop(0,'#00152e');gradient.addColorStop(1,'#b44020');
      ctx.fillStyle=gradient;ctx.fillRect(0,0,width,height);
      ctx.fillStyle='#ffffd8';ctx.beginPath();ctx.arc(width*(.50+.29*Math.sin(i*.04)),height*(.43+.08*Math.cos(i*.032)),width*.147,0,2*Math.PI);ctx.fill();
      await video.add(i/fps,1/fps);
    }video.close();})()
  ]);
  await output.finalize();
  const blob=new Blob([target.buffer],{type:'video/mp4'});
  const original=globalThis.fetch;
  globalThis.fetch=(url,opts)=>/^\/media\/(check|ref)/.test(String(url))?Promise.resolve(new Response(blob)):original(url,opts);
  project.scenes=[];project.clips=[];
  for(let i=0;i<(fullRun?16:3);i++){
    project.scenes.push({id:'scene'+i,text:'test',duration:seconds});
    project.clips.push({id:'v'+i,asset_id:'test'+i,scene_id:'scene'+i,volume:1,duration:seconds,start:seconds*i,track:'video',native_audio:true});
    assets.push({id:'test'+i,kind:'video',url:'/media/check'+i+'.mp4',pipeline_audio:'native_happywan'});
  }
}

function audioCheck(buffer,clips){
  const rate=buffer.sampleRate, m=buffer.getChannelData(0);
  const parts=clips.map((clip,j)=>{
    const begin=Math.round(clip.start*rate),end=Math.min(m.length,Math.round((clip.start+clip.duration)*rate));
    let peak=0,power=0,nonzero=0,first=Infinity,last=0;
    for(let i=begin;i<end;i++){
      const sample=Math.abs(m[i]);peak=Math.max(peak,sample);power+=sample**2;
      if(sample>.005){nonzero++;first=Math.min(first,i);last=i;}
    }
    return {shot:j+1,start:clip.start,duration:clip.duration,peak,rms:Math.sqrt(power/(end-begin)),active:nonzero/(end-begin),leading:first===Infinity?null:(first-begin)/rate,trailing:(end-last)/rate};
  });
  return {duration:buffer.duration,channels:buffer.numberOfChannels,sampleRate:rate,clips:parts};
}
async function exportAudio(buffer){
  const n=buffer.length, result=new ArrayBuffer(44+2*n), h=new DataView(result);
  function str(i,s){for(const x of s)h.setUint8(i++,x.charCodeAt(0));}
  const put=(i,x)=>h.setUint32(i,x,true),short=(i,x)=>h.setUint16(i,x,true);
  str(0,'RIFF');put(4,36+2*n);str(8,'WAVEfmt ');put(16,16);short(20,1);short(22,1);put(24,16000);put(28,32000);short(32,2);short(34,16);str(36,'data');put(40,2*n);
  const values=buffer.getChannelData(0);
  for(let i=0;i<n;i++)h.setInt16(44+i*2,Math.round(cap(values[i],-1,1)*32767),true);
  await post('audio.wav',result);
}

function poster(frame,vertical,copy){
  const width=vertical?1080:1440,height=vertical?1440:1080;
  const c=canvas(width,height),ctx=c.getContext('2d');
  const unit=Math.min(width,height), lines=Array.isArray(copy.coverLines)?copy.coverLines.slice(0,2):[copy.title.slice(0,10),copy.title.slice(10,22)].filter(Boolean);
  const sw=frame.displayWidth,sh=frame.displayHeight;
  const y=cap(Number(vertical?copy.portraitFocus??.40:copy.landscapeFocus??.29),0,1);
  const scale=Math.max(width/sw,height/sh), x=(width-sw*scale)/2;
  frame.draw(ctx,x,(height-sh*scale)*y,sw*scale,sh*scale);
  if(copy.coverText===false)return c;
  const shadow=ctx.createLinearGradient(0,height*.47,0,height);
  shadow.addColorStop(0,'rgba(12,8,3,0)');shadow.addColorStop(.65,'rgba(12,8,3,.68)');shadow.addColorStop(1,'rgba(12,8,3,.94)');
  ctx.fillStyle=shadow;ctx.fillRect(0,0,width,height);
  const pad=unit*.068;
  ctx.textBaseline='alphabetic';ctx.textAlign='left';
  const ink=(s,size,weight=900)=>{ctx.font=weight+' '+size+'px "Microsoft YaHei",sans-serif';const ratio=Math.min(1,(width-2*pad)/ctx.measureText(s).width);if(ratio<1)ctx.font=weight+' '+Math.floor(size*ratio)+'px "Microsoft YaHei",sans-serif';};
  const tag=copy.seriesTitle||'小都说财税';
  ink(tag,unit*.038,700);
  const w=ctx.measureText(tag).width;
  ctx.fillStyle='#ffd567';const top=height*(vertical?.635:.58);
  ctx.beginPath();ctx.roundRect(pad,top,w+unit*.04,unit*.07,unit*.011);ctx.fill();
  ctx.fillStyle='#221614';ctx.fillText(tag,pad+.02*unit,top+.048*unit);
  for(const [i,line] of lines.entries()){
    const bottom=height*(vertical?.915:.93)-(lines.length-1-i)*unit*(vertical?.143:.129);
    ink(line,unit*(vertical?.124:.112));
    ctx.strokeStyle='rgba(6,9,19,.63)';ctx.lineJoin='round';ctx.lineWidth=unit*.009;
    ctx.shadowColor='rgba(5,5,12,.64)';ctx.shadowOffsetY=unit*.007;ctx.shadowBlur=unit*.018;
    ctx.strokeText(line,pad,bottom);ctx.shadowColor='transparent';
    ctx.fillStyle=i?'#ffdb67':'#fffaf2';ctx.fillText(line,pad,bottom);
  }
  return c;
}

async function sourceCover(kind,time,clips,snapshot){
  const p=snapshot.publicity;
  const choice=p[kind+'Source'];
  const ix=choice?choice[0]-1:clips.findIndex(c=>time>=c.start&&time<c.start+c.duration);
  const clip=clips[ix];
  const offset=choice?choice[1]:time-(clip?.start||0)+Number(clip?.in??clip?.trim_start??0);
  if(!clip||!Number.isFinite(offset)||offset<0)throw Error('Invalid source cover time for '+kind);
  const asset=snapshot.assets.find(a=>a.id===clip.asset_id);
  if(!asset)throw Error('Source cover shot not found');
  const res=await fetch(asset.url);
  if(!res.ok)throw Error('Source shot load failed');
  const source=new lib.Input({source:new lib.BlobSource(await res.blob()),formats:lib.ALL_FORMATS});
  try{
    const track=await source.getPrimaryVideoTrack();
    const first=await track.getFirstTimestamp(),last=await track.computeDuration();
    if(offset>=last+.05)throw Error('Source cover is outside shot '+(ix+1));
    const frame=await new lib.VideoSampleSink(track).getSample(cap(offset,first+.001,last-.035));
    if(!frame)throw Error('No cover frame available for '+kind);
    try{await post(kind+'.jpg',await jpg(poster(frame,kind==='portrait',p)));}
    finally{frame.close();}
  }finally{source.dispose();}
}
async function verifyAndCover(blob,snapshot){
  const {project,publicity:p}=snapshot;
  const clips=project.clips.filter(c=>c.track==='video'&&c.enabled!==false).sort((a,b)=>a.start-b.start);
  const ctx=new OfflineAudioContext(1,1,16000),decoded=await ctx.decodeAudioData(await blob.arrayBuffer());
  const qc=audioCheck(decoded,clips);await use(qc,'qc.json');if(p.exportAudio!==false)await exportAudio(decoded);
  const source=new lib.Input({source:new lib.BlobSource(blob),formats:lib.ALL_FORMATS});
  const track=await source.getPrimaryVideoTrack();
  if(!track||!await track.canDecode())throw Error('Output has no playable video');
  const end=await track.computeDuration(), sink=new lib.VideoSampleSink(track),events=[];
  const nx=clips.length>15?6:4,ny=Math.ceil(clips.length/nx);
  const w=clips.length>15?188:255,h=Math.round(w*track.displayHeight/track.displayWidth);
  const sheet=canvas(nx*w,ny*(h+26)),g=sheet.getContext('2d');
  g.fillStyle='#151517';g.fillRect(0,0,sheet.width,sheet.height);
  for(const [idx,c] of clips.entries())events.push({kind:'still',idx,time:c.start+Math.min(c.duration*.46,c.duration-.02)});
  const at=Number(p.coverAt??clips[0].duration*.47);
  for(const kind of ['portrait','landscape']){
    const time=Number(p[kind+'At']??at);
    if(p.directorMix===true||p[kind+'Source'])await sourceCover(kind,time,clips,snapshot);
    else events.push({kind,time});
  }
  for(const e of events.sort((a,b)=>a.time-b.time)){
    const t=cap(e.time,.001,end-.04),frame=await sink.getSample(t);
    if(!frame)throw Error('Could not decode output at '+t);
    try{
      if(e.kind==='still'){
        const x=(e.idx%nx)*w,y=Math.floor(e.idx/nx)*(h+26);
        frame.draw(g,x,y,w,h);g.font='bold 14px sans-serif';g.fillStyle='#fff9e6';g.fillText((e.idx+1)+'   '+t.toFixed(2)+' s',x+8,y+h+17);
      }else{
        const c=poster(frame,e.kind==='portrait',p);
        await post(e.kind+'.jpg',await jpg(c));
      }
    }finally{frame.close();}
  }
  source.dispose();
  await post('sheet.jpg',await jpg(sheet));
}

async function run(){
  const input=await (await fetch('/input')).json();
  if(input.check)await sample(input);
  const {project,assets,publicity:opts}=input;
  let blob;
  if(input.packOnly)blob=await(await fetch('/media/finished.mp4')).blob();
  else{
    if(opts.directorMix===true)window.directorPost=(await import('/mix.mjs')).prepareDirector(input,post);
    const first=assets[0];
    const width=opts.width||first.width||project.width,height=opts.height||first.height||project.height;
    let last=-10;
    await post('status','Composing '+width+'x'+height+' at '+(opts.fps||project.fps||25)+' fps');
    const result=await CloudExport.record(input,{engine:'frame',width,height,fps:opts.fps||project.fps||25,
      onProgress:e=>{if(e.progress>=last+10){last=e.progress;post('status',e.progress+'% '+e.message).catch(()=>{});}}});
    const {blob:file,...meta}=result;blob=file;
    if(meta.render_stats?.encoded_audio_packets<1)throw Error('No audio encoded');
    await post('video.mp4',blob);await use({...meta,has_audio:true,...(opts.directorMix===true?{director_mix:true,replaced_audio_shots:Object.keys(opts.replaceAudio||{}).map(Number),captions:'energy_aligned'}:{})},'metadata.json');
  }
  await post('status','Checking output frames and audio');
  await verifyAndCover(blob,input);
  await post('done');
}
run().catch(err=>post('error',err.message+' '+String(err.stack))).finally(()=>window.close());

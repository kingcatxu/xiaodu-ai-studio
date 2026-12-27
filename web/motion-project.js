'use strict';
// XDMOT001 + UTF-8 metadata length and CRC32 (little endian) + metadata + raw sources.
// A source is stored only once. No URLs, live elements or workspace identifiers.
window.MotionProject=(()=>{
  const magic='XDMOT001',prefix=16,mb=1048576,maxHeader=2*mb,limit=prefix+maxHeader+480*mb;
  const check=(yes,message='工程不完整或格式不对，请选择动效剪辑保存的 .xdmotion 文件。')=>{
    if(!yes)throw Error(message);
  };
  const exact=(o,...keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&
    Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
  const video=/\.(?:mp4|m4v|mov|webm)$/i,photo=/\.(?:png|jpe?g|webp)$/i;
  const plain=s=>String(s||'').replace(/[<>:"/\\|?*%\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/gu,'_').replace(/^[.\s]+/u,'').trimEnd();
  const safeName=name=>Array.from(plain(name).replace(video,'').replace(/\.xdmotion$/i,'')).slice(0,72).join('').trim()||'动效剪辑';
  function filename(file){
    let name=plain(file.name);
    if(!photo.test(name)&&/^image\/(png|jpeg|webp)$/i.test(file.type))name+='.'+file.type.slice(6);
    const ext=name.match(/\.[^.]+$/)?.[0]||'';
    check((video.test(ext)||photo.test(ext))&&name.length>ext.length,'请使用 MP4、MOV、M4V、WebM 视频或 PNG、JPG、WebP 图片。');
    return Array.from(name.slice(0,-ext.length)).slice(0,134).join('')+ext;
  }
  const table=Uint32Array.from({length:256},(_,n)=>{
    for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;
    return n;
  });
  function crc(bytes,prev=0){
    let n=prev^0xffffffff;
    for(let i=0;i<bytes.length;i++)n=table[(n^bytes[i])&255]^(n>>>8);
    return (n^0xffffffff)>>>0;
  }
  const seconds=n=>Number.isFinite(n)&&Math.round(n*1000)/1000===n;
  function validate(data,size){
    check(exact(data,'duration','t','muted','cues','plan','refs','sources'));
    const {duration,t,muted,cues,plan,refs,sources}=data;
    check(seconds(duration)&&duration>=.2&&duration<=300&&Number.isFinite(t)&&t>=0&&t<=duration&&typeof muted==='boolean');
    check(Array.isArray(cues)&&cues.length<=500);
    let last=0;
    for(const c of cues){
      check(exact(c,'start','end','text')&&seconds(c.start)&&seconds(c.end)&&c.start>=last&&c.end>c.start&&c.end<=duration&&
        typeof c.text==='string'&&c.text.length<=600&&c.text&&c.text.trim()===c.text&&
        !/[\x00-\x08\x0b-\x1f\ufffd]|\n[ \t]*\n|-->/.test(c.text),'工程里的字幕有误，请检查时间和正文。');
      last=c.end;
    }
    check(Array.isArray(sources)&&sources.length>=1&&sources.length<=11);
    let total=0;
    for(const [i,s] of sources.entries()){
      check(exact(s,'name','size','crc')&&typeof s.name==='string'&&s.name&&plain(s.name)===s.name&&Array.from(s.name).length<=140);
      check(video.test(s.name)||(i&&photo.test(s.name)));
      check(Number.isSafeInteger(s.size)&&s.size>=12&&s.size<=(i?photo.test(s.name)?8:120:240)*mb,'请检查主视频、叠加视频和贴图的文件大小。');
      check(s.crc===null||Number.isInteger(s.crc)&&s.crc>=0&&s.crc<=0xffffffff);
      check((s.crc===null)===(sources[0].crc===null));
      total+=s.size;
    }
    check(total<=480*mb,'工程素材合计不能超过 480 MB，请移除部分素材再试。');
    check(total===size);
    check(Array.isArray(refs)&&refs.length<=24);
    check(plan===null||typeof plan==='string'&&plan.length<=131072&&JSON.parse(plan)?.duration===duration);
    const layers=plan===null?[]:window.MotionStudio.unpack(plan,duration,true);
    check(layers.length===refs.length);
    if(layers.some(l=>l.id==='overlay'))window.MotionOverlay.check(layers);
    const pictures=new Set(),clips=new Set(),used=new Set([0]);
    for(const [i,l] of layers.entries()){
      const ref=refs[i];
      if(l.id!=='photo'&&l.id!=='overlay'){check(ref===null);continue;}
      check(Number.isInteger(ref)&&ref>=0&&ref<sources.length);
      const s=sources[ref];
      if(l.id==='photo'){
        check(photo.test(s.name));
        pictures.add(ref);
      }else{
        check(video.test(s.name)&&s.size<=120*mb);
        clips.add(ref);
      }
      used.add(ref);
    }
    check(used.size===sources.length&&pictures.size<=6&&clips.size<=4,'请检查素材，工程最多带 6 张贴图和 4 条叠加视频。');
    return layers;
  }
  function prepare({file,duration,layers=[],cues=[],t=0,muted=false}){
    check(Array.isArray(layers)&&layers.length<=24&&file instanceof Blob,'请先选择主视频，最多保留 24 个图层。');
    const files=[file],refs=layers.map(l=>{
      if(l.id!=='overlay'&&l.id!=='photo')return null;
      const asset=l.id==='overlay'?l.media?.file:l.photoFile;
      check(asset instanceof Blob,'有素材读不到了，请重新添加对应的图层。');
      if(!files.includes(asset))files.push(asset);
      return files.indexOf(asset);
    });
    const sources=files.map(f=>({name:filename(f),size:f.size,crc:null}));
    const plan=layers.length?window.MotionStudio.pack(layers,duration,true):null;
    check(Array.isArray(cues)&&cues.length<=500);
    const data={duration,t,muted,cues:cues.map(c=>({...c})),plan,refs,sources};
    validate(data,files.reduce((n,f)=>n+f.size,0));
    return {data,files};
  }
  function assemble({data,files}){
    const enc=new TextEncoder(),json=enc.encode(JSON.stringify(data));
    check(json.length<=maxHeader,'字幕和动效参数过多，请精简后重试。');
    const head=new Uint8Array(prefix),view=new DataView(head.buffer);
    head.set(enc.encode(magic));
    view.setUint32(8,json.length,true);
    view.setUint32(12,crc(json),true);
    return new Blob([head,json,...files],{type:'application/octet-stream'});
  }
  // Sync mode checks the manifest only. Use seal for downloads to also detect
  // accidental corruption anywhere in the embedded media. CRC is not a signature.
  const write=data=>assemble(prepare(data));
  function kind(bytes,name){
    const mark=String.fromCharCode(...bytes.subarray(4,8)),sub=String.fromCharCode(...bytes.subarray(8,12));
    if(video.test(name)){
      if(bytes[0]===0x1a&&bytes[1]===0x45&&bytes[2]===0xdf&&bytes[3]===0xa3)return 'video/webm';
      if(mark==='ftyp')return sub==='qt  '?'video/quicktime':'video/mp4';
      if(['wide','moov','mdat','free'].includes(mark))return 'video/quicktime';
    }else{
      if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
      if(bytes[0]===137&&String.fromCharCode(...bytes.subarray(1,8))==='PNG\r\n\x1a\n')return 'image/png';
      if(String.fromCharCode(...bytes.subarray(0,4))==='RIFF'&&sub==='WEBP')return 'image/webp';
    }
    throw Error('素材格式无法识别，请重新选择原文件。');
  }
  // Bound memory use even for a project containing a full five-minute source.
  async function scan({data,files},signal,progress,saving){
    const size=files.reduce((n,f)=>n+f.size,0),result=[];
    let done=0;
    progress(0);
    for(const [i,file] of files.entries()){
      const s=data.sources[i],end=saving||s.crc!==null?s.size:12;
      let sum=0,type;
      for(let pos=0;pos<end;pos+=2*mb){
        signal?.throwIfAborted();
        const bytes=new Uint8Array(await file.slice(pos,Math.min(pos+2*mb,end)).arrayBuffer());
        signal?.throwIfAborted();
        if(!pos)type=kind(bytes,s.name);
        sum=crc(bytes,sum);
        done+=bytes.length;
        progress(Math.min(99,Math.floor(done*100/size)));
      }
      if(saving)s.crc=sum;
      else{
        check(s.crc===null||sum===s.crc,'工程里的素材已损坏，请重新复制完整的工程文件。');
        result.push(new File([file],s.name,{type}));
      }
    }
    signal?.throwIfAborted();
    return result;
  }
  async function seal(data,signal,progress=()=>{}){
    signal?.throwIfAborted();
    const draft=prepare(data);
    await scan(draft,signal,progress,true);
    const blob=assemble(draft);
    progress(100);
    signal?.throwIfAborted();
    return blob;
  }
  async function read(blob,signal,progress=()=>{}){
    signal?.throwIfAborted();
    check(blob instanceof Blob&&(!('name' in blob)||/\.xdmotion$/i.test(blob.name))&&blob.size>=prefix&&blob.size<=limit);
    const head=new DataView(await blob.slice(0,prefix).arrayBuffer()),length=head.getUint32(8,true);
    signal?.throwIfAborted();
    check(String.fromCharCode(...new Uint8Array(head.buffer,0,8))===magic&&length&&length<=maxHeader&&prefix+length<blob.size);
    const json=new Uint8Array(await blob.slice(prefix,prefix+length).arrayBuffer());
    signal?.throwIfAborted();
    check(crc(json)===head.getUint32(12,true));
    let data,layers,pos=prefix+length;
    try{
      data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(json));
      layers=validate(data,blob.size-pos);
    }catch(e){
      if(e instanceof TypeError||e instanceof SyntaxError)check(false);
      throw e;
    }
    const files=data.sources.map(s=>{const f=blob.slice(pos,pos+s.size);pos+=s.size;return f;});
    const sources=await scan({data,files},signal,progress,false);
    layers.forEach((l,i)=>{
      if(l.id==='photo')l.photoFile=sources[data.refs[i]];
      if(l.id==='overlay')l.media={file:sources[data.refs[i]]};
    });
    const {duration,cues,t,muted}=data;
    progress(100);
    signal?.throwIfAborted();
    return {file:sources[0],duration,layers,cues,t,muted};
  }
  return {limit,safeName,write,seal,read};
})();

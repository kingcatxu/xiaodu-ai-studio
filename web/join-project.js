'use strict';
// XDCUT001 + 4-byte little-endian header length + UTF-8 edit list + raw clips.
// Files are sliced from the original blob. The JSON must never contain paths or links.
window.JoinProject=(()=>{
  const magic='XDCUT001',prefix=12,headerLimit=65536,mb=1048576,limit=360*mb+headerLimit;
  const keys=(o,list)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(' ')===list;
  const disallowed=/[<>:"/\\|?*%\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/gu;
  const plain=name=>Array.from(String(name||'').replace(disallowed,'_').replace(/^[.\s]+/u,'')).slice(0,140).join('').trimEnd();
  const safeName=name=>Array.from(plain(name).replace(/\.xdcut$/i,'')).slice(0,72).join('').trim()||'拼视频';
  const check=(ok,why='工程文件不完整或格式不对。请使用拼视频保存的 .xdcut 文件。')=>{if(!ok)throw Error(why);};
  const validSeconds=n=>Number.isFinite(n)&&n===Math.round(n*1000)/1000;
  function manifest(data,remaining){
    check(keys(data,'clips index ratio')&&Array.isArray(data.clips)&&data.clips.length>=1&&data.clips.length<=8);
    check(['9:16','16:9','3:4','1:1'].includes(data.ratio)&&Number.isInteger(data.index)&&data.index>=0&&data.index<data.clips.length);
    let sum=0;
    for(const [i,c] of data.clips.entries()){
      check(keys(c,'duration end fill focus name size sound start'));
      check(typeof c.name==='string'&&c.name&&plain(c.name)===c.name);
      check(Number.isSafeInteger(c.size)&&c.size>=12&&c.size<=240*mb);
      check([c.start,c.end,c.duration].every(validSeconds)&&c.start>=0&&c.end<=c.duration&&c.duration<=300&&c.end-c.start>=.19999,
        '第 '+(i+1)+' 段时间不对，请在原片范围内选至少 0.2 秒。');
      check(typeof c.sound==='boolean'&&typeof c.fill==='boolean'&&Number.isFinite(c.focus)&&c.focus>=0&&c.focus<=1);
      sum+=c.size;
    }
    check(sum===remaining&&sum<=360*mb);
  }
  async function kind(blob,signal){
    signal?.throwIfAborted();
    const bytes=new Uint8Array(await blob.slice(0,12).arrayBuffer());
    signal?.throwIfAborted();
    if(bytes[0]===0x1a&&bytes[1]===0x45&&bytes[2]===0xdf&&bytes[3]===0xa3)return 'video/webm';
    const marker=String.fromCharCode(...bytes.subarray(4,8));
    if(marker==='ftyp')return String.fromCharCode(...bytes.subarray(8,12))==='qt  '?'video/quicktime':'video/mp4';
    if(['wide','moov','mdat','free'].includes(marker))return 'video/quicktime';
    throw Error('工程中的视频格式无法识别。请使用 MP4、MOV、M4V 或 WebM 原片。');
  }
  async function pack(clips,ratio,index,signal){
    const files=clips.map(c=>c.file);
    const info={ratio,index,clips:clips.map(({file,name,duration,start,end,fill,focus,sound},i)=>({
      size:file.size,name:plain(name)||'片段 '+(i+1),duration,start,end,fill,focus,sound
    }))};
    manifest(info,files.reduce((n,s)=>n+s.size,0));
    for(const file of files)await kind(file,signal);
    const json=new TextEncoder().encode(JSON.stringify(info));
    check(json.length<=headerLimit-prefix);
    const head=new Uint8Array(prefix);
    head.set(new TextEncoder().encode(magic));
    new DataView(head.buffer).setUint32(8,json.length,true);
    return new Blob([head,json,...files],{type:'application/octet-stream'});
  }
  async function read(file,signal){
    signal?.throwIfAborted();
    check(file instanceof Blob&&/\.xdcut$/i.test(file.name||'')&&file.size>=prefix&&file.size<=limit);
    const head=new Uint8Array(await file.slice(0,prefix).arrayBuffer());
    signal?.throwIfAborted();
    check(String.fromCharCode(...head.subarray(0,8))===magic);
    let pos=prefix+new DataView(head.buffer).getUint32(8,true);
    check(pos>prefix&&pos<=headerLimit&&pos<file.size);
    const raw=await file.slice(prefix,pos).arrayBuffer();
    signal?.throwIfAborted();
    let data;
    try{data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));}
    catch{throw Error('工程信息无法读取，请重新选择完整文件。');}
    manifest(data,file.size-pos);
    for(const item of data.clips){
      const end=pos+item.size,type=await kind(file.slice(pos,end),signal);
      item.file=file.slice(pos,end,type);pos=end;
    }
    return data;
  }
  function apply(clip,stored){
    check(Math.abs(clip.duration-stored.duration)<.002&&stored.end<=clip.duration&&(!stored.sound||clip.audio),
      '视频时长或原声不匹配，请换回原来剪辑时用的浏览器试试。');
    const {start,end,fill,focus,sound}=stored;
    Object.assign(clip,{start,end,fill,focus,sound});
    clip.player.muted=!sound;clip.player.currentTime=start;
  }
  return {pack,read,apply,safeName,limit};
})();

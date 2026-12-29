'use strict';

// The media lives in IndexedDB as a File. Rebuild transient players, thumbnails,
// waveforms and undo stacks on open, but keep the user's actual cut decisions.
window.RangeDraft=(()=>{
  const check=ok=>{if(!ok)throw Error('本机草稿不完整或格式不对，请换一份草稿。');};
  const index=(n,length)=>Number.isInteger(n)&&n>=0&&n<length;
  function transcript(data){
    const {cues,selected,pad,query,duration}=data;
    check(Array.isArray(cues)&&cues.length>0&&cues.length<=500);
    // Keep caption text as entered. Re-encoding it as an SRT can change literal angle brackets.
    const rows=Array.from(cues,c=>{
      check(c&&typeof c.text==='string'&&c.text.length<=600&&!/[\0\ufffd]|-->/.test(c.text));
      return {text:c.text,start:c.start,end:c.end};
    });
    check(!window.CaptionLab.inspect(rows).some(item=>item.invalid));
    const lines=rows.map(c=>({text:c.text,start:c.start/1000,end:c.end/1000}));
    window.TranscriptCut.validate(lines,duration);
    check(Array.isArray(selected)&&selected.length<=cues.length&&new Set(selected).size===selected.length);
    for(const i of selected)check(index(i,cues.length));
    check(['0','0.12','0.25','0.5'].includes(pad)&&typeof query==='string'&&query.length<=200);
    return {cues:lines,selected:new Set(selected),pad,query};
  }
  function scenes(data){
    const {cuts,keep,duration,mode,sound,current}=data;
    check(Array.isArray(cuts)&&cuts.length<100&&Array.isArray(keep)&&keep.length===cuts.length+1);
    check(['normal','few','many'].includes(mode)&&typeof sound==='boolean'&&index(current,keep.length));
    const rows=window.SceneSplit.clips(cuts,duration);
    rows.forEach((r,i)=>{check(typeof keep[i]==='boolean');r.keep=keep[i];});
    return {mode,sound,current,rows};
  }
  function pauses(data){
    const {level,minimum,keep,pauses,duration}=data;
    check(duration>=.5&&[0,1,2].includes(level)&&[.5,.7,1,1.5,2].includes(minimum)&&
      [.2,.3,.4,.6].includes(keep)&&keep+.099<=minimum);
    // Retain exact intervals. Another audio decoder may detect slightly
    // different boundaries, so never zip old checkboxes with a new scan.
    check(Array.isArray(pauses)&&pauses.length<=600);
    let prior=0;
    const rows=Array.from(pauses,row=>{
      check(row&&typeof row.checked==='boolean');
      const {start,end,checked}=row;
      check(Number.isFinite(start)&&Number.isFinite(end)&&start>=prior&&end-start>=.079999&&end<=duration+.000501);
      prior=end;
      return {start,end,checked,position:!start?'开头':end>=duration-.000501?'结尾':'中间'};
    });
    return {level,minimum,keep,rows};
  }
  function read(kind,record){
    const {data,files}=record||{};
    check(data?.version===1&&data.kind===kind&&['transcriptCut','sceneSplit','pauseCut'].includes(kind));
    check(Array.isArray(files)&&files.length===1&&files[0] instanceof File&&files[0].size>0&&
      files[0].size<=(kind==='pauseCut'?160:240)*1048576);
    const {time,duration}=data;
    check(Number.isFinite(duration)&&duration>=.2&&duration<=300&&Number.isFinite(time)&&time>=0&&time<=duration);
    const state=kind==='transcriptCut'?transcript(data):kind==='sceneSplit'?scenes(data):pauses(data);
    return {file:files[0],duration,time,...state};
  }
  function pack(kind,file,duration,time,fields,signal){
    signal?.throwIfAborted();
    const record={data:{version:1,kind,duration,time:Math.min(duration,Math.max(0,time)),...fields},files:[file]};
    read(kind,record);
    return record;
  }
  function match(draft,duration){
    if(draft&&(!Number.isFinite(duration)||Math.abs(draft.duration-duration)>.000001))
      throw Error('原片时长和草稿不一致，无法恢复这份剪辑。');
  }
  return {pack,read,match};
})();

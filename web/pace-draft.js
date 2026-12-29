'use strict';
// A local draft owns its source files. Unlike an exported curve it must never
// silently rescale an edit to fit a different video or drop a missing track.
window.PaceDraft=(()=>{
  const check=ok=>{if(!ok)throw Error('这份节奏草稿不完整，或与原片不匹配。请换一份草稿。');};
  const range=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b;
  const index=(n,count)=>Number.isInteger(n)&&range(n,0,Math.max(0,count-1));
  const media=f=>({name:f.name,size:f.size});
  function pack({file,map,state,t,tab,line,selPoint,zoom,muted,accent}){
    const files=state.bed?[file,state.bed.file]:[file];
    const {subtitle,preset,original,volume,offset,duck}=state;
    const data={format:'pace-draft-1',media:files.map(media),duration:map.duration,
      plan:window.PacePlan.pack(map,state),subtitle,preset,original,volume,offset,duck,
      cues:state.cues.map(({start,end,text})=>({start,end,text})),t,tab,line,selPoint,zoom,muted,accent};
    // A broken source or out-of-range edit should fail while still in memory.
    read({data,files});
    return {data,files};
  }
  function read(draft){
    const {data,files}=draft||{};
    check(data?.format==='pace-draft-1'&&Array.isArray(files)&&[1,2].includes(files.length)&&
      Array.isArray(data.media)&&data.media.length===files.length);
    for(let i=0;i<files.length;i++){
      const f=files[i];
      check(f instanceof File&&f.size>0&&f.size<=(i?30:240)*1048576&&
        f.name===data.media[i]?.name&&f.size===data.media[i].size);
    }
    const {duration,plan,subtitle,preset,original,volume,offset,duck,cues,t,tab,line,selPoint,zoom,muted,accent}=data;
    check(range(duration,.5,120)&&typeof plan==='string'&&plan.length<=32768);
    let curve;
    try{
      check(JSON.parse(plan)?.duration===duration);
      curve=window.PacePlan.read(plan,duration);
    }catch{throw Error('草稿里的变速曲线或卡点有误，请换一份草稿。');}
    check(window.PacePaint.captions.some(c=>c.id===subtitle)&&
      (preset===''||window.PacePlan.presets.some(([id])=>id===preset)));
    check(range(original,0,100)&&range(volume,0,100)&&typeof duck==='boolean'&&
      range(offset,0,files[1]?300:0)&&typeof muted==='boolean');
    check(Array.isArray(cues)&&cues.length<=500&&(subtitle==='none'||cues.length));
    const restored=[];
    for(const c of cues){
      check(range(c?.start,restored.at(-1)?.end||0,duration)&&range(c.end,c.start+.003-1e-8,duration)&&
        typeof c.text==='string'&&c.text.length<=600&&c.text.trim()&&!/\0|\ufffd|-->|\n[ \t]*\n/.test(c.text));
      restored.push({start:c.start,end:c.end,text:c.text});
    }
    check(range(t,0,duration)&&index(tab,4)&&index(line,cues.length)&&index(selPoint,curve.points.length)&&
      Number.isInteger(zoom)&&range(zoom,1,8));
    check(index(accent?.selected,curve.marks.length)&&window.AccentFX.effects.some(e=>e.id===accent.kind)&&
      typeof accent.snap==='boolean'&&typeof accent.mixPage==='boolean'&&
      ['mix','story','beat'].includes(accent.mode)&&['low','mid','high'].includes(accent.density));
    const {selected,kind,snap,mixPage,mode,density}=accent;
    return {file:files[0],audio:files[1],duration,t,tab,line,selPoint,zoom,muted,
      state:{...curve,cues:restored,subtitle,preset,original,volume,offset,duck},
      accent:{selected,kind,snap,mixPage,mode,density}};
  }
  return {pack,read};
})();

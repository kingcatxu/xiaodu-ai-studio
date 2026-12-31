// Stored ZIP entries: video is already compressed. Share the original document
// packager with the browser, which can assemble a Blob without another MP4 copy.
export function makeZip(entries,{asBlob=false}={}){
  const encode=value=>new TextEncoder().encode(value);
  const table=Array.from({length:256},(_,n)=>{
    for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;
    return n>>>0;
  });
  const chunks=[],directory=[];
  let offset=0;
  for(const [name,value] of entries){
    const data=typeof value==='string'?encode(value):value,n=encode(name);
    let checksum=0xffffffff;
    for(let i=0;i<data.length;i++)checksum=table[(checksum^data[i])&255]^(checksum>>>8);
    checksum=(checksum^0xffffffff)>>>0;
    const header=new Uint8Array(30+n.length),v=new DataView(header.buffer);
    v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);
    v.setUint32(14,checksum,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);
    v.setUint16(26,n.length,true);header.set(n,30);chunks.push(header,data);
    const central=new Uint8Array(46+n.length),c=new DataView(central.buffer);
    c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x800,true);
    c.setUint32(16,checksum,true);c.setUint32(20,data.length,true);c.setUint32(24,data.length,true);
    c.setUint16(28,n.length,true);c.setUint32(42,offset,true);central.set(n,46);
    directory.push(central);offset+=header.length+data.length;
  }
  const directorySize=directory.reduce((n,x)=>n+x.length,0),end=new Uint8Array(22),e=new DataView(end.buffer);
  e.setUint32(0,0x06054b50,true);e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);
  e.setUint32(12,directorySize,true);e.setUint32(16,offset,true);
  const all=[...chunks,...directory,end];
  if(asBlob)return new Blob(all,{type:'application/zip'});
  const out=new Uint8Array(offset+directorySize+22);
  let cursor=0;
  for(const item of all){out.set(item,cursor);cursor+=item.length;}
  return out;
}

const douyinText=value=>typeof value==='string'?value.replace(/\s+/gu,' ').trim():'';

// Shared by writing, saved render snapshots and the offline packager. Do not
// truncate a transcript into copy: even one speaker prefix is a failed draft.
export function cleanDouyinSummary(value,script={}){
  const text=douyinText(value);
  if(!text||Array.from(text).length>100||/[#＃]|^[(（【\[{]|^(?:作品简介|视频简介|镜头|分镜|旁白|角色|台词|场景|脚本|创作思路|画面|拍摄|本片旨在|让观众|通过本片|我是小都)/u.test(text))return '';
  if(/\b(?:owner|xiaodu|actor_\w+|[a-z]{2,}[A-Z][a-zA-Z0-9]*|[a-z]+_[a-z0-9_]+)\b/u.test(text))return '';
  if(/(?:^|[\s。？！?!])(?:[a-zA-Z][\w-]*|[\p{Script=Han}]{1,6})(?:[（(][^()（）]{1,20}[)）])?\s*[：:]/u.test(text))return '';
  if([script.title,script.hook,script.cta,script.body].some(s=>douyinText(s)===text))return '';
  const body=douyinText(script.body);
  if(body&&body.includes(text))return '';
  return text;
}

// Freeze only public copy for the exact exported revision. Do not pick text
// from a newer script when the user packages an older saved video.
export function douyinDraft(project){
  const script=project?.script||{},settings=project?.settings||{};
  const title=douyinText(script.title)||douyinText(project?.name)||'小都说财税';
  const story=script.story_design||{},brief=settings.editorial_brief||{};
  const usable=v=>cleanDouyinSummary(v,script);
  const first=(...values)=>values.map(usable).find(s=>s&&s!==title)||'';
  const question=first(brief.viewer_question,script.editorial_brief?.viewer_question,/[？?]$/u.test(story.hook)?story.hook:'');
  const context=first(story.stake,story.premise,story.audience_situation,brief.audience_situation);
  const teaser=context&&question&&context!==question
    ?usable(context.replace(/[，,；;]$/u,'').replace(/([^。？！?!])$/u,'$1。')+question):'';
  const description=script.replay?.version===1&&typeof script.replay.caption==='string'?script.replay.caption:first(script.summary,teaser,question,story.viewer_promise,context);
  const type=settings.content_type||script.content_type;
  const topic=type==='practical_guide'?({guide:'办事指南',answer:'财税答疑',tutorial:'实操教学'}[script.practical?.mode||settings.practical_mode]||'财税实务'):type==='knowledge_explainer'?'财税知识':type==='brand_intro'?'企业服务':'创业故事';
  return {title,description,topics:['#小都说财税','#'+topic,settings.content_region==='shenzhen'?'#深圳创业':'#企业经营']};
}

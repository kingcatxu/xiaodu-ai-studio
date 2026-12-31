import { CloudScriptBoard } from './script-board.js';

// Only the reviewed decisions go into a project. No media, credentials or raw prompts.
export const CloudReplay=(()=>{
  const reject=message=>{throw Object.assign(new Error(message),{status:400});};
  const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>keys.includes(k));
  const text=(s,n)=>typeof s==='string'&&s.length<=n&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069]/u.test(s)&&!/^\s*data:/i.test(s);
  function prepare(data){
    if(!exact(data,['source','title','caption','lines','request_id','source_ids'])||
      !exact(data.source,['id','title','caption','kind','seconds'])||!text(data.caption,2000)||
      !Array.isArray(data.lines)||!data.lines.length||data.lines.length>60)reject('请核对复拍资料，保留 1 到 60 个镜头。');
    const {source,lines}=data;
    if(!['chapters','script','subtitles','audio'].includes(source.kind)||!text(source.title,200)||!text(source.caption,2000)||
      typeof source.id!=='string'||source.id&&!/^[1-9]\d{14,19}$/.test(source.id)||
      !Number.isFinite(source.seconds)||source.seconds<0||source.seconds>86400)reject('请核对参考作品。');
    const format=new Set(lines.map(l=>l?.actor_id)).size>1?'短剧':'口播';
    let last=0;
    const plain=lines.map((line,i)=>{
      if(!exact(line,['actor_id','text','start','end','visual','sound','at','action'])||
        !text(line.action,400)||!line.action.trim()||!Number.isFinite(line.at)||line.at<0||line.at>1||
        !['none','push_in','punch_zoom','light_flash','glitch','spotlight','sweep'].includes(line.visual)||
        !['none','whoosh','chime','tick','impact','paper','shutter'].includes(line.sound)||
        !Number.isFinite(line.start)||!Number.isFinite(line.end)||line.start<last||line.end<=line.start||line.end>600||line.end-line.start>45||source.seconds>0&&line.end>source.seconds+1)
          reject('请检查第 '+(i+1)+' 镜的时间和声画选择。每镜最多 45 秒，不能超出参考片时长。');
      last=line.end;
      return {actor_id:line.actor_id,text:line.text};
    });
    const p=CloudScriptBoard.prepare({title:data.title,request_id:data.request_id,format,lines:plain},true);
    const spans=lines.map(l=>[l.start,l.end]);
    const length=spans.reduce((a,[start,end])=>a+Math.min(45,Math.max(2,end-start)),0);
    if(length>600)reject('镜头合计超出 10 分钟，请分集制作。');
    const refs=data.source_ids??[];
    if(!Array.isArray(refs)||refs.length>10||refs.some(v=>!text(v,128)))reject('请重新选择引用资料。');
    p.script.source_ids=refs;
    p.script.replay={version:1,source:{id:source.id,kind:source.kind,title:source.title,seconds:source.seconds,caption:source.caption},spans,caption:data.caption.trim()};
    p.settings.planned_duration=Math.ceil(length);
    p.settings.generation_scope='scenes';
    p.settings.production_brief='按逐镜核对的台词、演员和声画表分镜制作。不要省略例子或改写数字。';
    p.settings.content_type=format==='口播'&&(source.kind==='chapters'||refs.length)?'knowledge_explainer':'business_story';
    return p;
  }
  return {prepare};
})();

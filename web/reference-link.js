'use strict';
// Public text only. A URL or headline alone never becomes script material.
window.XiaoduReference=(()=>{
  // Keep both halves of a pasted [url](url) separate until links() can
  // unescape Markdown ampersands and deduplicate the exact work URL.
  const link=/(?<![\w@.-])(?:https?:\/\/)?(?:[\w-]+\.)*(?:ies)?douyin\.(?:com|cn)(?![\w-]|\.[\w-])(?:\/[^\s<>"'‘’“”\[\](),;，。、！？；（）《》【】]*)?/ig;
  const links=text=>[...new Set((String(text||'').match(link)||[]).map(s=>s.replace(/[.)\]]+$/,'').replace(/\\&/g,'&')))];
  const has=text=>links(text).length>0;
  function subtitles(text){
    const rows=String(text).replace(/^\ufeff/,'').replace(/\r/g,'').split('\n');
    if(!rows.some(line=>line.includes('-->')))return rows.join('\n').trim();
    const lines=[];
    for(const part of rows.join('\n').split(/\n\s*\n/)){
      const group=part.split('\n'),index=group.findIndex(s=>s.includes('-->'));
      if(index<0)continue;
      for(const row of group.slice(index+1)){
        const value=row.replace(/<[^>]*>/g,'').trim();
        if(value&&value!==lines.at(-1))lines.push(value);
      }
    }
    return lines.join('\n');
  }
  const clean=s=>String(s||'').replace(link,' ').replace(/\[\s*\]\(\s*\)/g,'').replace(/【(?:原文开始|原文结束|已核对参考内容)】/g,'').trim();
  const brief=({kind,seconds,request,body})=>[
    '【已核对参考内容】','拍成'+kind+'，时长约'+seconds+'秒。用大白话，写完整台词，逐段配分镜。按材料保留事实和限制条件。',
    clean(request),'【原文开始】',String(body||'').trim(),'【原文结束】'
  ].filter(Boolean).join('\n');
  function open({message,initialKind,lookup,valid,ready,submit,resume=null}){
    const urls=links(message);
    const url=urls.length===1?(/^https?:/i.test(urls[0])?urls[0]:'https://'+urls[0]):'';
    const initial=clean(message);
    const time=Number(initial.match(/(?:^|[^\d])(120|90|60|30)\s*秒/u)?.[1])||90;
    const form='<div id="refPanel">'+
      '<div class="ref-info" aria-live="polite"><div><span id="refStatus">正在读取公开信息…</span><a id="refOriginal" target="_blank" rel="noopener noreferrer" hidden>打开原作 ↗</a></div><strong id="refTitle"></strong><p id="refDetail"></p></div>'+
      '<div class="ref-settings"><label>拍成什么<select id="refKind">'+['口播','短剧','小故事','漫剧'].map(s=>'<option'+(initialKind===s?' selected':'')+'>'+s+'</option>').join('')+'</select></label>'+
      '<label>讲多久<select id="refSeconds">'+[30,60,90,120].map(n=>'<option value="'+n+'"'+(n===time?' selected':'')+'>'+n+' 秒</option>').join('')+'</select></label></div>'+
      '<label>特别要求<input id="refAsk" placeholder="比如，让小都拿两个例子讲清楚"></label>'+
      '<div class="ref-text"><label for="refCopy">照着哪些内容写</label><label class="ref-file">导入字幕或文稿<input id="refFile" type="file" accept=".srt,.vtt,.txt"></label></div>'+
      '<textarea id="refCopy" rows="7" placeholder="粘贴原话、章节要点或你核实过的材料。也可以导入 SRT、VTT 或 TXT。"></textarea>'+
      '<div class="ref-details"><span id="refHelp" role="status"></span><span id="refCount"></span></div>'+
      '<p class="ref-cost">先核对，点写稿才会按文字模型用量计费。口播不合要求会再修一次。新建作品，保留原稿，不生成视频。</p></div>';
    showDialog('核对抖音内容',form,'<button type="button" class="btn" data-action="close-dialog">取消</button><button type="button" class="btn primary" id="refWrite" disabled>写稿和分镜</button>',{view:'ref-link',width:675,iconName:'script'});
    const panel=$('#refPanel'),button=$('#refWrite'),story=$('#refCopy'),ask=$('#refAsk'),kind=$('#refKind'),seconds=$('#refSeconds');
    const status=$('#refStatus'),title=$('#refTitle'),detail=$('#refDetail'),original=$('#refOriginal'),help=$('#refHelp');
    const visible=()=>panel.isConnected&&state.dialogView==='ref-link';
    const value=()=>({kind:kind.value,seconds:Number(seconds.value),request:ask.value,body:story.value.trim()});
    let reading=true,edited=false;
    function enable(){
      if(!visible())return;
      const v=value(),length=brief(v).length;
      const problem=has(v.body+v.request)||/【(?:原文开始|原文结束|已核对参考内容)】/.test(v.body)?'请只放文字，删掉链接和分隔标记。':
        v.body.replace(/[\s\p{P}]/gu,'').length<15?'请补上具体内容，只有标题还不能写稿。':
        length>2000?'超出 '+(length-2000)+' 字，请分段整理后再写。':!ready()?'请先在模型设置中连接文案模型。':'';
      help.textContent=problem||(v.kind==='口播'?'预计 '+({30:'2–4',60:'4–6',90:'6–9',120:'8–10'}[v.seconds])+' 段，先听开头，再讲例子和结论。':'会按材料安排人物和镜头。');
      $('#refCount').textContent=length+' / 2000';
      button.disabled=Boolean(problem||reading);
    }
    ask.value=initial.replace(/(?:时长约?)?(?:120|90|60|30)\s*秒/g,'').replace(/[：:,，。\s]+$/gu,'');
    if(resume){
      kind.value=resume.kind;seconds.value=String(resume.seconds);
      ask.value=resume.request||'';story.value=resume.body;edited=true;
      status.textContent='已恢复上次核对的内容';
      detail.textContent='上次没收到写稿回执。原样重试会先检查上次的任务。改动内容后会另建作品。';
    }
    panel.oninput=e=>{if(e.target===story)edited=true;state.dialogDirty=true;enable();};
    $('#refFile').onchange=async e=>{
      const file=e.target.files[0];if(!file)return;
      e.target.value='';
      if(file.size>512000||!/\.(srt|txt|vtt)$/i.test(file.name)){help.textContent='请选 500 KB 以内的 TXT、SRT 或 VTT。';return;}
      try{
        const prior=story.value,lines=subtitles(await file.text());
        if(!visible()||prior!==story.value)return;
        if(!lines||lines.includes('\ufffd'))throw Error('请用 UTF-8 文本。');
        if(prior.trim()&&!await confirmAction('用文件里的文字？','这会替换当前框里的参考内容。','替换文字'))return;
        if(!visible()||prior!==story.value)return;
        story.value=lines;state.dialogDirty=edited=true;enable();
      }catch(err){if(visible())help.textContent=err.message||'没读到文件，请粘贴正文。';}
    };
    button.onclick=async()=>{
      if(!visible()||button.disabled)return;
      if(!valid()){help.textContent='作品或输入有变化，请关闭后重新打开。';button.disabled=true;return;}
      button.disabled=true;
      try{const v=value();await submit({...v,message:brief(v)});}
      catch(err){if(visible()){enable();help.textContent=err.message;}else toast(err.message);}
    };
    if(resume){reading=false;enable();return;}
    enable();
    (async()=>{
      let item;
      try{if(url)item=await lookup(url);}catch{/* Manual fallback retains the draft. */}
      if(!visible())return;
      reading=false;
      if(item?.id&&/^\d{15,20}$/.test(item.id)){
        original.href='https://www.douyin.com/video/'+item.id;original.hidden=false;
      }
      const label={reviewed:'本空间已核对的要点',chapters:'公开章节要点',description:'公开作品简介',title:'只读到了标题'}[item?.kind];
      const duration=item?.seconds?Math.floor(item.seconds/60)+' 分 '+item.seconds%60+' 秒':'';
      status.textContent=[label||'没读到正文',item?.author,duration].filter(Boolean).join(' · ');
      title.textContent=item?.title||'';
      detail.textContent=!url?'一次只用一条链接。可返回修改，也可以直接粘贴材料。':
        item?.body?'这里只读了文字，没听原声。请核对下面的材料，缺的地方可以补上。':'没有拿到原片台词。请粘贴章节要点或导入字幕，避免写成别的故事。';
      if(item?.body&&!edited)story.value=item.body;
      enable();
    })();
  }
  return {open,brief,subtitles,links,has};
})();

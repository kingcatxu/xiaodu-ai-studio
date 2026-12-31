'use strict';
// Public text only. A URL or headline alone never becomes script material.
window.XiaoduReference=(()=>{
  // Keep both halves of a pasted [url](url) separate until links() can
  // unescape Markdown ampersands and deduplicate the exact work URL.
  const link=/(?<![\w@.-])(?:https?:\/\/)?(?:[\w-]+\.)*(?:ies)?douyin\.(?:com|cn)(?![\w-]|\.[\w-])(?:\/[^\s<>"'‘’“”\[\](),;，。、！？；（）《》【】]*)?/ig;
  const links=text=>[...new Set((String(text||'').match(link)||[]).map(s=>s.replace(/[.)\]]+$/,'').replace(/\\&/g,'&')))];
  const has=text=>links(text).length>0;
  const timing=/^[ \t]*(?:\d+:)?\d{1,2}:\d{2}(?:[.,]\d+)?[ \t]*-->[ \t]*(?:\d+:)?\d{1,2}:\d{2}(?:[.,]\d+)?(?:[ \t]+.*)?[ \t]*$/m;
  const isCueText=text=>timing.test(text);
  function subtitles(text){
    const source=String(text).replace(/^\ufeff/,'').replace(/\r\n?/g,'\n');
    // An arrow can also be ordinary copy, e.g. “签收 --> 付款”.
    if(!isCueText(source))return source.trim();
    const lines=[];
    for(const part of source.split(/\n[ \t]*\n/)){
      if(/^\s*(?:NOTE|STYLE|REGION)(?:\s|$)/.test(part))continue;
      const group=part.split('\n');
      let active=false;
      for(let i=0;i<group.length;i++){
        const row=group[i];
        if(isCueText(row)){active=true;continue;}
        if(!active||(/^\s*\d+\s*$/.test(row)&&isCueText(group[i+1]||'')))continue;
        const value=row.replace(/<\/?(?:[a-z][\w.-]*(?:\s+[^<>]*)?|\d+:[\d:.]+)>/gi,'')
          .replace(/&(?:lt|gt|amp|nbsp|quot|apos);/g,m=>({'&lt;':'<','&gt;':'>','&amp;':'&','&nbsp;':' ','&quot;':'"','&apos;':"'"}[m])).trim();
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
  function open({message,initialKind,lookup,valid,ready,submit,resume=null,replay}){
    const urls=links(message);
    const url=urls.length===1?(/^https?:/i.test(urls[0])?urls[0]:'https://'+urls[0]):'';
    const initial=clean(message);
    const duration=/(?<![\d.])(?:时长约?)?(?:(120|90|60|30)\s*秒|(1\.5|1|2)\s*分钟)/u;
    const requested=initial.match(duration);
    const time=requested?Number(requested[1]||Number(requested[2])*60):90;
    const form='<div id="refPanel">'+
      '<div class="ref-info" aria-live="polite"><div><span id="refStatus">正在读取公开信息…</span><button type="button" id="refManual">直接贴正文</button><a id="refOriginal" target="_blank" rel="noopener noreferrer" hidden>打开原作 ↗</a></div><strong id="refTitle"></strong><p id="refDetail"></p></div>'+
      (replay?'<button type="button" class="btn" id="refReplay" aria-haspopup="dialog">参考复拍 · 保留完整台词，逐镜配特效和声音</button>':'')+
      '<div class="ref-settings"><label>拍成什么<select id="refKind">'+['口播','短剧','小故事','漫剧'].map(s=>'<option'+(initialKind===s?' selected':'')+'>'+s+'</option>').join('')+'</select></label>'+
      '<label>讲多久<select id="refSeconds">'+[30,60,90,120].map(n=>'<option value="'+n+'"'+(n===time?' selected':'')+'>'+n+' 秒</option>').join('')+'</select></label></div>'+
      '<label>特别要求<input id="refAsk" placeholder="比如，让小都拿两个例子讲清楚"></label>'+
      '<div class="ref-text"><label for="refCopy">参考正文</label><label class="ref-file">导入字幕或文稿<input id="refFile" type="file" accept=".srt,.vtt,.txt"></label></div>'+
      '<textarea id="refCopy" rows="7" aria-describedby="refHelp refCount" placeholder="粘贴你核实过的材料，或导入 SRT、VTT、TXT 文件。"></textarea>'+
      '<div class="ref-edit" hidden><button type="button" id="refTidy" hidden>去掉字幕时间码</button><button type="button" id="refUndo" hidden>撤销替换</button><span id="refNotice" role="status"></span></div>'+
      '<div class="ref-details"><span id="refHelp" role="status"></span><span id="refCount"></span></div>'+
      '<p class="ref-cost">写稿会新建作品，原稿保留。口播不合要求会再修一次，不自动生成视频。</p></div>';
    showDialog('核对抖音内容',form,'<span class="ref-price">核对免费，写稿按量计费</span><button type="button" class="btn" data-action="close-dialog">取消</button><button type="button" class="btn primary" id="refWrite" disabled>写稿和分镜</button>',{view:'ref-link',width:675,iconName:'script'});
    const panel=$('#refPanel'),button=$('#refWrite'),story=$('#refCopy'),ask=$('#refAsk'),kind=$('#refKind'),seconds=$('#refSeconds');
    const status=$('#refStatus'),title=$('#refTitle'),detail=$('#refDetail'),original=$('#refOriginal'),help=$('#refHelp');
    const manual=$('#refManual'),tidy=$('#refTidy'),undo=$('#refUndo'),notice=$('#refNotice'),fileInput=$('#refFile');
    const visible=()=>panel.isConnected&&state.dialogView==='ref-link'&&panel===$('#refPanel');
    const value=()=>({kind:kind.value,seconds:Number(seconds.value),request:ask.value,body:story.value.trim()});
    let reading=true,edited=false,loading=false,submitting=false,undoPoint=null;
    let change=0,fileRequest=0;
    function editTools(){
      tidy.hidden=!isCueText(story.value);
      undo.hidden=!undoPoint;
      tidy.disabled=undo.disabled=loading||submitting;
      notice.parentElement.hidden=tidy.hidden&&undo.hidden&&!notice.textContent;
    }
    function note(message){notice.textContent=message;editTools();}
    function restoreText(text,message){
      story.value=text;story.scrollTop=0;change++;state.dialogDirty=edited=true;
      note(message);enable();
    }
    function replaceText(text,message){
      undoPoint={before:story.value,after:text};
      restoreText(text,message);
    }
    function enable(){
      if(!visible())return;
      const v=value(),length=brief(v).length;
      const titleOnly=title.textContent&&v.body.replace(/\s/g,'')===title.textContent.replace(/\s/g,'');
      const problem=has(v.body)||has(v.request)||/【(?:原文开始|原文结束|已核对参考内容)】/.test(v.body+v.request)?'请只放文字，删掉链接和分隔标记。':
        isCueText(v.body)?'检测到时间码，点「去掉字幕时间码」整理后再写。':
        titleOnly||v.body.replace(/[\s\p{P}]/gu,'').length<15?'请补上具体内容，只有标题还不能写稿。':
        length>2000?'超出 '+(length-2000)+' 字，请分段整理后再写。':!ready()?'请先在模型设置中连接文案模型。':'';
      help.textContent=problem||(v.kind==='口播'?'预计 '+({30:'2–4',60:'4–6',90:'6–9',120:'8–10'}[v.seconds])+' 段，先听开头，再讲例子和结论。':'会按材料安排人物和镜头。');
      $('#refCount').textContent='共 '+length+' / 2000';
      $('#refCount').classList.toggle('over',length>2000);
      button.disabled=Boolean(problem||reading||loading||submitting);
      editTools();
    }
    ask.value=initial.replace(duration,'').replace(/[：:,，。\s]+$/gu,'');
    if(resume){
      kind.value=resume.kind;seconds.value=String(resume.seconds);
      ask.value=resume.request||'';story.value=resume.body;edited=true;
      status.textContent='已恢复上次核对的内容';
      detail.textContent='上次没收到写稿回执。原样重试会先检查上次的任务。改动内容后会另建作品。';
    }
    panel.oninput=e=>{
      if(e.target===fileInput)return;
      if(e.target===story){edited=true;change++;note('');}
      state.dialogDirty=true;enable();
    };
    manual.onclick=()=>{
      if(!visible()||!reading)return;
      reading=false;manual.hidden=true;
      status.textContent='使用自己的正文';
      detail.textContent='只看下方材料。链接稍后读到的内容不会替换它。';
      enable();story.focus();
    };
    tidy.onclick=()=>{
      if(!visible()||tidy.disabled||tidy.hidden)return;
      const text=subtitles(story.value);
      if(!text){note('没找到字幕正文，原文已保留。');return;}
      replaceText(text,'已整理，请核对台词。');
    };
    undo.onclick=async()=>{
      if(!visible()||undo.disabled||!undoPoint)return;
      const rev=change,prev=undoPoint;
      if(story.value!==prev.after&&!await confirmAction('撤销替换？','撤销后，替换以来手改的正文也会一起撤销。','撤销替换'))return;
      if(!visible()||rev!==change||undo.disabled||undoPoint!==prev)return;
      undoPoint=null;restoreText(prev.before,'已恢复替换前的内容。');
    };
    fileInput.onchange=async e=>{
      const file=e.target.files[0];if(!file)return;
      e.target.value='';
      if(!visible()||submitting)return;
      const serial=++fileRequest,rev=change,prior=story.value;
      const current=()=>visible()&&serial===fileRequest;
      const unchanged=()=>current()&&change===rev&&story.value===prior;
      loading=true;notice.textContent='正在读取文件…';enable();
      let imported=false;
      try{
        if(file.size>512000||!/\.(srt|txt|vtt)$/i.test(file.name))throw Error('请选 500 KB 以内的 TXT、SRT 或 VTT。');
        const raw=await file.text();
        if(!unchanged())return;
        if(/^\s*$/.test(raw)||/\ufffd|\0/.test(raw))throw Error('请选择有内容的 UTF-8 文本。');
        if(/\.(srt|vtt)$/i.test(file.name)&&!isCueText(raw))throw Error('没有找到字幕时间码。纯文字请用 TXT 或直接粘贴。');
        const lines=subtitles(raw);
        if(!lines)throw Error('没找到字幕正文，请检查文件。');
        if(prior.trim()&&!await confirmAction('用文件里的文字？','这会替换当前框里的参考内容。','替换文字'))return;
        if(!unchanged())return;
        imported=true;
        replaceText(lines,'已导入 '+file.name);
      }catch(err){if(current())note(err.message||'没读到文件，请粘贴正文。');}
      finally{
        if(current()){
          loading=false;
          if(!imported&&(!unchanged()||notice.textContent==='正在读取文件…'))note('正文已保留，未导入文件。');
          enable();
        }
      }
    };
    button.onclick=async()=>{
      if(!visible()||button.disabled||submitting)return;
      enable();if(button.disabled)return;
      if(!valid()){help.textContent='作品或输入有变化，请关闭后重新打开。';button.disabled=true;return;}
      if(state.chatUploadBusy){help.textContent='正在上传附件，请稍后再试。';return;}
      submitting=true;enable();
      try{const v=value();await submit({...v,message:brief(v)});}
      catch(err){submitting=false;if(visible()){enable();help.textContent=err.message;}else toast(err.message);}
    };
    let located;
    if(replay&&$('#refReplay'))$('#refReplay').onclick=()=>{if(valid())replay({url,item:located,copy:edited?story.value:''});};
    if(resume){reading=false;manual.hidden=true;enable();return;}
    enable();
    (async()=>{
      let item;
      try{if(url)item=await lookup(url);}catch{/* Manual fallback retains the draft. */}
      if(!visible()||!reading)return;
      reading=false;manual.hidden=true;
      located=item;
      if(item?.id&&/^\d{15,20}$/.test(item.id)){
        original.href='https://www.douyin.com/video/'+item.id;original.hidden=false;
      }
      const label={reviewed:'本空间已核对的要点',chapters:'公开章节要点',description:'公开作品简介',title:'只读到了标题'}[item?.kind];
      const duration=item?.seconds?Math.floor(item.seconds/60)+' 分 '+item.seconds%60+' 秒':'';
      status.textContent=[label||'没读到正文',item?.author,duration].filter(Boolean).join(' · ');
      title.textContent=item?.title||'';
      detail.textContent=!url?'一次只用一条链接。可返回修改，也可以直接粘贴材料。':
        item?.body?'这里只读了文字，没听原声。请核对下面的材料，缺的地方可以补上。':'没有拿到原片台词。请粘贴章节要点或导入字幕，避免写成别的故事。';
      if(item?.body&&!edited&&!loading)story.value=item.body;
      else if(item?.body)detail.textContent='读到了公开文字，保留下方手动填写或导入的内容。';
      enable();
    })();
  }
  return {open,brief,subtitles,links,has};
})();

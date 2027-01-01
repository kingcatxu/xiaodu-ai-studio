// Local handoff for the open project. Only public copy, spoken lines and
// subtitle cues are allowed into the files. Never serialize project/job data.
window.XiaoduDeliveryKit=(()=>{
  'use strict';
  const list=v=>Array.isArray(v)?v:[];
  const clean=v=>typeof v==='string'?v.trim():'';
  const oneLine=v=>clean(v).replace(/[\u0000-\u001f\u007f]+/gu,' ');
  const ms=v=>typeof v==='number'||typeof v==='string'&&v.trim()?Math.round(Number(v)*1000):NaN;
  const valid=n=>Number.isSafeInteger(n)&&n>=0&&n<=86400000;
  const pad=n=>String(n).padStart(2,'0');
  const clock=n=>pad(Math.floor(n/3600000))+':'+pad(Math.floor(n/60000)%60)+':'+pad(Math.floor(n/1000)%60)+','+String(n%1000).padStart(3,'0');
  const short=n=>clock(n).replace(/^00:/u,'').replace(',','.');
  const filename=title=>Array.from(oneLine(title).replace(/[\\/:*?"<>|\u202a-\u202e\u2066-\u2069]/gu,'_')).slice(0,46).join('').replace(/^[. ]+|[. ]+$/gu,'')||'作品';
  function srt(cues){
    return cues.filter(c=>oneLine(c.text)).map((cue,index)=>{
      // Prevent subtitle markup and blank lines from introducing extra cues.
      const value=oneLine(cue.text).replace(/</gu,'＜').replace(/>/gu,'＞');
      return [index+1,clock(cue.start)+' --> '+clock(cue.end),value,''].join('\r\n');
    }).join('\r\n');
  }
  function voices(project,actors){
    const roles=project.script?.case_drama?.roles||{};
    const labels=new Map(),aliases=new Map();
    for(const a of list(actors)){
      if(!a?.id)continue;
      const name=a.id==='owner'&&a.active_visual_version_id==='owner_noir_v8'&&a.name==='店主'
        ?'老板':oneLine(a.name).replace(/（[^（）]+）$/u,'');
      if(name)labels.set(a.id,name);
      for(const alias of [name,oneLine(a.name),a.id])if(alias)aliases.set(alias,a.id);
    }
    for(const [id,role] of Object.entries(roles)){
      if(!oneLine(role))continue;
      labels.set(id,oneLine(role));aliases.set(id,id);aliases.set(oneLine(role),id);
    }
    const label=id=>{
      if(!id)return '旁白';
      if(!labels.has(id))labels.set(id,'演员 '+(labels.size+1));
      return labels.get(id);
    };
    // Only strip a known actor's exact prefix. A colon in a quote or a time
    // belongs to the speaker and must survive the plain-text download.
    function parse(raw,id){
      let text=oneLine(raw);
      const match=/^([^：:]{1,80})[：:]\s*(.*)$/u.exec(text);
      const speaker=match&&aliases.get(match[1].trim());
      if(speaker&&(!id||speaker===id)){id=speaker;text=match[2];}
      return {speaker:label(id),text};
    }
    return parse;
  }
  function scriptLines(project,parse){
    const script=project.script||{};
    const lines=raw=>clean(raw).split(/[\r\n]+/u).map(v=>parse(v)).filter(r=>r.text);
    const body=lines(script.body);
    const hook=lines(script.hook),cta=lines(script.cta);
    if(hook.length===1&&hook[0].text===body[0]?.text)hook.pop();
    if(cta.length===1&&cta[0].text===body.at(-1)?.text)cta.pop();
    return [...hook,...body,...cta];
  }
  const transcript=(rows,includeNames=false,filter='')=>rows.filter(row=>!filter||row.speaker===filter)
    .map(row=>(includeNames?row.speaker+'：':'')+row.text).join('\r\n');

  function timed(form,scenes,parse,ready,hasSidecar,reference){
    const clips=list(form.clips).filter(Boolean);
    const byId=new Map(scenes.filter(s=>s.id).map(s=>[s.id,s]));
    const videos=clips.filter(c=>c.track==='video'&&c.enabled!==false);
    const stale=ready===false&&videos.length||scenes.some(s=>s.media_stale)||videos.some(c=>c.stale);
    const shared=!!form.settings?.happywan_output_asset_id;
    const disabled=new Set(clips.filter(c=>c.track==='video'&&c.enabled===false).map(c=>c.scene_id).filter(Boolean));
    for(const c of videos)disabled.delete(c.scene_id);
    // Prefer the editor's text track. HappyWan keeps its estimated track
    // switched off by default so that the film has no burned-in subtitles.
    const textClips=clips.filter(c=>c.track==='text'&&!c.stale&&oneLine(c.text||c.title));
    const active=textClips.filter(c=>c.enabled!==false);
    // A finished edit can have a separate, manually timed SRT and no
    // burned-in captions. Prefer its calibrated cues only for that revision.
    const separate=!active.length&&hasSidecar&&textClips.every(c=>c.timing_source==='manual');
    const source=active.length?active:textClips.filter(c=>(separate||c.timing_source==='script_estimate')&&!disabled.has(c.scene_id));
    const fromClips=(items,read)=>items.map(c=>({
      start:ms(c.start),end:ms(c.start)+ms(c.duration),text:oneLine(read(c))
    })).filter(c=>c.text).sort((a,b)=>a.start-b.start);
    const complete=rows=>rows.length&&rows.every(c=>valid(c.start)&&valid(c.end)&&c.end>c.start);
    const sceneText=s=>parse(s.caption||s.text,s.actor_id||s.direction?.actor_id).text;
    if(!stale&&source.length&&source.every(c=>!c.scene_id||!scenes.length||byId.has(c.scene_id))){
      const cues=fromClips(source,c=>parse(c.text||c.title,byId.get(c.scene_id)?.actor_id).text);
      if(complete(cues)){
        const estimated=!separate&&(!active.length||form.settings?.caption_timing==='estimated'||source.some(c=>c.timing_source==='script_estimate'));
        return {cues,estimated,source:estimated?'字幕轨估时':'字幕轨时间'};
      }
    }
    // Preserve trims, gaps and repeats when constructing a new subtitle
    // from edited video clips. One full-film asset spans many scenes.
    if(!stale&&!shared&&videos.length&&videos.every(c=>c.scene_id&&byId.has(c.scene_id))){
      const cues=fromClips(videos,c=>sceneText(byId.get(c.scene_id)));
      if(complete(cues))return {cues,estimated:true,source:'按剪辑估时'};
    }
    // A saved replay can contain an intro, pauses or gaps between chapters.
    // Preserve its timecodes when a better subtitle/edit track isn't available.
    const spans=reference&&form.script?.replay?.spans;
    if(Array.isArray(spans)&&spans.length===scenes.length&&spans.every(span=>Array.isArray(span)&&span.length===2)){
      const rows=scenes.map((s,i)=>({start:ms(spans[i][0]),end:ms(spans[i][1]),text:sceneText(s)}));
      const length=ms(reference.duration);
      if(complete(rows)&&rows.every((r,i)=>!i||r.start>=rows[i-1].end)&&
        (!length||rows.at(-1).end<=length+1)&&rows.some(r=>r.text))
        return {cues:rows.filter(r=>r.text),estimated:true,source:'复拍分镜时间'};
    }
    const cues=[];
    let cursor=0;
    for(const scene of scenes){
      const take=list(scene.takes).find(t=>t?.id&&t.id===scene.active_take_id);
      const duration=ms(scene.duration??take?.duration??scene.audio_duration);
      if(!valid(duration)||!duration||!valid(cursor+duration)){
        return {cues:[],note:'有些镜头缺少时长，补全后再下载字幕。台词仍可单独下载。'};
      }
      const value=sceneText(scene);
      if(value)cues.push({start:cursor,end:cursor+duration,text:value});
      cursor+=duration;
    }
    return {cues,estimated:true,source:'按分镜估时',note:cues.length?'':'准备好带台词的分镜，就能下载字幕。'};
  }

  function prepare({project={},actors=[],output,timelineReady}={}){
    const script=project.script||{};
    const current=!!(output&&project.id&&output.project_id===project.id&&!output.result?.stale&&
      project.revision!=null&&output.result?.output_revision!=null&&Number(project.revision)===Number(output.result.output_revision));
    const draft=current?output.result.douyin_draft:null;
    const title=oneLine(script.title)||oneLine(project.name)||oneLine(draft?.title);
    const summary=[script.summary,draft?.description].map(oneLine).find(t=>t&&t!==title&&t!==oneLine(script.body)&&
      !oneLine(script.body).includes(t)&&!/^(?:xiaodu|owner|actor_\w+|镜头|旁白|台词|脚本|分镜)[：:]/u.test(t));
    const publication=[title,script.replay?.version===1&&typeof script.replay.caption==='string'?script.replay.caption:summary].filter(Boolean).join('\n\n');
    const scenes=list(project.scenes).filter(Boolean),parse=voices(project,actors);
    let rows=scenes.map(s=>parse(s.text||s.caption,s.actor_id||s.direction?.actor_id)).filter(r=>r.text);
    const fromScript=!rows.length;
    if(fromScript)rows=scriptLines(project,parse);
    const hasSidecar=current&&list(output.result.downloads).some(row=>/\.srt$/i.test(row?.name||''));
    const timing=timed(project,scenes,parse,timelineReady,hasSidecar,current&&output.kind==='reference'&&output.result);
    const outdated=!!output&&!current;
    const estimated=!!timing.estimated||!current;
    const revision=Number.isSafeInteger(project.revision)?' v'+project.revision:'';
    const warning=outdated?'你在看旧版成片。这里导出的是当前稿，请核对后再用。':
      project.settings?.script_needs_rewrite?'创作要求有变化，这里仍是上次保存的内容。':'';
    const cut=current&&output.kind==='reference'?oneLine(output.result.name).replace(/\.mp4$/iu,''):'';
    const reviewTitle=cut?(cut.split(/[-·]/u).at(-1).trim()||cut)+' · '+title:title;
    return {...timing,estimated,rows,fromScript,title,publication,warning,
      version:(current?'当前成片':'当前稿')+revision,filename:filename(title),reviewTitle};
  }
  const encode=text=>'\ufeff'+text.replace(/\r\n?|\n/gu,'\r\n');
  function files(snapshot,publication){
    return [
      [snapshot.estimated?'字幕_估时待校准.srt':'字幕.srt',srt(snapshot.cues)],
      ['纯台词.txt',transcript(snapshot.rows)],
      ['分角色台词.txt',transcript(snapshot.rows,true)],
      ['发布文案.txt',clean(publication)]
    ].filter(([,value])=>value).map(([name,value])=>[name,encode(value)]);
  }
  function download(name,blob){
    const a=document.createElement('a');
    const url=URL.createObjectURL(blob);
    try{
      a.href=url;a.download=name;
      document.body.append(a);a.click();
    }finally{
      a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
    }
  }

  const icons={
    close:'M6 6l12 12M6 18 18 6',
    folder:'M3 6q0-1 1-1h5l2 2h9q1 0 1 1v10q0 1-1 1H4q-1 0-1-1zM3 10h18',
    copy:'M9 9h11v12H9zM15 6V3H4v12h2',
    download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
    captions:'M3 5h18v14H3zM7 11h2m3 0h5M7 15h6m3 0h1',
    script:'M4 4h16v12H9l-5 4zM8 8h8m-8 4h5',
    cover:'M3 4h18v16H3zM3 16l5-6 4 5 2-2 7 7M15 8a1 1 0 1 0 2 0 1 1 0 0 0-2 0',
    notes:'M4 4h16v13H9l-5 4zM8 8h8M8 12h4',
    pencil:'M4 15 16 3l5 5L9 20l-6 1zM13 6l5 5'
  };
  const icon=name=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[name]+'"/></svg>';
  // Keep edits through an accidental close only for this in-memory project
  // and revision. Never write a private manuscript to persistent storage.
  const drafts=new WeakMap();
  let live;
  function close(){live?.close();}
  function open(input={}){
    close();
    const data=prepare(input),dialog=document.createElement('dialog');
    const focus=document.activeElement;
    dialog.className='xd-delivery';
    dialog.setAttribute('aria-labelledby','dk-title');
    // This template contains fixed labels only. Project content is inserted
    // as text nodes or form values, including titles and role names.
    dialog.innerHTML=`
      <header><div><h2 id="dk-title">发布资料</h2><span class="dk-version"></span></div>
        <button type="button" class="dk-close" aria-label="关闭发布资料">${icon('close')}</button>
        <p class="dk-name"></p>
      </header>
      <p class="dk-warning" hidden></p>
      <nav role="tablist" aria-label="资料种类">
        <button id="dk-captions" type="button" role="tab" aria-controls="dk-panel">${icon('captions')}字幕</button>
        <button id="dk-script" type="button" role="tab" aria-controls="dk-panel">${icon('script')}台词</button>
        <button id="dk-copy" type="button" role="tab" aria-controls="dk-panel">${icon('pencil')}发布文案</button>
        ${window.XiaoduCoverLab?'<button id="dk-cover" type="button" role="tab" aria-controls="dk-cover-panel">'+icon('cover')+'封面工坊</button>':''}
        ${window.XiaoduReviewNotes?'<button id="dk-notes" type="button" role="tab" aria-controls="dk-notes-panel">'+icon('notes')+'审片笔记</button>':''}
      </nav>
      <section id="dk-panel" role="tabpanel" tabindex="0">
        <div class="dk-meta"><strong></strong><span></span><button class="dk-edit" type="button" aria-pressed="false">校对字幕</button>
          <button class="dk-fine" type="button" aria-haspopup="dialog" hidden>字幕精修</button>
        </div>
        <p class="dk-help"></p>
        <div class="dk-script-tools">
          <label><input type="checkbox" checked>带角色名</label>
          <select aria-label="选择角色"></select>
        </div>
        <ol class="dk-cues" tabindex="0" aria-label="字幕时间与内容"></ol>
        <textarea rows="7" class="dk-text" spellcheck="false" autocomplete="off"></textarea>
      </section>
      <section id="dk-cover-panel" role="tabpanel" aria-labelledby="dk-cover" tabindex="0" hidden></section>
      <section id="dk-notes-panel" role="tabpanel" aria-labelledby="dk-notes" tabindex="0" hidden></section>
      <div class="dk-status" role="status" aria-live="polite"></div>
      <footer>
        <button type="button" class="dk-zip" title="字幕、两份台词和发布文案，不含视频">${icon('folder')}打包下载</button>
        <button type="button" class="dk-clipboard">${icon('copy')}复制</button>
        <button type="button" class="dk-download">${icon('download')}<span></span></button>
      </footer>`;
    const $=selector=>dialog.querySelector(selector);
    const tabs=[...dialog.querySelectorAll('[role=tab]')];
    const panel=$('#dk-panel'),help=$('.dk-help'),tools=$('.dk-script-tools');
    const roll=$('.dk-cues'),text=$('.dk-text'),speakers=$('select'),names=$('input');
    const status=$('.dk-status'),save=$('.dk-download'),copy=$('.dk-clipboard'),bundle=$('.dk-zip');
    const count=$('.dk-meta span'),meta=$('.dk-meta strong');
    $('.dk-name').textContent=data.title||'未命名作品';
    $('.dk-version').textContent=data.version;
    if(data.warning){
      $('.dk-warning').textContent=data.warning;$('.dk-warning').hidden=false;
    }
    for(const speaker of ['',...new Set(data.rows.map(r=>r.speaker))]){
      const option=document.createElement('option');option.value=speaker;option.textContent=speaker||'全部角色';
      speakers.append(option);
    }
    const project=input.project,backup=drafts.get(project);
    const resume=backup&&project.revision===backup.revision&&data.publication===backup.original;
    const original=data.cues.map(c=>c.text),signature=JSON.stringify(data.cues);
    const recover=resume&&backup.signature===signature&&backup.changes;
    const edit=$('.dk-edit'),records=[];
    let proof=Boolean(recover),publication=resume?backup.value:data.publication,active,disposed=false,busy=false;
    for(const [i,cue] of data.cues.entries()){
      if(recover)cue.text=backup.changes[i];
      const row=document.createElement('li'),time=document.createElement('span'),line=document.createElement('span');
      time.textContent=short(cue.start)+' – '+short(cue.end);
      line.textContent=cue.text;
      row.append(time,line);roll.append(row);
      records.push({row,line,time});
    }
    const incomplete=()=>data.cues.findIndex(c=>!oneLine(c.text));
    function renderCues(){
      const offset=roll.scrollTop;
      edit.textContent=proof?'完成校对':'校对字幕';
      edit.setAttribute('aria-pressed',String(proof));
      for(const [i,cue] of data.cues.entries()){
        const {row,line,time}=records[i];
        line.textContent=cue.text;
        row.replaceChildren(time);
        if(!proof){row.append(line);continue;}
        const group=document.createElement('div'),field=document.createElement('textarea'),reset=document.createElement('button');
        group.className='dk-correction';
        field.value=cue.text;field.rows=2;field.spellcheck=false;
        field.setAttribute('aria-label','第 '+(i+1)+' 条字幕，'+time.textContent);
        reset.type='button';reset.textContent='还原';
        reset.setAttribute('aria-label','还原第 '+(i+1)+' 条字幕');
        const mark=()=>{
          reset.disabled=cue.text===original[i];
          field.setAttribute('aria-invalid',String(!oneLine(cue.text)));
        };
        const apply=()=>{cue.text=field.value;mark();keepDraft();update();};
        field.addEventListener('input',apply);
        reset.addEventListener('click',()=>{field.value=original[i];apply();field.focus({preventScroll:true});});
        mark();group.append(field,reset);row.append(group);
      }
      roll.scrollTop=offset;
    }
    function keepDraft(){
      if(!project)return;
      const changes=data.cues.some((c,i)=>original[i]!==c.text)?data.cues.map(c=>c.text):null;
      if(!changes&&publication===data.publication)drafts.delete(project);
      else drafts.set(project,{revision:project.revision,original:data.publication,value:publication,changes,signature});
    }
    const selected=()=>active===0?srt(data.cues):active===1?transcript(data.rows,names.checked,speakers.value):publication.trim();
    function update(){
      const value=selected();
      count.textContent=active===0?data.cues.length+' 条':active===1?(value?value.split(/\r?\n/u).length:0)+' 句':Array.from(value).length+' 字';
      const empty=incomplete();
      save.disabled=copy.disabled=!value||active===0&&empty>=0;
      bundle.disabled=busy||empty>=0||!(data.cues.length||data.rows.length||publication.trim());
      status.textContent=empty>=0?'第 '+(empty+1)+' 条字幕是空的，请补全或还原再导出字幕。':'';
    }
    let cover,notes,caption;
    const fine=$('.dk-fine');
    fine.addEventListener('click',()=>{
      if(disposed||!window.CaptionLab)return;
      caption=window.CaptionLab.open({
        title:data.filename,cues:data.cues,estimated:data.estimated,source:data.source,
        film:window.XiaoduCoverLab?.film(input)||'',
        valid:()=>!disposed&&(!input.valid||input.valid())
      });
    });
    const coverTab=tabs.indexOf($('#dk-cover')),notesTab=tabs.indexOf($('#dk-notes'));
    function show(index){
      active=index;
      tabs.forEach((tab,i)=>{
        tab.setAttribute('aria-selected',String(index===i));tab.tabIndex=index===i?0:-1;
      });
      const designing=index===coverTab,reviewing=index===notesTab;
      if(!reviewing)notes?.pause();
      dialog.classList.toggle('dk-designing',designing);
      dialog.classList.toggle('dk-reviewing',reviewing);
      $('#dk-title').textContent=reviewing?(data.reviewTitle||'审片笔记'):'发布资料';
      $('#dk-title').title=$('#dk-title').textContent;
      panel.hidden=status.hidden=$('footer').hidden=designing||reviewing;
      $('#dk-cover-panel').hidden=!designing;
      $('#dk-notes-panel').hidden=!reviewing;
      if(reviewing){
        if(notes)notes.sync();
        else notes=window.XiaoduReviewNotes.mount($('#dk-notes-panel'),{input,data,download,closeReview:dispose});
        return;
      }
      if(designing){
        if(cover)cover.sync?.();
        else cover=window.XiaoduCoverLab.mount($('#dk-cover-panel'),{input,data,download,publication:()=>publication});
        return;
      }
      panel.setAttribute('aria-labelledby',tabs[index].id);
      save.querySelector('span').textContent=index===0?'下载 SRT':'下载 TXT';
      edit.hidden=index!==0||!data.cues.length;
      fine.hidden=index!==0||!window.CaptionLab;
      roll.hidden=index!==0||!data.cues.length;
      if(index!==0)roll.replaceChildren();
      else{roll.replaceChildren(...records.map(r=>r.row));renderCues();}
      tools.hidden=index!==1||!data.rows.length;
      text.hidden=index===0;
      text.readOnly=index!==2;
      if(index===0){
        meta.textContent=data.source||'还没有字幕';
        help.textContent=proof?'只改下载的字幕文字，时间不变。刷新前请下载。':data.note||(data.estimated?'字幕按现有时间估算，发布前请对着成片听一遍。':'沿用剪辑里的字幕时间，发布前请再对一下口型。');
      }else if(index===1){
        meta.textContent=data.fromScript?'按剧本顺序':'按分镜顺序';
        help.textContent=data.rows.length?'选一个角色就能单独导出他的台词。打包会保留全部角色。':'剧本里还没有台词。';
        text.setAttribute('aria-label','台词预览');text.placeholder='等写好剧本，再来这里下载。';text.value=selected();
      }else{
        meta.textContent='标题和简介';
        help.textContent='改动暂时留在当前页面。切换作品或刷新前，请先复制或下载。';
        text.setAttribute('aria-label','编辑发布文案');text.placeholder='写下标题和简介，想带的话题也可以写在这里。';text.value=publication;
      }
      panel.scrollTop=roll.scrollTop=text.scrollTop=0;
      update();
    }
    function dispose(){
      if(disposed)return;
      disposed=true;
      cover?.dispose();
      caption?.close();
      notes?.dispose();
      window.removeEventListener('pagehide',dispose);
      if(dialog.open)dialog.close();
      dialog.remove();live=null;
      if(focus?.isConnected)focus.focus({preventScroll:true});
      input.onReviewClose?.();
    }
    edit.addEventListener('click',()=>{
      if(proof&&incomplete()>=0){roll.querySelector('[aria-invalid=true]')?.focus();return;}
      const at=roll.scrollTop;
      proof=!proof;show(0);roll.scrollTop=at;
    });
    $('.dk-close').addEventListener('click',dispose);
    tabs.forEach((tab,i)=>tab.addEventListener('click',()=>show(i)));
    dialog.addEventListener('keydown',e=>{
      e.stopPropagation();
      if(e.isComposing||e.ctrlKey||e.altKey||e.metaKey)return;
      if(e.key==='Escape'){e.preventDefault();dispose();return;}
      if(!tabs.includes(e.target))return;
      const next={ArrowLeft:(active+tabs.length-1)%tabs.length,ArrowRight:(active+1)%tabs.length,Home:0,End:tabs.length-1}[e.key];
      if(typeof next==='number'){e.preventDefault();show(next);tabs[next].focus();}
    });
    dialog.addEventListener('close',dispose);
    dialog.addEventListener('cancel',dispose);
    window.addEventListener('pagehide',dispose);
    text.addEventListener('input',()=>{
      if(active===2){publication=text.value;keepDraft();update();}
    });
    for(const el of [names,speakers])el.addEventListener('change',()=>show(1));
    save.addEventListener('click',()=>{
      const content=selected();
      if(!content)return;
      const suffix=active===0?(data.estimated?'字幕_估时待校准.srt':'字幕.srt'):active===1?
        (speakers.value?filename(speakers.value)+'_':'')+(names.checked?'分角色台词.txt':'纯台词.txt'):'发布文案.txt';
      try{
        const type=active===0?'application/x-subrip':'text/plain';
        download(data.filename+'_'+suffix,new Blob([encode(content)],{type:type+';charset=utf-8'}));
        status.textContent='已请求下载，请在浏览器里查看。';
      }catch{status.textContent='下载遇到问题，可以先复制。';}
    });
    copy.addEventListener('click',async()=>{
      const content=selected(),index=active;
      if(!content)return;
      try{
        await navigator.clipboard.writeText(content);
        if(!disposed&&index===active&&content===selected())status.textContent='已复制';
      }catch{
        if(disposed||index!==active||content!==selected())return;
        if(active===0){
          roll.hidden=true;text.hidden=false;text.value=content;text.setAttribute('aria-label','字幕文本');
        }
        text.focus();text.select();
        status.textContent='浏览器没能复制，已选中文字，请手动复制。';
      }
    });
    bundle.addEventListener('click',async()=>{
      if(busy||incomplete()>=0)return;
      const entries=files(data,publication);
      if(!entries.length)return;
      busy=true;bundle.disabled=true;status.textContent='正在整理文件…';
      try{
        const {makeZip}=await import('./douyin-data.js');
        if(disposed)return;
        download(data.filename+'_发布资料.zip',makeZip(entries,{asBlob:true}));
        status.textContent='已打包 '+entries.length+' 份资料，不含视频。';
      }catch{status.textContent='打包遇到问题，请分别下载。';}
      finally{busy=false;bundle.disabled=incomplete()>=0||!(data.cues.length||data.rows.length||publication.trim());}
    });
    document.body.append(dialog);
    live={close:dispose};
    try{
      const requested=input.openReviewCut===true?notesTab:input.tab==='cover'?coverTab:input.tab==='notes'?notesTab:-1;
      show(requested>=0?requested:recover?0:resume&&backup.value!==data.publication?2:data.cues.length?0:data.rows.length?1:2);
      if(recover&&incomplete()<0)status.textContent='已找回刚才校对的字幕。';
      else if(!recover&&resume&&backup.value!==data.publication)status.textContent='已找回刚才编辑的文案。';
      dialog.showModal();tabs[active].focus({preventScroll:true});
    }catch(error){dispose();throw error;}
    return live;
  }
  return {open,close,prepare,files};
})();

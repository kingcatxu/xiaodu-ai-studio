'use strict';

// A silent, in-memory teleprompter. Reading pace is independent of the
// soundtrack and edited timeline, even when a completed video is available.
window.XiaoduRehearsal=(()=>{
  const clean=value=>typeof value==='string'?value.trim():'';
  const pad=n=>String(n).padStart(2,'0');
  const clock=t=>pad(Math.floor(t/60))+':'+pad(Math.floor(t%60));
  const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh',{granularity:'grapheme'}):null;
  const letters=text=>segmenter?Array.from(segmenter.segment(text),s=>s.segment):Array.from(text);

  function manuscript({project,actors=[]}){
    const scenes=(project?.scenes||[]).filter(s=>clean(s?.text));
    const script=project?.script||{},roles=script.case_drama?.roles||{};
    const names=new Map();
    for(const [id,value] of Object.entries(roles))if(clean(value)){
      names.set(id,value);
      names.set(value,value);
    }
    for(const actor of actors){
      const name=clean(actor.name);
      if(!name)continue;
      const display=actor.id==='owner'&&actor.active_visual_version_id==='owner_noir_v8'&&name==='店主'
        ?'老板':name.replace(/（[^（）]+）$/u,'');
      const role=names.get(actor.id)||display;
      for(const label of [actor.id,name,display])if(label)names.set(label,role);
    }
    // Only strip a known speaker at the start. Times, quoted speech and
    // explanatory colons belong to the original line.
    function parse(text){
      const match=/^([^:：\r\n]{1,80})[：:]\s*(.+)$/u.exec(text);
      const speaker=match&&names.get(match[1].trim());
      return speaker?{speaker,text:match[2]}:{speaker:'',text};
    }
    const split=value=>clean(value).split(/[\n\r]+/u).map(clean).filter(Boolean).map(parse);
    const body=split(script.body),hook=split(script.hook),cta=split(script.cta);
    const repeated=(summary,line)=>scenes.length<=body.length&&summary.length===1&&
      summary[0].text===line?.text&&(!summary[0].speaker||!line.speaker||summary[0].speaker===line.speaker);
    const draft=[...(repeated(hook,body[0])?[]:hook),...body,...(repeated(cta,body.at(-1))?[]:cta)];
    const board=scenes.map(s=>{
      const line=parse(clean(s.text));
      return {speaker:names.get(s.actor_id)||line.speaker,text:line.text};
    });
    // Never borrow names by index from an obsolete storyboard.
    const matches=draft.length===board.length&&draft.every((row,i)=>row.text===board[i].text);
    const host=project?.format==='口播'&&names.get(project.settings?.presenter_actor_id);
    const rows=body.length||!board.length?draft:board;
    const rates=new Map((project?.workflow?.performance_plan||[]).map(beat=>[beat.scene_id,Number(beat.tts?.speed)]));
    return rows.map((row,i)=>{
      const speaker=row.speaker||(matches&&board[i].speaker)||host||'旁白';
      const chars=letters(row.text);
      const pauses=chars.filter(c=>/[，,、：:；;。！？!?…]/u.test(c)).length;
      // Match the chosen performance only when the script and shot still
      // agree. Respect a fixed actor speed and the reader's local multiplier.
      const scene=(matches||rows===board)&&scenes[i];
      const override=scene&&project?.settings?.actor_voice_overrides?.[scene.actor_id]?.speed;
      const planned=project?.settings?.delivery_style&&scene&&(!row.speaker||row.speaker===board[i].speaker)
        ?Number(override??rates.get(scene.id)):1;
      const rate=planned>=.5&&planned<=2?planned:1;
      const duration=Math.max(1.5,(chars.length/4.5+pauses*.13+.3)/rate);
      return {speaker,chars,duration};
    });
  }

  // Page at punctuation first, with grapheme-safe hard breaks for long
  // unpunctuated monologues. Resizing must not change the reading clock.
  function paginate(lines,focus,capacity){
    let cursor=0;
    const pages=[];
    let number=0;
    for(const [i,line] of lines.entries()){
      if(focus&&line.speaker!==focus)continue;
      const {chars,duration,speaker}=line;
      const first=pages.length;
      number++;
      for(let from=0;from<chars.length;){
        let to=Math.min(chars.length,from+capacity);
        if(to<chars.length){
          // Keep enough words on the last page to read it at a natural pace.
          if(chars.length-to<Math.min(5,capacity*.35))to=from+Math.ceil((chars.length-from)/2);
          for(let p=to;p>from+capacity*.48;p--){
            if(/[。？！；…，、：,.;!?\s]/u.test(chars[p-1])&&!/[”’」』）】]/u.test(chars[p])&&
              !(/[.,:]/u.test(chars[p-1])&&/\d/u.test(chars[p-2])&&/\d/u.test(chars[p]))){to=p;break;}
          }
          while(to>from+1&&/[。？！；…，、：,.;!?”’」』）】]/u.test(chars[to]))to--;
        }
        pages.push({speaker,text:chars.slice(from,to).join(''),source:i,number,
          part:pages.length-first+1,lineStart:cursor,lineEnd:cursor+duration,
          start:cursor+duration*(from/chars.length),end:cursor+duration*(to/chars.length)});
        from=to;
      }
      for(let j=first;j<pages.length;j++)pages[j].parts=pages.length-first;
      cursor+=duration;
    }
    return pages;
  }

  const glyphs={
    reader:'M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM7 9h10M7 13h6M9 21h6',
    close:'M6 6l12 12M6 18 18 6',
    previous:'M6 5v14M18 5 9 12l9 7z',
    next:'M18 5v14M6 5l9 7-9 7z',
    pause:'M7 5h3v14H7zM14 5h3v14h-3z',
    play:'M7 4l13 8-13 8z'
  };
  const icon=key=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+glyphs[key]+'"/></svg>';
  const button=(key,label,body=icon(key))=>'<button type="button" data-rh="'+key+
    '" title="'+label+'" aria-label="'+label+'">'+body+'</button>';
  function option(select,value,label){
    const item=document.createElement('option');
    item.value=value;
    item.textContent=label;
    select.append(item);
  }
  let current=null;
  function close(){
    window.XiaoduTakeBooth?.close();
    current?.close();
  }
  function open(input={}){
    if(window.XiaoduTakeBooth?.active)return window.XiaoduTakeBooth.active;
    close();
    const lines=manuscript(input);
    if(!lines.length)return null;
    const {project}=input;
    const title=clean(project.script?.title)||clean(project.name)||'我的短视频';
    const booth=(focus='',rate=1,source=0)=>window.XiaoduTakeBooth.open({
      rows:lines,paginate,title,focus,rate,source,valid:input.valid,space:input.space
    });
    if(input.record&&window.XiaoduTakeBooth)return booth();
    const origin=document.activeElement;
    const dialog=document.createElement('dialog');
    dialog.className='xd-rehearsal';
    dialog.setAttribute('aria-labelledby','rh-heading');
    // Only static strings are interpolated here. All user data stays in text
    // nodes. No identifiers, dialogue or preferences persist across accounts.
    dialog.innerHTML=
      '<header><h2 id="rh-heading">'+icon('reader')+'读稿排练</h2><span class="rh-title"></span>'+
        (window.XiaoduTakeBooth?button('booth','打开提词录制','提词录制'):'')+button('close','关闭排练')+'</header>'+
      '<div class="rh-tools">'+
        '<label class="rh-role"><span>练谁的词</span><select aria-label="练谁的词"></select></label>'+
        '<label class="rh-speed"><span>提词速度</span><select aria-label="提词速度"></select></label>'+
        '<div class="rh-size">'+button('smaller','缩小字号','字−')+button('larger','放大字号','字＋')+'</div>'+
      '</div>'+
      '<section class="rh-stage" aria-label="台词">'+
        '<div class="rh-speaker"></div>'+
        '<div class="rh-cue" tabindex="0" aria-live="polite" aria-atomic="true"><p></p></div>'+
        '<div class="rh-context"><span></span><b></b></div>'+
      '</section>'+
      '<footer>'+
        '<div class="rh-status"><label class="rh-picker"><span class="rh-index"></span><select aria-label="跳到指定台词"></select></label><span class="rh-clock"></span></div>'+
        '<input class="rh-seek" type="range" aria-label="排练进度" min="0" step="any" value="0">'+
        '<div class="rh-panel"><div class="rh-local">本机提词 · 无录音</div>'+
          '<div class="rh-transport">'+button('previous','上一句')+button('play','开始排练')+button('next','下一句')+'</div>'+
          button('step','逐句停','逐句停')+'</div>'+
        '<div class="rh-help">点句数跳转　空格开始或暂停　← → 翻屏　Esc 退出</div>'+
      '</footer>';
    const $=sel=>dialog.querySelector(sel),control=key=>$('[data-rh="'+key+'"]');
    const role=$('.rh-role select'),speed=$('.rh-speed select'),seek=$('.rh-seek'),play=control('play');
    const cue=$('.rh-cue'),words=$('.rh-cue p'),person=$('.rh-speaker'),counter=$('.rh-index'),time=$('.rh-clock');
    const stop=control('step'),picker=$('.rh-picker select');
    const speakers=[...new Set(lines.map(line=>line.speaker))];
    option(role,'',speakers.length>1?'全部角色':'全部台词');
    if(speakers.length>1)speakers.forEach(s=>option(role,s,s));
    role.disabled=speakers.length===1;
    for(const rate of [.5,.75,1,1.25,1.5,2])option(speed,String(rate),rate+' 倍');
    speed.value='1';
    stop.setAttribute('aria-pressed','false');
    $('.rh-title').textContent=title;
    const controller=new AbortController();
    const listen=(el,event,fn)=>el.addEventListener(event,fn,{signal:controller.signal});
    let pages=[],index=-1,position=0,total=0,frame=0,previous=0,playing=false,byLine=false,zoom=0,capacity=0,rate=1;
    let observer;
    function playLabel(){
      const label=playing?'暂停':position>=total?'再练一次':position>0?'继续':'开始排练';
      play.innerHTML=icon(playing?'pause':'play')+'<span>'+label+'</span>';
      play.setAttribute('aria-label',label);
      play.title=label;
    }
    function paint(at){
      position=Math.max(0,Math.min(total,at));
      if(index<0||position<pages[index].start||position>=pages[index].end){
        const next=pages.findIndex(p=>position<p.end);
        index=next===-1?pages.length-1:next;
        const page=pages[index],upcoming=pages[index+1],before=lines[page.source-1];
        const partner=role.value&&before&&before.speaker!==page.speaker&&pages[index-1]?.source!==page.source;
        person.textContent=page.speaker;
        words.textContent=page.text;
        cue.scrollTop=0;
        counter.textContent='第 '+page.number+' / '+pages.at(-1).number+' 句'+(page.parts>1?' · '+page.part+'/'+page.parts+' 屏':'');
        picker.value=String(page.source);
        control('previous').setAttribute('aria-label',page.part>1?'上一屏':'上一句');
        control('next').setAttribute('aria-label',page.part<page.parts?'下一屏':'下一句');
        control('previous').title=control('previous').getAttribute('aria-label');
        control('next').title=control('next').getAttribute('aria-label');
        control('previous').disabled=index===0;
        control('next').disabled=index===pages.length-1;
        $('.rh-context span').textContent=partner?'接上句':page.part<page.parts?'下一屏':upcoming?'下一句':'最后一句';
        $('.rh-context b').textContent=partner?before.speaker+'　'+before.chars.join(''):
          upcoming?upcoming.speaker+'　'+upcoming.text:'';
      }
      const now=position>=total?Math.ceil(total/rate):Math.floor(position/rate);
      const label=clock(now)+' / 预计 '+clock(Math.ceil(total/rate));
      if(time.textContent!==label){
        time.textContent=label;
        seek.setAttribute('aria-valuetext',label);
      }
      seek.value=String(position);
    }
    function layout(force=false,anchor){
      if(controller.signal.aborted)return;
      const base=Math.max(26,Math.min(48,Math.round(cue.clientWidth/10)));
      const size=base+zoom*4;
      words.style.fontSize=size+'px';
      const columns=Math.max(3,Math.floor(cue.clientWidth/size)-1);
      const rows=Math.max(1,Math.floor(cue.clientHeight/(size*1.42)));
      const count=Math.min(32,columns*rows);
      if(!force&&count===capacity)return;
      capacity=count;
      pages=paginate(lines,role.value,capacity);
      if(force){
        picker.replaceChildren();
        for(const p of pages){
          if(p.part!==1)continue;
          const chars=lines[p.source].chars;
          option(picker,String(p.source),'第 '+(p.source+1)+' 句 · '+p.speaker+'　'+chars.slice(0,35).join('')+(chars.length>35?'…':''));
        }
      }
      if(anchor){
        // Stay on the same source line through a role change. For a new
        // partner, use the next exchange or their last line at the end.
        const target=pages.find(p=>p.source>=anchor.source)||pages.at(-1);
        position=target.lineStart+(target.source===anchor.source?anchor.offset:0);
      }
      total=pages.at(-1).end;
      seek.max=String(total);
      index=-1;
      paint(position);
      playLabel();
    }
    function resize(step){
      zoom=Math.max(-2,Math.min(4,zoom+step));
      control('smaller').disabled=zoom===-2;
      control('larger').disabled=zoom===4;
      layout();
    }
    function pause(){
      cancelAnimationFrame(frame);
      playing=false;
      playLabel();
    }
    function tick(now){
      if(!playing||controller.signal.aborted)return;
      const end=pages[index].lineEnd;
      const at=position+Math.max(0,now-previous)*rate/1000;
      previous=now;
      if(byLine&&at>=end||at>=total){
        paint(byLine?end:total);
        pause();
        return;
      }
      paint(at);
      frame=requestAnimationFrame(tick);
    }
    function toggle(){
      if(playing){pause();return;}
      if(position>=total)paint(0);
      playing=true;
      playLabel();
      previous=performance.now();
      frame=requestAnimationFrame(tick);
    }
    function jump(at){
      paint(at);
      previous=performance.now();
      if(position>=total)pause();
      else playLabel();
    }
    function move(step){
      const page=pages[index+step];
      if(page)jump(page.start);
    }
    function dispose(){
      if(controller.signal.aborted)return;
      controller.abort();
      observer?.disconnect();
      cancelAnimationFrame(frame);
      if(dialog.open)dialog.close();
      dialog.remove();
      current=null;
      if(origin?.isConnected)origin.focus({preventScroll:true});
    }
    if(control('booth'))listen(control('booth'),'click',()=>{
      pause();
      booth(role.value,rate,pages[index]?.source||0);
    });
    listen(play,'click',toggle);
    listen(control('previous'),'click',()=>move(-1));
    listen(control('next'),'click',()=>move(1));
    listen(control('smaller'),'click',()=>resize(-1));
    listen(control('larger'),'click',()=>resize(1));
    listen(control('close'),'click',dispose);
    stop.title='每句结束后，停在下一句开头';
    listen(stop,'click',()=>{
      byLine=!byLine;
      stop.setAttribute('aria-pressed',String(byLine));
    });
    listen(role,'change',()=>{
      pause();
      const here=pages[index];
      layout(true,{source:here.source,offset:position>=total?0:position-here.lineStart});
    });
    listen(picker,'change',()=>{
      const target=pages.find(p=>p.source===Number(picker.value));
      if(target){pause();jump(target.lineStart);}
    });
    listen(speed,'change',()=>{
      rate=Number(speed.value);
      previous=performance.now();
      paint(position);
    });
    listen(seek,'input',()=>jump(Number(seek.value)));
    listen(dialog,'keydown',event=>{
      event.stopPropagation();
      if(event.ctrlKey||event.metaKey||event.altKey||event.isComposing||event.target.tagName==='SELECT')return;
      if(event.key==='Escape'){event.preventDefault();dispose();}
      if(event.key===' '&&(!event.target.closest('button')||event.target===play)){
        event.preventDefault();
        if(!event.repeat)toggle();
      }
      if(event.target!==seek&&['ArrowLeft','ArrowRight'].includes(event.key)){
        event.preventDefault();
        move(event.key==='ArrowLeft'?-1:1);
      }
    });
    listen(dialog,'close',dispose);
    listen(dialog,'cancel',dispose);
    listen(document,'visibilitychange',()=>{if(document.hidden)pause();});
    listen(window,'pagehide',dispose);
    document.body.append(dialog);
    current={close:dispose};
    try{
      dialog.showModal();
      layout(true);
      if(typeof ResizeObserver!=='undefined'){
        observer=new ResizeObserver(()=>layout());
        observer.observe(cue);
      }else listen(window,'resize',()=>layout());
      play.focus();
    }catch(error){dispose();throw error;}
    return current;
  }
  return {open,close};
})();

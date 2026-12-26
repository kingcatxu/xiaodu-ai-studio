'use strict';

// A private edit decision list. Each source row keeps its original clip time.
// Moving a row changes only its destination in the local cut.
window.XiaoduPaperCut=(()=>{
  const text=value=>typeof value==='string'?value.trim():'';
  const num=n=>Number.isFinite(Number(n))&&Number(n)>=0?Number(n):0;
  const sec=n=>Math.round(n*1000)/1000;
  const pretty=n=>sec(n)+' 秒';
  const pad=n=>String(n).padStart(2,'0');
  function clock(value){
    const ms=Math.round(value*1000);
    const fraction=String(ms%1000).padStart(3,'0').replace(/0{1,2}$/,'');
    return pad(Math.floor(ms/60000))+':'+pad(Math.floor(ms/1000)%60)+'.'+fraction;
  }
  // Keep matches in edit order. An excluded row is still a valid starting
  // point for a new extract. Finding it must not silently re-enable it.
  const normalize=value=>text(value).normalize('NFKC').toLowerCase();
  function matches(rows,query){
    const words=normalize(query).split(/\s+/u).filter(Boolean);
    if(!words.length)return [];
    return rows.filter(row=>{
      const full=normalize(row.speaker+' '+row.line);
      return words.every(word=>{
        const marker=/^(?:#|第)(\d+)(?:镜|句)?$/u.exec(word);
        return marker?Number(marker[1])===row.index+1:full.includes(word);
      });
    });
  }
  // A duration is a ceiling measured on the trimmed shots, not on source
  // timestamps (a real timeline can have gaps). Always keep the anchor whole.
  function timedEnd(rows,start,limit){
    const first=rows.findIndex(r=>r.index===start);
    if(first<0||!Number.isFinite(limit)||limit<=0)return null;
    let used=0,last=start;
    for(let i=first;i<rows.length;i++){
      used+=Math.round(rows[i].duration*1000);
      if(used>Math.round(limit*1000))break;
      last=rows[i].index;
    }
    return last;
  }
  function span(rows,start,end){
    const a=rows.findIndex(r=>r.index===start),b=rows.findIndex(r=>r.index===end);
    if(a<0||b<a)return null;
    return rows.slice(a,b+1);
  }
  function local(url){
    if(typeof url!=='string'||!url.startsWith('/media/'))return '';
    try{
      const name=decodeURIComponent(url.slice(7));
      return /[?#%\\\u0000-\u001f]/u.test(name)||name.split('/').some(s=>!s||s==='.'||s==='..')?'':url;
    }catch{return '';}
  }
  function source({project={},actors=[],assets=[],output,workTitle}={}){
    const scenes=(project.scenes||[]).filter(Boolean);
    const catalog=new Map(assets.map(a=>[a.id,a])),cast=new Map(actors.map(a=>[a.id,a]));
    const byId=new Map(scenes.filter(s=>s.id).map(s=>[s.id,s]));
    const video=(project.clips||[]).filter(c=>c?.track==='video');
    const active=video.filter(c=>c.enabled!==false).sort((a,b)=>a.start-b.start);
    const sharedId=project.settings?.happywan_output_asset_id;
    const shared=!!sharedId&&active.length===1&&sharedId===active[0].asset_id;
    const current=!!(output?.status==='completed'&&project.id&&project.id===output.project_id&&project.revision!=null&&
      output.result?.output_revision!=null&&!output.result.stale&&Number(project.revision)===Number(output.result.output_revision));
    const videoUrl=url=>/^\/media\/(uploads|outputs)\//.test(url)?local(url):'';
    const rendered=current?videoUrl(output.result.video_url):'';
    const rows=[];
    const valid=c=>Number.isFinite(+c.start)&&+c.start>=0&&num(c.duration)>0;
    const timeline=!shared&&active.length&&active.every(c=>valid(c)&&byId.has(c.scene_id));
    const estimated=!timeline;
    // Earlier browser renders may have a signature baked into the pixels.
    // Only substitute a complete native soundtrack and continuous matching
    // originals. Never discard a separate voice mix, or guess missing media.
    const version=output?.result?.presentation_version;
    const legacyOutput=Boolean(rendered&&(version!=null?Number(version)<4:output.kind==='render'));
    function originalsReady(){
      if((!timeline&&!shared)||!num(output.result.duration)||scenes.some(s=>s.media_stale))return false;
      if((project.clips||[]).some(c=>c?.track==='audio'&&c.enabled!==false&&Number(c.volume??1)>0))return false;
      if(shared){
        const whole=active[0];
        if(Number(whole.in??whole.trim_start??0)!==0||!scenes.length||!scenes.every(s=>num(s.duration)>0)||
            Math.abs(+whole.duration-scenes.reduce((total,s)=>total+num(s.duration),0))>=.04)return false;
      }
      let end=0;
      for(const c of active){
        const media=catalog.get(c.asset_id),offset=Number(c.in??c.trim_start??0);
        if(!valid(c)||c.stale||Math.abs(+c.start-end)>.002||!(offset>=0)||!(Number(c.volume??1)>0)||
            media?.kind!=='video'||media.deleted_at||media.has_audio!==true||media.origin==='browser-export'||media.url===rendered||
            !videoUrl(media.url)||num(media.duration)+.002<offset+(+c.duration)||
            !(c.native_audio===true||media.pipeline_audio==='native_happywan'))return false;
        end=+c.start+(+c.duration);
      }
      return Math.abs(end-num(output.result.duration))<=1/(num(project.fps)||25)+.002;
    }
    const film=legacyOutput&&originalsReady()?'':rendered;
    function append(scene,clip,start,duration,mapped){
      const actorId=scene.actor_id||scene.direction?.actor_id,actor=cast.get(actorId);
      const role=project.script?.case_drama?.roles;
      const speaker=text(role&&Object.hasOwn(role,actorId)&&role[actorId])||text(scene.speaker)||
        (actor?.name==='店主'&&actor.active_visual_version_id==='owner_noir_v8'?'老板':text(actor?.name).replace(/（[^（）]+）$/u,''))||'旁白';
      const line=text(scene.text)||text(scene.caption);
      const stale=!!(scene.media_stale||clip?.stale);
      const media=clip&&catalog.get(clip.asset_id);
      const image=catalog.get(scene.asset_id);
      const original=media?.kind==='video'&&!media.deleted_at?videoUrl(media.url):'';
      const url=mapped&&!stale?(film||original):'';
      const trim=num(clip?.in??clip?.trim_start);
      const sound=!!url&&(!!film||!!(media?.has_audio!==false&&num(clip?.volume??1)>0&&(clip?.native_audio||media?.pipeline_audio==='native_happywan')));
      rows.push({index:rows.length,speaker,line,start:sec(start),duration:sec(duration),sceneId:scene.id||'',clipId:clip?.id||'',
        offset:film?sec(start):sec(trim+start-num(clip?.start)),stale,url,sound,
        volume:film?1:Math.min(1,num(clip?.volume??1)),image:(!stale&&image?.kind==='image'&&!image.deleted_at&&local(image.url))||
          local(actor?.preview_url)||local(actor?.portrait_url)||''});
    }
    if(timeline){
      for(const clip of active)append(byId.get(clip.scene_id),clip,+clip.start,+clip.duration,true);
    }else if(scenes.length){
      // A single HappyWan clip names only the first scene. Its scene boundaries
      // are approximate. Never attach a shifted trim or stale revision to them.
      const whole=shared?active[0]:null;
      const length=scenes.reduce((n,s)=>n+num(s.duration),0);
      const mapped=scenes.every(s=>num(s.duration)>0)&&(!video.length&&!!film||
        whole&&valid(whole)&&!num(whole.in??whole.trim_start)&&Math.abs(+whole.duration-length)<.04);
      let cursor=num(whole?.start);
      for(const [i,scene] of scenes.entries()){
        const duration=mapped&&whole&&i===scenes.length-1?sec(num(whole.start)+num(whole.duration)-cursor):
          num(scene.duration)||num(scene.audio_duration)||Math.max(2,Array.from(text(scene.text)).length/4);
        append(scene,whole,cursor,Math.max(.001,duration),mapped);
        cursor=sec(cursor+duration);
      }
    }else{
      let cursor=0;
      const script=project.script||{};
      const lines=text(script.body).split(/[\r\n]+/u).map(text).filter(Boolean);
      if(text(script.hook)&&lines[0]!==text(script.hook))lines.unshift(text(script.hook));
      if(text(script.cta)&&lines.at(-1)!==text(script.cta))lines.push(text(script.cta));
      for(const raw of lines){
        const parts=/^([^：:\d\s]{1,12})[：:]\s*(.+)$/u.exec(raw);
        const line=parts?.[2]||raw, duration=Math.max(2,Array.from(line).length/4);
        append({speaker:parts?.[1],text:line},null,cursor,duration,false);
        cursor+=duration;
      }
    }
    return {rows,estimated,old:!!output&&!current,fromScript:!scenes.length,film:!!film,legacyOutput,
      name:text(workTitle)||text(project.script?.title)||text(project.name)||'我的短视频',revision:project.revision,
      total:sec(rows.reduce((t,row)=>t+row.duration,0))};
  }

  function editor(data,key){
    const history=[],future=[];
    const initial=()=>data.rows.map(({index})=>({index,keep:true,head:0,tail:0}));
    let items=initial(),saved=false;
    // Only indices, time ranges and toggles. Never cache dialogue, cast or media in storage.
    const stamp=JSON.stringify([data.revision,data.fromScript,data.rows.map(r=>[r.start,r.duration])]);
    const validTime=t=>Number.isFinite(t)&&t>=0&&Number.isSafeInteger(t*5);
    if(key)try{
      const savedCut=JSON.parse(window.sessionStorage.getItem(key));
      if(savedCut?.stamp===stamp&&Array.isArray(savedCut.items)&&savedCut.items.length===items.length){
        const seen=new Set(),next=[];
        for(const [index,keep,head,tail] of savedCut.items){
          if(!Number.isInteger(index)||!data.rows[index]||seen.has(index)||typeof keep!=='boolean'||
            !validTime(head)||!validTime(tail)||((head||tail)&&sec(data.rows[index].duration-head-tail)<.2))break;
          seen.add(index);next.push({index,keep,head,tail});
        }
        if(next.length===items.length){items=next;saved=true;}
      }
    }catch{/* Private browsing may block storage. */}
    function remember(){
      saved=false;
      if(!key)return;
      try{
        if(items.every((r,i)=>r.index===i&&r.keep&&!r.head&&!r.tail))window.sessionStorage.removeItem(key);
        else{
          const list=items.map(r=>[r.index,r.keep,r.head,r.tail]);
          window.sessionStorage.setItem(key,JSON.stringify({stamp,items:list}));
          saved=true;
        }
      }catch{try{window.sessionStorage.removeItem(key);}catch{}}
    }
    function change(action,index,end){
      if(action==='undo'||action==='redo'){
        const [from,to]=action==='undo'?[history,future]:[future,history];
        if(!from.length)return false;
        to.push(items);items=from.pop();remember();return true;
      }
      const next=action==='reset'?initial():items.map(item=>({...item}));
      const pos=next.findIndex(x=>x.index===index),row=next[pos];
      if(action==='extract'||action==='include'){
        const group=span(next,index,end);
        if(!group)return false;
        if(action==='extract')next.forEach(x=>x.keep=false);
        group.forEach(x=>x.keep=true);
      }
      else if(action==='all'||action==='none')next.forEach(x=>x.keep=action==='all');
      else if(action!=='reset'){
        if(!row)return false;
        if(action==='keep')row.keep=!row.keep;
        else if(action==='up'||action==='down'){
          const dest=pos+(action==='up'?-1:1);
          if(!next[dest])return false;
          [next[pos],next[dest]]=[next[dest],row];
        }else if(['head-in','head-out','tail-in','tail-out'].includes(action)){
          const [edge,operation]=action.split('-');
          row[edge]=sec(row[edge]+(operation==='in' ? .2 : -.2));
          if(row[edge]<0||sec(data.rows[index].duration-row.head-row.tail)<.2)return false;
        }else return false;
      }
      if(JSON.stringify(items)===JSON.stringify(next))return false;
      history.push(items);if(history.length>80)history.shift();
      future.length=0;items=next;remember();return true;
    }
    function snapshot(){
      let cursor=0;
      const rows=items.map(item=>{
        const base=data.rows[item.index],duration=sec(base.duration-item.head-item.tail);
        const dest=cursor;
        if(item.keep)cursor=sec(dest+duration);
        return {...base,...item,start:sec(base.start+item.head),offset:sec(base.offset+item.head),duration,dest};
      });
      const kept=rows.filter(row=>row.keep);
      const segments=kept.map(({sceneId,clipId,start,duration})=>({sceneId,clipId,start,duration,source:data.film?'output':'timeline'}));
      return {rows,kept,segments,saved,duration:cursor,canUndo:!!history.length,canRedo:!!future.length,
        exportable:!!kept.length&&kept.every(r=>r.url&&r.sceneId&&r.duration>0)};
    }
    return {change,snapshot};
  }
  function sheet(data,view){
    return JSON.stringify({title:data.name,revision:data.revision,unit:'seconds',estimated:data.estimated,duration:view.duration,
      segments:view.kept.map((r,i)=>({...view.segments[i],number:r.index+1,speaker:r.speaker,line:r.line,destination:r.dest}))},null,2);
  }
  function subtitles(view){
    const time=seconds=>{
      const ms=Math.round(seconds*1000);
      return pad(Math.floor(ms/3600000))+':'+pad(Math.floor(ms/60000)%60)+':'+pad(Math.floor(ms/1000)%60)+','+String(ms%1000).padStart(3,'0');
    };
    return view.kept.filter(row=>row.line).map((r,i)=>[i+1,time(r.dest)+' --> '+time(sec(r.dest+r.duration)),r.line.replace(/[\u0000-\u001f\u007f]+/gu,' ').replace(/</gu,'＜').replace(/>/gu,'＞')].join('\r\n')).join('\r\n\r\n')+'\r\n';
  }
  const paths={cut:'M20 4 8 15M20 20 8 9M5.5 3.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6M5.5 14.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6',
    up:'M6 11l6-6 6 6M12 5v14',down:'M6 13l6 6 6-6M12 19V5',close:'M5 5l14 14M5 19 19 5',play:'M6 4l13 8-13 8Z',
    pause:'M7 5h3v14H7zM14 5h3v14h-3z',sound:'M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6M19 6q5 6 0 12',
    silent:'M3 9h4l5-4v14l-5-4H3zM17 10l5 5m0-5-5 5',undo:'M8 5 3 10l5 5M3 10h11a6 6 0 0 1 6 6v2',redo:'M16 5l5 5-5 5M21 10H10a6 6 0 0 0-6 6v2',
    check:'M4 12l5 5L20 6',download:'M12 4v11M7 10l5 5 5-5M4 16v4h16v-4',
    prev:'M16 4l-8 8 8 8',next:'M8 4l8 8-8 8',search:'M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z'};
  const icon=id=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[id]+'"/></svg>';
  function button(id,label,content=icon(id)){
    return '<button type="button" data-pc="'+id+'" title="'+label+'" aria-label="'+label+'">'+content+'</button>';
  }
  let active=null;
  function close(){active?.close();}
  function open(input={}){
    const data=source(input);
    if(!data.rows.length)return null;
    close();
    const key=input.space&&input.project?.id&&data.revision!=null?
      'xd-cut-1:'+JSON.stringify([input.space,input.project.id]):null;
    const origin=document.activeElement,edit=editor(data,key),dialog=document.createElement('dialog');
    const hasMedia=data.rows.some(r=>r.url);
    dialog.className='xd-paper';
    dialog.setAttribute('aria-labelledby','pcTitle');
    dialog.innerHTML=`
      <header><span class="pc-logo">${icon('cut')}</span>
        <div><h2 id="pcTitle">按台词粗剪</h2><p></p></div>
        ${button('undo','撤销')}${button('redo','重做')}${button('reset','还原全部','还原')}${button('close','关闭粗剪')}
      </header>
      <main>
        <section class="pc-screen" aria-label="粗剪预览">
          <div class="pc-stats"><div>选中 <b></b></div><span></span></div>
          <div class="pc-stage">
            <div class="pc-visual"></div><span class="pc-stamp"></span>
            <div class="pc-caption"><b></b><p></p></div>
          </div>
          <div class="pc-playbar">
            ${button('play','播放粗剪')}<time></time>
            <input type="range" min="0" step="0.01" aria-label="剪后进度">
            ${button('sound','打开原声',icon('silent'))}
          </div>
          <div class="pc-trims">
            <div><b>开头</b>${button('head-out','恢复开头 0.2 秒','−')}<span></span>${button('head-in','剪掉开头 0.2 秒','＋')}</div>
            <div><b>结尾</b>${button('tail-out','恢复结尾 0.2 秒','−')}<span></span>${button('tail-in','剪掉结尾 0.2 秒','＋')}</div>
          </div>
          <p class="pc-note"></p>
        </section>
        <section class="pc-transcript" aria-label="时间线">
          <div class="pc-toolbar"><strong></strong>${button('all','全选镜头','全选')}${button('none','取消全选','清空选择')}</div>
          <div class="pc-find">
            <label>${icon('search')}<input type="search" aria-label="查台词、角色或镜号" placeholder="搜台词、角色或 #15" autocomplete="off" maxlength="100"></label>
            <small aria-live="polite"></small>${button('prev','上一处')}${button('next','下一处')}
            ${button('pick','截取连续片段','截片段')}
          </div>
          <div class="pc-rows"></div>
          <p class="pc-tips">点台词定位。搜索后按回车找下一处，按 Shift + 回车找上一处。</p>
        </section>
        <section class="pc-picker" aria-label="截取连续片段" hidden>
          <div class="pc-toolbar">${button('back','返回台词列表',icon('prev')+'返回')}<strong>截取连续片段</strong></div>
          <div class="pc-fields">
            <label>从这一镜开始<select class="pc-first" aria-label="起始镜头"></select></label>
            <div class="pc-lengths"><span>往后选</span>${[15,30,60].map(s=>button('time'+s,'从起点开始，选到 '+s+' 秒以内',s+' 秒')).join('')}</div>
            <label>到这一镜结束<select class="pc-last" aria-label="结束镜头"></select></label>
            <div class="pc-summary" role="status"><strong></strong><p></p></div>
            <ol aria-label="这段的台词"></ol>
          </div>
          <div class="pc-commit">${button('include','追加到已选镜头','加入已选')}${button('extract','只保留这一段','只留这段')}</div>
        </section>
      </main>
      <footer><p role="status" aria-live="polite"></p>
        <div class="pc-files">${button('sheet','下载粗剪清单 JSON','剪辑清单')}${button('captions','下载粗剪字幕 SRT','字幕 SRT')}
        ${button('export','导出粗剪 MP4',icon('download')+'导出粗剪 MP4')}${button('cancel','取消导出','取消导出')}</div>
      </footer>`;
    const $=selector=>dialog.querySelector(selector),btn=id=>$('[data-pc="'+id+'"]');
    const rail=$('.pc-rows'),stage=$('.pc-stage'),visual=$('.pc-visual'),time=$('.pc-playbar time');
    const range=$('.pc-playbar input'),info=$('.pc-note'),status=$('footer p');
    const search=$('.pc-find input'),picker=$('.pc-picker'),first=$('.pc-first'),last=$('.pc-last');
    const scope=new AbortController();
    const listen=(el,event,listener)=>el.addEventListener(event,listener,{signal:scope.signal});
    let view=edit.snapshot(),index=0,position=0,playing=false,muted=true,request=0,media=null;
    let waiting=0,lastTick=0,exporting=null,closed=false,token=0;
    let lastPage='',hits=[],hit=0,limit=0;
    const choosing=()=>!picker.hidden;
    const selected=()=>view.kept[index];
    const notice=message=>{status.textContent=message;};
    const name=(id,label)=>{btn(id).title=label;btn(id).setAttribute('aria-label',label);};
    const sourceName=data.fromScript?'台词卡':data.film?'本版成片':'镜头素材';
    $('header p').textContent=data.name;
    btn('export').hidden=!hasMedia||typeof input.onExport!=='function';
    btn('cancel').hidden=true;
    btn('sound').disabled=!data.rows.some(r=>r.sound);
    function controls(){
      const row=selected(),remaining=row&&row.duration;
      btn('play').innerHTML=icon(playing?'pause':'play');
      name('play',playing?'暂停':row&&position>=row.duration?'从头播放':'播放粗剪');
      btn('sound').innerHTML=icon(muted?'silent':'sound');
      name('sound',muted?'打开原声':'关闭原声');
      for(const side of ['head','tail']){
        const trimmed=row?.[side]||0;
        const add=btn(side+'-in'),sub=btn(side+'-out');
        add.parentElement.querySelector('span').textContent=trimmed.toFixed(1)+' 秒';
        add.disabled=!!exporting||!row||remaining<.4;
        sub.disabled=!!exporting||!row||!trimmed;
      }
      btn('undo').disabled=!!exporting||!view.canUndo;
      btn('redo').disabled=!!exporting||!view.canRedo;
      btn('play').disabled=range.disabled=!!exporting||!view.duration;
      const busy=Boolean(exporting);
      $('main').inert=busy;
      btn('sound').disabled=busy||!view.kept.some(r=>r.sound);
      btn('all').disabled=busy||view.kept.length===view.rows.length;
      btn('none').disabled=busy||!view.kept.length;
      btn('reset').disabled=busy||view.rows.every((r,i)=>r.index===i&&r.keep&&!r.head&&!r.tail);
      btn('captions').disabled=busy||!view.kept.some(r=>r.line);
      btn('sheet').disabled=busy||!view.duration;
      btn('export').disabled=busy||!view.exportable;
      btn('export').hidden=!!exporting||!hasMedia||typeof input.onExport!=='function';
      btn('cancel').hidden=!exporting;
      btn('cancel').disabled=Boolean(exporting?.signal.aborted);
    }
    function release(){
      token++;
      if(media){
        const el=media;media=null;el.pause();el.removeAttribute('src');el.load();el.remove();
      }
    }
    function fallback(el){
      if(!el||el!==media)return;
      release();stage.classList.remove('has-film');
      $('.pc-stamp').textContent='播放失败 · 已切换台词卡';lastTick=performance.now();
    }
    function halt(){
      playing=false;cancelAnimationFrame(request);
      token++;media?.pause();controls();
    }
    function draw(){
      const row=selected(),at=sec((row?.dest||0)+position);
      const line=row?.line||'';
      const size=stage.clientHeight<120?16:32;
      const pages=Math.max(1,Math.ceil(Array.from(line).length/size));
      const page=Math.min(pages-1,Math.floor(position/(row?.duration||1)*pages));
      const excerpt=Array.from(line).slice(page*size,(page+1)*size).join('');
      const title=!row?'先勾选要保留的台词':excerpt||'无台词镜头';
      if(title!==lastPage){lastPage=title;$('.pc-caption p').textContent=title;}
      time.textContent=clock(at)+' / '+clock(view.duration);
      range.value=String(at);
      range.setAttribute('aria-valuetext',time.textContent);
    }
    function startVideo(){
      if(!media||media.seeking||media.readyState<2||!playing)return;
      const el=media,id=++token;
      const expected=selected().offset+position;
      if(el.currentTime+.15<expected||el.currentTime>expected+.2){fallback(el);return;}
      el.play().catch(()=>{if(token===id)fallback(el);});
    }
    function show(scroll=true){
      const row=selected();
      const old=rail.querySelector('[aria-current]');
      old?.removeAttribute('aria-current');
      if(row){
        const marked=rail.querySelector('[data-row="'+row.index+'"]');
        marked?.setAttribute('aria-current','true');
        if(scroll&&marked){
          const dy=marked.getBoundingClientRect().top-rail.getBoundingClientRect().top;
          if(dy<0||dy+marked.offsetHeight>rail.clientHeight)rail.scrollTop+=dy-10;
        }
      }
      release();visual.replaceChildren();
      stage.classList.toggle('has-film',!!row?.url);
      $('.pc-caption b').textContent=row?.speaker||'';
      $('.pc-stamp').textContent=row?'镜 '+pad(row.index+1)+' · '+(row.url?sourceName:row.stale?'待更新 · 台词卡':'台词卡'):'未选镜头';
      if(row?.image){
        const img=document.createElement('img');
        img.alt='';img.addEventListener('error',()=>img.remove(),{once:true});
        img.src=row.image;visual.append(img);
      }
      if(row?.url){
        const v=document.createElement('video');
        media=v;v.playsInline=true;v.preload='auto';v.muted=muted||!row.sound;
        v.volume=row.volume;
        v.addEventListener('error',()=>fallback(v),{once:true});
        v.addEventListener('loadedmetadata',()=>{
          if(v!==media)return;
          if(v.duration+.08<row.offset+row.duration){fallback(v);return;}
          try{v.currentTime=Math.max(row.offset,row.offset+Math.min(position,row.duration-.01));}
          catch{fallback(v);}
        },{once:true});
        const ready=()=>{
          if(media!==v||v.seeking||v.readyState<2||!v.paused)return;
          if(Math.abs(v.currentTime-row.offset-position)>.2){fallback(v);return;}
          v.style.visibility='visible';
          startVideo();
        };
        v.style.visibility='hidden';
        v.addEventListener('seeked',ready);
        v.addEventListener('canplay',ready);
        v.src=row.url;visual.append(v);
      }
      waiting=lastTick=performance.now();
      draw();controls();
    }
    function tick(now){
      if(!playing||closed)return;
      const row=selected();
      if(media){
        if(media.ended){position=row.duration;}
        else if(!media.seeking&&media.readyState>=2&&!media.paused){
          const t=Math.max(0,media.currentTime-row.offset);
          if(t>position)waiting=now;
          position=t;
        }
        if(now-waiting>5500)fallback(media);
      }else position+=Math.max(0,now-lastTick)/1000;
      lastTick=now;
      if(position>=row.duration){
        media?.pause();
        if(index+1>=view.kept.length){
          position=row.duration;halt();draw();return;
        }
        index++;position=0;show();
      }else draw();
      request=requestAnimationFrame(tick);
    }
    function toggle(){
      if(exporting||!selected())return;
      if(playing){halt();return;}
      if(position>=selected().duration){index=0;position=0;show();}
      playing=true;lastTick=waiting=performance.now();
      controls();startVideo();request=requestAnimationFrame(tick);
    }
    function render(focus){
      const previous=rail.scrollTop;
      rail.replaceChildren();
      for(const [i,row] of view.rows.entries()){
        const item=document.createElement('div');
        item.className='pc-row'+(row.keep?'':' skipped');item.dataset.row=String(row.index);
        item.innerHTML=button('keep','保留第 '+(row.index+1)+' 镜',icon('check'))+
          '<button type="button" data-pc="jump"><span><strong></strong><small></small></span><span class="pc-line"></span></button>'+
          '<div>'+button('up','上移第 '+(row.index+1)+' 镜')+button('down','下移第 '+(row.index+1)+' 镜')+'</div>';
        const get=id=>item.querySelector('[data-pc="'+id+'"]');
        get('keep').setAttribute('aria-pressed',String(row.keep));
        get('up').disabled=!i;
        get('down').disabled=i===view.rows.length-1;
        get('jump').disabled=!row.keep;
        item.querySelector('strong').textContent=pad(row.index+1)+'  '+row.speaker;
        item.querySelector('small').textContent=(row.keep?clock(row.dest)+' · ':'已跳过 · ')+pretty(row.duration);
        item.querySelector('.pc-line').textContent=row.line||'无台词镜头';
        if(!row.url&&hasMedia)item.querySelector('small').textContent+=' · 无画面';
        rail.append(item);
      }
      rail.scrollTop=previous;
      if(focus){
        const item=rail.querySelector('[data-row="'+focus.row+'"]');
        const target=item.querySelector('[data-pc="'+focus.action+'"]');
        (target.disabled?item.querySelector('button'):target).focus({preventScroll:true});
      }
      $('.pc-stats b').textContent=view.kept.length+' / '+data.rows.length+' 镜';
      $('.pc-stats span').textContent=clock(data.total)+' → '+clock(view.duration);
      $('.pc-toolbar strong').textContent=data.fromScript?'按行选台词':'勾选保留的镜头';
      range.max=String(view.duration);
      const note=(!hasMedia?'暂无可用视频，按台词卡预演。':data.legacyOutput?
        (data.film?'按旧成片剪，片中已有的字会保留。':'已用原镜头和原声，不带旧片的字幕和角标。'):
        data.estimated?'分镜时间为估算，开剪前先听每句的头尾。':data.film?'按当前成片剪辑。':'按已有镜头剪辑，预览只播放视频原声。');
      info.textContent=(data.old?'已忽略旧版成片。':'')+note+'点 ＋ 剪掉 0.2 秒，点 − 恢复。';
      notice(hasMedia&&!view.exportable&&view.duration?'还有镜头缺画面。取消勾选后可导出视频。':view.saved?'这次剪法已记在当前标签页。原稿不动。':view.canUndo?'原稿不动。想留底，点「剪辑清单」。':'原稿不动，可以放心试剪。');
      show(!focus||selected()?.index===focus.row);
      refreshHits(false);
    }
    function change(action,row,focus){
      if(exporting)return;
      const current=selected()?.index;
      if(!edit.change(action,row))return;
      halt();view=edit.snapshot();position=0;
      const target=view.kept.findIndex(r=>r.index===(row??current));
      const original=view.kept.findIndex(r=>r.index===current);
      index=target>=0?target:original>=0?original:Math.max(0,Math.min(view.kept.length-1,index));
      render(focus);
    }
    function focusMatch(step=0){
      const count=hits.length;
      const counter=$('.pc-find small');
      counter.textContent=count?(hit+1)+' / '+count:search.value.trim()?'没找到':'';
      btn('prev').disabled=btn('next').disabled=count<2;
      btn('pick').disabled=!!search.value.trim()&&!count;
      if(!count)return;
      hit=(hit+step+count)%count;
      counter.textContent=(hit+1)+' / '+count;
      const row=hits[hit];
      rail.querySelector('.pc-hit-now')?.classList.remove('pc-hit-now');
      const target=rail.querySelector('[data-row="'+row.index+'"]');
      target.classList.add('pc-hit-now');
      centerCurrent();
    }
    function centerCurrent(){
      if(closed||choosing())return;
      const target=rail.querySelector('.pc-hit-now')||rail.querySelector('[aria-current]');
      if(!target)return;
      const dy=target.getBoundingClientRect().top-rail.getBoundingClientRect().top;
      rail.scrollTop+=dy-Math.max(4,(rail.clientHeight-target.offsetHeight)/2);
    }
    function locate(step=0){
      if(!hits.length)return;
      halt();focusMatch(step);
      const row=hits[hit];
      if(row.keep){
        index=view.kept.findIndex(r=>r.index===row.index);position=0;show(false);
      }
      notice('第 '+(row.index+1)+' 镜 · '+(data.estimated?'估计':'原片 ')+clock(row.start)+
        (row.keep?' · 点「截片段」从这里开始。':' · 已跳过，仍可从这里截片段。'));
    }
    function refreshHits(jump){
      const before=hits[hit]?.index;
      hits=matches(view.rows,search.value);
      hit=jump?0:Math.max(0,hits.findIndex(r=>r.index===before));
      const found=new Set(hits.map(r=>r.index));
      for(const item of rail.children){
        item.classList.toggle('pc-hit',found.has(Number(item.dataset.row)));
        item.classList.remove('pc-hit-now');
      }
      if(jump&&hits.length)locate();
      else{
        focusMatch();
        if(jump)notice(search.value.trim()?'没有匹配的台词或角色，试试 # 加镜号。':'已清除搜索，保留原来的剪法。');
      }
    }
    function choose(open){
      picker.hidden=!open;
      dialog.classList.toggle('pc-choosing',open);
      $('.pc-transcript').hidden=open;
      $('.pc-screen').inert=open;
      $('footer').hidden=open;
      if(open){
        halt();
        for(const id of ['undo','redo','reset'])btn(id).disabled=true;
        const anchor=hits[hit]||selected()||view.rows[0];
        first.replaceChildren();last.replaceChildren();
        for(const row of view.rows){
          const option=document.createElement('option');
          option.value=String(row.index);
          const label=Array.from(row.line||'无台词镜头').slice(0,32).join('');
          option.textContent=pad(row.index+1)+' · '+row.speaker+' · '+label;
          first.append(option);last.append(option.cloneNode(true));
        }
        first.value=last.value=String(anchor.index);
        limit=0;rangeChanged();$('.pc-fields').scrollTop=0;
        btn('back').focus({preventScroll:true});
      }else{
        controls();
        btn('pick').focus({preventScroll:true});
        requestAnimationFrame(centerCurrent);
      }
    }
    function rangeChanged(){
      // Selects hold immutable source indices. Comparisons use current edit
      // positions so a moved scene can be chosen before a lower-numbered one.
      const start=Number(first.value);
      for(const [i,option] of Array.from(last.options).entries())option.disabled=i<first.selectedIndex;
      if(limit)last.value=String(timedEnd(view.rows,start,limit));
      else if(last.selectedIndex<first.selectedIndex)last.value=first.value;
      const group=span(view.rows,start,Number(last.value));
      if(!group)return;
      const duration=sec(group.reduce((n,row)=>n+row.duration,0));
      const skipped=group.filter(row=>!row.keep).length;
      const total=sec(view.duration+group.reduce((n,r)=>n+(r.keep?0:r.duration),0));
      for(const s of [15,30,60])btn('time'+s).setAttribute('aria-pressed',String(s===limit));
      $('.pc-summary strong').textContent=group.length+' 镜 · '+(data.estimated?'约 ':'')+clock(duration)+
        (skipped?'　加入后共 '+clock(total):'');
      $('.pc-summary p').textContent=(limit&&duration>limit?'首镜超过目标时长，保留整镜。':'按列表顺序，沿用已剪的头尾。')+
        (skipped?'含 '+skipped+' 镜之前跳过的内容。':'');
      btn('include').disabled=!skipped;
      const list=$('.pc-picker ol');list.replaceChildren();
      for(const row of group){
        const li=document.createElement('li'),b=document.createElement('b'),p=document.createElement('p');
        b.textContent=pad(row.index+1)+' · '+row.speaker+'　'+(data.estimated?'估计 ':'原片 ')+clock(row.start)+' · '+pretty(row.duration);
        p.textContent=row.line||'无台词镜头';
        li.append(b,p);list.append(li);
      }
    }
    function commit(action){
      const start=Number(first.value),end=Number(last.value);
      if(!span(view.rows,start,end))return;
      const changed=edit.change(action,start,end);
      choose(false);
      view=edit.snapshot();
      index=view.kept.findIndex(r=>r.index===start);
      position=0;search.value='';render();
      notice('已选 '+view.kept.length+' 镜 · '+(data.estimated?'约 ':'')+clock(view.duration)+
        (changed?'。可撤销，原稿不变。':'。选择没有变化。'));
    }
    function download(type){
      const cap=type==='captions',filename=data.name.replace(/[<>:"/\\|?*\x00-\x1f]/gu,'_').slice(0,90)+'-粗剪';
      const blob=cap?new Blob(['\uFEFF',subtitles(view)],{type:'application/x-subrip;charset=utf-8'}):
        new Blob([sheet(data,view)],{type:'application/json;charset=utf-8'});
      const link=document.createElement('a');
      link.href=URL.createObjectURL(blob);
      link.download=filename+(cap?'-估时待校准.srt':'.json');
      dialog.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(link.href),10000);
      notice(cap?'已准备字幕，请对照粗剪后的画面校准。':'已准备清单，里面有台词、原片位置和剪后顺序。');
    }
    async function exportCut(){
      if(exporting||!view.exportable||typeof input.onExport!=='function')return;
      halt();
      const controller=new AbortController(),signal=controller.signal;
      exporting=controller;controls();dialog.classList.add('pc-busy');
      notice('正在准备视频…');btn('cancel').focus();
      try{
        await input.onExport({segments:view.segments.map(s=>({...s})),signal,onProgress:({progress,message}={})=>{
          if(controller!==exporting||signal.aborted||closed)return;
          notice(Math.min(100,Math.round(num(progress)))+'% · '+(text(message)||'正在导出…'));
        }});
        if(!closed)notice(signal.aborted?'已取消导出。':'粗剪已导出。请核对每句的头尾。');
      }catch(e){
        if(!closed)notice(signal.aborted?'已取消导出。':e.message||'暂时无法导出，请下载清单保留选择。');
      }finally{
        exporting=null;
        if(!closed){controls();dialog.classList.remove('pc-busy');btn('export').focus();}
      }
    }
    function dispose(){
      if(closed)return;
      closed=true;scope.abort();exporting?.abort();playing=false;cancelAnimationFrame(request);release();
      if(active?.dialog===dialog)active=null;
      if(dialog.open)dialog.close();
      dialog.remove();
      if(origin?.isConnected)origin.focus({preventScroll:true});
    }
    listen(dialog,'close',dispose);
    listen(dialog,'cancel',e=>{e.preventDefault();if(choosing())choose(false);else dispose();});
    listen(first,'change',rangeChanged);
    listen(last,'change',()=>{limit=0;rangeChanged();});
    listen(search,'input',e=>{
      e.stopPropagation();
      if(!e.isComposing&&!exporting)refreshHits(true);
    });
    listen(search,'compositionend',()=>{if(!exporting)refreshHits(true);});
    listen($('.pc-find'),'pointerdown',e=>{
      if(e.target.closest('button')&&document.activeElement===search)e.preventDefault();
    });
    listen(window,'resize',()=>{draw();centerCurrent();});
    listen(window,'pagehide',dispose);
    listen(document,'visibilitychange',()=>{if(document.hidden)halt();});
    listen(range,'input',()=>{
      if(exporting||!view.kept.length)return;
      const t=Number(range.value);halt();
      const target=view.kept.findIndex(r=>t<sec(r.dest+r.duration));
      index=target>=0?target:view.kept.length-1;
      position=Math.max(0,Math.min(selected().duration,t-selected().dest));show();
    });
    listen(dialog,'click',e=>{
      const b=e.target.closest('button[data-pc]');if(!b||b.disabled)return;
      const action=b.dataset.pc;
      if(action==='close'){dispose();return;}
      if(action==='cancel'){exporting?.abort();controls();notice('正在取消…');return;}
      if(exporting)return;
      const parent=b.closest('[data-row]'),row=parent?Number(parent.dataset.row):undefined;
      if(choosing()){
        if(action==='back')choose(false);
        if(action==='extract'||action==='include')commit(action);
        if(/^time(15|30|60)$/.test(action)){limit=Number(action.slice(4));rangeChanged();}
        return;
      }
      if(action==='pick'){choose(true);return;}
      if(action==='next'||action==='prev'){locate(action==='next'?1:-1);return;}
      if(action==='export'){void exportCut();return;}
      if(action==='captions'||action==='sheet'){download(action);return;}
      if(action==='play'){toggle();return;}
      if(action==='sound'){
        muted=!muted;
        if(media)media.muted=muted||!selected()?.sound;
        controls();return;
      }
      if(action==='jump'){
        const target=view.kept.findIndex(r=>r.index===row);
        if(target>=0){
          if(search.value){search.value='';refreshHits(true);}
          index=target;position=0;show(false);
        }
        return;
      }
      if(/^(head|tail)-/.test(action)){change(action,selected()?.index);return;}
      change(action,row,parent?{row,action}:null);
    });
    listen(dialog,'keydown',e=>{
      e.stopPropagation();
      if(e.isComposing||e.keyCode===229||exporting)return;
      if(choosing()){
        if(e.key==='Escape'){e.preventDefault();if(!e.repeat)choose(false);}
        return;
      }
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'){
        e.preventDefault();search.focus();search.select();return;
      }
      if(e.target===search){
        if(e.key==='Enter'){e.preventDefault();locate(e.shiftKey?-1:1);}
        if(e.key==='Escape'&&search.value){e.preventDefault();search.value='';refreshHits(true);}
        return;
      }
      if(e.ctrlKey&&!e.altKey&&e.key.toLowerCase()==='y'){e.preventDefault();change('redo');return;}
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){
        e.preventDefault();change(e.shiftKey?'redo':'undo');return;
      }
      if(e.altKey||e.ctrlKey||e.metaKey||e.target===range)return;
      if(e.key===' '){
        if(e.target.closest('button')&&e.target!==btn('play'))return;
        e.preventDefault();if(!e.repeat)toggle();
      }
      if((e.key==='ArrowLeft'||e.key==='ArrowRight')&&view.kept.length){
        e.preventDefault();
        index=Math.max(0,Math.min(view.kept.length-1,index+(e.key==='ArrowRight'?1:-1)));
        position=0;show();
      }
    });
    active={dialog,close:dispose};
    try{document.body.append(dialog);render();dialog.showModal();draw();centerCurrent();btn('play').focus();}
    catch(e){dispose();throw e;}
    return active;
  }
  return {open,close,source,editor,sheet,subtitles,matches,span,timedEnd,clock};
})();

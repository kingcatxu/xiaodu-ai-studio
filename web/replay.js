// A URL identifies a work. Only reviewed speech becomes a spoken line.
window.ReplayStudio=(()=>{
  'use strict';
  const visuals={none:'原画',push_in:'缓推',punch_zoom:'快推',light_flash:'柔光',glitch:'信号切换',spotlight:'聚焦暗角',sweep:'扫光'};
  const sounds={none:'无音效',whoosh:'掠过',chime:'轻铃',tick:'咔哒',impact:'落点',paper:'翻纸',shutter:'快门'};
  const clock=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0')+(s%1?'.'+String(Math.round(s*1000)%1000).padStart(3,'0').replace(/0+$/,''):'');
  const ms=t=>Math.round(t*1000)/1000;
  function example(url){
    try{
      const u=new URL(/^https?:/i.test(url)?url:'https://'+url),match=/^\/(?:share\/)?video\/(\d+)\/?$/.exec(u.pathname);
      const ids=u.searchParams.getAll('modal_id');
      if(!/^(?:https?:)$/.test(u.protocol)||u.username||u.password||u.port||!['douyin.com','www.douyin.com','www.iesdouyin.com','m.douyin.com'].includes(u.hostname)||ids.length>1)return false;
      const id=window.ReplayExample?.id;
      return !!id&&(match?match[1]===id&&(!ids.length||ids[0]===id):/^\/user\/[^/]+\/?$/.test(u.pathname)&&ids[0]===id);
    }catch{return false;}
  }
  function parse(raw,review=false){
    const lines=String(raw).replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').trim();
    if(!lines)return [];
    if(!lines.includes('-->'))return lines.split(/\n+/).map(text=>({text:text.trim()})).filter(l=>l.text);
    const toTime=t=>t.replace(',','.').split(':').reduce((s,x)=>s*60+Number(x),0);
    const cues=[];
    for(const row of lines.split('\n')){
      const match=/^\s*((?:\d+:)?\d{1,2}:\d{2}(?:[.,]\d+)?)\s*-->\s*((?:\d+:)?\d{1,2}:\d{2}(?:[.,]\d+)?)/.exec(row);
      if(match)cues.push({start:ms(toTime(match[1])),end:ms(toTime(match[2])),text:''});
      else if(row.includes('-->'))throw Error('字幕时间有误，请核对文件。');
      else if(cues.length&&!/^\s*$/.test(row))cues.at(-1).text+=row.replace(/<[^<>]*>/g,'').trim()+'\n';
    }
    // Numeric dialogue is legal. Remove only an index immediately before a cue.
    for(let i=0;i<cues.length;i++){
      const c=cues[i];
      if(i+1<cues.length)c.text=c.text.replace(/\n\d+\n$/,'\n');
      c.text=c.text.trim().replace(/\n/g,' ');
      if(!review&&(c.start>=c.end||!c.text||i&&c.start<cues[i-1].end))throw Error('第 '+(i+1)+' 条字幕为空、重叠或时间有误，请先核对。');
    }
    if(!cues.length)throw Error('没找到带时间的字幕。');
    return cues;
  }
  function split(text){
    const parts=[];let rest=text.trim();
    while(rest.length>64){
      const part=rest.slice(0,64),n=Math.max(...Array.from('。！？；，、.?! ').map(p=>part.lastIndexOf(p)))+1;
      const end=n>=22?n:60;
      parts.push(rest.slice(0,end).trim());rest=rest.slice(end).trim();
    }
    if(rest)parts.push(rest);return parts;
  }
  function assemble(rows,seconds,actor){
    const total=rows.reduce((s,r)=>s+r.text.length,0);
    if(!total)throw Error('先放入完整台词或字幕。');
    if(total>6000)throw Error('超过 6000 字，请分集安排。原稿没有截断。');
    let cursor=0;
    const result=[];
    // Group adjacent short subtitle cues into speakable lines without cutting words.
    const sequence=[];
    for(const r of rows){
      const prev=sequence.at(-1);
      if(prev&&r.start!=null&&prev.end!=null&&r.start>=prev.end&&r.start-prev.end<=.65
        &&r.end-prev.start<=11&&prev.text.length+1+r.text.length<=60
        &&(rows.length>60||prev.end-prev.start<2||r.end-r.start<2)){
        prev.end=r.end;prev.text+=' '+r.text;
      }else sequence.push({...r});
    }
    for(const row of sequence){
      const start=row.start??cursor,end=row.end??start+(seconds||Math.max(3,total/4.6))*row.text.length/total;
      if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||start<cursor-.001)throw Error('时间有重叠，请先核对字幕。');
      const parts=split(row.text);
      let at=start;
      for(const [i,text] of parts.entries()){
        const until=i===parts.length-1?end:at+(end-start)*text.length/row.text.length;
        result.push({actor_id:actor,text,start:ms(at),end:ms(until),action:'正面中近景，按语气做自然手势，句尾看镜头。',visual:'none',sound:'none',at:.25});at=until;
      }
      cursor=end;
    }
    if(result.length>60||cursor>600.001)throw Error('超出 60 镜或 10 分钟，原稿没有截断。请合并或分集。');
    return result;
  }
  function align(rows,analysis,notes,events=[]){
    if(!analysis)return rows;
    const {shots,cuts,peaks,flashes}=analysis;
    return rows.map(l=>{
      const hit=t=>l.start<=t&&t<l.end;
      const i=shots.findIndex(s=>s.start<=l.start&&s.end>l.start);
      const flash=flashes.find(hit),cut=cuts.find(hit),peak=peaks.find(hit);
      const event=events.find(e=>hit(e.at));
      const at=event?.at??peak??flash??cut;
      const sound=event?(/纸|书|翻/.test(event.text)?'paper':/铃|提示/.test(event.text)?'chime':/快门/.test(event.text)?'shutter':/风|嗖/.test(event.text)?'whoosh':/撞|砰/.test(event.text)?'impact':'tick'):peak!=null?'tick':'none';
      return {...l,visual:flash!=null?'light_flash':cut!=null?'sweep':shots[i]?.motion==='变化快'?'punch_zoom':'none',
        action:notes?.[i]?.slice(0,400)||l.action,sound,at:at==null ? .25 : ms((at-l.start)/(l.end-l.start))};
    });
  }
  function open(ctx){
    if(!ctx.valid()||document.querySelector('#replayStudio'))return;
    const {api,valid,esc,actors}=ctx,origin=document.activeElement;
    const d=document.createElement('dialog');d.id='replayStudio';d.setAttribute('aria-labelledby','rpName');
    const q=s=>d.querySelector(s),all=s=>[...d.querySelectorAll(s)],b=k=>q('[data-rp="'+k+'"]');
    const option=(v,t)=>'<option value="'+esc(v)+'">'+esc(t)+'</option>';
    const choices=obj=>Object.entries(obj).map(([v,k])=>option(v,k)).join('');
    const roster=actors.map(a=>option(a.id,a.name)).join('');
    const btn=(k,t)=>'<button type="button" data-rp="'+k+'">'+t+'</button>';
    const x=window.ReplayExample;
    const official=example(ctx.url)||ctx.item?.id===x.id;
    d.innerHTML='<header><div><h2 id="rpName">参考复拍</h2><span>用本空间的演员和声音</span></div>'+btn('close','关闭')+'</header>'+
      '<div class="rp-grid"><aside><div class="rp-lookup"><input aria-label="抖音作品链接" id="rpUrl" placeholder="粘贴抖音作品链接">'+btn('lookup','读链接')+'</div><div class="rp-origin"><small>参考作品</small><strong></strong><p></p><a target="_blank" rel="noopener noreferrer" hidden>打开原作 ↗</a></div>'+
      '<div class="rp-previous" hidden></div><div class="rp-actor"><img alt=""><label>主讲和配音<select id="rpHost">'+roster+'</select></label><small></small></div>'+
      '<div class="rp-file"><video hidden controls playsinline></video><input id="rpFile" type="file" hidden accept="video/*,.mov,.mp4,.webm">'+btn('file','＋  选择原片或录屏')+
      (window.ReferenceCapture?.supported()?btn('capture','录入其他标签页')+'<p>选正在播放的标签页，勾选分享音频。不会录麦克风。</p>':'')+'<p>用有权使用的视频。最多 4 分钟、240 MB。切镜和声音起伏在本机分析。</p><div class="rp-analysis" hidden><div class="rp-summary"></div><div class="rp-film"></div>'+
      '<label>听写模型<select id="rpListen"><option value="seed-2.2-turbo">豆包 Seed 2.2 Turbo</option><option value="">空间当前文案模型</option></select></label>'+
      '<div class="rp-pair">'+btn('audio','听写台词')+btn('frames','识别画面')+'</div><p>听写将音轨分段发给所选模型，画面发给空间文案模型。按量计费。请核对人名、数字和音效。</p></div></div>'+
      '<details class="rp-import"><summary>导入字幕或粘贴完整台词</summary><input id="rpSub" type="file" hidden accept=".txt,.vtt,.srt">'+btn('sub','导入 SRT / VTT / TXT')+
      '<textarea id="rpText" rows="6" aria-label="完整台词" placeholder="只放台词，每段一行。字幕文件会保留时间。"></textarea>'+btn('subProof','逐句听原片，校对字幕')+btn('lines','按这些台词排镜头')+'</details>'+
      '<details class="rp-facts"><summary>引用资料</summary><select aria-label="已核验的资料" id="rpRef"><option value="">未选择</option>'+
      ctx.knowledge.filter(k=>k.status==='verified').map(k=>option(k.id,k.title)).join('')+'</select>'+
      (official?'<a href="'+x.sources[0]+'" target="_blank" rel="noopener noreferrer">查看税务总局《纳税缴费信用管理办法》 ↗</a><p>请核对第 3、13、16–18、24、30 条。未核验可存分镜，制作前须关联符合要求的依据。</p><label><input id="rpVerify" type="checkbox"> 我已核对上述原文，保存时把这份依据加入本空间并关联</label>':'<p>有税率、政策门槛等具体说法时，请选择核验过的政府依据。</p>')+'</details>'+
      '</aside><section class="rp-work"><div class="rp-heading"><div><b id="rpCount"></b><p id="rpBasis"></p></div>'+'<div class="rp-tools">'+btn('proof','逐句校对')+btn('copy','发布文案')+'</div>'+'</div>'+
      '<div class="rp-publish" hidden><label>片名<input maxlength="80" id="rpTitle"></label><label>发布简介和话题<textarea maxlength="2000" id="rpCaption" rows="3"></textarea></label><p></p></div>'+
      '<div class="rp-chapters"></div><div class="rp-board"></div></section></div>'+
      '<footer><span role="status"></span>'+btn('stop','录完了')+btn('cancel','取消')+btn('export','下载拍摄单')+btn('save','保存为新作品')+btn('enter','打开作品')+'</footer>';
    b('stop').hidden=true;q('#rpUrl').value=ctx.url||'';
    b('lookup').onclick=()=>{
      const url=window.XiaoduReference?.links(q('#rpUrl').value.trim())||[];
      if(url.length!==1)return say('一次粘贴一条抖音视频链接。',true);
      if((file||changed&&!saved||copy.value.trim()&&!saved)&&!confirm('换一个参考作品？未保存的修改和本次录入会被清空。'))return;
      close();open({...ctx,url:url[0],copy:'',item:null});
    };
    const alive=()=>d.open&&valid();
    const say=(s,bad=false)=>{q('footer span').textContent=s;q('footer span').classList.toggle('bad',bad);};
    const host=q('#rpHost'),copy=q('#rpText'),title=q('#rpTitle'),caption=q('#rpCaption'),video=q('video');
    host.value=actors.some(a=>a.id===ctx.host)?ctx.host:actors[0]?.id||'';
    function portrait(){
      const a=actors.find(a=>a.id===host.value);
      const img=q('.rp-actor img');img.hidden=!a?.portrait;if(a?.portrait)img.src=a.portrait;
      q('.rp-actor small').textContent='音色 · '+(a?.voice||'待配置');
    }
    const source={id:'',title:'',caption:'',seconds:0,kind:'script'};
    const heard=new Map(),trials=new Map();
    let proof=null;
    let rows=[],analysis,file,objectURL,frames=[],events=[],busy=false,controller,changed=false,saved='',stamp='',requestId,serial=0;
    const fresh=()=>{changed=true;saved='';b('enter').hidden=true;};
    function locks(){
      b('proof').hidden=!rows.length;q('.rp-grid').inert=busy;b('cancel').hidden=!busy||!controller;
      b('save').disabled=busy||!rows.length||!!saved;
      b('enter').hidden=!saved;b('export').disabled=busy||!rows.length;
      b('close').disabled=busy&&!controller;
    }
    function showHistory(){
      const slot=q('.rp-previous');
      const works=ctx.works?.(source.id)||[];
      slot.hidden=!works.length;
      if(!works.length)return;
      slot.innerHTML='<div><small>本空间已保存 · '+works.length+' 份</small><select aria-label="这条链接的已存作品">'+
        works.map((p,i)=>option(String(i),(p.films?.length?'▶ ':'')+p.name)).join('')+'</select><select aria-label="选择播放版本" class="rp-films"></select></div>'+btn('watch','播放配音版')+btn('prior','打开已存作品')+btn('restore','载入分镜继续改');
      const pick=()=>works[Number(slot.querySelector('select').value)];
      const versions=q('.rp-films');
      const filmAt=()=>pick()?.films?.[Number(versions.value)];
      const playbackLabel=()=>{
        const f=filmAt();
        b('watch').textContent=f?.reference_shots?.length||f?.name?.includes('演绎')?'播放演绎版':f?.name?.includes('配音')?'播放配音版':'播放成片';
      };
      const update=()=>{
        const films=pick()?.films||[];
        versions.innerHTML=films.map((f,i)=>option(String(i),f.name)).join('');
        versions.hidden=films.length<2;b('watch').hidden=!films.length;
        playbackLabel();
      };
      versions.onchange=playbackLabel;
      b('restore').onclick=()=>run(async signal=>{
        const work=pick();video.pause();
        const stored=await api('/projects/'+encodeURIComponent(work.id),{signal});
        signal.throwIfAborted();if(!alive())return;
        const part=window.ReplayTake.restore(stored,source.id,actors);
        if(changed&&!saved&&!confirm('载入这份已存分镜？当前未保存的修改会被替换。'))return;
        Object.assign(source,part.source);
        rows=part.rows;title.value=part.title;caption.value=part.caption;
        host.value=rows[0].actor_id;portrait();
        const verified=ctx.knowledge.some(k=>k.id===part.ref&&k.status==='verified');
        q('#rpRef').value=verified?part.ref:'';
        if(q('#rpVerify'))q('#rpVerify').checked=false;
        copy.value='';changed=false;saved=work.id;stamp='';requestId='';paint();
        say('已载入 '+rows.length+' 镜，修改后会另存一份。'+(part.ref&&!verified?'制作前请核对依据。':''));
      });
      slot.querySelector('select').onchange=update;update();
      b('prior').onclick=async()=>{
        if(!alive())return;
        video.pause();
        try{await ctx.enter(pick().id,filmAt()?.id);}catch(e){say(e.message,true);}
      };
      b('watch').onclick=()=>{
        const film=filmAt();
        if(!alive()||!film||q('.rp-viewer'))return;
        video.pause();
        const player=document.createElement('dialog');
        player.className='rp-viewer';player.setAttribute('aria-label',film.name);
        player.innerHTML='<div class="rp-version"><select aria-label="同一位置切换版本"></select><select aria-label="跳到镜头"></select></div>'+
          '<video controls playsinline></video><p role="status"></p><div><a download>下载 MP4</a><button type="button">返回分镜</button></div>';
        const m=player.querySelector('video'),a=player.querySelector('a'),msg=player.querySelector('p');
        const [alt,locate]=player.querySelectorAll('select'),work=pick();
        alt.innerHTML=versions.innerHTML;alt.value=versions.value;alt.hidden=versions.hidden;
        const remind=()=>{
          const f=filmAt(),marks=Array.isArray(f.reference_shots)?f.reference_shots:[];
          locate.hidden=!work.shots?.length;
          locate.innerHTML='<option value="">跳到镜头</option>'+(work.shots||[]).map((shot,i)=>
            option(i,(marks.includes(i+1)?'表演 · ':'')+clock(shot.start)+'  '+shot.text.slice(0,22))).join('');
          msg.textContent=marks.length?'人物表演在第 '+marks.join('、')+' 镜。':work.films.length>1?'切换版本时保留播放位置。':'';
          a.href=f.url;a.download=f.name;
          player.setAttribute('aria-label',f.name);playbackLabel();
        };
        let switching=false,desired=0,resume=true;
        const swap=()=>{
          const f=filmAt();switching=true;
          m.onloadedmetadata=()=>{
            if(!player.open||m.currentSrc!==new URL(f.url,location.href).href)return;
            m.currentTime=Math.max(0,Math.min(desired,m.duration-.05));switching=false;
            if(resume)m.play().catch(()=>{});
          };
          m.onerror=()=>{switching=false;msg.textContent='播放失败，请检查登录状态或下载后查看。';};
          m.src=f.url;remind();if(resume)m.play().catch(()=>{});
        };
        alt.onchange=()=>{
          if(!switching){desired=m.currentTime;resume=!m.paused;}
          versions.value=alt.value;swap();
        };
        locate.onchange=()=>{
          if(locate.value==='')return;
          desired=work.shots[Number(locate.value)].start;resume=true;
          if(!switching){m.currentTime=Math.min(desired,Math.max(m.duration-.05,0));m.play().catch(()=>{});}
        };
        player.querySelector('button').onclick=()=>player.close();
        player.addEventListener('close',()=>{m.onloadedmetadata=m.onerror=null;m.pause();m.removeAttribute('src');m.load();player.remove();},{once:true});
        d.append(player);player.showModal();swap();
      };
    }
    function identify(item){
      if(!item)return;
      source.id=item.id||'';source.title=(item.title||'').slice(0,200);source.caption=(item.description||item.body||(source.id&&item.title)||'').slice(0,2000);
      source.seconds=item.seconds||0;
      q('.rp-origin strong').textContent=source.title||'没有读到作品正文';
      const link=q('.rp-origin a');
      if(/^\d{15,20}$/.test(source.id)){link.href='https://www.douyin.com/video/'+source.id;link.hidden=false;}
      q('.rp-origin p').textContent=[item.author,source.seconds?clock(source.seconds):'',item.note||'链接只提供公开文字。请补原片或完整台词。'].filter(Boolean).join(' · ');
      q('.rp-publish p').textContent=source.caption?'原作公开文字　'+source.caption:'';
      title.value=source.id?source.title.slice(0,80):'';caption.value=source.caption;
      showHistory();
    }
    function count(){
      const len=rows.reduce((sum,r)=>sum+r.text.trim().length,0);
      q('#rpCount').textContent=rows.length?rows.length+' 镜 · '+len+' 字 · '+clock(rows.at(-1).end):'先取得完整台词';
      locks();
    }
    function paint(){
      const board=q('.rp-board');count();
      const basis=source.kind==='chapters'?'按公开章节另写的台词和建议效果，未逐帧核对。':source.kind==='audio'?'模型听写，时间和音效为候选，请对照原片。':source.kind==='subtitles'?'沿用字幕时间，检查台词、动作和衔接。':'按原稿排镜，时间为估算。';
      q('#rpBasis').textContent=rows.length?basis:'标题、简介和章节摘要不能代替原话。';
      q('.rp-chapters').hidden=source.kind!=='chapters';
      q('.rp-chapters').innerHTML=source.kind==='chapters'?x.chapters.map(([n,t])=>'<button data-jump="'+n+'">'+clock(n)+' '+t+'</button>').join(''):'';
      if(!rows.length){
        board.innerHTML='<div class="rp-empty"><b>原片怎么拍，先看清再做</b><p>选原片后，先看切镜、关键画面和声音起伏。再听写或导入字幕，就能逐镜换人、配动作和音效。</p>'+btn('paste','我有完整台词')+'</div>';
        b('paste').onclick=()=>{q('.rp-import').open=true;copy.focus();};return;
      }
      board.innerHTML=rows.map((r,i)=>{
        const shot=analysis?.shots.find(s=>s.start<=r.start&&s.end>r.start);
        const possible=events.find(e=>e.at>=r.start&&e.at<r.end);
        const marks=[analysis?.cuts.some(v=>v>=r.start&&v<r.end)?'切镜':'',analysis?.flashes.some(v=>v>=r.start&&v<r.end)?'闪亮':'',possible?'声音候选 · '+possible.text:analysis?.peaks.some(v=>v>=r.start&&v<r.end)?'音量突增':''].filter(Boolean);
        return '<article data-row="'+i+'"><div class="rp-meta"><b>'+String(i+1).padStart(2,'0')+'</b><button data-seek="'+i+'" '+(file?'':'disabled')+'>'+clock(r.start)+' – '+clock(r.end)+'</button>'+
          '<select aria-label="第 '+(i+1)+' 镜演员" data-k="actor_id">'+roster+'</select><button type="button" data-trial="'+i+'" aria-label="试拍第 '+(i+1)+' 镜">试拍此镜</button></div>'+
          '<div class="rp-line">'+(shot?'<img alt="本段参考画面" src="'+esc(shot.frame)+'">':'')+'<div><textarea rows="2" aria-label="第 '+(i+1)+' 镜台词" data-k="text"></textarea>'+
          '<label>画面<input data-k="action" maxlength="400"></label></div></div>'+
          '<div class="rp-fx"><label>特效<select data-k="visual">'+choices(visuals)+'</select></label><label>音效<select data-k="sound">'+choices(sounds)+'</select></label>'+
          '<label>落点 %<input data-k="at" type="number" min="0" max="100" step="0.1"></label></div>'+
          (marks.length?'<small>本机分析　'+esc(marks.join(' / '))+'</small>':'')+'</article>';
      }).join('');
      for(const node of all('[data-k]')){
        const value=rows[Number(node.closest('[data-row]').dataset.row)][node.dataset.k];
        node.value=node.dataset.k==='at'?ms(value*100):value;
      }
    }
    function close(){
      serial++;controller?.abort();proof?.close();watch.disconnect();window.removeEventListener('beforeunload',guard);
      q('.rp-viewer video')?.pause();q('.rp-viewer')?.close();
      video.pause();video.removeAttribute('src');video.load();if(objectURL)URL.revokeObjectURL(objectURL);
      d.close();d.remove();if(valid()&&origin?.isConnected)origin.focus({preventScroll:true});
    }
    function exit(){
      if(!alive()||busy&&!controller)return;
      if(changed&&!saved&&!confirm('还有没保存的内容。确定放弃并返回吗？'))return;
      close();
    }
    const watch=new MutationObserver(()=>{if(d.open&&!valid())close();});
    const guard=e=>{if(alive()&&changed&&!saved){e.preventDefault();e.returnValue='';}};
    async function run(task,cancel=true){
      if(!alive()||busy)return;
      serial++;busy=true;controller=cancel?new AbortController():null;locks();
      try{await task(controller?.signal);}
      catch(error){if(alive())say(controller?.signal.aborted?'已停止，之前的内容还在。':error.message,true);}
      finally{busy=false;controller=null;if(alive())locks();}
    }
    function stage(list,kind){
      if(!list.length)throw Error('没有完整台词，原来的分镜保留。');
      if(rows.length&&!confirm('用新台词替换当前分镜和效果？已保存的作品保持不变。'))return false;
      rows=align(list,analysis,frames,events);source.kind=kind;
      if(!title.value.trim()||['导入视频或字幕','未取得公开信息','正在核对链接…'].includes(title.value))title.value=rows[0].text.slice(0,32);
      fresh();paint();q('.rp-import').open=false;
      q('.rp-work').scrollIntoView({block:'nearest'});
      say('请核对每一句。声音和画面效果都是建议，可以逐镜更换。');
      return true;
    }
    host.onchange=()=>{
      const mixed=new Set(rows.map(r=>r.actor_id)).size>1;
      if(mixed&&!confirm('改成全部由这一位讲？')){host.value=rows[0].actor_id;portrait();return;}
      rows.forEach(r=>r.actor_id=host.value);portrait();fresh();paint();
    };
    d.addEventListener('input',e=>{
      const node=e.target,k=node.dataset.k;
      if(node.closest('.rp-viewer')||node.type==='file'||node===host||node.id==='rpUrl'||node.id==='rpListen'||node.closest('.rp-previous'))return;
      if(k){
        const r=rows[Number(node.closest('[data-row]').dataset.row)];
        r[k]=k==='at'?node.valueAsNumber/100:node.value;
      }
      serial++;fresh();count();
    });
    q('.rp-work').onclick=e=>{
      const target=e.target.closest('button');if(!target)return;
      if(target.dataset.trial!==undefined){openTrial(Number(target.dataset.trial));return;}
      if(target.dataset.jump){
        const i=rows.findIndex(r=>r.start>=Number(target.dataset.jump)),node=all('article')[i];
        node?.scrollIntoView({block:'nearest'});node?.querySelector('textarea')?.focus({preventScroll:true});
      }
      if(target.dataset.seek&&file){
        video.currentTime=rows[Number(target.dataset.seek)].start;video.scrollIntoView({block:'nearest'});
        video.play().catch(()=>say('请在预览里点播放。'));
      }
    };
    b('copy').onclick=()=>{const p=q('.rp-publish');p.hidden=!p.hidden;b('copy').textContent=p.hidden?'发布文案':'收起文案';if(!p.hidden)p.scrollIntoView({block:'nearest'});};
    function review(input,kind,fromBoard=false){
      if(!alive()||!input.length)throw Error('请先导入字幕或听写出原话。');
      if(input[0].start==null)throw Error('纯文本先点“按这些台词排镜头”，再点上方“逐句校对”。');
      video.pause();
      proof=window.ReplayProof.open({rows:input,videoURL:objectURL||'',actorNames:actors.map(a=>a.name),valid:alive,
        onApply:edits=>{
          if(!alive())return false;
          if(fromBoard){
            rows=window.ReplayTake.corrected(rows,edits,analysis?.duration||source.seconds);
            fresh();paint();say('已校对 '+rows.length+' 镜，演员、动作和效果都已保留。');
          }else{
            const list=assemble(edits,analysis?.duration||source.seconds,host.value);
            if(!stage(list,kind))return false;
            copy.value=window.ReplayProof.srt(edits);
          }
          return true;
        }
      });
    }
    b('proof').onclick=()=>{try{review(rows,source.kind,true);}catch(e){say(e.message,true);}};
    b('subProof').onclick=()=>{try{review(parse(copy.value,true),'subtitles');}catch(e){say(e.message,true);}};
    b('lines').onclick=()=>run(()=>{
      const input=parse(copy.value),kind=input[0]?.start!=null?'subtitles':'script';
      stage(assemble(input,analysis?.duration||source.seconds,host.value),kind);
    });
    b('sub').onclick=()=>q('#rpSub').click();
    q('#rpSub').onchange=e=>{
      const f=e.target.files[0];e.target.value='';if(!f)return;
      run(async signal=>{
        if(f.size>512000||!/[.](txt|srt|vtt)$/i.test(f.name))throw Error('请选择不超过 500 KB 的 SRT、VTT 或 TXT。');
        const raw=await f.text();signal.throwIfAborted();if(!alive())return;
        if(!raw.trim()||/[\ufffd\x00]/.test(raw))throw Error('请检查文件是否为 UTF-8 文本。');
        if(copy.value.trim()&&!confirm('替换输入框中的文字？'))return;
        copy.value=raw;fresh();say('字幕已读入，请核对后点“按这些台词排镜头”。');
      });
    };
    b('file').onclick=()=>q('#rpFile').click();
    q('#rpFile').onchange=e=>{
      const f=e.target.files[0];e.target.value='';if(!f)return;
      run(signal=>scanFile(f,signal));
    };
    if(b('capture'))b('capture').onclick=()=>run(async signal=>{
      let f;
      try{
        say('选其他标签页，勾选分享音频。');
        f=await window.ReferenceCapture.record({signal,onReady:stop=>{b('stop').hidden=false;b('stop').onclick=stop;},
          onProgress:t=>say('正在本机录入 '+clock(Math.floor(t))+' · 播完后点“录完了”')});
      }finally{b('stop').hidden=true;b('stop').onclick=null;}
      signal.throwIfAborted();if(alive())await scanFile(f,signal);
    });
    async function scanFile(f,signal){
        say('正在本机读画面和声音…');
        const info=await window.ReferenceFootage.scan(f,{signal,onProgress:p=>{if(alive())say('正在本机分析 '+Math.round(p*100)+'%');}});
        signal.throwIfAborted();if(!alive())return;
        if(objectURL)URL.revokeObjectURL(objectURL);
        heard.clear();file=f;analysis=info;frames=[];events=[];objectURL=URL.createObjectURL(file);
        video.src=objectURL;video.hidden=false;
        if(!source.id)source.title=file.name.slice(0,200);
        if(source.kind!=='chapters')source.seconds=ms(info.duration);
        if(!title.value)title.value=file.name.replace(/\.[^.]+$/,'').slice(0,80);
        q('.rp-analysis').hidden=false;
        q('.rp-summary').textContent=clock(info.duration)+' · '+info.cuts.length+' 处切镜候选 · '+info.flashes.length+' 处闪亮 · '+
          (info.audio==='ok'?info.peaks.length+' 处音量突增':info.audio==='none'?'无音轨':'音轨暂不能分析');
        q('.rp-film').innerHTML=info.shots.map((s,i)=>'<button data-shot="'+i+'" title="'+s.boundary+'"><img alt="取样 '+(i+1)+'" src="'+esc(s.frame)+'"><span>'+clock(s.frameAt)+'</span></button>').join('');
        b('audio').disabled=info.audio!=='ok';b('file').textContent='换一条参考片';
        if(!source.id){
          const prevTitle=title.value,prevCaption=caption.value;
          identify({title:source.title,seconds:ms(info.duration),note:'本机取样，尚未听写'});
          title.value=prevTitle;caption.value=prevCaption;
        }
        if(rows.length&&confirm('按原片重新建议画面特效和音效？台词保持不变。')){
          rows=align(rows,analysis,frames);fresh();
        }
        paint();say('取样完成。点画面可以定位。音量突增可能是说话重音，请试听。');
    }
    q('.rp-film').onclick=e=>{const n=e.target.closest('button');if(n)video.currentTime=analysis.shots[Number(n.dataset.shot)].frameAt;};
    b('cancel').onclick=()=>controller?.abort();
    b('audio').onclick=()=>run(async signal=>{
      if(!ctx.ready())throw Error('请连接支持听音的模型，也可直接导入字幕。');
      const preset=q('#rpListen').value;
      const cached=async (path,request)=>{
        if(!alive())throw Error('工作区已变化。');
        const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(request.data.audio));
        const key=preset+':'+Array.from(new Uint8Array(hash)).join('.');
        signal.throwIfAborted();
        if(!alive())throw Error('工作区已变化。');
        if(!heard.has(key)){
          const response=await api(path,request);
          signal.throwIfAborted();if(!alive())throw Error('工作区已变化。');
          if(response.rows?.length)heard.set(key,response);
          return response;
        }
        return heard.get(key);
      };
      const {rows:spoken,events:fx}=await window.ReferenceRead.audio(file,{api:cached,preset,signal,valid:alive,onProgress:(n,total)=>say('正在听写，完成 '+n+' / '+total+' 段…')});
      signal.throwIfAborted();if(!alive())return;
      if(copy.value.trim()&&!confirm('用听写结果替换台词框的内容？'))return;
      events=fx;copy.value=window.ReplayProof.srt(spoken);
      q('.rp-import').open=true;fresh();
      say('已听写 '+spoken.length+' 句。请核对人名、数字和时间，再应用到分镜。');
      review(spoken,'audio');
    });
    b('frames').onclick=()=>run(async signal=>{
      if(!ctx.ready())throw Error('请连接支持识图的模型，或逐镜填写画面。');
      say('正在读 '+analysis.shots.length+' 张代表画面…');
      const pictures=await window.ReferenceRead.frames(analysis.shots,{api,signal,valid:alive});
      signal.throwIfAborted();if(!alive())return;
      frames=pictures;
      if(rows.length&&confirm('用识别出的画面说明替换对应镜头的动作？说话内容不会改动。')){
        const next=align(rows,analysis,frames,events);rows.forEach((r,i)=>r.action=next[i].action);fresh();paint();
      }
      say('已读画面，可核对各镜头的画面说明。');
    });
    const description=()=>({title:title.value.trim(),caption:caption.value.trim(),source:{...source},lines:rows.map(r=>({...r,text:r.text.trim(),action:r.action.trim()}))});
    b('export').onclick=()=>{
      const lines=rows.map((r,i)=>[(i+1)+'　'+clock(r.start)+' – '+clock(r.end)+'　'+(actors.find(a=>a.id===r.actor_id)?.name||''),
        r.text,'画面　'+r.action,'特效　'+visuals[r.visual]+'　音效　'+sounds[r.sound]+'　镜内位置 '+ms(r.at*100)+'%'].join('\n'));
      const txt=[title.value,'发布简介',caption.value,'参考作品　'+source.title,source.caption,q('#rpBasis').textContent,...lines,...(official?x.sources:[])].join('\n\n');
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff',txt],{type:'text/plain;charset=utf-8'}));a.download='复拍拍摄单.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    };
    async function resolveReference(){
      let ref=q('#rpRef').value;
      if(q('#rpVerify')?.checked){
        const savedRef=ctx.knowledge.find(k=>k.url===x.sources[0]&&k.status==='verified'&&k.content);
        if(savedRef)ref=savedRef.id;
        else{
          const k=await api('/knowledge',{method:'POST',data:{title:'纳税缴费信用管理办法（2025 年第 12 号公告）',url:x.sources[0],
            status:'verified',region:'全国',effective_date:'2025-07-01',content:x.basis}});
          if(!alive())return;ctx.onSource(k);ref=k.id;
          q('#rpRef').add(new Option(k.title,k.id));
        }
        q('#rpVerify').checked=false;q('#rpRef').value=ref;
      }
      return ref;
    }
    function openTrial(index){
      const row=rows[index];
      if(!row||!alive()||busy)return;
      if(!row.text.trim()||!row.action.trim()||!Number.isFinite(row.at)||row.text.length>120||row.at<0||row.at>1||
        row.end-row.start>45)return say('请检查本镜的台词、动作、时长和效果落点。',true);
      const actor=actors.find(a=>a.id===row.actor_id);
      if(!actor)return say('先为这镜选择本空间的演员。',true);
      const needRef=official&&!q('#rpRef').value&&!q('#rpVerify')?.checked;
      if(needRef){
        const section=q('.rp-facts');section.open=true;
        q('#rpVerify').focus();section.scrollIntoView({block:'center'});
        return say('先打开税务总局原文核对，勾选已核对或选择已核验的依据。',true);
      }
      video.pause();
      const draft=description();
      draft.title=('试拍 '+(index+1)+' · '+(draft.title||row.text)).slice(0,80);
      draft.lines=[draft.lines[index]];
      const signature=JSON.stringify(draft);
      const ticket=trials.get(signature)||{id:crypto.randomUUID()};
      trials.set(signature,ticket);
      window.ReplayTake.dialogue(d,{
        row,index,actor,visual:visuals[row.visual],sound:sounds[row.sound],
        valid:alive,ready:ctx.productionReady,oldTake:ticket.submitted?ticket.work:null,
        onEnter:id=>ctx.enter(id),
        submit:async(limit,live)=>{
          const current=()=>{if(!live())throw Error('当前空间已变化，停止后续操作。');};
          current();
          const ref=await resolveReference();current();
          if(official&&!ref)throw Error('请核对本片的引用资料。');
          if(!ticket.work){
            const res=await api('/reference-board',{method:'POST',data:{...draft,source_ids:ref?[ref]:[],request_id:'board_'+ticket.id}});
            current();
            if(!res.id||res.count!==1)throw Error('试拍分镜数量不符，已停止。');
            ticket.work=res.id;
          }
          if(!ticket.job){
            const path='/projects/'+encodeURIComponent(ticket.work);
            const stored=await api(path);current();
            if(stored.scenes?.length!==1||stored.scenes[0].text!==row.text.trim()||stored.scenes[0].actor_id!==row.actor_id)
              throw Error('试拍的内容已经改变，请打开作品检查。');
            const res=await api(path+'/simple-prepare',{method:'POST',data:{expected_revision:stored.revision,accept_script:true,delegate_visuals:true}});
            current();
            const p=res.project||res;
            if(p.id!==ticket.work||p.scenes?.length!==1||p.scenes[0].text!==row.text.trim()||p.scenes[0].actor_id!==row.actor_id||
              !p.scenes[0].id||!Number.isInteger(p.revision))throw Error('试拍内容已变化，没有提交视频任务。');
            ticket.job={kind:'video',project_id:p.id,request_id:'trial_'+ticket.id,expected_revision:p.revision,
              options:{mode:'ai',video_engine:'happywan',happywan_mode:'audio_track',generation_scope:'scenes',
                voice:true,video:true,render:false,resolution:'720P',replay_limit:limit,scene_ids:[p.scenes[0].id]}};
          }
          if(limit!==ticket.job.options.replay_limit)
            throw Error('上次提交的回执还没确认，请按原上限 '+ticket.job.options.replay_limit+' 秒查询，或先到作品库核对。');
          current();
          const job=await api('/jobs',{method:'POST',data:ticket.job});
          current();
          if(!job.id||job.project_id!==ticket.work)throw Error('没有收到试拍回执。请到作品库查看。');
          ticket.submitted=true;ctx.onJob(job);say('第 '+(index+1)+' 镜已单独提交，原稿保留。');
          try{await ctx.onSaved(ticket.work);if(alive())showHistory();}catch{/* The job receipt is authoritative. */}
          return ticket.work;
        }
      });
    }
    b('save').onclick=()=>run(async()=>{
      const draft=description();
      if(analysis&&draft.source.kind!=='chapters')draft.source.seconds=ms(analysis.duration);
      if(!draft.title){q('.rp-publish').hidden=false;throw Error('请在发布文案里填写片名。');}
      for(const [i,r] of draft.lines.entries())if(!r.text||r.text.length>120||!r.action||!Number.isFinite(r.at)||r.at<0||r.at>1)
        throw Error('检查第 '+(i+1)+' 镜，每镜台词 1–120 字，画面不能为空，落点 0–100%。');
      const ref=await resolveReference();
      if(!alive())return;
      draft.source_ids=ref?[ref]:[];
      const key=JSON.stringify(draft);if(stamp!==key){requestId='board_'+crypto.randomUUID();stamp=key;}
      say('正在逐镜核对台词、演员和效果…');
      const res=await api('/reference-board',{method:'POST',data:{...draft,request_id:requestId}});
      if(!alive())return;
      if(!res.id||res.count!==rows.length)throw Error('分镜数量没对上，请检查作品库后再试。');
      saved=res.id;changed=false;
      say('已存 '+res.count+' 镜。'+(official&&!ref?'发布前请核对并关联引用资料。':'可以打开作品，核对后再生成视频。'));
      try{await ctx.onSaved(saved);if(alive())showHistory();}catch{if(alive())say('作品已保存，可在作品库刷新查看。');}
    },false);
    b('enter').onclick=async()=>{if(!saved||!alive())return;video.pause();try{await ctx.enter(saved);}catch(e){say(e.message,true);}};
    b('close').onclick=exit;d.oncancel=e=>{e.preventDefault();exit();};
    document.body.append(d);d.showModal();
    window.addEventListener('beforeunload',guard);
    for(const node of [document.body,document.documentElement])watch.observe(node,{attributes:true,attributeFilter:['data-space-id','data-space-changed']});
    portrait();copy.value=ctx.copy||'';
    if(official){
      identify({id:x.id,author:'中国税务',seconds:185,title:x.sourceTitle,description:x.sourceCaption,note:'已核对四章和开头约 22 秒的画面，未取得完整字幕'});
      source.kind='chapters';title.value=x.title;caption.value=x.caption;
      rows=x.lines.map(([start,end,text,action,visual,sound,at])=>({actor_id:host.value,start,end,text,action,visual,sound,at}));
      q('.rp-facts').open=window.innerWidth>740;
      say('四章复拍稿 · 请核对台词和依据。保存不调用视频模型。');
    }else{
      identify(ctx.item||{title:ctx.url?'正在核对链接…':'导入视频或字幕',note:'没有读到原话时，不会代写成几句口播。'});
      say('先核对原文，再按本空间演员来拍。');q('.rp-import').open=true;
      if(ctx.url&&!ctx.item){
        const n=serial;
        api('/douyin-reference',{method:'POST',data:{url:/^https?:/i.test(ctx.url)?ctx.url:'https://'+ctx.url}})
          .then(item=>{
            if(!alive()||serial!==n)return;
            if(item?.id===x.id){close();open({...ctx,item});return;}
            identify(item);
          })
          .catch(()=>{if(alive()&&serial===n)identify({title:'未取得公开信息'});});
      }
    }
    paint();
  }
  return {open,example,parse,assemble,align};
})();

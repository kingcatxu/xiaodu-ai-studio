// Temporary shelf. Only an explicit save in CutLibrary writes a workspace asset.
window.CutSuite=(()=>{
  'use strict';
  const mb=1024*1024, maxFiles=8, budget=360*mb;
  const tools=[
    ['pace-studio','节奏剪辑','调快慢，卡时长','audio'],
    ['motion-studio','动效剪辑','跟踪、叠画、特效','spark'],
    ['transcript-cut','按字幕剪','勾台词，出短片','scissors'],
    ['video-cards','视频转图文','取画面，做套图','image'],
    ['scene-split','智能拆镜','找切点，选镜头','slate'],
    ['pause-cut','剪停顿','试听低音量片段','audio'],
    ['clip-join','拼视频','剪头尾，加转场','scissors'],
    ['voice-over','配旁白','边看边录，或导入录音','audio'],
    ['subtitle-film','加字幕','导入字幕，写进画面','script'],
    ['reframe','改画幅','横竖转换，保留主角','video'],
    ['compare','对比两版','同步播放，拖动分界线','layout'],
    ['photo-film','照片成片','按旁白时长排照片','image']
  ];
  const label=key=>tools.find(t=>t[0]===key)?.[1]||'本机';
  const allowed=s=>typeof s==='string'&&/^\/media\/(uploads|outputs|seed)\/[a-zA-Z0-9._\/-]+$/.test(s)&&!s.includes('..');
  const title=s=>String(s||'未命名').trim().slice(0,140);
  async function readVideo(item,ctx,signal,priorBytes=0){
    if(!allowed(item?.url)||!ctx.valid())throw Error('请重新从当前空间选择视频。');
    const headers=ctx.space?{'X-Xiaodu-Space':ctx.space}:{};
    const r=await fetch(item.url,{headers,credentials:'same-origin',redirect:'error',cache:'no-store',signal:signal});
    if(!r.ok||!r.body||!/^video\//.test(r.headers.get('Content-Type')||''))throw Error('视频不可用，请检查登录或刷新工作台。');
    if(+r.headers.get('Content-Length')>240*mb)throw Error('视频超过 240 MB，请先选较短的片段。');
    const stream=r.body.getReader(),data=[];let bytes=0;
    while(true){
      const {done,value}=await stream.read();
      if(done)break;
      bytes+=value.length;
      if(bytes>240*mb||bytes+priorBytes>budget){await stream.cancel();throw Error('单段最多 240 MB，总计最多 360 MB。');}
      data.push(value);
    }
    if(!ctx.valid()||signal.aborted)throw Error('已取消读取。');
    const raw=title(item.name),ext=item.url.match(/\.(mp4|webm|m4v|mov)$/i)?.[0]||'.mp4';
    const name=raw+(/\.(mp4|mov|m4v|webm)$/i.test(raw)?'':ext);
    const file=new File(data,name,{type:r.headers.get('Content-Type')});
    return {file,raw};
  }
  function validate(files){
    if(!files?.length||files.length>maxFiles)throw Error('一次可选 1 至 8 条视频。');
    if(files.some(f=>!f.size||!(/\.(mp4|m4v|webm|mov)$/i.test(f.name)||/^video\/(?:mp4|webm|quicktime)$/.test(f.type))))
      throw Error('请选择有内容的 MP4、MOV、M4V 或 WebM 视频。');
    if(files.some(f=>f.size>240*mb))throw Error('单个视频最多 240 MB。');
    if(files.reduce((n,f)=>n+f.size,0)>budget)throw Error('所选视频合计超过 360 MB，请分批添加。');
  }
  function stage(before,items){
    const next=before.concat(items);
    let bytes=next.reduce((n,a)=>n+a.file.size,0);
    while(next.length>maxFiles||bytes>budget)bytes-=next.shift().file.size;
    return next;
  }
  // A review interval is tied to one source. Once the viewer seeks outside
  // that interval the new cursor takes precedence over the old selection.
  function cropEntry(entry,source,currentTime){
    const seed=entry&&source&&entry.url===source?entry:null;
    const initialMs=Number.isFinite(currentTime)?Math.round(currentTime*1000):seed?.initialMs;
    const span=seed?.reviewRange;
    const keep=span&&(!Number.isFinite(initialMs)||initialMs>=span.start&&initialMs<span.end);
    return {initialMs,reviewRange:keep?span:undefined};
  }
  const clock=n=>Number.isFinite(n)?Math.floor(n/60)+':'+(n%60).toFixed(2).padStart(5,'0'):'–:–';
  let owner=()=>'',key='',list=[],seq=0,view=null,pick=0;
  function badge(){
    const el=document.getElementById('cutCount');
    if(el){el.hidden=!list.length;el.textContent=list.length||'';}
    const hint=document.querySelector('#launchPad [data-action="cut-suite"] small');
    if(hint)hint.textContent=list.length?'接着剪 · '+list.length+' 条视频':'拼片、配音、加字幕';
  }
  function reset(){
    list=[];pick=0;key='';view?.close();badge();
  }
  function valid(){
    if(document.body.hasAttribute('data-space-changed'))return false;
    return !key||owner()===key;
  }
  function init(identity){
    owner=identity;
    const watch=new MutationObserver(()=>{if(!valid())reset();});
    for(const el of [document.documentElement,document.body])watch.observe(el,{attributes:true,attributeFilter:['data-space-id','data-space-changed']});
    window.addEventListener('pagehide',reset);
  }
  function add(files,name='本机',texts=[],series='',subtitleText=''){
    validate(files);
    key=owner();
    const items=files.map((file,i)=>({id:++seq,file,name,series,subtitleText,script:texts[i]||''}));
    const len=list.length+items.length;
    list=stage(list,items);pick=items.at(-1).id;
    const message=len>list.length?'暂存已满，已移出最早的 '+(len-list.length)+' 条记录。原文件不变。':'';
    badge();view?.refresh(message);
  }
  function keep(blob,filename,kind,subtitleText=''){
    if(!valid()||!blob?.size||blob.size>240*mb)return false;
    const next=new File([blob],title(filename).replace(/\.mp4$/i,'')+'.mp4',{type:'video/mp4'});
    add([next],label(kind),[],kind==='photo-film'?'':view?.series()||'',subtitleText);return true;
  }

  function open(ctx){
    if(!valid())reset();
    if(view||!ctx.valid())return;
    // Editors launched from this shelf keep their File and account scope even
    // after the shelf or its parent library is closed. Never transfer its DOM.
    const independent=()=>ctx.editorContext?.()||ctx;
    key=owner();const {icon,esc}=ctx;
    const d=document.createElement('dialog');d.id='cutSuite';d.setAttribute('aria-labelledby','ctTitle');
    const q=s=>d.querySelector(s),all=s=>[...d.querySelectorAll(s)];
    const btn=(key,txt,glyph='',props='')=>'<button type="button" data-ct="'+key+'" '+props+'>'+(glyph?icon(glyph):'')+txt+'</button>';
    const ctl=k=>q('[data-ct="'+k+'"]');
    const active=()=>list.find(t=>t.id===pick), live=()=>ctx.valid()&&valid()&&d.open;
    const options=tools.map(([key,name,desc,ic])=>btn(key,'<i>'+icon(ic)+'</i><span><strong>'+name+'</strong><small>'+desc+'</small></span>'+icon('chevron-right'),'',key==='compare'?'':'aria-haspopup="dialog"')).join('');
    d.innerHTML='<header><div><i>'+icon('scissors')+'</i><h2 id="ctTitle">剪辑台</h2></div>'+
      '<div>'+btn('library','站内视频','folder','aria-haspopup="dialog"')+btn('add','加视频','plus')+btn('close','','close','aria-label="关闭剪辑台"')+'</div></header>'+
      '<input hidden type="file" accept=".xdcut" id="ctProject"><input hidden type="file" multiple id="ctFiles" accept=".mp4,.mov,.webm,.m4v,.srt,.vtt">'+
      '<div class="ct-body"><section class="ct-left"><div class="ct-stage"></div>'+
      '<div class="ct-head"><h3>本页暂存 <small id="ctTotal"></small></h3><div>'+btn('cloud','存到空间','upload','aria-haspopup="dialog"')+btn('save','下载','download')+btn('remove','移出')+btn('clear','清空')+'</div></div>'+
      '<div class="ct-reel"></div></section>'+
      '<aside><div class="ct-heading"><h3>剪辑工具</h3>'+btn('drafts','本机草稿','folder','aria-haspopup="dialog"')+'</div><div class="ct-tools">'+options+'</div>'+
      '<p>暂存刷新后清空。存到空间只存视频，字幕请另行下载。</p></aside></div>'+
      '<footer><span id="ctNotice" role="status"></span>'+btn('stop','取消读取','','hidden')+'</footer>';
    const original=document.activeElement;
    let compare=false,peer=0,side=false,sound='B',blend=50,serial=0,reader,urls=[],frames=0,busy=false,chooser=null;
    let entry;
    function note(v='',err=false){
      q('#ctNotice').textContent=v||'最多暂存 8 条，共 360 MB。超出时按添加顺序移出最早的记录。';
      q('#ctNotice').classList.toggle('ct-error',err);
    }
    const makeUrl=file=>{const url=URL.createObjectURL(file);urls.push(url);return url;};
    function pause(){cancelAnimationFrame(frames);for(const v of all('video'))v.pause();}
    function dispose(){
      serial++;pause();
      for(const v of all('video')){v.removeAttribute('src');v.load();}
      for(const url of urls)URL.revokeObjectURL(url);
      urls=[];
    }
    function close(){
      if(!d.isConnected)return;
      reader?.abort();dispose();chooser?.close();chooser?.remove();watch.disconnect();
      view=null;if(d.open)d.close();d.remove();
      if(original?.isConnected)original.focus({preventScroll:true});
    }
    function reel(){
      const current=active();
      q('#ctTotal').textContent=list.length+' / '+maxFiles;
      for(const k of ['remove','clear','save','cloud'])ctl(k).hidden=!current;
      ctl('cloud').disabled=!!current?.cloud;
      ctl('cloud').innerHTML=current?.cloud?icon('check')+'已在空间':icon('upload')+'存到空间';
      const el=q('.ct-reel');el.replaceChildren();
      for(const row of list){
        const b=document.createElement('button');b.type='button';b.dataset.ct='select';b.dataset.id=row.id;
        b.setAttribute('aria-pressed',String(row===current));
        b.title=row.file.name;
        b.innerHTML='<span>'+icon('video')+'</span><span><strong>'+esc(row.file.name)+'</strong><small>'+(row.cloud?'已保存 · ':'')+(row.subtitleText?'含字幕 · ':'')+esc(row.name)+' · '+(row.file.size/mb).toFixed(1)+' MB</small></span>';
        el.append(b);
      }
      if(!current)el.innerHTML='<p>添加的视频和刚导出的版本会出现在这里。</p>';
      const b=el.querySelector('[aria-pressed=true]');
      if(b)el.scrollTop=Math.max(0,b.offsetTop+b.offsetHeight-el.clientHeight+6);
    }
    function refresh(message){
      if(!live())return;
      compare=false;draw();note(message);
    }
    function draw(seed){
      dispose();reel();
      const area=q('.ct-stage'),row=active();
      entry=seed?.url&&seed.url===row?.cloud?seed:undefined;
      ctl('compare').setAttribute('aria-pressed',String(compare));
      if(!row){
        area.innerHTML='<div class="ct-empty"><div><h3>从一段素材开始</h3><p>可一起拖入视频和字幕，或打开上次拼接的工程。</p>'+
          '<div class="ct-openers">'+btn('choose','选择视频','plus')+btn('project','打开工程','folder')+'</div>'+'</div><div class="ct-art" aria-hidden="true"><i></i><i></i><i></i><b></b></div></div>';
        return;
      }
      const v=serial;
      const a=list.find(r=>r.id===peer&&r!==row)||list.filter(r=>r!==row).at(-1);
      if(!a)compare=false;
      if(!compare){
        area.innerHTML='<div class="ct-film"><video controls playsinline preload="metadata" aria-label="预览当前视频"></video></div>'+
          '<div class="ct-file"><strong>'+esc(row.file.name)+'</strong><small></small></div>';
        const vid=q('video');vid.onloadedmetadata=()=>{
          if(serial!==v||!live())return;
          q('.ct-file small').textContent=vid.videoWidth+' × '+vid.videoHeight+' · '+clock(vid.duration);
          if(entry&&Number.isFinite(vid.duration)&&vid.duration>0){
            const at=window.Reframe.startingRange(vid.duration,entry).at;
            if(at)vid.currentTime=at;
          }
        };
        vid.onerror=()=>{if(serial===v)note('本机无法预览这段视频，请换 H.264 格式的 MP4。',true);};
        vid.src=makeUrl(row.file);
        return;
      }
      peer=a.id;
      area.innerHTML='<div class="ct-ab"><label> A <select aria-label="对比来源">'+list.filter(t=>t!==row).map(t=>'<option value="'+t.id+'" '+(a===t?'selected':'')+'>'+esc(t.file.name)+'</option>').join('')+'</select></label>'+
        '<span>B　'+esc(row.file.name)+'</span>'+btn('solo','退出对比')+'</div>'+
        '<div class="ct-frame"><video playsinline preload="auto" aria-label="左边 A"></video><video playsinline preload="auto" aria-label="右边 B"></video>'+
        '<div class="ct-wipe"><b></b><input type="range" value="'+blend+'" aria-label="拖动分界线"></div></div>'+
        '<div class="ct-controls">'+btn('play','','play','aria-label="播放对比"')+'<input id="ctPos" aria-label="对比进度" type="range" min="0" max="1" step=".01" value="0">'+
        '<time>0:00</time>'+btn('side','并排看')+btn('sound','听 B')+'</div>';
      const [left,right]=all('video'),pos=q('#ctPos');
      let ready=false,until=0,playing=false;
      function layout(){
        q('.ct-frame').dataset.side=String(side);
        q('.ct-frame').style.setProperty('--split',blend+'%');
        ctl('side').textContent=side?'拉动看':'并排看';
        left.muted=sound!=='A';right.muted=sound!=='B';ctl('sound').textContent='听 '+sound;
      }
      function set(n){left.currentTime=right.currentTime=Math.max(0,Math.min(until,n));pos.value=n;q('time').textContent=clock(n);}
      function stop(){
        if(serial!==v)return;
        playing=false;pause();ctl('play').innerHTML=icon('play');ctl('play').setAttribute('aria-label','播放对比');
      }
      function sync(){
        if(serial!==v||!playing)return;
        const master=sound==='A'?left:right,other=master===left?right:left;
        if(master.currentTime>=until||left.ended||right.ended){stop();set(until);return;}
        if(!other.seeking&&Math.abs(master.currentTime-other.currentTime)>.11)other.currentTime=master.currentTime;
        pos.value=master.currentTime;q('time').textContent=clock(master.currentTime);
        frames=requestAnimationFrame(sync);
      }
      const play=ctl('play');play.disabled=true;pos.disabled=true;
      function loaded(){
        if(serial!==v||ready||![left,right].every(x=>x.readyState>=1))return;
        until=Math.min(left.duration,right.duration);
        if(!Number.isFinite(until)||until<=0)return note('这两条视频没有可比的时长，请换一个文件。',true);
        pos.max=until;ready=true;play.disabled=false;pos.disabled=false;
        note('对比到较短的一条结束 · '+clock(until)+'。'+(side?'左右并排。':'拖动画面中的分界线，查看两边。')+'只播放 '+sound+' 的声音。');
      }
      function speak(){ctl('sound').setAttribute('aria-label','正在听 '+sound+'，切换到 '+(sound==='A'?'B':'A'));}
      for(const el of [left,right]){
        el.onloadedmetadata=loaded;
        el.onerror=()=>{if(serial===v){stop();play.disabled=true;note('有一段无法播放，换一条视频试试。',true);}};
        el.onpause=()=>{if(serial===v&&playing&&el.paused)stop();};
      }
      left.src=makeUrl(a.file);right.src=makeUrl(row.file);
      layout();speak();
      play.onclick=async()=>{
        if(!ready||serial!==v)return;
        if(playing)return stop();
        if(Number(pos.value)>=until-.02)set(0);
        playing=true;play.innerHTML=icon('pause');play.setAttribute('aria-label','暂停对比');
        try{await Promise.all([left.play(),right.play()]);sync();}
        catch{if(serial===v&&playing){stop();note('同时播放受限，可以拖动进度条逐帧查看。',true);}}
      };
      pos.oninput=()=>{if(ready){stop();set(Number(pos.value));}};
      q('.ct-ab select').onchange=e=>{peer=Number(e.target.value);draw();};
      q('.ct-wipe input').oninput=e=>{blend=Number(e.target.value);layout();};
      ctl('sound').onclick=()=>{sound=sound==='A'?'B':'A';layout();speak();note('只播放 '+sound+' 的声音。对比时长 '+clock(until)+'。');};
      ctl('side').onclick=()=>{side=!side;layout();note((side?'左右并排。':'拖动分界线看细节。')+'对比时长 '+clock(until)+'。');};
    }
    function showLibrary(row){
      if(chooser?.open)return;
      const pool=ctx.pool().filter(t=>allowed(t.url));
      chooser=window.CutLibrary.open({row,pool,ctx,live,take:load,compare:items=>load(items),saved:item=>{
        if(!live()||!list.includes(row))return;
        row.cloud=item.url;row.series=item.cut_version.series;row.name=item.cut_version.label;
        reel();note('已存到当前空间。下次打开「站内视频 → 剪辑版」就能找到它。');
      }});
    }
    async function load(input){
      if(!live()||busy)return;
      busy=true;pause();reader=new AbortController();ctl('stop').hidden=false;
      const ctlRead=reader;
      const items=Array.isArray(input)?input:[input],out=[];
      note('正在读取当前空间的视频…');
      try{
        if(items.reduce((sum,o)=>sum+Number(o.size||0),0)>budget)throw Error('两段合计超过 360 MB，请先裁短。');
        for(const item of items){
          if(!item||!allowed(item.url))throw Error('请从当前空间选择视频。');
          const ready=list.find(t=>t.cloud===item.url);
          if(ready){out.push(ready);continue;}
          const {file,raw}=await readVideo(item,ctx,ctlRead.signal,out[0]?.file.size);
          out.push({id:++seq,file,name:item.label||item.kind||'成片',script:item.script||'',series:item.series||raw.replace(/\.[^.]+$/,''),cloud:item.url});
        }
        if(!live()||ctlRead.signal.aborted)return;
        validate(out.map(o=>o.file));
        const prior=list.filter(t=>!out.includes(t));
        list=stage(prior,out);pick=out.at(-1).id;
        badge();compare=out.length===2;
        if(compare)peer=out[0].id;
        draw(items.length===1?items[0]:undefined);note(prior.length+out.length>list.length?'暂存已满，已移出最早的记录。':'');
      }catch(e){if(live())note(ctlRead.signal.aborted?'已取消读取。':/[\u4e00-\u9fff]/.test(e.message)?e.message:'读取失败，请重新选择视频。',true);}
      finally{ctlRead.abort();busy=false;reader=null;ctl('stop').hidden=true;}
    }
    async function importFiles(files){
      if(!live()||busy)return;
      if(files.length===1&&/\.xdcut$/i.test(files[0].name)){pause();return window.ClipJoin.open({...independent(),files:[],projectFile:files[0]});}
      try{
        const sub=files.find(f=>/\.(srt|vtt)$/i.test(f.name));
        if(!sub){add(files);return;}
        const video=files.filter(f=>f!==sub);
        if(video.length!==1)throw Error('请一起选择一条视频和对应的字幕。');
        validate(video);
        if(sub.size>mb||!sub.size)throw Error('请选 1 MB 以内的 SRT 或 VTT 字幕。');
        busy=true;
        try{
          const text=await sub.text();
          if(!live())return;
          window.TranscriptCut.parse(text);
          add(video,'本机',[],'',text);
          note('字幕已配对。点「按字幕剪」挑片段，或点「视频转图文」用台词做标题。');
        }finally{busy=false;}
      }
      catch(e){note(e.message,true);}
    }
    async function handle(b){
      const k=b.dataset.ct;
      if(!live()||k==='close')return close();
      if(k==='drafts'){pause();window.CutDrafts?.open();return;}
      if(k==='stop')return reader?.abort();
      if(busy)return;
      const row=active();
      if(k==='choose'||k==='add'){pause();return q('#ctFiles').click();}
      if(k==='cloud'&&row&&!row.cloud){pause();return showLibrary(row);}
      if(k==='project'){pause();q('#ctProject').click();return;}
      if(k==='library'){pause();return showLibrary();}
      if(k==='select'){pick=Number(b.dataset.id);if(peer===pick)peer=row?.id;draw();return;}
      if(k==='clear'){
        pause();
        if(!await ctx.ask('清空本页暂存？','这些版本将从剪辑台移出，已下载的文件和原作品保留。','清空')||!live())return;
        list=[];pick=0;badge();refresh();return;
      }
      if(k==='remove'&&row){list=list.filter(t=>t!==row);pick=list.at(-1)?.id;badge();refresh();return;}
      if(k==='save'&&row){
        const a=document.createElement('a');a.href=URL.createObjectURL(row.file);a.download=row.file.name;a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),60000);return;
      }
      if(k==='compare'||k==='solo'){
        if(list.length<2){note('对比需要两条视频，点「加视频」或「站内视频」再选一条。',true);ctl('add').focus();return;}
        compare=k==='compare'&&!compare;draw();note();return;
      }
      if(!tools.some(t=>t[0]===k))return;
      pause();
      const canPark=['pace-studio','motion-studio','clip-join','transcript-cut','scene-split','pause-cut'].includes(k);
      const context=canPark?independent():ctx;
      const valid=canPark?context.valid:()=>live();
      const opts={...context,files:undefined,file:row?.file,subtitleText:row?.subtitleText||undefined,title:row?.file.name,text:row?.script,url:undefined,valid};
      if(k==='clip-join'){
        let files=row?[row.file]:[];
        if(list.length>1){
          const all=await ctx.ask('把暂存里的视频一起带过去？','按暂存栏从左到右的顺序带入，进去后还能换顺序。','全部 '+list.length+' 条');
          if(!live()||!all)return;
          files=list.map(r=>r.file);
        }
        return window.ClipJoin.open({...opts,files});
      }
      if(k==='pace-studio')return window.PaceStudio.open(opts);
      if(k==='motion-studio')return window.MotionStudio.open(opts);
      if(k==='transcript-cut')return window.TranscriptCut.open(opts);
      if(k==='video-cards')return window.VideoCards.open(opts);
      if(k==='subtitle-film'&&row?.subtitleText){
        opts.cues=window.TranscriptCut.parse(row.subtitleText).map(r=>({text:r.text,start:Math.round(r.start*1000),end:Math.round(r.end*1000)}));
      }
      if(k==='scene-split')return window.SceneSplit.open(opts);
      if(k==='pause-cut')return window.PauseCut.open(opts);
      if(k==='voice-over')return window.VoiceOver.open(opts);
      if(k==='subtitle-film')return window.SubtitleFilm.open(opts);
      if(k==='reframe'){
        const player=q('.ct-film video');
        return window.Reframe.open({...opts,...cropEntry(entry,row?.cloud,player?.readyState?player.currentTime:undefined)});
      }
      if(k==='photo-film')return window.PhotoFilm.open({...opts,files:[]});
    }
    const watch=new MutationObserver(()=>{if(!live())close();});
    d.addEventListener('click',e=>{
      e.stopPropagation();const b=e.target.closest('[data-ct]');
      if(b)handle(b).catch(e=>{if(live())note(e.message,true);});
    });
    d.addEventListener('keydown',e=>e.stopPropagation());
    d.addEventListener('cut-restore',pause);
    d.addEventListener('cancel',e=>{e.preventDefault();close();});
    d.addEventListener('close',close,{once:true});
    q('#ctProject').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)importFiles([f]);};
    q('#ctFiles').onchange=e=>{
      const files=[...e.target.files];e.target.value='';if(files.length)importFiles(files);
    };
    d.ondragover=e=>{e.preventDefault();e.stopPropagation();d.classList.add('ct-drag');};
    d.ondragleave=()=>d.classList.remove('ct-drag');
    d.ondrop=e=>{e.preventDefault();e.stopPropagation();d.classList.remove('ct-drag');importFiles([...e.dataTransfer.files]);};
    view={close,refresh,series:()=>active()?.series||active()?.file.name.replace(/\.[^.]+$/,'')||''};
    document.body.append(d);d.showModal();refresh();
    for(const el of [document.documentElement,document.body])watch.observe(el,{attributes:true,attributeFilter:['data-space-id','data-space-changed']});
    if(ctx.files?.length){
      // The import window can launch the same set of File objects again.
      // Keep already staged originals and exports instead of adding duplicates.
      const missing=Array.from(ctx.files).filter(f=>!list.some(row=>row.file===f));
      if(missing.length)importFiles(missing);
      else {
        pick=list.find(row=>row.file===ctx.files[0])?.id||pick;
        refresh('选中的视频已在暂存栏，可以接着剪。');
      }
    }else if(ctx.start)load(ctx.start);
    ctl('close').focus({preventScroll:true});
  }
  return {init,open,keep,readVideo,validate,stage,cropEntry,allowed,reset,badge};
})();

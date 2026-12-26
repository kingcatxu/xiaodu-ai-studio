// Non-destructive sidecar editing. All times are integer milliseconds.
window.CaptionLab=(()=>{
  'use strict';
  const LIMIT=500,DAY=86400000;
  const fmt=(n,dot='.')=>{
    if(!Number.isSafeInteger(n)||n<0||n>DAY)return '—';
    const pad=n=>String(n).padStart(2,'0');
    return pad(Math.floor(n/3600000))+':'+pad(Math.floor(n/60000)%60)+':'+pad(Math.floor(n/1000)%60)+dot+String(n%1000).padStart(3,'0');
  };
  const short=n=>fmt(n).replace(/^00:/,'');
  function time(s){
    const m=/^(?:(?:(\d{1,2}):)?([0-5]?\d):)?(\d{1,5})(?:[.,](\d{1,3}))?$/.exec(s.trim());
    if(!m||m[2]&&Number(m[3])>=60)return NaN;
    const n=(Number(m[1]||0)*3600+Number(m[2]||0)*60+Number(m[3]))*1000+Number((m[4]||'').padEnd(3,'0'));
    return n<=DAY?n:NaN;
  }
  const count=s=>Array.from(s.replace(/\s/g,'')).length;
  function parse(raw){
    const parts=raw.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').trim().split(/\n(?:[ \t]*\n)+/);
    if(!raw.trim()||parts.length>LIMIT)throw Error('请选 1 至 500 条的 UTF-8 字幕。');
    return parts.map((part,i)=>{
      const lines=part.split('\n');
      if(/^\s*\d+\s*$/.test(lines[0]))lines.shift();
      const [a,b,...more]=lines.shift().split('-->').map(time);
      const text=lines.join('\n').trim();
      if(more.length||!Number.isFinite(a+b)||!text||text.includes('-->')||text.length>600||/[\0\ufffd]/.test(text))
        throw Error('第 '+(i+1)+' 条读不出来。检查起止时间、空行和正文，每条最多 600 字符。');
      return {start:a,end:b,text};
    });
  }
  function inspect(rows,film=0){
    let prev=0;
    return rows.map(({start,end,text})=>{
      const duration=end-start;
      const invalid=!text.trim()?'还没填字幕':text.length>600?'每条最多 600 字符':
        /[\0]|\n[ \t]*\n/.test(text.trim())?'去掉中间空行或无效符号':
        !Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end>DAY?'检查时间格式':
        duration<=0?'结束时间要晚于开始':start<prev?'与前面重叠或顺序不对':'';
      if(Number.isFinite(end))prev=Math.max(prev,end);
      const cps=duration>0?count(text)*1000/duration:0;
      const lines=text.trim().split('\n');
      const tip=invalid||(film&&end>film+50?'超过视频结尾':cps>7?'读得太快':
        lines.length>2||lines.some(x=>count(x)>18)?'一屏字多':'');
      return {invalid,tip,cps};
    });
  }
  function encode(rows,vtt=false){
    if(!rows.length||rows.length>LIMIT||inspect(rows).some(s=>s.invalid))throw Error('先修好时间或文字，再下载。');
    const stamp=n=>fmt(n,vtt?'.':',');
    return (vtt?'WEBVTT\n\n':'\ufeff')+rows.map(({start,end,text},i)=>{
      const safe=vtt?text.trim().replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'):
        text.trim().replace(/</g,'＜').replace(/>/g,'＞');
      return [i+1,stamp(start)+' --> '+stamp(end),safe].join('\n');
    }).join('\n\n')+'\n';
  }
  function split({start,end,text},cursor){
    if(!Number.isFinite(end-start)||end-start<2)throw Error('先拉长这条字幕的时间。');
    const parts=Array.from(text);
    const pos=Array.from(text.slice(0,cursor)).length;
    const at=pos>0&&pos<parts.length?pos:Math.ceil(parts.length/2);
    const a=parts.slice(0,at).join('').trim(),b=parts.slice(at).join('').trim();
    if(!a||!b)throw Error('点在两段文字中间再拆开。');
    const mid=Math.min(end-1,Math.max(start+1,start+Math.round((end-start)*count(a)/(count(a)+count(b)))));
    return [{start,end:mid,text:a},{start:mid,end,text:b}];
  }
  function merge(a,b){
    const text=a.text.trim()+'\n'+b.text.trim();
    if(text.length>600||!a.text.trim()||!b.text.trim()||!Number.isFinite(a.start+a.end+b.start+b.end)||b.start<a.start)
      throw Error('先检查这两条的时间、字数和顺序。');
    return {start:a.start,end:Math.max(a.end,b.end),text};
  }
  function shift(rows,delta){
    if(rows.some(r=>!Number.isFinite(r.start+r.end+delta)||r.start+delta<0||r.end+delta>DAY))
      throw Error('移动后超出 0 到 24 小时，或时间有误。');
    return rows.map(r=>({...r,start:r.start+delta,end:r.end+delta}));
  }
  // Keep manual line breaks. Split unwrapped Chinese on grapheme boundaries,
  // avoiding digits, Latin terms and punctuation attached to the previous line.
  function segment(rows){
    const graphemes=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh',{granularity:'grapheme'}):null;
    const next=[];
    for(const row of rows){
      const {text,start,end}=row,total=count(text);
      if(total<=18||text.includes('\n')||!/\p{Script=Han}/u.test(text)||end-start<total||!Number.isFinite(end-start)){
        next.push(row);continue;
      }
      const rest=graphemes?Array.from(graphemes.segment(text),v=>v.segment):Array.from(text);
      const chunks=[];
      while(rest.length>18){
        let point=0;
        for(let k=18;k>=6;k--){
          if(/[\s，。！？；：、,.!?:;）”’》]/u.test(rest[k])||/[（“‘《]/u.test(rest[k-1])||
             (/[A-Za-z0-9.￥¥$]/u.test(rest[k-1])&&/[A-Za-z0-9.,%％万元年月日]/u.test(rest[k])))continue;
          if(!point&&rest.length-k>=4)point=k;
          if(/[，。！？；：、,.!?]/u.test(rest[k-1])){point=k;break;}
        }
        if(!point)break;
        chunks.push(rest.splice(0,point).join(''));
      }
      chunks.push(rest.join(''));
      if(chunks.length===1||chunks.some(x=>!count(x))){next.push(row);continue;}
      let before=start,used=0;
      for(const line of chunks){
        used+=count(line);
        const after=start+Math.round((end-start)*used/total);
        next.push({start:before,end:after,text:line.trim()});
        before=after;
      }
    }
    if(next.length>LIMIT)throw Error('断句后会超过 500 条，请逐句拆开。');
    return next;
  }
  const samples=[
    {start:0,end:2700,text:'三家公司，怎么连开票地址都一样？'},
    {start:2700,end:4600,text:'在外地接个工程，难道还不行了？'},
    {start:4800,end:7600,text:'当然行！可这笔工程款去哪儿了？'},
    {start:7800,end:10800,text:'钱刚进账，就转到了同一个人手里。'}
  ];
  const paths={
    captions:'M3 5h18v14H3zM6 10h4m3 0h5M6 14h7m3 0h2',undo:'M9 4 3 10l6 6M4 10h9q8 0 8 9',
    redo:'M15 4l6 6-6 6m5-6h-9q-8 0-8 9',close:'M5 5l14 14M5 19 19 5',
    play:'M7 4v16l12-8z',pause:'M8 5v14M16 5v14',download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
    film:'M2 5h14v14H2zM16 9l6-3v12l-6-3',upload:'M12 16V3m-5 5 5-5 5 5M4 16v4h16v-4'
  };
  const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>';
  const btn=(k,label,img,only=false)=>'<button data-cap="'+k+'" type="button" '+(only?'aria-label="'+label+'" title="'+label+'"':'')+'>'+(img?icon(img):'')+(only?'':label)+'</button>';
  const markup=()=>
    '<header><h2 id="capTitle">'+icon('captions')+'字幕精修</h2><span id="capName"></span>'+
    btn('undo','撤销','undo',true)+btn('redo','重做','redo',true)+btn('close','关闭字幕精修','close',true)+'</header>'+
    '<input id="capFile" type="file" hidden accept=".srt"><input id="capFilm" type="file" hidden accept="video/*">'+
    '<section class="cap-empty"><i>'+icon('captions')+'</i><h3>让字幕跟上每一句话</h3>'+
    '<p>导入 SRT，改字、拆句、调时间。可以选本机视频对照听，文件留在本机。</p>'+
    btn('import','选择字幕文件','upload')+btn('sample','试用示例字幕')+
    '<small>UTF-8 编码 · 最多 500 条 · 1 MB 以内</small><small>已有作品？在「发布资料 → 字幕精修」里直接打开。</small></section>'+
    '<main hidden><section class="cap-work"><div class="cap-preview"><video playsinline hidden preload="metadata" aria-label="核对字幕的视频"></video>'+
    '<span id="capMode"></span><div id="capWords"></div></div>'+
    '<div class="cap-player">'+btn('play','播放','play',true)+'<output id="capClock"></output><input type="range" id="capRange" aria-label="定位字幕时间" min="0" step="1">'+btn('video','选视频','film')+'</div>'+
    '<div class="cap-editor"><div class="cap-meta"><strong></strong><small></small>'+btn('prev','上一条')+btn('next','下一条')+'</div>'+
    '<textarea id="capText" rows="2" aria-label="这条字幕的文字" spellcheck="false" maxlength="600"></textarea>'+
    '<div class="cap-times"><label>开始<input id="capStart" aria-label="开始时间" maxlength="14"></label><label>结束<input id="capEnd" aria-label="结束时间" maxlength="14"></label></div>'+
    '<div class="cap-edits">'+btn('split','从光标拆开')+btn('merge','合并下一条')+btn('insert','插入一句')+btn('remove','删除')+'</div>'+
    '<div class="cap-shift"><span>整轨校时</span>'+btn('early','早 0.1 秒')+btn('late','晚 0.1 秒')+'</div></div></section>'+
    '<section class="cap-list"><div class="cap-bar"><strong>字幕轨</strong>'+btn('smart','自动断句')+btn('issues','只看提醒')+'</div>'+
    '<input id="capSearch" type="search" placeholder="查找一句话" aria-label="搜索字幕"><div class="cap-items"></div>'+
    '<small>每秒超过 7 字或单行超过 18 字会提醒，仍可下载。时间可填秒数或分:秒.毫秒。</small></section></main>'+
    '<footer><span id="capInfo" role="status"></span><div>'+btn('replace','导入 SRT')+btn('vtt','下载 VTT')+btn('srt','下载 SRT','download')+btn('burn','压进视频','captions')+'</div></footer>';
  function open({valid,ask,cues=[],title='',film='',estimated=false,source=''}={}){
    if(document.getElementById('captionLab')||valid&&!valid())return;
    const d=document.createElement('dialog');
    d.id='captionLab';d.setAttribute('aria-labelledby','capTitle');d.innerHTML=markup();
    const q=s=>d.querySelector(s),b=k=>q('[data-cap="'+k+'"]');
    const video=q('video'),words=q('#capWords'),range=q('#capRange'),editor=q('#capText'),start=q('#capStart'),end=q('#capEnd');
    const info=s=>q('#capInfo').textContent=s;
    const space=document.documentElement.dataset.spaceId;
    const live=()=>d.open&&space===document.documentElement.dataset.spaceId&&!document.body.hasAttribute('data-space-changed')&&(!valid||valid());
    const confirmLoss=async()=>{
      if(rows===saved)return true;
      const msg='修改只留在这个窗口。还没下载的字幕会丢失。';
      return await (ask?ask('放弃这次修改？',msg,'放弃修改'):window.confirm(msg));
    };
    let rows=[],saved=rows,pos=0,name='',timeHint='',badges=[],limit=0,issues=false,editing;
    let localURL,localFile,frame,clock=0,playing=false,total=0,attempt=0,serial=0,reading=false;
    const undo=[],redo=[];
    const input=q('#capSearch'),items=q('.cap-items');
    const snapshot=()=>({pos,rows});
    function stop(){
      attempt++;playing=false;cancelAnimationFrame(frame);
      video.pause();
      b('play').innerHTML=icon('play');b('play').setAttribute('aria-label','播放');b('play').title='播放';
    }
    function showClock(t,force=false){
      const next=Math.min(total,Math.max(0,t));
      const index=rows.findIndex(c=>next>=c.start&&next<c.end);
      clock=next;range.value=next;
      q('#capClock').textContent=short(next);
      if(force||words.dataset.active!==String(index)){
        words.dataset.active=index;words.textContent=rows[index]?.text||'';
        items.querySelector('.reading')?.classList.remove('reading');
        items.querySelector('[data-n="'+index+'"]')?.classList.add('reading');
      }
    }
    function seek(t){
      showClock(Number.isFinite(t)?t:0,true);
      if(limit)video.currentTime=clock/1000;
    }
    async function play(){
      if(playing){stop();follow();return;}
      if(!total)return;
      if(clock>=total)seek(0);
      const n=++attempt;
      playing=true;b('play').innerHTML=icon('pause');b('play').title='暂停';b('play').setAttribute('aria-label','暂停');
      if(limit){
        try{await video.play();}
        catch{if(live()&&n===attempt){stop();info('视频无法播放，请换个格式。');}return;}
      }
      const offset=performance.now()-clock;
      function tick(){
        if(n!==attempt)return;
        if(!live())return close();
        showClock(Math.round(limit?video.currentTime*1000:performance.now()-offset));
        if(clock>=total||limit&&video.ended)stop();else frame=requestAnimationFrame(tick);
      }
      tick();
    }
    function attach(url,file){
      localFile=file;
      stop();
      if(localURL)URL.revokeObjectURL(localURL);
      localURL=url.startsWith('blob:')?url:null;
      video.hidden=true;limit=0;
      video.onloadedmetadata=()=>{
        if(!live()||!Number.isFinite(video.duration)||video.duration<=0)return;
        limit=Math.round(video.duration*1000);video.hidden=false;sync();seek(clock);
      };
      video.onerror=()=>{
        if(!live())return;
        stop();video.hidden=true;limit=0;sync();info('视频无法打开，仍可无声预览和下载字幕。');
      };
      video.src=url;
    }
    function paintList(){
      const f=input.value.trim().toLowerCase(),nodes=[];
      rows.forEach(({start,text},i)=>{
        if((issues&&!badges[i].tip)||!text.toLowerCase().includes(f))return;
        const el=document.createElement('button');
        el.type='button';el.dataset.cap='select';el.dataset.n=i;
        el.setAttribute('aria-pressed',String(pos===i));
        el.innerHTML='<span></span><em></em><strong></strong>';
        el.firstChild.textContent=(i+1)+'  ·  '+short(start);
        el.children[1].textContent=badges[i].tip;
        el.lastChild.textContent=text.trim()||'（空字幕）';
        if(badges[i].invalid)el.className='invalid';
        nodes.push(el);
      });
      items.replaceChildren(...nodes);
      if(!nodes.length)items.textContent=issues&&!f?'没有需要处理的字幕。':'没有匹配项。';
      items.querySelector('[data-n="'+words.dataset.active+'"]')?.classList.add('reading');
    }
    function sync(){
      badges=inspect(rows,limit);
      const errors=badges.filter(c=>c.invalid).length,n=badges.filter(c=>c.tip).length;
      total=limit||Math.max(0,...rows.map(r=>r.end).filter(Number.isFinite));
      range.max=total;b('play').disabled=range.disabled=!total;
      b('srt').disabled=b('vtt').disabled=b('burn').disabled=!!errors;
      b('issues').textContent=issues?'看全部 '+rows.length:'提醒 '+n;
      b('issues').setAttribute('aria-pressed',String(issues));
      b('undo').disabled=!undo.length;b('redo').disabled=!redo.length;
      b('prev').disabled=!pos;b('next').disabled=b('merge').disabled=pos===rows.length-1;
      b('remove').disabled=rows.length<2;b('insert').disabled=b('split').disabled=rows.length===LIMIT;
      q('#capMode').textContent=(limit?(localURL?'本机视频':'当前成片'):'无声预览')+' · '+short(total);
      q('.cap-meta strong').textContent='第 '+(pos+1)+' / '+rows.length+' 条';
      const tag=q('.cap-meta small'),{tip,cps}=badges[pos];
      tag.textContent=tip||(cps.toFixed(1)+' 字/秒');tag.classList.toggle('cap-warn',!!tip);
      info(errors?errors+' 条需修正，点「提醒」排查。':timeHint+' · 不改原片');
      paintList();
    }
    function draw(){
      editing=null;
      q('main').hidden=false;
      q('.cap-empty').hidden=true;q('footer div').hidden=false;
      q('#capName').textContent=name;
      const r=rows[pos];
      editor.value=r.text;
      start.value=short(r.start);end.value=short(r.end);
      sync();seek(r.start);
      const el=items.querySelector('[aria-pressed=true]');
      if(el&&(el.offsetTop<items.scrollTop||el.offsetTop+el.offsetHeight>items.scrollTop+items.clientHeight))
        items.scrollTop=el.offsetTop-items.clientHeight/3;
    }
    function follow(){
      const active=Number(words.dataset.active);
      if(active<0||active===pos)return;
      const t=clock;pos=active;draw();seek(t);
    }
    function load(cues,title,hint){
      stop();undo.length=redo.length=0;pos=0;issues=false;input.value='';
      saved=rows=cues.map(({text,start,end})=>({text,start,end}));
      name=title||'字幕';timeHint=hint;draw();
    }
    function change(next,index=pos,field=null){
      stop();
      if(!field||field!==editing){
        undo.push(snapshot());if(undo.length>50)undo.shift();
      }
      redo.length=0;rows=next;pos=index;editing=field;
      if(field){sync();seek(rows[pos].start);}
      else draw();
    }
    function restore(from,to){
      if(!from.length)return;
      stop();to.push(snapshot());({pos,rows}=from.pop());draw();
    }
    function close(){
      if(!d.isConnected)return;
      stop();serial++;observer.disconnect();
      window.removeEventListener('pagehide',close);
      video.onerror=video.onloadedmetadata=null;video.removeAttribute('src');video.load();
      if(localURL)URL.revokeObjectURL(localURL);
      if(d.open)d.close();d.remove();
    }
    const observer=new MutationObserver(()=>{if(!live())close();});
    async function leave(){
      stop();if(!live()||await confirmLoss())close();
    }
    function save(vtt){
      const value=encode(rows,vtt);
      const a=document.createElement('a');
      const url=URL.createObjectURL(new Blob([value],{type:vtt?'text/vtt;charset=utf-8':'application/x-subrip'}));
      const safe=Array.from(name.replace(/[\\/:*?"<>|\u0000-\u001f\u202a-\u202e\u2066-\u2069]/gu,'_')).slice(0,60).join('');
      a.href=url;a.download=safe+'_字幕'+(timeHint.includes('估时')?'_估时待核对':'')+(vtt?'.vtt':'.srt');
      d.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
      saved=rows;info('已发起下载。导入剪辑软件前请核对时间。');
    }
    function action(k,n){
      if(!live())return close();
      const r=rows[pos];
      if(k==='close')return leave();
      if(k==='import'||k==='replace'){stop();return q('#capFile').click();}
      if(k==='sample')return load(samples,'千里接单 · 演示','示例估时');
      if(k==='video'){stop();return q('#capFilm').click();}
      if(k==='burn'){
        stop();
        if(!window.SubtitleFilm)throw Error('请刷新页面后再试。');
        return window.SubtitleFilm.open({valid:live,ask,title:name,cues:rows,file:localFile,url:localFile?'':film,estimated:timeHint.includes('估时')});
      }
      if(k==='play')return play();
      if(k==='undo')return restore(undo,redo);
      if(k==='redo')return restore(redo,undo);
      if(k==='issues'){issues=!issues;sync();return;}
      if(k==='smart'){
        if(badges.some(s=>s.invalid))throw Error('先修正时间和文字，再给长句断句。');
        const result=segment(rows),first=result.findIndex((row,i)=>row!==rows[i]);
        if(first<0)return info('没找到适合自动拆开的中文长句。已手动换行的保持原样。');
        issues=false;input.value='';change(result,first);info('中文长句已拆开，按字数分配时间。核对后再下载。');
        return;
      }
      if(k==='select'||k==='prev'||k==='next'){
        stop();pos=k==='select'?n:pos+(k==='next'?1:-1);draw();
        if(k==='select')q('main').scrollTop=0;
        return;
      }
      if(k==='srt'||k==='vtt')return save(k==='vtt');
      if(k==='early'||k==='late')return change(shift(rows,k==='early'?-100:100));
      const next=rows.slice();
      if(k==='split'){
        next.splice(pos,1,...split(r,editor.selectionStart));change(next,pos+1);
        info('已按字数分配时间，请试听核对。');
      }
      if(k==='merge'){next.splice(pos,2,merge(r,next[pos+1]));change(next);}
      if(k==='remove'){next.splice(pos,1);change(next,Math.min(pos,next.length-1));}
      if(k==='insert'){
        const end=Math.min(r.end+2000,next[pos+1]?.start??DAY,DAY);
        if(!Number.isFinite(end)||end<=r.end)throw Error('这一条后面没有空隙，先调早结束时间。');
        next.splice(pos+1,0,{start:r.end,end,text:''});change(next,pos+1);editor.focus();
      }
    }
    d.addEventListener('click',e=>{
      e.stopPropagation();
      const target=e.target.closest('button[data-cap]');if(!target)return;
      try{action(target.dataset.cap,Number(target.dataset.n));}catch(err){info(err.message);}
    });
    d.addEventListener('keydown',e=>{
      e.stopPropagation();
      if(e.isComposing)return;
      if(e.key==='Escape'){e.preventDefault();if(!e.repeat)leave();}
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!e.target.matches('input,textarea')){
        e.preventDefault();action(e.shiftKey?'redo':'undo');
      }
    });
    d.addEventListener('cancel',e=>{e.preventDefault();leave();});
    d.addEventListener('close',()=>{if(d.isConnected)close();});
    input.oninput=paintList;
    range.oninput=()=>{stop();seek(Number(range.value));};
    range.onchange=follow;
    for(const field of [editor,start,end]){
      field.onblur=()=>{editing=null;};
      field.oninput=()=>{
        const next=rows.slice();
        const prop=field===editor?'text':field===start?'start':'end';
        next[pos]={...rows[pos],[prop]:field===editor?field.value:time(field.value)};
        change(next,pos,field);
      };
    }
    q('#capFile').onchange=async e=>{
      const file=e.target.files[0];e.target.value='';
      if(!file||!live()||reading)return;
      reading=true;const id=++serial;
      try{
        if(file.size>1024*1024)throw Error('请选 1 MB 以内的 SRT。');
        const data=parse(await file.text());
        if(live()&&id===serial&&await confirmLoss()&&live())load(data,file.name.replace(/\.srt$/i,''),'导入时间');
      }catch(err){if(live())info(err.message);}
      finally{reading=false;}
    };
    q('#capFilm').onchange=e=>{
      const file=e.target.files[0];e.target.value='';
      if(file&&live()){
        if(!file.type.startsWith('video/'))return info('请选择视频文件。');
        attach(URL.createObjectURL(file),file);
      }
    };
    document.body.append(d);d.showModal();
    window.addEventListener('pagehide',close);
    for(const el of [document.body,document.documentElement])observer.observe(el,{attributes:true,attributeFilter:['data-space-changed','data-space-id']});
    if(cues.length&&cues.length<=LIMIT){
      load(cues,title,estimated?'估时待核对':source||'字幕轨时间');
      if(film)attach(film);
    }else{
      b('undo').disabled=b('redo').disabled=true;q('footer div').hidden=true;
      if(cues.length>LIMIT)info('轨道超过 500 条，请分段后再导入。');
      b('import').focus();
    }
    return {close};
  }
  return {open,parse,inspect,encode,split,merge,shift,time,segment};
})();

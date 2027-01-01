// Notes stay local unless the user explicitly saves a private backup. They are
// never part of publishable materials, the project or formal approval.
window.XiaoduReviewNotes=(()=>{
  'use strict';
  const MAX=86400000,MAX_NOTES=250;
  const drafts=new Map(),sessionNotes=new Map();
  const valid=n=>Number.isSafeInteger(n)&&n>=0&&n<=MAX;
  const pad=n=>String(n).padStart(2,'0');
  function clock(ms){
    const h=Math.floor(ms/3600000);
    return (h?pad(h)+':':'')+pad(Math.floor(ms/60000)%60)+':'+pad(Math.floor(ms/1000)%60)+'.'+String(ms%1000).padStart(3,'0');
  }
  function parseClock(value){
    const s=String(value).normalize('NFKC').trim().replace(',','.');
    if(!/^(?:\d{1,5}|(?:\d{1,2}:){1,2}\d{1,2})(?:\.\d{1,3})?$/.test(s))return NaN;
    const parts=s.split(':').map(Number);
    if(parts.slice(1).some(n=>n>=60))return NaN;
    const n=Math.round(parts.reduce((sum,x)=>sum*60+x,0)*1000);
    return valid(n)?n:NaN;
  }
  function span(start,end,duration){
    const a=parseClock(start),b=end.trim()?parseClock(end):null;
    if(!valid(a)||b!==null&&!valid(b))throw Error('请填秒数或时间码，例如 3.5 或 00:03.500。');
    if(b!==null&&b<=a)throw Error('结束要晚于起点。只标一处，留空结束时间即可。');
    if(valid(duration)&&(a>duration||b!==null&&b>duration))throw Error('超出本片时长，最晚可标到 '+clock(duration)+'。');
    return {start:a,end:b,row:null};
  }
  const clean=s=>String(s||'').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu,' ').trim();
  function stamp(n){
    return n.row!=null?'第 '+(n.row+1)+' 句':clock(n.start)+(n.end==null?'':' – '+clock(n.end));
  }
  function context(n,data){
    if(n.row!=null){
      const r=data.rows[n.row];
      return r?[r.speaker,r.text].filter(Boolean).join(' · '):'';
    }
    return data.cues.filter(c=>(n.end==null?c.start<=n.start:c.start<n.end)&&c.end>n.start)
      .map(c=>clean(c.text)).filter(Boolean).join(' / ');
  }
  function listFor(items,filter,term,data){
    const normalize=s=>String(s).normalize('NFKC').toLowerCase().trim();
    const words=normalize(term).split(/\s+/);
    return items.filter(n=>{
      if(filter==='open'&&n.done||filter==='done'&&!n.done)return false;
      if(!words[0])return true;
      const text=normalize([n.text,context(n,data),stamp(n)].join(' '));
      return words.every(w=>text.includes(w));
    }).sort((a,b)=>(a.start??a.row)-(b.start??b.row));
  }
  function script(items,data,source){
    const rows=[clean(data.title)||'未命名作品',data.version+' · 审片笔记 · '+source,
      '共 '+items.length+' 条，待改 '+items.filter(n=>!n.done).length+' 条'];
    for(const [i,n] of items.entries()){
      const line=clean(context(n,data));
      rows.push('',(i+1)+'.  '+stamp(n)+'　'+(n.done?'已处理':'待改'));
      if(line)rows.push('台词　'+line);
      rows.push('意见　'+clean(n.text));
    }
    return '\ufeff'+rows.join('\r\n');
  }
  function storageKey(input,film){
    const {space,account,project:p,output}=input;
    if(!space||!p?.id||!Number.isSafeInteger(p.revision)||p.revision<0)return '';
    // Keep the local media path out of storage; film ids are assigned by the studio.
    if(film&&!output?.id)return '';
    return 'xd-notes-v1:'+JSON.stringify([account||space,space,p.id,p.revision,film?output.id:null]);
  }
  const validNote=n=>n&&typeof n.id==='string'&&n.id.length>0&&n.id.length<=128&&
    typeof n.done==='boolean'&&typeof n.text==='string'&&n.text.trim().length>0&&n.text.length<=800&&
    (n.row===null&&valid(n.start)&&(n.end===null||valid(n.end)&&n.end>n.start)||
      valid(n.row)&&n.start===null&&n.end===null);
  function read(raw){
    if(raw===null)return [];
    const arr=JSON.parse(raw);
    if(!Array.isArray(arr)||arr.length>MAX_NOTES||!arr.every(validNote)||new Set(arr.map(n=>n.id)).size!==arr.length)
      throw Error('笔记无法读取。');
    return arr;
  }
  // Compare only the selected, current film. A missing video must never
  // silently fall back to the script's separate note collection.
  function localItems(input){
    try{
      if(!input||input.valid&&!input.valid())return [];
      const film=window.XiaoduCoverLab?.film(input);
      const key=film&&storageKey(input,film);
      if(!key)return [];
      const notes=sessionNotes.get(key)||read(window.localStorage.getItem(key));
      return notes.filter(n=>n.row===null).map(n=>({...n}));
    }catch{return [];}
  }
  function reviewRange(value,duration){
    if(!value||!valid(value.start)||!valid(value.end)||value.start>=value.end||
      !valid(duration)||value.end>duration)return null;
    return {start:value.start,end:value.end};
  }
  // A write only patches one row, so two windows can create notes independently.
  // Refuse to edit a stale row rather than erasing a more recent correction.
  function change(items,before,after){
    if(before&&!items.some(item=>item.id===before.id&&JSON.stringify(item)===JSON.stringify(before)))
      throw Error('这条笔记已在别处修改。请取消编辑，核对最新内容后再试。');
    const next=before?items.filter(x=>x.id!==before.id):items.slice();
    if(after){
      if(next.length>=MAX_NOTES)throw Error('本版最多 250 条，请先导出并清理已处理的笔记。');
      if(!validNote(after)||next.some(x=>x.id===after.id))throw Error('这条笔记有误，请检查内容后重试。');
      next.push(after);
    }
    return next;
  }
  function mount(box,{input,data,download,closeReview}){
    const film=window.XiaoduCoverLab?.film(input)||'';
    const key=storageKey(input,film);
    const space=document.documentElement.dataset.spaceId;
    const timed=Boolean(film||data.cues.length||!data.rows.length);
    const source=()=>timed?(film?'成片时间':'稿件估时')+(data.estimated&&data.cues.length?' · 字幕时间待核对':''):'按台词次序';
    const emptyLabel=film?'加载成片中…':timed?'还没有当前版本的成片，先按稿件估时标记。':'还没有时间轴，先选一句台词写笔记。';
    // Draft subtitles may end before the silent tail. Only the video can bound
    // the final mark; an estimated cue end is not the actual running time.
    let disposed=false,duration=null,track,backup,cutter;
    let directCut=input.openReviewCut===true,opened=false,touched=false;
    let filter='all',items=[],editing=null,deleting=null,anchor=0,ready=false;
    let persistent=false,storage,temporary=false,loopEnd=null;
    const live=()=>!disposed&&space===document.documentElement.dataset.spaceId&&!document.body.hasAttribute('data-space-changed')&&(!input.valid||input.valid());
    const $=selector=>box.querySelector(selector);
    const el=(tag,name,text)=>{
      const node=document.createElement(tag);node.className=name;
      if(text!==undefined)node.textContent=text;return node;
    };
    // No user-provided title, line, path or comment enters this static template.
    box.innerHTML='<div class="rn-grid">'+
      '<section class="rn-stage"><div class="rn-view">'+
        '<video controls playsinline preload="metadata" aria-label="当前版本成片" hidden></video>'+
        '<div class="rn-still"><p></p></div></div>'+
        '<div class="rn-row rn-position"><output class="rn-time"></output><small></small><button type="button" class="rn-find">找台词</button></div>'+
        '<div class="rn-rail"></div>'+
        '<label class="rn-cue">台词定位<select aria-label="按台词定位"></select></label>'+
        '<div class="rn-row rn-transport"><button type="button" class="rn-prev">上一句</button><button type="button" class="rn-next">下一句</button>'+
          '<button type="button" class="rn-point">标记此刻</button><button type="button" class="rn-range">设为结束</button></div>'+
        '<div class="rn-row rn-timing"><label>起点<input aria-label="起点时间" autocomplete="off" value="00:00.000"></label><label>结束<input aria-label="结束时间" autocomplete="off" placeholder="可留空"></label></div>'+
        '<div class="rn-row rn-writing"><textarea maxlength="800" aria-label="审片意见" placeholder="哪里要改？比如这句话留半秒再切。" rows="2"></textarea>'+
        '<button type="button" class="rn-add">记一条</button></div>'+
        '<div class="rn-row rn-editing" hidden><small>正在修改一条笔记</small><button type="button" class="rn-cancel">取消编辑</button></div>'+
        '<div class="rn-feedback" role="status"></div>'+
      '</section>'+
      '<section class="rn-board">'+
        '<div class="rn-tabs" role="group" aria-label="审片工具">'+
          '<button type="button" data-rn-tab="lines" aria-controls="rn-lines">看台词</button>'+
          '<button type="button" data-rn-tab="notes" aria-controls="rn-notes">笔记 <b></b></button>'+
          '<button type="button" class="rn-trim" hidden aria-haspopup="dialog">试剪</button><button type="button" class="rn-backup" aria-haspopup="dialog">本版备份</button></div>'+
        '<section class="rn-lines" id="rn-lines" aria-label="本版台词" hidden></section>'+
        '<section id="rn-notes" aria-label="修改意见"><div class="rn-row rn-head"><strong></strong><button type="button" class="rn-export" title="下载当前筛选出的笔记和对应台词">导出清单</button></div>'+
        '<div class="rn-row rn-tools"><select aria-label="筛选处理状态"><option value="all">全部</option><option value="open">待改</option><option value="done">已处理</option></select>'+
        '<input class="rn-search" type="search" aria-label="搜索笔记、台词或时间" placeholder="搜索笔记、台词或时间"></div>'+
        '<div class="rn-list"></div></section><p class="rn-scope"></p></section></div>';
    const video=$('video'),cue=$('.rn-cue select'),field=$('textarea'),query=$('.rn-search');
    const [start,end]=box.querySelectorAll('.rn-timing input');
    const note=(text='',bad=false)=>{const n=$('.rn-feedback');n.textContent=text;n.classList.toggle('rn-warning',bad);};
    const at=()=>ready?Math.round(video.currentTime*1000):parseClock(start.value);
    const pause=()=>{video.pause();loopEnd=null;};
    const cues=()=>timed?data.cues:data.rows;
    const current=()=>timed?{start:start.value,end:end.value}:{row:anchor};
    function locate(ms){
      if(!valid(ms))return;
      $('.rn-time').textContent=clock(ms);
      const i=data.cues.findIndex(c=>c.start<=ms&&c.end>ms);
      cue.value=String(i);track?.locate(ms,i);
      $('.rn-still p').textContent=data.cues[i]?.text||'此处没有字幕';
    }
    function jump(ms,limit=null,play=false){
      pause();
      if(ready){
        if(ms>duration)return note('这个时间点超过成片时长。',true);
        video.currentTime=ms/1000;
        if(play){
          loopEnd=limit;
          video.play().catch(()=>{if(live())note('请点视频里的播放按钮。');});
        }
      }
      locate(ms);
    }
    function lineJump(i){
      const c=cues()[i];if(!c)return;
      if(timed&&valid(duration)&&c.start>duration)return note('这句的估时超出成片，请按实际画面标记。',true);
      anchor=i;cue.value=String(i);
      if(timed){
        start.value=clock(c.start);end.value='';
        jump(c.start);
      }else{
        $('.rn-time').textContent='第 '+(i+1)+' 句';
        $('.rn-still p').textContent=c.text;track?.locate(null,i);
      }
    }
    function fillCues(){
      cue.replaceChildren(new Option('选择一句台词','-1'));
      cues().forEach((c,i)=>cue.add(new Option((timed?clock(c.start):'第 '+(i+1)+' 句')+'　'+c.text,i)));
      $('.rn-cue').hidden=!!track||!cues().length;
      $('.rn-prev').hidden=$('.rn-next').hidden=!cues().length;
      if(timed)locate(at());else lineJump(anchor);
    }
    function position(){
      $('.rn-position small').textContent=ready?source():emptyLabel;
      $('.rn-point').hidden=$('.rn-range').hidden=!ready;
      $('.rn-timing').hidden=!timed;
      $('.rn-transport').hidden=!ready&&!cues().length;
      $('.rn-still').hidden=ready;
      video.hidden=!ready;
    }
    function recall(){
      if(!key||!live())return;
      if(sessionNotes.has(key)){
        items=sessionNotes.get(key);temporary=true;persistent=false;return;
      }
      try{
        storage=window.localStorage;
        items=read(storage.getItem(key));persistent=true;
      }catch{
        persistent=false;
      }
    }
    function write(before,after){
      if(!live())throw Error('作品或空间已变化，请重新打开。');
      if(!persistent){
        items=change(items,before,after);temporary=items.length>0;
        if(key){
          if(temporary)sessionNotes.set(key,items);else sessionNotes.delete(key);
        }
        return;
      }
      let raw;
      try{raw=storage.getItem(key);items=read(raw);}
      catch{throw Error('原笔记无法读取。为保护已有内容，这次没有保存。');}
      const next=change(items,before,after);
      try{
        if(storage.getItem(key)!==raw)throw Error();
        if(next.length)storage.setItem(key,JSON.stringify(next));else storage.removeItem(key);
      }catch{throw Error('未能保存，可能空间不足或其他页面正在修改。请先导出笔记再试。');}
      items=next;
    }
    function storeDraft(){
      if(!key||!live())return;
      if(field.value||editing){
        drafts.set(key,{...current(),text:field.value,editing});
      }else drafts.delete(key);
    }
    function draft(n){
      editing=n;
      field.value=n?.text||'';
      $('.rn-add').textContent=n?'保存修改':'记一条';
      $('.rn-editing').hidden=!n;
      if(n){
        if(n.row!=null)lineJump(n.row);
        else{start.value=clock(n.start);end.value=n.end==null?'':clock(n.end);jump(n.start);}
      }
      storeDraft();
    }
    const subset=()=>listFor(items,filter,query.value,data);
    const trim=$('.rn-trim');
    function trial(seed,direct=false){
      if(!live()||!ready||!film||!window.ReviewCut||!input.output?.id)return;
      pause();
      cutter=window.ReviewCut.open({input,film,live,duration,initial:at(),notes:items,seed,download,
        title:data.reviewTitle||data.title,clock,parseClock,onReturn:direct?closeReview:null});
    }
    trim.onclick=()=>trial();
    function paint(){
      trim.hidden=!(ready&&film&&duration>500&&window.ReviewCut);
      const result=subset(),list=$('.rn-list');
      track?.sync({items,duration});
      $('.rn-tabs b').textContent=String(items.length);
      $('.rn-head strong').textContent='待改 '+items.filter(n=>!n.done).length+' · 共 '+items.length+' 条';
      $('.rn-export').disabled=!result.length;
      $('.rn-export').textContent=filter==='all'&&!query.value?'导出清单':'导出 '+result.length+' 条';
      $('.rn-scope').textContent=persistent?'默认存本机。手动备份后可换设备取回，不进发布包。':'未启用本机存储，关闭前请先导出。';
      $('.rn-scope').classList.toggle('rn-warning',!persistent);
      list.replaceChildren();
      if(!result.length){
        list.append(el('p','rn-none',items.length?'没找到符合条件的笔记。':'还没写笔记。选一句台词或一个时间点，记下要改的地方。'));
        return;
      }
      for(const n of result){
        const row=el('article','rn-card'),head=el('div','rn-row'),bar=el('div','rn-row');
        row.dataset.done=String(n.done);
        const button=(cls,label,method)=>{
          const b=el('button','rn-'+cls,label);b.type='button';
          b.addEventListener('click',()=>{if(live())method();});
          return b;
        };
        const apply=after=>{
          try{
            write(n,after);
            deleting=null;paint();note(after?(after.done?'已标为处理完成。':'已重新列为待改。'):'笔记已删除。');
          }catch(e){paint();note(e.message,true);}
        };
        const seek=button('seek',stamp(n),()=>{
          const typing=!!(field.value||editing);
          if(n.row!=null){
            if(typing)return note('请先提交当前笔记，再切换台词。',true);
            lineJump(n.row);
          }else{
            if(!typing){start.value=clock(n.start);end.value=n.end==null?'':clock(n.end);}
            jump(n.start,n.end,true);
          }
          box.scrollTop=0;
          $('.rn-stage').scrollTop=0;
        });
        seek.title=ready?'从这里播放':'跳到对应位置';
        head.append(seek,el('small','',n.done?'已处理':'待改'));
        row.append(head);
        const quote=context(n,data);
        if(quote)row.append(el('p','rn-quote',quote));
        row.append(el('p','rn-message',n.text));
        if(n.id===deleting){
          bar.append(el('small','','删除这条笔记？'),
            button('keep','取消',()=>{deleting=null;paint();}),
            button('confirm','确认删除',()=>apply(null)));
        }else{
          const status=button('toggle',n.done?'重新待改':'标为已改',()=>apply({...n,done:!n.done}));
          const edit=button('edit','编辑',()=>{
            if(editing||field.value.trim())return note('请先保存或清空正在写的笔记。',true);
            draft(n);note();field.focus();paint();
          });
          const remove=button('remove','删除',()=>{deleting=n.id;paint();});
          edit.disabled=status.disabled=remove.disabled=editing?.id===n.id;
          bar.append(status);
          if(!trim.hidden&&n.end!=null&&n.end<=duration&&n.start<n.end){
            const tryCut=button('trial','试剪这段',()=>trial(n));
            tryCut.setAttribute('aria-haspopup','dialog');bar.append(tryCut);
          }
          bar.append(edit,remove);
        }
        row.append(bar);list.append(row);
      }
    }
    function add(){
      try{
        if(!live())throw Error('作品或空间已变化，请重新打开。');
        const text=field.value.trim();
        if(!text){field.focus();throw Error('请先写下修改意见。');}
        if(text.length>800)throw Error('每条意见最多 800 字。');
        const pos=timed?span(start.value,end.value,duration):{start:null,end:null,row:anchor};
        const n={id:editing?.id||crypto.randomUUID(),text,done:editing?.done||false,...pos};
        write(editing,n);
        draft(null);deleting=null;
        query.value='';filter=$('.rn-tools select').value='all';paint();tab('notes');
        const idx=subset().findIndex(it=>it.id===n.id);
        const list=$('.rn-list'),card=list.children[idx];
        if(card&&list.scrollHeight>list.clientHeight)list.scrollTop+=card.getBoundingClientRect().top-list.getBoundingClientRect().top;
        note(persistent?'已存到本机。点击笔记上的位置可回看。':'已临时记下，关闭前请先导出。',!persistent);
      }catch(e){paint();note(e.message,true);}
    }
    function exportList(){
      if(!live())return;
      try{
        const rows=subset();
        if(!rows.length)return;
        const file=script(rows,data,source());
        download(data.filename+'_审片笔记_v'+(input.project?.revision||0)+'.txt',new Blob([file],{type:'text/plain;charset=utf-8'}));
        note('已请求下载 '+rows.length+' 条笔记及对应台词。');
      }catch{note('没能下载，请检查浏览器的下载设置。',true);}
    }
    function onVideo(){
      if(!live()){pause();return;}
      if(!ready)return;
      const now=at();
      locate(now);
      if(loopEnd!=null&&now>=loopEnd){
        const to=loopEnd;pause();video.currentTime=to/1000;
      }
    }
    function sync(){
      if(!live())return;
      if(persistent)recall();
      fillCues();paint();
    }
    function otherPage(e){
      if(!live()||!persistent||e.key!==key&&e.key!==null)return;
      recall();paint();note('本机其他页面更新了笔记，请核对。');
    }
    const guard=e=>{if(live()&&(temporary||field.value.trim())){e.preventDefault();e.returnValue='';}};
    cue.addEventListener('change',()=>{lineJump(Number(cue.value));storeDraft();});
    function step(by){
      let i=Number(cue.value)+by;
      if(timed&&cue.value==='-1'){
        const now=at(),next=data.cues.findIndex(c=>c.start>now);
        i=(next<0?data.cues.length:next)+(by<0?-1:0);
      }
      chooseLine(Math.max(0,Math.min(cues().length-1,i)));storeDraft();
    }
    $('.rn-prev').onclick=()=>step(-1);
    $('.rn-next').onclick=()=>step(1);
    $('.rn-point').onclick=()=>{pause();start.value=clock(at());end.value='';storeDraft();};
    $('.rn-range').onclick=()=>{pause();end.value=clock(at());storeDraft();};
    $('.rn-add').onclick=add;
    $('.rn-cancel').onclick=()=>{draft(null);paint();note();};
    $('.rn-export').onclick=exportList;
    field.addEventListener('keydown',e=>{
      if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&!e.isComposing){e.preventDefault();add();}
    });
    field.addEventListener('focus',()=>{
      if(ready&&!video.paused&&!field.value&&!editing&&!end.value)start.value=clock(at());
      pause();
    });
    for(const control of [field,start,end])control.addEventListener('input',()=>{touched=true;storeDraft();note();});
    start.addEventListener('change',()=>{const ms=parseClock(start.value);if(valid(ms))jump(ms);});
    $('.rn-tools select').onchange=e=>{filter=e.target.value;deleting=null;paint();};
    query.oninput=()=>{deleting=null;paint();};
    video.addEventListener('timeupdate',onVideo);
    video.addEventListener('play',()=>{if(!live()||box.hidden)pause();});
    video.addEventListener('loadedmetadata',()=>{
      if(!live()||!Number.isFinite(video.duration)||video.duration<=0)return;
      duration=Math.round(video.duration*1000);ready=true;position();paint();
      if(opened)return;
      opened=true;
      const requested=reviewRange(input.reviewRange,duration);
      const auto=directCut&&!box.hidden&&!touched;
      directCut=false;
      const startHere=valid(input.initialMs)&&input.initialMs<=duration?input.initialMs:requested?.start;
      const pos=!touched&&(auto||requested||input.onReviewClose)&&valid(startHere)?startHere:parseClock(start.value);
      if(valid(pos)&&pos<=duration){video.currentTime=pos/1000;locate(pos);}
      if(requested&&!resume&&!touched&&!editing&&!field.value){
        start.value=clock(requested.start);end.value=clock(requested.end);
      }
      if(input.reviewRange&&!requested){
        note('这段时间不在成片内。请对照视频重新选。',true);
        return;
      }
      if(auto){
        if(trim.hidden)return note('这版视频暂时无法试剪，可以先记下意见。',true);
        trial(requested,true);
      }
    });
    video.addEventListener('error',()=>{
      if(!live())return;
      ready=false;position();paint();
      $('.rn-position small').textContent='成片没能播放，可参考台词手动标时间。';
    });
    function showStage(){
      if(box.clientWidth<710)box.scrollTop=0;
      $('.rn-stage').scrollTop=0;
    }
    const lines=$('#rn-lines'),notes=$('#rn-notes');
    const switches=[...box.querySelectorAll('[data-rn-tab]')];
    function tab(kind){
      lines.hidden=kind!=='lines';notes.hidden=!lines.hidden;
      for(const b of switches)b.setAttribute('aria-pressed',String(b.dataset.rnTab===kind));
      if(!lines.hidden)track?.reveal();
    }
    function chooseLine(i){
      if(!live())return;
      if(field.value.trim()||editing){
        if(timed&&cues()[i])jump(cues()[i].start);
        note('正在写笔记，原来的位置已保留。请先保存这条。');showStage();return;
      }
      note();lineJump(i);showStage();
    }
    if(window.XiaoduReviewTrack){
      track=window.XiaoduReviewTrack.mount({
        panel:lines,rail:$('.rn-rail'),data,timed,film,onLine:chooseLine,
        onSeek(ms){
          if(!live()||!valid(ms))return;
          if(!field.value.trim()&&!editing){start.value=clock(ms);end.value='';}
          jump(ms);
        },
        onNote(n){
          if(!live())return;
          const typing=!!(field.value.trim()||editing);
          if(n.row!=null){
            if(typing)return note('请先保存当前笔记，再切换台词。',true);
            lineJump(n.row);
          }else{
            if(!typing){start.value=clock(n.start);end.value=n.end==null?'':clock(n.end);}
            jump(n.start);
          }
          query.value='';filter=$('.rn-tools select').value='all';
          tab('notes');paint();
          const list=$('.rn-list'),card=list.children[subset().findIndex(x=>x.id===n.id)];
          if(card){
            card.setAttribute('data-active','');
            list.scrollTop+=card.getBoundingClientRect().top-list.getBoundingClientRect().top;
          }
          showStage();
        }
      });
    }
    const canRead=!!(track&&(data.cues.length||data.rows.length));
    switches[0].hidden=$('.rn-find').hidden=!canRead;
    $('.rn-find').onclick=()=>{
      tab('lines');
      const search=$('.rt-search');
      search.focus({preventScroll:true});
      search.scrollIntoView({block:'center'});
    };
    for(const b of switches)b.onclick=()=>tab(b.dataset.rnTab);
    const cloud=$('.rn-backup');
    cloud.hidden=!(input.api&&key&&window.NoteBackup);
    cloud.onclick=()=>{
      if(!live())return;
      if(editing||field.value.trim()){note('请先记下或清空正在写的意见，再打开备份。',true);field.focus();return;}
      pause();
      backup=window.NoteBackup.open({input,data,film,live,read,label:stamp,download,
        local:()=>{
          if(!persistent)return items;
          try{return read(storage.getItem(key));}
          catch{throw Error('本机笔记无法读取，请先检查浏览器存储。');}
        },
        restore:(base,next)=>{
          if(!live()||!persistent)throw Error('当前无法写入本机，请检查浏览器存储后再试。');
          const raw=storage.getItem(key);
          const clean=read(raw).map(({id,text,done,start,end,row})=>({id,text,done,start,end,row}));
          if(JSON.stringify(clean)!==JSON.stringify(base))throw Error('本机笔记已变化，请重新读取。');
          const serialized=JSON.stringify(next);
          read(serialized);
          if(storage.getItem(key)!==raw)throw Error('本机笔记已变化，请重新读取。');
          try{storage.setItem(key,serialized);}catch{throw Error('本机存储不足，未能合并。空间备份仍保留。');}
          items=next;deleting=null;query.value='';filter=$('.rn-tools select').value='all';
          paint();tab('notes');
        }
      });
    };
    window.addEventListener('storage',otherPage);
    window.addEventListener('beforeunload',guard);
    recall();position();fillCues();
    if(!drafts.has(key)&&film&&valid(input.initialMs)){
      start.value=clock(input.initialMs);locate(input.initialMs);
    }
    const resume=drafts.get(key);
    if(resume){
      draft(resume.editing);field.value=resume.text;
      if(timed){start.value=resume.start;end.value=resume.end;locate(at());}
      else lineJump(resume.row);
      storeDraft();note('已找回本页尚未提交的笔记。');
    }
    paint();tab(canRead&&!items.length?'lines':'notes');
    if(film&&live())video.src=film;
    return {pause(){directCut=false;pause();},sync,dispose(){
      if(ready&&live())input.onReviewPosition?.(at());
      storeDraft();disposed=true;track?.dispose();backup?.close();cutter?.close();pause();video.removeAttribute('src');video.load();
      window.removeEventListener('storage',otherPage);
      window.removeEventListener('beforeunload',guard);
    }};
  }
  return {mount,storageKey,localItems,reviewRange,clock,parseClock,span,read,change,context,script,listFor};
})();

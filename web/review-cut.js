// Trim a copy from the review dialog. Source, notes and project stay untouched.
window.ReviewCut=(()=>{
  'use strict';
  const icons={
    scissors:'M8 8 21 21M8 16 21 3M9 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM9 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
    close:'m6 6 12 12M6 18 18 6',plus:'M12 4v16M4 12h16',
    undo:'M8 4 3 9l5 5M3 9h12a6 6 0 0 1 0 12h-3',redo:'m16 4 5 5-5 5M21 9H9a6 6 0 0 0 0 12h3',
    begin:'M5 5v14M19 5 9 12l10 7Z',play:'M6 4v16l13-8Z',pause:'M8 5v14m8-14v14',
    mute:'M3 9v6h4l5 4V5L7 9Zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
    silent:'M3 9v6h4l5 4V5L7 9Zm13 0 6 6m0-6-6 6',
    loop:'m14 2 4 4-4 4M18 6H7a5 5 0 0 0-5 5v2m8 9-4-4 4-4M6 18h11a5 5 0 0 0 5-5v-2',
    out:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',save:'M7 18H5a4 4 0 0 1-.8-7.9A7 7 0 0 1 18 9a4.5 4.5 0 0 1 1 9h-2M12 21V11l-3 3m3-3 3 3'
  };
  const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[k]+'"/></svg>';
  const btn=(key,name,symbol,only=false)=>'<button type="button" data-rc="'+key+'" title="'+name+'" aria-label="'+name+'">'+
    (symbol?icon(symbol):'')+(only?'':'<span>'+name+'</span>')+'</button>';
  const same=(a,b)=>a.start===b.start&&a.end===b.end;
  const secs=ms=>Number((ms/1000).toFixed(3))+' 秒';
  const uid=()=>crypto.randomUUID();
  function open({input,film,live,duration,initial,notes,seed,download,title,clock,parseClock,onReturn}){
    if(!live()||document.querySelector('#reviewCut'))return;
    const {api,project,output}=input,origin=document.activeElement;
    const url='/projects/'+encodeURIComponent(project.id)+'/review-cuts?revision='+project.revision+'&output='+encodeURIComponent(output.id);
    const d=document.createElement('dialog'),q=s=>d.querySelector(s),act=k=>q('[data-rc="'+k+'"]');
    const el=(tag,text,cls)=>{const n=document.createElement(tag);if(cls)n.className=cls;n.textContent=text;return n;};
    const endpoint=(side,name)=>'<div class="rc-bound" data-bound="'+side+'"><div><b>'+name+'</b>'+btn(side+'-at','用当前帧')+'</div><div>'+
      btn(side+'-less',name+'提前 0.1 秒','',true).replace('></button>','>−</button>')+
      '<input aria-label="剪口'+name+'" spellcheck="false" autocomplete="off">'+
      btn(side+'-more',name+'推后 0.1 秒','',true).replace('></button>','>+</button>')+'</div></div>';
    d.id='reviewCut';d.setAttribute('aria-labelledby','rc-title');
    d.innerHTML='<header><div class="rc-logo">'+icon('scissors')+'</div><div class="rc-title"><h2 id="rc-title">试剪</h2><p></p></div>'+
      btn('undo','撤销','undo',true)+btn('redo','重做','redo',true)+btn('close',onReturn?'返回成片':'返回审片','close',true)+'</header>'+
      '<div class="rc-main"><section class="rc-studio" aria-label="对比预览">'+
      '<div class="rc-stage"><video playsinline preload="auto" aria-label="原片实时试剪预览"></video></div>'+
      '<div class="rc-player"><div class="rc-mode">'+btn('raw','原片')+btn('cut','剪后')+'</div>'+
      btn('begin','回到开头','begin',true)+btn('play','播放','play',true).replace('</button>',icon('pause')+'</button>')+
      btn('mute','静音','mute',true).replace('</button>',icon('silent')+'</button>')+btn('loop','循环切口','loop')+'</div>'+
      '<div class="rc-strip"><div class="rc-label"><span>原片位置 <b class="rc-time"></b></span><span class="rc-legend">剪掉</span></div>'+
      '<div class="rc-track"><canvas aria-hidden="true"></canvas><div class="rc-bands"></div><div class="rc-cursor"></div>'+
      '<input type="range" class="rc-scrub" min="0" step="1" aria-label="拖动原片时间线"></div>'+
      '<div class="rc-label"><span>播放进度 <b class="rc-elapsed"></b></span><span class="rc-length"></span></div></div></section>'+
      '<section class="rc-rail" aria-label="剪掉的片段"><div class="rc-summary"><div>剪后时长<strong></strong></div><p></p></div>'+
      '<p class="rc-limits" hidden></p><div class="rc-actions"><h3></h3>'+btn('add','从这里剪','plus')+'</div>'+
      '<div class="rc-trim">'+endpoint('start','起点')+endpoint('end','终点')+'</div>'+
      '<div class="rc-list"></div><div class="rc-notes"><h3>从审片笔记选</h3><div></div></div></section></div>'+
      '<footer><div class="rc-feedback" role="status"></div><progress max="1" hidden aria-label="合成进度"></progress>'+
      btn('save','存草稿','save')+btn('more','接着剪','scissors')+btn('export','导出 MP4','out')+'</footer>';
    const baseHint='试剪不动原片。点“存草稿”只把剪口存到账号里。';
    function notify(text=baseHint,bad=false){
      q('.rc-feedback').textContent=text;q('.rc-feedback').classList.toggle('rc-bad',bad);
    }
    q('.rc-title p').textContent=title+' · v'+project.revision;
    const check=window.ReviewPlay.layout;
    let cuts=[],selected='',base,merged,busy='',request,child,closed=false,savedOutput;
    const back=[],ahead=[];
    const current=()=>cuts.find(c=>c.id===selected);
    const dirty=()=>JSON.stringify(cuts)!==JSON.stringify(base?.cuts||[]);
    const active=()=>!closed&&live()&&d.open;
    const usable=()=>active()&&!busy&&!child;
    const possible=notes.filter(n=>n.end!=null&&n.end<=duration&&n.start>=0&&n.end>n.start);
    const watch=new MutationObserver(()=>{if(!active())close();});
    const guard=e=>{if(active()&&(dirty()||busy==='export')){e.preventDefault();e.returnValue='';}};
    document.body.append(d);d.showModal();
    const player=window.ReviewPlay.mount({root:d,src:film,duration,initial,live:active,clock,notify});
    function close(){
      if(closed)return;
      closed=true;watch.disconnect();request?.abort();player.close();savedOutput=null;
      window.removeEventListener('beforeunload',guard);
      child?.close();child?.remove();if(d.open)d.close();d.remove();
      if(live()){
        if(onReturn)onReturn();
        else if(origin?.isConnected)origin.focus({preventScroll:true});
      }
    }
    function ask(heading,body,options){
      if(child||!active())return;
      player.stop();
      const pop=child=document.createElement('dialog');pop.id='rcConfirm';
      pop.setAttribute('aria-labelledby','rc-prompt');
      const h=el('h3',heading);h.id='rc-prompt';
      const bar=el('div','');pop.append(h,el('p',body),bar);
      const origin=document.activeElement;
      function dismiss(){
        pop.close();pop.remove();child=null;
        if(origin?.isConnected)origin.focus({preventScroll:true});
      }
      for(const [name,cb,kind] of options){
        const b=el('button',name,kind);b.type='button';
        b.onclick=()=>{dismiss();if(active())cb?.();};bar.append(b);
      }
      pop.oncancel=e=>{e.preventDefault();dismiss();};
      document.body.append(pop);pop.showModal();
    }
    function exit(){
      if(!active()||child)return;
      if(busy==='export'){request?.abort();notify('正在停止导出…');return;}
      if(busy==='save'){notify('正在保存，稍等一下再关。');return;}
      if(!dirty())return close();
      ask('还没存这次试剪','关掉后，这次没存的剪口就没了。原片、笔记和账号里已存的草稿会保留。',
        [['继续剪'],['放弃这次修改',close,'rc-danger'],...(api&&cuts.length?[['存好再关',()=>save(true),'rc-primary']]:[])]);
    }
    function controls(){
      const exporting=busy==='export';
      q('.rc-main').inert=!!busy;
      act('undo').disabled=!back.length||!!busy;
      act('redo').disabled=!ahead.length||!!busy;
      act('save').hidden=!api;
      act('more').hidden=!savedOutput||!input.openCutSuite;
      act('more').disabled=!!busy;
      act('more').setAttribute('aria-haspopup','dialog');
      act('save').disabled=!!busy||!!base&&!dirty();
      act('export').disabled=!exporting&&(!!busy||!cuts.length);
      q('progress').hidden=!exporting;
      const label=(key,s)=>{
        const b=act(key);b.title=s;b.setAttribute('aria-label',s);b.querySelector('span').textContent=s;
      };
      label('export',exporting?'停止导出':savedOutput?'再次下载':'导出 MP4');
      label('save',busy==='save'?'保存中':!base?'重读草稿':!dirty()&&cuts.length?'已保存':!cuts.length&&base.cuts.length?'删除草稿':'存草稿');
      act('close').disabled=busy==='save';
    }
    function paint(at,message){
      merged=check(duration,cuts);
      const choice=current();
      q('.rc-summary strong').textContent=secs(merged.length);
      q('.rc-summary p').textContent='原片 '+secs(duration)+(cuts.length?'\n缩短 '+secs(merged.saved):'');
      q('.rc-length').textContent='原片 '+clock(duration);
      q('.rc-actions h3').textContent=cuts.length?'剪掉 '+cuts.length+' 段':'选要剪掉的部分';
      q('.rc-trim').hidden=!choice;
      if(choice)for(const side of ['start','end'])q('[data-bound='+side+'] input').value=clock(choice[side]);
      const list=q('.rc-list');list.replaceChildren();
      const ordered=[...cuts].sort((a,b)=>a.start-b.start);
      for(const c of ordered){
        const row=el('div','','rc-segment');
        const b=el('button',''),x=el('button','');b.type=x.type='button';
        b.append(el('span',clock(c.start)+' – '+clock(c.end)),el('small',secs(c.end-c.start)));
        b.setAttribute('aria-pressed',String(c===choice));b.onclick=()=>select(c);
        x.innerHTML=icon('close');x.title='保留这段';x.setAttribute('aria-label','保留从 '+clock(c.start)+' 开始的这段');
        x.onclick=()=>apply(cuts.filter(r=>r!==c),cuts.find(r=>r!==c)?.id,'已移除这个剪口。');
        row.append(b,x);list.append(row);
      }
      if(!cuts.length)list.append(el('p','拖到多余的画面，点“从这里剪”。先选一秒，再微调起点和终点。'));
      if(merged.saved<cuts.reduce((s,c)=>s+c.end-c.start,0))list.append(el('small','重叠部分只剪一次。'));
      const pool=q('.rc-notes div');pool.replaceChildren();
      for(const n of possible.filter(r=>!cuts.some(c=>same(c,r)))){
        const b=el('button','');b.type='button';
        b.append(el('b','＋ '+clock(n.start)+' – '+clock(n.end)),el('span',n.text));
        b.onclick=()=>add(n.start,n.end);pool.append(b);
      }
      q('.rc-notes').hidden=!pool.childElementCount;
      player.select(cuts,choice,at);
      const unsupported=duration>300000||!window.ReviewExport?.supported();
      q('.rc-limits').hidden=!unsupported;
      q('.rc-limits').textContent=duration>300000?'原片超过 5 分钟，可存草稿，无法在这里导出。':
        '导出 MP4 需要支持视频编码的 Chrome 或 Edge。';
      controls();notify(message);
    }
    function select(c){
      selected=c.id;paint(undefined,'点“循环切口”，听前后两句接得顺不顺。');
      q('.rc-segment [aria-pressed=true]')?.focus({preventScroll:true});
    }
    function remember(arr){
      arr.push({cuts,selected});if(arr.length>100)arr.shift();
    }
    function apply(next,id,message,at){
      if(!usable())return;
      try{check(duration,next);}catch(e){notify(e.message,true);return false;}
      remember(back);ahead.length=0;savedOutput=null;cuts=next;selected=id;
      paint(at,message);
      return true;
    }
    function restore(from,to){
      if(!usable()||!from.length)return;
      remember(to);savedOutput=null;({cuts,selected}=from.pop());paint();
    }
    function add(start,end,at){
      if(!usable())return;
      const existing=cuts.find(c=>same(c,{start,end}));
      if(existing){
        if(at===undefined)return select(existing);
        selected=existing.id;paint(at,'草稿里已经有这个剪口。');return;
      }
      const c={id:uid(),start,end};
      const message=at!==undefined&&cuts.length?'保留了草稿里的 '+cuts.length+' 个剪口。新增这段还没保存，可以撤销。':
        '已选 '+secs(end-start)+'。点“循环切口”试听，原片不变。';
      if(apply([...cuts,c],c.id,message,at))
        q('.rc-rail').scrollTop=0;
    }
    act('add').onclick=()=>{
      const start=player.at();
      if(start>=duration-50)return notify('已经到片尾了，请往前拖一点。',true);
      add(start,Math.min(duration,start+Math.min(1000,duration-500)));
    };
    for(const side of ['start','end']){
      const field=q('[data-bound='+side+'] input');
      function change(t){
        const c=current();if(!c||!usable())return;
        if(t===c[side]){field.value=clock(t);return;}
        if(!apply(cuts.map(r=>r===c?{...c,[side]:t}:r),c.id,'已调整。点“循环切口”试听。',t))field.value=clock(c[side]);
      }
      act(side+'-at').onclick=()=>change(player.at());
      act(side+'-less').onclick=()=>change(Math.max(0,current()[side]-100));
      act(side+'-more').onclick=()=>change(Math.min(duration,current()[side]+100));
      field.onchange=()=>change(parseClock(field.value));
      field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();field.blur();}};
    }
    async function sync(method='GET',after){
      if(!usable()||!api)return;
      const reading=method==='GET';
      player.stop();busy=reading?'read':'save';
      controls();notify(reading?'正在找这版成片的剪辑草稿…':'正在保存…');
      const ctl=request=new AbortController(),timer=setTimeout(()=>ctl.abort(),15000);
      let answer;
      try{
        answer=await api(url,{method,signal:ctl.signal,data:reading?undefined:
          method==='DELETE'?{version:base.version}:{version:base.version,duration,cuts}});
        if(!active())return;
        if(!Array.isArray(answer?.cuts)||!Number.isSafeInteger(answer.version)||answer.version<0||
          answer.cuts.length&&answer.duration!==duration)throw Error('草稿和这条成片的时长不一致。');
        check(duration,answer.cuts);
      }catch(e){
        if(!active())return;
        busy='';controls();
        if(e.status===409&&!reading)return sync('GET',resolve);
        if(!base&&seed){const c=seed;seed=null;add(c.start,c.end,onReturn?initial:undefined);}
        notify(ctl.signal.aborted?'请求超时，请重试。':(e.message||'草稿暂时无法读取。'),true);
        return;
      }finally{clearTimeout(timer);}
      busy='';controls();after(answer);
    }
    function accept(answer){
      base=answer;cuts=answer.cuts;selected=cuts[0]?.id;
      savedOutput=null;back.length=ahead.length=0;
      paint(cuts.length&&!onReturn?undefined:initial,cuts.length?'已打开这版成片的剪辑草稿。':baseHint);
      if(seed){const c=seed;seed=null;add(c.start,c.end,onReturn?initial:undefined);}
    }
    function resolve(answer){
      if(!answer.cuts.length&&!dirty())return accept(answer);
      const desc=answer.cuts.length?'账号里有 '+answer.cuts.length+' 个剪口。':'账号里已没有草稿。';
      notify('草稿有变化，你这边的剪口还在。',true);
      ask('核对这版草稿',desc+'当前窗口有 '+cuts.length+' 个剪口。可以换成账号里的版本，或把两边的剪口都留下再检查。合并后还要点保存。',
        [['取消'],['用账号这版',()=>accept(answer)],['合并试剪',()=>{
          const all=[...answer.cuts];
          for(const c of cuts)if(!all.some(o=>same(c,o)))all.push(all.some(o=>o.id===c.id)?{...c,id:uid()}:c);
          if(apply(all,all[0]?.id,'已合并相同位置，检查后再存草稿。')){base=answer;controls();}
        },'rc-primary']]);
    }
    function save(leave=false){
      if(!usable()||!api)return;
      if(!base)return sync('GET',dirty()?resolve:accept);
      if(!dirty())return;
      if(!cuts.length)return ask('删除账号里的剪辑草稿？','将清掉这版成片保存的剪口。原片和笔记都在。',[
        ['取消'],['删除草稿',()=>sync('DELETE',r=>{base=r;controls();notify('这版剪辑草稿已删除。');}),'rc-danger']]);
      sync('PUT',r=>{base=r;controls();notify('已存到账号空间。下次打开同一版成片，点“试剪”继续。');if(leave)close();});
    }
    const fileName=(title||'我的视频').replace(/[\\/:*?"<>|]/g,'_').slice(0,90)+'-试剪.mp4';
    async function render(){
      if(busy==='export'){request.abort();return;}
      if(!usable()||!cuts.length)return;
      if(savedOutput){download(fileName,savedOutput);return;}
      player.stop();busy='export';controls();
      const ctl=request=new AbortController(),progress=q('progress');
      progress.value=0;notify('正在本机导出…');
      try{
        const blob=await window.ReviewExport.render({src:film,duration,ranges:merged.ranges,signal:ctl.signal,valid:active,
          onProgress(n){if(active()){progress.value=n;notify('本机导出 '+Math.floor(n*100)+'%');}}
        });
        if(!active()||ctl.signal.aborted)return;
        savedOutput=new File([blob],fileName,{type:'video/mp4'});download(fileName,savedOutput);
        notify('已生成 MP4。原片和笔记都没动。');
      }catch(e){
        if(!active())return;
        if(ctl.signal.aborted||e.name==='AbortError')notify('已停止导出，剪口还在。');
        else notify(e.message||'没有导出成功，请重试。',true);
      }finally{busy='';if(active())controls();}
    }
    act('more').onclick=()=>{
      if(!usable()||!savedOutput)return;
      if(savedOutput.size>240*1024*1024)return notify('文件超过剪辑台的 240 MB 限制，请先下载。',true);
      if(document.querySelector('#cutSuite'))return notify('剪辑台已打开，请先关闭再试。',true);
      player.stop();
      input.openCutSuite({files:[savedOutput],valid:active});
    };
    act('export').onclick=render;act('close').onclick=exit;act('save').onclick=()=>save();
    act('undo').onclick=()=>restore(back,ahead);act('redo').onclick=()=>restore(ahead,back);
    d.addEventListener('cancel',e=>{e.preventDefault();exit();});
    d.addEventListener('close',close);
    d.addEventListener('keydown',e=>{
      if(!usable()||e.target.matches('input,textarea')||e.altKey||e.isComposing)return;
      if(e.key.toLowerCase()==='z'&&(e.ctrlKey||e.metaKey)){e.preventDefault();act(e.shiftKey?'redo':'undo').click();}
      if(e.code==='Space'&&!e.target.closest('button')){e.preventDefault();player.play();}
    });
    for(const node of [document.documentElement,document.body])watch.observe(node,{attributes:true,attributeFilter:['data-space-id','data-space-changed']});
    window.addEventListener('beforeunload',guard);
    act('close').focus({preventScroll:true});
    paint(initial);
    if(api)sync('GET',accept);
    else accept({cuts:[],version:0});
    return {close};
  }
  return {open};
})();

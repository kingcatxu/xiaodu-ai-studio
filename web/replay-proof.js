// A local review copy. Neither the source rows nor the parent's video URL
// belong to this dialog. Only an explicit, successful Apply publishes edits.
window.ReplayProof=(()=>{
  'use strict';
  const pad=n=>String(n).padStart(2,'0');
  const round=n=>Math.round(n*1000)/1000;
  const stamp=(seconds,srt=false)=>{
    if(!Number.isFinite(seconds)||seconds<0)return '—';
    const ms=Math.round(seconds*1000),hours=Math.floor(ms/3600000);
    return (hours||srt?pad(hours)+':':'')+pad(Math.floor(ms/60000)%60)+':'+pad(Math.floor(ms/1000)%60)+
      (srt?',':'.')+String(ms%1000).padStart(3,'0');
  };
  const seconds=value=>{
    if(typeof value==='number')return Number.isFinite(value)&&value>=0?round(value):NaN;
    if(typeof value!=='string'||!/^(?:\d+(?:[.,]\d{1,3})?|[.,]\d{1,3})$/.test(value.trim()))return NaN;
    return Number(value.trim().replace(',','.'));
  };
  const names=/[\u4e00-\u9fff]{1,3}(?:经理|会计|总监|师傅|老师|医生|主任|律师|女士|先生)|(?:老|小)[张王李陈刘林许赵周吴孙黄郑杨徐何高郭罗马钱]/u;
  function hints(text,actorNames=[]){
    const labels=[];
    if(/[0-9０-９]|[零〇一二两三四五六七八九十百千万亿壹贰叁肆伍陆柒捌玖拾佰仟]+(?:[年月日号秒家个笔元分块万亿成倍次％%点]|千|百)|百分之/u.test(text))labels.push('数字');
    if(names.test(text)||actorNames.some(n=>typeof n==='string'&&n.trim()&&text.includes(n.trim())))labels.push('人名');
    if(/听不清|听不懂|没听清|无法辨认|不确定|未识别|听不明|[?？]{2,}|[□�]/u.test(text))labels.push('听不清');
    return labels;
  }
  function inspect(input,actorNames=[],duration=600){
    const rows=input.map(r=>({start:seconds(r.start),end:seconds(r.end),text:r.text}));
    const issues=rows.map(r=>{
      const errors=[];
      if(!Number.isFinite(r.start)||!Number.isFinite(r.end))errors.push('请填秒数，最多三位小数');
      else if(r.end<=r.start)errors.push('结束要晚于开始');
      else if(r.end>Math.min(round(duration),600))errors.push('超过片长');
      if(!r.text.trim())errors.push('台词为空');
      if(/[\u0000-\u001f\u007f]|-->|https?:\/\/|www\./i.test(r.text))errors.push('每句只写一行台词，去掉链接和时间码');
      return {errors,labels:hints(r.text,actorNames)};
    });
    for(let i=1;i<rows.length;i++){
      if(rows[i].start<rows[i-1].end){
        issues[i-1].errors.push('与下句重叠');
        issues[i].errors.push('与上句重叠');
      }
    }
    return {rows,issues,invalid:issues.findIndex(x=>x.errors.length),size:rows.reduce((n,r)=>n+r.text.length,0)};
  }
  function srt(rows){
    return rows.map((r,i)=>[i+1,stamp(r.start,true)+' --> '+stamp(r.end,true),r.text].join('\r\n')).join('\r\n\r\n')+'\r\n';
  }
  function replacement(rows,search,to){
    if(!search.trim()||search===to)return {count:0,changed:0,rows};
    let count=0,changed=0,size=0;
    for(const r of rows){
      const hits=r.text.split(search).length-1;
      if(hits)changed++;
      count+=hits;size+=r.text.length+hits*(to.length-search.length);
    }
    if(size>6000)throw Error('替换后会超过 6000 字，请缩短替换内容。');
    const next=rows.map(r=>r.text.includes(search)?{...r,text:r.text.split(search).join(to)}:r);
    return {count,changed,rows:next};
  }
  function boundURL(url,parentURL,origin){
    if(!url||url!==parentURL||typeof url!=='string'||!url.startsWith('blob:')||origin==='null')return false;
    try{return new URL(url).origin===origin;}catch{return false;}
  }
  function open({rows,videoURL='',actorNames=[],valid,onApply}){
    if(!valid()||document.querySelector('#replayProof'))return;
    if(!Array.isArray(rows)||!rows.length||rows.length>600||rows.some(r=>typeof r?.text!=='string'))
      throw Error('请放入 1 到 600 句带时间的台词。');
    const parent=document.querySelector('#replayStudio[open]'),host=parent?.querySelector('.rp-file video');
    if(!parent)return;
    if(videoURL&&!boundURL(videoURL,host?.getAttribute('src'),location.origin))
      throw Error('原片已变化，请从当前复拍窗口重新打开校对。');
    const original=rows.map(({start,end,text})=>({start:seconds(start),end:seconds(end),text}));
    const focus=document.activeElement,space=document.documentElement.dataset.spaceId;
    const d=document.createElement('dialog');
    d.id='replayProof';d.setAttribute('aria-labelledby','proofHeading');
    const button=(key,label,props='')=>'<button type="button" data-proof="'+key+'" '+props+'>'+label+'</button>';
    const field=(side,name)=>'<div class="pf-time"><label for="proof'+side+'">'+name+'（秒）</label>'+
      button(side,'取当前','aria-label="把当前时间设为'+name+'"')+
      '<input type="text" inputmode="decimal" id="proof'+side+'" autocomplete="off"></div>';
    d.innerHTML='<header><div><h2 id="proofHeading">逐句校对</h2><small></small></div>'+
      button('undo','撤销','disabled')+button('close','返回','aria-label="返回复拍"')+'</header>'+
      '<div class="pf-main"><section class="pf-editor" aria-label="核对当前句">'+
      '<div class="pf-screen"><video playsinline preload="metadata" aria-label="本机原片"></video></div>'+
      '<div class="pf-transport">'+button('prev','上一句')+button('play','播放这句')+
      button('loop','循环','aria-pressed="false" aria-label="循环重听当前句"')+button('next','下一句')+'</div>'+
      '<div class="pf-range"><input type="range" min="0" step=".001" aria-label="调整原片播放位置"><output></output></div>'+
      '<div class="pf-times">'+field('Start','开始')+field('End','结束')+'</div>'+
      '<div class="pf-caption"><label for="proofLine"></label><small></small></div>'+
      '<textarea id="proofLine" rows="3" spellcheck="false"></textarea><p class="pf-tips" aria-live="polite"></p></section>'+
      '<section class="pf-browser" aria-label="台词列表"><div class="pf-tools"><input type="search" id="proofFind" aria-label="查找台词" placeholder="查找人名、同音字">'+
      button('expand','替换','aria-expanded="false" aria-controls="proofReplace"')+'</div>'+
      '<div id="proofReplace" hidden><input id="proofTo" aria-label="替换成" placeholder="换成什么字，留空则删除">'+button('replace','全部替换')+'</div>'+
      '<div class="pf-filter">'+button('all','全部')+button('review','核对')+button('error','有误')+'</div>'+
      '<div class="pf-list"></div></section></div>'+
      '<footer><span role="status"></span>'+button('srt','下载 SRT')+button('apply','用校对稿')+'</footer>'+
      '<dialog id="proofConfirm" aria-labelledby="proofQuestion"><h3 id="proofQuestion"></h3><p></p><div>'+
      button('stay','取消')+button('confirm','确认')+'</div></dialog>';
    const q=s=>d.querySelector(s),b=k=>q('[data-proof="'+k+'"]');
    const video=q('video'),seek=q('.pf-range input'),list=q('.pf-list'),prompt=q('#proofConfirm');
    const start=q('#proofStart'),end=q('#proofEnd'),line=q('#proofLine'),find=q('#proofFind'),to=q('#proofTo');
    const text=(tag,value)=>{const node=document.createElement(tag);node.textContent=value;return node;};
    const history=[];
    let draft=original,report,index=0,filter='all',disposed=false,busy=false,media=false,loop=false,
      playing=false,ticket=0,frame=0,group='',confirmFn,confirmedFocus;
    const live=()=>!disposed&&d.open&&d.isConnected&&parent.open&&parent.isConnected&&valid()&&space===document.documentElement.dataset.spaceId&&
      !document.body.hasAttribute('data-space-changed')&&(!videoURL||videoURL===host?.getAttribute('src'));
    const active=()=>live()&&!busy&&!prompt.open;
    const dirty=()=>draft.some((r,i)=>r.text!==original[i].text||String(r.start)!==String(original[i].start)||String(r.end)!==String(original[i].end));
    const status=(message,bad=false)=>{
      const node=q('footer span');node.textContent=message;node.classList.toggle('pf-bad',bad);
    };
    const resetStatus=()=>status(dirty()?'修改只在这里，确认后带回复拍。':'只在本机核对，原片不变。');
    function stop(){
      ticket++;playing=false;cancelAnimationFrame(frame);video.pause();
      b('play').textContent='播放这句';b('play').setAttribute('aria-pressed','false');
    }
    function position(time){
      seek.value=String(time);q('output').textContent=stamp(time);
      seek.setAttribute('aria-valuetext',stamp(time));
    }
    function jump(time){
      if(!media||!Number.isFinite(time))return;
      const t=Math.max(0,Math.min(time,video.duration));
      position(t);video.currentTime=t;
    }
    function play(){
      if(!active()||!media)return;
      stop();
      const {start:a,end:z}=report.rows[index];
      if(!Number.isFinite(a)||!Number.isFinite(z)||z<=a||z>round(video.duration)){
        status('先核对这一句的开始和结束时间。',true);return;
      }
      playing=true;
      const id=ticket;
      const failed=()=>{if(live()&&ticket===id){stop();status('没能播放，请换一条本机原片。',true);}};
      b('play').textContent='暂停';b('play').setAttribute('aria-pressed','true');
      jump(a);video.play().catch(failed);
      const tick=()=>{
        if(ticket!==id)return;
        if(!active()||document.hidden){stop();return;}
        const t=video.currentTime;
        if(!video.seeking&&(video.ended||t>=z)){
          if(!loop){stop();jump(z);return;}
          jump(a);
          if(video.paused)video.play().catch(failed);
        }else position(t);
        frame=requestAnimationFrame(tick);
      };
      frame=requestAnimationFrame(tick);
    }
    function paintList(reveal=false){
      const scroll=list.scrollTop,query=find.value,items=document.createDocumentFragment();
      let current=null,matches=0;
      for(const [i,r] of report.rows.entries()){
        const {errors,labels}=report.issues[i];
        if(filter==='review'&&!labels.length||filter==='error'&&!errors.length||query&&!r.text.includes(query))continue;
        const item=document.createElement('button');item.type='button';item.dataset.sentence=String(i);
        item.setAttribute('aria-current',String(i===index));
        const head=document.createElement('span');
        head.append(text('b',String(i+1).padStart(2,'0')+' · '+stamp(r.start)));
        if(errors.length||labels.length)head.append(text('small',errors.length?'需修正':labels.join(' · ')));
        if(errors.length)item.className='pf-issue';
        const body=text('span',r.text||'（空）');
        if(query){
          const at=r.text.indexOf(query);
          body.replaceChildren(r.text.slice(0,at),text('mark',query),r.text.slice(at+query.length));
        }
        item.append(head,body);items.append(item);
        if(i===index)current=item;
        matches+=query?r.text.split(query).length-1:0;
      }
      if(!items.childNodes.length)items.append(text('p','没找到这类台词，试试换个词或选「全部」。'));
      list.replaceChildren(items);list.scrollTop=scroll;
      if(reveal&&current){
        const a=list.getBoundingClientRect(),r=current.getBoundingClientRect();
        if(r.top<a.top||r.bottom>a.bottom)list.scrollTop+=r.top-a.top;
      }
      b('replace').textContent='全部替换'+(matches?' '+matches+' 处':'');
      b('replace').disabled=!matches||!query.trim()||query===to.value;
      for(const k of ['all','review','error'])b(k).setAttribute('aria-pressed',String(k===filter));
    }
    function paint(reveal=false){
      report=inspect(draft,actorNames,media?video.duration:600);
      const {labels,errors}=report.issues[index],n=draft.length;
      q('header small').textContent=n+' 句 · '+report.size+' 字';
      b('all').textContent='全部 '+n;
      b('review').textContent='核对 '+report.issues.filter(x=>x.labels.length).length;
      b('error').textContent='有误 '+report.issues.filter(x=>x.errors.length).length;
      b('prev').disabled=index===0;b('next').disabled=index===n-1;
      b('undo').disabled=!history.length;
      for(const key of ['play','loop','Start','End'])b(key).disabled=!media;
      seek.disabled=!media;
      q('.pf-caption label').textContent='第 '+(index+1)+' 句';
      q('.pf-caption small').textContent=draft[index].text.length+' 字';
      const tips=q('.pf-tips');
      tips.classList.toggle('pf-bad',!!errors.length);
      tips.textContent=errors.length?errors.join('，'):labels.length?'请核对'+labels.join('、')+'。':'';
      paintList(reveal);
    }
    function select(i,listen=false){
      if(i<0||i>=draft.length||busy)return;
      stop();index=i;group='';
      const r=draft[i];
      line.value=r.text;
      start.value=Number.isNaN(r.start)?'':String(r.start);
      end.value=Number.isNaN(r.end)?'':String(r.end);
      paint(true);resetStatus();
      if(listen&&media)play();else jump(report.rows[i].start);
    }
    function remember(key=''){
      if(!key||key!==group){
        history.push({draft,index});
        if(history.length>40)history.shift();
      }
      group=key;
    }
    function edit(key,field){
      if(!active())return;
      stop();remember(key);
      draft=draft.map((r,i)=>i===index?{...r,[key]:field.value}:r);
      paint();resetStatus();
    }
    for(const [field,key] of [[line,'text'],[start,'start'],[end,'end']]){
      field.oninput=()=>edit(key,field);
      field.onblur=()=>{group='';};
    }
    function ask(title,detail,action,fn){
      if(!active())return;
      stop();confirmFn=fn;confirmedFocus=document.activeElement;
      q('#proofQuestion').textContent=title;q('#proofConfirm p').textContent=detail;
      b('confirm').textContent=action;prompt.showModal();b('stay').focus({preventScroll:true});
    }
    function dismiss(accept){
      if(!prompt.open)return;
      prompt.close();
      const fn=confirmFn;confirmFn=null;
      if(confirmedFocus?.isConnected)confirmedFocus.focus({preventScroll:true});
      if(accept&&active())fn?.();
    }
    b('confirm').onclick=()=>dismiss(true);b('stay').onclick=()=>dismiss(false);
    prompt.oncancel=e=>{e.preventDefault();e.stopPropagation();dismiss(false);};
    function exit(){
      if(!active())return;
      if(!dirty())return close();
      ask('放弃这次校对吗？','未确认的改字和时间调整不会带回复拍。','放弃修改',close);
    }
    function close(){
      if(disposed)return;
      const restore=live();
      disposed=true;watch.disconnect();stop();
      window.removeEventListener('beforeunload',warn);
      document.removeEventListener('visibilitychange',visibility);
      video.removeAttribute('src');video.load();
      if(prompt.open)prompt.close();
      if(d.open)d.close();d.remove();
      if(restore&&focus?.isConnected)focus.focus({preventScroll:true});
    }
    function warn(e){if(live()&&dirty()){e.preventDefault();e.returnValue='';}}
    function visibility(){if(document.hidden)stop();}
    function validate(){
      stop();paint();
      if(report.invalid>=0){
        filter='all';find.value='';select(report.invalid);
        const target=report.issues[index].errors.some(e=>/台词/.test(e))?line:start;
        target.focus();status('先修正第 '+(index+1)+' 句。',true);return false;
      }
      if(report.size>6000){status('超过 6000 字，请分集校对。',true);return false;}
      return true;
    }
    b('apply').onclick=async()=>{
      if(!active()||!validate())return;
      busy=true;q('.pf-main').inert=true;
      for(const k of ['apply','srt','close','undo'])b(k).disabled=true;
      try{
        const ok=await onApply(report.rows.map(r=>({...r})));
        if(ok!==false||!live())close();
        else status('还没应用，修改保留在这里。');
      }catch(e){if(live())status(e.message||'没有应用成功，请重试。',true);}
      finally{
        busy=false;
        if(live()){
          q('.pf-main').inert=false;
          for(const k of ['apply','srt','close'])b(k).disabled=false;
          b('undo').disabled=!history.length;
        }
      }
    };
    b('srt').onclick=()=>{
      if(!active()||!validate())return;
      const link=document.createElement('a');
      const url=URL.createObjectURL(new Blob(['\ufeff',srt(report.rows)],{type:'application/x-subrip;charset=utf-8'}));
      link.href=url;link.download='校对字幕.srt';
      d.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
      status('已导出到本机。点「用校对稿」才会带回复拍。');
    };
    b('undo').onclick=()=>{
      if(!active()||!history.length)return;
      const snapshot=history.pop();draft=snapshot.draft;
      filter='all';find.value='';select(snapshot.index);status('已撤销上一次修改。');
    };
    b('expand').onclick=()=>{
      const panel=q('#proofReplace');panel.hidden=!panel.hidden;
      b('expand').setAttribute('aria-expanded',String(!panel.hidden));
      if(!panel.hidden){filter='all';paintList();(find.value?to:find).focus();}
    };
    b('replace').onclick=()=>{
      if(!active())return;
      let change;
      try{change=replacement(draft,find.value,to.value);}
      catch(e){status(e.message,true);return;}
      if(!change.count)return;
      ask('更改 '+change.changed+' 句里的 '+change.count+' 处？',
        (to.value?'把“'+find.value+'”换成“'+to.value+'”。':'删除全部“'+find.value+'”。')+'确认后可以撤销。','确认替换',()=>{
          remember();draft=change.rows;find.value='';filter='all';select(index);
          status('已修改 '+change.count+' 处，可点「撤销」恢复。');
        });
    };
    find.oninput=()=>{filter='all';list.scrollTop=0;paintList();};
    to.oninput=()=>paintList();
    for(const key of ['all','review','error'])b(key).onclick=()=>{
      filter=key;list.scrollTop=0;
      if(key!=='all'){q('#proofReplace').hidden=true;b('expand').setAttribute('aria-expanded','false');}
      paintList();
    };
    list.onclick=e=>{
      const item=e.target.closest('[data-sentence]');if(!item||!active())return;
      select(Number(item.dataset.sentence),true);
      list.querySelector('[aria-current=true]')?.focus({preventScroll:true});
      if(q('.pf-main').scrollTop>0)q('.pf-main').scrollTop=0;
    };
    b('prev').onclick=()=>select(index-1,true);
    b('next').onclick=()=>select(index+1,true);
    b('play').onclick=()=>playing?stop():play();
    b('loop').onclick=()=>{
      loop=!loop;b('loop').setAttribute('aria-pressed',String(loop));
      if(loop&&!playing)play();
    };
    for(const [side,field] of [['Start',start],['End',end]])b(side).onclick=()=>{
      if(!media||!active())return;
      field.value=String(round(video.currentTime));edit(side.toLowerCase(),field);
    };
    seek.oninput=()=>{stop();jump(Number(seek.value));};
    b('close').onclick=exit;
    d.oncancel=e=>{e.preventDefault();if(e.target===d)exit();};
    d.onclose=e=>{if(e.target===d)close();};
    d.addEventListener('keydown',e=>{
      if(e.isComposing||!active())return;
      if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();b('apply').click();}
    });
    const watch=new MutationObserver(()=>{if(!live())close();});
    document.body.append(d);d.showModal();b('close').focus({preventScroll:true});
    window.addEventListener('beforeunload',warn);
    document.addEventListener('visibilitychange',visibility);
    for(const node of [document.documentElement,document.body])watch.observe(node,{attributes:true,attributeFilter:['data-space-id','data-space-changed'],childList:true});
    watch.observe(parent,{attributes:true,attributeFilter:['open']});
    if(host)watch.observe(host,{attributes:true,attributeFilter:['src']});
    const blind=()=>{
      media=false;stop();d.classList.add('pf-text-only');paint();
    };
    if(videoURL){
      host.pause();
      video.onloadedmetadata=()=>{
        if(!live())return;
        if(!Number.isFinite(video.duration)||video.duration<=0){blind();return;}
        media=true;seek.max=String(video.duration);paint();jump(report.rows[index].start);
      };
      video.onerror=()=>{
        if(!live())return;
        blind();status('暂时不能播放，可继续校字和时间。',true);
      };
      video.src=videoURL;
    }else d.classList.add('pf-text-only');
    select(0);
    return {close};
  }
  return {open,inspect,stamp,srt,replacement,boundURL};
})();

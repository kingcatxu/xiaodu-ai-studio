// The timer is a local reading estimate. It never measures audience response.
window.OpeningStudio=(()=>{
  'use strict';
  let memory;
  const letters=['原','A','B','C'],formats=['口播','短剧','图文'];
  const sample={title:'最后一碗面',format:'短剧',text:'店主：小林，该打烊了，怎么又下了一碗面？\n小林：师傅，还有个人没吃上呢。\n店主：店里哪儿还有人啊？\n小林：你瞧，门口那个穿雨衣的，帮咱们送了整晚的面。\n店主：快，让他进来。再给他卧个蛋。'};
  const empty=()=>({angle:'自己写',title:'',opening:'',visual:'',reason:''});
  const edited=c=>c.items.some(i=>i.opening||i.title||i.visual||i.reason);
  const dirty=m=>Boolean(m&&(m.data.text||m.data.sourceTitle||m.data.audience||edited(m.data))&&JSON.stringify(m.data)!==m.saved);
  function load(space,source={},record){
    const copy=record&&record.current!==record.revision;
    const data=record?.content||{mode:'openings',text:source.text||'',sourceTitle:(source.title||'').slice(0,80),
      format:source.format||window.OpeningTools.infer(source.text||''),audience:'',selected:0,items:[empty(),empty(),empty()]};
    return {space,data,record:copy?null:record,copy:copy?record.title.slice(0,68)+' · 旧版':'',saved:record&&!copy?JSON.stringify(data):'',pending:null};
  }
  function timing(text,format,speed=1){
    const rows=format==='短剧'?text.split(/[\r\n\u2028\u2029]+/u).map(line=>line.replace(/^\s*[^：:\n]{1,20}[：:]\s*/,'')).join('\n'):text;
    let elapsed=0,pause=false;
    const out=[];
    for(const ch of rows){
      if(/[\p{L}\p{N}]/u.test(ch)){elapsed+=1/4.6;pause=false;}
      else if(/[，。！？、；,!?…\n]/u.test(ch)){if(!pause)elapsed+=.18;pause=true;}
      out.push({ch,at:elapsed/speed});
    }
    return out;
  }
  function readAt(plan,seconds){
    let end=0;while(end<plan.length&&plan[end].at<=seconds)end++;
    return [plan.slice(0,end).map(s=>s.ch).join(''),plan.slice(end).map(s=>s.ch).join('')];
  }
  async function open(ctx){
    if(document.getElementById('openingStudio'))throw Error('开头对比已在下层打开，关闭当前窗口就能回去。');
    const {esc,icon,space,api,ask,ready,valid}=ctx,T=window.OpeningTools;
    const desk=document.activeElement?.closest?.('#reworkDesk[open]');
    if(!T)throw Error('开头工具还没加载好，请刷新页面。');
    if(memory?.space!==space)memory=null;
    if(ctx.restore||ctx.seed){
      if(dirty(memory)&&!await ask('打开这份稿？','会替换开头对比中尚未保存的内容。要先保存，请点取消。','打开'))return;
      if(!valid())return;
      memory=load(space,ctx.seed,ctx.restore);
    }
    let m=memory??=load(space,{text:ctx.home}),c=m.data;
    let view=edited(c)?'edit':'write',busy=false,sources=[],pos=0,speed=1,t=3,raf=0,plans=[],lastSources='';
    const d=document.createElement('dialog');d.id='openingStudio';d.setAttribute('aria-labelledby','opH');
    document.body.appendChild(d);
    const q=s=>d.querySelector(s),all=s=>[...d.querySelectorAll(s)];
    const live=()=>valid()&&d.open&&memory===m;
    const requireLive=()=>{if(!live())throw Error('空间已切换，请重新打开。');};
    const btn=(a,label,img='',attrs='')=>'<button type="button" data-op="'+a+'" '+attrs+'>'+(img?icon(img):'')+label+'</button>';
    const main=(a,label,img)=>btn(a,label,img,'class="op-main"');
    const index=i=>'data-id="'+i+'"';
    const say=(s='',bad=false)=>{
      if(!live())return;
      const n=q('#opNotice');if(!n)return;n.hidden=!s;n.textContent=s;n.classList.toggle('op-error',bad);
    };
    const guard=e=>{if(busy||dirty(m)){e.preventDefault();e.returnValue='';}};
    function stop(){
      if(raf)cancelAnimationFrame(raf);raf=0;
      const el=q('[data-op=play]');
      if(el)el.innerHTML=icon('play')+(t>=3?'重播':'播放');
    }
    function close(){
      stop();watch.disconnect();window.removeEventListener('beforeunload',guard);
      d.close();d.remove();
    }
    const watch=new MutationObserver(()=>{if(!valid()){if(memory===m)memory=null;close();}});
    watch.observe(document.body,{attributes:true,attributeFilter:['data-space-changed']});
    watch.observe(document.documentElement,{attributes:true,attributeFilter:['data-space-id']});
    async function run(label,fn){
      if(busy||!live())return;
      busy=true;stop();
      const main=q('.op-inner'),active=document.activeElement,spinner=q('#opWait');
      main.inert=true;spinner.textContent=label;spinner.hidden=false;
      try{await fn();}
      finally{
        busy=false;main.inert=false;spinner.hidden=true;
        if(live()&&d.contains(active))active.focus({preventScroll:true});
      }
    }
    const parts=()=>T.split(c.text,c.format);
    const original=()=>({title:c.sourceTitle,opening:parts().opening,angle:'原开头',visual:'',reason:''});
    const row=i=>i===0?original():c.items[i-1];
    const limit=()=>({'口播':120,'图文':180,'短剧':300})[c.format];
    function full(){
      const r=row(c.selected),text=T.merge(parts(),r.opening);
      if(T.hasLink(text))throw Error('请把分享链接换成正文，再继续。');
      return {text,title:r.title.trim()||c.sourceTitle.trim(),format:c.format};
    }
    function status(){
      const n=q('#opState');if(!n)return;
      n.textContent=m.record?(dirty(m)?'有改动':'已保存')+' · '+m.record.title:m.copy?'旧版副本 · 未保存':'暂存在本页';
      n.title=n.textContent;
    }
    function intro(){
      return '<div class="op-grid"><section class="op-sheet"><div class="op-line"><h2>原稿</h2>'+btn('sources','选已有稿','folder')+btn('sample','试个例子')+'</div>'+
        '<label>原题<input id="opTitle" maxlength="80" placeholder="可以先不填" value="'+esc(c.sourceTitle)+'"></label>'+
        '<div class="op-line"><strong>正文</strong><span id="opMeter"></span></div>'+
        '<textarea id="opText" rows="9" aria-label="正文" placeholder="把要讲的事贴进来。短剧请每行写一句，前面带上角色名和冒号。">'+esc(c.text)+'</textarea>'+
        '<div class="op-line op-formats"><b>形式</b>'+formats.map((f,i)=>btn('format',f,'',index(i)+' aria-pressed="'+(f===c.format)+'"')).join('')+'</div>'+
        '<label>说给谁听<input id="opAudience" maxlength="100" placeholder="比如，第一次开小店的人" value="'+esc(c.audience)+'"></label></section>'+
        '<section class="op-lead"><div id="opReading"></div><div class="op-choose"><h2>想换个讲法？</h2><p>只动标题和开头。后面怎么讲，照你的原稿来。</p>'+
        '<div class="op-flex">'+main('ai','AI 写三个开头','spark')+btn('manual','我自己改','edit')+'</div>'+
        '<small>确认后调用一次文案模型，按量计费。手动改稿和试读免费。</small></div></section></div>';
    }
    function read(){
      q('#opMeter').textContent=c.text.length+' / 6000';
      try{
        if(T.hasLink(c.text))throw Error('只有链接读不到视频内容。请把链接换成正文或字幕。');
        const p=parts(),info=T.stats(p.opening,c.format);
        q('#opReading').innerHTML='<small>原开头 · '+info.chars+' 字 · 约 '+info.seconds+' 秒</small><blockquote>'+esc(p.opening)+'</blockquote>'+
          info.tips.map(t=>'<p>'+esc(t)+'</p>').join('')+
          (p.rest?'<div class="op-tail"><b>接下来</b>'+esc(p.rest.slice(0,100))+(p.rest.length>100?'…':'')+'</div>':'<p>目前只有开头，补上后文更好判断能不能接上。</p>');
      }catch(e){
        q('#opReading').innerHTML='<small>前三秒</small><h2>'+(c.text.trim()?'再看一眼原稿':'观众先听到哪句话？')+'</h2><p>'+
          esc(c.text.trim()?e.message:'贴稿后，这里会显示开头有多长，哪句寒暄可以省。短剧取前两句对白，口播和图文取第一句。')+'</p>';
      }
    }
    function chips(){
      const b=Array.from({length:4},(_,i)=>{
        const item=row(i),stat=T.stats(item.opening,c.format);
        return btn('pick','<b>'+letters[i]+'</b><span><strong>'+esc(item.angle)+'</strong><small>'+
          (stat.chars?stat.chars+' 字 · 约 '+stat.seconds+' 秒':'待填写')+'</small></span>','',index(i)+' aria-pressed="'+(i===c.selected)+'"');
      });
      return '<div class="op-chips">'+b.join('')+'</div>';
    }
    function edit(){
      const i=c.selected,r=row(i),p=parts(),ro=i?'':' readonly',tail=esc(p.rest);
      return chips()+'<div class="op-grid"><section class="op-sheet"><div class="op-line"><h2>'+esc(r.angle)+'</h2>'+
        (i?btn('reset','用原开头','undo'):btn('manual','改成 A 版','edit'))+'</div>'+
        (r.reason?'<p>'+esc(r.reason)+'</p>':'')+
        '<label>标题<input id="opName" maxlength="80" value="'+esc(r.title)+'" placeholder="留空沿用原题"'+ro+'></label>'+
        '<label>'+(c.format==='短剧'?'两句对白 · '+esc(p.roles.join(' → ')):'第一句')+
        '<textarea id="opHead" rows="4" placeholder="直接填新的开头"'+ro+'>'+esc(r.opening)+'</textarea></label>'+
        '<div class="op-line" id="opLength"></div>'+
        (i?'<label>开场画面<textarea id="opVisual" rows="2" maxlength="200" placeholder="第一眼，想让观众看见什么？">'+esc(r.visual)+'</textarea></label><small>画面说明留在草稿和对比单里，不会当台词念出来。</small>':
          '<p>这里保留原稿。选 A、B、C 任意一版就可以动笔。</p>')+'</section>'+
        '<section class="op-lead op-page"><div class="op-line"><h2>连着读一遍</h2>'+btn('copy','复制全文','copy')+'</div>'+
        '<h3 id="opPageTitle"></h3><div class="op-script"><mark id="opMark"></mark><span id="opFollowing">'+tail+'</span></div><div id="opTips"></div></section></div>';
    }
    function sync(){
      const r=row(c.selected),p=parts(),s=T.stats(r.opening,c.format),h=q('#opHead');
      q('#opLength').textContent=s.chars+' 字 · 约 '+s.seconds+' 秒'+(c.selected?'　'+r.opening.length+' / '+limit():'');
      q('.op-chips [aria-pressed=true] small').textContent=s.chars?s.chars+' 字 · 约 '+s.seconds+' 秒':'待填写';
      q('#opPageTitle').textContent=r.title||c.sourceTitle||'未定标题';
      let problem='',value='';
      try{value=full().text;}
      catch(e){problem=e.message;}
      h.setAttribute('aria-invalid',String(!!problem));
      q('#opMark').textContent=problem?r.opening:value.slice(0,value.length-p.rest.length);
      const notes=q('#opTips');notes.classList.toggle('op-error',!!problem);
      notes.textContent=problem||s.tips.join(' ');
    }
    function compare(){
      const cards=Array.from({length:4},(_,i)=>{
        const r=row(i);
        let error='';
        try{T.merge(parts(),r.opening);}catch(e){error=e.message;}
        return '<article class="op-trial" data-selected="'+(i===c.selected)+'"><div class="op-line"><b>'+letters[i]+'</b><strong>'+esc(r.angle)+'</strong>'+
          btn('pick',r.opening?'看这版':'写这版','',index(i))+'</div>'+
          '<h3>'+esc(r.title||c.sourceTitle||'未定标题')+'</h3>'+
          '<div class="op-words"><mark></mark><span></span></div><small>'+esc(error||r.visual||'只展示开头，后文保持原样。')+'</small></article>';
      });
      return '<div class="op-time"><div class="op-line">'+btn('play','重播','play')+
        '<input id="opTime" type="range" min="0" max="3" step=".01" value="3" aria-label="前三秒进度"><output id="opTick"></output>'+
        '<select aria-label="试读速度" id="opRate">'+[0.85,1,1.15,1.3].map(v=>'<option value="'+v+'"'+(speed===v?' selected':'')+'>'+v+' 倍</option>').join('')+'</select></div>'+
        '<small>亮色是预计能读到的字。按每秒约 4.6 字加标点停顿估算，省略角色名。无声预览，不代表实际播放数据。</small></div>'+
        '<div class="op-cards">'+cards.join('')+'</div>';
    }
    function tick(){
      q('#opTime').value=t;
      q('#opTick').textContent=t.toFixed(2)+' 秒';
      all('.op-words').forEach((n,i)=>{
        const [front,after]=readAt(plans[i],t);
        n.firstChild.textContent=front;n.lastChild.textContent=after||(!plans[i].length?'还没写':'');
      });
    }
    function retime(){
      plans=Array.from({length:4},(_,i)=>timing(row(i).opening,c.format,speed));
      tick();
    }
    function play(){
      if(raf)return stop();
      if(t>=3)t=0;
      const start=performance.now()-t*1000;
      q('[data-op=play]').innerHTML=icon('pause')+'暂停';
      function step(now){
        if(!live()||view!=='compare')return stop();
        t=Math.max(0,Math.min(3,(now-start)/1000));tick();
        if(t===3)stop();else raf=requestAnimationFrame(step);
      }
      raf=requestAnimationFrame(step);
    }
    function picker(){
      return '<div class="op-line"><h2>选已有稿</h2>'+btn('back','返回')+'</div>'+
        '<input type="search" id="opSearch" aria-label="搜索标题或正文" placeholder="搜索剧本或图文">'+
        '<small>'+esc(lastSources)+'</small><div id="opList"></div><div class="op-flex" id="opNav"></div>';
    }
    function filter(){
      const word=q('#opSearch').value.trim().toLowerCase().normalize('NFKC');
      const rows=sources.map((s,i)=>({...s,i})).filter(s=>[s.title,s.text].join(' ').toLowerCase().normalize('NFKC').includes(word));
      q('#opList').innerHTML=rows.slice(pos,pos+10).map(s=>btn('source','<span><strong>'+esc(s.title||'无标题')+
        '</strong><small>'+esc(s.text.slice(0,110))+'</small></span>','',index(s.i))).join('')||'<p>没有找到可用稿件。</p>';
      q('#opNav').innerHTML=rows.length>10?btn('prev','上一页','',pos?'':'disabled')+btn('next','下一页','',pos+10<rows.length?'':'disabled'):'';
    }
    function frame(next,focus){
      stop();view=next;d.dataset.page=next;
      const tabs=[['write','原稿'],['edit','改开头'],['compare','比前三秒']];
      d.innerHTML='<div class="op-inner"><header><h1 id="opH" tabindex="-1">'+icon('spark')+'开头对比</h1>'+
        '<nav>'+tabs.map(([k,s])=>btn(k,s,'','aria-pressed="'+(k===view)+'"')).join('')+'</nav>'+
        btn('close','','close','aria-label="收起开头对比" title="收起"')+'</header>'+
        '<div id="opSave" hidden></div><div id="opNotice" role="status" hidden></div><main>'+
        (view==='write'?intro():view==='edit'?edit():view==='compare'?compare():picker())+
        '</main><footer><small id="opState"></small>'+btn('save','存草稿','folder')+
        (view==='write'?btn(edited(c)?'edit':'manual',edited(c)?'继续改稿':'手动对比','forward')+main('ai','AI 写三版','spark'):view==='sources'?btn('back','返回原稿'):
          btn('export','下载对比单','download')+(view==='edit'?main('use',c.format==='图文'?'排成图文':'用这版分镜',c.format==='图文'?'image':'slate'):main('edit','回去编辑','edit')))+
          '</footer></div><div role="status" id="opWait" hidden></div>';
      if(view==='write')read();
      if(view==='edit')sync();
      if(view==='compare'){t=3;retime();}
      if(view==='sources')filter();
      status();(q(focus||'#opH')||q('#opH')).focus({preventScroll:true});
    }
    function saveBar(){
      stop();
      if(!c.text.trim()||c.text.length>6000)throw Error('原稿至少要有一句话，最多 6000 字。');
      if(c.items.some(i=>i.opening.length>300))throw Error('每版开头暂存上限 300 字，请先缩短。');
      const title=m.record?.title||m.copy||c.sourceTitle||c.text.trim().split(/\r?\n/)[0].slice(0,32);
      const box=q('#opSave');box.hidden=false;
      box.innerHTML='<label>草稿名<input id="opSaveTitle" value="'+esc(title)+'" maxlength="80"></label>'+
        '<small>原稿和三版开头一起保存到当前空间，保留最近五版。</small><div class="op-flex">'+btn('dismiss','取消')+
        (m.record?btn('fork','另存一份'):'')+main('sync',m.record?'更新草稿':'确认保存','check')+'</div>';
      q('#opSaveTitle').focus();q('#opSaveTitle').select();
    }
    async function syncDraft(copy){
      const title=q('#opSaveTitle')?.value.trim();
      if(!title)throw Error('请给草稿起个名字。');
      const body={title,content:c},record=!copy&&m.record,stamp=JSON.stringify(body);
      if(record)body.expected_revision=record.revision;
      else{
        if(m.pending?.stamp!==stamp)m.pending={stamp,id:ctx.newDesk()};
        body.request_id=m.pending.id;
      }
      return run('正在保存…',async()=>{
        try{
          const r=await api('/desks'+(record?'/'+record.id:''),{method:record?'PATCH':'POST',data:body,signal:window.AbortSignal?.timeout?.(22000)});
          requireLive();m.record=r;m.copy='';m.pending=null;m.saved=JSON.stringify(c);
          q('#opSave').hidden=true;status();say('已保存，下次从首页「我的草稿」打开。');
        }catch(e){
          if(record&&[409,410,404].includes(e.status)&&live()){
            q('[data-op=sync]').disabled=true;throw Error('别处修改或删除了这份稿。你的文字还在，可以另存一份。');
          }
          throw e;
        }
      });
    }
    function prepare(){
      const p=parts();
      if(T.hasLink(c.text))throw Error('请去掉链接，贴上正文或字幕。');
      return p;
    }
    function manual(i){
      const p=prepare();
      if(i&&!c.items[i-1].opening&&!c.items[i-1].title){
        c.items[i-1]={...c.items[i-1],opening:p.opening.length<=limit()?p.opening:'',title:c.sourceTitle};
      }
      c.selected=i;frame('edit');
    }
    async function ai(){
      const p=T.validate(c.text,c.format);
      if(!ready())throw Error('文案模型还没有设置好，可以先自己改。');
      const body={title:c.sourceTitle,format:c.format,text:c.text,audience:c.audience};
      if(!await ask('写三个不同的开头？','将把原稿交给当前空间的文案模型，调用一次，按量计费。'+
          (edited(c)?'会替换 A、B、C 三版，请先存好要保留的内容。':'原稿和后文会保留。'),'确认写三版'))return;
      requireLive();
      await run('正在写三版开头，请稍候…',async()=>{
        const result=await api('/openings',{method:'POST',data:body,signal:window.AbortSignal?.timeout?.(120000)});
        requireLive();
        if(!Array.isArray(result?.items)||result.items.length!==3)throw Error('这次没有收到完整的三版稿，请保留原文。');
        for(const r of result.items)T.merge(p,r.opening);
        c.items=result.items;c.selected=1;frame('edit');say('三版都写好了。点 A、B、C 切换，核对事实和数字后再用。');
      });
    }
    function download(){
      const out=['原稿与开头对比单',c.sourceTitle,c.format,c.text];
      for(const [i,r] of c.items.entries()){
        if(!r.opening&&!r.title&&!r.visual)continue;
        const stats=T.stats(r.opening,c.format);
        out.push('','—— '+letters[i+1]+' · '+r.angle+' ——',r.title||c.sourceTitle,r.opening,
          '开头约 '+stats.seconds+' 秒',r.visual?'建议画面　'+r.visual:'',r.reason);
        try{out.push('','合并稿',T.merge(parts(),r.opening));}catch{out.push('格式待修改，尚未合并。');}
      }
      const blob=new Blob(['\ufeff',out.join('\r\n')],{type:'text/plain;charset=utf-8'});
      const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='开头对比单.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
    }
    async function replace(source){
      if(!source)return;
      if((edited(c)||c.text.trim())&&!await ask('换一份原稿？','当前页原稿和三版开头会被替换，已经保存的草稿保持不变。','换稿'))return;
      requireLive();memory=m=load(space,source);c=m.data;frame('write');
    }
    async function act(k,id){
      if(!live())return close();
      if(busy)return;
      say();
      if(k==='close')return close();
      if(k==='save')return saveBar();
      if(k==='dismiss'){q('#opSave').hidden=true;return q('[data-op=save]').focus();}
      if(k==='sync'||k==='fork')return syncDraft(k==='fork');
      if(k==='sources')return run('正在读取作品…',async()=>{
        const data=await api('/posts',{signal:window.AbortSignal?.timeout?.(12000)}).catch(()=>null);
        requireLive();pos=0;
        lastSources=data?'只会带入文字，原作品保持不变。':'暂时没能读到图文，下面只有剧本。';
        sources=[...(ctx.home?[{title:'首页输入框',text:ctx.home}]:[]),...ctx.scripts,...(data?.items||[]).filter(r=>!r.deleted_at).map(r=>({
          title:r.title,format:'图文',text:r.pages.map((p,i)=>[i===0&&p.title===r.title?'':p.title,p.body].filter(Boolean).join('\n')).filter(Boolean).join('\n\n')||r.caption
        }))].filter(r=>r.text?.trim());
        frame('sources','#opSearch');
      });
      if(k==='prev'||k==='next'){pos+=k==='next'?10:-10;filter();q('main').scrollTop=0;return;}
      if(k==='source'||k==='sample')return replace(k==='sample'?sample:sources[id]);
      if(k==='write'||k==='back')return frame('write');
      if(k==='format'){
        if(formats[id]!==c.format&&edited(c)){
          if(!await ask('换一种形式？','原稿保留。重新选形式会清空当前页的三版开头。','换形式'))return;
          requireLive();c.items=[empty(),empty(),empty()];c.selected=0;
        }
        m.empty=false;c.format=formats[id];frame('write','[data-op=format][aria-pressed=true]');return;
      }
      if(k==='ai')return ai();
      if(k==='manual'||k==='pick')return manual(k==='manual'?1:id);
      if(k==='reset'&&c.selected){
        if(!await ask('重新写这一版？','这版的标题和开头会换回原稿，画面建议会清空。','重新写'))return;
        requireLive();c.items[c.selected-1]=empty();manual(c.selected);return;
      }
      if(k==='edit'||k==='compare'){
        prepare();
        if(k==='edit'&&!edited(c))return manual(1);
        return frame(k);
      }
      if(k==='copy'){const r=full();await navigator.clipboard.writeText([r.title,r.text].filter(Boolean).join('\n\n'));return say('已复制标题和完整正文。');}
      if(k==='play')return play();
      if(k==='export')return download();
      if(k==='use'){
        const r=full();
        if(!r.title)throw Error('先填写标题，再继续。');
        stop();
        if(r.format!=='图文'&&desk?.open&&desk.useOpening){
          if(await desk.useOpening(r)&&live())close();
          return;
        }
        return ctx.carry(r);
      }
    }
    function input(el){
      if(busy||!live())return;
      if(el.id==='opTime'){t=Number(el.value);stop();tick();return;}
      if(el.id==='opRate'){speed=Number(el.value);retime();return;}
      if(el.id==='opSearch'){pos=0;filter();return;}
      say();
      if(el.id==='opText')c.text=el.value;
      if(el.id==='opTitle')c.sourceTitle=el.value;
      if(el.id==='opAudience')c.audience=el.value;
      if(el.id==='opText'){
        if(!edited(c)&&!c.text.trim()&&c.format!=='图文')m.empty=true;
        if(!edited(c)&&m.empty&&c.text.trim()){
          m.empty=false;c.format=T.infer(c.text);
          all('[data-op=format]').forEach((b,i)=>b.setAttribute('aria-pressed',String(formats[i]===c.format)));
        }
        read();
        if(edited(c))say('正文改过了。请再核对三版开头能否接上后文。');
      }
      if(view==='edit'&&c.selected){
        const r=c.items[c.selected-1];
        if(el.id==='opHead')r.opening=el.value;
        if(el.id==='opName')r.title=el.value;
        if(el.id==='opVisual')r.visual=el.value;
        sync();
      }
      status();
    }
    const fail=e=>{
      const message=e.name==='TimeoutError'?'暂时没收到回复，请先核对草稿和用量。':e.message;
      if(live())say(message,true);else if(valid())ctx.fail(message);
    };
    d.addEventListener('click',e=>{
      e.stopPropagation();const b=e.target.closest('[data-op]');
      if(!b||b.disabled||busy)return;
      void act(b.dataset.op,Number(b.dataset.id)).catch(fail);
    });
    d.addEventListener('input',e=>{e.stopPropagation();if(!e.isComposing)input(e.target);});
    d.addEventListener('compositionend',e=>input(e.target));
    const escape=()=>{if(!busy){if(!q('#opSave').hidden){q('#opSave').hidden=true;return;}
      if(view==='sources')return frame('write');close();}};
    d.addEventListener('keydown',e=>{
      e.stopPropagation();if(e.isComposing||e.keyCode===229)return;
      if(e.key==='Escape'){e.preventDefault();if(!e.repeat)escape();}
      if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='s'){e.preventDefault();if(!busy&&!e.repeat)void act('save').catch(fail);}
      if(e.key==='Enter'&&e.target.id==='opSaveTitle'){e.preventDefault();q('[data-op=sync]')?.click();}
    });
    d.addEventListener('cancel',e=>{e.preventDefault();escape();});
    window.addEventListener('beforeunload',guard);
    m.empty=!c.text.trim()&&c.format==='口播';
    d.showModal();
    try{if(view!=='write')prepare();}catch{view='write';}
    frame(view);
  }
  return {open,readAt,timing};
})();

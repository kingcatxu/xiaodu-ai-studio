// The home glance is a projection of existing plans. Opening the page
// never requests a model, starts playback, or asks for camera access.
window.StudioToday=(()=>{
  'use strict';
  const tools={wall:'分镜墙',record:'提词录制',notes:'审片笔记',cover:'封面工坊',quiet:'剪空白',package:'发布资料'};
  const tabNames={agenda:'安排',drafts:'草稿箱',tools:'拍摄与交付'};
  const stages={idea:'想法',draft:'制作中',ready:'待发布',published:'已发布'};
  const matches=(fields,q)=>q.normalize('NFKC').toLowerCase().trim().split(/\s+/).every(word=>fields.join(' ').normalize('NFKC').toLowerCase().includes(word));
  const pad=n=>String(n).padStart(2,'0');
  const key=(d=new Date())=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  function dayName(date){
    if(!date)return '未排期';
    const d=new Date(date+'T12:00:00');
    return (d.getMonth()+1)+'月'+d.getDate()+'日 周'+'日一二三四五六'[d.getDay()];
  }
  const local=t=>{const d=new Date(t);return dayName(key(d)).split(' ')[0]+' '+pad(d.getHours())+':'+pad(d.getMinutes());};
  function group(rows,today=key()){
    const data={today:[],past:[],next:[],later:[],done:[]};
    for(const item of rows){
      if(item.deleted_at)continue;
      data[item.status==='published'?'done':!item.date?'later':item.date<today?'past':item.date===today?'today':'next'].push(item);
    }
    const compare=(a,b)=>(a.date||'').localeCompare(b.date||'')||(a.time||'99:99').localeCompare(b.time||'99:99')||b.updated_at.localeCompare(a.updated_at);
    for(const [name,list] of Object.entries(data))list.sort(name==='done'?(a,b)=>b.updated_at.localeCompare(a.updated_at):compare);
    return data;
  }
  function glance(rows,today){
    const groups=group(rows,today),{past,next,later}=groups;
    const first=groups.today[0]||past[0]||next[0]||later[0];
    return {first,total:groups.today.length,late:past.length,scope:Object.keys(groups).find(k=>groups[k].includes(first))||'today'};
  }
  const scopes={today:'今天',past:'之前待办',next:'接下来',later:'未排期',done:'已发布'};
  let sequence=0;
  async function mount(ctx){
    const node=document.querySelector('#dayGlance');
    if(!node||!ctx.valid())return;
    const n=++sequence,{esc,icon,api}=ctx,today=key();
    const valid=()=>node.isConnected&&n===sequence&&ctx.valid();
    const draw=(t,label,scope)=>{node.innerHTML='<button type="button" data-action="today" data-tab="agenda" data-scope="'+scope+'" aria-haspopup="dialog">'+
      '<i><strong>'+new Date().getDate()+'</strong><small>周'+'日一二三四五六'[new Date().getDay()]+'</small></i>'+
      '<span><small>'+esc(t)+'</small><strong>'+esc(label)+'</strong></span>'+icon('forward')+'</button>';};
    if(!node.firstChild)draw(dayName(today),'查看今天的安排','today');
    try{
      const {items}=await api('/plans',{signal:window.AbortSignal?.timeout?.(12000)});
      if(!valid())return;
      const {first,total,late,scope}=glance(items,today);
      const tag=first?(total?'今日待办 '+total+' 条':late?'之前待办 '+late+' 条':scope==='later'?'还没定日期':dayName(first.date)):'今天还没安排';
      draw(tag+(first?.time?' · '+first.time:''),first?.title||'记个选题，安排到日历',scope);
    }catch{if(valid())draw('内容日历','打开后重试','today');}
  }
  function open(ctx,init={}){
    if(!ctx.valid())return;
    if(document.querySelector('#dayDesk'))throw Error('工作台已在下层打开，关闭当前窗口就能回去。');
    const {api,icon,esc}=ctx;
    const d=document.createElement('dialog');d.id='dayDesk';d.setAttribute('aria-labelledby','dayTitle');
    document.body.append(d);
    let tab=Object.hasOwn(tabNames,init.tab)?init.tab:'agenda',scope=Object.hasOwn(scopes,init.scope)?init.scope:'today';
    let tool=Object.hasOwn(tools,init.tool)?init.tool:'record',trash=false,query='',page=0,history='',busy=false,error='',retry=null;
    let plans=null,drafts=null;
    const q=s=>d.querySelector(s),all=s=>[...d.querySelectorAll(s)],live=()=>d.open&&ctx.valid();
    const btn=(k,label,img='',props='')=>'<button type="button" data-dy="'+k+'" '+props+'>'+(img?icon(img):'')+label+'</button>';
    const id=value=>'data-id="'+esc(value)+'"';
    const tabBtn=(k,label,value,selected)=>btn(k,label,'',id(value)+' aria-pressed="'+(selected===value)+'"');
    function close(){observer.disconnect();d.close();d.remove();ctx.finished();}
    const observer=new MutationObserver(()=>{if(!ctx.valid())close();});
    observer.observe(document.body,{attributes:true,attributeFilter:['data-space-changed']});
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-space-id']});
    let activity=0;
    async function handoff(type,value,extra){
      if(!live())return;
      const ticket=++activity,section=tab;
      const before=JSON.stringify(section==='agenda'?plans:section==='drafts'?drafts:ctx.works);
      const returned=async()=>{
        const current=()=>ticket===activity&&section===tab&&live()&&!busy;
        if(!current())return;
        try{
          const rows=section==='tools'?ctx.works:(await request(section==='agenda'?'/plans':'/desks')).items;
          if(!current()||JSON.stringify(rows)===before)return;
          if(section==='agenda')plans=rows;
          else if(section==='drafts')drafts=rows;
          const body=q('.dy-main'),top=body.scrollTop;
          const focused=d.contains(document.activeElement)?document.activeElement:null;
          const target=focused?.dataset;
          paint();
          if(target?.dy&&!focused.isConnected){
            const next=all('[data-dy]').find(el=>el.dataset.dy===target.dy&&el.dataset.id===target.id&&el.dataset.rev===target.rev);
            (next||q('#dyFind')).focus({preventScroll:true});
          }
          body.scrollTop=top;
        }catch{if(current())note('没能刷新，列表仍保留着。可点右上角刷新再试。',true);}
      };
      const cancel=window.StudioLayers?.returning(d,returned);
      try{await ctx.open(type,value,extra);}
      catch(e){cancel?.();throw e;}
    }
    function note(s,bad=false){
      const n=q('#dyNote');if(!n)return;n.hidden=!s;n.textContent=s;n.classList.toggle('danger',bad);
    }
    async function run(label,fn){
      if(busy||!live())return;
      const wait=q('#dyWait'),content=q('.dy-shell'),focus=document.activeElement;
      busy=true;content.inert=true;wait.textContent=label;wait.hidden=false;
      try{await fn();}
      finally{
        busy=false;wait.hidden=true;content.inert=false;
        if(live())(focus?.isConnected&&d.contains(focus)?focus:q('#dayTitle'))?.focus({preventScroll:true});
      }
    }
    const request=async(path,extra)=>{
      const result=await api(path,{signal:window.AbortSignal?.timeout?.(20000),...extra});
      if(!live())throw Error('空间已经切换。');
      return result;
    };
    async function reload(){
      return run('正在读取…',async()=>{
        try{
          if(tab==='agenda')plans=(await request('/plans')).items;
          if(tab==='drafts')drafts=(await request('/desks')).items;
          error='';
        }catch(e){error=e.message;}
        if(live())paint();
      });
    }
    function frame(){
      d.innerHTML='<div class="dy-shell"><header><h1 id="dayTitle" tabindex="-1">'+icon('calendar')+'我的工作台</h1><small>'+dayName(key())+'</small>'+
        btn('refresh','','refresh','aria-label="刷新列表" title="刷新"')+btn('close','','close','aria-label="关闭工作台"')+'</header>'+
        '<div id="dyNote" role="status" hidden></div><div class="dy-main"><nav class="dy-tabs" aria-label="工作分类">'+Object.entries(tabNames).map(([k,v])=>tabBtn('tab',v,k,tab)).join('')+
        '</nav><div class="dy-search"><label>'+icon('search')+'<input id="dyFind" aria-label="在当前列表搜索" type="search" placeholder="在当前列表搜索" value="'+esc(query)+'"></label>'+
        (tab==='agenda'?btn('calendar','打开日历','calendar'):tab==='drafts'?btn('start','新建草稿','plus'):btn('finder','视频找画面','video'))+
        '</div><div id="dyFilter"></div><div id="dyItems"></div><div id="dyPages"></div></div></div><div id="dyWait" role="status" hidden></div>';
      paint();q('#dayTitle').focus({preventScroll:true});
    }
    const empty=(message,action='',text='')=>'<div class="dy-empty">'+icon('layout')+'<p>'+message+'</p>'+(action?btn(action,text):'')+'</div>';
    function planCard(r){
      const a=id(r.id);
      const next={idea:'开始做',draft:'改为待发布',ready:'标记已发布',published:'改回待发布'}[r.status];
      return '<article><div class="dy-info"><small><em data-kind="'+r.kind+'">'+(r.kind==='video'?'视频':'图文')+'</em>'+esc(r.date||'未排期')+' '+esc(r.time||'')+' · '+stages[r.status]+'</small><h3>'+esc(r.title)+'</h3><p>'+esc(r.brief)+'</p></div>'+
      '<div class="dy-actions">'+btn('edit','改期或编辑','edit',a)+btn('step',next,'',a)+
      (r.status==='published'?'':btn('create',r.kind==='post'?'做图文':'用这份稿','forward',a+' class="dy-primary"'))+'</div></article>';
    }
    function draftCard(r){
      const a=id(r.id),deleted=!!r.deleted_at;
      return '<article><div class="dy-info"><small><em data-kind="'+(r.mode==='board'?'video':'post')+'">'+(r.mode==='openings'?esc(r.format)+'开头对比':r.mode==='board'?esc(r.format)+'分镜':'一稿多用')+'</em>'+local(r.updated_at)+(r.has_result?' · 三份稿':'')+'</small>'+
        '<h3>'+esc(r.title)+'</h3><p>'+esc(r.preview)+'</p></div><div class="dy-actions">'+
        (deleted?btn('restore','恢复草稿','history',a):btn('trash','移到已删除','trash',a)+(r.versions.length?btn('versions',history===r.id?'收起':'历史版本','history',a+' aria-expanded="'+(history===r.id)+'"'):'')+
          btn('draft','接着写','edit',a+' class="dy-primary"'))+'</div>'+
        (history===r.id&&!deleted?'<div class="dy-history"><small>旧版以副本打开，保留当前稿。</small>'+r.versions.map(v=>btn('draft','第 '+v.revision+' 版 · '+local(v.updated_at)+' · '+esc(v.title),'history',a+' data-rev="'+v.revision+'"')).join('')+'</div>':'')+'</article>';
    }
    function videoCard(r){
      return '<article><div class="dy-info"><small><em data-kind="video">'+esc(r.label)+'</em>'+esc(r.mode)+(r.count?' · '+r.count+' 镜':'')+'</small><h3>'+esc(r.title)+'</h3><p>'+esc(r.line)+'</p></div>'+
      '<div class="dy-actions">'+btn('work','查看作品','',id(r.id))+btn('use',tools[tool],'forward',id(r.id)+' class="dy-primary"')+'</div></article>';
    }
    function paint(){
      const body=q('#dyItems'),filter=q('#dyFilter'),pages=q('#dyPages');filter.innerHTML='';pages.innerHTML='';
      if(error){body.innerHTML=empty(esc(error),'refresh','重新读取');return;}
      let rows,none,render;
      if(tab==='agenda'){
        const data=group(plans||[]);
        filter.innerHTML='<div class="dy-pills">'+Object.entries(scopes).map(([k,v])=>tabBtn('scope',v+' <b>'+data[k].length+'</b>',k,scope)).join('')+'</div>'+
          '<small>进度由你标记。改成已发布不会替你发布。</small>';
        rows=data[scope].filter(r=>matches([r.title,r.brief,r.date,r.time],query));render=planCard;
        none=scope==='today'?empty('今天还没有待办。','new','给今天加条计划'):empty('这里还没有计划。','calendar','打开日历');
      }else if(tab==='drafts'){
        const data=drafts||[];
        filter.innerHTML='<div class="dy-pills">'+tabBtn('bin','我的草稿 '+data.filter(r=>!r.deleted_at).length,'live',trash?'trash':'live')+tabBtn('bin','已删除 '+data.filter(r=>r.deleted_at).length,'trash',trash?'trash':'live')+'</div><small>每份草稿保留最近五版，旧版可以另存。</small>';
        rows=data.filter(r=>!!r.deleted_at===trash&&matches([r.title,r.preview],query));render=draftCard;
        none=trash?empty('没有已删除的草稿。'):empty('在一稿多用或原稿分镜点「存草稿」，下次从这里继续。','start','打开创作台');
      }else{
        filter.innerHTML='<div class="dy-pills">'+Object.entries(tools).map(([k,v])=>tabBtn('tool',v,k,tool)).join('')+'</div><small>'+
        ({wall:'选一部有分镜的作品。排好镜头另存一份，原片保持不变。',record:'挑一份剧本当提词稿。由你开启设备，只在本机录制。',notes:'按时间码写下意见。笔记只留在当前设备上。',cover:'用成片画面或本机文件做封面，可下载高清 PNG。',package:'选一份作品，导出字幕、台词或发布文案。',quiet:'选择有分镜的作品，打开粗剪后点「剪空白」试听效果。'})[tool]+'</small>';
        rows=ctx.works.filter(r=>(!['wall','quiet'].includes(tool)||r.count)&&matches([r.title,r.search],query));render=videoCard;
        none=empty('还没有适合的作品。先用台词建立分镜。','board','用原稿分镜');
      }
      const max=Math.max(0,Math.ceil(rows.length/12)-1);page=Math.min(max,page);
      body.innerHTML=rows.length?rows.slice(page*12,page*12+12).map(render).join(''):query?empty('当前分类没找到匹配项。','clear','清空搜索'):none;
      if(max)pages.innerHTML=btn('prev','上一页','',page?'':'disabled')+'<span>'+(page+1)+' / '+(max+1)+'</span>'+btn('next','下一页','',page===max?'disabled':'');
    }
    async function change(r,op){
      if(op==='trash'&&!await ctx.ask('移到已删除？','这份草稿和历史版本都可恢复。已建作品不受影响。','移到已删除'))return;
      await run('正在保存…',async()=>{
        const plan=op==='step'||op==='undo';
        const path=plan?'/plans/'+r.id:'/desks/'+r.id+(op==='restore'?'/restore':'');
        const status=op==='undo'?retry?.status:({idea:'draft',draft:'ready',ready:'published',published:'ready'})[r.status];
        try{
          const record=await request(path,{method:plan?'PATCH':op==='trash'?'DELETE':'POST',
            data:{expected_revision:r.revision,...(plan?{status}:{})}});
          if(plan){
            plans=plans.map(item=>item.id===record.id?record:item);
            retry=op==='undo'?null:{record,status:r.status};
          }else{
            history='';drafts=[record,...drafts.filter(item=>item.id!==r.id)];
          }
          paint();note(plan?'已改成「'+stages[record.status]+'」。':op==='trash'?'已移到「已删除」。':'已恢复到我的草稿。');
          if(plan&&retry)q('#dyNote').insertAdjacentHTML('beforeend',btn('undo','撤销','undo'));
        }catch(e){
          if([404,410,409].includes(e.status)){
            if(plan)plans=(await request('/plans')).items;
            else drafts=(await request('/desks')).items;
            paint();throw Error('另一处已改过这条记录。已刷新列表，请重新核对。');
          }
          throw e;
        }
      });
    }
    async function act(b){
      if(busy)return;if(!live())return close();
      const {dy:a,id,rev}=b.dataset;
      activity++;
      if(a==='close')return close();
      if(a==='undo'&&retry)return change(retry.record,'undo');
      note('');
      if(a==='refresh'){page=0;history='';return reload();}
      if(a==='tab'){tab=id;history=query=error='';page=0;frame();return reload();}
      if(['scope','tool','bin','clear'].includes(a)){
        if(a==='scope')scope=id;if(a==='tool')tool=id;if(a==='bin')trash=id==='trash';
        if(a==='clear')q('#dyFind').value=query='';
        page=0;history='';paint();
        all('#dyFilter [aria-pressed=true]')[0]?.focus({preventScroll:true});return;
      }
      if(a==='prev'||a==='next'){page+=a==='next'?1:-1;paint();q('.dy-main').scrollTop=0;return;}
      if(['calendar','new','finder','start','board'].includes(a))return handoff(a);
      if(tab==='agenda'){
        const r=plans?.find(row=>row.id===id);if(!r)return;
        if(a==='step')return change(r,a);
        if(a==='edit')return handoff('calendar',id);
        if(a==='create')return handoff('plan',r);
      }else if(tab==='drafts'){
        const r=drafts?.find(row=>row.id===id);if(!r)return;
        if(a==='versions'){history=history===id?'':id;paint();all('.dy-history button')[0]?.focus();return;}
        if(a==='draft'){
          let item;
          await run('正在打开草稿…',async()=>{item=await request('/desks/'+id+(rev?'?revision='+rev:''));});
          if(item)return handoff('draft',item);
        }
        if(a==='trash'||a==='restore')return change(r,a);
      }else if(a==='work'||a==='use'){
        await run('正在打开作品…',async()=>{
          const p=await request('/projects/'+encodeURIComponent(id));
          if(p.id!==id||p.deleted_at)throw Error('这份作品已不在当前列表。');
        });
        return handoff('work',id,a==='use'?tool:'');
      }
    }
    const onError=e=>{
      const msg=e.name==='TimeoutError'?'暂时没收到回复，请刷新列表核对后再试。':e.message;
      if(live())note(msg,true);else if(ctx.valid())ctx.fail(msg);
    };
    d.addEventListener('click',e=>{
      e.stopPropagation();const b=e.target.closest('[data-dy]');if(b&&!b.disabled)void act(b).catch(onError);
    });
    function search(t){if(!live()||busy||t.id!=='dyFind'||query===t.value)return;query=t.value;page=0;paint();}
    d.addEventListener('input',e=>{e.stopPropagation();if(!e.isComposing)search(e.target);});
    d.addEventListener('compositionend',e=>search(e.target));
    d.addEventListener('keydown',e=>{e.stopPropagation();if(!e.isComposing&&e.key==='Escape'){e.preventDefault();if(!busy&&!e.repeat)close();}});
    d.addEventListener('cancel',e=>{e.preventDefault();if(!busy)close();});
    d.showModal();frame();void reload().catch(onError);
  }
  return {open,mount,group,glance,key,matches};
})();

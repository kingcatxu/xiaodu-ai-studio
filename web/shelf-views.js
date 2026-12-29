// Persist only an explicit, named filter. The matches always come from this space's live shelf.
window.ShelfViews=(()=>{
  'use strict';
  const endpoint='/shelf-views';
  const keys=['query','stage','mode','sort','pinned'];
  const same=(a,b)=>keys.every(k=>a[k]===b[k]);
  const any=v=>keys.some(k=>v[k]);
  const metrics=v=>['已填复盘','待填复盘'].includes(v.stage)||['views','inquiries'].includes(v.sort);
  function attach({shelf,api,icon,esc,search,filter,order,mode,pins,applyFilters,current,reportState,loadReports,organize,entries,reports,terms}){
    const q=s=>shelf.querySelector(s),saved=q('#svSaved'),manage=q('[data-sv=manage]'),create=q('[data-sv=new]');
    const values=()=>({query:search.value.trim(),mode:mode.value,stage:filter.value,sort:order.value,pinned:pins.getAttribute('aria-pressed')==='true'});
    let list=[],status='loading',request=0,dialog,origin,busy=false,screen,selection,notice='',dirty=false;
    const valid=()=>current()&&shelf.isConnected;
    const live=()=>valid()&&dialog?.open;
    const describe=v=>[v.query?'搜「'+v.query+'」':'',v.mode,v.stage,v.pinned?'只看置顶':'',
      v.sort&&[...order.options].find(op=>op.value===v.sort)?.textContent].filter(Boolean).join(' · ');
    const selected=()=>list.find(v=>same(v,values()));
    function count(v){
      if(metrics(v)&&reportState()!=='ready')return '…';
      const words=terms(v.query),stats=reports();
      return entries().filter(r=>{
        if(v.mode&&r.mode!==v.mode||v.pinned&&!r.p.pinned_at||!words.every(t=>r.search.includes(t)))return false;
        const report=stats.get(r.p.id),filled=report?.version>0||report?.views>0;
        return !v.stage||r.label===v.stage||v.stage==='已填复盘'&&filled||v.stage==='待填复盘'&&!filled&&r.label==='有成片';
      }).length;
    }
    function sync(){
      if(!valid())return;
      const active=selected();
      create.hidden=!any(values());
      const title=active?'已保存':'保存筛选';
      if(create.textContent!==title)create.innerHTML=icon(active?'check':'plus')+title;
      manage.querySelector('span').textContent=status==='error'?'重试':String(list.length||'');
      const first=list.slice(0,5);
      if(active&&!first.includes(active))first[4]=active;
      const html=first.map(v=>'<button type="button" data-apply-view="'+esc(v.id)+'" aria-pressed="'+same(v,values())+'" title="'+esc(describe(v))+'">'+
        '<span>'+esc(v.name)+'</span><b>'+count(v)+'</b></button>').join('');
      if(saved.innerHTML!==html)saved.innerHTML=html;
      if(live()&&screen==='list'&&dialog.dataset.reports!==reportState())render();
    }
    const errorText=e=>e.status?e.message:'没能连上服务器，请检查网络后再试。';
    async function read(){
      if(!valid()||busy)return;
      const id=++request;status='loading';
      try{
        const data=await api(endpoint,{signal:globalThis.AbortSignal?.timeout?.(12000)});
        if(id!==request)return;
        list=data.views;status='ready';
      }catch(e){
        if(id!==request)return;
        status='error';notice=errorText(e);
      }
      sync();
      if(live()&&screen==='list')render();
    }
    function close(){
      if(!dialog)return;
      const old=dialog;dialog=null;
      old.close();old.remove();dirty=false;
      if(valid())(origin?.isConnected&&!origin.hidden?origin:manage).focus({preventScroll:true});
    }
    function message(text){
      notice=text;
      if(live())dialog.querySelector('.sv-message').textContent=text;
    }
    function show(target,view,from){
      if(!valid()||busy)return;
      notice='';screen=target;selection=view;dirty=false;
      if(!dialog){
        origin=from||manage;
        dialog=document.createElement('dialog');dialog.id='viewOrganizer';
        dialog.setAttribute('aria-labelledby','svTitle');
        dialog.innerHTML='<form><header><div><h2 id="svTitle"></h2><p></p></div>'+
          '<button type="button" data-vo="close" aria-label="关闭常用筛选">'+icon('close')+'</button></header>'+
          '<div class="sv-body"></div><div class="sv-message" role="status"></div><footer></footer></form>';
        const d=dialog;
        d.addEventListener('cancel',e=>{e.preventDefault();leave();});
        d.addEventListener('close',()=>{if(dialog===d)close();});
        d.addEventListener('click',click);
        d.addEventListener('input',()=>{dirty=true;message('');});
        d.addEventListener('submit',e=>{e.preventDefault();void save();});
        document.body.append(d);
        const watcher=new MutationObserver(()=>{
          if(d!==dialog||!valid()){watcher.disconnect();if(dialog===d)close();}
        });
        watcher.observe(document.body,{attributes:true,attributeFilter:['data-space-changed'],childList:true,subtree:true});
        dialog.showModal();
      }
      render(true);
    }
    function leave(){
      if(busy)return;
      if(dirty&&screen==='edit'){
        dialog.querySelector('[data-vo=discard]').hidden=false;
        message('名称还没保存。要放弃这次修改吗？');return;
      }
      close();
    }
    const btn=(code,text,ic,primary='')=>'<button type="button" data-vo="'+code+'" class="'+primary+'">'+(ic?icon(ic):'')+esc(text)+'</button>';
    function render(focus=false){
      if(!live())return;
      const d=dialog,v=selection,isList=screen==='list',removing=screen==='delete',update=screen==='replace';
      const prior=d.contains(document.activeElement)?document.activeElement:null;
      const key=prior?.closest('[data-row]')?.dataset.row,act=prior?.dataset.vo;
      const f=d.querySelector('form'),title=d.querySelector('h2');
      d.dataset.reports=reportState();
      title.textContent=isList?'常用筛选':removing?'删除这个筛选？':update?'更新筛选条件':v?'修改筛选名称':'保存常用筛选';
      f.querySelector('header p').textContent=isList?'已存 '+list.length+' / 24 组，自动收录符合条件的新作品。':
        removing?'仅删除筛选，作品和复盘数据都会保留。':'同一账号换设备也能用。只存筛选条件和名称。';
      let body='',footer='';
      if(isList){
        const now=values(),can=any(now);
        body=list.map(item=>{
          const check=same(item,now);
          const tool=(code,ic,label)=>'<button type="button" data-vo="'+code+'" title="'+label+'" aria-label="'+label+'「'+esc(item.name)+'」">'+icon(ic)+'</button>';
          return '<div data-row="'+esc(item.id)+'"><button type="button" data-vo="apply" aria-pressed="'+check+'">'+icon(check?'check':'folder')+
            '<span><strong>'+esc(item.name)+'</strong><small>'+esc(describe(item))+'</small></span><b>'+count(item)+' 部</b></button>'+
            '<div>'+(can&&!check?tool('replace','history','换成当前条件'):'')+tool('edit','edit','改名')+tool('delete','trash','删除筛选')+'</div></div>';
        }).join('');
        if(!body)body='<div class="sv-empty">'+icon('search')+'<strong>'+(status==='loading'?'正在读取…':status==='error'?'暂时没读到常用筛选':'把经常找的作品放在一起')+'</strong>'+
          (status==='ready'?'<p>比如先搜一个系列名，再选「有分镜」，点「保存筛选」。下次从这里直接打开。</p>':'')+'</div>';
        if(reportState()==='error'&&list.some(metrics))body+=btn('reports','重新读取复盘','history');
        footer=btn('reload','重新读取','history')+(can&&!selected()?btn('new','保存当前筛选','plus','primary'):btn('close',list.length?'返回作品':'去筛选','search','primary'));
      }else{
        const row=update||!v?values():v;
        if(removing)body='<strong class="sv-what">'+esc(v.name)+'</strong>';
        else if(update)body='<strong class="sv-what">'+esc(v.name)+'</strong><p>原条件</p><div class="sv-spec">'+esc(describe(v))+'</div><p>改为</p>';
        else body='<label for="svName">筛选名称</label><input id="svName" name="viewName" autocomplete="off" maxlength="48" placeholder="起个好记的名字" value="'+esc(v?.name||[...describe(row)].slice(0,24).join(''))+'"><p>筛选条件</p>';
        body+='<div class="sv-spec">'+esc(describe(row))+'</div>';
        footer=btn('back','取消')+'<button type="button" data-vo="discard" hidden>放弃修改</button>'+
          '<button type="submit" class="'+(removing?'danger':'primary')+'">'+(removing?'确认删除':update?'确认更新':'保存')+'</button>';
      }
      f.querySelector('.sv-body').innerHTML=body;f.querySelector('footer').innerHTML=footer;
      message(notice);
      if(focus){
        const el=f.querySelector('#svName')||f.querySelector(removing||update?'[data-vo=back]':'[data-vo=apply]')||f.querySelector('[data-vo=close]');
        el.focus();el.select?.();
      }else if(prior&&!prior.isConnected){
        ([...f.querySelectorAll('[data-vo]')].find(el=>el.dataset.vo===act&&el.closest('[data-row]')?.dataset.row===key)||f.querySelector('[data-vo=close]')).focus({preventScroll:true});
      }
    }
    async function save(){
      if(!live()||busy||screen==='list')return;
      const v=selection,remove=screen==='delete';
      const name=(dialog.querySelector('#svName')?.value??v?.name??'').trim();
      if(!remove&&(!name||[...name].length>24)){message('名称请写 1 到 24 个字。');dialog.querySelector('#svName')?.focus();return;}
      const data=v?{version:v.version}:{};
      if(!remove){
        const row=screen==='replace'||!v?values():v;
        data.name=name;for(const k of keys)data[k]=row[k];
      }
      const d=dialog,method=remove?'DELETE':v?'PUT':'POST';
      const setBusy=value=>{
        busy=value;
        for(const el of d.querySelectorAll('input,button'))el.disabled=value;
        d.setAttribute('aria-busy',String(value));
      };
      const submit=d.querySelector('button[type=submit]');
      setBusy(true);message(remove?'正在删除…':'正在保存…');++request;
      try{
        const reply=await api(endpoint+(v?'/'+encodeURIComponent(v.id):''),{method,data,signal:globalThis.AbortSignal?.timeout?.(15000)});
        if(!live()||dialog!==d)return;
        list=list.filter(x=>x.id!==v?.id);
        if(!remove)list.unshift(reply.view);
        setBusy(false);status='ready';dirty=false;
        if(!v){close();sync();void read();return;}
        show('list');message(remove?'已删除筛选，作品都还在。':'已更新常用筛选。');sync();void read();
      }catch(e){
        if(!live())return;
        setBusy(false);submit.focus();
        message(e.status?errorText(e):'没收到确认，请返回列表重新读取，核对后再试。');
        if([404,409].includes(e.status)||!e.status){
          const footer=d.querySelector('footer');
          if(!footer.querySelector('[data-vo=reload]'))footer.insertAdjacentHTML('afterbegin',btn('reload','查看最新','history'));
        }
      }finally{setBusy(false);}
    }
    async function apply(v){
      if(!v||busy||!valid())return;
      if(metrics(v)&&reportState()!=='ready'){
        if(!dialog)show('list');
        message(reportState()==='error'?'请先重新读取复盘。':'复盘还在读取，稍后再选这一组。');return;
      }
      if(v.mode&&![...mode.options].some(op=>op.value===v.mode))mode.add(new Option(v.mode,v.mode));
      if(dialog)close();
      search.value=v.query;filter.value=v.stage;order.value=v.sort;mode.value=v.mode;
      pins.setAttribute('aria-pressed',String(v.pinned));applyFilters();
      const target=q('#studioCount');target.tabIndex=-1;target.focus({preventScroll:true});
    }
    function click(e){
      const b=e.target.closest('[data-vo]');if(!live()||busy||!b)return;
      const cmd=b.dataset.vo,row=list.find(v=>v.id===b.closest('[data-row]')?.dataset.row);
      if(cmd==='close')return leave();
      if(cmd==='discard'){dirty=false;return close();}
      if(cmd==='back')return selection?show('list'):close();
      if(cmd==='reload'){show('list');void read();return;}
      if(cmd==='reports'){message('');void loadReports();return;}
      if(cmd==='apply')return apply(row);
      if(cmd==='new')return show('edit');
      if(row)show(cmd,row);
    }
    shelf.addEventListener('click',e=>{
      const b=e.target.closest('[data-sv],[data-apply-view]');if(!b||!valid())return;
      if(b.dataset.applyView)return apply(list.find(v=>v.id===b.dataset.applyView));
      if(b===create&&!selected())return show('edit',null,b);
      show('list',null,b);
      if(status!=='loading')void read();
    });
    void read();if(organize)show('list');
    return {sync};
  }
  return {attach};
})();

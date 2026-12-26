// Device preferences are scoped to the current account and company.
// Only tool identifiers and a small set of display preferences are stored.
window.StudioLook=(()=>{
  'use strict';
  const hues={iris:'蓝紫',lake:'松绿',coral:'莓红'};
  const cap=6;
  function clean(value,tools){
    const allowed=new Set((tools||[]).map(row=>row[0]));
    return {
      color:Object.hasOwn(hues,value?.color)?value.color:'iris',
      small:value?.small===true,
      pins:Array.isArray(value?.pins)?[...new Set(value.pins.filter(k=>allowed.has(k)))].slice(0,cap):[]
    };
  }
  function load(key,tools){
    try{return clean(JSON.parse(localStorage.getItem(key)),tools);}
    catch{return clean(null,tools);}
  }
  function order(tools,v){
    const {pins}=clean(v,tools),byId=new Map(tools.map(t=>[t[0],t]));
    return [...pins.map(k=>byId.get(k)),...tools.filter(t=>!pins.includes(t[0]))];
  }
  const arrange=(tools,key)=>order(tools,load(key,tools));
  function preview(v){
    const body=document.body;
    if(body.dataset.hue!==v.color)body.dataset.hue=v.color;
    if(body.dataset.cinema!==(v.small?'small':'wide'))body.dataset.cinema=v.small?'small':'wide';
  }
  let applied='';
  function apply(key){
    if(key===applied)return;
    applied=key;preview(load(key));
  }
  function open({key,valid,tools,icon,esc,done}){
    if(document.querySelector('#lookDesk')||!valid())return;
    const d=document.createElement('dialog');d.id='lookDesk';d.setAttribute('aria-labelledby','lookTitle');
    const names=new Map(tools.map(([k,name,img])=>[k,{name,img}]));
    let draft=load(key,tools);
    const q=s=>d.querySelector(s),all=s=>[...d.querySelectorAll(s)];
    const btn=(a,label,attrs='')=>'<button type="button" data-look="'+a+'" '+attrs+'>'+label+'</button>';
    const choice=(a,id,label,v)=>btn(a,label,'data-id="'+id+'" aria-pressed="'+v+'"');
    d.innerHTML='<header><h2 id="lookTitle">'+icon('pigment')+'我的工作台</h2>'+btn('close',icon('close'),'aria-label="关闭设置"')+'</header>'+
      '<section><h3>界面颜色</h3><div class="look-options">'+Object.entries(hues).map(([id,name])=>choice('color',id,'<i></i>'+name,id===draft.color)).join('')+'</div>'+
      '<div class="look-size"><h3>首页样片</h3><div class="look-options">'+choice('mode','wide','宽幅',!draft.small)+choice('mode','small','精简',draft.small)+'</div></div>'+
      '<div class="look-size"><h3>常用工具放前面</h3><span id="lookCount"></span></div>'+
      '<p>按你点选的顺序排在最前面。再点一次取消，其他工具仍然保留。</p>'+
      '<div id="lookGrid"></div><small id="lookHint" role="status"></small></section>'+
      '<footer>'+btn('reset','恢复默认')+btn('close','取消')+btn('save','保存设置')+'</footer>';
    document.body.appendChild(d);
    function paint(id){
      preview(draft);
      for(const b of all('[data-look=color]'))b.setAttribute('aria-pressed',String(b.dataset.id===draft.color));
      for(const b of all('[data-look=mode]'))b.setAttribute('aria-pressed',String(b.dataset.id===(draft.small?'small':'wide')));
      q('#lookCount').textContent=draft.pins.length+' / '+cap;
      q('#lookGrid').innerHTML=tools.map(([k])=>{
        const n=draft.pins.indexOf(k),t=names.get(k);
        return choice('pin',k,icon(t.img)+esc(t.name)+(n>=0?'<b>'+(n+1)+'</b>':''),n>=0);
      }).join('');
      q('#lookHint').textContent='只在这台设备的当前账号和空间生效，不会改动作品。';
      if(id)q('[data-look=pin][data-id="'+id+'"]')?.focus({preventScroll:true});
    }
    function close(saved=false){
      observer.disconnect();d.close();d.remove();
      if(valid()){
        if(saved)done();
        else preview(load(key,tools));
      }
    }
    const observer=new MutationObserver(()=>{if(!valid())close();});
    observer.observe(document.body,{attributes:true,attributeFilter:['data-space-changed']});
    d.addEventListener('click',e=>{
      e.stopPropagation();
      const b=e.target.closest('[data-look]');if(!b)return;
      if(!valid())return close();
      const {look:a,id}=b.dataset;
      if(a==='close')return close();
      if(a==='color')draft.color=id;
      if(a==='mode')draft.small=id==='small';
      if(a==='reset')draft=clean(null,tools);
      if(a==='pin'){
        if(draft.pins.includes(id))draft.pins=draft.pins.filter(k=>k!==id);
        else if(draft.pins.length<cap)draft.pins.push(id);
        else{q('#lookHint').textContent='已经选了六项。先取消一项就能换。';return;}
      }
      if(a==='save'){
        try{localStorage.setItem(key,JSON.stringify(clean(draft,tools)));}
        catch{q('#lookHint').textContent='浏览器没有保存成功，请检查本地存储权限。';return;}
        return close(true);
      }
      paint(a==='pin'?id:null);
    });
    d.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();if(!e.repeat)close();}});
    d.addEventListener('cancel',e=>{e.preventDefault();close();});
    d.showModal();paint();
  }
  return {open,apply,arrange,order,clean};
})();

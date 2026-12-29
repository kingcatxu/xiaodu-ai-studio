'use strict';
// Recovery is opt-in. A saved project draft can only be applied inside its own editor.
window.RescuePanel=(()=>{
  let serial=0;
  const store=window.DraftRescue,temporary='local:composer';
  const key=()=>state.view==='home'?(window.StudioLayers?.composer()?temporary:null):
    state.view==='create'?state.project?.id:undefined;
  const field=()=>document.getElementById('simpleChatInput');
  const project=id=>state.projects?.find(p=>p.id===id&&!p.deleted_at&&!state.deletedProjectIds?.has(id));
  const allowed=id=>id===null||id===temporary||!!project(id);
  const title=id=>id===null?'首页创作':id===temporary?'另开的新稿':conversationTitle(project(id));
  function candidates(id,text){
    const keys=store.keys().filter(k=>k===id||id===null&&allowed(k));
    return keys.filter(k=>k!==id||store.peek(k,text)).sort((a,b)=>Number(b===id)-Number(a===id));
  }
  function sync(){
    const id=key(),input=field(),entry=document.getElementById('rescueEntry');
    if(id===undefined||!input||!entry||!store)return;
    const show=!!candidates(id,input.value).length;
    entry.hidden=!show;
    entry.disabled=!!(state.homeSending||state.chatSending||input.readOnly||input.disabled);
    entry.onclick=open;
  }
  function save(input){
    if(!store||input!==field()||input.readOnly||input.disabled)return;
    const id=key();
    if(id!==undefined)store.save(id,input.value);
    sync();
  }
  function sent(id,text){
    if(store?.sent(id,text))sync();
  }
  const stamp=at=>new Date(at).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
  function open(){
    const input=field(),id=key(),space=workspaceIdentity();
    if(!input||id===undefined||!store||state.homeSending||state.chatSending)return;
    const valid=()=>!document.body.hasAttribute('data-space-changed')&&space===workspaceIdentity()&&
      id===key()&&input===field()&&input.isConnected&&!input.readOnly&&!state.homeSending&&!state.chatSending;
    let keys=candidates(id,input.value);
    if(!keys.length){sync();toast('没有可找回的文字了。');return;}
    const d=document.createElement('dialog');
    d.className='sl-sheet sl-recover';const label='rescueTitle'+(++serial);d.setAttribute('aria-labelledby',label);
    d.innerHTML='<header><h2 id="'+label+'">'+icon('history')+'找回输入</h2>'+
      '<button type="button" data-sl-exit aria-label="关闭文字预览">'+icon('close')+'</button></header>'+
      '<div class="sl-review"><select aria-label="选择要找回的草稿"></select>'+
      '<div class="sl-versions" role="group" aria-label="选择之前的版本"></div>'+
      '<div class="sl-preview" tabindex="0" aria-label="之前输入的文字" role="region"></div>'+
      '<p class="sl-notice"></p></div>'+
      '<footer><button type="button" data-forget>清除记录</button><button type="button" data-append hidden>接在后面</button><button type="button" data-use></button></footer>';
    const q=s=>d.querySelector(s),choose=q('select'),versions=q('.sl-versions'),preview=q('.sl-preview'),apply=q('[data-use]');
    let selected=keys[0],row;
    const append=q('[data-append]');
    const joined=(a,b)=>a+(a.endsWith('\n')?'':'\n')+b;
    const different=()=>selected!==id&&selected!==temporary;
    const close=()=>{d.close();d.remove();};
    function show(list,index=0){
      row=list[index];
      preview.textContent=row.text;preview.scrollTop=0;
      const openProject=different(),replace=!openProject&&input.value.trim();
      versions.replaceChildren();
      for(const [i,item] of list.entries()){
        const b=document.createElement('button');
        b.type='button';b.textContent=['最近','上一版','更早'][i];
        b.setAttribute('aria-pressed',String(i===index));
        b.onclick=()=>{show(list,i);versions.children[i].focus({preventScroll:true});};
        versions.append(b);
      }
      const info=document.createElement('small');
      info.textContent=stamp(row.at)+' · '+Array.from(row.text).length+' 字';
      versions.append(info);
      append.hidden=!replace;
      append.disabled=joined(input.value,row.text).length>input.maxLength;
      apply.textContent=openProject?'去这部作品查看':replace?'替换文字':'放回输入框';
      q('.sl-notice').textContent=openProject?'这段话属于另一部作品，打开原作品后再决定要不要放回。':
        replace&&append.disabled?'两段合起来超过 '+input.maxLength+' 字。可以先精简文字，再接到后面。':
        '只在这个标签页暂存 24 小时。只恢复文字，不带附件，也不会发送。';
    }
    function load(){
      const list=store.list(selected,id===selected?input.value:'');
      if(!list.length){close();sync();return;}
      show(list);
    }
    function options(){
      choose.replaceChildren();
      keys.forEach((k,i)=>choose.add(new Option(title(k),String(i))));
      choose.selectedIndex=keys.indexOf(selected);
    }
    function resume(){
      if(!valid()||!d.open)return;
      keys=candidates(id,input.value);
      if(!keys.length){close();sync();return;}
      if(!keys.includes(selected))selected=keys[0];
      options();load();
    }
    options();
    choose.onchange=()=>{selected=keys[choose.selectedIndex];load();};
    q('[data-sl-exit]').onclick=close;
    q('[data-forget]').onclick=async()=>{
      const target=selected;
      if(!valid()||!await confirmAction('清除「'+title(target)+'」的暂存文字？','输入框里的文字会保留。清除后，之前的版本就找不回来了。','清除记录'))return;
      if(valid()&&d.open){
        store.clear(target);
        close();sync();toast('已清除这份草稿的暂存记录。');
      }
    };
    append.onclick=()=>restore(true);
    apply.onclick=()=>restore(false);
    async function restore(add){
      if(!valid()||!d.open)return;
      const target=selected,saved=row,prior=input.value;
      if(different()){
        if(!project(target))return close();
        const cancel=window.StudioLayers.returning(d,resume);
        try{
          if(!await window.StudioLayers.open('create',{id:target})||state.project?.id!==target||workspaceIdentity()!==space)return cancel();
          window.StudioLayout?.panel('chat',true);
          if(store.peek(target,field()?.value||''))open();
          else field()?.focus();
        }catch(e){cancel();toast(e.message,'error');}
        return;
      }
      if(add&&joined(prior,saved.text).length>input.maxLength)return;
      if(!add&&prior.trim()&&prior!==saved.text&&
        !await confirmAction('替换输入框里的文字？','你刚写的内容会被替换，选中的文字只放回输入框。','替换文字'))return;
      if(!valid()||!d.open||prior!==input.value||selected!==target||saved!==row)return;
      if(!store.list(target).some(r=>r.at===saved.at&&r.text===saved.text)){
        close();sync();toast('这份文字已过期。');return;
      }
      if(prior.trim())store.save(id,prior);
      store.save(id,'');
      close();
      input.value=add?joined(prior,saved.text):saved.text;
      input.dispatchEvent(new Event('input',{bubbles:true}));
      if(target===temporary&&id===null&&store.list(id).some(r=>r.text===input.value))sent(target,saved.text);
      input.focus();input.setSelectionRange(input.value.length,input.value.length);
    }
    d.addEventListener('close',()=>d.remove(),{once:true});
    d.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&!e.isComposing){e.preventDefault();e.stopPropagation();close();}
    });
    load();
    if(row){document.body.append(d);d.showModal();}
  }
  document.addEventListener('compositionend',e=>{if(e.target.id==='simpleChatInput')save(e.target);});
  return {save,sync,key,sent};
})();

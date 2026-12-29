'use strict';

// A tab-local safety net for typed text. Attachments, quotes, account details
// and model requests never enter this store. Only the editor can apply a row.
window.DraftRescue=(()=>{
  const key='xiaodu:draft-rescue:1';
  const age=24*60*60*1000,limit=24,perField=3;
  let timer,due=0;
  const identifier=id=>typeof id==='string'&&/^[\w.-]{1,128}$/.test(id);
  const valid=id=>id===null||id==='local:composer'||identifier(id);
  const textOk=text=>typeof text==='string'&&text.length<=2000;

  function reset(){
    window.clearTimeout?.(timer);
    due=0;
    try{window.sessionStorage.removeItem(key);return true;}catch{return false;}
  }
  function owner(){
    if(document.body.hasAttribute('data-space-changed')){reset();return null;}
    const user=state.current_user;
    if(!user)return null; // Bootstrap may still be pending on a reload.
    if(!identifier(user.id)||user.enabled===false||workspaceIdentity()!==user.id){
      reset();return null;
    }
    return user.id;
  }
  function schedule(rows){
    const next=rows.at(-1)?.at+age;
    if(!rows.length||next===due)return;
    window.clearTimeout?.(timer);
    due=next;
    timer=window.setTimeout?.(()=>{due=0;read();},Math.max(1,next-Date.now()));
  }
  function write(store){
    if(!store.rows.length)return reset();
    try{
      window.sessionStorage.setItem(key,JSON.stringify(store));
      schedule(store.rows);
      return true;
    }catch{return false;}
  }
  function read(){
    const user=owner();
    if(!user)return null;
    const empty={user,rows:[]};
    try{
      const raw=window.sessionStorage.getItem(key);
      if(!raw)return empty;
      if(raw.length>320000){reset();return empty;}
      const data=JSON.parse(raw);
      if(data?.user!==user||!Array.isArray(data.rows)||data.rows.length>limit){
        reset();return empty;
      }
      const now=Date.now(),rows=[];
      for(const row of data.rows){
        if(!row||!valid(row.id)||!textOk(row.text)||!row.text.trim()||
          !Number.isSafeInteger(row.at)||row.at>now||row.at<=now-age||
          !Number.isSafeInteger(row.group)||row.group<1)continue;
        const {id,text,at,group}=row;
        rows.push({id,text,at,group,closed:row.closed===true,cut:row.cut===true});
      }
      rows.sort((a,b)=>b.at-a.at);
      if(rows.length!==data.rows.length)write({user,rows});
      else schedule(rows);
      return {user,rows};
    }catch{reset();return empty;}
  }
  // Compare the unchanged parts around an edit, including insertions in the
  // middle. A run of backspaces should keep the full line, not its last letter.
  function overlap(a,b){
    let start=0,end=0;
    const n=Math.min(a.length,b.length);
    while(start<n&&a[start]===b[start])start++;
    while(start+end<n&&a[a.length-end-1]===b[b.length-end-1])end++;
    return start+end;
  }
  function save(id,text){
    if(!valid(id)||!textOk(text))return false;
    const store=read();
    if(!store)return false;
    const {rows}=store,prev=rows.find(r=>r.id===id);
    if(!text.trim()){
      if(!prev||prev.closed)return true;
      // A bulk clear keeps the previous value. Finishing a backspace run
      // discards its tiny remainder when a full snapshot is still available.
      if(prev.cut&&rows.some(r=>r!==prev&&r.id===id&&r.group===prev.group)){
        rows.splice(rows.indexOf(prev),1);
      }
      rows.find(r=>r.id===id).closed=true;
      return write(store);
    }
    if(prev?.text===text&&!prev.closed)return true;
    const at=Date.now(),same=rows.find(r=>r.id===id&&r.text.trim()===text.trim());
    const common=prev?overlap(prev.text,text):0;
    const short=prev?Math.min(prev.text.length,text.length):0;
    const paused=prev&&at-prev.at>=60000;
    // Sharing a final punctuation mark need not make two different stories
    // edits of one another. Tiny corrections stay in the same writing session.
    const fresh=!prev||prev.closed||paused&&!common||(short>=4&&common<=short/4);
    const cut=!fresh&&text.length<prev.text.length&&common===text.length;
    const checkpoint=fresh||same&&same!==prev||paused||
      (cut&&!prev.cut)||(!cut&&short>=4&&common<short/2);
    const group=same?.group??(fresh?Math.max(0,...rows.map(r=>r.group))+1:prev.group);
    const head={id,text,at,group,cut,closed:false};
    let kept=1;
    store.rows=[head,...rows.filter(r=>{
      if(r.id!==id)return true;
      if(r===same||!checkpoint&&r===prev)return false;
      return ++kept<=perField;
    })].slice(0,limit);
    return write(store);
  }
  function list(id,currentText=''){
    if(!valid(id)||typeof currentText!=='string')return [];
    return (read()?.rows||[]).filter(r=>r.id===id&&r.text.trim()!==currentText.trim())
      .slice(0,perField).map(({text,at})=>({text,at}));
  }
  function sent(id,text){
    if(!valid(id)||typeof text!=='string'||!text.trim())return false;
    const store=read();
    if(!store)return false;
    const index=store.rows.findIndex(r=>r.id===id&&r.text.trim()===text.trim());
    if(index<0)return false;
    const group=store.rows[index].group;
    // An older receipt never deletes later input or an independent rewrite.
    store.rows=store.rows.filter((r,i)=>i<index||r.id!==id||r.group!==group);
    return write(store);
  }
  function clear(id){
    if(!valid(id))return false;
    const store=read();
    if(!store)return false;
    store.rows=store.rows.filter(r=>r.id!==id);
    return write(store);
  }
  if(typeof MutationObserver!=='undefined'){
    new MutationObserver(reset).observe(document.body,{attributes:true,attributeFilter:['data-space-changed']});
  }
  return {save,list,peek:(id,text)=>list(id,text)[0]??null,
    keys:()=>[...new Set(read()?.rows.map(r=>r.id)||[])],sent,clear,reset};
})();

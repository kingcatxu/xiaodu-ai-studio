'use strict';

// Per-tab navigation data, never project text, addresses, asset URLs or credentials.
// Rebuild display labels from the current account's live project list at render time.
window.PlaceHistory=(()=>{
  const key='xiaodu:places:1',age=86400000,recentLimit=8,pinLimit=12;
  const empty=()=>({recent:[],pins:[],paused:false});
  const space=()=>{
    if(document.body.hasAttribute('data-space-changed'))return null;
    const user=state.current_user;
    return user&&user.enabled!==false&&user.id===workspaceIdentity()&&
      typeof user.id==='string'&&/^[\w.-]{1,128}$/.test(user.id)?user.id:null;
  };
  let expiry,deadline;
  function schedule(data){
    const next=Math.min(...data.recent.concat(data.pins).map(row=>row.at+age));
    if(deadline===next)return;
    clearTimeout(expiry);deadline=next;
    if(Number.isFinite(next))expiry=setTimeout(()=>{
      deadline=undefined;
      read();
      window.WorkPlaces?.sync();
    },Math.max(1,next-Date.now()));
  }
  function reset(){
    clearTimeout(expiry);deadline=undefined;
    try{window.sessionStorage.removeItem(key);}catch{}
  }
  const same=(a,b)=>{
    if(a.id!==b.id||a.revision!==b.revision||a.stage!==b.stage||a.panel!==b.panel)return false;
    if(a.panel==='chat')return a.chatKey===b.chatKey&&Math.abs((a.chatY||0)-(b.chatY||0))<32;
    if(a.stage==='video')return a.outputId===b.outputId&&Math.floor(a.seconds||0)===Math.floor(b.seconds||0);
    if(a.stage==='scenes'&&(a.sceneId||a.sceneIndex))return a.sceneId===b.sceneId&&a.sceneIndex===b.sceneIndex;
    if(a.stage==='script'&&a.line)return a.line===b.line;
    return Math.abs((a.y||0)-(b.y||0))<32;
  };
  function cleanRows(rows,max){
    const result=[],now=Date.now();
    if(!Array.isArray(rows)||rows.length>max)return result;
    for(const row of rows){
      if(!row||!Number.isSafeInteger(row.at)||row.at>now||now-row.at>=age)continue;
      const position=window.ResumePosition.clean(row.position);
      if(position)result.push({at:row.at,position});
    }
    return result;
  }
  function write(data){
    const owner=space();
    if(!owner)return false;
    try{
      if(!data.recent.length&&!data.pins.length&&!data.paused)reset();
      else {window.sessionStorage.setItem(key,JSON.stringify({owner,...data}));schedule(data);}
      return true;
    }catch{return false;}
  }
  function read(){
    const owner=space();
    if(!owner)return empty();
    try{
      const raw=window.sessionStorage.getItem(key);
      if(!raw)return empty();
      if(raw.length>40000){reset();return empty();}
      const parsed=JSON.parse(raw);
      if(parsed?.owner!==owner){reset();return empty();}
      const data={recent:cleanRows(parsed.recent,recentLimit),pins:cleanRows(parsed.pins,pinLimit),paused:parsed.paused===true};
      if(parsed.recent?.length!==data.recent.length||parsed.pins?.length!==data.pins.length)write(data);
      else schedule(data);
      return data;
    }catch{reset();return empty();}
  }
  function add(value,pin=false){
    const position=window.ResumePosition.clean(value);
    if(!position||!space())return false;
    const data=read(),row={position,at:Date.now()};
    if(pin){
      const older=data.pins.filter(r=>!same(position,r.position));
      if(older.length>=pinLimit)return 'full';
      data.pins=[row,...older];
    }else{
      if(data.paused)return false;
      data.recent=[row,...data.recent.filter(r=>r.position.id!==position.id)].slice(0,recentLimit);
    }
    return write(data);
  }
  function drop(row,pin){
    const data=read(),list=pin?'pins':'recent';
    data[list]=data[list].filter(r=>r.at!==row.at||!same(r.position,row.position));
    return write(data);
  }
  function forget(id){
    const data=read();
    for(const k of ['recent','pins'])data[k]=data[k].filter(r=>r.position.id!==id);
    return write(data);
  }
  return {read,add,drop,reset,forget,space,same,
    pause:value=>write({...read(),paused:value===true}),
    clear:()=>write({...empty(),paused:read().paused})};
})();

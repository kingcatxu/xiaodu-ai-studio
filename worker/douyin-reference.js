// Only fetch public text for the requested work. Never forward user cookies or fetch CDN media.
export const DouyinReference=(()=>{
  const idOK=id=>typeof id==='string'&&/^[1-9]\d{14,19}$/.test(id);
  const safe=text=>typeof text==='string'?text.replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,' ').trim():'';
  const share=id=>'https://www.iesdouyin.com/share/video/'+id+'/';
  const host=new Set(['www.douyin.com','douyin.com','www.iesdouyin.com','v.douyin.com','m.douyin.com']);
  function parseLink(text){
    if(typeof text!=='string'||text.length>2048)return null;
    let u;
    try{u=new URL(text.replace(/\\&/g,'&'));}catch{return null;}
    if(!host.has(u.hostname)||!/^https?:$/.test(u.protocol)||u.username||u.password||u.port)return null;
    if(u.hostname==='v.douyin.com'){
      const token=/^\/([a-zA-Z0-9_-]{4,36})\/?$/.exec(u.pathname)?.[1];
      return token?{short:'https://v.douyin.com/'+token+'/'}:null;
    }
    const direct=/^\/(?:share\/)?(?:video|note)\/(\d+)\/?$/.exec(u.pathname)?.[1];
    const modal=u.searchParams.getAll('modal_id');
    if(modal.length>1||direct&&modal.length&&modal[0]!==direct)return null;
    const id=direct||modal[0];
    return idOK(id)?{id}:null;
  }
  function extract(html,id){
    if(!idOK(id)||html.length>2000000)return null;
    const match=/(?:window\.)?_?ROUTER_DATA\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script\s*>/i.exec(html);
    if(!match)return null;
    let data;
    try{data=JSON.parse(match[1]);}catch{return null;}
    for(const page of Object.values(data?.loaderData||{})){
      const list=page?.videoInfoRes?.item_list;
      const item=Array.isArray(list)&&list.find(o=>o?.aweme_id===id);
      if(!item)continue;
      const chapters=[];
      for(const part of (Array.isArray(item.chapter_list)?item.chapter_list:[]).slice(0,40)){
        const line=[...new Set([safe(part?.title),safe(part?.desc),safe(part?.detail),safe(part?.summary)].filter(Boolean))].join('。');
        if(line)chapters.push(line.slice(0,400));
      }
      const raw=safe(item.desc);
      const title=raw.split('#')[0].slice(0,110).trim();
      const seconds=Math.round(Number(item.video?.duration)/1000);
      const detail=chapters.join('\n');
      const kind=detail.length>=30?'chapters':title&&raw.replace(/#[^\s#]+/g,'').trim().length>=80?'description':'title';
      return {title,description:raw.slice(0,2000),author:safe(item.author?.nickname).slice(0,60),seconds:seconds>0&&seconds<86400?seconds:null,
        kind,body:kind==='chapters'?detail:kind==='description'?raw:''};
    }
    return null;
  }
  async function read(response){
    if(!response.ok||!response.body||!/^text\/html\b/i.test(response.headers.get('content-type')||'')||
       Number(response.headers.get('content-length'))>2000000){await response.body?.cancel();return '';}
    const stream=response.body.getReader(),utf=new TextDecoder();
    let html='',bytes=0;
    try{
      for(;;){
        const {done,value}=await stream.read();
        if(done)return html+utf.decode();
        if((bytes+=value.length)>2000000)return '';
        html+=utf.decode(value,{stream:true});
      }
    }finally{await stream.cancel().catch(()=>{});}
  }
  async function resolve(env,url){
    const target=parseLink(url);
    const unavailable={kind:'unavailable',body:'',title:''};
    if(!target)return unavailable;
    const options={method:'GET',redirect:'manual',credentials:'omit',signal:AbortSignal.timeout(8000),
      headers:{accept:'text/html','user-agent':'Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Mobile Safari/537.36'}};
    let id=target.id;
    if(!id&&target.short){
      try{
        const short=await fetch(target.short,options);
        await short.body?.cancel();
        if(short.status>=300&&short.status<400)id=parseLink(short.headers.get('location'))?.id;
      }catch{return unavailable;}
    }
    if(!idOK(id))return unavailable;
    // Reviewed notes are local to this account. A title, tag or description is never called a transcript.
    const notes=await env.DB.prepare('SELECT payload FROM records WHERE collection=? AND id=?')
      .bind('video_reference_notes',id).first();
    if(notes){
      const item=JSON.parse(notes.payload);
      if(item.id===id&&item.body?.trim())return {id,title:item.title,author:item.author,body:item.body,seconds:item.seconds,kind:'reviewed'};
    }
    try{
      const result=extract(await read(await fetch(share(id),options)),id);
      if(result)return {...result,id};
    }catch{/* Keep manual paste available even if the platform requires login. */}
    return {...unavailable,id};
  }
  return {resolve,parseLink,extract};
})();

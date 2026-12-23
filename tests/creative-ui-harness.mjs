import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {CloudCaseIntent} from '../web/case-intent.js';

// Execute the shipped UI. Time, transport and browser objects are controllable;
// neither a live model nor production records are touched by these tests.
const startup='applyIcons();initEvents();boot().then(()=>{setInterval(poll,2000);});';
const raw=readFileSync(new URL('../web/app.js',import.meta.url),'utf8');
assert(raw.includes(startup),'Only the real startup call is suppressed');
const source=raw.replace(startup,'');
export const plain=value=>JSON.parse(JSON.stringify(value));
export function project(id='current',changes={}){
  return {
    id,name:`作品 ${id}`,format:'口播',revision:4,width:1080,height:1920,fps:25,
    created_at:'2026-12-12T01:00:00Z',updated_at:'2026-12-12T02:00:00Z',review_status:'approved',
    conversation_title:null,pinned_at:null,conversation_version:0,conversation_updated_at:null,
    settings:{creator_mode:'simple',story_workflow_version:2,video_engine:'happywan',happywan_mode:'audio_track',planned_duration:30,casting_mode:'auto',brand_bookends:false},
    script:{title:`原文案 ${id}`,body:'先把这件事说清楚。',source_ids:[]},scenes:[],clips:[],
    workflow:{approvals:{script:{status:'approved',fingerprint:'kept'}}},...changes
  };
}
export function job(id='job_reply',changes={}){
  return {id,project_id:'current',kind:'creative',status:'running',progress:5,
    created_at:'2026-12-12T03:00:00Z',updated_at:'2026-12-12T03:00:00Z',
    options:{user_message:'帮我想三个给小店老板看的选题'},steps:[],...changes};
}
export function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};}
export async function reached(check){for(let i=0;i<60;i++){if(check())return;await new Promise(resolve=>setImmediate(resolve));}assert.fail('Expected async checkpoint was not reached');}

export function harness({jobs=[],reducedMotion=false}={}){
  const nodes=new Map(),events=new Map(),timers=new Map(),requests=[],streams=[],storage=new Map();
  let clock=0,timerId=0,transport=null;
  const epoch=Date.parse('2026-12-12T03:00:00Z');
  const schedule=(fn,delay=0,frame=false)=>{const id=++timerId;timers.set(id,{fn,due:clock+Math.max(1,Number(delay)||0),frame});return id;};
  let box;
  const encode=text=>String(text).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const decode=text=>String(text).replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi,(_,value)=>value[0]==='#'?String.fromCodePoint(parseInt(value.slice(value[1].toLowerCase()==='x'?2:1),value[1].toLowerCase()==='x'?16:10)):({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"})[value.toLowerCase()]);
  const voidTags=new Set(['AREA','BASE','BR','COL','EMBED','HR','IMG','INPUT','LINK','META','PARAM','SOURCE','TRACK','WBR']);
  const dataKey=key=>key.slice(5).replace(/-([a-z])/g,(_,letter)=>letter.toUpperCase());
  function matches(element,selector){
    if(element.nodeType!==1)return false;
    for(const choice of selector.split(',')){
      const parts=choice.trim().replace(/\s*>\s*/g,' > ').split(/\s+/);let index=parts.length-1,current=element;
      const simple=(target,part)=>{
        if(!target||target.nodeType!==1)return false;
        if(part.includes(':not(:disabled)')&&target.disabled)return false;
        if(part.includes(':not([disabled])')&&target.disabled)return false;
        part=part.replace(/:not\(:disabled\)|:not\(\[disabled\]\)/g,'');
        if(part.includes(':disabled')&&!target.disabled)return false;
        part=part.replace(/:disabled/g,'');
        const tag=part.match(/^[a-z][\w-]*/i)?.[0];if(tag&&target.tagName!==tag.toUpperCase())return false;
        const id=part.match(/#([\w-]+)/)?.[1];if(id&&target.id!==id)return false;
        for(const [,value] of part.matchAll(/\.([\w-]+)/g))if(!target.classList.contains(value))return false;
        for(const [,name,quote,quoted,bare] of part.matchAll(/\[([\w-]+)(?:\s*=\s*(?:(["'])(.*?)\2|([^\]\s]+)))?\]/g)){
          if(!target.hasAttribute(name))return false;
          const value=quoted??bare;if(value!==undefined&&target.getAttribute(name)!==value)return false;
        }
        return true;
      };
      if(!simple(current,parts[index--]))continue;
      let valid=true;
      while(index>=0){
        const direct=parts[index]==='>';if(direct)index--;const part=parts[index--];current=current.parentElement;
        if(direct){if(!simple(current,part)){valid=false;break;}}
        else{while(current&&!simple(current,part))current=current.parentElement;if(!current){valid=false;break;}}
      }
      if(valid)return true;
    }
    return false;
  }
  const descendants=n=>n.childNodes.flatMap(child=>child.nodeType===1?[child,...descendants(child)]:[]);
  function textNode(value){const n={nodeType:3,parentElement:null,textContent:String(value)};Object.defineProperties(n,{outerHTML:{get:()=>encode(n.textContent)},parentNode:{get:()=>n.parentElement}});return n;}
  function parse(parent,markup){
    for(const child of parent.childNodes){child.parentElement=null;child.removed=true;}parent.childNodes=[];const stack=[parent];
    for(const token of String(markup).match(/<!--[\s\S]*?-->|<\/?[a-z][^>]*>|[^<]+|</gi)||[]){
      if(token.startsWith('<!--'))continue;
      if(token.startsWith('</')){const tag=token.slice(2).match(/^[\w:-]+/)?.[0].toUpperCase();const index=stack.findLastIndex(item=>item.tagName===tag);if(index>0)stack.length=index;continue;}
      if(/^<[a-z]/i.test(token)){
        const tag=token.match(/^<([\w:-]+)/)[1],child=element(tag,'parsed:'+nodes.size+':'+(++elementId));
        for(const [,name,q,value,bare] of token.slice(tag.length+1,-1).matchAll(/([^\s=/>]+)(?:\s*=\s*(?:(["'])([\s\S]*?)\2|([^\s>]+)))?/g))child.setAttribute(name,decode(value??bare??''));
        stack.at(-1).appendChild(child);
        if(!voidTags.has(child.tagName)&&!token.endsWith('/>'))stack.push(child);
      }else stack.at(-1).appendChild(textNode(decode(token)));
    }
    for(const child of descendants(parent))if(child.tagName==='TEXTAREA')child.value=child.textContent;
  }
  let elementId=0;
  function element(tag,key){
    const attrs=new Map(),classes=new Set();
    const n={nodeType:1,id:'',key,tagName:tag.toUpperCase(),htmlWrites:0,textWrites:0,value:'',dataset:{},style:{},childNodes:[],parentElement:null,
      hidden:false,disabled:false,open:false,paused:true,readyState:0,scrollTop:0,scrollHeight:1200,clientHeight:300,clientWidth:360,
      offsetParent:{},offsetWidth:180,offsetHeight:40,selectionStart:0,selectionEnd:0,options:[],
      classList:{add:(...keys)=>keys.forEach(k=>classes.add(k)),remove:(...keys)=>keys.forEach(k=>classes.delete(k)),contains:k=>classes.has(k),toggle(k,on){const enabled=on??!classes.has(k);if(enabled)classes.add(k);else classes.delete(k);return enabled;}},
      setAttribute(k,v){attrs.set(k,String(v));if(k==='id'){this.id=String(v);nodes.set('#'+this.id,this);}if(k==='class')this.className=String(v);if(k.startsWith('data-'))this.dataset[dataKey(k)]=String(v);if(k==='value')this.value=String(v);if(['hidden','disabled','open'].includes(k))this[k]=true;},
      getAttribute(k){if(k==='class')return this.className||null;if(k.startsWith('data-'))return this.dataset[dataKey(k)]??null;return attrs.get(k)??null;},
      removeAttribute(k){attrs.delete(k);if(k.startsWith('data-'))delete this.dataset[dataKey(k)];if(['hidden','disabled','open'].includes(k))this[k]=false;},hasAttribute(k){return this.getAttribute(k)!==null;},
      matches(selector){return matches(this,selector);},querySelector(selector){return descendants(this).find(child=>matches(child,selector))||null;},querySelectorAll(selector){return descendants(this).filter(child=>matches(child,selector));},
      closest(selector){let current=this;while(current){if(matches(current,selector))return current;current=current.parentElement;}return null;},contains(child){let current=child;while(current){if(current===this)return true;current=current.parentElement;}return false;},
      append(...items){for(const item of items)this.appendChild(typeof item==='string'?textNode(item):item);},appendChild(child){return this.insertBefore(child,null);},
      insertBefore(child,reference){if(child.parentElement)child.parentElement.removeChild(child);const index=reference?this.childNodes.indexOf(reference):-1;child.parentElement=this;child.removed=false;if(index<0)this.childNodes.push(child);else this.childNodes.splice(index,0,child);return child;},
      removeChild(child){const index=this.childNodes.indexOf(child);if(index>=0){this.childNodes.splice(index,1);child.parentElement=null;}return child;},
      replaceChildren(...children){for(const child of this.childNodes)child.parentElement=null;this.childNodes=[];this.append(...children);},
      prepend(...children){for(const child of children.reverse())this.insertBefore(child,this.childNodes[0]||null);},remove(){this.parentElement?.removeChild(this);this.removed=true;},
      replaceWith(child){const parent=this.parentElement;if(parent){parent.insertBefore(child,this);parent.removeChild(this);}this.replacedBy=child;},
      scrollIntoView(){},scrollTo({top=0}={}){this.scrollTop=top;},click(){},pause(){this.paused=true;},
      getBoundingClientRect:()=>({x:40,y:120,left:40,top:120,width:180,height:40,right:220,bottom:160}),
      focus(){box.document.activeElement=this;},blur(){if(box.document.activeElement===this)box.document.activeElement=null;},
      setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b;},select(){this.selectionStart=0;this.selectionEnd=this.value.length;},
      showModal(){this.open=true;},close(){this.open=false;},addEventListener:(type,fn)=>events.set(key+':'+type,fn),removeEventListener:(type)=>events.delete(key+':'+type)
    };
    Object.defineProperties(n,{
      children:{get(){return this.childNodes.filter(child=>child.nodeType===1);}},parentNode:{get(){return this.parentElement;}},firstChild:{get(){return this.childNodes[0]||null;}},firstElementChild:{get(){return this.children[0]||null;}},
      nextElementSibling:{get(){const siblings=this.parentElement?.children||[],index=siblings.indexOf(this);return siblings[index+1]||null;}},
      innerHTML:{configurable:true,get(){return this.childNodes.map(child=>child.outerHTML).join('');},set(value){this.htmlWrites++;parse(this,String(value));}},
      textContent:{get(){return this.childNodes.map(child=>child.textContent).join('');},set(value){this.textWrites++;this.replaceChildren(textNode(String(value)));}},
      className:{get:()=>[...classes].join(' '),set:value=>{classes.clear();String(value).split(/\s+/).filter(Boolean).forEach(k=>classes.add(k));}},
      outerHTML:{get(){const values=new Map(attrs);if(this.className)values.set('class',this.className);const attributes=[...values].map(([name,value])=>` ${name}="${encode(value)}"`).join('');return `<${this.tagName.toLowerCase()}${attributes}>${voidTags.has(this.tagName)?'':this.innerHTML+'</'+this.tagName.toLowerCase()+'>'}`;}}
    });
    if(n.tagName==='TEMPLATE'){
      n.content=element('fragment','fragment:'+key);n.content.nodeType=11;
      Object.defineProperty(n,'innerHTML',{configurable:true,get(){return this.content.innerHTML;},set(value){this.htmlWrites++;parse(this.content,String(value));}});
    }
    nodes.set(key,n);return n;
  }
  function all(selector){const seen=new Set();return [...nodes.values()].filter(candidate=>{if(seen.has(candidate))return false;seen.add(candidate);let root=candidate;while(root.parentElement)root=root.parentElement;if(root.removed||(!root.key.startsWith('#')&&root.key!=='body'))return false;return matches(candidate,selector);});}
  function node(key){
    if(key==='#projectSelect'||key==='#simpleBrief')return null;
    if(nodes.has(key))return nodes.get(key);const found=all(key)[0];if(found)return found;
    const n=element(key==='body'?'body':key.includes('Input')?'textarea':'div',key);if(/^#[\w-]+$/.test(key))n.setAttribute('id',key.slice(1));return n;
  }
  class FormDataDouble{
    constructor(form){this.values=Array.isArray(form?.entries)?form.entries.map(row=>[...row]):[];}
    entries(){return this.values[Symbol.iterator]();}get(key){return this.values.find(([name])=>name===key)?.[1]??null;}
    append(key,value){this.values.push([key,value]);}has(key){return this.values.some(([name])=>name===key);}
  }
  class EventSourceDouble{
    constructor(url){this.url=url;this.events={};this.closed=0;streams.push(this);}
    addEventListener(name,callback){this.events[name]=callback;}
    close(){this.closed++;}
  }
  const serverProjects=new Map([['current',project()],['other',project('other',{updated_at:'2026-12-12T01:00:00Z'})]]);
  const serverJobs=plain(jobs);
  async function normal(path,options={}){
    const method=options.method||'GET',data=options.data||{};
    if(path.startsWith('/bootstrap')){
      const id=new URL(path,'https://ui-test.invalid').searchParams.get('project_id')||'current';
      return {project:plain(serverProjects.get(id)||serverProjects.values().next().value||null),projects:plain([...serverProjects.values()]),jobs:plain(serverJobs),actors:[],assets:[],topics:[],knowledge:[],reviews:[],versions:[],settings:plain(box.initial.settings),capabilities:plain(box.initial.capabilities)};
    }
    if(path.endsWith('/conversation')&&method==='PATCH'){
      const id=decodeURIComponent(path.split('/')[2]),p=serverProjects.get(id);
      if(!p)throw Object.assign(new Error('作品不存在'),{status:404});
      if(data.expected_version!==p.conversation_version)throw Object.assign(new Error('对话信息已更新，请重试'),{status:409});
      const updated={...p,conversation_version:p.conversation_version+1,conversation_updated_at:'2026-12-12T04:00:00Z'};
      if('title' in data)updated.conversation_title=data.title.trim();
      if('pinned' in data)updated.pinned_at=data.pinned?'2026-12-12T04:00:00Z':null;
      serverProjects.set(id,updated);
      return {project_id:id,conversation_title:updated.conversation_title,pinned_at:updated.pinned_at,conversation_version:updated.conversation_version,conversation_updated_at:updated.conversation_updated_at};
    }
    if(/^\/projects\/[^/]+$/.test(path)&&method==='GET'){
      const id=decodeURIComponent(path.slice('/projects/'.length)),p=serverProjects.get(id);
      if(!p)throw Object.assign(new Error('作品不存在'),{status:404});return plain(p);
    }
    if(/^\/projects\/[^/]+$/.test(path)&&method==='DELETE'){
      const id=decodeURIComponent(path.slice('/projects/'.length)),p=serverProjects.get(id);
      if(!p)throw Object.assign(new Error('作品不存在'),{status:404});
      serverProjects.delete(id);
      return {ok:true,project:{...plain(p),deleted_at:'2026-12-12T04:00:00Z'},next_project_id:[...serverProjects.keys()][0]||null};
    }
    if(path==='/jobs'&&method==='POST'){
      const created=job('job_submitted_'+(serverJobs.length+1),{project_id:data.project_id,kind:data.kind,status:'queued',options:plain(data.options||{}),project_revision:data.expected_revision});
      serverJobs.unshift(created);return plain(created);
    }
    if(path==='/jobs')return plain(serverJobs);
    if(path.startsWith('/inspiration'))return {items:[{id:'safe',kind:'口播',title:'新灵感',message:'做一条新内容'}],day_key:'2026-12-12'};
    throw new Error(`Unexpected ${method} ${path}`);
  }
  async function apiTransport(path,options={}){
    requests.push({path,method:options.method||'GET',...(options.data?{data:plain(options.data)}:{})});
    return transport?transport(path,options,normal):normal(path,options);
  }
  class FakeDate extends Date{constructor(...args){super(...(args.length?args:[epoch+clock]));}static now(){return epoch+clock;}}
  box={console,crypto:globalThis.crypto,URL,Blob,structuredClone,AbortController,DOMException,Date:FakeDate,FormData:FormDataDouble,
    setTimeout:(fn,delay)=>schedule(fn,delay),clearTimeout:id=>timers.delete(id),setInterval:()=>0,clearInterval(){},
    requestAnimationFrame:fn=>schedule(fn,16,true),cancelAnimationFrame:id=>timers.delete(id),performance:{now:()=>clock},
    document:{activeElement:null,hidden:false,body:node('body'),documentElement:{clientWidth:1280,clientHeight:900},querySelector:node,querySelectorAll:all,createElement:tag=>element(tag,'created:'+tag+':'+nodes.size),createTextNode:textNode,addEventListener:(type,fn)=>events.set(type,fn),removeEventListener:type=>events.delete(type)},
    window:{innerWidth:1280,innerHeight:900,addEventListener:(type,fn)=>events.set('window:'+type,fn),matchMedia:query=>({matches:query.includes('prefers-reduced-motion')?reducedMotion:false}),EventSource:EventSourceDouble,requestAnimationFrame:fn=>schedule(fn,16,true),cancelAnimationFrame:id=>timers.delete(id),CloudExport:{support:()=>({ok:true,engine:'frame',container:'mp4'}),describeEncoding:()=>({label:'MP4'})}},
    CloudExport:{inspectMedia:async()=>({width:320,height:240,duration:0})},
    localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,String(value)),removeItem:key=>storage.delete(key)},
    apiTransport,initial:{project:project(),projects:plain([...serverProjects.values()]),jobs:plain(jobs),actors:[],assets:[],topics:[],knowledge:[],reviews:[],versions:[],
      settings:{llm:{model:'text-model',api_key_configured:true},tts:{api_key_configured:true},happywan:{api_key_configured:true}},
      capabilities:{llm:{configured:true,supported:true},tts:{configured:true,supported:true},happywan:{configured:true,supported:true}}}
  };
  box.window.CloudCaseIntent=CloudCaseIntent;
  box.document.body.dataset.theme='dark';
  vm.createContext(box);vm.runInContext(source,box);
  const run=code=>vm.runInContext(code,box);
  run(`Object.assign(state,initial);state.view='create';state.advancedEditor=false;api=apiTransport;queueSave=()=>{};toast=()=>{};preparePipelineAudio=()=>null;advanceQueue=async()=>{};handleCreativeFollowups=async()=>{};`);
  async function tick(ms=16){
    const until=clock+ms;let turns=0;
    while(true){const next=[...timers.entries()].filter(([,timer])=>timer.due<=until).sort((a,b)=>a[1].due-b[1].due||a[0]-b[0])[0];if(!next)break;
      assert(++turns<10000,'UI timers must terminate within a bounded advance');
      const [id,timer]=next;timers.delete(id);clock=timer.due;timer.fn(timer.frame?clock:undefined);await Promise.resolve();
    }
    clock=until;await Promise.resolve();await Promise.resolve();
  }
  return {run,plain:code=>plain(run(code)),node,nodes,events,requests,streams,timers,box,serverProjects,serverJobs,normal,tick,
    now:()=>clock,setTransport(fn){transport=fn;},posts(path){return requests.filter(r=>r.method==='POST'&&r.path===path);},
    event(name,data,id='event-'+(requests.length+clock)){const stream=streams.at(-1);assert(stream?.events[name],`No ${name} stream listener`);const index=serverJobs.findIndex(row=>row.id===data.id);if(index<0)serverJobs.unshift(plain(data));else serverJobs[index]=plain(data);stream.events[name]({lastEventId:id,data:JSON.stringify({job:data})});}
  };
}

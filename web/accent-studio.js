'use strict';
// The editor keeps anchors on the source clock. A companion track plays on the output clock.
window.AccentStudio=(()=>{
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const ms=x=>Math.round(x*1000)/1000;
  const find=id=>window.AccentFX.effects.find(e=>e.id===id);
  const names={hit:'重击',sweep:'掠光',click:'快门',pop:'气泡',flick:'翻页',pulse:'回声'};
  const shapes={
    hit:'M2 24H9L15 19L18 30L21 5L25 40L29 12L33 30L37 19L41 25L48 24',
    sweep:'M5 14Q38 15 45 4Q36 21 10 22M14 30Q38 28 44 18Q37 37 6 38',
    click:'M6 16V7H16M34 7H44V16M44 32V41H34M16 41H6V32M37 24A12 12 0 1 1 13 24A12 12 0 1 1 37 24M22 20L30 24L22 28Z',
    pop:'M31 29A12 12 0 1 1 7 29A12 12 0 1 1 31 29M16 22L13 25M42 13A6 6 0 1 1 30 13A6 6 0 1 1 42 13M41 25V33M37 29H45M9 5V13M5 9H13',
    flick:'M7 15L33 6L43 34L17 43ZM10 22L6 37L14 39M29 38Q35 34 32 28L43 34M15 20L31 15M17 25L28 21',
    pulse:'M21 24A4 4 0 1 0 29 24A4 4 0 1 0 21 24M16 15Q6 24 16 33M34 15Q44 24 34 33M10 9Q-5 24 10 39M40 9Q55 24 40 39'
  };
  function markup(btn,inp,icon){
    const act=(key,text,extra='')=>btn('ac-'+key,text,extra);
    return '<section id="pcAccent" hidden>'+
      '<div class="ac-switch">'+act('page','声画卡点','data-mix="0"')+act('page','声音混合','data-mix="1"')+'</div>'+
      '<div id="acCompose"><div class="ac-auto"><select id="acMode" aria-label="跟着什么加效果"><option value="mix">台词和节拍</option><option value="story">优先台词</option><option value="beat">优先节拍</option></select>'+
      '<select id="acDensity" aria-label="卡点密度"><option value="low">少些</option><option value="mid" selected>适中</option><option value="high">密集</option></select>'+
      act('auto',icon('spark')+'帮我排','class="pc-primary"')+'</div>'+
      '<div class="ac-title"><b id="acTitle">点效果，加在播放位置</b><select id="acJump" aria-label="按台词和时间跳到卡点"></select>'+act('sub','选字幕')+'</div>'+
      '<div id="acLooks">'+window.AccentFX.effects.map(m=>act('kind','<svg viewBox="0 0 50 48" aria-hidden="true"><path d="'+shapes[m.id]+'"/></svg><span>'+names[m.id]+'</span>',
      'data-kind="'+m.id+'" style="--tint:'+m.color+'" title="'+m.desc+'"')).join('')+'</div>'+
      '<p id="acHint"></p><div class="pc-sliders">'+inp('FxGain','音效',0,100,1)+inp('Power','画面',0,100,1)+'</div></div>'+
      '<div id="acMix" hidden><div class="ac-track"><b id="acTrack"></b><small id="acDuration"></small></div>'+
      '<input type="file" hidden id="acBed" accept=".wav,.aac,.mp3,.ogg,.flac,.m4a">'+
      '<div class="pc-tools">'+act('bed',icon('plus')+'选伴音')+act('drop','移除伴音')+'</div>'+
      '<div class="pc-sliders">'+inp('Original','原声',0,100,1)+inp('Volume','伴音',0,100,1)+'</div>'+
      '<label class="ac-choice"><input type="checkbox" id="acDuck">有人说话时压低伴音</label>'+
      '<label class="ac-choice">伴音从第 <input id="acOffset" aria-label="伴音起始秒数" type="number" min="0" step=".01"> 秒开始取</label>'+
      '<p>可拖入你自己的音频，最长 5 分钟、最大 30 MB。伴音从成片开头播放一次。根据原声音量避让，嘈杂片段也可能触发。</p></div>'+
      '<div class="pc-tools ac-save">'+act('save','存方案')+act('load','套方案')+'</div></section>';
  }
  function controls(btn,icon){
    return '<div class="pc-tools" id="acPoint" hidden>'+
      btn('ac-prev',icon('chevron-left'),'aria-label="上一个卡点"')+
      '<span id="acIndex"></span>'+btn('ac-next',icon('chevron-right'),'aria-label="下一个卡点"')+
      '<input type="number" step=".01" min="0" id="acTime" aria-label="卡点在原片中的时间（秒）">'+
      btn('ac-play','听这拍')+btn('ac-snap','吸附','title="拖动时靠近节拍或台词开头会吸附"')+'</div>';
  }
  function envelope(buffer){
    if(!buffer)return [];
    const track=buffer.getChannelData(0),bins=4096,arr=new Float32Array(bins);
    for(let i=0;i<track.length;i+=7){
      const j=Math.floor(i*bins/track.length);arr[j]=Math.max(arr[j],Math.abs(track[i]));
    }
    const peak=Math.max(.002,...arr);
    return arr.map(v=>Math.sqrt(v/peak));
  }
  function arrangeTimes(beats,bed,offset,map){
    if(!bed)return beats.map(b=>b.time).filter(t=>t>=0&&t<map.duration);
    return beats.filter(b=>b.time>=offset&&b.time<offset+map.length).map(b=>map.sourceAt(b.time-offset));
  }
  function adjust(marks,i,time,duration){
    const a=marks[i-1],z=marks[i+1],min=a?a.t+.08:0,max=z?z.t-.08:Math.max(min,duration-.001);
    return clamp(ms(time),min,max);
  }
  function open(ui){
    const {q,all,b,d,note,show,run,live,pause,play,seek,update,snapshot,error,graph}=ui;
    const aa=window.AccentAudio,ap=window.AccentPlan;
    let selected=0,kind='hit',mixPage=false,snap=true,speech,ctx,preview;
    let slider,bounds=[],sources=new WeakMap();
    const act=k=>b('ac-'+k);
    const current=()=>snapshot().state.marks[selected];
    const active=()=>snapshot().tab===3;
    const audioFor=({bed})=>bed?.buffer||speech;
    const info=state=>sources.get(audioFor(state));
    function reset(){
      selected=0;kind='hit';mixPage=false;speech=null;bounds=[];slider=null;
      sources=new WeakMap();stop();
    }
    function stop(){preview?.dispose();preview=null;}
    function close(){reset();ctx?.close().catch(()=>{});ctx=null;}
    const params=(state,muted=false)=>({...state,bed:state.bed?.buffer||null,speech,original:muted?0:state.original});
    function mix(state,muted){
      const sound=state.marks.some(m=>m.gain>0)||state.bed&&state.volume;
      if(!sound&&(muted||state.original===100))return;
      return (pcm,map,signal)=>aa.mix(pcm,map,signal,params(state,muted));
    }
    function prepare(){
      stop();
      const {state,map,muted,raw,video}=snapshot();
      video.volume=raw?1:state.original/100;
      if(raw||muted||(!state.bed&&!state.marks.some(m=>m.gain)))return;
      ctx??=new AudioContext();
      ctx.resume().catch(()=>{if(live())note('浏览器没有允许试听，请点播放再试一次。',true);});
      preview=aa.preview(ctx,map,params(state));
    }
    function switchPage(value){
      mixPage=value;
      for(const el of all('[data-mix]'))el.setAttribute('aria-pressed',String(+el.dataset.mix===Number(value)));
      q('#acMix').hidden=!value;q('#acCompose').hidden=value;
    }
    function sync(){
      const {state,tab,map}=snapshot(),{marks,bed}=state,on=tab===3;
      d.classList.toggle('pc-accents',on);
      q('.pc-point').hidden=on;q('#acPoint').hidden=!on;
      q('.pc-top strong').textContent=on?'声画卡点':'变速曲线';
      b('reset').textContent=on?'清空':'还原';b('reset').disabled=on&&!marks.length;
      b('add').disabled=on&&marks.length>=32;
      q('#pcPlot').setAttribute('aria-label',on?'声画卡点，横轴是原片时间，选中彩色标记可拖动':'速度曲线。横向是原片时间，纵向是倍速。');
      if(!on)return;
      selected=clamp(selected,0,Math.max(0,marks.length-1));
      const m=marks[selected];
      if(m)kind=m.kind;
      b('remove').disabled=!m;
      switchPage(mixPage);
      q('#acIndex').textContent=(m?selected+1:0)+' / '+marks.length;
      q('#acTime').disabled=!m;q('#acTime').value=m?ms(m.t):'';
      act('prev').disabled=!selected;act('next').disabled=selected+1>=marks.length;
      act('play').disabled=!m;act('snap').setAttribute('aria-pressed',String(snap));
      const jump=q('#acJump');
      jump.hidden=!m;q('#acTitle').hidden=!!m;
      if(jump._list!==marks||jump._cues!==state.cues||jump._points!==state.points){
        jump._list=marks;jump._cues=state.cues;jump._points=state.points;
        jump.replaceChildren();
        marks.forEach((item,i)=>{
          const cue=state.cues.find(r=>item.t>=r.start-.045&&item.t<r.end);
          const label=map.outputAt(item.t).toFixed(2)+' 秒 · '+(cue?cue.text.slice(0,42):item.reason);
          jump.add(new Option(label,i));
        });
      }
      if(m){jump.value=selected;jump.title=jump.selectedOptions[0].text;}
      act('sub').textContent=state.cues.length?state.cues.length+' 句台词':'选字幕';
      q('#acHint').textContent=m?(m.reason||'手动添加')+' · '+find(kind).desc:'可以先点「帮我排」，或在想加效果的地方按 M。';
      for(const el of all('[data-kind]'))el.setAttribute('aria-pressed',String(!!m&&el.dataset.kind===kind));
      for(const [id,value,disabled] of [['FxGain',m?.gain??35,!m],['Power',m?.power??55,!m],['Original',state.original,false],['Volume',state.volume,!bed]]){
        const el=q('#pc'+id);el.value=value;el.nextElementSibling.textContent=value+'%';el.disabled=disabled;
      }
      q('#acDuck').checked=state.duck;q('#acOffset').value=state.offset;
      q('#acTrack').textContent=bed?bed.name:'给这条片子加伴音';
      q('#acDuration').textContent=bed?'可用 '+(bed.buffer.duration-state.offset).toFixed(2)+' 秒 · 成片 '+map.length.toFixed(2)+' 秒':'原声、伴音和每一处音效可以分别调。';
      act('drop').disabled=q('#acOffset').disabled=q('#acDuck').disabled=!bed;
      const meta=info(state),beats=meta?.beats||[];
      bounds=[...arrangeTimes(beats,bed,state.offset,map),...state.cues.map(v=>v.start)].sort((a,b)=>a-b);
      q('#acGuide').textContent=(bed?'伴音':'原声')+(beats.length?' · '+beats.length+' 处声音起点':'')+' · 拖动彩色标记微调，按 M 加点';
    }
    function draw(c,{w,h,dx,x,span},left,peaks){
      const {state,map}=snapshot(),{bed,marks}=state,meta=info(state);
      const compact=h<75,rows=bed?2:1,axis=compact?12:17,top=compact?6:11;
      const height=(h-axis-top)/rows;
      c.save();c.font='11px system-ui';c.textBaseline='middle';
      const bar=(v,start,end,tint,wide=1)=>{c.fillStyle=tint;c.fillRect(Math.round(v),start,wide,end-start);};
      const steps=w>580?8:4;
      for(let i=0;i<=steps;i++){
        const at=left+i*span/steps,px=x(at);
        bar(px,top,h-axis,'#828fbd25');
        c.textAlign='center';c.fillStyle='#b6c4df';c.fillText(Number(at.toFixed(span>15?1:2))+'s',Math.min(px,w-19),h-axis/2);
      }
      c.save();c.beginPath();c.rect(dx,0,w-dx-13,h-axis+1);c.clip();
      for(const v of bounds)if(v>=left&&v<=left+span)bar(x(v),top,h-axis,'#e7ebff35');
      c.restore();
      for(let r=0;r<rows;r++){
        const cy=top+height*(r+.5),color=r?'#aba3ff':'#74ebcc';
        c.textAlign='left';c.fillStyle=color;c.fillText(r?'伴音':'原声',6,cy);
        c.fillStyle=color+'16';c.fillRect(dx,top+r*height+1,w-dx-14,height-2);
        const amp=r?meta?.wave:peaks;
        for(let col=dx;col<w-14;col+=3){
          const t=left+(col-dx)*span/(w-dx-14);
          const pos=r?(map.outputAt(t)+state.offset)/bed.buffer.duration:t/map.duration;
          if(pos>=1)break;
          const size=Math.max(.7,(amp?.[Math.floor(pos*amp.length)]||0)*height*.46);
          bar(col,cy-size,cy+size,color+'a1',1.8);
        }
      }
      const mark=(m,i)=>{
        const px=x(m.t),col=find(m.kind).color,sel=i===selected;
        if(px<dx-1||px>w-12)return;
        const wide=!compact&&w>490&&(sel||!marks[i+1]||x(marks[i+1].t)-px>47);
        const ww=wide?38:15,hh=compact?13:17,start=clamp(px-ww/2,0,w-ww);
        bar(px,4,h-axis,sel?'#fff':col,sel?2:1);
        c.fillStyle=col;c.beginPath();c.roundRect(start,2,ww,hh,4);c.fill();
        if(sel){c.strokeStyle='#fff';c.lineWidth=1.8;c.stroke();}
        c.textAlign='center';c.fillStyle='#101323';c.fillText(wide?names[m.kind]:String(i+1),start+ww/2,2+hh/2);
      };
      marks.forEach((m,i)=>{if(i!==selected)mark(m,i);});
      if(marks[selected])mark(marks[selected],selected);c.restore();
    }
    function select(i,go=true){
      pause();selected=i;sync();graph();
      const m=current();
      if(go&&m)seek(m.t);
    }
    function changed(change,merge=false){
      const {state}=snapshot();
      if(!state.marks[selected])return;
      update({marks:state.marks.map((m,i)=>i===selected?{...m,...change}:m)},null,merge);
    }
    function move(value,merge=false,dist=0){
      if(!Number.isFinite(value))throw Error('请输入秒数。');
      const {state,map}=snapshot();
      if(!current())return;
      if(snap&&dist){
        let delta=dist,target=value;
        for(const v of bounds)if(Math.abs(v-value)<delta){target=v;delta=Math.abs(v-value);}
        value=target;
      }
      const t=adjust(state.marks,selected,value,map.duration);
      if(t!==current().t)changed({t,reason:'手动调整'},merge);
      seek(t);
    }
    function pointer(e,plot,{x,time,span,w}){
      const box=plot.getBoundingClientRect(),here=e.clientX-box.left;
      const {state}=snapshot(),nearest=state.marks.reduce((r,m,i)=>{
        const delta=Math.abs(x(m.t)-here);
        return delta<r.delta?{i,delta}:r;
      },{i:-1,delta:e.pointerType==='touch'?17:10});
      if(nearest.i<0)seek(time(here));else select(nearest.i);
      plot.setPointerCapture(e.pointerId);
      let moved=false;
      return {id:e.pointerId,move:p=>{
        if(!live()||p.pointerId!==e.pointerId||!active())return;
        const pos=time(p.clientX-box.left);
        if(nearest.i<0)return seek(pos);
        if(!moved&&Math.abs(p.clientX-e.clientX)<3)return;
        const before=current();
        move(pos,moved,span*7/w);if(before!==current())moved=true;
      }};
    }
    function add(id=kind){
      const {state,t,map,playing,raw,video}=snapshot(),marks=state.marks.slice(),rolling=playing&&!raw;
      const at=clamp(ms(rolling?video.currentTime:t),0,map.duration-.001);
      const near=marks.findIndex(m=>Math.abs(m.t-at)<.08-1e-8);
      if(near>=0){if(!rolling)select(near);note('这里已有卡点。点效果可替换它，或先移动播放位置。');return;}
      if(marks.length>=32)throw Error('这条片子最多 32 个卡点。');
      const m={kind:id,t:at,gain:35,power:58,reason:'手动添加'};
      marks.push(m);marks.sort((a,b)=>a.t-b.t);selected=marks.indexOf(m);
      mixPage=false;
      if(rolling){
        ui.tap(marks);note('已记下第 '+(selected+1)+' 拍，继续按 M 或点「加点」。');return;
      }
      update({marks});seek(at);
      note('已添加「'+names[id]+'」。点「听这拍」试听，音效和画面可分开调。');
    }
    function attach(file){
      return run('读取伴音',async signal=>{
        const buffer=await aa.decode(file,signal);
        if(!live()||signal.aborted)return;
        sources.set(buffer,{wave:envelope(buffer)});
        mixPage=true;ui.pane(3);
        update({bed:{file,name:file.name,buffer},offset:0});
        note('伴音已就位。去「声画卡点」点「帮我排」，可以跟着它加效果。');
      });
    }
    function auto(){
      const {state,map}=snapshot(),{cues,bed,marks,offset}=state;
      const mode=q('#acMode').value,density=q('#acDensity').value;
      const go=()=>run('分析节拍和台词',async signal=>{
        if(!bed&&!speech)await ui.waitWave();
        if(!live()||signal.aborted)return;
        const buffer=audioFor(state),meta=info(state)||{};
        if(buffer&&!meta.beats){
          meta.beats=await ap.detect(buffer,signal);
          if(!live()||signal.aborted)return;
          sources.set(buffer,meta);
        }
        const next=ap.arrange({map,cues,beats:meta.beats||[],offset,source:bed?'bed':'video',mode,density});
        if(!next.length)throw Error('没找到合适的位置，可以自己加点。');
        selected=0;update({marks:next});seek(map.sourceAt(Math.min(map.length,map.outputAt(next[0].t)+.11)));
        note('排了 '+next.length+' 处。点「听这拍」试听，拖动标记微调。');
      });
      return marks.length?show('重新排卡点？','将替换现有的 '+marks.length+' 处卡点。曲线和伴音不变，可以撤销。','重新排',go):go();
    }
    function handle(k,el){
      if(k==='ac-page'){switchPage(el.dataset.mix==='1');q('#pcBody').scrollTop=0;return;}
      if(k==='ac-bed'){pause();q('#acBed').click();return;}
      if(k==='ac-drop'){update({bed:null,offset:0});note('已移除伴音，卡点保留。');return;}
      if(k==='ac-load')return b('apply').click();
      if(k==='ac-save')return b('plan').click();
      if(k==='ac-sub')return b('sub').click();
      if(k==='ac-auto')return auto();
      if(k==='ac-snap'){snap=!snap;sync();note(snap?'拖动标记时会靠近节拍或台词开头。':'已关闭吸附。');return;}
      if(k==='add')return add();
      const {state,map}=snapshot(),{marks}=state,m=current();
      if(k==='ac-kind'){
        const id=el.dataset.kind;
        if(!m)return add(id);
        changed({kind:id});seek(map.sourceAt(Math.min(map.length,map.outputAt(m.t)+.105)));
        note('已换成「'+names[id]+'」。点「听这拍」看完整效果。');return;
      }
      if(!m)return;
      if(k==='remove'){update({marks:marks.filter((_,i)=>i!==selected)});if(current())seek(current().t);else b('add').focus({preventScroll:true});return;}
      if(k==='reset'){update({marks:[]});b('add').focus({preventScroll:true});note('卡点已清空。点撤销可恢复。');return;}
      if(k==='ac-next'||k==='ac-prev')return select(clamp(selected+(k==='ac-next'?1:-1),0,marks.length-1));
      if(k==='ac-play'){
        const s=map.outputAt(m.t);ui.edited();
        return play(map.sourceAt(Math.max(0,s-.42)),map.sourceAt(Math.min(map.length,s+1.12)));
      }
    }
    const ready=()=>live()&&active()&&q('#pcModal').hidden;
    q('#acJump').onchange=e=>{if(ready())select(+e.target.value);};
    q('#acBed').onchange=e=>{
      const f=e.target.files[0];e.target.value='';
      if(f&&ready())attach(f);
    };
    q('#acTime').onchange=e=>{if(ready())try{move(e.target.valueAsNumber);}catch(err){sync();error(err);}};
    q('#acDuck').onchange=e=>{if(ready())update({duck:e.target.checked});};
    q('#acOffset').onchange=e=>{
      if(!ready())return;
      const v=e.target.valueAsNumber;
      if(!Number.isFinite(v)||v<0||v>=snapshot().state.bed.buffer.duration){sync();note('请填伴音范围内的起始秒数。',true);return;}
      update({offset:v});note('伴音起点已改。想让卡点跟着变，点「帮我排」。');
    };
    for(const key of ['gain','power','volume','original']){
      const el=q(key==='gain'?'#pcFxGain':'#pc'+key[0].toUpperCase()+key.slice(1));
      el.oninput=()=>{
        if(!ready())return;
        const data={[key]:el.valueAsNumber};
        if(key==='gain'||key==='power')changed(data,slider===el);else update(data,null,slider===el);
        slider=el;
      };
      el.onblur=el.onchange=()=>{slider=null;};
    }
    function settings(){
      return {selected:clamp(selected,0,Math.max(0,snapshot().state.marks.length-1)),kind,snap,mixPage,
        mode:q('#acMode').value,density:q('#acDensity').value};
    }
    function restore(settings,bed){
      ({selected,kind,snap,mixPage}=settings);
      q('#acMode').value=settings.mode;q('#acDensity').value=settings.density;
      if(bed)sources.set(bed.buffer,{wave:envelope(bed.buffer)});
    }
    return {handle,sync,draw,pointer,reset,close,mix,prepare,stop,attach,settings,restore,
      voice:pcm=>{speech=pcm;},start:s=>preview?.start(s),tick:s=>preview?.sync(s)};
  }
  return {open,markup,controls,arrangeTimes,adjust,envelope};
})();

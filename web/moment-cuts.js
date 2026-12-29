// A suggestion points to source IDs, never to array positions in a reordered cut.
// Speech and durations come from the existing cut. No media or script leaves the page.
window.MomentCuts=(()=>{
  'use strict';
  const tidy=x=>String(x??'').normalize('NFKC').toLowerCase().replace(/\s+/gu,'');
  const seconds=x=>Math.round(x*100)/100;
  function rank(rows,target=30,keyword=''){
    if(![15,30,60].includes(target))return [];
    const key=tidy(keyword);
    const cues=rows.map(r=>{
      const line=tidy(r.line);
      return {line,hit:key&&tidy(r.speaker).includes(key)||line.includes(key),
        question:/[?？]|为什么|怎么|到底|难道|凭什么|[吗呢][。!]?$/u.test(line),
        turn:/结果|没想到|可[是这他她我你]|反而|原来|却|说到底|但是|不过|其实|才发现|谁知道|偏偏|等等/u.test(line),
        tip:/先看|先别|记住|第一[步个条]|最后|关键|一定|别再|原因|所以|最重要|千万|办法|看清/u.test(line),
        number:/[0-9]|[一二三四五六七八九十百千万两]+[元天家次份个万亿秒]/u.test(line)};
    });
    const proposals=[];
    for(let i=0;i<rows.length;i++){
      const first=cues[i];
      if(!first.line)continue;
      let duration=0,matched=false,dialogue=false,turn=false,number=false,tip=false;
      for(let j=i;j<rows.length;j++){
        const row=rows[j],c=cues[j];
        if(!(row.duration>0&&Number.isFinite(row.duration)))break;
        duration=seconds(duration+row.duration);
        if(duration>target&&j!==i)break;
        matched||=c.hit;
        if(row.speaker&&rows[i].speaker&&row.speaker!==rows[i].speaker&&c.line)dialogue=true;
        turn||=c.turn;number||=c.number;tip||=c.tip;
        if(!matched||!c.line)continue;
        const tags=[];
        let score=0;
        if(first.question){tags.push('问句开场');score+=3;}
        if(first.turn){tags.push('转折开场');score+=1.7;}
        if(dialogue){tags.push('角色接话');score+=1.6;}
        if(turn&&!first.turn){tags.push('中间有转折');score+=2;}
        if(tip){tags.push('有具体提醒');score+=1.6;}
        if(number){tags.push('提到数字');score+=1;}
        if(!tags.length)tags.push('连续台词');
        if(c.question&&j+1<rows.length)score-=3;
        if(/[，,、:：…]$/u.test(c.line))score-=2;
        if(/^(因为|然后|于是|还|而且|至于|对[,.!]|所以)/u.test(first.line)&&i>0)score-=1.3;
        if(!/[。.!?？！]$/u.test(c.line))score-=.6;
        if(key&&first.hit)score+=1;
        score+=5*Math.min(1,duration/target);
        if(duration>target)score-=20;
        proposals.push({i,j,from:rows[i].index,to:row.index,duration,score,tags:tags.slice(0,3)});
      }
    }
    const picked=[];
    proposals.sort((a,b)=>b.score-a.score||b.duration-a.duration||a.i-b.i);
    for(const p of proposals){
      if(picked.length===3)break;
      if(picked.some(q=>p.i===q.i||
          Math.min(p.j,q.j)-Math.max(p.i,q.i)+1>.65*Math.min(p.j-p.i+1,q.j-q.i+1)))continue;
      picked.push(p);
    }
    return picked;
  }

  function open({rows,estimated,choose,origin,signal}){
    if(!rows?.length||signal?.aborted||document.querySelector('#momentCuts'))return;
    const dialog=document.createElement('dialog');dialog.id='momentCuts';
    dialog.setAttribute('aria-labelledby','mcHeading');
    dialog.innerHTML='<header><div><h2 id="mcHeading">挑片段</h2><p>按台词和时长试选，原片不会改动</p></div>'+
      '<button type="button" data-mc="close" aria-label="关闭挑片段">×</button></header>'+
      '<div class="mc-controls"><div role="group" aria-label="片段目标时长">'+[15,30,60].map(n=>'<button type="button" data-mc="length" data-n="'+n+'">'+n+' 秒</button>').join('')+
      '</div><input type="search" aria-label="指定台词或角色" maxlength="64" placeholder="想保留哪句话、哪个人？"></div>'+
      '<small role="status"></small><main aria-label="候选片段"></main>'+
      '<footer><span>按当前顺序选整镜，包含已跳过的镜头。头尾裁剪保留。</span><button type="button" data-mc="manual" aria-haspopup="dialog">自己选起止</button></footer>';
    const $=s=>dialog.querySelector(s),list=$('main'),query=$('input');
    const node=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e;};
    let target=15,items=[];
    function render(){
      for(const b of dialog.querySelectorAll('[data-n]'))b.setAttribute('aria-pressed',String(Number(b.dataset.n)===target));
      items=rank(rows,target,query.value);
      list.replaceChildren();list.scrollTop=0;
      $('small').textContent=items.length?'选出 '+items.length+' 段 · 点一段检查起止，再决定要不要剪':query.value.trim()?'没找到这句话或角色，试试短一点的词。':'缺少台词，可自己选起止镜头。';
      items.forEach((item,id)=>{
        const {i,j,duration,tags}=item,part=rows.slice(i,j+1),card=node('button','');
        card.type='button';card.setAttribute('aria-haspopup','dialog');card.dataset.mc='inspect';card.dataset.id=String(id);
        const label='第 '+(i+1)+(i===j?'':'–'+(j+1))+' 镜';
        const top=node('span','');top.className='mc-top';
        top.append(node('b',String.fromCharCode(65+id)),node('strong',label),
          node('time',(estimated?'约 ':'')+duration+' 秒'+(duration>target?' · 单镜超长':'')));
        const track=node('span','');track.className='mc-track';track.setAttribute('aria-hidden','true');
        const total=rows.reduce((sum,r)=>sum+r.duration,0);
        for(let k=0;k<rows.length;k++){
          const bar=node('i','');bar.style.flexGrow=String(rows[k].duration/total);
          bar.classList.toggle('mc-in',k>=i&&k<=j);track.append(bar);
        }
        const excerpt=r=>(r.speaker?r.speaker+'：':'')+r.line;
        const reasons=node('span','');reasons.className='mc-tags';
        const skipped=part.filter(r=>!r.keep).length;
        for(const tag of tags)reasons.append(node('em',tag));
        if(skipped)reasons.append(node('em',skipped+' 镜原已跳过'));
        reasons.append(node('b','看这段 →'));
        card.append(top,track,node('span',excerpt(rows[i])));
        if(i!==j)card.append(node('span',(j>i+1?'… ':'')+excerpt(rows[j])));
        card.append(reasons);list.append(card);
      });
    }
    const abort=()=>close(false);
    function close(refocus=true){
      signal?.removeEventListener('abort',abort);
      if(dialog.open)dialog.close();
      dialog.remove();
      if(refocus&&origin?.isConnected)origin.focus({preventScroll:true});
    }
    signal?.addEventListener('abort',abort,{once:true});
    dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    dialog.addEventListener('keydown',e=>{
      e.stopPropagation();
      if(e.key==='Escape'&&!e.isComposing){e.preventDefault();if(!e.repeat)close();}
    });
    query.addEventListener('input',e=>{e.stopPropagation();render();});
    dialog.addEventListener('click',e=>{
      e.stopPropagation();
      const b=e.target.closest('button');if(!b)return;
      const {mc,n,id}=b.dataset;
      if(mc==='close')close();
      if(mc==='length'){target=Number(n);render();}
      if(mc==='manual'||mc==='inspect'){
        const y=list.scrollTop;
        choose(items[id],applied=>{
          if(!dialog.open||signal?.aborted)return;
          if(applied)return close();
          if(b.isConnected)b.focus({preventScroll:true});
          list.scrollTop=y;
        });
      }
    });
    render();document.body.append(dialog);dialog.showModal();
    $('[aria-pressed=true]').focus({preventScroll:true});
  }
  return {rank,open};
})();

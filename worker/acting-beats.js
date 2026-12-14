import { CloudDrama } from './drama.js';

// Work backwards from a reply that changes the exchange. Give the storyboard
// artist a cue on the preceding line, not an expression for every sentence.
export const CloudActingBeats=(()=>{
  const turns=[
    [/[\p{Script=Han}\d](?:…+|——|\.{3})|(?:话到嘴边|话没说完|说到一半|欲言又止|改口|咽回去)/u,
      '下巴微抬，憋着一口气','顺着这口气急着接话，话断的地方让表情慢半拍变。对方别替他把话说完。'],
    [/(?:原来|这么说|合着|难怪|敢情|我弄错|我还以为|我看错|是我搞错|不对[，。！])/u,
      '目光折回刚才的落点','带着疑惑看第二眼，再放慢声音接话。别提前演成已经想通。'],
    [/(?:我拿什么|让我怎么|我怎么跟|要我怎么|得罪|丢人|脸往哪|还指着|我怕|就怕|砸手里|收不回来|舍不得)/u,
      '视线错开，嘴角抿紧','先让观众看到顾虑，再收低声音说出难处。对方等他把话讲完。'],
    [/(?:凭什么|难道|白纸黑字|明明|早就|谁说|那我也不能|你让我|哪儿不对|怎么算错|这还用)/u,
      '重心往前探了半寸','等末字落地就顶回去，沿用前倾的姿势。让不服气落在重音上，不加大音量。']
  ];
  const decision=[null,'肩膀沉下，目光定住','沿着这个视线落点开口，声音放稳。让原稿里的决定落到动作上，别把打算演成办成。'];
  const boundary=/换场|转场|切到|切至|画外|独白|旁白|回忆中|电话那头|电话里|背对|离场|走远|不在场|次日|翌日|第二天|数日后|另一个结局|分支重置/u;
  const directed=/闭眼|低头不语|不许动|不动声色|面无表情|毫无反应|保持原状|不得|禁止|锁定/u;

  function trigger(text){
    // prepare() assigns the reaction to the first split containing the word
    // in quotes. Reject repeated terms and terms spanning two paid shots.
    let pieces;
    try{pieces=CloudDrama.split([{text}]);}catch{return '';}
    const end=pieces.at(-1)?.text||'';
    const cue=text.match(/[\p{Script=Han}\d]+/gu)?.at(-1);
    if(!cue||cue.length<2||cue.length>14||!end.includes(cue)||text.indexOf(cue)!==text.lastIndexOf(cue)||
       /^(?:好吧|没错|是吧|对吧|对吗|是吗|行吗|好吗|知道了|我明白了|可以了)$/u.test(cue))return '';
    return cue;
  }
  function plan(lines){
    if(!Array.isArray(lines)||lines.length<2||lines.length>60||
      !Array.from(lines).every(r=>r&&typeof r.speaker==='string'&&r.speaker.trim()&&typeof r.text==='string'&&r.text.trim()&&r.text.length<=500)||
      new Set(lines.map(r=>r.speaker)).size!==2)return [];
    const options=[];
    for(let i=1;i<lines.length;i++){
      const before=lines[i-1],reply=lines[i];
      if(before.speaker===reply.speaker||before.scene_cut||reply.scene_cut||
        [before,reply].some(r=>r.locked||r.offscreen||boundary.test(r.action)||directed.test(r.action)))continue;
      const payoff=i>=lines.length-3&&/^(?:行[，。！]|好[，。！]|那就|先不|我来|我去|我这就|我先|等一下|等会儿|先别)/u.test(reply.text)&&
        !/[？?]/u.test(reply.text)&&/(?:我来|我去|我先|我这就|先不|先别|我自己|我亲自|改成|不签|不退|照发|我担|我负责)/u.test(reply.text);
      const kind=payoff?decision:turns.find(([pattern])=>pattern.test(reply.text));
      if(!kind)continue;
      const cue=trigger(before.text);
      if(!cue)continue;
      options.push({kind,i,cue,listener:reply.speaker});
    }
    // A turn of thought gets room to land before another reaction starts.
    const selected=[];
    for(const kind of [turns[0],decision,...turns.slice(1)]){
      const pick=o=>o.kind===kind&&selected.every(s=>Math.abs(s.i-o.i)>1);
      const match=kind===decision?options.findLast(pick):options.find(pick);
      if(match)selected.push(match);
      if(selected.length===3)break;
    }
    return selected.sort((a,b)=>a.i-b.i).map(({kind,i,cue,listener})=>({
      line:i,reply_line:i+1,listener,cue,
      interaction:'听者听到「'+cue+'」后，'+kind[1]+'。',
      continuity:kind[2]
    }));
  }
  return {plan};
})();

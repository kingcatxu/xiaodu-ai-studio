// These are reading cues, not a score. A precise business term or a repeated
// word can be exactly right. A writer may leave any suggestion unused.
export const CloudDialogueCraft=(()=>{
  const issues={
    assignment:['编剧要求进了台词','把范围留给编剧。人物手上正在办什么？让他点出那件事，把对方的手叫停。'],
    office:['对话像在开会','让对方马上能照这句话做件事。用当场看得见的东西、一个动词，保留必要的专业名称。'],
    handback:['最难的事谁来办','回到老板第一句求助。小都已经替他办了哪一步？如果还差一个答案，谁去问，怎么开口？'],
    certainty:['一句话替人下了定论','凭据能说明到哪一步？让另一个人试着找个相反的解释，别靠让人害怕的结果赢。'],
    echo:['接话只复述了上句','是听错了、故意装傻，还是想逼出一句承诺？没别的用意，就接着做事。'],
    lecture:['顾问连着讲了几层','让对手抓住其中最不服的一个词打断她。把能由手上动作交代的部分留给表演。'],
    yield:['老板突然服软','老板刚才那么坚持，改口时还想挽回什么？给他一个自己动手收回命令的机会。'],
    close:['结尾又讲了一遍道理','试着停在上一个决定上。还有没说完的代价，留在老板最后一个动作里。']
  };
  const groups=[
    ['assignment',/(?:只[核看对算演写]|只处理|只核对|就核)(?:这|同|昨|那|本|一).{0,9}(?:一笔|一批|一单|这一项|同一|昨晚)|本次委托范围|不引申|不推算|由您自行决定|不做.{0,5}(?:推论|断言)|不额外新增|只取道具/],
    ['office',/抓手|赋能|颗粒度|底层逻辑|形成闭环|闭环处理|风险敞口|落实到位|从.{1,8}层面来[看讲]|信息衔接|进行一个|确保.{1,8}合规性|目前来看|我先把.{0,8}分开讲|明确一下.{0,4}口径|按.{1,12}口径|同步推进|就此达成共识|从长远角度|综合研判/],
    ['certainty',/铁定|绝对不会|百分百|一定能|包在我身上|肯定得罚|必然导致|只能说明.{1,18}肯定/]
  ];
  const norm=text=>text.replace(/[\p{P}\s]/gu,'');
  function echo(a,b){
    if(!/^(所以|也就是说|[你您]是说|您的意思|你的意思|你说的|您想|你要|您是想)/.test(b)||!/[？?]$/.test(b))return false;
    const rest=norm(b.replace(/^(?:所以|也就是说|[你您]是说|您的意思|你的意思|你说的|您想|你要|您是想)(?:是)?/,'').replace(/[是的你您我了吧吗呢]/gu,''));
    if(rest.length<6)return false;
    const prior=norm(a).replace(/[是的你您我了吧吗呢]/gu,'');
    let overlap=0;
    for(let i=0;i<rest.length-1;i++)if(prior.includes(rest.slice(i,i+2)))overlap++;
    return overlap>=(rest.length-1)*.7;
  }
  function examine(lines){
    const results=[];
    if(!Array.isArray(lines))return results;
    const seen=new Set();
    for(const [i,row] of lines.entries()){
      const t=row?.text;
      if(typeof t!=='string'||!t.trim())continue;
      const prev=lines[i-1];
      const quoted=t.replace(/[“「『‘][^”」』’]*[”」』’]/gu,'');
      let reason=groups.find(([,p])=>p.test(quoted))?.[0];
      if(!reason&&row.speaker==='xiaodu'&&i>=lines.length-4&&
        /(?:你|您)(?:自己|自行)?(?:决定|看着办|去[问查谈]|定[，。；]|再跟.{1,6}确认)|我只负责.{0,8}(?:核对|提醒|列出)/.test(quoted))reason='handback';
      if(!reason&&i>=lines.length-2&&/(?:老板们|请记住|记住一句|所以说|大家一定要|这就是.{0,6}的重要性|养成.{0,5}好习惯)/.test(quoted))reason='close';
      if(!reason&&row.speaker!=='xiaodu'&&i>0&&/^(?:好[的吧]?|行|嗯)?[，。 ]*(?:我懂了|我明白了|听你的|就按你说的办|专业的事交给专业的人|你说得对)[。！!… ]*$/u.test(t))reason='yield';
      if(!reason&&row.speaker==='xiaodu'&&norm(t).length>=42&&(/首先|其次|第一[点条个，]|另外|因此|这意味着|分[两三]步|与此同时/.test(t)||(t.match(/[；;。]/g)||[]).length>=3))reason='lecture';
      if(!reason&&prev?.text&&prev.speaker!==row.speaker&&echo(prev.text,t))reason='echo';
      if(reason&&!seen.has(reason)){
        const [label,suggestion]=issues[reason];
        results.push({line:i+1,kind:reason,label,suggestion});
        seen.add(reason);
      }
    }
    return results.sort((a,b)=>Object.keys(issues).indexOf(a.kind)-Object.keys(issues).indexOf(b.kind)).slice(0,3).sort((a,b)=>a.line-b.line);
  }
  function notes(lines,locked=[]){
    return examine(lines).filter(n=>!locked.includes(n.line)).map(n=>({line:n.line,reason:n.label,try:n.suggestion}));
  }
  const read='table_read 标的是初稿里可试读的位置，只是建议。保留有意的复读、引用、行话和笑点。优先修最出戏的那一处，接住上句，再看下句还能否成立。数字、经办条件和未证实的事照旧。不要把审稿意见写进戏里。';
  function commission(request){
    const note=/关[了闭停门掉店]|开分店|续租|要不要|划算|能[省赚]|少亏|净赚|值不值|多花|降价|涨价|多赚|辞退/u.test(request)?
      '做选择的戏。让老板把两条路都真的试想一遍，做了这件事哪些钱才会多出或省下？有什么活、义务或顾客还在，换谁接？旧账只解释过去。不能确定的就说清缺哪个会改变决定的数，别重查已经知道的事实。':
      /客户|账期|尾款|垫款|欠款|催收|付款|合伙|股东|签字|回款|合作|收钱/u.test(request)?
      '人情挡事的戏。别让老板在保住关系和听话之间空选。顾问亲自替他谈一句最难谈的话，让观众听到原话。把能办的一件事立即往前推，暂时办不了的说清哪条事实还缺。不要让对方照预设结论签字，不虚构对方已答应。':
      '跟着老板原来的打算往后走一步，让他亲口说出自己不愿承受的结果。顾问当面办掉最棘手的半件事，剩下的选择由老板做。';
    return note+' 台词像两个人挤在同一张桌前办事。小都对事较真，给人留脸，关键处敢顶一句。让一件实物、一句气话到后面换个意思再回来。不要让她念分析报告，不能把真问题丢还给老板。最后一轮再问一次开场那件事，能否从他们刚刚做的事听见答案？这个检查不念给观众。';
  }
  const edit='听这一场最过瘾的一来一回。如果谁都能把这句话挪到另一场戏里说，换成只有这个人、此刻、对这个对手才会说的话。把会场上的抽象词换成老板行里的叫法。别把有火气的争执修成礼貌问答。结尾让人物做选择，别把委托里要求的范围、语气和评语念出来。';
  // A second read is opt-in and uses the original draft, not the user's
  // source references. No extra provider request is added to any job.
  function rehearsal(payload){
    const original=payload.original_script?.body;
    const request=[payload.revision_note,payload.user_message].filter(Boolean).join(' ');
    if(!original||typeof original!=='string'||!payload.revision_note||
       !/整集|全剧|整场/.test(request)||!/对手戏|接话/.test(request)||
       /逐字|台词不改|不改台词|原话保留|锁定|只改|仅改|不要.{0,5}对手戏|不写对手戏|原文不动|第.{1,4}(句|行|镜头)/u.test(request))return null;
    const rows=original.split(/\r?\n/u).filter(x=>x.trim()).map(line=>/^([^：:]{1,40})[：:](.+)$/u.exec(line.trim()));
    if(rows.length<4||rows.some(m=>!m)||new Set(rows.map(m=>m[1])).size!==2)return null;
    const lines=rows.map(m=>({speaker:m[1],text:m[2]}));
    const suggested=notes(lines);
    const ways=[
      [/客户|熟人|答应|帮忙|开口|得罪|朋友|合作|面子/,'试一回换位。让老板试说准备用来搪塞对方的话。他连自己都说服不了的那个字，顾问听出来了。她能否替他把那句难开口的话变得说得出口？'],
      [/单子|记录|回单|表格|合同|清单|流水|给你看|明明/,'把老板最得意的凭据拿来试演。让顾问有意漏读一个细节，或按老板的算法反问，留给他本能纠正的机会。等他亲口纠正，再让他看见自己也漏掉的地方。'],
      [/就要|赶|马上|今晚|立刻/,'把老板最急的那个动作一分为二。他催的时候让顾问先把能办的半件事办掉，老板意外发现自己反而是喊停的那个人。']
    ];
    const trick=ways.find(([match])=>match.test(original))?.[1]||'试演同一句话，第一次老板拿它压人，第二次他说到一半自己改了口。';
    return {places:suggested,approach:trick,decision:commission(original),
      direction:'重排一处有来有往的交锋，接顺前后戏。开场先让观众看懂生意。只用原稿已给的事实，不增加第三方回话。保住最有性格的一句。完全不合适就放弃建议。退让之前让老板赢一次，顾问凭专业动作把主动拿回来。'};
  }
  return {examine,notes,read,commission,edit,rehearsal};
})();

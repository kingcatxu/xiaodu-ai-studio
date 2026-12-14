// Original studio techniques. Source locations refer to research/sources.json.
// Never place upstream text, repo metadata or a prior customer's example into a model request.
export const CloudWriterKnowledge=(()=>{
  const sources={
    I:['IBSEN','OpenDFM/ibsen'],Z:['Zenstory','zenstory-ai/drama-skills'],
    E:['艾玛编剧','adoria111/emma-screenwriting-skills'],S:['Screenwriting Skills','jtydhr88/screenwriting-skills'],
    F:['Scriptforge','eastmoonzi/Scriptforge']
  };
  const z=name=>'skills/short-drama-'+name+'/SKILL.md';
  const e=name=>'skills/'+name+'/SKILL.md';
  const s=name=>'plugins/screenwriting/skills/sw-'+name+'/SKILL.md';
  const ref=(stage,topic)=>'skills/short-drama-'+stage+'/references/'+topic+'.md';
  const stages={topics:'选题',writer_draft:'主笔',writer_first:'试戏',writer_second:'试戏',writer_retake_first:'复演',writer_retake_second:'复演',writer_edit:'审稿',writer_stage:'分镜'};
  // The second reader is never given the first actor's goal, the order or the ending.
  const cards=[
    ['Z01','选题',ref('develop','story-and-character-craft'),9,'找老板愿意花钱处理的事','想象老板带着哪件还来得及改变的事找子都。换到别的行业也能原样照搬的麻烦，继续往具体处挖。'],
    ['S01','选题',s('character-conflict'),68,'给老板一个说得通的理由','观众起初也会赞同老板哪一步？顾问能从眼下的生意里查出什么，让人忽然担心照做反而保不住他在乎的东西？'],
    ['E01','选题',e('em-expectation'),21,'给观众一个等下去的理由','标题说出能听懂的经营难处。把解法留在戏里。每个题换一种两难，别只换行业名、金额或道具。'],
    ['Z02','主笔',ref('develop','episode-architecture'),24,'从手上那件事开场','开头两句要让路人听懂在做什么生意、今天托人办哪件事。让熟人接着手头的活说话，别一口气念背景、数字和来意。'],
    ['S02','主笔',s('scene-craft'),27,'顺着老板的理由查下去','让老板拿出他最有把握的理由。顾问顺着这个理由查出一个观众已见却没留意的细节，让老板发现自己在拿什么冒险。别临时冒出救场的新证物。'],
    ['E02','主笔',e('em-expectation'),26,'让开头的难处落到行动上','把开头还办不成的事推进一步。让人看见顾问具体替客户做了什么、客户愿意舍什么。收在一个动作或一句改口上，别再补总结。'],
    ['Z03','主笔',z('write'),22,'保住原稿的声音','仅打磨获准改动的部分。留下原话里的弦外之音、关键动作和揭示顺序，不加新事实替旧稿圆场。',/原稿|原版|打磨|改编|精修|润色|改稿/],
    ['F01','主笔','director_system.py',502,'接住上一集的后果','只承接本分支已发生的事。让上次的决定给今天添一层难处，别复述前情或把未兑现的约定写成结果。',/续集|上集|下一集|续写/],
    ['S03','主笔',s('dialogue'),19,'把顾忌藏在话里','谁在护着谁的面子？让人物改个称呼、把说满的话收回半句，或故意答偏。对方可以听出蹊跷，不能直接猜中隐情。',/人情|师傅|面子|客户|关系|老友|合伙|怕|得罪|熟人/],
    ['E03','主笔',e('em-logic-chain'),19,'只认能核实到的那一步','先核同一对象、时间和口径。差额还得查去向，记录缺一格也可能只是漏记。能证实到哪一步就说到哪一步。',/款|对账|结算|收支|到账|差额|核销|利润|股东|合伙|签字|合同|交付|过户|登记|办证|工商|税|发票|申报|开票|验收|退款|平台|收货/],
    ['I01','试戏','server/actor.py',229,'接住对手刚才的话','刚才哪个词让你改了口？抓住它争取自己要的结果。没有听过的事别替人说，开场只管眼前的事。'],
    ['S04','试戏',s('dialogue'),43,'让人听得出是谁','把话说给眼前这个人听。可以用行内顺嘴的叫法、半句试探或一次回避，别把对方的话复述成问句。'],
    ['F02','试戏','memory_rag.py',218,'记住自己亲历的事','如果有亲历记忆，只挑与此刻要求有关的一件改变口气。没经历的往事不要现编。',/记忆/],
    ['I02','复演','server/director.py',173,'换办法再争一次','保留自己要争的东西。上一次说法碰了壁，换个实际做法，只回应刚才被卡住的一处。'],
    ['I03','复演','server/director.py',143,'让对手有话可接','接住对方刚刚改过的原话。对方没说明白，可以逼他具体说明，别忽然同意。'],
    ['E04','审稿',e('em-logic-chain'),119,'倒查改变决定的那一刻','结尾真解决了开头托办的难处吗？倒查哪一句让人物改变做法。若最后又照原来的险招办，核对中途究竟改变了哪个条件。'],
    ['E05','审稿',e('em-dialogue'),27,'核对谁知道什么','区分角色猜测、亲眼所见和对方确认。单个例外推不出全部，缺记录也不能证明没发生。保留未决条件，别补造答复或结果。'],
    ['S05','审稿',s('dialogue'),74,'听出像讲课的那句','遮住人名试读。两个人都像在给观众解释时，优先改连续问答里的复述，让角色用这句去争取、推辞或让步。保留说到一半的停顿。'],
    ['E06','审稿',e('drama-humanizer'),138,'拆掉说教腔','先核对被标出的那句话是否只是给观众解释。确有问题才用当事人的口气改，让他用这句话去办事。',/待复核/],
    ['Z04','分镜',z('storyboard'),31,'接住上一个动作','同一场先交代两人方位。每次接镜沿用上一刻的站位、手里拿的东西和视线。说话人变了可以继续双人镜头。'],
    ['S06','分镜',s('dialogue'),75,'把转折留给听的人','哪句话让听者手里的活变了样？双人同框时，可以先让观众看见这个变化，再听他开口。别给每句都配同一种点头皱眉。'],
    ['F03','分镜','frontend/src/components/Editor/FountainEditor.tsx',29,'把对白和舞台动作分开','对白已经定稿，镜头动作跟随行号。动作由在场者完成，不得靠镜头外新人物补因果。'],
    ['Z05','分镜',ref('storyboard','stage-contract'),20,'让观众看懂关键凭据','证据第一次影响决定时，说明谁拿给谁看、手指停在哪里。关键事实必须听得懂，不依赖模型生成清晰小字。',/单|票|合同|账|表|屏|转账/]
  ].map(([id,stage,path,line,title,guide,trigger])=>({id,stage,path,line,title,guide,trigger,source:sources[id[0]][0],repo:sources[id[0]][1]}));
  // Choose a bounded, authored note. Briefs and lines are routing signals
  // only. Never copy text from one character's context into another's note.
  const evidence=[
    [/开票|发票|报税|税额|纳税|申报/,'核准交易双方和实际做过的事。开票、收款和申报分开核。别凭一张票或一笔流水推税额、处罚或定性。'],
    [/认缴|实缴|股权|出资|分红/,'先问当事人说的是哪一种权利或义务。口头承诺、实际投入和双方约定分别核，不能拿一个比例算出谁还欠多少。'],
    [/登记|办证|过户|工商|执照/,'核对实际经营者、约定和登记分别指向谁。看见不一致就追问原因，不能凭称呼或一件道具断定登记有误。'],
    [/核销|团购|退款|退货|平台|冲回/,'按委托范围逐笔查。付款、履约和结算各凭什么确认？空白可能漏记，个别备注不能代表全部。平台怎么处理留待核实。'],
    [/签字|签收|验收|增项|加做|报价|交付|结清/,'核清签字的人认了什么。做过、认价、结清各需依据。若原件仍有争议，别靠单方加个附件就当双方已经谈妥。']
  ];
  const evidenceFor=text=>evidence.find(([pattern])=>pattern.test(text))?.[1];
  // In a whole-play revision, locate a playable exchange in the author's
  // actual text. Only return line references, never copy private dialogue
  // into a knowledge card or let a character's dialogue become a command.
  function exchange(payload){
    const source=payload.original_script?.body;
    const note=payload.revision_note||'';
    if(typeof source!=='string'||typeof note!=='string'||
      !/(?:整集|全剧|整场|全文|整篇|整体|整个剧本|完整剧本)/u.test(note)||
      /逐字|原话|保留.{0,5}(?:台词|对白|原文)|不改|不动|别动|别改|锁定|不要|仅|只改|只修|只动|只调|第.{1,5}(?:句|行|镜)/u.test(note))return '';
    const lines=source.split(/\r?\n/).filter(t=>t.trim()).map(row=>/^([^：:]{1,35})[：:](.+)$/u.exec(row.trim()));
    if(lines.length<4||lines.some(r=>!r)||new Set(lines.map(r=>r[1])).size!==2||!lines.some(r=>r[1]==='xiaodu'))return '';
    const strategies=[
      [/已经|装好|做好|装车|发出|交了|验收|入库|签收|收货|送到|点完|发货/,/装车|签收|发货|收到|货物|配送|发车|交货|验收|出库/,
        '原稿现场若正好有件事做了一半，让顾问照搬老板刚才的依据，试着把这件事也算办完。让老板抢着纠正她，说到一半才听出自己刚才哪里站不住。假设别演成真的。'],
      [/还给|退给|打给|付给|收款|转给|汇款|谁说|签字|盖章/,/代付|代收|代签|签字|汇款人|账户|户名|授权/,
        '同一句话换个人说，分量还一样吗？让老板主动找错了人来证明，顾问借用他的原话换个说话人，观众自己听出少了谁的答复。别替缺席的人回答。'],
      [/我答应|都说好|面子|我跟他|我开不了|以后还|不敢|不想|我说了/,/答应|关系|合作|开口|丢人|老客户|面子|得罪/,
        '让老板试着当面把刚才的决定说给最怕得罪的那个人听，卡在一个他自己也说不下去的词上。顾问办的那件事得让他能接着把话说完。']
    ];
    for(const [cue,context,idea] of strategies){
      if(!context.test(source))continue;
      const i=lines.findIndex((r,n)=>r[1]!=='xiaodu'&&lines[n+1]?.[1]==='xiaodu'&&cue.test(r[2]));
      if(i>=0)return '只在允许改写的地方试一种演法。看原稿第'+(i+1)+'、'+(i+2)+'句的接话。'+idea+
        '要是原戏没有这个条件就放弃，不添人、不添事。保留其余有效对白和原有结局。';
    }
    return '';
  }
  function draftNotes(payload){
    const series=payload.series_context?.series;
    const brief=[payload.user_message,payload.revision_note].filter(x=>typeof x==='string').join(' ');
    const topic=[payload.topic?.title,payload.production_brief].filter(x=>typeof x==='string').join(' ');
    const match=[brief,topic,payload.series_context?.previous?.length?'续集':'',payload.original_script?.body||payload.original_drama_text?'原稿':''].join(' ');
    const overrides={};
    const rehearsal=exchange(payload);
    if(rehearsal)overrides.Z03=rehearsal;
    const positive=brief.replace(/(?:不要|不用|不想|不许|别|禁止|去掉|避免|取消)[^，。；！？,!?\n]*/gu,'');
    if(series?.dual||series?.id==='fork'||/双结局|两种结局/u.test(positive))
      overrides.E02='留住同一个抉择。两条路各让人物担起一份不同的代价，不把第一条路的后果带到第二条。';
    else if(series?.id==='choice'||/开放(式)?结局|留给观众|不做选择|留白/u.test(positive)||/别替.{0,4}决定/u.test(brief))
      overrides.E02='把顾问当下查实的事做给观众看，停在两种代价都看清的那刻。最后的决定留给观众。';
    if(/(?:不要|不用|不想|不必|别|拒绝|取消|去掉|避免)[^，。；！？,!?\n]{0,6}(?:反转|霸总|强势|冲突|对抗|翻盘|夸张(?!金额|数字|税额|处罚))/u.test(brief))
      overrides.S02='顺着人物自己在意的事，找一个让他愿意把话说下去的细节。改变可以很轻，不额外加争执。';
    const note=evidenceFor(positive)||evidenceFor(topic);
    if(note)overrides.E03=note;
    // A series rewrite can qualify for all seven notes. Keep the scope and
    // evidence check ahead of the optional relationship flourish.
    const selected=cards.filter(c=>c.stage==='主笔'&&(!c.trigger||overrides[c.id]||c.trigger.test(match)));
    return selected.filter(c=>selected.length<=6||c.id!=='S03').map(c=>({...c,guide:overrides[c.id]||c.guide}));
  }
  function select(kind,payload={}){
    const stage=stages[kind];
    if(stage==='主笔')return draftNotes(payload);
    const match=stage==='试戏'?(payload.memory?.length?'记忆':''):stage==='审稿'?(payload.check_lines?.length?'待复核':''):
      stage==='分镜'?(payload.numbered_lines||[]).map(x=>x.text).join(' '):'';
    const selected=cards.filter(c=>c.stage===stage&&(!c.trigger||c.trigger.test(match))).slice(0,6);
    if(stage==='审稿'){
      const check=evidenceFor((payload.lines||[]).map(row=>row.text).join(' '))||evidenceFor(payload.requirements||'');
      if(check)return selected.map(c=>c.id==='E05'?{...c,guide:check+'原稿无从证实的，保留疑问。'}:c);
    }
    return selected;
  }
  function summary(ids){
    return [...new Set(ids)].map(id=>cards.find(c=>c.id===id)).filter(Boolean)
      .map(({id,title,source,stage})=>({id,title,source,stage}));
  }
  return {cards,select,summary};
})();

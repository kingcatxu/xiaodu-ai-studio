// Narrative constraints for fictional commissions. Never decide legal status.
export const CloudCrisisDrama=(()=>{
  const tax='逃税刑责';
  const cash='破产危机';
  const topics='自由创作经营短剧时，把前两个可用的剧情位分别留给逃税刑责、破产危机。落实到行业里正要办的一件事。用户给定的题材、形式和行业优先，避免用刑责吓唬每个老板。';
  const themes={
    tax:{
      title:tax,
      premise:'老板曾靠一个决定保住生意，如今怕为那个决定坐牢。把谁决定、谁执行、谁承担后果演清。小都受托还原经营事实，不能替老板编理由或替司法机关定罪。',
      turn:'抓住老板试图让子都出具的那句话。拿原始业务记录与他的说法碰一次，让他有机会解释甚至指出小都看漏的细节。她当面改的是自己的工作安排、核对结果或拟送出的说明。翻盘要改变谁去面对下一步，保留真实代价。',
      boundary:'区分公司、法定代表人、实际经营决策者与经办人。私户收款、未开发票、挂名或营业额单独都不能决定逃税罪。核对申报行为、逃避缴税的数额和占比、实际责任、追缴及履行、立案时间和既往处罚等。补缴不能承诺免责。税务核查、公安立案、拘留、逮捕、起诉、法院判决是不同事实，不凭前一步编后一步。人物可以怕坐牢；本人已服刑只用于明确给定或原创虚构的已生效判决背景。禁止写逃避调查的办法。不要把销售额与少缴税额混同。没有数字依据时不加金额、量刑和期限。被求着挂名的人也有自己的选择，不能由老板一句话替他开脱。'
    },
    cash:{
      title:cash,
      premise:'老板拍板的一个经营错误，正逼得公司接不下下一笔生意。把破产危机拍成到期要付的东西和手里真能动的钱撞在同一天。让他失去原以为稳拿的东西。',
      turn:'最诱人的救命动作也有下一笔代价。小都把收付先后和真实可用额摆给他，拆出能谈和不能承诺的部分，当场做成一步。让他自己舍掉一项利益，不能靠天降借款、立刻到账或债权人突然答应解决。',
      boundary:'区分流水、利润、预收、受限款、可支配现金和到期债务。信息不足不算缺口、不编破产概率。亏损或断流不等于法院宣告破产。把能否清偿到期债务、资产和清偿能力交专业人员核实。区分申请、受理、重整与宣告；不承诺回款、债务减免或起死回生。预收进账可以形成现金，能否动用看真实合同和履约开支。不能把预收款一概说成禁止使用。只算一笔缺口，明确先后、旧债和新增成本，不重复扣除，不靠拖欠工资收场。'
    }
  };
  function classify(text=''){
    const source=String(text).replace(/[\t \u3000]/g,'');
    const positive=source.split(/[。！？，,；;！\n]/).filter(x=>!/(?:不要|不拍|不写|禁止|别写|避开|拒绝|不涉及|去掉|别用|不想看|别演|不谈).{0,12}(?:刑|逃税|坐牢|入狱|出狱|漏税|偷税|被抓|破产|倒闭|断裂|资金链|危机)/u.test(x)).join('。');
    if(/逃税|偷税|涉税犯罪|漏税|刑责|刑事责任|税案|坐牢|入狱|出狱|判刑|服刑|被抓|经侦/u.test(positive))return 'tax';
    if(/破产|倒闭|资不抵债|停产危机|资金链.{0,5}(?:断|崩)|现金流.{0,4}(?:断|崩|危机)|发不出工资|还不上到期/u.test(positive))return 'cash';
    return '';
  }
  const action='先让观众知道老板靠什么挣钱、当初为什么做错、今天找子都办什么。第一回合能听出哪个后果逼到眼前。冲突只追一条因果线，责任揭晓要有前置证据。老板敢顶回去，逼小都改变打法。高潮用一个先前说过的词或做过的动作翻转关系。收尾给老板一句具体决定，不替观众总结。不要念法条，别让人物逐项汇报。重大后果要演，不能只写进片名、动作或幕后提纲。';
  const film='写实比例的商业悬疑三维动画。老板开始抢话，看到证据后动作先停，试图找补才开口。小都在对手越急时越轻，先看人再让人看证据。给一次听者反应时间。服装和站位连贯，不能用陌生警车、法庭、手铐蒙太奇代替情节。';
  // 《消费者权益保护法实施条例》第二十二条，限消费预付且有影响履约的重大风险。
  // https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2024/art_0aea188276a44f0baf940ab95ee00e0a.html
  function consumerAdvance(text){
    return /健身|瑜伽|舞蹈|游泳|教培|培训班|美容|美发|理发|足浴|洗车店|会员|消费者|课包/u.test(text)&&
      /预售|预付|预收|办卡|年卡|续卡|续费|次卡|通卡|卖卡|储值|充值|课包|售卡/u.test(text);
  }
  const advance='先查是不是面向消费者收取预付款，以及重大经营风险会不会影响按约或按交易习惯正常提供服务。若两者成立，按《消费者权益保护法实施条例》第二十二条停止收取预付款，缩短卡期、限量或换店续卡都不能替代这一步。不要笼统说不能用已收款。把已有会员的履行与退款、到期欠款分开处理。不靠新预售填缺口。让小都现场拿一个具体预约对照实际能提供的服务，帮老板做出一份今天就能用的安排，不背条文、不保证对方会同意。';
  function advanceCheck(brief,lines){
    if(!consumerAdvance(brief)&&!consumerAdvance(lines.map(l=>l.text).join('\n')))return -1;
    return lines.findIndex(row=>row.speaker==='xiaodu'&&row.text.split(/[。！？；?!;]/u).some(part=>
      !/别卖|不能|不再|不要|不卖|停止|暂停|停收|关掉|撤下|先停|不收|不准|哪能|怎么能|禁止|不可以|不许|关了|不得|也停|不行|全停/u.test(part)&&
      /(?:只卖|可卖|继续卖|再卖|改卖|照卖|照开|开放|保留|照常|还能卖|可以卖|接着卖|先卖|只收|照收|改成|只做).{0,10}(?:预售|预收|储值|新卡|季卡|次卡|课包|年卡|老店卡|会员卡|续卡|续费|充值|月卡)|(?:预售|预收|储值|新卡|季卡|次卡|课包|年卡|老店卡|会员卡|续卡|续费|充值|月卡).{0,8}(?:照卖|照开|保留|继续开|继续收|可以卖|照收|照常|可以收|仍能卖)/u.test(part)));
  }
  function returnReview(text){
    return /退货|退款|换货|退件|售后单/u.test(text);
  }
  const refund='退货自查先分清时间。已过申报期的往事如何影响今天，开头要说人话，不能昨天才做买卖今天就因这笔申报收到追缴通知。老板当年是怎么把事说圆的？让他拿一笔确实吃过亏的交易质问小都。她替他找出一处对他有利、能和原始业务相印证的事实，再拦下他想把它套到别处的要求。退了货、退了钱、换了货、另一笔成交各是各的事。证据不足要去查，不能直接决定税额增减。别给出逃避调查的做法。把风险落在他现在不敢讲的一句实话里。';
  function timeline(brief,lines){
    if(!returnReview(brief))return -1;
    const i=lines.slice(0,4).findIndex(l=>/(?:昨晚|昨天|今早|刚刚).{0,24}(?:收款|转款|成交|卖了|卖的|卖掉|下单|锁货|转账)/u.test(l.text));
    if(i<0)return -1;
    const opening=lines.slice(0,4).map(l=>l.text).join(' ');
    return /追缴|追税/u.test(opening)&&/报税|申报|瞒报|漏报|没报|少报/u.test(opening)&&
      !/上个?月|去年|上季|往年|以前|之前|前年|老账|旧账|前些|去年底|前年的|上期/u.test(opening)?i:-1;
  }
  function plan(text){
    const kind=classify(text);
    if(!kind)return null;
    if(kind==='tax'&&/出狱|刑满|服刑完毕|刑满释放/u.test(text)&&!/(?:别|不|禁止|去掉).{0,6}(?:出狱|刑满|服刑完毕)/u.test(text)){
      return {...themes.tax,title:'出狱之后',premise:'当事人因逃税服刑完毕是虚构前情。今天他面对的生意和人已经变了，不能再写成收到通知怕坐牢。先给他一个自认理所当然的要求，让小都核对真实经办记录、当面改变他下一步的决定。',turn:'他曾以为自己已经付清代价。谁替他承担了另一笔代价？别把亲情、代垫、债权或出资混为一谈。让受托顾问在权限内办成一步，其他人的意愿留给本人。',action};
    }
    return {...themes[kind],action,...(kind==='tax'&&returnReview(text)?{refund}:{}),...(kind==='cash'&&consumerAdvance(text)?{consumer:advance}:{})};
  }
  function pacing(base,requirements){
    const message=[requirements,base.user_message,base.production_brief,base.topic?.title,base.topic?.angle].filter(Boolean).join('。');
    if(!classify(message)||base.speech_budget||base.original_script?.body||base.original_drama_text||base.series_context?.series||
      base.series_context?.previous?.length||base.conversation_context?.length||base.revision_note&&!base.initial_handoff||
      /原稿|原文|原话|不要压缩|不限篇幅|不限制|长剧|长篇|多场|长一点|详细版|续写|保留台词|(?:\d|[一二三四五六七八九十百两半])\s*(?:个|多|来)?(?:字|行|轮|句|秒|分钟|分半|幕|场戏)/u.test(message))return null;
    return {lo:16,hi:24};
  }
  const paceNote='这是一场短剧。对白写16到24次自然发言，约350至500个汉字。先排争执、破绽和最后的行动，再写台词。把时间留给危险的那一秒。头两句交代行业、已经办错的事和今天恐怕要失去什么。老板一开始很能说，最难堪时说漏一句。小都抓住对方自己露出的破绽，用专业动作反击。别靠谐音、故意听错或巧合。只留一处关键核对，避免报表式列举。不要突然增加新订单、亲人、设备款或大额旧债来煽情。观众听到的最后一句要比“我按你说的办”多交代一次人物变化。';
  // Ask the editor about specific turns. Never invent a receipt, reaction
  // or missing fact and never change a locked line to satisfy a heuristic.
  function tableRead(brief,lines,locked=[]){
    const kind=classify(brief);
    if(!kind||!lines.length)return [];
    const rows=[],add=(i,question)=>{
      if(i>=0&&!locked.includes(i+1)&&!rows.some(r=>r.line===i+1))rows.push({line:i+1,question});
    };
    const after=/出狱|服刑完毕|刑满/u.test(brief);
    const opening=lines.slice(0,3).map(l=>l.text).join(' ');
    const outcome=kind==='cash'?/撑|停|断|资金|破产|倒|还不上|发不出|周转|关门|扛|过不去|付不起/u:
      after?/出来|刑|进去|出狱|回来了|回来第|牢/u:/判|刑|牢|查|追缴|立案|进去|移送|被抓|带走/u;
    if(!outcome.test(opening))add(0,'第一次刷到，光听前三句能听出老板最怕的具体后果吗？把已知的压力提前，让老板说得出口。');
    if(kind==='cash'){
      add(advanceCheck(brief,lines),'已经有可能无法正常提供服务，还能建议改卖短卡或续费吗？先核实重大风险是否影响履约，把该停的预收与原会员的安排分别说清。');
      const i=lines.findIndex(l=>l.speaker==='xiaodu'&&/预收|预付|定金|订金|周转|垫/u.test(l.text));
      add(i,'这笔钱哪天能用，接单后又必须付出哪一笔？把钱按先后算一次，未约定的限制不要说死。');
      const j=lines.findIndex(l=>l.speaker==='xiaodu'&&/分批|砍单|缩量|解约|违约/u.test(l.text));
      add(j,'合同本来就允许这样做，还是必须等对方点头？原本能分批就别写成还要争取资格。');
    }else if(after){
      add(lines.findIndex(l=>l.speaker==='xiaodu'&&/代垫|抵|还款|债|垫付|核销|垫款/u.test(l.text)),
        '查清是谁欠谁，谁有权同意抵偿。刑期结束和公司的账款分开，别替没在场的人答应，别凭单张回单判为结清。');
    }else{
      add(timeline(brief,lines),'先后顺序说得通吗？把已经发生的申报与今天的业务分开，不把刚卖出的货直接接成追缴通知。');
      add(lines.findIndex(l=>l.speaker==='xiaodu'&&/决定|拍板|指示|签字|签名|下令|法定代表人/u.test(l.text)),
        '核对的是谁收钱、谁决定申报，还是谁在登记表签名？能证明其中一项的材料别拿来证明另一项。用老板自己的话让他露出矛盾。');
    }
    const end=lines.length-1;
    const choice=lines[end].text;
    if(lines[end].speaker==='xiaodu'||/^(?:好|行|明白了|听你的|就这么办|按你说的办)[。！.]?$/u.test(choice)){
      add(end,'把结尾交还给老板。让他的行动收回开头的一句话，保留他不情愿放弃的东西和决定的代价。');
    }
    return rows;
  }
  function check(text,lines){
    const kind=classify(text);
    if(!kind)return [];
    const notes=[];
    const timing=kind==='tax'?timeline(text,lines):-1;
    if(timing>=0)notes.push('第'+(timing+1)+'句请核对成交、申报与追缴的先后，避免让观众把刚发生的交易误听成此前被追缴的那一笔。');
    const unsafe=kind==='cash'?advanceCheck(text,lines):-1;
    if(unsafe>=0)notes.push('第'+(unsafe+1)+'句仍在建议收预付款。请核实重大经营风险是否可能影响正常履约，按《消费者权益保护法实施条例》第二十二条复核。');
    const problem=kind==='tax'?/(?:法人|法定代表人|私户|个人卡|个人码|没开票|未开票|漏税|立案|被查).{0,18}(?:就得|肯定|必然|一律|一定|直接|必定|铁定).{0,5}(?:判刑|坐牢|抓人|被抓|逮捕|构成逃税罪)|(?:补缴|补齐|补税|税补上|交清|把税补).{0,16}(?:保你|就能|肯定|就|就不用|一定|保证|就不会).{0,8}(?:坐牢|没事|免责|追究|立案|判刑|刑责|被抓|处罚)/u:
        /(?:亏损|没钱|断流|断了|还不上|申请破产|受理).{0,14}(?:就算|就是|等于|肯定|必然|已经|宣告|一定|直接).{0,5}破产|(?:重整|申请破产).{0,8}(?:免掉|不用还|不必还|就能免)|(?:预收款|预付款).{0,8}(?:一律|肯定|绝对|都)(?:不能|不准|不算).{0,5}(?:使用|动|花|现金)/u;
    for(const [i,{text:line,speaker}] of lines.entries()){
      if(!line)continue;
      for(const part of line.split(/[。；;！!]/u)){
        if(!problem.test(part)||/[？?]|并非|不等于|不能说|不代表|怎么可能|谁说|千万别信|别以为|不是说|不一定|不能保证|不敢保证/u.test(part))continue;
        const corrected=speaker!=='xiaodu'&&lines[i+1]?.speaker==='xiaodu'&&/不对|不能|没这回事|谁说|不一定|不是|不代表|凭什么|不等于|说不准|不敢保证/u.test(lines[i+1].text);
        if(!corrected)notes.push('第'+(i+1)+'句'+(kind==='tax'?'可能把身份、流水或补缴直接写成刑事结论，请核对行为、程序及例外。':'可能混淆现金危机与法院破产程序，请核对实际进度。'));
      }
    }
    return [...new Set(notes)];
  }
  function guide(text){
    const p=plan(text);return p?Object.values(p).join('\n'):'';
  }
  function priorities(slots){
    const used=new Set();
    return ['tax','cash'].map((kind,i)=>{
      const match=i?/^(ledger|loss|countdown|choice|work|trade|comeback|trap)$/:/^(risk|audit|family|partners|trade|fork)$/;
      let index=slots.findIndex((s,n)=>!used.has(n)&&match.test(s.id));
      if(index<0)index=slots.findIndex((s,n)=>!used.has(n));
      used.add(index);
      return {position:index+1,...themes[kind]};
    }).filter(s=>s.position);
  }
  return {topics,film,plan,classify,guide,check,priorities,pacing,paceNote,tableRead};
})();

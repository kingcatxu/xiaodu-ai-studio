// A two-hander uses the same editable dialogue rows as a drama. A recording
// can span several rows, but must never cross a cut or an unselected line.
export const CloudDuo=(()=>{
  const enabled=p=>p?.settings?.comedy_mode==='duo'&&p.settings.content_type==='business_story'&&p.format==='短剧';
  const cast=['owner','xiaodu'];
  const prompt=`你是子都财税的双人喜剧编剧兼表演导演。只返回一个 JSON 对象。写能被演员演出来的一场短喜剧，客户老板委托外部顾问小都处理真实经营账、财税或工商难题。全片只有他俩。不要内部财务、旁白、员工、执法者突然入场。
片名、简介、对白都用大白话。比如「该笔货款尚未全部收回」，小都可能只说「这批货的钱，咱还没收齐呢。」老板不服，先想想他会抓哪个字跟她争。别背报表，别靠网络梗和满嘴语气词扮熟人。按本次委托写，不照搬例子。
写之前先问自己，老板以为自己赢在哪，观众能否比他早一拍看懂他漏了什么，最后静音能不能看出他改了主意。只交成稿。
1 老板第一句先把生意、刚发生的好事或麻烦和他现在就要做的决定说清。自负、性急但有合理动机。不能凭空喊别拦我或先报一串数字。桌上有件他正在用的东西。
2 小都受托来办一件具体事。让老板有一次看似在理的反驳，话没说完，得意劲就露出来了。小都只核对同一单的原始明细、合同或回单，问一个短问题让老板自己算出来、自己改口，止住错误并给可行下一步。观众能看懂证据来自哪。像熟人聊天，听到关键字先变脸，话音一落就接上。两人别同时开口，不念检查表，不自夸不讲课。
3 笑点来自老板爱面子，开场道具到结尾换个用法，把之前的大话收回来。最后一句短，动作接梗，笑完立刻切。不要总结、升华、私信、免责声明、公开客户资料。除非用户指定，不要反复用庆功酒、钥匙或房号。最后一句必须跟手上的物件或开场的大话有直接关系，像在遮掩自己的尴尬，别说“这叫风控”“不叫心虚”“算明白了”、空话或格言。可用停顿、改口、要求小都替他圆场，避免调侃客户和损害服务信任。
4 只围绕同一笔事。区分成交、退款、成本、回款、税。算账限定同一批，金额用同一单位，不漏算不重复；不要把局部差额当净利润。需要加减时 audit 填每一个算式的有符号加数和结果，金额按台词单位。不要虚构法条、比例、处罚、判刑、保过或保证节省。用户的案例数字和事实优先。涉及违法方案小都明确拒绝并给真实可做的核对动作。不得新增没有根据的法律结论。
道具是有状态的。从准备到停手再到最后补救，手、物件、嘴上说的话必须一致。例如只揭了一角就不能说开完了，付款还在确认就不能拿到账回单当新交易。用户已给出的时间、已发生和未发生的区别不能改。禁止从颜色数、包装数量、版面变化推算用量，必须让人听见同一批报价的单位、数量或总价。收尾试读：假如拿掉道具和开场，最后一句还能放在任意财税视频里，那就是废句。结尾要让他试图把话圆回来，却又暴露自己的窘迫。举例，开头他拍着胸脯要把整张报价单抹零，结尾用指甲抠出一个小数点问“这个零，给他抹这个行吗？”只学在原话上找反差，严禁复用例子。再比如手已经在撕酒瓶封条，最后小声问店家“我现在按平，还算没开封吧？”用户明确指定结尾时以用户为准。
只听对白也要能复述原因。备注、编号或用途才是证据，不能藏在场记里。老板如果说那笔钱另有用途，小都必须在对白中用原凭证的具体字样回应，不能只看等额就下结论。待确认时暂停并向对方核实，不编造已盖章。台词试读时听清这是哪门生意、老板打算干什么、哪儿想岔了。删掉“返单”“锁单”“走公账”这类和故事无关的口号，不读财务分录。只在符合行业时用合乎情理的单据。报价不等于已付，申请表不等于办结，合同不等于回单。避开单纯“停，就这么办、不免了”这种交差收尾。不要叫演员念出道具名或条款来满足字段。
5 优先七次接话，五至九次，老板和小都严格交替，老板开场又收尾，每次一句，共用一个机位、一处场景、同一件道具。老板在左，小都在右。每句有自己的动作和听者反应，写清谁在做，连续接手势；听者不说话。角色只填 owner 或 xiaodu。语气写进表演，台词中无角色名标签、括号、舞台提示、项目符号或编号。不要把前作、用户原句、示例的名称塞进新故事。
格式 {"title":"有生意、有悬念的标题","summary":"抖音简介，一句具体的老板难题，不剧透，无角色标签","setting":"场景与道具","premise":"委托和误会","evidence":"小都看哪两处，差别是什么","turn":4,"decision":5,"prop":"道具","audit":[{"terms":[10,-3],"result":7}],"turns":[{"actor":"owner","say":"能直接配音的话","action":"说话人的动作","reaction":"听者反应"}]}。turn 是小都用证据扳回局面的行号，decision 是之后老板改变决定的行号，从1计。开场及收尾的 action 或 reaction 明写同一个 prop 名称。无算式 audit 为空数组。特别留意 output_budget 和修订要求。`;
  const editor='你负责最后一次双人试戏。请在 draft 基础上逐句朗读后直接交完整可拍 JSON。保留当事人、行业、事实数字和同一件道具，保持演员和行号。第一句像老板在跟熟人说话吗？老板反驳的具体理由，小都在对白里有没有用明确证据回答？假如观众看不清纸上的小字也必须听懂。付过的证据必须指明同一笔业务，只有相同金额不够。该问的问透，不把建议说成法定程序。把最像财务报告的那句换成当面能接下去的大白话。保留原凭据上关键的几个字，分清没付、没付清、还不知道付没付。去掉电报腔、总结和硬拗的谐音。最后必须让老板亲自说出决定，再用同一个道具嘴硬或给自己找台阶。不要虚构已追回的钱。原稿更好时完整照录。';
  const inspire='面向中国老板的双人财税轻喜剧。按 industries 顺序构思六个不重复的客户委托，题材分别从往来款、成本、报销、发票、对账、工商登记中挑一个。老板因某个行业细节高兴过早，外部顾问小都拿同一笔业务的具体证据阻止一个眼前的错误。全用大白话。title 像老板脱口而出的一句，note 点出哪儿不对劲，message 写清具体财税业务、老板要做什么、小都查哪里、手上的东西最后怎么派上用场。别把业务名硬塞进标题，不说教，不猜处罚，不编政策。六条标题分别使用老板拍板、反问、两份凭证矛盾、许下承诺、事后改口、具体金额落差，最多两个问号，不能通篇用同一句式。仅输出 JSON {items:[{title,note,message}]}，六项。';
  function request(p,o,target){
    const seconds=Math.min(45,Math.max(15,target||30));
    return {task:'duo_comedy',user:p._drama_request||o.user_message||o.revision_note||p.settings.production_brief,
      commission:p.settings.production_brief,revision:o.revision_note||'',previous_script:p.script?.body||'',
      output_budget:{seconds,net_characters:Math.floor((seconds-4)*3.5),rule:'按每秒3.5净字估算，短句至少2秒。优先保留业务前因和笑点。目标20至35秒，用户有具体时长时按指定时长。'}};
  }
  const pace=text=>Math.max(2,Math.ceil(((text.match(/[\p{L}\p{N}]/gu)||[]).length/4.3+.2)*10)/10);
  const demand=(ok,message)=>{if(!ok)throw Object.assign(new Error(message),{status:502,duo_invalid:true});};
  const field=(s,n,label)=>{demand(typeof s==='string'&&s.trim()&&s.length<=n&&!s.includes('\0'),label+'缺失或太长。');return s.trim();};
  function snapshot(raw){
    const result={};
    for(const k of ['title','summary','setting','premise','evidence','turn','decision','prop'])if(['number','string'].includes(typeof raw[k]))result[k]=raw[k];
    if(Array.isArray(raw.turns))result.turns=raw.turns.map(t=>Object.fromEntries(['actor','say','action','reaction'].filter(k=>typeof t?.[k]==='string').map(k=>[k,t[k]])));
    if(Array.isArray(raw.audit))result.audit=raw.audit.map(a=>({terms:Array.isArray(a?.terms)?a.terms.map(v=>Number.isFinite(v)?v:null):null,result:Number.isFinite(a?.result)?a.result:null}));
    return result;
  }
  function prepare(raw,seconds){
    const title=field(raw.title,60,'标题'),summary=field(raw.summary,120,'作品简介'),setting=field(raw.setting,140,'场景'),prop=field(raw.prop,16,'道具'),
      premise=field(raw.premise,160,'老板的委托'),evidence=field(raw.evidence,180,'反转依据');
    const {turn,decision,turns}=raw;
    demand(Array.isArray(turns)&&turns.length>=5&&turns.length<=10,'请写5至10轮完整对话。');
    demand(Number.isInteger(turn)&&Number.isInteger(decision)&&turn>=3&&turn<decision&&decision<=turns.length&&turns[turn-1]?.actor==='xiaodu'&&turns[decision-1]?.actor==='owner','请标明小都出示证据和老板随后改主意的正确行号。');
    demand(turns[0].actor==='owner'&&turns.at(-1).actor==='owner','请让老板开场，最后用老板的动作和短句收包袱。');
    demand(Array.isArray(raw.audit)&&raw.audit.length<=6,'请提供计算校验列表，没有加减算式请填空数组。');
    for(const a of raw.audit)demand(Array.isArray(a.terms)&&a.terms.length>=2&&a.terms.length<=12&&a.terms.every(Number.isFinite)&&Number.isFinite(a.result)&&Math.abs(a.terms.reduce((s,n)=>s+n,0)-a.result)<1e-6,'同一笔账的算式不平，请同时校正台词和计算。');
    let length=0;
    const lines=turns.map((t,i)=>{
      demand(cast.includes(t.actor)&&(!i||turns[i-1].actor!==t.actor),'只让老板和小都交替接话，合并同一人的相邻台词。');
      const say=field(t.say,64,'第'+(i+1)+'句对白'),action=field(t.action,120,'说话人的动作'),reaction=field(t.reaction,120,'听者反应');
      demand(!/[\n\r（）()【】]|(?:老板|店主|小都|owner|xiaodu)[：:]|owner|xiaodu|私信|点赞关注/.test(say),'对白只保留能直接说出口的话。');
      const n=(say.match(/[\p{L}\p{N}]/gu)||[]).length;
      demand(n>=2&&n<=32,'每次接话控制在2到32个净字。');length+=pace(say);
      return {actor:t.actor,say,action,reaction};
    });
    const spoken=lines.map(t=>t.say).join(' ');
    demand(length<=Math.min(43,seconds+4),'约'+Math.ceil(length)+'秒，请把全稿压到'+seconds+'秒，保留完整证据和回扣。');
    demand(!/保证.{0,4}(减税|过审|免罚|不罚)|必然坐牢|肯定坐牢|一定判刑|包过|百分百免责|稳赚不赔/.test(spoken+summary),'删除没有依据的处罚、获益或结果承诺。');
    const payment=/钱[，,]?(?:咱们?|咱俩|你们?|他们?|我们?|人家)?(?:还没|没|都|才|只|已经)?(?:收齐|收着|收到|付完|付清|结清|给够|给齐)|(?:付了|收了|收着|收到|退了|还欠)(?:这笔|那笔|多少|一半|货|工)?钱/;
    demand(payment.test(spoken)||/账|税|款|票|报销|收支|登记|工商|成本|进价|版费|报价|单价|运费|定金|押金|毛利|回单|流水|垫付|结算|入股|开支|合同|退货|退款|利润|支出|实收|分红|营收|执照|出资|收据|货价|预付|打钱|付款/.test(spoken),'用平常的话说清钱收没收、花在哪儿，或者要办哪件事。');
    const echo=t=>{const motion=t.action+t.reaction;return motion.includes(prop)||Array.from(prop).some((_,i)=>i&&motion.includes(prop.slice(i-1,i+1)));};
    demand([lines[0],lines.at(-1)].every(echo),'首尾动作中都要出现同一个道具名，结尾要改变用法。');
    demand(!/^(?:不免了|先停|就这么办|听你的|我知道了|不投了|先不转了|不签了|不转了|我改|不办了|好吧)[吧啊。！!…]*$|这叫.{1,8}不叫|专业的事交给|这才是专业|交给子都/.test(lines.at(-1).say),'结尾只有一个决定。让老板再说一句跟开场或道具有关的、试图给自己找台阶的话。');
    const first=lines[0],last=lines.at(-1),beats=lines.map((t,i)=>({line:i+1,role:i===0?'hook':i+1===turn?'turn':i===lines.length-1?'payoff':i+1<turn?'pressure':'bridge',action:t.action,change:t.reaction,because:i?lines[i-1].say:''}));
    const directions=lines.map((t,i)=>({line:i+1,actor_id:t.actor,setting,visible_actor_ids:[...cast],scene_cut:false,
      blocking:'老板固定在左，小都固定在右，'+prop+'保持同一外观及所在空间',camera:'双人同框，接话时镜头留住听者，反应处只轻推，不越轴',shot_size:'双人中近景',action:t.action,interaction:t.reaction,
      continuity:i?'接上句动作。'+lines[i-1].action+'；'+lines[i-1].reaction:'先交代两人的位置和手上的'+prop,beat:beats[i].role==='turn'?evidence:t.reaction}));
    return {title,summary,content_type:'business_story',format:'短剧',mode:'ai',source_ids:[],body:lines.map(t=>t.actor+'：'+t.say).join('\n'),hook:'',cta:'',notes:'',assistant_note:premise,
      casting:{mode:'manual',source:'llm',actor_ids:[...cast],reasons:[{actor_id:'owner',reason:'委托人，当场决定'},{actor_id:'xiaodu',reason:'子都受托经办人，当面核实'}]},
      scene_directions:directions,story_design:{premise,stake:premise,hook:first.say,setup:first.action,turn:evidence,payoff:last.action,ending:last.say,viewer_promise:evidence,audience_situation:premise,beats},
      editorial_brief:{audience_situation:premise,viewer_question:summary,opening_image:first.action,turn_or_change:evidence,payoff:last.action,production_note:setting},
      duo:{turn,decision,prop}};
  }
  // Use measured speech lengths when available. Split around the turn, leaving
  // the listener's response in the same take. Never round individual audio down.
  function groups(scenes,ids,turn){
    const selected=new Set(ids),runs=[];let run;
    for(const s of scenes){
      if(!selected.has(s.id)){run=null;continue;}
      if(!run||s.scene_cut||s.direction?.scene_cut||s.brand_role||run.at(-1)?.brand_role||
        (s.direction?.setting||'')!==(run.at(-1)?.direction?.setting||''))runs.push(run=[]);
      run.push(s);
    }
    return runs.flatMap(rows=>{
      const best=[{score:0,parts:[]}],pivot=scenes[turn-1]?.id;
      for(let end=1;end<=rows.length;end++){
        let time=0;const refs=new Set(cast);
        for(let start=end-1;start>=Math.max(0,end-5);start--){
          const row=rows[start];time+=Math.round(row.duration*1000);
          for(const id of [...(row.reference_asset_ids||[]),...(row.visible_actor_ids||row.direction?.visible_actor_ids||[]),row.actor_id])refs.add(id);
          if(time>45000||refs.size>10)break;
          const prev=best[start];if(!prev)continue;
          const count=end-start,score=prev.score+1000+Math.pow(time/1000-15,2)/5+(count===1?200:0)+(start&&rows[start].id===pivot?-80:start&&!pivot&&rows[start].actor_id==='xiaodu'?-5:0);
          if(!best[end]||score<best[end].score)best[end]={score,parts:[...prev.parts,rows.slice(start,end).map(s=>s.id)]};
        }
      }
      return best.at(-1)?.parts&&best.length===rows.length+1?best.at(-1).parts:rows.map(s=>[s.id]);
    });
  }
  return {editor,pace,enabled,cast,prompt,inspire,request,snapshot,prepare,groups};
})();

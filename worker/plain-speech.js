// Audience copy is edited before timing and staging. Legal checks, captions
// and speech must all see the same words. Never rewrite during playback.
export const CloudPlainSpeech=(()=>{
  const guide=[
    '给普通人看的短视频，默认全程说大白话。片名、开场、对白、口播、图上给人看的字、简介和回复都照做。原文锁定、专名、原话、用户指定的语气和输出格式优先。',
    '把稿子念给一个头一回听说这事的朋友。第一句让他听懂谁碰上了什么事。说清谁做了什么，后来怎么样了。一次只说一件事，长句在换气处断开。用身边的东西和能看见的动作把话讲明白。别念提纲，别喊口号，也别拿“家人们”“说白了”当口语。',
    '不要照搬材料里的官话。“两份单据金额不一致”可以说“这两张单子，钱数对不上”。“请将袖口翻至外侧”可以说“把袖口翻出来”。讲“资金回流”就说钱从谁手里转出去，兜了个圈又回到谁手里。只学说法，别给原稿添人、添道具、添结论。',
    '能用日常词就不用行话。非说不可的词，先把意思讲清，再带出名字。公文、法条、菜单名可原样放在画面上。人说的话必须保留影响结论的条件、例外、数字和单位。分清谁只是怀疑，谁查到了什么，别把可能说成一定。',
    '交稿前把每句话出声试一遍。听一遍还要猜是谁、在做什么的，重写那句。换成一口气说得完的话，别为了短把原因和结果删掉。只交原任务要求的内容。'
  ].join('\n');
  const openGuide='题材跟用户走。片子里的人按用户设定的身份说话，演员的本职只用来选角。没提到的老板、顾问、财税业务和品牌广告都别加。按原来的生活场景写，别把小事讲成一堂课。';
  function everyday(project,options={}){
    const s=project.settings||{};
    if(s.comedy_mode||s.series?.id||(options.content_type||s.content_type||'business_story')!=='business_story')return false;
    const request=[project._drama_request,options.user_message,options.revision_note,options.angle].filter(Boolean).join('\n');
    const brief=options.production_brief||s.production_brief||project.script?.body||'';
    const topic=[request,brief].filter(Boolean).join('\n');
    if(/参考样本\s*\d+/u.test(topic))return false;
    if(/(?:不(?:要|用|讲|写|加|提|涉及)|别(?:写|提|加|硬塞)|无关).{0,6}(?:财税|税务|子都|顾问|经营故事)|生活类短视频|非经营题材/u.test(topic))return true;
    if(/子都|企业|工商|公司|经营|做生意|老板|财税|税务|税局|会计|代办|代账|财务|纳税|报税|开票|发票|合同|客户|进货|货款|收款|对账|委托|开店|商家|供应商|电商|员工|创业|银行|回款|店主|股东|报销|报价|报表|收据|流水|采购|代理|签单|欠款|小微|营业执照|注册|账本|发货|催款|尾款|账期|拖欠|工资|合伙|买卖|门店|公司章|注销|餐饮|外贸|获客|投标|法定代表人|稽查|危机|霸总|结算|储值|咖啡馆|样品|运费|快递费|退单|退款|工厂|招牌厂|老板娘/u.test(topic))return false;
    // Content can be about any subject. Editing commands, format choices
    // and an empty idea box alone don't change the original story genre.
    const content=topic.replace(/(?:帮我|给我|请你|来个|直接|一篇|一个|一部|一条|一段|一集|再来|先做|做个|写个|生成|写一|制作|短视频|短剧|视频|情景剧|剧本|口播|小故事|漫画|漫剧|选题|热门|灵感|建议|拍摄|分镜|精修|改写|文案|大白话|完整|故事|字数|时长|控制在|小都一人演|单人演|秒钟|分钟|秒|第.{1,3}集|[\s\d\p{P}])/gu,'');
    if(!content||(!brief&&/^(?:请|把|改|重写|调整|精简|润色|优化|打磨|保留|按|继续|这一|原稿|只|换|删|加)/.test(content)))return false;
    return content.length>=3;
  }
  const locks=/逐字|照读|原封不动|一字不[改动]|原样保留|照原文|原话|(?:保留|保持|锁定)(?:原文|原句|原稿|原样|对白|台词)|(?:台词|对白|原文|文案|句|段|镜)(?:不要|不|别)(?:变|动|改)|不要(?:改写|修改)|(?:仅|只)(?:改|动|调整|修改)|公文体|(?:用|保留|写成)(?:公文腔|官腔|正式文风)/u;
  // Quoted or copied labels can be a viewer's only way to find a real
  // control. Treat unquoted UI paths and named sources as literal text too.
  const protectedText=/[“”「」『』《》〈〉‘’"'\x60【】\[\]→]|https?:\/\/|(?:原文|原话|原句|条文|通知|公告|字幕|引用|示例|标题)\s*[：:]|第[一二三四五六七八九十百零\d]+条|有限公司|股份公司|(?:菜单|选项卡|按钮|弹窗|操作入口|页面显示|屏幕上写|点击|点选|搜索框|下拉框)|(?:点开?|按|选择|进入|打开|找到|输入|搜)\s*如何/u;
  const speaker=/^\s*(?:[^\s，。！？：:]{1,32}[：:]\s*)?/u;
  const qualified=/不|没|未|无论|无法|别|禁止|勿|除非|只有|只要|如果|若|否则|一旦|除外|尚待|疑似|可能|据称|涉嫌|能否|是否|尚需|并非|仍需|取决于/u;
  function smooth(value){
    if(typeof value!=='string'||!value||protectedText.test(value))return value;
    const prefix=value.match(speaker)[0];
    const words=value.slice(prefix.length).replace(/^(?:在此提醒大家|在这里提醒大家|众所周知|值得一提的是|综上所述|总而言之)[，,]\s*(?=[^\s，。！？：:])/u,'');
    // Keep conditions, denials and reported statements intact. A later
    // sentence doesn't change whether the first one was an instruction.
    return prefix+words.split(/([。！？!?；;\r\n]+)/u).map(sentence=>{
      if(qualified.test(sentence.split(/[，,]/u,1)[0]))return sentence;
      const direct=sentence.replace(/^(\s*(?:请|先|再|记得|需要|必须|应当))将(这张|那张|这笔|那笔|这个|那个|这份|那份|这些|那些)/u,'$1把$2');
      if(qualified.test(direct))return direct;
      return direct
        .replace(/如何(?:进行)?(核对|核实|查询|查找|填写|操作|办理|判断|确认|区分|保存|申请|处理|检查|选择|调整|退换|退款|退货|清洗|收纳)(?=\s*$)/u,'怎么$1')
        .replace(/(需要|记得|可以|应当|必须|应该|请|先|再|去|要|能|来|一起|逐一|仔细|及时)进行(核对|核实|查询|检查|填写|确认|比对|清洗|调整|登记|整理|清理)(?=[，,、]|\s*$)/gu,'$1$2')
        .replace(/(这笔钱|这笔款|这笔货款|这笔款项)究竟流向了何处(?=\s*$)/u,'$1到底去了哪儿')
        .replace(/(这笔钱|这笔货款|这笔款项)最终流向了谁(?=\s*$)/u,'$1最后到了谁手里');
    }).join('');
  }
  // Suggestions are examples for the author, never replacements. Keep the
  // matched phrase short so the reviewer can point to the exact words.
  const checks=[
    [/资金回流/u,'说清谁付的钱，后来有没有转回他手里。'],
    [/资金流向|资金闭环|资金链条|资金往来异常/u,'说清谁给谁转了钱，最后钱在哪儿。'],
    [/受票方/u,'可以说“收到发票的那一方”。'],
    [/交易对手方/u,'说清这笔买卖是跟谁做的。'],
    [/业务实质|实质性经营|交易真实性/u,'可以问“谁卖了什么？活是谁干的？”'],
    [/涉税风险/u,'说清哪笔税可能有问题，别把可能说成一定。'],
    [/尚待审核|有待审核|待审核/u,'可以说“还得等他们审”。'],
    [/尚未到账/u,'可以说“钱还没到”。'],
    [/适用主体/u,'可以问“这条规定，谁能用？”'],
    [/临界值|临界点/u,'说清到了哪个数会怎样，别漏了单位。'],
    [/相关凭证/u,'点出是哪张单子，要看哪一栏。'],
    [/(?:相关|上述|所需)材料/u,'直接说是哪几样东西、做什么用。'],
    [/(?:相关|上述)(?:事宜|事项|工作|主体|情况)/u,'说清指的是谁、哪件事。'],
    [/(?:开展|进行)(?:逐项|进一步|全面|集中|相关)?(?:核查|查验|检查|核对|核验|确认)|予以核实/u,'说清谁来查、拿什么对、看哪里。'],
    [/进行清洗/u,'可以说“洗一洗”，再说清洗哪儿。'],
    [/进行整理|进行收纳/u,'说清把什么放在哪儿。'],
    [/进行(?:相关|相应|下一步)?(?:操作|处理)|予以(?:办理|处理)|开展相关工作/u,'点出具体动作，谁动手、怎么做？'],
    [/综上所述|值得一提的是|众所周知|在此提醒(?:广大)?(?:大家|市民|群众|朋友)|在此呼吁|在此温馨提示|总而言之/u,'试着去掉这几个字，直接说后面那句。'],
    [/现将(?:有关|相关)事项通知如下|特此通知|敬请知悉|望周知|请悉知/u,'直接说谁要注意什么、什么时候做。'],
    [/降本增效|提质增效/u,'说说跟原来比省在哪儿、好在哪儿。'],
    [/赋能|(?:为|作|重要|关键|主要)抓手|保驾护航|协同联动|形成闭环|多措并举|高度重视|切实加强|进一步强化|精准施策|稳步推进|切实做好|增强[\p{Script=Han}]{0,6}意识|合规风险/u,'换成一个动作。谁做了什么，会有什么变化？'],
    [/(?:依托|基于|通过)[\p{Script=Han}]{1,12}?(?:进一步|有效提升|全面推进|实现了?|推动了?)/u,'先说有什么变化，再说怎么做到的。']
  ];
  function notes(text){
    if(typeof text!=='string'||protectedText.test(text))return [];
    const spoken=text.slice(text.match(speaker)[0].length),result=[];
    for(const [pattern,tip] of checks){
      const match=spoken.match(pattern);
      if(!match||/^[，,。]?\s*(?:也就是|就是(?:说|指)|意思是|换句话说|说白了|举个例子)/u.test(spoken.slice(match.index+match[0].length)))continue;
      const caution=spoken.slice(0,match.index).match(/(?:没(?:有)?发现|并未|还没|不能|不得|不一定|尚未|只有|除非|如果|涉嫌|疑似|可能)(?=[^，。！？!?]{0,12}$)/u);
      result.push('“'+match[0]+'”'+tip+(caution?'留住“'+caution[0]+'”。':''));
      if(result.length===3)return result;
    }
    if(/[^，,。！？!?；;、：:\s]{33}/u.test(spoken))result.push('这句有点长。讲完一件事停一下，再说结果。');
    return result;
  }
  // A quote may span several shots. Interior lines lack quotation marks
  // of their own but must still stay out of both the editor and review.
  function* unquoted(lines,key){
    const pairs={'“':'”','「':'」','『':'』','‘':'’','"':'"','《':'》'};
    let close;
    for(const [index,row] of lines.entries()){
      const text=typeof row==='string'?row:row?.[key];
      if(typeof text!=='string')continue;
      const inside=!!close;
      for(const mark of text.match(/[“”「」『』‘’"《》]/gu)||[]){
        if(!close)close=pairs[mark];
        else if(mark===close)close=null;
      }
      if(!inside&&!close&&!row?.locked)yield [index,text];
    }
  }
  function review(lines){
    const tips=[];
    for(const [index,line] of unquoted(lines)){
      const [tip]=notes(line);
      if(tip&&!tips.some(row=>row.tip===tip))tips.push({line:index+1,tip});
      if(tips.length===3)break;
    }
    return tips;
  }
  function editLines(lines,key){
    const output=lines.slice();
    for(const [i,text] of unquoted(lines,key)){
      const row=lines[i];
      if(row?.label&&text.includes(row.label))continue;
      const spoken=smooth(text);
      if(spoken!==text)output[i]=typeof row==='string'?spoken:{...row,[key]:spoken};
    }
    return output;
  }
  function edit(raw,project={},options={}){
    if(!raw||raw._restored||raw.writers_room||options.original_drama_text||options.quotes?.length||options.target||
      locks.test([project._drama_request,options.user_message,options.revision_note,options.production_brief,project.settings?.production_brief].join('\n')))return raw;
    const copy={...raw};
    for(const key of ['title','summary','hook','cta'])if(typeof raw[key]==='string')copy[key]=smooth(raw[key]);
    if(typeof raw.body==='string')copy.body=editLines(raw.body.split('\n')).join('\n');
    else if(Array.isArray(raw.body))copy.body=editLines(raw.body,'text');
    for(const key of ['turns','steps'])if(Array.isArray(raw[key]))copy[key]=editLines(raw[key],'say');
    return copy;
  }
  return {guide,openGuide,everyday,smooth,notes,review,edit};
})();

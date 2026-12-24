// Audience copy is edited before timing and staging. Legal checks, captions
// and speech must all see the same words. Never rewrite during playback.
export const CloudPlainSpeech=(()=>{
  const guide=[
    '给普通人看的短视频，默认全程说大白话。片名、开场、对白、口播、图上给人看的字、简介和回复都照做。原文锁定、专名、原话、用户指定的语气和输出格式优先。',
    '把稿子念给一个头一回听说这事的朋友。第一句让他听懂谁碰上了什么事。说清谁做了什么，后来怎么样了。一次只说一件事，长句在换气处断开。用身边的东西和能看见的动作把话讲明白。别念提纲，别喊口号，也别拿“家人们”“说白了”当口语。',
    '不要照搬材料里的官话。比如“对相关凭证开展核验”可以说“拿出那张收据，看看上面写的谁”。“资金回流”先说清钱从谁手里转出去，兜了个圈又回到谁手里。“进行适度通风”可以说“把窗户开一会儿”。例子只示范说法，不能当成本片事实。',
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
  const locks=/逐字|照读|原文不动|原封不动|一字不[改动]|原样保留|照原文|原话|(?:台词|对白|原文|文案)不(?:变|动|改)|不要改写|(?:仅|只)(?:改|动|调整|修改)|公文体|(?:用|保留|写成)(?:公文腔|官腔|正式文风)/u;
  const protectedText=/[“”「」『』《》‘’"\x60]|https?:\/\/|(?:原文|原话|原句|条文|通知|公告|字幕|引用)[：:]|第[一二三四五六七八九十百零\d]+条/u;
  function smooth(value){
    if(typeof value!=='string'||!value||protectedText.test(value))return value;
    // Narrow, complete phrases only. Never replace a noun, modal, number,
    // speaker, UI label or an isolated "进行" by dictionary substitution.
    return value.replace(/^(\s*(?:[^\s，。！？：:]{1,32}[：:]\s*)?)(?:在此提醒大家|在这里提醒大家|众所周知|值得一提的是|综上所述|总而言之)[，,]\s*(?=[^\s，。！？：:])/u,'$1')
      .replace(/如何(?:进行)?(核对|核实|查询|查找|填写|操作|办理|判断|确认|区分|保存|申请|处理|检查|选择|调整|退换|退款|退货|清洗|收纳)/gu,'怎么$1')
      .replace(/(?:需要|记得|可以|应当|必须|应该|请|先|再|去|要|能|来|一起|逐一|仔细|及时)进行(核对|核实|查询|检查|填写|确认|比对|清洗|调整|登记|整理|清理)(?![\p{Script=Han}]*(?:工作|程序|操作|流程))/gu,part=>part.replace('进行',''))
      .replace(/(请|记得|需要|必须|应当|先|再)将(这张|那张|这笔|那笔|这个|那个|这份|那份|这些|那些)/gu,'$1把$2')
      .replace(/(这笔钱|这笔款|这笔货款|这笔款项)究竟流向了何处/gu,'$1到底去了哪儿')
      .replace(/(这笔钱|这笔货款|这笔款项)最终流向了谁(?=[？?。！!，,\s]|$)/gu,'$1最后到了谁手里');
  }
  const checks=[
    [/(?:综上所述|值得一提的是|众所周知|在此提醒(?:广大)?(?:大家|市民|群众|朋友)|在此呼吁|在此温馨提示)/u,'去掉这句开场白，直接说发生了什么。'],
    [/(?:赋能|抓手|提质增效|降本增效|保驾护航|协同联动|形成闭环|多措并举|高度重视|切实加强|进一步强化|精准施策|稳步推进|切实做好|增强.{0,6}意识)/u,'换成一个动作。谁做了什么，别人能看到什么变化？'],
    [/(?:开展.{0,6}(?:核查|核验|检查|工作)|进行.{0,6}(?:核查|查验|核对|核验|处理|操作|确认)|予以(?:办理|核实|处理)|相关(?:事宜|事项|工作|材料|凭证|主体)|上述(?:情况|事项|材料))/u,'别让人猜。拿什么、看哪里、怎么做，按顺序说给他听。'],
    [/(?:资金回流|资金流向|资金闭环|资金链条|资金往来异常|受票方|交易对手方|业务实质|实质性经营|适用主体|涉税风险|合规风险|临界值|交易真实性)/u,'先用这件事解释给外行听。谁干的活，谁开的票，钱又到了谁手里？'],
    [/(?:依托|基于|通过).{1,18}(?:进一步|有效|全面|实现了?|提升了?|推动了?)/u,'先讲结果，再说怎么做到的。']
  ];
  function notes(text){
    if(typeof text!=='string'||protectedText.test(text))return [];
    const result=[];
    for(const [pattern,tip] of checks){
      const match=text.match(pattern);
      if(match)result.push('“'+match[0]+'”听着像在念材料。'+tip);
    }
    if(/[^，,。！？!?；;、：:\s]{33}/u.test(text))result.push('这句一口气说不完。在意思说完的地方停一下，下一句再说结果。');
    return result.slice(0,3);
  }
  function review(lines){
    const tips=[];
    for(const [index,line] of lines.entries()){
      const [tip]=notes(line);
      if(tip&&!tips.some(row=>row.tip===tip))tips.push({line:index+1,tip});
      if(tips.length===3)break;
    }
    return tips;
  }
  function edit(raw,project={},options={}){
    if(!raw||raw._restored||raw.writers_room||options.original_drama_text||options.quotes?.length||options.target||
      locks.test([project._drama_request,options.user_message,options.revision_note,project.settings?.production_brief].join('\n')))return raw;
    const copy={...raw};
    for(const key of ['title','summary','hook','cta'])if(typeof raw[key]==='string')copy[key]=smooth(raw[key]);
    if(typeof raw.body==='string')copy.body=raw.body.split('\n').map(smooth).join('\n');
    else if(Array.isArray(raw.body))copy.body=raw.body.map(row=>typeof row==='string'?smooth(row):row&&typeof row.text==='string'?{...row,text:smooth(row.text)}:row);
    for(const key of ['turns','steps'])if(Array.isArray(raw[key]))copy[key]=raw[key].map(row=>row&&typeof row.say==='string'?{...row,say:smooth(row.say)}:row);
    return copy;
  }
  return {guide,openGuide,everyday,smooth,notes,review,edit};
})();

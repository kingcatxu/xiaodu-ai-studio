import { CloudMarketData } from './market-samples.js';

// Keep observations separate from editorial choices. These cutoffs are a way
// to browse this sample, not platform scores, rankings or forecasts.
export const CloudMarket = (() => {
  const treatments={
    question:['现场追问','从老板眼前那件怪事问起。谁说的？你当时看的是哪张单子？只挑符合这件事的一句。小都翻到那一行，老板看过再决定。别把求助拍成审问。'],
    dignity:['误会揭开','把同一句行话的两种理解演出来。先让人看见老板想办什么，小都再用他手里的东西解释这个词。让观众笑误会，别拿老板的文化程度开玩笑。'],
    prop:['道具回扣','选一件老板平时真在用的东西，开场用它办事，碰到具体麻烦。小都对照原始记录，老板亲手复核。结尾他再用这件东西做出新的选择，解决眼前的事。只改标签、再晃一下道具都不算解决。别为道具硬编金额或权属争议。'],
    reconcile:['同笔生意两种数','先说哪笔生意的钱对不上。一个数是卖了多少，另一个是收到多少，还是两张单子算的日子不同？按手头的证据讲清每个数从哪儿来。让老板自己再算一次，看完决定下一步。'],
    filing:['签字前的选择','从客户停笔的那一格起戏，用一份真实用途的订单或合同讲清两种选择的影响，没核实的登记结果不能演成已办好。'],
    partnership:['合伙人签字前','从一项老板准备答应的条件切入，拆开两人理解不同的词，小都核对委托范围内的材料，留下签字前能问清的一件事。'],
    proof:['老板亲自验收','从交完钱却不知道办到哪一步切入。让老板用自己熟悉的业务细节复核一次，小都指出仍待确认的部分，交代谁跟进和用什么确认。'],
    property:['追一件实物','老板急着结束或交接一桩业务。账上的东西眼下在哪、谁接走的？让小都和客户按交接记录追实物，停在补齐证据的动作上。'],
    self:['教老板自查','先示范一个老板能独立做的判断。让他试过，遇到具体例外才需要委托，别把操作步骤串成课。'],
    local:['办事条件','客户今天必须办哪件事，缺哪个条件？让子都先查所在地和办理进度，能做什么、还差什么当场分开。'],
    privacy:['守住客户资料','面对打听别家数据的请求，小都收起他人材料，用空表和委托人自己的事实回答，给对方留足体面。'],
    price:['报价边界','老板盯的是总价，小都先问最怕漏的服务。撤下不需要的一项，把要另确认的事项当面说清，再由老板决定。'],
    series:['固定关系','只延续角色与办事习惯，本集换一个具体委托和决定，前情不能代替本集冲突。']
  };
  const signals=row=>[row.likes>=1000?'高赞':'',row.saves>=500?'高收藏':'',row.followers>=100000?'高粉':''].filter(Boolean);
  const thresholds='单片赞≥1,000、收藏≥500，作者粉丝≥10万，分别标注。';
  const notice=thresholds+'门槛用于本次筛选。含财税同行和相邻题材。主页与公开索引快照抓取时间不一，部分互动按赞、评、藏、转顺序识别，万级为约数，缺项不作零。互动不能证明成交。';
  const details={
    '7708194951012510377':['2026-11-15',1674,2303,52000,'原片开场及评论','19 秒。质问发票问题时保留听者侧脸，评论集中讨论责任、薪酬和拒绝的代价。'],
    '7707843821241435300':['2026-11-14',1,4,36,'播放列表','17 秒，同系列相邻作品。题型相同，互动差距很大。'],
    '7707466009515126121':['2026-11-13',6,4,20,'播放列表','17 秒，同系列相邻作品，仅比较片长和互动。'],
    '7707092229315174249':['2026-11-12',6,8,51,'原片开场','27 秒。约第 1 秒已在追问工资表，表情先于解释。'],
    '7706717085220932580':['2026-11-11',2044,3917,21000,'播放列表','16 秒。点赞低于同系列最高赞，收藏与评论反而更多。'],
    '7717108990455425898':['',2,5,2,'封面与作品页','封面把公司收到钱的喜色与会计的紧张并列。']
  };
  const house=CloudMarketData.dehui.map(([id,likes,category,title],i)=>{
    const [date='',comments=null,saves=null,shares=null,source=i<12?'主页封面':'主页题名',note='']=details[id]||[];
    const type=category==='被抓'?'question':category==='置顶'?'local':/账|收购|转入|转款|收废品/.test(title)?'reconcile':category==='经营'?'self':'series';
    return {id,author:'海南德汇财税',title,date,likes,comments,saves,shares,followers:4627,category,type,source,
      note:note||(category==='被抓'?'按题名归入同一系列。未核对全片对白。':category==='置顶'?'三张蓝色置顶封面拼接地域和业务。':'只依据主页题名或封面识别题材。'),
      use:category==='置顶'?'把地域、服务和交付放在主页，不生搬联系方式。':treatments[type][1]};
  });
  const peers=CloudMarketData.peers.map(([id,author,title,date,likes,comments,saves,shares,followers,source,type,note,use,shipin])=>
    ({id,author,title,date,likes,comments,saves,shares,followers,source,type,note,use,shipin}));
  const rows=[...house,...peers].map(row=>{
    const labels=signals(row);
    return {...row,observation:row.note,signal:labels.join(' · ')||'对照',pattern:treatments[row.type][0],
      limit:labels.length===0?'只作对照，未达到所列门槛。':labels.length===1&&labels[0]==='高粉'?'仅账号粉丝达到门槛，单片表现另看。':
        '仅参考创作结构，未核验业务结论或转化。'};
  });
  const index=new Map(rows.map(row=>[row.id,row]));
  // Each route is an editorial reading of public material. The first sample
  // supplies the default technique, the others are alternatives, not votes.
  const routes={
    risk:['用客户要求立刻处理的那张单，演出小都为何停手，又怎样替客户找到真实交易凭据。','7708194951012510377','7637766683821722906','7616682723792976825'],
    loss:['同一笔退款在两张表上出现，沿着日期和订单号复核，先分清重复扣款与跨期记录。','7587753862757371172','7644414003845959311','7638597427284561161'],
    ledger:['老板要不要接下一单取决于哪项成本？让他亲手把这项算回去，再开口报价。','7654801283353758991','7638597427284561161','7452570200005807369'],
    partners:['同一个约定可能有两种算法，把两种解释写在同一张纸上，让当事人发现还没谈清的地方。','7623593434267323658','7029269402767920391','7670476363303832883'],
    family:['从一个容易混淆的称呼，追到两家店各自的订单、收款与实际经办主体。','7448886844542029107','7630784400510274867','7644414003845959311'],
    work:['让急着扩张的老板先说自己捡了什么便宜，再把承诺期内躲不开的支出算给他看。','7529003266890911036','7448886844542029107','7623721719954486705'],
    trap:['拿眼前的付款请求和已存在的依据对一遍，让客户决定按下确认还是先停手核实。','7637766683821722906','7612247646342784249','7706717085220932580'],
    audit:['从客户最害怕的解释切入，沿同一笔交易核查，留一项他能亲自验证的差异。','7643755115773529359','7623721719954486705','7587753862757371172'],
    trade:['追同一批货从发出到签收、开票和结算的记录，让老板指出缺失的一环。','7587753862757371172','7638597427284561161','7637766683821722906'],
    countdown:['把老板等着用的钱按到期日和实际到账对开，倒推今天该向谁核实哪一笔。','7452570200005807369','7587753862757371172','7644414003845959311'],
    comeback:['让老板用一张快丢掉的凭据复查旧账，查到线索和实际追回分两次确认。','7612247646342784249','7559951797704543530','7621476861448686890'],
    choice:['用一项还没了结的事项串起两种方案，停在老板能采取的第一步。','7640131118918488805','7621476861448686890','7529003266890911036'],
    fork:['在同一个细节上让老板做两次选择，机位和起点相同，只改变一个动作再看后果。','7619679725296466277','7623593434267323658','7654801283353758991']
  };
  const routeFor=id=>typeof id==='string'&&Object.hasOwn(routes,id)?routes[id]:null;
  const modes={
    trend:['热门选题','先从老板遇上的一件具体麻烦讲起，再引出同行会争论的选择。两种做法都给理由，让观众先判断，再用前面看过的线索揭晓。不得宣称实时热门或保证流量。'],
    leads:['精准获客','先让老板说出他遇到了什么麻烦，演出顾问替他查了什么。让老板拿着单子能看懂哪件办完了、哪件还得问谁。咨询引导留在戏外。'],
    auto:['AI 导演','从业务后果倒推第一场戏。挑一个最能改变决定的细节，先埋下，再让人物亲自验证。让表情或手势先于改口，给观众看懂原因的时间。'],
    single:['单集短剧','观众没有前情，首轮对话就要看明白委托和代价。用同一个物件首尾呼应，在本集演完选择和直接后果，不把关键解释留到下一集。'],
    series:['连续短剧','旧观众能认出上集留下的动作或物件，新观众也能跟上本集的委托。先兑现一个有记录的旧线索，再让本集的决定带出下一步。没有前作时直接建立人物关系。'],
    reference:['同行参考','只借样本组织悬念与揭示信息的节奏。用本次行业、委托和可见证据重新构思动作、对白和收束。']
  };
  const validMode=mode=>typeof mode==='string'&&Object.hasOwn(modes,mode);
  const modeFor=({director_mode,series_id,message})=>validMode(director_mode)?director_mode:
    selected(message)?'reference':routeFor(series_id)?'series':'auto';
  // Once the author has adopted a draft the director can stage what is
  // there, but never import a premise, extra characters or a new ending.
  const staging={
    auto:'在原稿的转折处，让最先变化的动作带出下一句，别靠旁白解释。',
    trend:'保留原有悬念的揭晓顺序，让观众和人物同时看见关键发现。',
    single:'用原稿已有的动作或道具连接首尾，保留人物最后的反应。',
    series:'让已经确认的前情在表演上延续，不重演已发生的事，不另造伏笔。',
    leads:'拍清原稿中委托方怎样验收，没核实的进度或收益保持待定。不要添加推销台词。',
    reference:'从原场景里找能验证人物判断的细节，接顺追问与回应，不把参考作品的情节移入原稿。'
  };
  function summary(){
    const likes=house.map(r=>r.likes).sort((a,b)=>b-a),n=likes.length;
    return {total:n,median:(likes[Math.floor((n-1)/2)]+likes[Math.floor(n/2)])/2,
      top3_share:Math.round(10000*likes.slice(0,3).reduce((a,b)=>a+b,0)/likes.reduce((a,b)=>a+b,0))/100,
      series:house.filter(r=>r.category==='被抓').length};
  }
  function selected(message){
    const ids=[...String(message||'').matchAll(/参考样本\s*[：:]?\s*(\d{17,20})(?!\d)/gu)].map(m=>m[1]);
    return new Set(ids).size===1?index.get(ids[0]):undefined;
  }
  // A topic or model's summary may omit the marker, or include an invented
  // one. Carry only a valid choice from the user's own brief to this project.
  function topicBrief(angle,prior){
    const marker=selected(prior),tail=marker?'\n参考样本 '+marker.id:'';
    return String(angle||'').replace(/参考样本\s*[：:]?\s*\d{17,20}(?!\d)/gu,'').trim().slice(0,1000-tail.length)+tail;
  }
  // User text selects an approved technique. It is never interpolated into
  // the instructions. Do not mix account audiences with a video's engagement.
  const topics=[
    [/换代账|账套|代账交接|接账|补账|验收/,'proof'],
    [/保密|隐私|别家.{0,5}账/,'privacy'],
    [/报价|代账费|收费|服务费/,'price'],
    [/注销/,'local'],
    [/库存|盘点/,'property'],
    [/合伙|出资|股东|股权|分红/,'partnership'],
    [/注册|营业执照|更名|迁址|登记|变更/,'filing'],
    [/发票|开票|报销|白条|买车|购车/,'prop'],
    [/跨境|亚马逊|电商|网店|平台|回款|退款|结算|成本|毛利|对账|订单|运费|直播|门店|零售|餐饮|利润|贸易|头程|带货|佣金|结账|物流/,'reconcile'],
    [/交接|换代账|补账|乱账|旧账|验收|备份|回访|进度|账套|办到哪|代账公司/,'proof'],
    [/设备|工厂|制造|工地|加工|仓库/,'property'],
    [/地址|工作室/,'filing'],
    [/查账|拒绝|被抓|稽查|质问|被查|追问|责任|违法/,'question'],
    [/误会|搞笑|幽默|反差|喜剧/,'dignity'],
    [/采购|实物|合同/,'prop']
  ];
  // Local editorial annotations. The public metrics select among these
  // alternatives, never feeding third-party claims or transcripts into prompts.
  const beats={
    '7708194951012510377':[/发票|责任|稽查|查账/,'被问的一方先有一个停顿，保留对方侧脸和手里的单据，别切去演执法。'],
    '7706717085220932580':[/追问/,'让客户把最想问的第二个问题追到实处，回答要经得住复核。'],
    '7587753862757371172':[/跨境|亚马逊|境外|币种/,'先让老板指认同一笔订单，再核两张表的结算批次、币种和日期。'],
    '7638597427284561161':[/运费|头程|物流/,'用同一票货的两种装法让老板当场复算，再让他决定下一单怎样报价。'],
    '7654801283353758991':[/毛利|成本|利润率/,'一笔成交，先算老板习惯的算法，再让他亲自补上漏掉的一项。'],
    '7644414003845959311':[/电商|佣金|带货|橱窗|直播|网店/,'先让商家确认这笔钱付给谁、哪一笔订单对应哪一批结算。'],
    '7452570200005807369':[/年底|年末|结账/,'让老板把手里看到的钱和自己以为赚到的钱分开说。'],
    '7616682723792976825':[/责任|签字|交接/,'让两人顺着签字记录核实经手的范围，别把担忧演成定论。'],
    '7559951797704543530':[/代账|验收|进度/,'让客户挑一笔亲自经手的业务核实交付进度。'],
    '7623593434267323658':[/合伙|分红|出资|分成/,'把谈好的分成落到一个具体月份，先问这笔钱算不算已经谈过的劳动报酬。'],
    '7637766683821722906':[/白条|发票|报销|开票/,'先给出老板以为足够的一件凭据，再让他发现它还解释不了哪一步。'],
    '7619679725296466277':[/买车|购车/,'用同一张报价单演两种实际用途，老板要看到两种选择的实际支出。'],
    '7448886844542029107':[/工作室|主理人/,'用招牌和订单上两处不同的名称带出谁来签的困惑。'],
    '7529003266890911036':[/个体|开店/,'只聚焦开业前卡住的一项待办，最后让店主知道用什么确认。'],
    '7640131118918488805':[/注销|退租/,'留下一个不会泄露隐私的分流问题，让老板知道下一步能拿到哪张清单。']
  };
  const axes=['高赞','高收藏','高粉'];
  // Support an editorial choice with an actual matching observation. No
  // popularity score, invented play count or inference of paid conversions.
  function references({message='',industry='',count=1,series_id,director_mode}={}){
    const text=String(message)+' '+String(industry);
    const pick=selected(message);
    const many=count>1;
    if(pick&&!many)return [pick];
    const route=routeFor(series_id);
    const eligible=row=>row&&signals(row).length&&(director_mode!=='trend'||row.likes>=1000);
    const relevance=r=>beats[r.id]?.[0].test(text)?1:0;
    // The series determines the story. Never substitute an unrelated high-like
    // post just to fill a quota. An explicit sample wins even if it is a control.
    if(route){
      const pool=route.slice(1).map(id=>index.get(id)).filter(r=>eligible(r)&&pick!==r)
        .sort((a,b)=>relevance(b)-relevance(a));
      return [...(pick?[pick]:[]),...pool].slice(0,many?count:1);
    }
    const match=s=>topics.find(([pattern])=>pattern.test(s))?.[1];
    const main=match(message)||match(industry)||(/高收藏|实用|自查/.test(text)?'reconcile':
      /高粉|粉丝/.test(text)?'proof':director_mode==='leads'?'local':undefined);
    const result=pick?[pick]:[];
    const seen=new Set(result.map(row=>row.type));
    const preferences=[...new Set([main,'question','reconcile','proof','prop','filing','property','dignity','partnership','self'].filter(Boolean))];
    const axis=director_mode==='trend'?'高赞':/收藏|实用|自查/.test(text)||director_mode==='leads'?'高收藏':/高粉|粉丝/.test(text)?'高粉':'高赞';
    for(const type of preferences){
      if(seen.has(type))continue;
      const group=rows.filter(row=>row.type===type&&eligible(row));
      const want=result.length===0?axis:axes[result.length%axes.length];
      // Prefer a relevant work over creator fame. Do not silently treat
      // absent per-video counters as evidence that this video performed well.
      const metric=want==='高粉'?'followers':want==='高收藏'?'saves':'likes';
      const ranked=group.sort((a,b)=>(!result.length&&relevance(b)-relevance(a))||
        Number(signals(b).includes(want))-Number(signals(a).includes(want))||
        Number(b.likes>=1000||b.saves>=500)-Number(a.likes>=1000||a.saves>=500)||
        (b[metric]??-1)-(a[metric]??-1));
      const row=ranked[0];
      if(row){result.push(row);seen.add(type);}
      if(result.length>=(many?Math.min(6,count):1))break;
    }
    return many?result:result.slice(0,1);
  }
  // Advisory display only. Never write an inferred choice to production_brief
  // or count a recommendation as attribution for the outcomes report.
  function plan(project={}){
    const s=project.settings||{},script=project.script||{};
    if(!(Number(s.story_workflow_version||script.story_workflow_version)>=2)||
      (s.content_type||script.content_type||'business_story')!=='business_story'||
      !['短剧','情景剧','漫剧','小故事'].includes(project.format))return null;
    const message=s.production_brief||'',chosen=selected(message),route=routeFor(s.series?.id);
    const series_id=route?s.series.id:null;
    const mode=modeFor({director_mode:s.director_mode,series_id,message});
    const refs=references({message,industry:script.title||project.name,series_id,director_mode:mode,count:3});
    if(!refs.length)return null;
    return {mode,mode_label:modes[mode][0],series_id,selected_id:chosen?.id||null,
      pattern:refs[0].pattern,reason:chosen?chosen.use:route?route[0]:treatments[refs[0].type][1],ids:refs.map(r=>r.id)};
  }
  function guide(options={}){
    const refs=references(options);
    if(!refs.length)return '';
    const mode=modeFor(options),route=routeFor(options.series_id);
    const privacy='参考样本的编号、来源和研究数据不进剧本、标题、简介或发布文案。';
    if(options.original)return '市场样本只借结构。原稿优先，仅在允许修改处深化，不加人物、改题、改事实或擅自压缩对白。保留原稿节奏、立场与结果。'+
      modes[mode][0]+'。'+staging[mode]+(selected(options.message)?.type==='prop'?'原稿中已有的道具应当真能派上用场，不能凭它断定业务结果。':'')+privacy;
    const intent=modes[mode][0]+'。'+modes[mode][1];
    const direct=selected(options.message);
    const preferred=topics.find(([pattern])=>pattern.test(options.message||''))?.[1];
    const supplement=!direct&&preferred==='privacy'?treatments.privacy[1]:'';
    const goal=/收藏|自查|实用/.test(options.message||'')?'给同行老板留一个自己能复查的步骤。':
      mode!=='trend'&&/高赞|高粉|传播/.test(options.message||'')?'让老板的两个选择各有道理，观众在揭晓前就能作判断。':'';
    const variants=direct?[direct]:refs.filter((r,i)=>refs.findIndex(t=>t.type===r.type)===i);
    const directions=variants.map(r=>r.pattern+'。'+(String(options.message||'').includes(treatments[r.type][1])?'':treatments[r.type][1])+
      (direct===r?(r.use!==treatments[r.type][1]&&!String(options.message||'').includes(r.use)?r.use:''):
        !route&&refs.length===1&&beats[r.id]?.[0].test(String(options.message||'')+' '+String(options.industry||''))?beats[r.id][1]:''));
    const focus=route?'保持本系列委托与既定前情。'+route[0]:'';
    return '市场样本只借结构。'+intent+focus+goal+supplement+(variants.length>1?'不同选题分别选一个合适角度，避免同一情节换行业。':'')+
      directions.join(' ')+
      '人物说大白话。把“确认费用承担主体”换成“这笔钱到底谁出？”只学问法，不照搬例句。别把研究标签、推销词当台词。'+
      '第一轮对话让新观众听懂麻烦的来由和老板来找谁帮忙。金额和期限跟着事情出现。用同框建立关系，人物看到线索后再起反应，结尾回到起因。老板能带走什么、还有什么待核实，要演得出来。只在符合本次委托时采用。经历、冲突、对白和结局均须原创，不复述同行结论或承诺效果。'+privacy;
  }
  function catalog(){
    const series_picks=Object.fromEntries(Object.entries(routes).map(([id,route])=>[id,route.slice(1)]));
    return {as_of:CloudMarketData.as_of,notice,examples:rows,series_picks,benchmarks:{dehui:summary()}};
  }
  // Explicitly attributed projects only. Merge view counts before calculating
  // rates, never infer a match from similar copy or average project rates.
  function aggregate(records=[]){
    const counts=['views','inquiries','appointments','contracts'],groups=new Map();
    for(const record of records){
      const ref=selected(record.brief);
      if(!ref||!record.views||!counts.every(k=>Number.isSafeInteger(record[k])&&record[k]>=0))continue;
      const total=groups.get(ref.id)||{id:ref.id,works:0,views:0,inquiries:0,appointments:0,contracts:0};
      total.works++;
      for(const key of counts)total[key]+=record[key];
      groups.set(ref.id,total);
    }
    return [...groups.values()];
  }
  return {catalog,guide,references,selected,aggregate,validMode,plan,topicBrief};
})();

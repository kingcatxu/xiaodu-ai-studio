import { CloudMarketData } from './market-samples.js';

// Keep observations separate from editorial choices. These cutoffs are a way
// to browse this sample, not platform scores, rankings or forecasts.
export const CloudMarket = (() => {
  const treatments={
    question:['现场追问','开口就追问眼前做错了哪一步。让客户拿出当时的理由，小都核一处证据，老板据此作决定。只取压力感，把问责改成客户向子都求证。'],
    dignity:['误会揭开','把同一个行话的两种理解演出来。小都先复述客户真正要的结果，让观众笑误会，别拿老板的文化程度开玩笑。'],
    prop:['道具回扣','以一件有价格或归属争议的实物开场。给老板一个合情合理的错误判断，让他亲手验证关键差别，结尾用同一件物品改变做法。'],
    reconcile:['同笔生意两种数','先报两笔看似冲突的数字和老板马上要做的决定。锁定同一笔业务，查清期间、单位或扣减差异，让客户自己复算一次，写出下一步。'],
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
  function references({message='',industry='',count=1}={}){
    const text=String(message)+' '+String(industry);
    const pick=selected(message);
    const match=s=>topics.find(([pattern])=>pattern.test(s))?.[1];
    const main=match(message)||match(industry)||(/高收藏|实用|自查/.test(text)?'reconcile':/高粉|粉丝/.test(text)?'proof':undefined);
    const result=pick?[pick]:[];
    const seen=new Set(result.map(row=>row.type));
    const many=count>1;
    const preferences=[...new Set([main,'question','reconcile','proof','prop','filing','property','dignity','partnership','self'].filter(Boolean))];
    const axis=/收藏|实用|自查/.test(text)?'高收藏':/高粉|粉丝/.test(text)?'高粉':'高赞';
    for(const type of preferences){
      if(seen.has(type))continue;
      const group=rows.filter(row=>row.type===type&&signals(row).length);
      const want=result.length===0?axis:axes[result.length%axes.length];
      // Prefer a relevant work over creator fame. Do not silently treat
      // absent per-video counters as evidence that this video performed well.
      const metric=want==='高粉'?'followers':want==='高收藏'?'saves':'likes';
      const relevance=r=>result.length===0&&beats[r.id]?.[0].test(text)?1:0;
      const ranked=group.sort((a,b)=>relevance(b)-relevance(a)||
        Number(signals(b).includes(want))-Number(signals(a).includes(want))||
        Number(b.likes>=1000||b.saves>=500)-Number(a.likes>=1000||a.saves>=500)||
        (b[metric]??-1)-(a[metric]??-1));
      const row=ranked[0];
      if(row){result.push(row);seen.add(type);}
      if(result.length>=(many?Math.min(6,count):1))break;
    }
    return many?result:result.slice(0,1);
  }
  function guide(options={}){
    const refs=references(options);
    if(!refs.length)return '';
    const rewrite=options.original?'原稿优先，仅在允许修改处深化，不加人物、改题、改事实或压缩对白。':'';
    const direct=selected(options.message);
    const preferred=topics.find(([pattern])=>pattern.test(options.message||''))?.[1];
    const supplement=!direct&&preferred==='privacy'?treatments.privacy[1]:'';
    const goal=/收藏|自查|实用/.test(options.message||'')?'给同行老板留一个自己能复查的步骤。':
      /高赞|高粉|传播/.test(options.message||'')?'让老板的两个选择各有道理，观众在揭晓前就能作判断。':'';
    const directions=refs.map(r=>r.pattern+'。'+treatments[r.type][1]+
      (direct===r?(r.use!==treatments[r.type][1]&&!String(options.message||'').includes(r.use)?r.use:''):
        refs.length===1?beats[r.id]?.[1]||'':''));
    if(options.original)return '市场样本只借结构。'+rewrite+'保留原稿节奏、立场与结果。在原有冲突处让听者有具体反应，在原有决定处让老板自己说清依据。参考编号与研究信息不进对白。';
    return '市场样本只借结构。'+goal+supplement+(refs.length>1?'不同选题分别选一个合适角度，避免同一情节换行业。':'')+
      directions.join(' ')+
      '开场先让老板说清眼前要做的决定。多人时先同框看到同一份凭据，让听者的手势或表情随证据改变，结尾回到同一个决定。老板能带走什么、还有什么待核实，要演得出来。只在符合本次委托时采用，不照搬情节，不输出参考样本编号或数据，不复述同行结论或承诺效果。';
  }
  function catalog(){
    return {as_of:CloudMarketData.as_of,notice,examples:rows,benchmarks:{dehui:summary()}};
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
  return {catalog,guide,references,selected,aggregate};
})();

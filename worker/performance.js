import { CloudNoirCast } from './noir-cast.js';
import { CloudGuestCast } from './guest-cast.js';

// A shot is planned from its speaker, its visible listeners and earlier beats
// in the same scene. These are directions for the picture, never spoken copy.
export const CloudPerformance = (() => {
  function role(trait,gesture,restraint,pressure,listen){
    return {profile:Object.freeze({trait,gesture,restraint}),pressure,listen};
  }
  const cast={
    xiaodu:role('温和机敏，先听出弦外音再追问','单侧眉梢轻抬，目光落回对方','给人留出自己想明白的时间，收住讲课腔','把下巴稍收，等对方看过来','眉梢动一下，目光跟着对方的视线走'),
    owner:role('招呼人利索，遇到难事先盘算盘算','身体略向前，话到关键处稍偏头','热络也给人留距离，避免一直赔笑','两肩微收，手指向掌心拢','停下手边动作，侧耳听下文'),
    accountantChen:role('耐心审慎，核清一笔再说下一笔','目光越过镜片，报数时轻点下巴','对事认真，对人留余地，少做纠错手势','目光定住，食指停在原处','视线先向下核实，再隔着镜片看对方'),
    operatorLan:role('脑子转得快，报喜快，发现不对会突然停住','上身微倾，眼睛先于话头转向对方','让算明白的瞬间看得见，避免连续点头','指尖悬住，眼神迅速折回','眼睛快速扫过关键信息，指尖停住'),
    chefZhou:role('爽快厚道，真为难时会拿自己打趣','说到在意的地方才抬眼看人','笑点说完留白，别把嗓门当脾气','厚眉压低，手头动作慢下来','手上慢半拍，抬起一边浓眉'),
    founderZhe:role('敢抢先一步，遇到现实追问才慢下来','上身先探，接话时眼里有亮光','让冲劲落在行动上，避免全程亢奋','本要迈出的重心收回半寸','眼睛一亮又停住，等人把话讲全'),
    hrNing:role('先让人安心，再说清边界和时间','放低肩膀，视线与对方齐平','体谅有分寸，不用固定职业微笑','背部微直，目光仍然柔和','头略偏向说话人，耐心等到句末'),
    buyerQiao:role('熟悉行情，听见条件先在心里比一比','眉头稍动，报价前停一拍','让人看出在权衡，少用夸张手势','下颌稍偏，双眼盯住细节','目光在对方和手边往返一次'),
    cashierTao:role('接话爽利，对上数字才真正踏实','眼睛先扫过细节，再抬头确认','紧张时仍把动作做准，避免手忙脚乱','手腕停住，很快再看一眼','低头复核，抬眼等对方确认'),
    keeperLiang:role('稳当细致，按实际次序一项项确认','目光沿手边移过，数清才抬头','心里急也不乱，避免机械地数手指','稳住重心，目光回到刚才那一点','再看一次刚才核过的位置，暂缓下一步'),
    landlordFang:role('从容有主见，先留面子再问清承诺','下巴轻扬，关键一句才迎上对方目光','讲条件也有温度，避免居高临下','眼尾收紧，背稍直起','侧过脸细听，视线不离说话人'),
    clientXu:role('惜字如金，把压力放在具体条件上','说到关键处抬起眼，句尾稳稳停住','等对方回应，不靠拍桌或瞪眼施压','下颌收紧，保持原有距离','轻收下巴，等对方交代细节'),
    engineerLin:role('习惯先在脑中验证，想通后才加快','视线短暂移开，想清楚再看回去','推敲也有交流感，避免长时间放空','眨眼变慢，眉间聚拢','眼神停在一点，默默推演再回看'),
    foremanDeng:role('决定干脆，遇到关键数量会压住节奏','肩膀转向对方，点明重点后收势','有力量也不抢话，别一直挥手指人','重心略沉，动作停得干脆','肩膀先稳住，视线跟着对方示意移动'),
    brokerHe:role('条理清楚，核对时一处一处往下走','每确认一项眼神才移向下一处','把差别说清楚，避免照本宣读','眼神在两处细节之间停一下','目光沿着刚才的顺序回看一次'),
    growerDu:role('沉着亲厚，说正事也有家常的节奏','轻轻侧头，想稳了再给答复','稳重有活力，不刻意拖长或扮老','眉心拢住，等半拍才转身','略向前倾，留神听清最后的数'),
    doctorTang:role('平和笃定，先接住情绪再区分疑问和事实','缓缓抬眼，确认人听懂才往下说','关切而不替人慌张，避免用力安慰','目光稳住，肩颈保持放松','停住片刻，让对方把顾虑说完'),
    producerSong:role('节奏明快，脑中一直在排下一步','眼神先找到接话人，再利落收势','忙也看得见人，避免不停催促','迅速扫视现场，身体随即稳住','把视线从现场收回来，专注听重点'),
    taxGu:role('和气又细致，能把一团乱账拆成几个小问题','视线在两处数字间停一拍，再从镜片后抬眼','一次只问一件事，等对方自己讲清业务','抿起嘴角，慢慢吸气再追问','稍稍偏头，留意对方改口的地方'),
    marketLuo:role('做事严谨，对说法前后的差别特别敏感','眉峰稍提，手掌摊开等人补充','提醒时给人留台阶，避免摆官架子','肩膀沉下来，目光停在矛盾处','低头想一瞬，再回望说话人'),
    policeShen:role('沉着，先听清经过，尤其留意谁亲眼见过','站稳重心，先与慌张的人平视','不抢答、不吓唬人，给讲述者喘息的空当','下颌收住，放低声量稳住场面','在几个人之间移目，最后看向讲述人'),
    cityGao:role('爽利务实，善于让双方站到对方的位置看','身体侧让半步，手掌轻引视线','先让双方看到同一个细节，动作不压人','站定收回手，放缓下一步动作','顺着对方指的方向看一眼再回头'),
    lawyerLin:role('敏锐克制，善于听出承诺里缺失的条件','下巴微侧，问到关键处才直视对方','追问有锋芒，给人组织措辞的时间','眼睑收紧片刻，稳住呼吸再反问','目光专注，听见转折时略抬一侧眉'),
    laborQin:role('有耐心，习惯让两边按日期把话说全','先听完一句，再用指尖轻点一次','对双方都留出时间，不把询问演成训斥','眉心收紧，手指放平停住','隔着方框眼镜看完一方再转向另一方'),
    socialSu:role('亲切灵活，擅长从零碎经历里理清先后','手指轻划一小段，抬眼确认对方跟上','碰到难处会放慢，避免笑着敷衍','笑意淡下去，肩颈放松，向前靠一点','眼神随讲述移动，在日期处轻轻点头')
  };
  const other=role('留心眼前的人和事','说到关键处轻抬眼','动作自然，给对方留出反应时间','动作幅度稍收','视线停在说话人身上');
  const part=id=>Object.hasOwn(cast,id)?cast[id]:other;
  // The actor's voice identity stays with the provider. A tendency to rush or
  // linger only nudges the delivery of emotional lines, never a neutral read.
  const voices={
    xiaodu:['起声温和，疑点前稍停',0],
    owner:['先快后慢，问题收得实',1],
    accountantChen:['数字分开念，尾字放稳',-1],
    operatorLan:['起句利落，转念时停半拍',2],
    chefZhou:['起句爽快，落字稍慢',-1],
    founderZhe:['接话快，说到代价才顿住',2],
    hrNing:['起音柔和，转折前缓一拍',-1],
    buyerQiao:['短句相连，条件逐项落重',0],
    cashierTao:['接话干脆，字尾收得准',1],
    keeperLiang:['数量分组念，换项才换气',-1],
    landlordFang:['开头从容，问话咬字清楚',-1],
    clientXu:['问句短，重音靠近结尾',0],
    engineerLin:['先留思索的气口，再连贯说完',0],
    foremanDeng:['一事一顿，时间和数字放慢',0],
    brokerHe:['层次分明，转折处另起气',0],
    growerDu:['家常语调，句末多留半拍',-2],
    doctorTang:['起声舒缓，结论稳稳落下',-1],
    producerSong:['轻快接续，关键节点前留白',1],
    taxGu:['声音清亮，金额与日期分开说',-1],
    marketLuo:['开口不急，重读不同的字眼',-2],
    policeShen:['短句沉稳，问完留一口气',-1],
    cityGao:['起句干脆，提建议时放柔',1],
    lawyerLin:['语调平稳，条件句前留半拍',-1],
    laborQin:['低声慢问，时间节点说完整',-2],
    socialSu:['声音轻快，每一步说完稍停',1]
  };
  const voice=id=>Object.hasOwn(voices,id)?voices[id]:['语速自然，重点前略停',0];
  const profile=id=>({...part(id).profile,voice:voice(id)[0]});

  // Distinguish a feeling, its underlying objective and the physical evidence
  // of it. Consecutive lines need not repeat the onset of the same expression.
  const beats={
    平静:['把事情讲清楚','呼吸均匀，视线稳定','话到重点才稍稍抬眼','句尾放松肩膀'],
    喜悦:['把好消息分享出去','眼睛先亮，笑意随后到眼角','两颊提起，忍不住靠近一点','笑意停在嘴角'],
    愤怒:['让对方正视越过的底线','眉头压低，咬肌绷紧','在重音处收紧下颌，目光不躲','说完压住一口气'],
    悲伤:['想留住已经失去的东西','目光下沉，眉头内侧抬起','吸一口气稳住发颤的嘴角','慢慢眨眼，避开视线'],
    愉快:['和对方分享眼前的趣味','眼角先弯，嘴角藏住一点笑','眉梢轻轻一跳，肩膀松开','笑意未散，留出回味'],
    惊讶:['确认自己刚刚听到的事','动作骤停，眼睛短暂睁大','短促吸气，视线重新聚焦','缓慢眨一下眼才回神'],
    害怕:['避开迫近的危险','呼吸一滞，双肩内收','瞳孔定住，重心略向后','屏息片刻再放松'],
    厌恶:['和不愿接受的事划清界限','鼻翼轻收，脸微微侧开','上唇稍提，视线移开一瞬','收回靠近的身体'],
    期待:['想等到一个肯定答复','上身微倾，眼神发亮','眉梢抬起，等对方回应','话音落下仍望着对方'],
    不甘:['想再争取一次机会','下巴微抬，眉头拧起','抿一下唇，再把话说完','目光还留在争议处'],
    担忧:['想看清代价，及时止损','眉心轻拢，动作慢下来','眼神来回核实一次，呼气变短','话尾压低，余虑未消'],
    犹豫:['想在两个选择之间拿定主意','目光游移一下再定住','手上动作欲起又止','句末仍有一点迟疑'],
    心虚:['怕人看穿自己漏掉的细节','眼神躲开一瞬，肩颈发紧','吞咽一下，试着稳住眼神','仓促收住动作'],
    释然:['终于可以放下顾虑','呼气放长，肩膀慢慢落下','眉间舒开，目光回暖','嘴角缓缓松开'],
    疑惑:['想让对方说清疑点','眉梢只抬一边，略侧头','目光停在疑点上再回看','句尾停住，等一个解释'],
    坚定:['把决定落实到下一步','目光定住，背部挺直','下颌微收，动作落得干脆','话说完就收势'],
    尴尬:['想给自己找个台阶','笑意僵住，目光往旁边闪','短暂低头再试探着抬眼','收起勉强的笑'],
    委屈:['想让付出被看见','眉头内侧抬起，忍住哽咽','眼圈微红，吸气压住情绪','侧开视线缓一下'],
    得意:['想听见对方认可自己的本事','微扬下巴，嘴角先抬起一侧','眼带笑意，故意把答案留半拍','目光等着对方的反应']
  };
  const emotions=Object.freeze(Object.keys(beats));
  // Max rate delta in percentage points and trailing space in milliseconds.
  // Do not splice pauses into the spoken text, shift pitch, or alter loudness.
  const delivery={
    平静:['语尾平稳',0,0],喜悦:['亮起后轻收',4,100],愤怒:['压住火气，咬住重音',-3,230],
    悲伤:['气息渐轻，字间留白',-7,330],愉快:['带笑，尾音轻弹',3,130],惊讶:['先一顿，再提起尾音',3,260],
    害怕:['气口偏短，尾音收紧',4,240],厌恶:['字头干脆，收尾偏冷',-2,180],期待:['轻提句尾，等回应',2,200],
    不甘:['重读转折，尾音不落尽',2,170],担忧:['放慢关键处，尾音低落',-4,230],犹豫:['断句留气，迟半拍落尾',-6,310],
    心虚:['先急后轻，藏住尾音',3,220],释然:['放长呼气，轻落收尾',-4,280],疑惑:['重音前停，尾字略扬',-2,210],
    坚定:['强调决定，干净落尾',1,140],尴尬:['短停后放轻后半句',-3,240],委屈:['声音稍紧，话尾变轻',-5,290],
    得意:['略拖关键字，带笑收尾',2,160]
  };
  const clean=(value,n=80)=>typeof value==='string'?value.replace(/[\s\0]+/g,' ').trim().slice(0,n):'';
  const cue=(value,n=24)=>clean(value,300).split(/[。！？；]/).find(Boolean)?.slice(0,n)||'';
  const actorName=a=>clean(a?.name).replace(/[（(][^）)]*[）)]/gu,'').trim();
  const moodRules=[
    [/松了?一口气|总算|放心了|终于.{0,5}(?:解决|好了|对上|等到)|如释重负|眉头舒展/,'释然'],
    [/恼火|气坏|气死|气愤|发火|愤怒|暴怒|怒斥|生气|气得|拍案|太过分|忍无可忍|凭什么|受够了|气不打一处来/,'愤怒'],
    [/委屈|冤枉|我做错了什么|明明是我|怪我[吗啊]?\s*[?？]|鼻子一酸/,'委屈'],
    [/难过|心酸|心痛|失落|伤心|悲痛|哽咽|落泪|眼泪|眼眶红|垂泪|沮丧/,'悲伤'],
    [/恶心|嫌弃|反感|厌烦|真膈应|看不惯|讨厌|皱鼻/,'厌恶'],
    [/恐惧|恐慌|害怕|惊恐|吓得|吓坏|惊慌|发抖|慌了|救命/,'害怕'],
    [/心虚|躲闪|闪躲|不敢看|隐瞒|别让.{0,5}知道|我没敢/,'心虚'],
    [/尴尬|干笑|讪笑|笑容僵|笑意僵|不好意思|越念越轻|脸一红|丢人/,'尴尬'],
    [/不甘|不服|不认输|不死心|咽不下|再争取|可我.{0,5}(?:算过|明明)|白忙/,'不甘'],
    [/惊喜|惊讶|惊诧|吃惊|傻眼|一愣|愣住|竟然|怎么可能|(?:^|[。！？ ，])什么[?？!！]|没想到|倒吸|天哪|瞪大|原来如此/,'惊讶'],
    [/担心|焦虑|发愁|忧虑|焦急|苦笑|犯难|坏了|糟了|(?:^|[。！？ ，])完了[啊！!，。]|怎么办|只剩|不够|万一|亏了|对不上|差了|涨了.{1,4}(?:块|元)|少了.{1,4}(?:块|元)|又涨|愁眉/,'担忧'],
    [/犹豫|迟疑|吞吞吐吐|欲言又止|拿不准|要不然|要不[，。…？]|不确定|再想想|停在半空/,'犹豫'],
    [/骄傲|得意|自豪|我就说|早就说|厉害吧|佩服吧|邀功/,'得意'],
    [/报喜|好消息|太好了|好极了|太棒了|开心|欢呼|高兴|兴奋|大喜|狂喜|成功了|终于赢|笑开了花|涨了不少|爆单/,'喜悦'],
    [/忍笑|偷笑|失笑|打趣|逗趣|调侃|笑着|笑意|会心|幽默|玩笑|真有意思|乐了|哈哈/,'愉快'],
    [/盼着|期待|希望|跃跃欲试|真想|好想|等不及|眼睛一亮|能不能|好不好/,'期待'],
    [/坚决|果断|打定主意|当机立断|拿定主意|坚定|等等[！。]|我这就|就这么办|照旧|决定了|我先|先别|必须|给我看|说到做到|^行[。！]|再决定/,'坚定'],
    [/困惑|疑惑|不解|追问|诧异|不明白|有疑问|不对劲|不懂|到底|怎么回事|为什么|怎么会|[?？]/,'疑惑'],
    [/平静|镇定|冷静|沉着|从容|克制|面无表情|毫无表情/,'平静']
  ];
  function infer(value){
    // A negated direction ("别笑", "不要惊讶") is not an emotion cue.
    const text=clean(value,600).replace(/(?:不必|不要|别再|别(?!让.{0,5}知道)|没有|没再|并不|切勿|避免|不许|禁止|并未|未曾)[^，。！、；！？,!?]{0,8}/gu,'');
    if(!text)return '';
    return moodRules.find(([pattern])=>pattern.test(text))?.[1]||emotions.find(key=>text.includes(key))||'';
  }
  const intentions=[
    [/老券|顾客|客人|人家冲着|客户.{0,4}权益|答应过|承诺/,'守住对客人的承诺'],
    [/自嘲|给.{1,5}打工了|忙了个寂寞/,'用自嘲化解眼前的难堪'],
    [/担保|风险|会不会|怎么办|万一/,'想把可能的后果问清楚'],
    [/复购|回来吃|回头客/,'让对方看到长期的打算'],
    [/还剩|只剩|毛利|涨价|成本|补贴|平台补的|亏|涨了.{0,4}块/,'想算清最后能剩下多少'],
    [/进货|订几|订多少|备货|够不够/,'想把要备的数量定下来'],
    [/差额|差了|少了|对不上|不对劲|漏了/,'想找出差错出在哪一步'],
    [/签字|签收|验收|交付|签了|合同上/,'想确认由谁兑现约定'],
    [/打款|收款|收钱|到账|账户|转账|结账/,'想确认钱的去向'],
    [/什么时候|多久|来得及|几号|到期|截止/,'想把期限问准'],
    [/明明|可是|可我|凭什么|你听我|我说过/,'想让对方理解自己的理由'],
    [/你看|看这里|注意看|你再看|念念|先看|你算的/,'想让对方自己发现关键细节'],
    [/没事|别急|别慌|不着急|放心吧/,'先让对方安下心'],
    [/这就|我先|照旧|我来|安排好|先把|改成/,'想马上把决定落到实处']
  ];
  function strength(value,text,emotion,direction){
    if(Number.isInteger(value)&&value>=1&&value<=5)return value;
    if(/轻微|克制|压住|忍住|藏住|收住/.test(text))return 2;
    if(/崩溃|暴怒|怒不可遏|狂喜|忍无可忍/.test(text))return 5;
    if(/大哭|激动|急得|强烈|欢呼|[！!]{2}/.test(text))return 4;
    if(emotion==='平静')return 1;
    if(/[！!]/.test(text)||['turn','pressure'].includes(direction.story_beat?.role)||['惊讶','愤怒','害怕'].includes(emotion))return 3;
    return 2;
  }
  const clientRoles=new Set(['owner','founderZhe','clientXu','operatorLan','chefZhou','doctorTang','growerDu','engineerLin','foremanDeng','producerSong']);
  // Extract the acting cue for one person only. In "老周皱眉，阿岚忍笑",
  // neither the feeling nor the gesture should leak to the other face.
  function stageCues(direction,who,people,scripted=false){
    // A client can be played by the founder, shopkeeper, exporter or seller.
    // Resolve generic job titles only when the on-screen pair is unambiguous.
    const advisors=people.filter(a=>['xiaodu','accountantChen'].includes(a.id));
    const client=people.find(a=>clientRoles.has(a.id));
    const advisor=people.length===2&&client&&advisors.length===1?advisors[0].id:'';
    const labels=people.flatMap(({id,name})=>[actorName({name}),id,...CloudGuestCast.aliases(id),
      ...(id==='owner'||advisor&&advisor!==id?['老板','店主','客户老板']:[]),
      ...(advisor===id?['子都顾问','顾问']:[])].filter(Boolean).map(label=>({id,label})))
      .sort((a,b)=>b.label.length-a.label.length);
    const cues=new Map(people.map(person=>[person.id,[]]));
    for(const key of ['action','interaction']){
      if(key==='interaction'&&direction.action===direction.interaction)continue;
      let active=key==='action'?who:people.length===2?people[1].id:'';
      let field=clean(direction[key],400);
      // A stage note can refer to an earlier line containing punctuation.
      // Do not forward pieces of that quoted line as an acting instruction.
      if(scripted)field=field.replace(/(?:听见|听到|说到|念到|读到)?[“「『‘"][^”」』’"]*[”」』’"](?:这句|几个字)?(?:时|后才|后)?/gu,'');
      for(let phrase of field.split(/[，。！？、；,!?.;]/)){
        phrase=phrase.trim().replace(/“[^”]*”|「[^」]*」/g,'');
        const subject=labels.find(({label})=>phrase.startsWith(label));
        if(subject){active=subject.id;phrase=phrase.slice(subject.label.length);}
        else if(labels.some(({label})=>phrase.includes(label)))active='';
        else if(/^(?:对方|听者|听话者|另一人|对手)/.test(phrase)){
          active=people.length===2?people.find(a=>a.id!==who)?.id:'';
          phrase=phrase.replace(/^(?:对方|听者|听话者|另一人|对手)/,'');
        }else if(/^(?:说话人|说话者|发言者)/.test(phrase)){
          active=who;phrase=phrase.replace(/^(?:说话人|说话者|发言者)/,'');
        }else if(/^(?:他|她|两人|二人|大家|镜头|其他|此时|画面)/.test(phrase))active='';
        if(/^(?:的|手机|电话|铃声|镜头|场外|两人|只见)/.test(phrase))active='';
        if(active&&phrase)cues.get(active)?.push(phrase);
      }
    }
    return cues;
  }
  function visible(scene,actorMap){
    const direction=scene.direction||{},id=scene.actor_id||direction.actor_id||'';
    const ids=scene.visible_actor_ids??direction.visible_actor_ids;
    return [...new Set([id,...(Array.isArray(ids)?ids.filter(k=>typeof k==='string'&&k):[])])].map(key=>actorMap.get(key)||{id:key});
  }
  const manual=(actor,settings)=>clean(settings?.actor_performance_overrides?.[actor.id]||actor.performance_override,600);
  const listenerBeats={
    喜悦:'眼角松开，跟着抬眼',愤怒:'微收下巴，等对方平复',悲伤:'放缓动作，目光放柔',愉快:'眼角弯起，忍住笑意',
    惊讶:'循着视线看向疑点',害怕:'动作放轻，给对方留出空间',厌恶:'眼神在对方脸上停一瞬',
    期待:'稍等一拍才抬眼',不甘:'稳住目光听完整句',担忧:'笑意收起，目光转向问题所在',
    犹豫:'把动作停在原处，耐心等待',心虚:'微抬一侧眉梢',释然:'肩颈也跟着放松',疑惑:'短暂停顿后才回看对方',
    坚定:'眼神跟随对方的决定',尴尬:'稍稍移开视线给对方台阶',委屈:'听完才微微颔首',得意:'眼角微弯，等对方说完'
  };
  const propAction=/摊开|摊平|打开|合上|盖上|翻开|翻出|翻到|推回|推向|推到|递给|递出|递过|交还|按住|按下|接过|收回|收好|攥紧|放下|划掉|比对|对齐|移开|标出|圈出|取消转账|掏出|拿起|夹住|拦住|抽回|拉开|摁住|悬在/;
  const speechCue=/开口|接话|讲话|唱|跟读|说话|复述|口型|台词|回答|喊|抢话|说出|说完|朗读|念出|听话者|说话者|当前|其他可见|动作反应/;
  function listen(person,cues,settings,leading,unknown,emotion,seen,scripted){
    const named=actorName(person)||unknown;
    const sign=cues.find(line=>line.length<=16&&(propAction.test(line)||/目光|视线|眼|眉|手|点头|停|愣|看|低头|摇头|侧身|回头|呼吸|抬头|笑|颤|忍|肩|扣在|挪|靠近|凑近|垫住|拖到|移到|翻过/.test(line))&&
      !speechCue.test(line));
    const note=manual(person,settings);
    let response=scripted?stageMovement(cues,16):sign;
    if(!response&&(note||cues.some(line=>propAction.test(line))))response='依照指定表演用眼神回应';
    if(!response&&leading){
      const options=[part(person.id).listen,listenerBeats[emotion],'眨一下眼，略微侧头细听'];
      response=options.find(item=>item&&!seen.get(person.id)?.includes(item))||options[0];
      seen.set(person.id,[response,seen.get(person.id)?.[0]]);
    }
    if(!response)response='保持视线，比前一人晚半拍反应';
    return clean(named,6)+cue(response,16);
  }
  const vocal=/语速|语气|声调|音量|音高|轻声|快说|慢说|咬字|重读|轻读|气口|尾音|停顿|低声|说得.{0,3}[慢快轻重]|越念越轻/;
  // The approved directions already describe the performance. Include the
  // actor's own short movements in order, not a second, unrelated gesture.
  function stageMovement(terms,max){
    let result='';
    for(const term of terms){
      if(speechCue.test(term)||vocal.test(term)||/[“”「」『』‘’"：:]|画外|其他可见|本句|听见|听到|念到|说到|时才|根据|按分镜/u.test(term))continue;
      const next=result?result+'，'+term:term;
      if(next.length>max)break;
      result=next;
    }
    return result;
  }
  function writerShot(project,direction,settings){
    const script=project?.script;
    return !!script?.writers_room&&!script.writers_room.legacy&&script.mode!=='manual'&&!script.original_dialogue_restored&&direction.source!=='manual'&&
      ['短剧','情景剧','漫剧','小故事'].includes(project.format)&&
      (settings?.content_type||project.settings?.content_type||script.content_type||'business_story')==='business_story';
  }
  function act(role,emotion,level,take,override,terms){
    const directed=terms.find(line=>/目光|视线|眼|眉|呼吸|肩|下巴|嘴角|笑|表情|不动|握拳|低头|愣|抬头/.test(line)&&
      !vocal.test(line)&&!/其他可见|说话人|听话者|以下|台词|画外|角色/.test(line));
    if(override)return cue(override,55);
    const stressed=['愤怒','担忧','心虚','不甘','害怕','悲伤','尴尬','委屈'].includes(emotion);
    const posture=stressed?role.pressure:role.profile.gesture;
    if(directed&&directed.length<=26)return directed;
    // Keep a hand occupied with the scripted prop. Adding a signature gesture
    // here can pull a pen away mid-signature or drop the document between cuts.
    if(terms.some(line=>propAction.test(line)&&!speechCue.test(line)))return '目光随指定动作变化，完成后收住';
    if(take>0){
      const changes=[beats[emotion][2],beats[emotion][3],'承接前一句的眼神，收小动作',role.profile.restraint];
      return changes[(take-1)%changes.length];
    }
    if(emotion==='平静')return posture;
    // Avoid piling several physical actions onto a short or prop-heavy shot.
    const first=posture.split('，')[0],face=beats[emotion][1];
    if(level===1)return face.split('，')[0];
    // Use a staged hand movement or a signature gesture. Avoid asking for
    // two different poses of the same body part at the same time.
    const movement=terms.find(line=>line.length<=14&&!vocal.test(line)&&/手指|指尖|伸手|攥着|抬手|收回手|举起|俯身/.test(line))||first;
    const areas=[/眉/,/眼|目光|视线|瞳孔/,/下巴|下颌|咬肌/,/重心|上身|身体|肩|背|靠近/,/侧头|侧开/];
    const complementary=face.split('，').filter(line=>!areas.some(area=>area.test(movement)&&area.test(line)));
    const combined=[movement,...complementary].join('，');
    return complementary.length&&combined.length<=26?combined:face;
  }
  const levels=['','几乎不露','轻微','清楚可见','明显','强烈后收住'];
  const shades=['','仅带一丝情绪','轻轻带过','稍有起伏','重音鲜明','用力后收住'];
  function speak(id,emotion,level,instruction,terms){
    const [voiceNote,tempo]=voice(id),[inflection,rate,space]=delivery[emotion];
    const explicit=instruction.split(/[，。；]/).find(s=>vocal.test(s));
    const note=terms.find(s=>vocal.test(s)&&s.length<=14);
    const amount=level/5;
    const tone=explicit?cue(explicit,26):[voiceNote,note||inflection,shades[level]].join('，');
    // Scene-level timing is a suggestion only. When the director specifies a
    // vocal delivery, keep their underlying mix and timing intact.
    const speed=explicit||note||!rate?1:1+Math.round(Math.max(-8,Math.min(6,rate+tempo))*amount)/100;
    const pause_ms=explicit||note||!space?0:Math.min(350,Math.round(space*(.4+.6*amount)/10)*10);
    return {tone,tts:{speed,pause_ms}};
  }
  // Speed is a multiplier of the selected actor's normal voice, not a player
  // playback rate. The request keeps the actor's pitch, volume and text.
  const rhythms={
    natural:{base:102,min:98,max:108,numbers:102,soft:98,space:1.2,cue:'像当面聊天，轻重分明'},
    lively:{base:115,min:104,max:121,numbers:110,soft:102,space:.85,cue:'起声有劲，语尾利落'},
    punchy:{base:124,min:107,max:130,numbers:115,soft:104,space:.65,cue:'提气起声，有冲劲但别喊'}
  };
  // [label, stress, vocal contour, relative rate in percentage points, tail ms]
  const phrases={
    open:['开场','第一处反差','一开口就抓住人，先扬后收',4,70],
    question:['追问','疑问词','咬住疑问词，尾音短促上挑',5,90],
    reply:['接话','回应的头几个字','接住对方的情绪，回答干脆',2,60],
    rebuttal:['反驳','否定词','先截住话头，理由一气说完',6,60],
    turn:['转折','前后的区别','前半句连起来，转折处换口气',-2,120],
    reveal:['揭底','结果或证据','压低一点再点破，结论落重',-6,165],
    count:['报数','数字和单位','数字分组，单位咬清，前后对比',-8,130],
    close:['收尾','最后的决定','最后一个动作说实，干净收尾',-3,110],
    lift:['报喜','好消息','带笑起音，重音弹起来',4,95],
    stress:['点题','关键动作','短句接紧，重音落在动词上',3,65],
    explain:['讲述','关键信息','前后句连起来，只突出一个重点',0,80],
    soft:['轻叙','关键事实','放柔起声，稳住气息，字尾说清',0,170]
  };
  const figures=/[0-9０-９]|百分之|千分之|万分之|[零〇一二三四五六七八九十百两]+[十百千万亿年月日%％元块吨岁成折倍秒时]|[零〇一二三四五六七八九十百千万两]{2,}(?:人|家|点|单|份|张|件|次|号)/u;
  const delicate=/逝世|离世|去世|病故|丧生|遇难|身亡|伤亡|死者|遗体|葬礼|哀悼|重伤|重病|癌症|确诊|病危|家暴|失去亲人|抑郁|自杀|自残|性侵|被害|受害者/u;
  const styleFor=settings=>Object.hasOwn(rhythms,settings.delivery_style)?settings.delivery_style:null;
  function lineBeat(text,role,emotion,index,scenes){
    if(emotion==='悲伤'||delicate.test(text))return 'soft';
    if(/[?？][！!？?”」』’"）)]*$/.test(text)||/为什么|到底谁|凭什么|怎么回事/.test(text))return 'question';
    if(/^(?:不对|不行|等一下|等等|慢着|打住|先别|可我|你错了|哪有|才不是)|根本没/.test(text))return 'rebuttal';
    if(role==='payoff'||/真相|查清|查明|原来|结果却|竟然是|没想到|藏在|说穿了|其实是/.test(text))return 'reveal';
    if(role==='turn'||/但是|可是|话说回来|问题是|偏偏|不过|反倒|反而|却/.test(text))return 'turn';
    if(figures.test(text))return 'count';
    if(emotion==='喜悦')return 'lift';
    if(role==='hook'||!index)return 'open';
    if(index===scenes.length-1)return 'close';
    if(role==='pressure'||scenes[index-1]?.actor_id!==scenes[index]?.actor_id)return 'reply';
    if(/[！!]$/.test(text)||text.length<=9)return 'stress';
    return 'explain';
  }
  function pace(style,settings,scenes,index,speaker,direction,text,emotion,level,override,terms,original){
    const rhythm=rhythms[style],beat=lineBeat(text,direction.story_beat?.role,emotion,index,scenes);
    const [label,emphasis,contour,offset,space]=phrases[beat];
    const explicit=vocal.test(override)||(direction.source!=='llm'&&terms.some(line=>vocal.test(line)&&line.length<=14));
    const fixed=explicit||settings.actor_voice_overrides?.[speaker.id]?.speed!==undefined;
    const deliveryCue={style,beat,label,emphasis,fixed_speed:fixed};
    if(explicit)return {delivery:deliveryCue,tone:original.tone,tts:{speed:1,pause_ms:0}};
    const [inflection,delta,rest]=delivery[emotion],numeric=figures.test(text),gentle=beat==='soft';
    const [,habit]=voice(speaker.id);
    const energy=gentle?'沉稳真挚':rhythm.cue;
    const tone=[energy,contour,numeric&&beat!=='count'?'数字和单位分组念清':'',
      emotion!=='平静'&&(!gentle||emotion==='悲伤')?inflection:'',
      gentle||emotion==='平静'||(style!=='natural'&&level<=2)?'':shades[level]].filter(Boolean).join('，');
    // Give emotional peaks a quick attack; leave room for the consequence.
    // Rates never compound across edits. An already fast actor stays at their
    // recorded base speed when the automatic upper bound is reached.
    const accent=Math.round(delta*level/8);
    const target=Math.min(rhythm.max,Math.max(rhythm.min,rhythm.base+offset+accent+habit));
    const actorSpeed=Number(speaker.voice?.speed)||1;
    const safeLimit=Math.max(100,Math.floor(140/actorSpeed));
    const rate=gentle?rhythm.soft:numeric?Math.min(target,rhythm.numbers):target;
    const pause=space*rhythm.space+rest*level/50;
    const pause_ms=gentle?170:Math.round(Math.max(numeric?110:0,pause)/5)*5;
    return {delivery:deliveryCue,tone,tts:{speed:fixed?1:Math.min(rate,safeLimit)/100,pause_ms}};
  }
  // Each cue belongs to an approved beat. The camera stays on the same
  // side. The balance changes through timing, attention and reaction.
  const duelBeats={
    hook:['老板先占住节奏，小都稳在原位听清来意','胸有成竹','先听后问'],
    setup:['老板还稳操胜券，小都的视线先停在疑点上','像是早有把握','疑点说轻'],
    pressure:['老板正要拍板，小都先稳住目光，轻喜剧靠快慢反差','利落拍板，别喊','短促起句，稳住场面'],
    turn:['小都用核实的细节拿回主动，老板慢半拍才反应','先接得快，再停住','把重音落在证据上'],
    payoff:['小都给出替代办法后留出空间，老板亲自决定','收住架势，干脆改口','说清办法就收声']
  };
  function duelCue(project,settings,people,direction,terms){
    if(project?.script?.client_duel!==true||project.script.mode==='manual'||project.script.original_dialogue_restored||
       !['短剧','情景剧','漫剧'].includes(project.format)||
       (settings.content_type||project.settings?.content_type||project.script.content_type||'business_story')!=='business_story'||
       people.length!==2||!people.some(p=>p.id==='xiaodu')||!people.some(p=>clientRoles.has(p.id)))return null;
    if(direction.source==='manual'||people.some(p=>manual(p,settings))||terms.some(line=>vocal.test(line)))return null;
    const role=direction.story_beat?.role;
    if(!Object.hasOwn(duelBeats,role))return null;
    const [focus,boss,advisor]=duelBeats[role];
    const speaker=people[0].id;
    return {focus:project.cast_edition===8?focus.replace('轻喜剧靠快慢反差','让反差落在停顿上'):focus,delivery:settings.actor_voice_overrides?.[speaker]?'':speaker==='xiaodu'?advisor:boss};
  }
  function ensembleTake(project,settings,speaker,direction,terms,emotion,level,base){
    const id=speaker.id,cast=CloudNoirCast.find(id);
    const version=settings.actor_visual_snapshots?.[id]?.visual_version_id||speaker.active_visual_version_id;
    if(project?.cast_edition!==8||!cast||version!==cast.visual.id||direction.source==='manual'||
       manual(speaker,settings)||settings.actor_voice_overrides?.[id]||!CloudNoirCast.matches(speaker.voice,cast.voice)||
       terms.some(t=>vocal.test(t)))return base;
    const beat=direction.story_beat?.role;
    const cracks=['害怕','心虚','犹豫','悲伤','担忧','委屈','尴尬'].includes(emotion);
    const reveal=beat==='turn'||beat==='payoff';
    const stress=level>=4||cracks||reveal;
    let {speed,pause_ms}=base.tts;
    if(id==='owner'&&cracks){
      speed=Math.min(speed,.95);pause_ms=Math.max(pause_ms,300);
    }else if(id==='owner'&&['hook','pressure'].includes(beat)){
      speed=Math.max(speed,1.04);pause_ms=Math.min(pause_ms,130);
    }else if(id==='xiaodu'&&(reveal||emotion==='坚定'||beat==='pressure')){
      speed=Math.min(speed,.95);pause_ms=Math.max(pause_ms,260);
    }else if(stress){
      speed=Math.max(.92,Math.round((speed-.02)*100)/100);pause_ms=Math.min(350,pause_ms+40);
    }
    const color=id==='owner'&&!cracks?cast.trait:stress?cast.pressure:cast.trait;
    return {tone:cast.label+'，'+color+'，'+delivery[emotion][0],tts:{speed,pause_ms}};
  }
  function plan(scenes,actors=[],settings={},project=null){
    const actorMap=new Map((Array.isArray(actors)?actors:[]).filter(Boolean).map(a=>[a.id,a]));
    const last=new Map(),seen=new Map();
    return (Array.isArray(scenes)?scenes:[]).map((shot,index)=>{
      const scene=shot||{},d=scene.direction||{};
      const direction={...d,...Object.fromEntries(['action','interaction','scene_cut','emotion','intensity','motivation'].filter(k=>d[k]===undefined&&scene[k]!==undefined).map(k=>[k,scene[k]]))};
      if(scene.interaction!==undefined)direction.interaction=scene.interaction;
      if((scene.scene_cut??direction.scene_cut)===true||direction.story_beat?.role==='bridge'){last.clear();seen.clear();}
      const people=visible(scene,actorMap),[speaker,...listeners]=people;
      const scripted=writerShot(project,direction,settings)&&!people.some(person=>manual(person,settings));
      const role=part(speaker.id),previous=last.get(speaker.id),cues=stageCues(direction,speaker.id,people,scripted);
      const terms=cues.get(speaker.id)||[],stage=terms.join('，'),text=clean(scene.text,600),override=manual(speaker,settings);
      const specified=emotions.includes(direction.emotion)?direction.emotion:'';
      const inferred=specified||infer(override)||infer(stage)||infer(text)||infer(direction.beat);
      // Let the previous beat subside over the next line, not the whole scene.
      const residual=!inferred&&previous&&(previous.silent?previous.index===index-1:previous.index>=index-2&&previous.intensity>=3);
      const emotion=inferred||(residual?previous.emotion:'平静');
      const intensity=direction.intensity??(residual?Math.max(1,previous.intensity-1):undefined);
      const level=strength(intensity,stage+' '+text,emotion,direction);
      const motivation=clean(direction.motivation,100)||intentions.find(([regex])=>regex.test(text))?.[1]||beats[emotion][0];
      const repeat=previous?.emotion===emotion&&previous.index>=index-2;
      const take=repeat?previous.take+1:0;
      const action=(scripted&&stageMovement(terms,26))||act(role,emotion,level,take,override,terms);
      const transition=previous?.silent&&previous.index===index-1?'接住听话时的'+previous.emotion+'再开口':
        residual?'余韵渐弱':previous&&previous.index>=index-2&&previous.emotion!=='平静'&&!repeat?'从'+previous.emotion+'转入本句':'';
      const reaction=listeners.length?[...listeners.slice(0,2).map((a,i)=>listen(a,cues.get(a.id)||[],settings,!i,i?'另一人':'听者',emotion,seen,scripted)), ...(listeners.length>2?['其余人安静观察']:[])].join('，')+'，全程闭口无声':'';
      const original=ensembleTake(project,settings,speaker,direction,terms,emotion,level,speak(speaker.id,emotion,level,override,terms));
      // Old projects omit the style: their recorded voice fingerprints must
      // still match until a creator asks for a different performance.
      const style=styleFor(settings);
      const {tone:baseTone,tts,delivery:deliveryCue}=style&&!scene.brand_role?
        pace(style,settings,scenes,index,speaker,direction,text,emotion,level,override,terms,original):original;
      const duel=scripted?null:duelCue(project,settings,people,direction,terms);
      const tone=duel?.delivery?baseTone+'，'+duel.delivery:baseTone;
      const title=clean(actorName(speaker)||'说话人',6)+emotion+' '+level+'/5，'+levels[level];
      const prompt=[title,cue(motivation,18),transition,duel?.focus,cue(action,26),'沿用参考音频，语气'+tone,reaction].filter(Boolean).join('。')+'。';
      last.set(speaker.id,{index,emotion,intensity:level,take});
      // In a two-shot the silent listener can already have changed their
      // mind. Track only explicit stage directions, never infer their mood
      // from another actor's dialogue or from generated fallback gestures.
      if(listeners.length===1){
        const id=listeners[0].id,gesture=(cues.get(id)||[]).filter(line=>!speechCue.test(line)).join('，');
        const response=infer(gesture);
        if(response)last.set(id,{index,emotion:response,intensity:strength(null,gesture,response,{}),take:0,silent:true});
      }
      return {emotion,intensity:level,motivation,action,reaction,tone,tts,prompt,...(deliveryCue?{delivery:deliveryCue}:{})};
    });
  }
  // One attention shift per dramatic beat. The actual camera, blocking,
  // line length and actors come from the approved shot, not this cue.
  function frameCue(direction,text,project){
    if(direction.visible_actor_ids?.length!==2)return '';
    const focus={
      hook:'顺着现场的事自然行动，先看清触发动作，再让对方接住。',
      setup:'让两道视线在关键动作处交会，给观众看清动作去向。',
      pressure:'一人急着推进，另一人先观察，反应错开，不一起比划。',
      turn:'关键细节出现以后再让听者神态发生变化，别提前演出答案。',
      payoff:'让观众看清决定落地的动作，再看另一人如何回应，保留呼吸。',
      bridge:'按本镜设定重新确立方位和道具状态。'
    };
    const role=direction.story_beat?.role;
    const scripted=writerShot(project,direction)&&!direction.visible_actor_ids.some(id=>project.settings?.actor_performance_overrides?.[id]);
    const timing=scripted&&role!=='bridge'?'按本镜动作和反应接戏，不预演后面的决定。':
      Object.hasOwn(focus,role)?focus[role]:'反应紧跟触发它的动作或声音，两人不同时摆姿势。';
    const evidence=/手机|屏幕|电脑|平板|单据|小票|发票|回单|合同|账单|流水|凭据|数字|纸面|签字/.test([direction.action,direction.interaction,text].join(' '));
    return timing+(evidence?'用手势、物件位置和视线说明关键变化，不靠读屏或纸面小字。':'');
  }
  return {profile,plan,emotions,frameCue};
})();

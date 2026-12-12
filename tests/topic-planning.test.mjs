import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTopicRequest,validateTopicBatch,TOPIC_SYSTEM_PROMPT,TOPIC_CATEGORIES} from '../worker/topic-planning.js';

const topic = (title,angle,category,conflict,story_structure,hook_type) => ({title,angle,category,conflict,story_structure,hook_type,format:'情景剧',audience:'小微企业经营者',source_ids:[],cast_hint:['经营负责人','业务同事']});
function varied(){return [
  topic('招牌已经订好，公司的经营项目还没谈拢','创业者把新招牌搬进办公室，合伙人却提出业务已经调整。小都让两人先说清准备做什么，故事在“今天开张还是先统一方案”的分歧中推进。','company','开业进度与尚未统一的业务范围发生冲突','choice','choice_question'),
  topic('合伙人把印章装进了自己的包','合作方在门外等签约，一位合伙人却收起了印章。小都追问双方担心什么，发现争执来自一直没有明确的授权分工。','partnership','一个人急着成交，另一个人担心自己无法参与重大决定','negotiation','action'),
  topic('排班表刚贴出，店长先被员工问住了','店长宣布临时调整班次，员工拿出了前一天约定的安排。双方各以为对方已经同意，小都把两段沟通放到一起，误会才逐渐清楚。','employment','临时用工安排与员工原有约定相互冲突','misunderstanding','dialogue'),
  topic('客户说的“都包了”，合同里没有这一项','客户拿着聊天截图要求额外服务，负责人翻开合同却找不到这项内容。小都请两人分别重述当初的约定，原本强势的一方才发现沟通中漏掉了条件。','contract','口头期待超出了双方书面确认的服务范围','reversal','object_clue'),
  topic('生意最好的一小时，她关掉了外卖','隔壁老板忙着庆祝订单上涨，她却暂停了外卖。小都跟着两边看了一圈，热闹的订单和真正能完成的服务出现鲜明对照。','operations','追求订单数量与团队履约能力之间出现矛盾','parallel','result_first'),
  topic('钱已经退了，账上却还是满额收入','店主以为当天收款不错，收银员却说刚处理过退款。小都从两人描述的操作时点找到差异，故事围绕谁记录了什么逐步揭开。','finance','退款事实与收入记录的更新时间不一致','discovery','contradiction')
];}
const catches=(fn,pattern)=>assert.throws(fn,error=>error.status===502&&error.code==='TOPIC_DIVERSITY'&&Array.isArray(error.topic_issues)&&pattern.test(error.message));

test('topic request asks for six distinct dramatic proposals with full historical context',()=>{
  const ctx={topics:[{title:'旧题',angle:'客户在交付当天突然加需求',category:'contract',conflict:'范围争执',story_structure:'negotiation',hook_type:'dialogue'}],knowledge:[{id:'k1',title:'已核对资料',content:'业务背景',status:'verified'}]};
  const request=buildTopicRequest(ctx,{});
  assert.equal(request.count,6);assert.equal(request.topic_scope,'broad');assert.equal(request.preferred_format,'情景剧');assert.equal(Object.hasOwn(request,'direction'),false);
  assert.equal(request.categories.length,6);assert.match(request.diversity_requirements.business_axes,/6 个不同/);
  assert.deepEqual(request.existing_topics[0],ctx.topics[0]);assert.equal(request.knowledge[0].id,'k1');
  assert.match(TOPIC_SYSTEM_PROMPT,/缺少政策依据时，可以写人物误会/);assert.match(TOPIC_SYSTEM_PROMPT,/不得捏造具体税率/);
  assert.match(request.diversity_requirements.history_novelty,/触发事件、人物行动和结尾变化/);
  assert.match(TOPIC_SYSTEM_PROMPT,/同一领域或常见问题/);
});

test('a varied batch passes while retaining its real conflict, metadata and permitted finance story',()=>{
  const raw=varied();raw[0].source_ids=['k1','k1'];raw[0].untrusted_extra='ignore';
  const result=validateTopicBatch(raw,{knowledge:[{id:'k1'}]},{});
  assert.equal(result.length,6);assert.equal(new Set(result.map(item=>item.category)).size,6);assert.deepEqual(result[0].source_ids,['k1']);
  assert.equal(Object.hasOwn(result[0],'untrusted_extra'),false);assert.equal(result[5].category,'finance');assert.match(result[5].angle,/退款/);
});

test('explicit vertical direction remains focused while story structures and openings must vary',()=>{
  const request=buildTopicRequest({}, {angle:'餐饮门店',count:6});assert.equal(request.topic_scope,'focused');assert.equal(request.direction,'餐饮门店');assert.match(request.diversity_requirements.business_axes,/保持用户指定/);
  const raw=varied().map(item=>({...item,category:'operations'}));
  assert.equal(validateTopicBatch(raw,{}, {angle:'门店经营',topic_scope:'focused'}).length,6);
  catches(()=>validateTopicBatch(raw,{}, {topic_scope:'broad'}),/业务处境重复/);
  catches(()=>validateTopicBatch(raw.map(item=>({...item,story_structure:'discovery',hook_type:'dialogue'})),{}, {angle:'门店经营'}),/故事结构|开场方式/);
});

test('changing the business noun cannot disguise a repeated question template',()=>{
  const raw=varied(),nouns=['设备','欠款','水电','房租','库存','工资'];
  raw.forEach((item,index)=>{item.title=`${nouns[index]}为什么要核对`;item.angle=`经营者拿出${nouns[index]}记录，小都告诉他先准备资料再逐项核对，找到差额以后保存记录。`;item.conflict=`${nouns[index]}记录与现场情况不一致`;});
  catches(()=>validateTopicBatch(raw),/近似|模板/);
});

test('a repeated plot is rejected even when titles and taxonomy labels are different',()=>{
  const raw=varied();raw[1].angle=raw[0].angle;raw[1].conflict=raw[0].conflict;
  catches(()=>validateTopicBatch(raw),/第 1、2 条/);
  const sameConflict=varied();sameConflict[1].conflict=sameConflict[0].conflict;catches(()=>validateTopicBatch(sameConflict),/第 1、2 条/);
  const branded=varied().map(item=>({...item,title:'小都说财税：'+item.title}));catches(()=>validateTopicBatch(branded),/栏目名前缀/);
});

test('existing title and angle catch a close rewrite, while a genuinely new plot in the same field passes',()=>{
  const raw=varied(),old={...raw[3],title:'客户说“都包了”，合同里没有这一项'};
  catches(()=>validateTopicBatch(raw,{topics:[old]}),/历史题目/);
  const history={title:'客户说付款延迟，项目负责人怎样推进沟通',angle:'项目负责人等待回款，却发现客户没有收到验收文件。双方补充交付记录后约定再次确认。',category:'contract',conflict:'项目负责人没有完成双方约定的交付记录'};
  assert.equal(validateTopicBatch(raw,{topics:[history]}).length,6);
});

function closingShiftPlot(){return topic('多营业一小时，谁来守最后一班','诊所前台贴出新排班表，负责人决定周五晚间继续接待；收银员却说自己早已请假。小都指着无人签名的末班一栏，要求双方现场说明谁来锁门，最后各自认领收尾和钥匙交接。','employment','延时营业的最后一班没有排定负责人，收银员与负责人都以为对方负责收尾','negotiation','dialogue');}

test('a different title and heavily rewritten angle cannot recycle the same detailed conflict and plot',()=>{
  const old=closingShiftPlot(),rewritten={...old,title:'钥匙传了三个人，却没人愿意锁门',angle:'最后一位客人离开后，前台仍等不到接班的人。周五晚间的延时安排让负责人和收银员互相埋怨，小都拿起钥匙问谁收尾，二人终于把末班职责分开写进排班表。',hook_type:'object_clue'};
  catches(()=>validateTopicBatch([rewritten],{topics:[old]},{count:1,topic_scope:'focused'}),/历史题目/);
  const labelHistory={...old,category:'用工管理',story_structure:'协商冲突'};
  catches(()=>validateTopicBatch([rewritten],{topics:[labelHistory]},{count:1,topic_scope:'focused'}),/历史题目/);
});

test('small additions to a reused concrete conflict do not evade historical plot checking',()=>{
  const old=closingShiftPlot(),rewritten={...old,title:'晚班只剩一串无人接手的钥匙',angle:'前台收尾时，收银员说轮班人选还没落定。负责人拿出周五晚间的排班表，以为自己只需安排延时接待，小都让两人将锁门与交接逐项认领。',conflict:old.conflict+'工作',hook_type:'action'};
  catches(()=>validateTopicBatch([rewritten],{topics:[old]},{count:1,topic_scope:'focused'}),/历史题目/);
});

test('changing a structure label cannot hide strongly shared scenes and a detailed conflict',()=>{
  const old=closingShiftPlot(),relabeled={...old,title:'到了闭店时间，三个人还在争那把钥匙',angle:'诊所前台换了一张排班表，负责人决定周五晚间继续接待；收银员却说自己早已请假。小都要求双方现场说明谁来锁门，最后各自认领收尾和钥匙交接，才发现这件事根本没有提前商量。',story_structure:'reversal',hook_type:'result_first'};
  catches(()=>validateTopicBatch([relabeled],{topics:[old]},{count:1,topic_scope:'focused'}),/历史题目/);
});

test('a short generic conflict shared by different events does not ban the whole subject',()=>{
  const old={...closingShiftPlot(),conflict:'管理与员工想法不同'},newEvent=topic('清洁计划贴错地方，员工先改了整张表','诊所前台的收银员发现新排班表把清洁和接待安排在同一时间。负责人邀请大家重画工作流，小都让员工先演示一次客流高峰，最终决定把清洁任务移到闭店后。','employment','管理与员工想法不同','negotiation','action');
  assert.equal(validateTopicBatch([newEvent],{topics:[old]},{count:1,topic_scope:'focused'}).length,1);
});

test('the same profession, setting and story structure can support a new concrete dispute',()=>{
  const old=closingShiftPlot(),newEvent=topic('前台表格越填越长，没人知道谁在看','负责人让收银员每个班次填写三份相同的日报，收银员在交接时拿出一叠重复表格。小都请负责人指出每天实际会看的栏目，两人最后删掉两张无用表，只保留能交接的问题。','employment','负责人不断增加日报字段，而员工重复录入却没有得到任何反馈','negotiation','object_clue');
  assert.equal(validateTopicBatch([newEvent],{topics:[old]},{count:1,topic_scope:'focused'}).length,1);
});

test('matching conflict metadata alone is not enough without shared plot evidence',()=>{
  const old=closingShiftPlot(),newEvent=topic('一盏灯留到凌晨，值班表却被贴进了群聊','海港货运站突然断电，夜间装车队通过对讲机重新分区。临时顶班的司机带来备用发电机，原本互相推责的两组人第一次联合完成卸货，老板次日把临时协作方式整理成应急预案。','employment',old.conflict,'negotiation','action');
  assert.equal(validateTopicBatch([newEvent],{topics:[old]},{count:1,topic_scope:'focused'}).length,1);
});

test('incomplete output, fabricated sources and unknown category values fail before persistence',()=>{
  catches(()=>validateTopicBatch(varied().slice(0,5)),/需要 6 条/);
  const missing=varied();delete missing[2].conflict;catches(()=>validateTopicBatch(missing),/第 3 条缺少/);
  const source=varied();source[0].source_ids=['made-up'];catches(()=>validateTopicBatch(source),/知识条目/);
  const invalid=varied();invalid[0].category='market_trend';catches(()=>validateTopicBatch(invalid),/业务轴/);
});

test('known Chinese labels normalize without pretending arbitrary tags are valid',()=>{
  const raw=varied();raw[0].category=TOPIC_CATEGORIES.company;raw[0].story_structure='两难选择';raw[0].hook_type='两难提问';
  const result=validateTopicBatch(raw);assert.equal(result[0].category,'company');assert.equal(result[0].story_structure,'choice');assert.equal(result[0].hook_type,'choice_question');
  const request=buildTopicRequest({}, {count:99,topic_scope:'broad',angle:'围绕公司经营'});assert.equal(request.count,12);assert.equal(request.topic_scope,'broad');
  assert.equal(Object.hasOwn(request,'direction'),false,'explicit broad mode must ignore a stale story angle');
});

test('prompt history is bounded but local duplicate checks include later historical entries',()=>{
  const history=Array.from({length:100},(_,index)=>({title:`过往提案 ${index}`,angle:`既有记录 ${index}`}));history.push({...varied()[4]});
  assert.equal(buildTopicRequest({topics:history}).existing_topics.length,100);
  catches(()=>validateTopicBatch(varied(),{topics:history}),/历史题目/);
});

test('topic request carries the real brand, selected content type and locality without narrowing business stories to one template',()=>{
  const request=buildTopicRequest({}, {content_type:'knowledge_explainer',content_region:'shenzhen'});
  assert.equal(request.content_type,'knowledge_explainer');assert.equal(request.content_region,'shenzhen');
  assert.equal(request.brand_context.company.name,'深圳市子都信息咨询有限公司');
  assert.equal(request.brand_context.evidence_policy.require_evidence_package,true);
  assert.match(request.brand_context.jurisdiction.rules.join(''),/深圳/);
  const business=buildTopicRequest();
  assert.equal(business.content_type,'business_story');assert.equal(business.categories.length,6);
  assert.match(business.brand_context.writing_rules.join(''),/不固定成办公室讲课/);
});

test('saved topics retain the caller scope and content type instead of model-supplied overrides',()=>{
  const raw=varied();raw[0].content_type='brand_intro';raw[0].content_region='national';
  const saved=validateTopicBatch(raw,{}, {content_type:'knowledge_explainer',content_region:'shenzhen'});
  assert.ok(saved.every(item=>item.content_type==='knowledge_explainer'&&item.content_region==='shenzhen'));
});

function informationTopics(type){
  const entries=type==='brand_intro'?[
    ['公司全名先亮出来','小都先展示深圳市子都信息咨询有限公司的全名，再用清晰的品牌卡介绍栏目与主体的关系。只使用已经提供的名称，不补充创立年份或团队规模。'],
    ['财税代理和工商代办，各在说什么','镜头展示财税代理与工商代办两个服务标签，由小都介绍公司主营业务。具体服务范围留待双方沟通，不扩展到未经提供的服务项目和资质。'],
    ['小都为什么先问条件','小都用主体、地区和时间三个文字提示展开格言“先说条件，再说财税”。重点是介绍栏目表达原则，不把这一原则包装成客户成功案例。'],
    ['关注之后，你会看到什么','用栏目标题卡展示经营故事与知识讲解两类内容，帮助观看者认识小都的表达方式。结尾保留固定关注提醒，不承诺经营结果。']
  ]:[
    ['变更登记前，先说明这次改什么','本集只提出公司变更事项如何分类的问题，先交代主体、地区和发生时间。讲解范围以提供的官方依据为准，尚缺的条件作为待核实项。'],
    ['公司地址变了，哪些口径要分别看','聚焦经营地点变化后需要区分哪些事项，用问题清单说明适用条件。仅依据已提供资料解释，不把一地操作推定为全国统一要求。'],
    ['全国规定和深圳入口，怎么分开读','以全国规则与深圳办理信息的层级差异为讲解问题，呈现依据出处和地区标签。没有深圳依据的部分明确保留待核实，不假设入口或材料清单。'],
    ['材料清单缺依据，这一集先停在问题','讲解怎样识别所需资料是否来自适用的官方来源，并显示尚缺的主体和期间信息。证据不足时不提供确定办理结论，也不编造遇险客户推动剧情。']
  ];
  return entries.map(([title,angle],index)=>({...topic(title,angle,'company',type==='brand_intro'?'围绕已给出的公司与栏目信息建立基本认识':'澄清公司登记问题的主体、地区、时间和适用依据','discovery',['action','dialogue','object_clue','contradiction'][index]),format:'口播',cast_hint:['小都']}));
}

test('three content types receive distinct briefs while keeping the existing request contract',()=>{
  const business=buildTopicRequest(),knowledge=buildTopicRequest({}, {content_type:'knowledge_explainer'}),brand=buildTopicRequest({}, {content_type:'brand_intro'});
  assert.match(TOPIC_SYSTEM_PROMPT,/按 content_type 分工/);
  assert.match(TOPIC_SYSTEM_PROMPT,/knowledge_explainer.*一集只解释一个问题/);
  assert.match(TOPIC_SYSTEM_PROMPT,/brand_intro.*小都单人主讲/);
  assert.match(business.task,/不同剧情冲突的经营故事/);
  assert.match(business.diversity_requirements.business_axes,/6 个不同业务轴/);
  assert.match(business.diversity_requirements.story_structures,/4 种故事结构/);
  assert.match(business.diversity_requirements.conflict,/利益、目标或认知冲突/);
  assert.match(knowledge.task,/适用条件.*真实依据.*每集只解释一个问题/);
  assert.match(knowledge.diversity_requirements.scene_detail,/缺证据就写待核实问题/);
  assert.match(knowledge.diversity_requirements.conflict,/待解释的问题/);
  assert.match(brand.task,/已给出的公司、服务与格言/);
  assert.match(brand.diversity_requirements.scene_detail,/不虚构客户、服务案例或戏剧情节/);
  assert.match(brand.diversity_requirements.conflict,/品牌介绍焦点/);
  assert.match(brand.diversity_requirements.cast,/仅安排小都主讲/);
  for(const request of [knowledge,brand]){
    assert.deepEqual(Object.keys(request),Object.keys(business));
    assert.deepEqual(Object.keys(request.diversity_requirements),Object.keys(business.diversity_requirements));
    assert.deepEqual(request.categories,business.categories);assert.deepEqual(request.story_structures,business.story_structures);
    assert.equal(request.preferred_format,'口播');
    assert.match(request.diversity_requirements.business_axes,/不要求跨业务轴/);
    assert.match(request.diversity_requirements.story_structures,/不要求不同剧情结构数量/);
    assert.match(request.diversity_requirements.opening_styles,/4 种开场方式/);
    assert.doesNotMatch(request.diversity_requirements.history_novelty,/触发事件、人物行动和结尾变化/);
  }
  assert.equal(buildTopicRequest({}, {content_type:'knowledge_explainer',format:'情景剧'}).preferred_format,'情景剧','An explicitly selected supported format is preserved');
});

test('knowledge and brand proposals may share an axis, organization and focus while openings still vary',()=>{
  for(const content_type of ['knowledge_explainer','brand_intro']){
    const raw=informationTopics(content_type),options={content_type,count:4};
    const result=validateTopicBatch(raw,{},options);
    assert.equal(result.length,4);assert.ok(result.every(item=>item.content_type===content_type));
    assert.equal(new Set(result.map(item=>item.category)).size,1);assert.equal(new Set(result.map(item=>item.story_structure)).size,1);
    assert.equal(new Set(result.map(item=>item.conflict)).size,1,'A shared explanation or brand focus does not require fabricated plot conflict');
    catches(()=>validateTopicBatch(raw.map(item=>({...item,hook_type:'dialogue'})),{},options),/开场方式/);
    catches(()=>validateTopicBatch(raw,{}, {count:4}),/业务处境重复|故事结构/);
    catches(()=>validateTopicBatch(raw,{}, {count:4,topic_scope:'focused'}),/故事结构/);
    const fallback=raw.map(({format,...item})=>item);assert.ok(validateTopicBatch(fallback,{},options).every(item=>item.format==='口播'));
    const focused=buildTopicRequest({}, {...options,topic_scope:'focused',topic_direction:'公司登记'});assert.equal(focused.direction,'公司登记');
  }
});

test('informational modes still reject duplicate titles, angles and historical rewrites without treating a common focus as a plot',()=>{
  for(const content_type of ['knowledge_explainer','brand_intro']){
    const options={content_type,count:4},titles=informationTopics(content_type);titles[1].title=titles[0].title;
    catches(()=>validateTopicBatch(titles,{},options),/第 1、2 条/);
    const angles=informationTopics(content_type);angles[1].angle=angles[0].angle;
    catches(()=>validateTopicBatch(angles,{},options),/第 1、2 条/);
    const raw=informationTopics(content_type),old={...raw[0],title:'另一个完全不同的旧标题',conflict:'另一个不同的问题描述'};
    catches(()=>validateTopicBatch(raw,{topics:[old]},options),/历史题目/);
    const historicalFocus={...raw[0],title:'旧版封面排版的介绍方式',angle:'此前通过一句标语的字体与色彩进行画面呈现，解说集中在栏目名称的识别位置。'};
    assert.equal(validateTopicBatch(raw,{topics:[historicalFocus]},options).length,4);
    const missing=informationTopics(content_type);delete missing[1].conflict;catches(()=>validateTopicBatch(missing,{},options),/问题\/介绍焦点/);
  }
});

test('a topic keeps a bounded editorial proposal without inventing fields for old results',()=>{
  const raw=varied(),brief={audience_situation:'交付当天，负责人怕让步后还要无限加需求',viewer_question:'这次让一步，事情会结束吗？',opening_image:'客户把新增需求纸贴到已打包的成品上',turn_or_change:'双方发现争的是使用场景，而非交付数量',payoff:'客户撤下新增清单，双方重写一条用途说明',production_note:'客户与负责人在同一桌边，保留递纸与收回的反应',invented_confidence:99};
  raw[0].editorial_brief=brief;
  const saved=validateTopicBatch(raw);
  assert.deepEqual(saved[0].editorial_brief,Object.fromEntries(Object.entries(brief).filter(([key])=>key!=='invented_confidence')));
  assert.equal(Object.hasOwn(saved[1],'editorial_brief'),false,'older output is not padded with invented audience or payoff');
  assert.equal(brief.invented_confidence,99,'normalization does not mutate the model result');
  for(const content_type of ['business_story','knowledge_explainer','brand_intro']){
    const request=buildTopicRequest({}, {content_type});
    assert.match(request.task,/editorial_brief.*audience_situation.*production_note/);
    assert.ok(request.diversity_requirements.editorial_brief);
  }
  assert.match(buildTopicRequest({}, {content_type:'knowledge_explainer'}).diversity_requirements.editorial_brief,/不编人物冲突/);
});

test('supplied malformed editorial proposals fail before any topic persistence',()=>{
  for(const editorial_brief of [null,[],{payoff:42},{opening_image:'长'.repeat(601)},{production_note:'空\0字'}]){
    const raw=varied();raw[0].editorial_brief=editorial_brief;
    catches(()=>validateTopicBatch(raw),/创作提案/);
  }
});

const simpleTalkOptions={creator_mode:'simple',format:'口播',content_type:'business_story',count:3};
function simpleQuestions(){return [
  topic('第一次找代理记账，先问服务边界','给刚开公司的老板讲一次咨询前的准备：先列出自己实际需要谁做什么，再确认交接、沟通与服务范围。用一张服务事项纸作展示，不许诺特定价格或办理结果。','finance','新老板不知道怎样与服务方把问题说清楚','discovery','choice_question'),
  topic('一张截图，为什么又被追问三遍','用付款截图说明只有金额难以还原业务经过。小都依次示范怎样说清交易对方、用途和时间，帮助经营者减少反复沟通；不把例子包装为真实客户案例。','finance','新老板不知道怎样与服务方把问题说清楚','discovery','object_clue'),
  topic('每月交接资料，先给双方约一个时间','围绕月末临时翻找资料的日常困扰，讲清建立固定交接时间与负责人的用处。将便签上的“有空发你”改为明确约定，只分享组织思路，不编法定期限。','finance','新老板不知道怎样与服务方把问题说清楚','discovery','object_clue')
].map(item=>({...item,format:'口播',cast_hint:['小都']}));}

test('simple talking-head topics ask for useful customer questions without forced plot structures or actors',()=>{
  const request=buildTopicRequest({}, {...simpleTalkOptions,business_goal:'让刚开公司的老板愿意咨询',angle:'新老板与会计沟通'});
  assert.equal(request.count,3);assert.equal(request.creator_mode,'simple');assert.equal(request.business_goal,'让刚开公司的老板愿意咨询');assert.equal(request.preferred_format,'口播');
  assert.match(request.task,/实用短视频选题/);assert.match(request.task,/conflict 表示观众的疑问/);assert.match(request.simple_creator_brief,/不安排问答配角/);
  assert.match(request.diversity_requirements.business_axes,/不要求跨业务轴/);assert.match(request.diversity_requirements.story_structures,/不要求四种剧情结构/);
  assert.match(request.diversity_requirements.opening_styles,/2 种开场方式/);assert.match(request.diversity_requirements.cast,/只填小都/);
  assert.match(TOPIC_SYSTEM_PROMPT,/简洁口播例外/);assert.match(TOPIC_SYSTEM_PROMPT,/具体财税政策结论仍须依据/);
  const story=buildTopicRequest({}, {...simpleTalkOptions,format:'小故事'});assert.match(story.task,/不同剧情冲突的经营故事/);assert.match(story.diversity_requirements.story_structures,/3 种故事结构/);
  const knowledge=buildTopicRequest({}, {...simpleTalkOptions,content_type:'knowledge_explainer'});assert.match(knowledge.task,/真实依据/);assert.equal(knowledge.brand_context.evidence_policy.require_evidence_package,true);
});

test('three simple topics in one domain can share an organization and customer focus while offering distinct useful answers',()=>{
  const raw=simpleQuestions(),result=validateTopicBatch(raw,{},simpleTalkOptions);
  assert.equal(result.length,3);assert.equal(new Set(result.map(item=>item.category)).size,1);assert.equal(new Set(result.map(item=>item.story_structure)).size,1);
  assert.equal(new Set(result.map(item=>item.conflict)).size,1);assert.ok(result.every(item=>item.format==='口播'&&item.cast_hint.length===1&&item.cast_hint[0]==='小都'));
  const callerFormat=raw.map(item=>({...item,format:'情景剧',cast_hint:['店主','会计']}));
  assert.ok(validateTopicBatch(callerFormat,{},simpleTalkOptions).every(item=>item.format==='口播'&&item.cast_hint.join()==='小都'),'Caller-selected single-host presentation remains authoritative');
  catches(()=>validateTopicBatch(raw,{}, {...simpleTalkOptions,creator_mode:'advanced'}),/业务处境重复|故事结构/);
});

test('simple topic validation still rejects repeated content, made-up references and one repeated opening',()=>{
  const duplicate=simpleQuestions();duplicate[1].title=duplicate[0].title;catches(()=>validateTopicBatch(duplicate,{},simpleTalkOptions),/第 1、2 条/);
  const sameAngle=simpleQuestions();sameAngle[1].angle=sameAngle[0].angle;catches(()=>validateTopicBatch(sameAngle,{},simpleTalkOptions),/第 1、2 条/);
  const invented=simpleQuestions();invented[0].source_ids=['made-up'];catches(()=>validateTopicBatch(invented,{},simpleTalkOptions),/知识条目/);
  const raw=simpleQuestions();catches(()=>validateTopicBatch(raw,{topics:[raw[0]]},simpleTalkOptions),/历史题目/);
  catches(()=>validateTopicBatch(raw.map(item=>({...item,hook_type:'dialogue'})),{},simpleTalkOptions),/开场方式/);
});

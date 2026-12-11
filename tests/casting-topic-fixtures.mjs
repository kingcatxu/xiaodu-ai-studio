const topic=(title,angle,category,conflict,story_structure,hook_type)=>({title,angle,category,conflict,story_structure,hook_type,format:'情景剧',audience:'小微企业经营者',source_ids:[],cast_hint:['业务负责人']});
export const variedTopics=()=>[
  topic('核对同一笔退款记录','收银员说退款已经完成，店主却仍把那笔订单当作收入。小都请两人分别描述处理过程，从操作时点的差别找到线索。','finance','退款已经发生，但收入记录仍保留了原金额','discovery','contradiction'),
  topic('招牌已经订好，公司的经营项目还没谈拢','创业者把新招牌搬进办公室，合伙人却提出业务已经调整。小都让两人先说清准备做什么，故事在今天开张还是先统一方案的分歧中推进。','company','开业进度与尚未统一的业务范围发生冲突','choice','choice_question'),
  topic('合伙人把印章装进了自己的包','合作方在门外等签约，一位合伙人却收起了印章。小都追问双方担心什么，发现争执来自一直没有明确的授权分工。','partnership','一个人急着成交，另一个人担心无法参与重大决定','negotiation','action'),
  topic('排班表刚贴出，店长先被员工问住了','店长宣布临时调整班次，员工拿出了前一天约定的安排。双方各以为对方已经同意，小都把两段沟通放到一起，误会才逐渐清楚。','employment','临时排班与员工原先约定的休息安排发生冲突','misunderstanding','dialogue'),
  topic('客户说的都包了，合同里没有这一项','客户拿着聊天截图要求额外服务，负责人翻开合同却找不到这项内容。小都请两人分别重述当初的约定，原本强势的一方才发现漏掉了条件。','contract','客户的口头期待超出书面确认的服务范围','reversal','object_clue'),
  topic('生意最好的一小时，她关掉了外卖','隔壁老板忙着庆祝订单上涨，她却暂停了外卖。小都跟着两边看了一圈，热闹的订单和真正能完成的服务出现鲜明对照。','operations','追求订单数量与团队履约能力之间出现矛盾','parallel','result_first'),
];

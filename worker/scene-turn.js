// The treatment is scratch material. Only verifiable quotations from the
// finished play may be used as seek targets in the rehearsal player.
import { CloudClientDuel } from './client-duel.js';

export const CloudSceneTurn=(()=>{
  const keys=['defense','turn','price'];
  const descriptions=[
    '老板靠什么赢过一回，今天才敢押上身家？写一个观众也信的行业细节。',
    '小都当面经办，肯定他做对的那一截。顺着同一个细节再往下走一步，哪句话他就接不住了？',
    '开头老板最不肯做的那件事。到收尾他亲自怎么做？他因此会丢掉什么？'
  ];
  const field=(description,maxLength)=>({type:'string',description,maxLength});
  const object=properties=>({type:'object',additionalProperties:false,required:Object.keys(properties),properties});
  const schema=(details,max)=>object(Object.fromEntries(keys.map((k,i)=>[k,field(details[i],max)])));
  const pair=cast=>cast?.length===2&&cast.some(a=>a.id==='xiaodu')&&cast.some(a=>CloudClientDuel.clients.includes(a.id));
  function plan(request,base,requirements,client,mode){
    const p=request.payload;
    if(!client&&!p.crisis||mode||p.rehearsal||base.original_script||base.original_drama_text||
       base.revision_note&&!base.initial_handoff||base.series_context?.series||base.series_context?.previous?.length||
       base.conversation_context?.length||/原稿|逐字|照抄|续写|保持不变|锁定|不改|不要改|只改|只动|只换|不要反转|不要冲突|不要改口|开放式结尾|独白/u.test(requirements))return false;
    const format=p.output_schema,props={};
    const settlement=p.crisis?.title==='破产危机'&&missingCalculation(requirements,[]);
    for(const [k,v] of Object.entries(format.properties)){
      if(k===(format.properties.facts?'facts':'body')){
        if(settlement)props.cash_scene=object({
          due:field('老板眼下必须付给谁、付多少？说出不处理会失去的具体东西。',64),
          usable:field('同一天真能动用多少，差额多少？只留一笔一减就懂的账。',64),
          work:field('小都现场怎么替老板处置这笔到期款？写出一个能递给对方的具体方案，说明还要谁答应。',88)
        });
        props.cause=schema(descriptions,96);
      }
      props[k]=v;
    }
    format.properties=props;
    p.output_order=format.required=Object.keys(props);
    const pressure=p.crisis?
      '危机落在此刻的一次抉择。只用委托已有的处境和这门生意里自然长出的麻烦。老板怕的事要亲口问出来。今天到期的事，不能拿明后天的工作计划来交差。':
      '让代价合乎生意的分量，普通委托别添牢狱或破产。';
    const simple=p.crisis?'观众只能听一遍，不方便按计算器。委托没给的数，最多补同一笔账的两个数和一个结果，能不用数字更好。没给时刻不加具体钟点。开场先说自己做过什么、眼下会丢什么，再提出要求。把开头那段对老板特别有利的往事演进去。小都别说“原始链路、申报口径、履约、定性、按属期核”，她得用这行人的话说出眼睛看见的事。':'';
    const ledger=settlement?'这集老板专门付钱来请子都算账。先填 cash_scene，把同一笔欠款从头演到底。只有在明确允许原创虚构且没给具体数字时，才为故事设计两个好心算的整数和差额。真实或限定材料缺数字，就说差哪份凭证，别造数。正文前半由两个人分着说出这笔账，后半小都要替他把这笔欠款的现实处理方案做到手，老板哪怕丢面子也亲自去办。生意做不下去的另一层风险点到就停。阻止他再收钱之后，开场那笔欠款还在，别把它忘了。':'';
    p.task=ledger+simple+'先排一场硬碰硬的对手戏。cause 只写三条能拍的故事素材。'+pressure+
      '开头老板跟熟悉这门生意的受托人讲今天的麻烦，观众听得懂前情，别念“我是做某某的”。让观众先替老板说一句“这回他有理”。小都得真接他的招，先替他保住有理的部分，再借他刚才最得意的证据把他自己说服。让他追问、抢着补完、甚至发现自己害了原本要保住的人。'+
      '收尾让观众亲眼看见他吞回开头那句话要付什么代价。可以是改掉一条指令、放弃一笔眼前利益，或当面对最不敢面对的人说实话，任选贴合他性格的一种。不必原句复读，不靠新人物、电话回音、文书签字或突然认错来交差。最后一句留给事，不给道理。对白不用外层引号。\n'+p.task;
    return true;
  }
  function snapshot(raw,max=96){
    if(!raw||typeof raw!=='object'||Array.isArray(raw))return;
    const items=keys.map(k=>typeof raw[k]==='string'?raw[k].trim():'');
    if(items.every(s=>s&&Array.from(s).length<=max&&!/[\u0000-\u001f]/u.test(s)))
      return Object.fromEntries(keys.map((k,i)=>[k,items[i]]));
  }
  // Count distinct amounts in speech, not stage notes or script length.
  // Keep a user's numbers in their own wording. These checks only trigger a
  // new edit of an unconstrained first draft, never of an existing script.
  function figures(text){
    const s=String(text||'').normalize('NFKC').replace(/(\d),(?=\d{3}(?:\D|$))/gu,'$1');
    const tokens=s.match(/(?:\d+|[零〇一两二三四五六七八九十百千万亿]+)(?:[点.]\d+|点[零一二三四五六七八九]+)?(?:万|亿)?(?:元|块钱|块|%|张|笔|份|单|节课|名|人次|套|件|箱|吨|个月)|(?:[\d零〇一两二三四五六七八九十百千万亿]+(?:\.\d+)?[万亿][零一二三四五六七八九十百千]*)/gu)||[];
    return [...new Set(tokens.filter(s=>!(/^[一两](?:张|笔|份|单|件|套)$|^万一?$/.test(s))))];
  }
  function audit(brief,lines){
    const spoken=lines.map(row=>row.text).join('\n');
    const extra=figures(spoken).filter(n=>!String(brief).includes(n));
    return extra.length>=5?'这场戏在委托外另报了'+extra.length+'组数字。把算账收在同一笔收支里，给观众留两个能对得上的数和一个结果。减掉枝节，不能删原委托数字或删去决定原因。':'';
  }
  // This is a question for the reader, never a requirement to invent a sum.
  // Consider both speakers — the owner may be the one to finish the maths.
  function missingCalculation(brief,lines){
    if(!/(?:算给|算出|算清|算个数|算一下|算算|算一算|算账|核算|测算|算这笔|算现金|算缺口|算明白)/u.test(brief)||
       /(?:别|不用|不必|拒绝|无需|禁止|不想|不要).{0,8}(?:算|金额|数字|报数|钱数)/u.test(brief))return false;
    const dialogue=lines.map(r=>r.text).join('\n');
    const amounts=dialogue.match(/(?:[\d零一二两三四五六七八九十百千万亿点.]+(?:元|块|万|亿)|(?:差|余|剩|缺|收|付|留|扣|少|租|到手|等于|共计|每张|一张|单价|卡价|余额|租金|现金|合计|卖)[了个还差]?[\d一二两三四五六七八九十百千万亿点.]{2,})/gu)||[];
    if(amounts.length>=2||/算不出|还不能算|没法算|算不了|没法报|得先知道|缺.{0,5}(?:数字|金额|单价|明细)|还差.{0,5}(?:单据|报价|凭证)|先不报数|说不准/u.test(dialogue))return false;
    return true;
  }
  const askForMath='老板要小都算给他看。能听出眼下能动的钱、到期要付的钱和两者差在哪吗？缺依据就把缺什么说清，不能替他填数。';
  function preserved(input,next,problem,diagnostic){
    if(!problem)return true;
    const before=input.lines.map(row=>row.text).join('\n'),after=next.lines.map(row=>row.text).join('\n');
    const facts=t=>new Set([...figures(t),...(t.match(/(?:[今明昨后]天|今晚|明早|[本下]周[一二三四五六日天]?|月底|年底|[〇零一两二三四五六七八九十百千万\d]+(?:年|月|天|日|号|点半?|小时|周|分钟|个工作日))/gu)||[])]);
    const prior=facts(before),kept=facts(after);
    const lost=[...facts(input.requirements)].some(n=>prior.has(n)&&!kept.has(n));
    if(lost||audit(input.requirements,next.lines)||next.lines.length<Math.ceil(input.lines.length/2)){
      diagnostic.reason=lost?'重排遗漏了委托中已入戏的数字或期限。':'重排后仍有太多额外数字或删去太多对白。';
      return false;
    }
    return true;
  }
  function review(request,cause){
    if(!cause)return;
    const p=request.payload;
    p.intent=cause;
    p.task+=' 对方承认的只是材料上看得到的事实。别把单据齐全当唯一标准，别凭未看到的转账断言没有退款。要说查到了什么、差什么还不能认。结算时间、收款和可动用余额要分清，别拿算错的差额做反转。';
    p.task+='\nintent 只代表初稿的构想，不能当证据。遮住它再听一遍。老板有没有真说出一个小都必须承认的事实？她做了哪一步，让老板不得不撤回最初的主张？如果中间没这一步，结尾就成了听话。先把这对因果接上，允许联动修改相隔很远的发言。与原委托冲突的日期、到期后才开始的补救、未证实的承诺优先处理。不得增造任何事实。';
  }
  const polish='先对读老板最强硬的那句和最后改口那句，再听中间小都做的那一步。若两头脱节，把彼此照应的两三句一起交稿，哪怕隔了半场。原句的 fixed_terms 连同顺序逐一保留。只调语气、补一个金句都不值得改。';
  const vote='把小都从戏里拿掉，老板的决定还会变吗？看他是在怕她的训话，还是亲自看懂了代价。流畅不能抵消因果、时间或交易上的硬伤。';
  function direct(request,input){
    const p=request.payload;
    if(!input.cause||!p.output_schema.properties.decision||!pair(input.cast))return request;
    p.output_schema.properties.payoff=schema([
      '老板最有把握的依据，能让人觉得他有道理的那句。不要摘委托或心情。',
      '小都接住这个理由，用实际核对结果改变它的含义。不要摘建议、拒绝或恐吓。',
      '老板为此承担具体代价、改变做法的原话。不要摘点头或简单复述。'
    ],36);
    p.output_schema.required.push('payoff');
    p.task+='\npayoff 是同一场争执的三个听点，按先后顺序各从 numbered_lines 的 text 原样摘一段唯一连续原话，带原标点，各不超过36字。没演出来的项填空串。表演上让听者在听见决定性的那个词以后才动，后来收回先前的一个动作。';
    return request;
  }
  function index(source,lines){
    const raw=snapshot(source,36);
    if(!raw||!pair([...new Set(lines.map(r=>r.speaker))].map(id=>({id}))))return;
    let last=-1;
    const out={version:1};
    for(const k of keys){
      const quote=raw[k];
      if((quote.match(/[\p{L}\p{N}]/gu)||[]).length<3)return;
      const i=lines.findIndex(r=>r.text.includes(quote));
      if(i<=last||(lines[i].speaker==='xiaodu')!==(k==='turn')||
         lines.some((r,j)=>j!==i&&r.text.includes(quote)))return;
      out[k]={line:i+1,quote};
      last=i;
    }
    return out;
  }
  return {plan,snapshot,review,direct,index,pair,polish,vote,figures,audit,preserved,missingCalculation,askForMath};
})();

import { CloudClientDuel } from './client-duel.js';

// The writer sees the assignment. The director indexes only the locked play.
// Never use a proposed ending, a character's memory or a review note as proof
// that something actually happened on screen.
export const CloudBusinessDecision=(()=>{
  const fields=['goal','obstacle','intervention','choice'];
  const questions={
    none:'',
    change:'换个办法，哪些钱真会多收或少花？还有哪笔开销跟着走？',
    timing:'老板必须答复的那天，手里的钱和能收回的钱够不够？',
    evidence:'哪条依据还得找当事人核实，才能照现在的打算办？',
    authority:'这件事还得谁点头？对方已经答应了哪一步？',
    cost:'老板现在改主意，原来答应的事准备怎么交代？'
  };
  // Only a requested comparison can change the writer's brief. A price,
  // a deposit or a deadline alone does not make a relationship story about
  // profit. Never classify the boilerplate, model history or actor sheets.
  function economic(p){
    const ask=typeof p.user_message==='string'?p.user_message:'';
    if(/(?:别|不必|不用|不想|(?<!要)不要|无需|不许|禁止)[^，。！？,!?]{0,7}(?:算账|算钱|算[算清一笔]|算盈亏|算利润|省多少|挣多少|赚多少|比成本|算成本|谈钱|讲钱|谈利润|算得失|讲利[润益])/u.test(ask))return false;
    const text=[ask,p.topic?.title,p.production_brief].filter(t=>typeof t==='string').join('\n');
    return /(?:少亏|多赚|多挣|少挣|少赚|多亏|净赚|净亏|多花|少花|能赚|能挣|要亏|得亏|能省|省下|倒贴|亏掉|能多收|能少付)(?:了|下|出|到)?(?:多少|几|多大)/u.test(text)||
      /(?:比一比|对比|比较|测算|算一算|算算|算清|算出|核算|帮.{0,6}算).{0,18}(?:划算|合算|赚不赚|盈亏|成本|毛利|利润|差额|保本|能不能赚|值不值得接|能不能省|亏不亏|会不会亏)/u.test(text)||
      /(?:哪[种个项边家]|怎么做|怎么选|到底|是否|这[单笔]|这么做).{0,12}(?:更划算|更合算|划不划算|合不合算|能不能保本|有没有利润|赚还是亏|亏还是赚|赚不赚钱)/u.test(text);
  }
  function plan(opening,client,initialHandoff=false){
    const p=opening.payload;
    if(!client||p.original_script||p.original_drama_text||p.revision_note&&!initialHandoff||p.series_context?.series||
       p.series_context?.previous?.length||p.rehearsal)return;
    const compare=economic(p);
    const subject=[p.user_message,p.topic?.title,p.production_brief].filter(v=>typeof v==='string').join('\n');
    const relationship=/老朋友|情分|人情|交情|答应过|面子|伤感情|老客户|老熟人|说不出口|怕.{0,9}得罪|(?:当年|当初|最难).{0,12}(?:给过|帮过|救过)|多年.{0,5}(?:朋友|合作|搭档)/u.test(subject)&&
      !/(?:不谈|别讲|不要|不写|不涉及|不演).{0,4}(?:交情|人情|老客|面子)/u.test(subject);
    if(!compare&&!relationship)return;
    const schema=p.output_schema,props=schema.properties;
    const {assistant_note,commission,facts,...rest}=props;
    const pivot={type:'string',maxLength:130,description:'给导演的一句情境说明。老板原本要保住什么？哪个事实让他那招恰好坏了自己的事？凭现有材料还不能下结论，就指出会使决定反过来的那个条件。'};
    const exchange_test={type:'string',maxLength:128,description:compare?
      '试两句能演的对白。老板拿来炫耀的事，为什么让他先笑不出来了？不复读算式。':
      '给演员的两句试戏。小都替老板拟好一句能发给当事人的话，老板把其中一个词改成他自己的说法。不替收件人答话。'};
    // Plan only. No invented headings or empty required fields reach the model.
    const ordered={assistant_note,commission,facts,...(compare?{pivot}:{})};
    for(const [key,value] of Object.entries(rest)){
      if(key==='body')ordered.exchange_test=exchange_test;
      ordered[key]=value;
    }
    schema.properties=ordered;
    schema.required=Object.keys(schema.properties);
    p.output_order=[...schema.required];
    p.task+='\n'+(compare?
      '让老板拿他的算法跟小都较真，让观众有一刻也觉得他对。只比换了做法真正会变的部分。只用一种最顺耳的算法，给观众一个能当场验算的细节，最扎心的结果留给老板自己发现。让他决定肯不肯付这个代价。':
      '老板宁肯自己吃什么亏也要守住这段关系？把那段经历变成两人此刻一个习惯动作或一句实话。让小都把不伤人的办法当面办到手，给老板一句敢直接对老熟人说出口的话。对方一句也不回甚至拒绝，老板的选择还得站得住。谁扛着没办完的事，要看得见。')+
      ' 首场交代谁为什么来找谁。人物可以抢话、逞强、听到半句突然反应过来。对方听懂就停，别替观众总结。别把试戏标签、用户要求或创作术语念出来。';
    return compare?'comparison':'relationship';
  }
  // Keep the same dramatic brief through the editor's pass. The editor never
  // gets the discarded scratch dialogue and must use the actual commission.
  function review(edit,mode){
    if(!mode)return;
    const priority=mode==='comparison'?
      '把核算演成对手戏。老板先拿最风光的数字问小都要一个好消息，等他亲手算出相反结果，小都就别再教他算一遍。结尾的决定必须容得下未知条件。':
      '试着删掉小都。如果老板还得自己想办法、自己措辞、自己查证，这稿要修。请把她当场拟给对方的话或亲手核好的内容直接演出来，老板接过来改成自己的口气再作决定。只用原材料，不增造文件或安排第三人回应。把老交情演进这一步，别只在首尾提一遍。';
    edit.payload.task+=' '+priority+' 先看人物为什么在这一刻来找子都。提防把错误主张写成事实。保留委托里的时间精度，标题也不能杜撰截止时刻。';
    if(edit.payload.rebuild)edit.payload.output_schema.properties.service.description=priority;
  }
  function eligible(input){
    return input.cast?.length===2&&input.cast.some(a=>a.id==='xiaodu')&&input.cast.some(a=>CloudClientDuel.clients.includes(a.id));
  }
  function direct(request,input,series){
    if(series?.id==='choice'||series?.id==='fork'||series?.dual||!eligible(input))return request;
    const p=request.payload;
    const quote=description=>({type:'string',maxLength:36,description});
    // Use quotes rather than model line numbers. Ambiguous matches stay blank.
    p.output_schema.properties.decision={type:'object',additionalProperties:false,required:[...fields,'open'],properties:{
      goal:quote('老板说出开场打算或最想保住什么的原话'),
      obstacle:quote('让原办法站不住脚的关键细节，取自任一人的对白'),
      intervention:quote('小都实际替客户经办、核实或算清什么的原话，只有空泛建议则留空'),
      choice:quote('老板改口、拒绝或做出决定的原话，只有点头认同则留空'),
      open:{type:'string',enum:Object.keys(questions),description:'如果决定还缺一个关键条件，选 change 收支变化、timing 钱的时间、evidence 依据、authority 谁同意、cost 承诺的代价，否则 none'}
    }};
    p.output_schema.required.push('decision');
    p.task+='\ndecision 是给剪辑师查找对白的索引。每项从对应发言的 text 连续摘录一处可唯一定位的原话，含原标点，不超过36字。没演出来就填空字符串。不要摘动作，不要补写。';
    return request;
  }
  function snapshot(raw){
    if(!raw||typeof raw!=='object'||Array.isArray(raw))return;
    const value={};
    for(const field of fields){
      const s=raw[field];
      if(typeof s==='string'&&Array.from(s).length<=36&&s.trim())value[field]=s.trim();
    }
    if(!Object.keys(value).length){
      if(!fields.every(k=>raw[k]===''))return;
      for(const key of fields)value[key]='';
    }
    value.open=typeof raw.open==='string'&&Object.hasOwn(questions,raw.open)?raw.open:'none';
    return value;
  }
  function index(raw,lines,series){
    if(series?.id==='choice'||series?.id==='fork'||series?.dual||!raw)return;
    const cast=[...new Set(lines.map(l=>l.speaker))].map(id=>({id}));
    if(!eligible({cast}))return;
    const card={};
    for(const field of fields){
      const fragment=raw[field];
      const matches=[];
      if(typeof fragment==='string'&&/[\p{L}\p{N}].*[\p{L}\p{N}]/u.test(fragment)){
        lines.forEach(({speaker,text},i)=>{
          if(field!=='obstacle'&&((field==='intervention')!==(speaker==='xiaodu')))return;
          if(text.includes(fragment))matches.push(i+1);
        });
      }
      card[field]=matches.length===1?matches[0]:null;
    }
    if(card.choice&&card.choice<=Math.max(card.goal||0,card.obstacle||0,card.intervention||0))card.choice=null;
    if(!fields.some(field=>card[field])&&!fields.every(k=>raw[k]===''))return;
    const pending=raw.open!=='authority'||lines.some(({text})=>/没.{0,9}(?:见|跟|问|说|认|答|同意|点头|签)|未.{0,7}(?:接|批|核|确认|回复|答|签)|(?:等|得|要|请).{0,9}(?:同意|答复|点头|开口|认下|回话|盖章|批准|签字)/u.test(text));
    card.open=pending&&Object.hasOwn(questions,raw.open)?questions[raw.open]:'';
    return card;
  }
  // Report a proposed entry that may run ahead of the event. We don't
  // know whether a payment was made offscreen, so ask, never certify or
  // rewrite the screenplay. Quoted mistakes and explicit sequencing matter.
  function pendingEntry(lines){
    let planned=false;
    for(const [i,row] of lines.entries()){
      const text=row.text||'';
      if(/(?:打算|准备|回头|待会|一会|今晚|今天|明早|明天|下午|再过|等我|还没|尚未).{0,20}(?:退款|付钱|打款|付款|把钱|转账|付给|退给|退钱|押金.{0,4}退)|(?:钱|定金|押金|尾款).{0,10}(?:照退|今晚退|明天付|还没付|还没退|要退)/u.test(text))planned=true;
      if(!planned)continue;
      if(/(?:等|待|如果|要是|一旦).{0,14}(?:退完|退给|转账|付清|付完|收讫|到账|给了|签收|付款|打款).{0,10}(?:再|才|之后|以后)|(?:退完|付清|交钱|到账|退钱|退款|付款|转账|打款|付完)(?:之|以)?后/.test(text))continue;
      if(/(?:刚才|刚刚|我刚|我已经|我已|钱已经|钱已|款已|钱都|押金已经).{0,6}(?:退了|退给|付了|付清|交给|到账|转过去|转了|给他了)/u.test(text)&&!/[?？]|没|不是|要是|如果|别写/.test(text))planned=false;
      if(!planned||row.speaker!=='xiaodu')continue;
      const entry=/(?:先|这就|现在|直接|马上).{0,5}(?:写|填|记|标|盖|录|入账|登记|落单).{0,15}(?:已付|已退|已收|付讫|结清|已到账|已结清|已清)/u.exec(text);
      if(!entry||/不能|不许|不要|别|不该|万一|怎么能|哪能|要是|如果|[?？]/.test(text.slice(0,entry.index+entry[0].length+1)))continue;
      return {line:i+1,question:'钱是在这句之前交的，还是之后才交？查一下是否把准备付写成了已经付。'};
    }
  }
  function pendingReply(lines){
    for(let i=lines.length-1;i>=0;i--){
      const t=lines[i].text;
      const m=/(?:回话|答复|回复|回应|回信|回电|回消息|吭声|应声)(?:了|以后|后|之后)?[，, ]*(?:我|你|咱们|咱|咱俩)?(?:再|就|才)(?:把.{1,8})?(?:销|结清|清账|平账|当他同意|算他同意|划掉|划了|一笔勾销)/u.exec(t);
      if(!m||/[？?]|别|不能|不可|不许|没法|不等于|拒绝|不答应|不同意|同意后|明确同意/.test(t))continue;
      if(lines.slice(i+1).some(r=>/拒绝|不认|不同意|不接|不肯|不答应|先别|还得|要看|说不行/.test(r.text)))continue;
      return {line:i+1,question:'对方回话就能办，还是得明确答应？如果他不接，眼下的事由谁担？'};
    }
  }
  return {plan,review,direct,snapshot,index,pendingEntry,pendingReply};
})();

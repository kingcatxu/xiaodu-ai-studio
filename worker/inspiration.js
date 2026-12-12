import { CloudDB } from './db.js';

// This is a read-only recommendation feed. Rotating saved ideas never starts an
// AI task, creates a project, or makes a paid request in the background.
export const CloudInspiration = (() => {
  const KINDS = ['口播', '情景剧', '小故事', '服务介绍'];
  const TONES = ['cyan', 'violet', 'amber', 'mint', 'rose', 'blue'];
  const COVERS = {
    '口播':'/creative/talk-studio.webp', '情景剧':'/creative/shop-story.webp',
    '小故事':'/creative/story-comic.webp', '服务介绍':'/creative/brand-film.webp'
  };
  const rows = [
    ['口播','钱进账了，为什么还是不敢花？','从老板熟悉的困惑讲清一个判断','用月底到账提示开场，区分看到余额和知道哪些支出已经约定；给观众一个今天就能做的核对动作，不下税务结论。'],
    ['口播','开店前，先问清谁来收尾','让新老板少走一次沟通弯路','从关店后还没人交钥匙的小事说起，讲清职责、交接和记录怎样问，结尾给一句可以直接发给同事的话。'],
    ['口播','客户一句“都包了吧”，怎么接？','把难开口的话说得有分寸','从客户问服务范围的原话切入，用一个具体服务场景演示如何把交付内容和额外需求说明白，不挤兑客户。'],
    ['口播','报价总被说贵，先别急着降价','用一张交付清单回应顾虑','让小都围绕一次报价沟通，用看得见的交付项目解释价格差别，给老板一个追问句；不编造成交数据。'],
    ['口播','每天很忙，到底忙出了什么？','讲一次看得见的经营复盘','从老板下班还在回消息切入，用完成、等待、下一步三个问题复盘当天工作，避免空泛励志。'],
    ['口播','给会计发一张截图，够了吗？','从聊天记录里的小误会开场','用一张缺少背景的转账截图作开场，示范补齐时间、业务背景和对应资料，让沟通少来回一次，不宣讲未核实政策。'],
    ['口播','合作很熟，为什么还要写下来？','熟人之间也能把话说舒服','从熟人一句你看着办切入，用温和语气给出确认工作范围的消息示例，落在减少误解而非制造焦虑。'],
    ['口播','想找人帮忙，第一次该聊什么？','给犹豫咨询的老板一个起点','用一位第一次咨询的新老板视角，说明带着现状、卡点和想完成的事来沟通即可，轻松邀请留言问题，不做强推销。'],
    ['情景剧','打烊了，收银台怎么还差一笔？','一张退货单让误会转了弯','在小店打烊的同一收银台安排店主和店员同框核对；两人先各有判断，找到时间没对上的退货记录后一起更正，给出生活化反转。'],
    ['情景剧','老板说“发过了”，会计却没收到','双方都没撒谎，线索在群聊里','老板和会计在同一张桌边找资料，老板发在了另一个项目群；反转后现场约定归档位置，不把任何一方演成笨蛋。'],
    ['情景剧','便宜的报价，为什么越做越贵？','拿出两张清单再做选择','让客户与服务人员同框比对两份交付清单，差别来自范围而非谁坑人；结尾客户重新确认需求，语气克制。'],
    ['情景剧','一句“顺手改一下”，忙到了晚上','转折来自没有说清的工作范围','同一办公室里客户指着屏幕提小改动，负责人展开牵连的交付环节；双方重新确认顺序与范围，避免脸谱化冲突。'],
    ['情景剧','说好明天交，怎么理解成下周？','让一场误会在现场被说清楚','安排店主与供应商在收货台同框核对聊天记录，发现对明天交样和明天交货理解不同；把时间和交付物当场写明。'],
    ['情景剧','店里这么热闹，老板怎么笑不出？','从一叠忙乱的待办找出真问题','让老板与搭档在忙碌门店同框，先以为缺人，后发现重复确认和无人交接占了时间；用一次分工调整回应开头。'],
    ['情景剧','换了三个人，为什么都说找不到？','一份资料找到后，责任也说清了','在同一办公桌安排老板和经办人翻找文件，发现每人都存了不同版本；用一个统一命名动作收尾，不做训话。'],
    ['情景剧','客户临走又问：到底谁跟进？','从服务最后一步看见信任','在咨询桌前让客户与小都同框，资料都齐却缺了下一次联系安排；小都写下具体联系人和下次确认事项，自然建立信任。'],
    ['小故事','老板舍不得扔的那张小纸条','小物件带出一次真实选择','讲一位小店老板留着第一次交接纸条的虚构故事：起初像怀旧，后来揭示它提醒大家把承诺写清楚；旁白为主，标明情节为创作。'],
    ['小故事','那天，老客户没有问价格','用一个细节写出被信任的理由','写一个虚构服务故事，老客户先问上次的问题有没有记下来；用准备好的记录推动转折，不虚构真实好评或成交成绩。'],
    ['小故事','打烊后，店里又亮了一盏灯','温暖要落在具体的帮助上','以街边小店打烊为场景，搭档回来并非加班争论，而是把第二天最容易漏的交接补齐；少对白，用动作和环境讲故事。'],
    ['小故事','一份被退回的资料，改变了习惯','挫折之后给出一个小进步','写一位新老板第一次整理业务资料的虚构小故事，转折是从急着补交变成先问清缺什么；不编造办理期限或政策结论。'],
    ['小故事','最忙的一天，他反而提前走了','反转来自把事情交接明白','讲小店经营者先写好交接清单、再安心离开的虚构片段，开头让人以为他逃避，结尾发现团队终于能独立接住工作。'],
    ['小故事','客户带来的不是一袋难题','让咨询从生活细节开始','用客户拿来一袋零散纸张开场，旁白把它们串成一段经营日常；小都先倾听再整理，结尾只留一个明确的下一步。'],
    ['小故事','他说“下次再说”，后来真来了','用前后照应留住观看兴趣','写一段虚构咨询故事，第一次来的人没下决定，小都认真记下问题；再次见面先问上次的卡点，温暖而不强行成交。'],
    ['小故事','一张桌子，两种对账方式','由忙乱到清楚，画面自己说话','用前后两个晚上的桌面变化讲故事：先堆满凭据，后来按业务顺序整理；旁白只讲一个具体收获，不上价值。'],
    ['服务介绍','第一次找我们，会经历什么？','把服务过程拍成看得懂的片段','以小都和客户的第一次沟通为主线，展示了解情况、梳理资料、确认下一步三个真实服务动作；主营仅使用已有品牌档案。'],
    ['服务介绍','别急着给方案，先把问题听完','用服务态度建立第一层信任','拍一条克制的服务介绍，客户说自己的经营卡点，小都复述确认后再说明能帮什么；不许诺包办或效果保证。'],
    ['服务介绍','一份交付清单，比十句口号有用','让客户看见会收到什么','用桌面、资料和沟通片段展示财税代理或工商代办的服务范围如何确认；未知具体服务项目先向我问一个关键问题。'],
    ['服务介绍','我们为什么总要多问一句？','从一个追问体现做事方式','从小都追问业务背景的瞬间开场，解释为了理解实际情况再安排下一步；不增加未经核验的资质、政策和专业结论。'],
    ['服务介绍','老板忙的时候，我们怎样配合？','把省心落在具体的沟通动作','围绕一次资料交接安排做品牌短片：提前列清单、集中沟通、留下记录；只展示可确认的服务过程，不编造服务时效。'],
    ['服务介绍','资料交出去以后，下一步是什么？','回应客户最常见的不确定感','用客户的视角介绍交接后的确认和沟通，结尾自然邀请说出目前卡点；需要公司真实流程时先向我问清楚。'],
    ['服务介绍','介绍我们，从一个真实问题开始','把企业介绍变成一次有用回答','从新老板不知该准备什么的疑问开场，用小都自然说明公司主营与沟通方式，品牌轻量出现，不铺长片头。'],
    ['服务介绍','一次咨询，先把哪件事弄清楚？','让第一次开口变得轻松','展示咨询前后问题如何从一团乱变成一个能执行的下一步，服务范围依照已有品牌信息，不编造客户案例和成功率。']
  ];
  const clean = (value, max = 180) => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max) : '';
  const titleKey = value => clean(value,300).normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu,'');
  const records = value => Array.isArray(value) ? value.filter(item=>item&&typeof item==='object'&&!Array.isArray(item)) : [];
  const timestamp = value => {const time=Date.parse(value||'');return Number.isFinite(time)?time:0;};
  const newest = values => [...values].sort((a,b)=>timestamp(b.updated_at||b.created_at)-timestamp(a.updated_at||a.created_at)||String(a.id||'').localeCompare(String(b.id||'')));
  const isFixture = value => /(?:^|[\s_.-])(?:test|fixture|smoke|e2e|playwright|artifact)(?:[\s_.-]|$)|回归测试|冒烟测试|自动化测试|测试素材|测试作品|(?:链路|界面|流程|发布)验证/i.test([value?.id,value?.name,value?.title].map(item=>clean(item,300)).join(' ')) || value?.is_test===true || value?.fixture===true;
  const kindFor = value => value==='服务介绍'||value==='brand_intro'?'服务介绍':['情景剧','短剧'].includes(value)?'情景剧':['小故事','漫剧'].includes(value)?'小故事':'口播';
  const formatInstruction = kind => kind==='口播'?'约30秒，小都自然口播，给我能直接读的文案，不加角色名前缀。':kind==='情景剧'?'约40秒，用两个人物的动作和简短对白推进，关键互动要在同一镜头同框出现。':kind==='小故事'?'约40秒，以旁白和具体动作讲述，不把每段都改成角色对白。':'约30秒，品牌轻量出现，展示真实服务过程，结尾自然邀请咨询。';
  const messageFor = (kind, detail) => `帮我做一条${kind}短视频，用于经营类账号引流获客。${detail}${formatInstruction(kind)}直接替我安排画面、配音和剪辑；先给我一版可以继续对话修改的内容。`;
  const catalog = rows.map(([kind,title,note,detail],index)=>Object.freeze({id:`idea_${String(index+1).padStart(2,'0')}`,kind,tone:TONES[index%TONES.length],title,note,message:messageFor(kind,detail),image_url:COVERS[kind],cover_kind:'image',source:'library',source_label:'创意推荐'}));

  function cursorValue(value = 0) {
    if(typeof value==='string'&&!/^(0|[1-9]\d*)$/.test(value)||!['number','string'].includes(typeof value))throw CloudDB.error(400,'换组编号须为非负整数。');
    const cursor=Number(value);
    if(!Number.isSafeInteger(cursor)||cursor<0)throw CloudDB.error(400,'换组编号须为非负整数。');
    return cursor;
  }
  function dayKey(value = Date.now()) {
    const time=value instanceof Date?value.getTime():typeof value==='number'?value:Date.parse(value);
    if(!Number.isFinite(time))throw CloudDB.error(400,'推荐日期无效。');
    return new Date(time+8*60*60*1000).toISOString().slice(0,10);
  }
  // Accept only our own registered R2 image paths. No remote trackers, data
  // URLs, encoded separators, traversal, signed queries, or seed portraits.
  function safeImagePath(value) {
    if(typeof value!=='string'||value.length>600||!/^\/media\/(?:uploads|outputs)\/[A-Za-z0-9_./-]+\.(?:png|jpe?g|webp|avif|gif|bmp)$/i.test(value))return '';
    if(value.slice(1).split('/').some(part=>!part||part==='.'||part==='..'))return '';
    return value;
  }
  function references(project) {
    const ids=new Set();
    for(const key of ['cover_asset_id','poster_asset_id','thumbnail_asset_id'])if(project[key])ids.add(project[key]);
    for(const row of [...records(project.scenes),...records(project.clips)]){
      for(const key of ['asset_id','cover_asset_id','poster_asset_id','thumbnail_asset_id'])if(row[key])ids.add(row[key]);
      for(const id of Array.isArray(row.reference_asset_ids)?row.reference_asset_ids:[])ids.add(id);
    }
    for(const id of Array.isArray(project.settings?.reference_asset_ids)?project.settings.reference_asset_ids:[])ids.add(id);
    return ids;
  }
  function imagePool(data, projects) {
    const activeIds=new Set(projects.map(project=>project.id)),liveReferences=new Set(),hiddenReferences=new Set();
    for(const project of records(data.projects))for(const id of references(project))(activeIds.has(project.id)?liveReferences:hiddenReferences).add(id);
    const portraitIds=new Set(),portraitURLs=new Set();
    for(const actor of records(data.actors)){
      for(const row of [actor,...records(actor.visual_versions)]){
        for(const key of ['portrait_asset_id','preview_asset_id'])if(row[key])portraitIds.add(row[key]);
        for(const key of ['portrait_url','preview_url'])if(row[key])portraitURLs.add(row[key]);
      }
    }
    for(const project of records(data.projects))for(const visual of Object.values(project.settings?.actor_visual_snapshots||{}))if(visual?.portrait_asset_id)portraitIds.add(visual.portrait_asset_id);
    const seen=new Set();
    return newest(records(data.assets)).filter(asset=>{
      const path=safeImagePath(asset.url);
      if(!path||seen.has(path)||asset.deleted_at||asset.kind!=='image'||!/^image\/(?:png|jpe?g|webp|avif|gif|bmp)$/i.test(asset.mime||'')||isFixture(asset))return false;
      if(asset.actor_id||portraitIds.has(asset.id)||portraitURLs.has(path)||/seed|character|portrait|voice/.test(asset.origin||''))return false;
      if(asset.project_id&&!activeIds.has(asset.project_id)||hiddenReferences.has(asset.id)&&!liveReferences.has(asset.id))return false;
      if(Number(asset.width)>0&&Number(asset.width)<128||Number(asset.height)>0&&Number(asset.height)<128)return false;
      // Standalone uploads belong to this private site; generated images must
      // be attached to a live project, never an orphaned output from old work.
      if(asset.origin!=='upload'&&!asset.project_id&&!liveReferences.has(asset.id))return false;
      seen.add(path);return true;
    }).slice(0,60);
  }
  function savedIdeas(data, projects, blocked) {
    const usedTopics=new Set(projects.map(project=>project.topic_id).filter(Boolean));
    return newest(records(data.topics)).filter(topic=>!topic.deleted_at&&!isFixture(topic)&&!['archived','completed','published'].includes(topic.status)&&!usedTopics.has(topic.id)&&clean(topic.title)&&!blocked.has(titleKey(topic.title))).slice(0,48).map((topic,index)=>{
      const kind=kindFor(topic.format||topic.editorial_brief?.content_format),title=clean(topic.title,90),angle=clean(topic.angle||topic.editorial_brief?.audience_situation||topic.conflict,420);
      return {id:`saved_${clean(topic.id,100)||index}`,kind,tone:TONES[index%TONES.length],title,note:angle?clean(angle,54):'从你保存的选题继续创作',message:messageFor(kind,`沿用我保存的选题“${title}”。${angle?`切入点：${angle}。`:''}保留具体生活细节，不虚构已发生的客户案例或经营数据。`),image_url:COVERS[kind],cover_kind:'image',source:'topic',source_label:'已保存选题'};
    });
  }
  function recentIdeas(projects) {
    const variants=[
      {kind:'口播',suffix:'客户最想追问的一件事',detail:'换成客户的视角，回答他看完后最可能追问的一个问题，给一个可以执行的小动作。'},
      {kind:'情景剧',suffix:'换个立场，再看这件事',detail:'围绕同一经营场景，换成合作方或员工的立场，让双方先有误解再通过一个具体细节互相理解。'},
      {kind:'小故事',suffix:'这件事的第二天',detail:'写一个新的后续小故事，展示采用一个小改变后第二天发生的具体变化；虚构情节明确作为创作，不宣称真实经营效果。'},
      {kind:'服务介绍',suffix:'第一次咨询，该怎么开口',detail:'从该主题里的顾客困惑切入，说明一次咨询怎样帮助梳理问题与下一步，服务信息以已有品牌资料为准。'}
    ];
    return newest(projects).filter(project=>project.id!=='project_demo'&&clean(project.name)&&!/^未命名|^新作品$|^新对话$/.test(project.name)&&(clean(project.script?.body)||records(project.scenes).length)).slice(0,6).flatMap(project=>variants.map((variant,index)=>{
      const theme=clean(project.script?.title||project.name,64),kind=variant.kind;
      return {id:`follow_${clean(project.id,100)}_${index}`,kind,tone:TONES[(index+2)%TONES.length],title:`${clean(theme,22)} · ${variant.suffix}`,note:`接着“${clean(theme,24)}”换一个角度`,message:messageFor(kind,`我最近做过“${theme}”，请另做一条新的内容，不重复原稿。${variant.detail}`),image_url:COVERS[kind],cover_kind:'image',source:'recent',source_label:'延续最近创作'};
    }));
  }
  function build(data = {}, options = {}) {
    if(!data||typeof data!=='object')data={};
    const rotation=cursorValue(options.cursor??0),day_key=dayKey(options.now??Date.now());
    const day=Math.floor(Date.parse(day_key+'T00:00:00Z')/86400000),turn=rotation%1000000;
    const projects=newest(records(data.projects).filter(project=>!project.deleted_at&&!isFixture(project)));
    // Any existing work title is already a direction the owner has tried. This
    // also excludes completed/published titles without relying on one UI flag.
    const blocked=new Set(projects.flatMap(project=>[titleKey(project.name),titleKey(project.script?.title)]).filter(Boolean));
    const topics=savedIdeas(data,projects,blocked),recent=recentIdeas(projects),images=imagePool(data,projects);
    const items=[],used=new Set(blocked);
    function pick(pool, offset) {
      if(!pool.length)return false;
      for(let step=0;step<pool.length;step++){
        const candidate=pool[(offset+step)%pool.length],key=titleKey(candidate.title);
        if(!key||used.has(key))continue;
        items.push({...candidate});used.add(key);return true;
      }
      return false;
    }
    // Surface real saved work while reserving enough space for all four forms.
    pick(topics,day+turn*3);
    pick(recent,day+turn*5);
    for(const [index,kind] of KINDS.entries())if(!items.some(item=>item.kind===kind))pick(catalog.filter(item=>item.kind===kind),day+turn*3+index*2);
    for(let index=0;items.length<6&&index<32;index++){
      const kind=KINDS[(day+turn+index)%KINDS.length];
      pick(catalog.filter(item=>item.kind===kind),day+turn*3+index*2+1);
    }
    // If the owner has already used all catalog titles in a form, offer an
    // explicit new angle instead of resurrecting a completed title.
    function freshAngle(kind, index = 0){
      const stem=index%2?'从一次没说清的交接开始':'从客户下一次追问开始';
      let title=`${kind} · ${stem}`,attempt=1;
      while(used.has(titleKey(title)))title=`${kind} · ${stem} · 新场景${attempt++}`;
      used.add(titleKey(title));
      return {id:`new_${KINDS.indexOf(kind)}_${index}_${attempt}`,kind,tone:TONES[(KINDS.indexOf(kind)+index)%TONES.length],title,note:'避开已经做过的标题，延展一个新问题',message:messageFor(kind,'避开我现有作品的标题，围绕客户咨询前一个尚未解释的具体问题，先替我提出新的切入点。'),image_url:COVERS[kind],cover_kind:'image',source:'library',source_label:'新角度推荐'};
    }
    for(const kind of KINDS)if(!items.some(item=>item.kind===kind)){
      const index=items.findIndex(item=>items.filter(other=>other.kind===item.kind).length>1);
      const angle=freshAngle(kind);
      if(index>=0)items.splice(index,1,angle);else if(items.length<6)items.push(angle);
    }
    while(items.length<6)items.push(freshAngle(KINDS[(day+turn+items.length)%KINDS.length],items.length));
    // New uploads enter the next feed immediately. The remaining covers rotate
    // deterministically. No remote images are fetched or synthesized here.
    const coverOrder=images.length?[images[0],...images.slice(1).map((_,index)=>images[1+(index+day+turn)%(images.length-1)])]:[];
    for(let index=0;index<Math.min(3,coverOrder.length,items.length);index++){
      const asset=coverOrder[index],slot=(day+turn+index*2)%items.length;
      items[slot].image_url=asset.url;
      items[slot].cover_source=asset.origin==='upload'?'upload':'project';
      items[slot].cover_label=asset.origin==='upload'?'你的参考图片':'你的作品画面';
    }
    const updated=Math.max(Date.parse(day_key+'T00:00:00+08:00'),...projects.map(project=>timestamp(project.updated_at||project.created_at)),...records(data.topics).filter(topic=>!topic.deleted_at&&!isFixture(topic)).map(topic=>timestamp(topic.updated_at||topic.created_at)),...images.map(asset=>timestamp(asset.updated_at||asset.created_at)));
    return {items:items.slice(0,6),day_key,rotation,updated_at:new Date(updated).toISOString(),has_personalized:items.some(item=>item.source!=='library'||item.cover_source)};
  }
  async function feed(env, options = {}) {
    // Fail closed for personal data: if any collection cannot be read, serve
    // curated ideas only. In particular never run ensureSeed on this GET.
    cursorValue(options.cursor??0);
    const collections=['projects','topics','assets','actors'];
    const values=await Promise.allSettled(collections.map(collection=>CloudDB.list(env,collection)));
    const data=values.every(result=>result.status==='fulfilled')?Object.fromEntries(collections.map((collection,index)=>[collection,values[index].value])):{};
    return build(data,options);
  }
  return {feed,build,dayKey,cursorValue,safeImagePath,catalog};
})();

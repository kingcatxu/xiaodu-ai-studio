import { CloudNoirAudio } from './noir-audio.js';
import { CloudSeed } from './seed.js';
import { CloudNoirImages } from './noir-images.js';

// Fixed casting, sound and acting choices travel together. Source is the
// shipped speaker catalogue, never another character's mutable settings.
export const CloudNoirCast=(()=>{
  const rows=[
    ['xiaodu','子都财税顾问','32岁，栗色斜分短波波头、金色耳钉，墨青双排扣西装配象牙白缎面领和金色腕表，佩戴者左胸保留白底蓝色子都胸标','accountantChen',.97,-1,1.04,'沉静女中音','让对方先说完，最后几个字轻而清楚','单眉抬起，目光从手边移到对方','急处压低嗓音，停半拍才说关键名字','您让我替您对账，怎么唯独这笔，不许我看？'],
    ['owner','企业老板','46岁，宽肩方颌、粗眉、两鬓花白的背头，酒红色西装、黑色开领衬衫、钢表','clientXu',1.04,-2,1.09,'厚嗓强攻','开口就拍板，咬字短促，习惯替人做决定','下巴先抬高，受挫时下颌突然松开','想抢话却卡住，吞咽后声音陡然发虚','厂是我开的！我就问你，我会不会坐牢？'],
    ['accountantChen','财务负责人','46岁，黑色齐刘海直短发夹一缕银丝，金丝椭圆眼镜，藏蓝细条纹马甲和象牙白高领','hrNing',.96,-2,1.01,'冷脆女声','轻声报数，尾字像落笔一样收紧','隔着镜片看人，报数时不抬头','被追问时摘掉笑意，逐字咬清日期','我对了三遍。每回，都是同一笔。'],
    ['operatorLan','电商经营者','29岁，深棕高马尾，方腮与浓直眉，石榴红短皮夹克、米白内搭和深蓝牛仔裤','operatorLan',1.11,-1,1.05,'亮嗓快嘴','报销量快，算到退货时忽然慢下来','急着探身，看到实收数眼睛定住','猛地停口，压着一口气把话问完','卖得最好的那天，赔得最多？'],
    ['chefZhou','餐饮老板','49岁，红润阔脸、灰黑寸头、粗眉，壮实身材，象牙白立领厨衣和深灰围裙','growerDu',1.05,1,1.09,'粗粝笑音','嗓子带沙，爱用笑声挡一句追问','厚眉上挑，笑到半截嘴角突然收住','喉头一哽，重读最后一个实词','这店我开了十年，今天连菜都进不起了。'],
    ['founderZhe','创业合伙人','30岁，高瘦，卷黑发和琥珀方框眼镜，浅灰麂皮夹克配酒红针织衫','owner',1.09,1,1.02,'轻快锐声','反应抢半拍，爱用反问盖过迟疑','重心前探，心虚时指尖碰一下镜框','连说半句，再把剩下的话咽回去','钱是进来了，可我签的是个人担保。'],
    ['clientXu','大客户负责人','56岁，瘦长脸，银白背头配灰黑山羊胡，灰褐粗纺西装和深蓝针织翻领衫','laborQin',.89,-2,1.05,'低沉气声','开口慢，用停顿让对面先开价','头稍偏，眯眼等人先让步','语气仍轻，字和字间的距离拉开','你先说清楚，谁替这家公司还钱？'],
    ['lawyerLin','企业法律顾问','39岁，高颧骨，黑色中分长直发、垂坠耳饰，炭黑西装与酒红缎衬衣','doctorTang',.94,-2,1.04,'清冷低声','不绕弯，问题钉在一个动词上','眼神定住，微微侧头等对方自己补充','不抬音量，关键事实单独落地','先别替他回答。这个决定，是谁做的？'],
    ['taxGu','税务服务人员','42岁，圆脸低盘发、深色圆眼镜，浅蓝衬衣、藏青马甲和细领带','lawyerLin',.95,-1,.98,'清晰平声','措辞准确，先接住问题再说范围','目光跟着材料移动，核到疑点才停','把不同程序的名称分开念清','您先告诉我，当时申报了哪一部分？'],
    ['marketLuo','市场监管登记人员','47岁，略长脸、花白短鬓，灰蓝拉链夹克、白衬衫','producerSong',.93,-2,1.02,'温厚男声','嗓音厚，询问有耐心，落点很实','背部前倾，让对方看清核实的位置','慢一点说清资料之间的差别','您说的是股东，我问的是谁在经营。'],
    ['policeShen','社区民警','33岁，利落板寸、健硕肩膀，浅蓝双口袋短袖衬衣和藏青长裤','policeShen',.95,-1,1.08,'短促低音','句与句分明，问话不带预设','直视当事人，等他说完再转头','收紧下颌，稳住音量不喝斥','您亲眼见过，还是听别人说的？'],
    ['cityGao','城市管理人员','41岁，健康肤色、高马尾，灰蓝工装外套肩部有细黄绿反光条','taxGu',1.02,-2,1.08,'明亮硬声','中气足，先招呼再把要求说短','肩膀正对说话人，抬眉等他停下','压住急促的气息，语尾下沉','人先别挤，给店门口留条路。'],
    ['laborQin','劳动保障监察人员','45岁，黑短发、深色方框眼镜，卡其夹克和淡蓝衬衫','buyerQiao',.94,-1,1.03,'稳健中音','每次只问一件事，时间词略重','轻收下巴，目光沿日期走一遍','在两种说法的差异处停顿','他说月底发的。你这儿记的是哪天？'],
    ['socialSu','社保经办人员','27岁，齐刘海丸子头，薄荷绿开衫、白衬衣和灰蓝裙装','xiaodu',.97,-2,.97,'清甜细声','语调轻快，遇到缺口时收住尾音','笑意短暂停住，确认对方听明白再说','放慢语速把关键月份讲清','您别着急，咱们从入职那个月看。'],
    ['producerSong','文旅会展制片','28岁，棕黑蓬松卷发、瘦高，蓝紫飞行夹克、橙色挂绳和米白内搭','founderZhe',1.1,1,1.04,'跳跃男声','话像追着排期走，末尾轻扬','眼神先一步找下个目标，没等到回应才回头','一路快说，提到撤场时哑一下','台都搭好了，你现在让我撤？'],
    ['doctorTang','诊所负责人','52岁，银黑短卷发、琥珀色眼镜，白色外套内穿紫灰色刷手服','landlordFang',.92,-2,1,'柔韧中音','声线圆润，遇到关键处语尾很稳','缓慢眨眼，微微抿住嘴角','压低音量，先让人安心再说代价','药款明天到期，这个钱我不敢动。'],
    ['growerDu','合作社经营者','63岁，深肤色、灰白胡须、灰绿遮阳帽，沙色夹克配酒红针织衫','marketLuo',.92,-2,1.06,'老成沙音','胸腔共鸣，像在地头和熟人商量','手掌松开，眼角先皱起来','先长出一口气，再讲最难开口的话','货烂在地里，明年拿什么买种子？'],
    ['foremanDeng','工程项目经理','48岁，宽方脸、浓平眉，黄色安全帽、橙色反光背心和灰蓝工装','chefZhou',.98,-1,1.1,'浑厚硬嗓','短句有劲，交代事情一口一个落点','肩膀先沉，眼睛盯住对方','突然压低声音，不靠吼叫','工程验收了，钱呢？我拿什么再开工？'],
    ['brokerHe','报关专员','35岁，黑色低马尾、窄长脸，海军蓝西装、雾蓝丝巾和灰色长裤','socialSu',1.02,-1,1.01,'冷亮快声','语速快，专有名词放慢半拍','先比照两处，再抬眼确认','收起客套，短句直问','货已经出了港，单子上怎么还是旧抬头？'],
    ['engineerLin','研发工程师','31岁，侧分黑色短碎发，灰色拉链外套、藏蓝滚边与冰蓝内搭','engineerLin',1.04,-1,.98,'清透轻声','推敲时断开，想通后把后半句连起来','盯着一点，想通后眉间迅速展开','不再犹豫，反问只落在关键词上','样机还在这里，谁说已经交付了？'],
    ['landlordFang','商铺业主','64岁，银色短卷发，酒红粗花呢外套与玉绿胸针、手镯','brokerHe',.9,-3,1.04,'绵里带刺','慢条斯理，称呼越亲切，条件越硬','嘴角还挂着笑，眼尾先冷下来','不急着回答，把最后一个字拉长','租金我能等，银行会等我吗？'],
    ['keeperLiang','仓库主管','48岁，宽颧骨、低侧辫，赭黄色工装马甲和灰蓝卷袖衫','cityGao',.98,-3,1.06,'沉实直声','说话利索，数量和去向分开咬清','重心落稳，眼神回到刚才的位置','先停手，缓一拍说出结果','出库的货我认，退回来那批呢？'],
    ['cashierTao','收银员','23岁，栗棕短发、浅雀斑，米白翻领衫、靛蓝牛仔围裙与棕皮肩带','cashierTao',1.1,2,.99,'少年亮声','尾音明亮，着急时抢在问句前开口','眼睛睁大后下意识抿嘴','吸一口气，压住发颤的句尾','那天我值班，钱真的退回去了。'],
    ['buyerQiao','采购负责人','51岁，盐胡椒短发、唇边胡茬，藏蓝工装夹克、浅色内搭和黑表','foremanDeng',.98,-2,1.04,'低缓磁声','报价时慢，说交期时突然加快','习惯偏一下头，看对方反应再出价','把声音压低，逼对方确认条件','这价我能谈，账期我可不敢再让。'],
    ['hrNing','人事主管','36岁，侧分卷发挽低髻、珍珠耳钉，米白双排扣西装和烟粉内搭','keeperLiang',.99,-1,1,'暖声慢落','起句给台阶，后半句明确边界','肩膀放低，听到推诿时背脊挺直','换一次气，再平静地说不','我能帮您解释，不能替人家签字。']
  ];
  const entries=rows.map(([id,role,look,source,speed,pitch,volume,label,trait,gesture,pressure,line])=>{
    const original=CloudSeed.actors.find(a=>a.id===id);
    const voice=CloudSeed.actors.find(a=>a.id===source).voice;
    const [width,height,size,sha256]=CloudNoirImages[id];
    const version=id+'_noir_v8',asset='portrait_'+version,url='/media/seed/actors/noir-v8/'+id+'.jpg';
    const [duration,bytes,checksum]=CloudNoirAudio[id];
    return {id,original,role,label,trait,gesture,pressure,line,
      sample:{id:'audition_'+version,name:original.name.split('（')[0]+'_商战试音.mp3',kind:'audio',mime:'audio/mpeg',url:'/media/seed/actors/voices-v8/'+id+'.mp3',
        actor_id:id,text:line,voice_id:voice.voiceId,model:voice.model,origin:'character-version',duration,size:bytes,sha256:checksum},
      voice:{...voice,speed,pitch,volume,revision:Number(original.voice.revision||0)+1,locked:true,audition_status:'pending'},
      visual:{id:version,actor_id:id,asset_id:asset,label:'商战悬疑 · 3D',url,name:original.name.split('（')[0]+'_商战定妆.jpg',mime:'image/jpeg',width,height,size,sha256,
        look:'电影感三维动画，'+look+'。按母图保留年龄、五官和服装，眼眉和口型随对手变化。虚构角色，无真实机关标识和编号。'}};
  });
  const find=id=>entries.find(c=>c.id===id);
  const active=actor=>actor?.active_visual_version_id===actor?.id+'_noir_v8';
  const matches=(voice,other)=>['voiceId','model','speed','pitch','volume'].every(k=>voice?.[k]===other?.[k]);
  const profile=id=>{
    const c=find(id);
    return c?{trait:c.trait,gesture:c.gesture,restraint:c.pressure,voice:c.label+'，'+c.pressure}:null;
  };
  function forProject(actor,project){
    if(!actor?.previous_cast||project?.cast_edition===8)return actor;
    return {...actor,...actor.previous_cast};
  }
  function register(actor,member){
    const {voice,original,trait,gesture,pressure,sample}=member;
    if(!matches(actor.voice,original.voice)||actor.voice.revision!==original.voice.revision||
       actor.voice.label!==original.voice.label||actor.voice.locked===false||actor.sample_asset_id||
       (actor.sample_url||'')!==(original.sample_url||''))return {};
    const previous_cast={role:actor.role,performance:actor.performance,voice:actor.voice,sample:actor.sample||null,sample_url:actor.sample_url||'',sample_asset_id:actor.sample_asset_id||null};
    return {previous_cast,voice:{...voice},sample_asset_id:sample.id,sample_url:sample.url,
      sample:{text:sample.text,duration_seconds:sample.duration,kind:'商战悬疑定妆试音'},
      ...(actor.performance===original.performance?{performance:[trait,gesture,pressure].join('。')+'。'}:{}),
      ...(['owner','xiaodu'].includes(actor.id)&&actor.role===original.role?{role:member.role}:{})};
  }
  return {entries,find,active,matches,profile,register,forProject};
})();

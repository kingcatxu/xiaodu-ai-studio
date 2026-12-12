import { CloudGuestArt } from './guest-art.js';

// Fictional recurring roles. Colloquial agency names help resolve script
// speakers. They are not separate agencies or factual sources for a ruling.
export const CloudGuestCast = (() => {
  const profiles=[
    {
      id:'taxGu',short:'顾老师',role:'税务服务',
      aliases:['税务局','税务窗口人员','税务人员','税务老师','税务窗口','税务局工作人员'],
      scenes:'办税服务厅、税务局咨询、申报记录、发票与收款差异。先问发生了哪笔交易，再厘清待核实的项目。',
      look:'38岁女性，低盘发、椭圆眼镜，浅蓝衬衣配深蓝马甲',
      performance:'先把对方慌乱的叙述接住，再温和追问同一笔款的两个日期。'
    },
    {
      id:'marketLuo',short:'罗科长',role:'市场监管（工商登记）',
      aliases:['工商','工商局','工商窗口','工商局工作人员','市场监管','市场监管局','登记窗口','市场监管人员'],
      scenes:'工商局、市场监管窗口、开业登记、地址或股东变更、门店公示、消费投诉。把登记事项和经营者之间的争议分清。',
      look:'45岁男性，银灰鬓角，白衬衣配深灰蓝夹克',
      performance:'话少，听见两个不同的名称会停一下，把问题交还给双方。'
    },
    {
      id:'policeShen',short:'沈警官',role:'社区民警',
      aliases:['公安','公安局','民警','警察','社区警官','派出所民警','公安民警'],
      scenes:'街区警务室、派出所、公安接报、商户报案、失物、疑似冒名来电。听取各方描述，区分亲历与转述，保留调查空间。',
      look:'33岁男性，利落板寸，清爽蓝色短袖、深藏青工装裤',
      performance:'稳住争执双方，视线先找到最不安的人，按先后顺序问经过，不抢着定性。'
    },
    {
      id:'cityGao',short:'高队长',role:'城管',
      aliases:['城管局','城管队长','城管队员','城管人员','城市管理人员'],
      scenes:'街区巡查、城管沟通、店外摆放、夜市摊位、通道占用、沿街邻里矛盾。让经营者和行人看到彼此的难处。',
      look:'40岁女性，高马尾，灰蓝工装外套配荧光绿肩条',
      performance:'带人换个站位看现场，语气明快，提出方案时缓一拍听意见。'
    },
    {
      id:'lawyerLin',short:'林律师',role:'企业法律顾问',
      aliases:['律师','企业律师','法律顾问','公司律师'],
      scenes:'律师会谈、合伙与股权、合同违约、劳动争议、消费者纠纷。对照约定和实际履行，指出证据缺口与可选路径。',
      look:'36岁女性，长卷发，墨绿西装配米色衬衣',
      performance:'听完才反问，把对方略过的那个词轻轻重复一遍，不替法院下结论。'
    },
    {
      id:'laborQin',short:'秦老师',role:'劳动保障监察',
      aliases:['劳动局','劳动局工作人员','劳动监察','劳动监察员','劳动保障监察员','劳动监察人员'],
      scenes:'人社服务中的劳动保障监察、俗称劳动局的来访场景、欠薪投诉、考勤和工资明细。听取劳动者与用人单位各自的时间线。',
      look:'43岁男性，短发、方框眼镜，卡其夹克',
      performance:'先听完一方再转向另一方，只在双方日期对不上的地方停顿。'
    },
    {
      id:'socialSu',short:'苏老师',role:'人社社保服务',
      aliases:['人社局','人社局工作人员','人社窗口','人社工作人员','社保窗口','社保经办员','社保工作人员'],
      scenes:'人社局服务大厅、社保经办窗口、参保记录、社保转移接续、入离职衔接和就业咨询。先分清这次要办的事项和月份。',
      look:'28岁女性，齐刘海丸子头，水绿色开衫配白衬衣',
      performance:'先说一小步，等人跟上再往下讲。遇到记录缺口会收起笑意重新核对。'
    }
  ];
  const voices={
    taxGu:['客服婉君','multi_female_jietingkefu_wanjun_v3_uranus_bigtts',.98],
    marketLuo:['渊博小叔','zh_male_yuanboxiaoshu_uranus_bigtts',.95,'2.0'],
    policeShen:['高冷沉稳','zh_male_gaolengchenwen_uranus_bigtts',1.02,'2.0'],
    cityGao:['外呼凌凌','multi_female_wenroucuishou_lingling_v3_uranus_bigtts',1.04],
    lawyerLin:['Tina老师','multi_female_yingyujiaoxue_v3_uranus_bigtts',.97],
    laborQin:['深夜播客','multi_male_shenyeboke_v3_uranus_bigtts',.96],
    socialSu:['营销小楠','multi_female_yingxiaokefu_xiaonan_v3_uranus_bigtts',1.03]
  };
  const actors=[],assets=[],names=new Map();
  const created_at='2026-12-13T00:00:00.000Z';
  for(const p of profiles){
    const {id,short,role,scenes,performance}=p;
    const {width,height,size,sha256}=CloudGuestArt[id];
    const name=short+'（'+role.replace('（',' · ').replace('）','')+'）';
    const look='电影感三维动画，'+p.look+'。保持成年比例和职业造型，表情与剧情同步。虚构人物，无真实机关徽章、编号或标识。';
    const file='actors/guests/'+id+'.png',url='/media/seed/'+file;
    const version=id+'_cinema_v6',asset='portrait_'+version;
    const [voiceName,voiceId,speed,modelVersion='3.0']=voices[id];
    const portrait={file,bytes:size,sha256};
    const visual={id:version,label:'电影感 3D · v6',portrait_asset_id:asset,preview_asset_id:asset,portrait_url:url,preview_url:url,
      look,approval_status:'candidate_not_approved',created_at};
    names.set(id,[...new Set([role,...p.aliases])]);
    actors.push({id,name,role,scenes,look,performance,asset_version:1,
      voice:{provider:'seed',model:'doubao-seed-tts-'+modelVersion,voiceId,speed,volume:1,pitch:0,revision:1,
        locked:true,label:voiceName+' '+modelVersion,audition_status:'pending'},
      portrait,preview:{...portrait},references:[],sample:null,sample_url:'',active_visual_version_id:version,
      portrait_asset_id:asset,preview_asset_id:asset,portrait_url:url,preview_url:url,visual_versions:[visual],
      created_at,updated_at:created_at});
    assets.push({id:asset,name:short+'_电影感3D_v6.png',kind:'image',mime:'image/png',url,duration:0,width,height,size,sha256,
      origin:'character-version',actor_id:id,visual_version_id:version,approval_status:visual.approval_status,
      created_at,updated_at:created_at});
  }
  return {actors,assets,aliases:id=>[...(names.get(id)||[])]};
})();

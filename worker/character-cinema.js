import { CloudCharacterStyles } from './character-styles.js';

// One neutral reference per actor. Expression sheets and scene tests are not
// identity references and must never be sent as extra actors.
export const CloudXiaoduCinema = {
  id:'xiaodu_cinema_v6',
  label:'电影感 3D · v6',
  asset_id:'portrait_xiaodu_cinema_v6',
  url:'/media/seed/actors/xiaodu-cinema-v6.png',
  name:'小都_电影感3D_v6.png',
  mime:'image/png',width:1024,height:1536,size:1505329,
  sha256:'c8e9604c28eaaa5e71273862674631ca66bc2fd4832fb4ffc6d834c94dc389be',
  identity_id:'XD_MAIN',approval_status:'candidate_not_approved',
  logo_url:'/media/seed/brand/zidu-logo-v1.webp',
  look:'小都，28岁左右的中国女性财税顾问。电影感三维动画，按母图保持成年比例、柔和鹅蛋脸、深棕杏眼、自然眉和深栗色侧分齐下巴短发，发梢微卷。暖肤色，面部有细腻体积光。白色短袖针织上衣、炭黑翻领无袖马甲及长裤、米白低帮鞋。蓝色公司图形白底胸标位于佩戴者左胸，即正面画面右侧，保持方向和颜色。善于倾听，机敏而温和，表情随场景变化，避免全程保持母图微笑。'
};

export const CloudSupportingCinema = [
  ['producerSong','青年男性，蓬松短卷发，浓眉笑眼',1582705,'7721b134c82d55a9f1ba0793819ffea4c13fad79d0ec0d3c83a10578365255e7'],
  ['doctorTang','中年女性，眉眼沉着，脸颊圆润',1510957,'d8c5bd030b3da11c9c6b646f5f14f5abfcdfe25f722ee1cbd67001133a56f8fb'],
  ['growerDu','年长男性，暖棕肤色，眉毛灰白，眼角有笑纹',1818274,'f7c6d1d1aaa9537f221df08c76cc18eac43fe00fb2b43c59fa416454191fc6cd'],
  ['foremanDeng','中年男性，宽下颌、浓平眉、肩背宽厚',1844665,'160e878f643b75f0b59bdea9ffde297a75f4700a390456a7196c666b3656dc8b']
].map(([actor_id,identity,size,sha256])=>{
  const prior=CloudCharacterStyles.find(s=>s.id===actor_id),id=actor_id+'_cinema_v6';
  return {id,actor_id,asset_id:'portrait_'+id,label:'电影感 3D · v6',
    name:prior.name+'_电影感3D_v6.png',url:'/media/seed/actors/cinema-v6/'+actor_id+'.png',
    mime:'image/png',width:1024,height:1536,size,sha256,approval_status:'candidate_not_approved',
    look:'电影感三维动画，'+identity+'。'+prior.look+'。保持原有年龄、头身比例和服装，表情跟着剧情变化。'};
});

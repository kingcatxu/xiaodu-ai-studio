import {writeFile} from 'node:fs/promises';
import {CloudMarket} from '../worker/market.js';

const {examples:rows,as_of:date,benchmarks:{dehui}}=CloudMarket.catalog();
const n=value=>value==null?'—':value.toLocaleString('zh-CN');
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const link=(id,label)=>{
  if(!rows.some(r=>r.id===id))throw Error('Unknown video '+id);
  return '<a target="_blank" rel="noopener noreferrer" href="https://www.douyin.com/video/'+id+'">'+esc(label)+' ↗</a>';
};
const unique=items=>new Set(items.map(row=>row.author)).size;
const high=signal=>rows.filter(r=>r.signal.includes(signal));
const cards=rows.map(r=>`<article data-likes="${r.likes??-1}" data-saves="${r.saves??-1}" data-followers="${r.followers??-1}" data-signal="${r.signal}">
  <small>${esc(r.author)} · ${esc(r.date||'发布日期未核实')}</small>
  <h3>${link(r.id,r.title)}</h3>
  <div class="tags">${r.signal}　/　${r.pattern}</div>
  <dl>${['赞','评论','收藏','分享','粉丝'].map((label,i)=>'<div><dt>'+label+'</dt><dd>'+n(r[['likes','comments','saves','shares','followers'][i]])+'</dd></div>').join('')}</dl>
  <p><b>${esc(r.source)}</b>　${esc(r.note)}</p>
  <p><b>子都可以试</b>　${esc(r.use)}</p>
  <small>${esc(r.limit)} ${r.shipin?'<a target="_blank" rel="noopener noreferrer" href="https://www.douyin.com/shipin/'+r.shipin+'">查看聚合页 ↗</a>':''}</small></article>`).join('\n');
const report=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>子都创作研究｜从抖音财税短剧到老板委托</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f7f5ef;color:#202d30;font:16px/1.8 system-ui,"Microsoft YaHei",sans-serif}main,header div,nav div{max-width:1140px;margin:auto;padding:0 5%}header{background:#103b3b;color:white;padding:56px 0 46px}header p{color:#c8e6df;max-width:760px}h1,h2,h3{line-height:1.35;text-wrap:balance}h1{font-size:clamp(30px,4vw,51px);margin:24px 0}h2{margin:0 0 22px;font-size:clamp(24px,3vw,33px)}h3{margin:12px 0}header small{color:#f3c17c}b,a{color:#00665c}a{text-underline-offset:4px}nav{background:#fff;border-bottom:1px solid #d9dcd5}nav div{display:flex;gap:24px;overflow:auto;white-space:nowrap;padding-block:14px}nav a{text-decoration:none;font-weight:650}small{font-size:13px;color:#576766}section{margin:46px 0}.grid,aside,#cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px}aside{grid-template-columns:repeat(4,1fr);background:#e1ede5;padding:18px 24px;border-radius:10px}strong{display:block;font-size:31px;color:#115b51}article,.scene{background:white;border:1px solid #d6e0db;border-radius:10px;padding:20px}article p{margin:10px 0;font-size:15px}article h3 a{text-decoration:none}article h3 a:hover{text-decoration:underline}.tags{color:#924b20;font-size:14px}dl{display:flex;justify-content:space-between;margin:14px 0;padding:10px 0;border-block:1px solid #e2e4e0;flex-wrap:wrap;gap:6px}dt{font-size:13px;color:#576766}dd{margin:0;font-weight:bold;font-size:15px}blockquote{margin:20px 0;padding:12px 20px;background:#fff1d9;border-left:4px solid #c47936}.scene{margin:18px 0}.scene p{margin:9px 0}.scene em{display:block;font-style:normal;color:#556768;background:#edf4f1;padding:10px 16px;margin:16px 0}.tools{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:20px 0}.tools>*{font:inherit;background:#fff;color:inherit;border:1px solid #adbcb5;border-radius:6px;padding:8px 12px;min-width:0}input{flex:1 1 220px}output{font-weight:bold}li{margin:10px 0}h2 i{font-size:18px;color:#9d4f1b;font-style:normal;margin-right:12px}footer{padding-bottom:60px}article[hidden]{display:none}@media(max-width:790px){.grid,#cards{grid-template-columns:1fr}aside{grid-template-columns:1fr 1fr}article,.scene{padding:16px}nav div{gap:16px}}@media print{.tools,nav{display:none}article{break-inside:avoid}header,header p,header small{background:white;color:black}#cards{display:block}#cards article{margin:10px 0}}
</style>
<header><div><small>子都　/　内容研究　·　${date}　/　抖音公开样本</small>
<h1>老板看完，凭什么把账交给你？</h1>
<p>一条视频可以让会计觉得痛快，另一条能让老板拿起自己的结算单。子都可以把两件事接起来。开头让人急着知道“这单还接不接”，结尾让人看见，小都究竟查出了哪一行。</p></div></header>
<nav><div><a href="#dehui">德汇对照</a><a href="#peers">同行差异</a><a href="#drama">两集导演本</a><a href="#test">试拍与复盘</a><a href="#library">样本检索</a></div></nav>
<main><section><aside><div><strong>${rows.length}</strong>作品 · ${unique(rows)} 个账号名</div><div><strong>${high('高赞').length}</strong>点赞 ≥ 1,000</div><div><strong>${high('高收藏').length}</strong>收藏 ≥ 500</div><div><strong>${unique(high('高粉'))}</strong>作者粉丝 ≥ 10 万</div></aside>
<p>三项分别统计，可重叠。门槛由本次研究设定。公开页没有可比的剧本评分，也看不到投流、完播或合同。以下把公开观察、创作判断和待测试的原创故事分开。</p></section>
<section id="dehui"><h2><i>01</i>德汇最值得学的，是开场那一眼</h2>
<p>从<a target="_blank" rel="noopener noreferrer" href="https://www.douyin.com/user/MS4wLjABAAAAIgOB8-uvQwVxo4ZXpiXZtZYDv25aYZxjpLb8qAj9Zjw?from_tab_name=main">海南德汇财税主页 ↗</a>逐条登记 ${dehui.total} 条可见作品，主页当时显示 4,627 粉丝。按展示精度合计约 85,106 赞，中位数 ${dehui.median}，36 条不足 50 赞。前三条合占约 ${dehui.top3_share}%。此处的分母只含这批作品，未使用账号累计获赞。</p>
<div class="grid"><article><h3>同系列，差距有多大</h3>
<p>按题名归类的 ${dehui.series} 条“会计被抓”作品中，${link('7708194951012510377','第一条')}约 4.9 万赞，${link('7706717085220932580','第二条')}约 1.7 万，${link('7706011433293297407','第三条')}约 1.6 万。其余六条只有 19 到 127 赞。</p>
<p>11 月 15 日的 19 秒片有 2,303 收藏和约 5.2 万分享。11 月 11 日的 16 秒片则有 3,917 收藏和约 2.1 万分享。另两条同样短的 ${link('7707843821241435300','17 秒片')}与${link('7707466009515126121','相邻一期')}只有 58、109 赞。</p></article>
<article><h3>可见画面与观众反应</h3><p>主页三条蓝色置顶用地域与服务说清业务。剧情封面反复出现深色西装、盘发眼镜和反差表情，用大字点金额或问题。最高赞片的开场已经在追问发票，近景边缘仍保留听者侧脸。${link('7707092229315174249','工资表一集')}约第 1 秒也进入质问。</p>
<p>最高赞片首屏可见留言多谈经办责任、工资和拒绝的代价。对老板是否愿意委托，证据有限。子都可以把追问权交给客户，让他直接质疑一笔钱。</p></article></div>
<blockquote>试拍时先给老板和小都同框。老板按住准备签的单子，小都只做一件事，把另一份凭据贴到同一行。切近景保留老板的手。观众应该先看见他的手松开，再听到他改口。</blockquote>
</section>
<section id="peers"><h2><i>02</i>把同行分开看，决定每一集要验证什么</h2>
<div class="grid">
<article><h3>把抽象争论改成谁来付钱</h3><p>${link('7623593434267323658','王亮聊股权 · 合伙四问')}约 3.9 万赞、4.5 万收藏，${link('7670476363303832883','同号谈经营贡献')}2,939 赞、959 收藏。两条作者粉丝快照约 48 万。具体问题下，评论有人带着分工和出资比例追问。</p><p><b>子都试法</b>　同一张分配计划，老板和合伙人对“对半”各有解释。最后留下一张签字前都看得懂的试算表。不同发布时间、曝光和投流限制了比较。</p></article>
<article><h3>让人把视频留到明天用</h3><p>${link('7637766683821722906','我有个系统 · 白条')}7,040 赞、2,898 收藏，${link('7654801283353758991','同号毛利题')}736 赞、645 收藏。${link('7638597427284561161','算账的猫')}仅 990 粉丝快照，头程费用题却有 911 收藏。收藏量除以点赞量不能推出观众收藏率。</p><p><b>子都试法</b>　让卖家当场算一遍同一趟货的运费。一个问题讲透比在一条片里轮流介绍五项服务更便于测试。</p></article>
<article><h3>高粉账号如何讲老板听得懂的话</h3><p>${link('7448886844542029107','小辉教你开公司')}粉丝快照 133.2 万，工作室主题 5,625 赞、3,506 收藏。${link('7430751245662457145','慕有枝')}快照 185.2 万粉，先问钱怎样拿回去，单片互动缺失。${link('7551810429921856827','另一个 14.1 万粉账号')}的提现题只见 40 赞、16 收藏。</p><p><b>子都试法</b>　开口用客户的词。比如“招牌写的是我，为什么他不肯跟我签？”在订单上指出对方要核实的是哪一项。</p></article>
<article><h3>保住老板的体面</h3><p>${link('7659723236091107301','和财财税顾问')}4,178 赞、8,586 分享。可见评论中有人接梗，也有人质疑拿客户开玩笑。${link('7696819283438964010','一条珠宝财税作品')}的作者在评论中拒绝透露客户细节。后者只作信任行为观察。</p><p><b>子都试法</b>　老板问同行的销售额，小都把表翻过去。老板一愣，小都拿出空表，带他用自己的回款算出接单底价。</p></article>
<article><h3>财务娱乐与真实委托分开评估</h3><p>${link('7612247646342784249','奇妙迪士勾')}约 16.8 万赞、2.6 万收藏，题名让观众估价，评论续梗。${link('7452570200005807369','王盖er')}约 4.6 万赞，留言延伸出许多财务人的年末烦恼。这些是相邻娱乐或职业话题。</p><p><b>子都试法</b>　用“你这张表值多少钱”开场，等老板自己找出一笔重复付款再回答。不把同行夸张的税额、员工冲突当作子都的专业依据。</p></article>
<article><h3>真正值得回复的问题长什么样</h3><p>${link('7681925462502804763','财税一筒')}只有 4 赞，评论却有人问能否办理。${link('7640131118918488805','阿庆的注销题')}1,059 赞、1,000 收藏，公开文稿按地点和主体情况分流。${link('7680863170358201482','方舟财税小陈')}与${link('7687913416270384419','广州方舟企服')}分开记录，均仅作对照。</p><p><b>子都试法</b>　问一句“你是准备退租，还是已经交钥匙了？”用答案判断下一项要查的材料。留言中相似询价按线索去重，无法验证身份的不算有效客户。</p></article></div></section>
<section id="drama"><h2><i>03</i>两集可试拍的原创委托故事</h2>
<p>以下人物、数字和交易均为虚构。对白给表演留出气口，镜头按动作衔接。模型单段时长不足时沿动作拆段，保持人物、衣服、声音、道具位置和光线连续。关键金额、订单号用后期字卡与画面校对。</p>
<div class="scene"><small>第 01 集　/　家居外贸　·　跨境结算核对　·　双人一场</small>
<h3>《这封催款信，你替我删了吧》</h3>
<p><b>封面</b>　还差两千美金，催不催？</p>
<em>档口快打烊。窗外卷帘门一扇接一扇落下。左边的梁姐已经把催款邮件写好，右边的小都来交月末对账表。梁姐的大拇指压住触控板。</em>
<p>梁姐　你来得正好。尾款差两千美金，他还好意思催我发第二柜。你替我瞧瞧，这句英文，够不够硬？</p>
<p>小都　您上回说，头一柜他还多给了钱。怎么这回翻脸了？</p>
<p>梁姐　我就是念他头一回痛快，拖到今天才催。你看，单子一万二，银行进来一万。差多少，我还能算错？</p>
<em>小都把装着第一柜资料的透明袋摊开。镜头留在两人之间。袋角贴着梁姐自己写的“一号柜，已齐”。</em>
<p>小都　第一柜多少钱？</p>
<p>梁姐　八千。那回他一口气打了一万。哎，你别把两柜给我掺一块儿啊。</p>
<p>小都　多的两千，您当时怎么跟他说的？</p>
<p>梁姐　说留着呗。他那时候连第二柜的颜色都没定，我就让他先占个排期……</p>
<em>卷帘门声停。梁姐突然把袋子翻过来，抽出夹在背后的确认单。镜头跟她的指尖走，露出同一客户、第二柜订单号、已付订金 2,000 美元。</em>
<p>梁姐　等会儿。这张是后来补签的。我怎么给它塞第一柜去了！</p>
<p>小都　您按收钱那天装的袋。我给您核两柜的时候，第一张回单有两个订单号。您再看这张确认单，是不是他签回来的那份？</p>
<p>梁姐　是。第一笔，一万里头八千结清，剩两千订第二柜。这回再来一万……一万二，齐了。</p>
<p>小都　对。我把两次到账各抵哪一单，分开列在这儿了。您核完，我再把对账单发您，方便跟他确认。</p>
<p>梁姐　你知道我最怕什么吗？他跟我爸做了十一年。我刚接手，头一封邮件，就说人家赖账。</p>
<em>她按下删除。小都刚要合上电脑，梁姐伸手拦住，肩膀松了下来。</em>
<p>梁姐　先别关。你替我看看，这句英文够不够热乎。</p>
<p>小都　写的什么？</p>
<p>梁姐　钱齐了。您要的那个蓝，我给您留着呢。</p>
<p><b>发布简介</b>　两柜货，两笔一万美元。梁姐差点给父亲十一年的老客户发去一封催款信。对照订单和回单，夹在旧袋子里的一张确认单，改变了邮件的最后一句。#外贸老板 #跨境对账 #财税代理 #子都财税</p>
<p><b>给接待同事</b>　先问“您遇到的是一笔钱付了几张单，还是一张单分几次付？”若有核对需求，再约定安全的资料交接方式。交付样式是订单、原币、到账批次、分配金额和未确认项的对应表。</p></div>
<div class="scene"><small>第 02 集　/　合伙开店　·　开业前经营测算　·　双人一场</small>
<h3>《我怕我姐觉得，我拿了两份钱》</h3>
<p><b>封面</b>　说好对半，怎么差八千？</p>
<em>还没开业的洗衣店。两把新钥匙在桌上，小梁把其中一把推到对面，又慢慢收回来。小都带来她委托子都做的两版经营预算。</em>
<p>小梁　这家店要真照你这张表分钱，下个月，我姐就得跟我翻脸。</p>
<p>小都　哪一行？</p>
<p>小梁　我俩各出十万，说好一人一半。你这上头，我拿两万四，她才一万六。她一眼就能看出来，我比她多八千。</p>
<p>小都　上回您让我按一个月八千，留个店长的钱。店长找着了？</p>
<p>小梁　没找。那人听说早上七点开门，晚上十点还得收衣服，加两千都不肯来。</p>
<p>小都　那明早谁来开门？</p>
<p>小梁　我啊。</p>
<p>小都　晚上十点呢？</p>
<p>小梁　也是我。可这是我自己的店，我怎么好意思……</p>
<em>小都把纸转半圈，没有把话接完。她先在“店长”一栏写上“外聘”，让小梁把手指按在最下面的数上。</em>
<p>小都　就按你们给的假设，这个月扣完别的开销，还剩四万，店长那笔没扣。请外人的话呢？</p>
<p>小梁　给他八千，剩三万二，我跟我姐一人一万六。</p>
<p>小都　换成您，您姐那份变了没有？</p>
<p>小梁　没变。那我多出来的……是替那个没来的人，早上开门，晚上关门。</p>
<p>小都　您姐知道您说的“对半”，是先把店长这笔算进去吗？</p>
<em>小梁张了张嘴，看看手里的钥匙。第一次不着急抢话。</em>
<p>小梁　我俩就顾着算洗一件大衣挣多少，谁也没提过我这一天值多少。</p>
<p>小都　所以我留了两版。还有一行空着。头一个月要是只剩五千，店长这笔怎么安排？这张是预算，得你俩先谈明白。</p>
<p>小梁　这页也给我打一份。以前我怕谈钱伤感情。</p>
<em>她把两把钥匙分别压在两份预算上，拿起手机发语音。姐姐不用出镜或配音。</em>
<p>小梁　姐，晚上你早点来。咱俩先把明早七点那把钥匙，算明白。</p>
<p><b>发布简介</b>　亲姐妹出一样的钱，开店前却算出了两份不同的收入。一把早上七点就要用的钥匙，让她们想起还有件事没谈过。#合伙开店 #开业预算 #创业避坑 #子都财税</p>
<p><b>给接待同事</b>　先问“现在是还没开业，还是已经到了第一次分钱的时候？”这里只演经营预算中的两种假设，不确定实际薪酬、可分配利润或协议效力。后续按委托核实资料及专业分工。</p>
</div></section>
<section id="test"><h2><i>04</i>下一批拍什么，怎么知道有没有用</h2>
<ol><li><b>外贸对账</b>　同一集试两个开头。甲从没发出的催款信起，乙从一张一万美元的回单抵两柜货起。观察哪条让更多贸易老板提出对账需求。</li>
<li><b>合伙开店</b>　甲先问“说好对半，怎么差八千”，乙先问“早上七点谁开门”。结尾、时长、发布条件与接待口径尽量保持一致。关注约谈时能否说清开业阶段、预算和待确认项。</li>
<li><b>制造业换代账</b>　试拍“交接单签了三页，送修那台机子怎么没了？”把机器编号从维修收条对回设备清单。结尾明确哪一项仍待核实。</li>
<li><b>深圳工作室办变更</b>　试拍“明早要签的客户，只认识我旧招牌。”用订单让主理人当场发现需要跟对方确认的名称，交付变更前后的核对清单。</li></ol>
<p>每对只改一个变量。能分流则同时分流，否则用相近档期、同类业务的不同案例，记录自然流量和投放差异。先用发布后 7 天看咨询、预约，30 天回看签约，按业务周期调整。短期数据少就保留两个版本。</p>
<blockquote>同一企业同一需求去重。能确认对方是老板或有决策职责的经办人，有实际业务和当前难点，再记有效咨询。约定时间才算预约，签署合同才算签约。每千播放指标按对应数量之和 ÷ 播放量之和 × 1,000 计算。问价、玩梗、索取资料与无从核实的留言单列。</blockquote>
<p>在工作台首页打开「同行样本」，用「按此方向写」带入创作框，编辑后发送。发布后在「作品复盘」录累计数据。样本卡只合并仍保留唯一所选编号、播放量大于零且未删除的项目。仅有相似题材的作品不自动归属。两条对照片各自保留独立项目。</p></section>
<section id="library"><h2><i>05</i>证据目录　·　${rows.length} 条原作</h2>
<p>本次为目的抽样，覆盖财税公司、财税讲解、经营者视角和相邻娱乐内容。标题为研究用概括。按视频 ID 去重，不同作者可能使用相近桥段。账号按显示名统计。除两条已看开场的德汇作品，其余材料按每条所标的主页、标题、评论或智能文稿范围分析，未逐片核对完整音画。</p>
<p>公开网页与索引时间不同。部分计数依常见赞、评、藏、转排列识别，万级显示展开为约数。未知记作“—”。聚合页与视频链接分列，聚合页时间不当作原片发布日期。早年内容只用于研究讲法。未经核实的税率、办事条件和个案结论均不可直接套用。</p>
<div class="tools"><input id="q" type="search" aria-label="检索样本" placeholder="搜索账号、行业或主题"><select id="signal" aria-label="样本类型"><option value="">全部标记</option><option>高赞</option><option>高收藏</option><option>高粉</option><option>对照</option></select><select id="order" aria-label="按指标排序"><option value="saves">收藏从高到低</option><option value="likes">点赞从高到低</option><option value="followers">粉丝从高到低</option><option value="">采集顺序</option></select><output id="count" aria-live="polite"></output></div>
<div id="cards">${cards}</div></section>
<footer>子都创作空间　·　手工核对批次 ${date}　·　<a href="https://xiaodu.zidutax.com/">打开工作台 ↗</a></footer></main>
<script>
const $=id=>document.getElementById(id),all=Array.from($('cards').children);
function render(){
 const key=$('order').value,word=$('q').value.trim().toLowerCase(),axis=$('signal').value;
 const sorted=key?[...all].sort((a,b)=>Number(b.dataset[key])-Number(a.dataset[key])):all;
 let total=0;
 for(const el of sorted){
   el.hidden=!(el.dataset.signal.includes(axis)&&el.textContent.toLowerCase().includes(word));
   if(!el.hidden)total++;
 }
 $('cards').replaceChildren(...sorted);
 $('count').textContent=total+' 条';
}
for(const id of ['q','signal','order'])$(id).addEventListener('input',render);
render();
</script></html>`;
const path=process.argv[2]||'子都-抖音财税同行实证研究.html';
await writeFile(path,report,'utf8');
console.log(path,rows.length,'works',unique(rows),'creator names');

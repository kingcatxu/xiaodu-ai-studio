"""Offline viewer with no remote scripts, media or saved votes."""
from pathlib import Path
import argparse, json, sqlite3, subprocess, html, urllib.parse
from prepare_blind import read_case

p=argparse.ArgumentParser()
p.add_argument('base',type=Path)
p.add_argument('--output',type=Path,required=True)
args=p.parse_args()
root=Path(__file__).resolve().parents[1]
def read(path):
    return json.loads(path.read_text(encoding='utf8'))
def esc(s):
    return html.escape(str(s),quote=True)
def note(title,text):
    return f'<p><b>{esc(title)}</b>　{esc(text)}</p>'
def result(i,trial):
    data=trial['logs']
    done=[r for r in data if 'done' in r]
    stamp=' · '.join([str(len(done))+' 次返回',str(sum(r['ms'] for r in done)//1000)+' 秒',str(sum(r.get('usage',0) for r in done))+' tokens'])
    review=f'　·　{len(trial["lines"])} 句　·　采纳 {trial["edits"]} 处修改'
    if trial.get('rounds')==0:
        review+='　·　两位演员的试读均未通过校验'
    return f'<p><b>{i}　{trial["version"]}</b>　{esc(stamp+review)}</p>'
def dialogue(line):
    speaker,sep,t=line.partition('：')
    return '<p class="speech">'+(f'<strong>{esc(speaker)}</strong>　{esc(t)}' if sep and len(speaker)<=12 else esc(line))+'</p>'
def manuscript(i,x):
    return f'<article><small>{i} 稿</small><h3>{esc(x["title"])}</h3>'+''.join(dialogue(line) for line in x['lines'])+'</article>'
def source(c):
    repo=c['repo']
    sha=versions[repo]['commit']
    location=urllib.parse.quote(c['path'])
    url=f'https://github.com/{repo}/blob/{sha}/{location}#L{int(c["line"])}'
    return '<a target="_blank" rel="noreferrer" href="'+esc(url)+'">'+esc(c['source'])+' ↗</a>'
def proposals(c):
    assert db.execute('SELECT 1 FROM sections WHERE repo=? AND path=? AND ? BETWEEN first_line AND last_line',(c['repo'],c['path'],c['line'])).fetchone(),c
    return f'<article data-search><small>{esc(c["stage"])}　{source(c)}</small><h3>{esc(c["title"])}</h3><p>{esc(c["guide"])}</p></article>'
def scene(item):
    n=item['bad']['line']-1
    candidate=demo.get(item['id'])
    out=f'<details data-search><summary>{esc(item["industry"])}　{esc(item["commission"])} <small>'+('留出' if item['split']=='test' else '训练')+'</small></summary>'
    out+=note('事实','　'.join(item['facts']))
    for i,line in enumerate(item['lines']):
        out+='<p'+(' class="good"' if i==n else '')+'><b>'+('老板' if line['speaker']=='owner' else '小都')+'</b>　<span>'+esc(line['action'])+'</span>　'+esc(line['text'])+'</p>'
    out+='<aside>'+note('反例',item['bad']['text'])+note('问题',item['bad']['reason'])+'</aside>'
    if candidate:
        out+=note('本地微调模型实写，未审定',candidate['generated'])
    return out+'</details>'

db=sqlite3.connect((args.base/'library.sqlite').resolve().as_uri()+'?mode=ro',uri=True)
versions=read(root/'research/sources.json')
cards=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {CloudWriterKnowledge as K} from './worker/writer-knowledge.js';console.log(JSON.stringify(K.cards))"],cwd=root))
report=read(args.base.parent/'training-lab/line-editor/report.json')
demo={d['id']:d for d in report['adapted']['details']}
samples=[json.loads(l) for l in (root/'training/scenes.jsonl').read_text(encoding='utf8').splitlines() if l]
page='''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>小都 6.3 · 编剧室试读本</title><style>
*{box-sizing:border-box}body{margin:0;background:#f7f6f1;color:#24221e;font:16px/1.72 system-ui,"Microsoft Yahei",sans-serif}main{margin:auto;max-width:1150px;padding:38px 22px 120px}header{padding-bottom:22px}h1,h2,h3{line-height:1.4;margin:8px 0 18px}h1{font-size:clamp(28px,5vw,46px);letter-spacing:-1.3px}h2{margin-top:46px}p{max-width:80ch}
nav{display:flex;gap:7px;flex-wrap:wrap;padding:12px 0;border-block:1px solid #dcd7cb}button,input{border:1px solid #d6d0c4;border-radius:30px;background:white;padding:11px 20px;font:inherit;color:inherit}button{cursor:pointer}button[aria-selected=true]{background:#123e37;color:white}a,strong,small{color:#086452}small{font-weight:700}summary{cursor:pointer;font-weight:700}.grid{display:grid;gap:16px;grid-template-columns:repeat(2,minmax(0,1fr))}.cards{grid-template-columns:repeat(3,minmax(0,1fr))}article,details{padding:24px;background:white;border:1px solid #e4e0d6;border-radius:15px;overflow-wrap:anywhere}details{margin:14px 0}aside{background:#fbecdf;border-radius:12px;padding:8px 20px;margin:20px 0}span{color:#766f60}input{margin:0 0 22px;width:100%}.good{color:#086452;background:#eaf4e9;border-radius:8px;padding:6px}.speech{padding:0 0 12px;border-bottom:1px solid #f1eee6}.speech:last-child{border:0}.speech strong{font-size:15px}td,th{padding:10px;text-align:left;border-bottom:1px solid #ddd}table{width:100%;border-collapse:collapse}section[hidden],[hidden]{display:none}@media(max-width:760px){.grid{grid-template-columns:1fr}button{padding:7px 12px}article,details{padding:16px}td,th{padding:5px;font-size:13px}}
</style><main><header><small>子都财税　 /　 创作研究　 /　 6.3</small><h1>同一道题，你更愿意拍哪一稿？</h1>先读两版完整对白，再展开制作记录。也可以查写作方法和失败案例。这份试读本离线运行，不上传选择。</header>
<nav><button aria-selected="true">两轮盲读</button><button>写作方法</button><button>正反例库</button><button>来源与训练</button></nav>
<section>'''
if all((args.base/(f+'.jsonl')).is_file() for f in ['new0','new1','orig0','orig1']):
    reviews=read(args.base/'reviews.json') if (args.base/'reviews.json').exists() else {}
    for n in [0,1]:
        pair=read_case(args.base,n)
        page+=f'<h2>第 {n+1} 题</h2>'+note('委托',pair[0]['question'])+'<div class="grid">'
        page+=''.join(manuscript(i,x) for i,x in zip('甲乙',pair))+'</div><details><summary>揭晓版本与实际调用</summary>'
        page+=''.join(result(i,x) for i,x in zip('甲乙',pair))
        for review in reviews.get(str(n),[]):
            page+=note('独立 AI 评审',review)
        page+='</details>'
    page+='<aside>这是 6.2.0 与 6.3.0 的原始整剧。前者两题都排在甲位，排序取决于正文指纹。两版各跑两次，每次五个文本阶段，全部请求高档思考。补丁不追溯改分。6.3.1 用另一场固定戏做四次数字试读，改前接收 0/2，改后接收 2/2。6.3.2 增加了单笔范围和对白数量核对，仅做了自动化回归。小样本评审不能代表真实观众。</aside>'
    for draft in reviews.get('examples',[]):
        page+='<details><summary>独立修订示例　'+esc(draft['title'])+'</summary><p>另行编写，未计入盲评。</p>'
        page+=''.join(dialogue(line) for line in draft['lines'])+'</details>'
page+='''</section><section hidden><h2>写作方法</h2><p>这些说明针对子都的经营短剧重新编写。点项目名可查原方法，线上按阶段和情境选用。</p><input placeholder="输入人物、台词、分镜或项目名" aria-label="方法筛选"><div class="grid cards">'''
page+=''.join(proposals(c) for c in cards)+'</div></section><section hidden><h2>32 场经营戏</h2><p>均为原创练习，未经市场验证。展开查看整场、标绿的目标台词、反例和改动原因。留出集附模型实写结果，包括失败。</p><input placeholder="搜索行业、委托或一句对白" aria-label="案例筛选">'
page+=''.join(scene(item) for item in samples)+'</section><section hidden><h2>来源覆盖</h2><table><tr><th>项目</th><th>文件</th><th>入库</th><th>片段</th></tr>'
for repo,meta in versions.items():
    page+=f'<tr><td><a rel="noreferrer" target="_blank" href="https://github.com/{repo}/tree/{meta["commit"]}">{esc(repo.split("/")[-1])}</a></td><td>{meta["files"]}</td><td>{meta["indexed"]}</td><td>{meta["sections"]}</td></tr>'
page+='</table><p>文件按固定提交校验。入库片段是自动切分的源码与文档，含辅助资料，不等于独立的编剧规则。未执行外部项目，IBSEN 的示例数据已排除。线上只使用审核后的自写方法和本地训练的对白复核排序器。</p>'
page+='<h2>训练的边界</h2>'+note('台词微调',f'{report["model"]}，{report["trainable_parameters"]:,} 个可训练参数，{report["optimizer_steps"]} 步。')
page+=note('留出测试',f'8 组正反台词中，原模型更偏好目标台词 {report["baseline"]["preferred_gold"]} 组，微调后 {report["adapted"]["preferred_gold"]} 组。自由生成仍会改变事实和角色意图，保留在本地。')
page+=note('线上复核','独立的轻量排序器每次最多标出两句给审稿人核对。锁住的台词不标。8 组人工预设好坏的留出题中判对 '+str(read(root/'training/line-review.json')['preferred'])+' 组。')
page+='<aside>这些是合成测试。有无市场效果，需要看真实发布后的完播及每千次播放带来的有效老板咨询、预约和签约。</aside></section></main>'
page+='''<script>
const tabs=[...document.querySelectorAll('nav button')],panels=[...document.querySelectorAll('section')];
tabs.forEach((b,i)=>b.onclick=()=>tabs.forEach((t,k)=>{t.setAttribute('aria-selected',i===k);panels[k].hidden=k!==i}));
for(const input of document.querySelectorAll('input'))input.oninput=()=>{for(const item of input.closest('section').querySelectorAll('[data-search]'))item.hidden=!item.textContent.toLowerCase().includes(input.value.trim().toLowerCase())};
</script></html>'''
args.output.write_text(page,encoding='utf8')
print(len(cards),'techniques',len(samples),'scenes')

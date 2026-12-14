"""Index pinned source trees without checking out or executing upstream code.
Usage: python research/build_library.py ../writer-research [--query 关键词]
"""
import argparse, hashlib, json, re, sqlite3, subprocess, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCES = ['OpenDFM/ibsen', 'eastmoonzi/Scriptforge', 'zenstory-ai/drama-skills',
           'adoria111/emma-screenwriting-skills', 'jtydhr88/screenwriting-skills']
CATEGORIES = {
    '选题': 'premise|audience|选题|受众|钩子|开篇|开局|题材',
    '故事': 'story|beat|plot|structure|戏剧|结构|代价|冲突|节拍|困境|情节|反转|爽点',
    '人物': 'character|actor|motivation|人格|人物|动机|心理|潜台词|策略',
    '对白': 'dialogue|dialog|台词|对白|对话|口语',
    '导演': 'director|stage|场面|调度|舞台|表演|走位',
    '审改': 'review|polish|causal|revision|逻辑|因果|审稿|精修|漏洞|改稿',
    '连续性': 'memory|continuity|relation|记忆|前情|连续性|状态变化|因果链',
    '分镜': 'camera|storyboard|shot|画面|运镜|分镜|机位|景别',
    '工作台': 'fountain|editor|export|版本|导出|编辑器|格式',
}
EXCLUDE = re.compile(r'(^|/)(?:\.agents|\.github|__pycache__|node_modules|logs|dist|examples?|fixtures?|tests?|vendor|assets|media)(/|$)|lock\.(?:json|yaml)|\.lock$|\.min\.|api_key\.|\.env', re.I)
def read_tree(base, name):
    src = base / 'sources' / name
    if name == 'ibsen' and (base/'ibsen.zip').exists():
        tree = json.loads((base/'tree.json').read_text(encoding='utf8'))
        assert not tree['truncated']
        with zipfile.ZipFile(base/'ibsen.zip') as z:
            for row in tree['tree']:
                if row['type'] == 'blob':
                    yield tree['sha'],row['path'],row['sha'],z.read('ibsen-'+tree['sha']+'/'+row['path'])
        return
    def git(*args):
        return subprocess.check_output(['git','-C',src,*args])
    sha = git('rev-parse','HEAD').decode().strip()
    tree = git('ls-tree','-rz',sha).split(b'\0')
    with subprocess.Popen(['git','-C',src,'cat-file','--batch'],stdin=subprocess.PIPE,stdout=subprocess.PIPE) as proc:
        for line in tree:
            if not line:
                continue
            meta, path = line.split(b'\t',1)
            _,kind,oid = meta.split()
            if kind != b'blob':
                raise ValueError('Unresolved submodule')
            proc.stdin.write(oid+b'\n')
            proc.stdin.flush()
            key,typ,size=proc.stdout.readline().split()
            assert key==oid and typ==kind
            data=proc.stdout.read(int(size))
            assert proc.stdout.read(1)==b'\n'
            yield sha,path.decode(),oid.decode(),data
        proc.stdin.close()
        assert proc.wait()==0

def classify(name,path,b):
    if name=='ibsen' and path.startswith('data/'):
        return 'excluded-data'
    if EXCLUDE.search(path) or path.lower().startswith(('agents.md','license')) or '/license' in path.lower():
        return 'auxiliary'
    if b'\0' in b or len(b)>1024*1024:
        return 'asset'
    if Path(path).suffix.lower() not in ('.md','.mdx','.txt','.py','.yaml','.yml','.js','.ts','.tsx','.jsx','.json','.html','.rst'):
        return 'other'
    return 'indexed'

def sections(s):
    start,buf,title=1,[],''
    for n,line in enumerate(s.splitlines(),1):
        head=re.match(r'^\s*(#{1,5} |(?:async )?(?:def|class|function) )(.+)',line)
        if head or n-start>=26:
            if ''.join(buf).strip():
                yield start,n-1,title,'\n'.join(buf)
            start,buf=n,[]
        if head:
            title=head.group(2)[:120]
        buf.append(line)
    if ''.join(buf).strip():
        yield start,start+len(buf)-1,title,'\n'.join(buf)

def build(base):
    lock=ROOT/'research/sources.json'
    pins=json.loads(lock.read_text(encoding='utf8')) if lock.exists() else {}
    db=sqlite3.connect(base/'library.sqlite')
    db.executescript('''DROP TABLE IF EXISTS files; DROP TABLE IF EXISTS sections;
    CREATE TABLE files(repo TEXT, path TEXT, sha256 TEXT, size INTEGER, kind TEXT, PRIMARY KEY(repo,path));
    CREATE TABLE sections(repo TEXT,path TEXT, first_line INTEGER,last_line INTEGER,title TEXT,tags TEXT,body TEXT);
    CREATE INDEX source_path ON sections(repo,path,first_line);''')
    result={}
    output=ROOT/'research/licenses'
    output.mkdir(exist_ok=True)
    for repo in SOURCES:
        name=repo.split('/')[-1]
        files=[]
        for sha,path,oid,b in read_tree(base,name):
            if pins and pins[repo]['commit']!=sha:
                raise ValueError('Use pinned version of '+repo)
            assert hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()==oid
            kind=classify(name,path,b)
            if path=='LICENSE':
                assert b'MIT License' in b[:100]
                (output/(name+'.txt')).write_bytes(b.rstrip()+b'\n')
            if kind=='indexed':
                try:
                    s=b.decode('utf-8-sig')
                except UnicodeError:
                    kind='encoding'
                else:
                    for first,last,title,body in sections(s):
                        tags=[k for k,v in CATEGORIES.items() if re.search(v,title+'\n'+body,re.I)]
                        db.execute('INSERT INTO sections VALUES(?,?,?,?,?,?,?)',(repo,path,first,last,title,','.join(tags),body))
            files.append((repo,path,hashlib.sha256(b).hexdigest(),len(b),kind))
        db.executemany('INSERT INTO files VALUES(?,?,?,?,?)',files)
        art=json.dumps(sorted(files),ensure_ascii=False,separators=(',',':')).encode('utf-8')
        result[repo]={'commit':sha,'files':len(files),'manifest_sha256':hashlib.sha256(art).hexdigest(),
                      'indexed':sum(f[-1]=='indexed' for f in files),
                      'sections':db.execute('SELECT count(*) FROM sections WHERE repo=?',(repo,)).fetchone()[0]}
        print(name,result[repo]['files'],result[repo]['indexed'],result[repo]['sections'])
    db.commit()
    with (base/'manifest.jsonl').open('w',encoding='utf8',newline='\n') as out:
        for row in db.execute('SELECT * FROM files ORDER BY repo,path'):
            print(json.dumps(dict(zip(('repo','path','sha256','size','kind'),row)),ensure_ascii=False),file=out)
    db.close()
    if pins and pins!=result:
        raise ValueError('Unexpected file inventory')
    lock.write_text(json.dumps(result,indent=2)+'\n',encoding='utf8',newline='\n')

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('base',type=Path)
    p.add_argument('--query')
    args=p.parse_args()
    if args.query:
        db=sqlite3.connect((args.base/'library.sqlite').resolve().as_uri()+'?mode=ro',uri=True)
        for repo,path,n,title,tags in db.execute("SELECT repo,path,first_line,title,tags FROM sections WHERE instr(body,?) OR instr(tags,?) LIMIT 30",(args.query,args.query)):
            print(f'{repo}/{path}#{n} {tags} {title[:56]}')
    else:
        build(args.base)

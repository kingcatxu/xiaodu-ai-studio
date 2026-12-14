"""Convert only successful synthetic trial outputs into anonymous manuscripts."""
from pathlib import Path
import argparse, json, hashlib, re

def read_case(directory,n):
    cases=[]
    for name in ('orig','new'):
        path=directory/f'{name}{n}.jsonl'
        data=[json.loads(line) for line in path.read_text(encoding='utf8').splitlines() if line]
        final=data[-1]
        if final.get('status')!='completed' or not final.get('body'):
            raise ValueError('Missing complete screenplay '+str(path))
        assert n==data[0]['case'] and final['count']<=(7 if name=='new' else 5)
        parts=[]
        for ln in final['body'].splitlines():
            if not ln.strip():
                continue
            line=re.sub(r'^(?:owner|boss)[：:]','老板：',ln.strip())
            line=re.sub(r'^xiaodu[：:]','小都：',line)
            parts.append(line)
        content={'title':final['title'],'lines':parts}
        digest=hashlib.sha256(json.dumps(content,ensure_ascii=False).encode('utf8')).hexdigest()
        cases.append({'question':data[0]['question'],**content,'hash':digest,'version':'6.2.0' if name=='orig' else '6.3.0',
                      'logs':data[1:-1],'rounds':final.get('rounds'),'edits':final.get('edits'),'methods':final.get('methods')})
    assert cases[0]['question']==cases[1]['question']
    return sorted(cases,key=lambda c:c['hash'])

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('base',type=Path)
    p.add_argument('cases',type=int,nargs='*',default=[0,1])
    args=p.parse_args()
    for n in args.cases:
        cases=read_case(args.base,n)
        text=['# 第'+str(n+1)+'题',cases[0]['question']]
        for name,c in zip(['甲','乙'],cases):
            text.extend(['','## '+name+' 《'+c['title']+'》',''])
            text.extend(f'{i}. {line}' for i,line in enumerate(c['lines'],1))
        path=args.base/'anonymous'
        path.mkdir(exist_ok=True)
        (path/f'pair{n+1}.md').write_text('\n'.join(text)+'\n',encoding='utf8')
        print('Saved pair',n+1)

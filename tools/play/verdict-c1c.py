# c1c 동결 판정: python3 verdict.py <tune|final> <A.json,...> <cand.json,...> [초록,노랑,주황 새 배율]  (후보는 배율 0.7/0.7/1.3 으로 돌린 기록)
import json,sys,random,math
from statistics import median as med
mode,fa,fb=sys.argv[1:4]; W0=(.7,.7,1.3); W=tuple(map(float,sys.argv[4].split(','))) if len(sys.argv)>4 else W0
def load(fs):
    by={}
    for f in fs.split(','):
        for r in json.load(open(f)): by.setdefault(r['label'],[]).append(r)
    return by
pay=lambda b,w:max(1,math.ceil(b*w-1e-9))
A,B=load(fa),load(fb)
for rs in B.values():
    for r in rs:
        if W!=W0: r['score']+=sum(pay(b,W[t])-pay(b,W0[t]) for t in range(3) for b in r['x']['d'][t])
P6=['cheap','surplus','greedy','random','cheap:novice','greedy:novice']
def ag(rs):
    T=sum(r['t'] for r in rs); at=lambda i:[r['balls'][i] for r in rs if len(r['balls'])>i]; s=lambda k:sum(r[k] for r in rs)
    return dict(n=len(rs),T=med(r['t'] for r in rs),S=med(r['score'] for r in rs),spS=s('score')/T,econ=.1*s('score')/T+s('coins')/T,brk=s('breaks')/T*60,fev=s('fevers')/T*60,b3=sum(med(at(i)) for i in (5,8,11))/3,early=sum(r['t']<10 for r in rs)/len(rs),b1=med(at(1)),b2=med(at(3)),s500=sum(r['score']>=500 for r in rs)/len(rs),p40=sum(r['peak']>=40 for r in rs)/len(rs))
a={p:ag(A[p]) for p in P6}; b={p:ag(B[p]) for p in B}
assert all(a[p]['n']==b[p]['n']==3000 for p in P6),[(p,a[p]['n'],b[p]['n']) for p in P6]
w4=lambda q:[q[i:i+4] for i in range(len(q)-3)]
hi=lambda p:sum(any(min(x)>=50 for x in w4(r['balls'])) for r in B[p])/len(B[p]); fl=lambda p:sum(any(min(x)>=35 and max(x)-min(x)<=8 for x in w4(r['balls'])) for r in B[p])/len(B[p])
c,g,s,r=(b[p] for p in ('cheap','greedy','surplus','random'))
m={'1a':g['spS']/c['spS'],'1b':g['S']/c['S'],'1c':s['S']/c['S'],'1d':c['T']/max(g['T'],s['T']),'1e':r['S']/max(s['S'],g['S']),'2a':g['b3'],'2b':s['b3'],'2c':g['fev']/c['fev']}
crit={'1a':(1.15,6,1),'1b':(.85,3,1),'1c':(.95,3,1),'1d':(1.05,4,1),'1e':(.95,4,-1),'2a':(11,6,1),'2b':(12,3,1),'2c':(1.35,4,1)}
def pt(k):
    t,p,d=crit[k]; v=m[k]
    if (v>=t if d>0 else v<=t): return p
    return p/2 if (v>=t*.95 if d>0 else v<=t*1.05) else 0
i1=sum(pt(k) for k in m if k[0]=='1'); fevok=all(1.5<=b[p]['fev']<=3.5 for p in P6); i2=sum(pt(k) for k in m if k[0]=='2')+(2 if fevok else 0)
random.seed(1); sc={p:[x['score'] for x in B[p]] for p in ('random','surplus','greedy')}
def one():
    q={p:med(random.choices(v,k=len(v))) for p,v in sc.items()}; return q['random']/max(q['surplus'],q['greedy'])
E=sorted(one() for _ in range(2000)); lo,up=E[99],E[1899]
def h1():
    for p in P6:
        o=[x for x in P6 if x!=p]
        if b[p]['T']>=1.1*max(b[x]['T'] for x in o) and b[p]['S']>=1.1*max(b[x]['S'] for x in o): return p
    return None
P={'F1 high<=15%':hi('cheap')<=.15,'F2 flat<=25%':fl('cheap')<=.25,'F3 b3>=30':c['b3']>=30,'1d>=1.05':m['1d']>=1.05,'item2>=12':i2>=12,'fevMin 1.5-3.5':fevok,
 'V3 surv':all(.8<=b[p]['T']/a[p]['T']<=1.4 and b[p]['early']<=.03 for p in P6),'brk 15%':all(.85<=b[p]['brk']/a[p]['brk']<=1.15 for p in P6)}
Sg={'V4 econ<=1.35':all(b[p]['econ']/a[p]['econ']<=1.35 for p in P6),'V5 rail':all(x['score']<=220*x['t']+100+x['t'] and x['x']['rail']==0 for v in B.values() for x in v),'H1':h1() is None,
 'novice>=.85A':all(b[p]['S']/a[p]['S']>=.85 for p in ('cheap:novice','greedy:novice')),'green>=.70':c['S']/max(g['S'],s['S'])>=.70}
S1={'1a':m['1a']>=1.15,'1b':m['1b']>=.85,'1c':m['1c']>=.95}
print('배율',W,'| 지표',{k:round(v,3) for k,v in m.items()},'| 1번',i1,'2번',i2); print('1e 90%%: %.4f~%.4f'%(lo,up),'| F %.2f%% %.2f%% %.1f'%(hi('cheap')*100,fl('cheap')*100,c['b3']),'| novice F %.1f%% %.1f%%'%(hi('cheap:novice')*100,fl('cheap:novice')*100))
for p in b:
    x=b[p]; y=a.get(p); d=[sum(pay(q,W[t]) for r in B[p] for q in r['x']['d'][t]) for t in range(3)]; tot=sum(r['score'] for r in B[p])
    print(p.ljust(14),'T%.1f S%.0f s/s %.2f fev %.2f econ %.2f b10/20 %g/%g mercy %.2f s500 %.0f%% p40 %.0f%% 직접점수비중 초/노/주 %s'%(x['T'],x['S'],x['spS'],x['fev'],x['econ'],x['b1'],x['b2'],sum(r['x']['m'] for r in B[p])/x['n'],x['s500']*100,x['p40']*100,'/'.join('%.0f%%'%(100*q/tot) for q in d)),('| A대비 T%.2f S%.2f econ%.3f brk%.2f early%.2f%%'%(x['T']/y['T'],x['S']/y['S'],x['econ']/y['econ'],x['brk']/y['brk'],x['early']*100)) if y else '')
print('P',P); print('S',Sg,S1); print('E 상단<=0.95',up<=.95)
if mode=='tune':
    p,ss,e=all(P.values()),all(Sg.values()) and all(S1.values()),up<=.95; first=len(sys.argv)<=4
    print('판정:', '최종으로' if p and ss and e else '묶음 폐기' if not first or not p or (not ss and not e) else 'W2 = 0.55,0.55,1.30' if ss else 'W2 = 0.80,0.80,1.20')
else: print('판정:','합격' if i1>=17 and all(P.values()) and all(Sg.values()) else '불합격')

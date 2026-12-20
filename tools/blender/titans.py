"""The giants. Same pipeline as build_characters.py, but sculpted to be seen at 12-40 m:
human bodies are real-size here and scaled in the game, where a shader adds stone-level detail and cracks."""
import build_characters as bc
from build_characters import *
def body(tg,h,grip=False):
    b=make(tg,h,grip);b['bodyF']=[tuple(i-1 for i,_ in f) for f in b['F']['body']];b['Q']=bind(b['P'])
    hv=[i for i in b['body'] if b['W'][i,JI['head']]>.9];H=b['V'][hv];b['hb']=(H.min(0),H.max(0));b['s']=h/1.82;return b
def cone(p,d,ln,r,mat,bend=(0,0,0),n=6,seg=7,joint=None,tip=.04):
    d=np.asarray(d,float);d/=np.linalg.norm(d);t=np.linspace(0,1,n);return tube(np.asarray(p)+np.outer(t,d)*ln+np.outer(t*t,np.asarray(bend,float)),r*(1-t)**.8+r*tip,None,mat,seg,joint=joint)
def rockp(c,r,tris,mat,sq=(1,1,1),seed=0):
    """a split slab: random planes cut a block, so faces stay flat and edges sharp"""
    c=np.asarray(c,float);g=np.random.RandomState(int(seed*97)%9999);n=g.normal(size=(11,3));n/=np.linalg.norm(n,axis=1,keepdims=True);d=r*g.uniform(.62,1.0,11);sq=np.array(sq)
    f=lambda Q:np.maximum(np.max(((Q-c)/sq)@n.T-d,axis=-1),np.linalg.norm((Q-c)/sq,axis=-1)-r*1.12)+.05*r*vnoise(Q+seed,2.6/r)
    return march(f,c-sq*r*1.5,c+sq*r*1.5,r/5.5,tris,mat,None,0)
F_=[('macrodetails/caucasian-female-young',1),('macrodetails/universal-female-young-averagemuscle-averageweight',1)]
M_=[('macrodetails/african-male-young',.5),('macrodetails/caucasian-male-young',.5),('macrodetails/universal-male-young-maxmuscle-maxweight',.9)]
STONE=dict(rough=.62,nscale=3,bscale=60,bstr=.5)
def drape(q,P):
    """heavy wool over the chest: cloth hangs straight from the highest points instead of following the body"""
    V=np.asarray(q.V,float).copy();f=np.where((V[:,2]>.02)&(V[:,1]<P['shoulderL'][1]+.02)&(np.abs(V[:,0])<.2))[0]
    if not len(f): return q
    A=V[f];z=A[:,2].copy()
    for i in range(0,len(f),800):
        d=A[None,:,:2]-A[i:i+800,None,:2];up=np.where(d[...,1]>=0,d[...,1]*.10,-d[...,1]*1.1);z[i:i+800]=np.max(A[None,:,2]-up-d[...,0]**2*5,axis=1)
    zs=z.copy()
    for i in range(0,len(f),800):
        d=((A[None,:,:2]-A[i:i+800,None,:2])**2).sum(-1);w=np.exp(-d/.0009);zs[i:i+800]=(w*z[None]).sum(1)/w.sum(1)
    k=sstep(.02,.07,A[:,2])*sstep(.145,.105,np.abs(A[:,0]))*sstep(P['spine'][1]+.03,P['spine'][1]+.16,A[:,1]);V[f,2]=A[:,2]*(1-k)+(zs+.012+.010*np.sin(A[:,0]*95+np.sin(A[:,1]*9)*1.6)+.006*np.sin(A[:,0]*41-A[:,1]*22))*k;q.V=V;return q
def goddess():
    b=body(F_,1.80);wfield(b);P=b['P'];V,W=b['V'],b['W'];parts=[];M={}
    M['marble']=material('gm',(.72,.69,.64),color2=(.50,.48,.46),wear=(.86,.84,.80),wearw=.6,dirt=(.16,.14,.12),dirtw=1,c3=(.30,.31,.33),c3scale=3,c3w=.5,**STONE)
    M['cloth']=material('gc',(.64,.61,.57),color2=(.44,.42,.41),wear=(.82,.8,.76),wearw=.8,dirt=(.12,.10,.09),dirtw=1.2,c3=(.28,.28,.3),c3scale=4,c3w=.5,**STONE)
    M['gold']=material('gg',(.95,.62,.2),.28,1,wear=(1,.85,.5),wearw=.8,dirtw=.9);M['glow']=material('gl',(.6,.8,1),.2,emit=(.45,.75,1))
    yw=P['spine'][1]+.02;ft=torsof(b,yw,.0,.0);fold=lambda Q:.010*np.sin(Q[:,0]*70+np.sin(Q[:,1]*14)*2)*sstep(-.2,.1,Q[:,2]+.1)+.006*np.sin((Q[:,0]*1.4+Q[:,1])*52)
    parts+=[drape(q,P) for q in lighten(shell(b,ft,.016,4,.006,'cloth',rim=.007,noise=fold,sub=2),16000)]
    parts.append(skirt(b,yw+.03,1.0,.012,'cloth',30,.020,.17,rows=34,seg=300));parts.append(skirt(b,yw+.06,.30,.030,'cloth',24,.016,.06,rows=14,seg=240));parts+=belt(b,yw+.045,.030,.020,'gold')
    l,h=b['hb'];c=(l+h)/2;nr,na=46,90;g=[]
    for j in range(nr):      # veil: over the crown, round the shoulders, down the back
        t=j/(nr-1);y=h[1]+.022-t*(h[1]-P['hips'][1]+.28);k=sstep(.10,.34,t);wd=.088+.02*sstep(0,.08,t)+.215*k-.04*sstep(.6,1,t);dp=.105+.075*k;am=1.95-.45*k;top=np.sqrt(np.clip(t/.055,0,1))
        for i in range(na):
            a=-am+2*am*i/(na-1);f=1+(.055*np.sin(a*17+t*5)+.03*np.sin(a*31+t*9))*sstep(.06,.5,t);g.append([np.sin(a)*wd*top*f,y+.02*np.cos(a)*(1-k),c[2]-.012-np.cos(a)*dp*top*f])
    F=[(j*na+i,j*na+i+1,(j+1)*na+i+1,(j+1)*na+i) for j in range(nr-1) for i in range(na-1)];g=np.array(g);N=normals(g,F);s_=1 if (N[len(g)//2]@[0,0,-1])>0 else -1
    if s_<0: F=[q[::-1] for q in F];N=-N
    n=len(g);parts.append(Part(np.vstack([g+N*.004,g-N*.004]),F+[tuple(x+n for x in q[::-1]) for q in F],mat='cloth'))
    parts.append(tube(np.array([[np.sin(a)*.098,h[1]-.050,c[2]+.004+np.cos(a)*.112] for a in np.linspace(-np.pi,np.pi,48,endpoint=False)]),.0095,None,'gold',8,True,joint='head'))
    for i in range(17):
        a=-1.75+3.5*i/16;d=np.array([np.sin(a)*.8,1.0,np.cos(a)*.25]);parts.append(cone([np.sin(a)*.100,h[1]-.048,c[2]+.004+np.cos(a)*.114],d,(.21 if i%2==0 else .13)*(1.1-.25*abs(a)/1.75),.011,'gold',seg=6,joint='head'))
    for q in eyes(b):
        if q.mat=='eye': q.mat='glow';parts.append(q)
    for S in 'LR':
        t2,d2,l2=limb(P,'elbow'+S,'hand'+S);gg=shell(b,lambda V,t2=t2,S=S:np.minimum.reduce([(t2(V)-.62)*l2,(.92-t2(V))*l2,b['_w']['fore'+S](V)+.45]),.006,4,.005,'gold',rim=.0045)
        for q in gg: q.W=np.zeros_like(q.W);q.W[:,JI['elbow'+S]]=1
        parts+=gg
    keep=np.where((ft(V)>.02)|(V[:,1]<yw-.02),-1,1.);v,f,w=hcut(b,keep);v,f,w=subdiv(v,f,w);parts.append(Part(v,f,w,'marble'));finish('titan_goddess',b,parts,M,2048,True,budget=84000)
def oreios():
    b=body(M_,1.9);bulk(b,1.5,1.2,.18);V,W,P=b['V'],b['W'],b['P'];parts=[];M={};r=np.random.RandomState(3)
    M['rock']=material('or',(.30,.27,.24),color2=(.17,.155,.145),wear=(.50,.46,.41),wearw=.9,dirt=(.05,.045,.035),dirtw=1.2,c3=(.23,.25,.13),c3scale=3,c3w=.7,rough=.95,nscale=4,bscale=70,bstr=1.1)
    M['slab']=material('os',(.46,.43,.385),color2=(.31,.285,.26),wear=(.62,.58,.52),wearw=1,dirt=(.06,.05,.04),dirtw=1.2,c3=(.22,.26,.12),c3scale=2.4,c3w=.8,rough=.95,nscale=5,bscale=60,bstr=1.2);M['glow']=material('og',(1,.45,.1),.3,emit=(1,.36,.05))
    B=b['body'];N=normals(V,b['bodyF']);hd=W[:,JI['head']];d=(.020*fbm(V,9,3)+.016*np.abs(vnoise(V,17)))*(1-.55*hd);V+=N*d[:,None]
    v,f,w=hcut(b,np.ones(len(V)));v,f,w=subdiv(v,f,w);n=normals(v,f);v=v+n*(.008*vnoise(v,38)+.005*np.abs(vnoise(v,70)))[:,None]*(1-.5*w[:,[JI['head']]]);parts.append(Part(v,f,w,'rock'))
    pick=[i for i in B if W[i,JI['head']]<.3 and W[i,JI['handL']]+W[i,JI['handR']]<.4];tr=[];att=[]
    for i in r.permutation(pick):      # slabs of mountain grown through the hide, never over the joints' inner side
        p=V[i];
        if N[i][1]<-.45 or (N[i][2]>.45 and p[1]<P['upper'][1]-.02): continue
        rr=r.uniform(.03,.078)*(1.35 if p[1]>P['upper'][1] else 1)
        if tr and np.min(np.linalg.norm(np.array(tr)-p,axis=1))<rr*1.25: continue
        j=int(np.argmax(W[i]));J=JOINTS[j];tr.append(p);qi=b['Q'][J]*np.array([-1,-1,-1,1]);att.append([J]+[round(float(x),4) for x in qr(qi,(p-P[J])[None])[0]]+[round(float(x),3) for x in qr(qi,N[i][None])[0]]+[round(float(rr),4)])
        if len(tr)>150: break
    l,h=b['hb'];c=(l+h)/2
    for i in range(26): a=-2.7+5.4*i/25;p=c+[np.sin(a)*.075,.085+.02*np.cos(a*3),np.cos(a)*.085-.01];parts.append(cone(p,(np.sin(a)*.7,1.2,np.cos(a)*.45),r.uniform(.07,.17),r.uniform(.018,.032),'rock',seg=8,joint='head'))   # a crown of peaks
    for i in range(44): a=r.uniform(-1.25,1.25);p=np.array([np.sin(a)*.068,l[1]+.055+r.uniform(-.03,.02)+.03*abs(a),c[2]+np.cos(a)*.085]);parts.append(cone(p,(np.sin(a)*.35,-1.3,.35),r.uniform(.10,.25)*(1.15-.5*abs(a)),r.uniform(.010,.02),'rock',seg=8,joint='head'))   # beard of stone
    for q in eyes(b):
        if q.mat=='eye': q.mat='glow';parts.append(q)
    print('rocks',len(att));finish('titan_oreios',b,parts,M,2048,True,extra={'rocks':att},budget=84000)
def bull():
    b=body(M_,1.9,True);bulk(b,1.5,1.25,.2);wfield(b);V,W,P=b['V'],b['W'],b['P'];M=mats_common();parts=[];r=np.random.RandomState(5);s=b['s']
    M['skin']=material('bs',(.17,.095,.06),.6,color2=(.09,.055,.04),nscale=3,wear=(.30,.18,.11),wearw=.5,dirt=(.03,.018,.012),dirtw=1,bscale=45,bstr=.8,c3=(.22,.08,.05),c3scale=5,c3w=.5);M['fur']=material('bf',(.075,.04,.025),.9,color2=(.035,.02,.014),nscale=9,wear=(.20,.12,.07),wearw=.7,bscale=150,bstr=1)
    M['horn']=material('bh',(.55,.45,.31),.4,color2=(.26,.19,.12),nscale=8,wear=(.75,.66,.5),wearw=.5,bscale=60,bstr=.5);M['nose']=material('bn',(.05,.03,.028),.35,bscale=90,bstr=.5);M['glow']=material('bg',(1,.3,.05),.2,emit=(1,.22,.03))
    l,h=b['hb'];c=np.array([0,(l[1]+h[1])/2+.01,(l[2]+h[2])/2])
    def f(Q):
        p=Q-c;q=p.copy();q[...,0]=np.abs(q[...,0]);sk=ell(q,(0,.035,-.01),(.098,.092,.12));k=lambda a,bb,d,e,m=.035:smin(a,cap(q,np.array(bb),np.array(d[:3]),d[3],e),m)
        o=smin(sk,cap(q,np.array([0,.01,.06]),np.array([0,-.075,.215]),.078,.056),.05);o=smin(o,sbox(q,(0,-.088,.235),(.034,.026,.022),.028),.03);o=smin(o,cap(q,np.array([0,-.06,.02]),np.array([0,-.135,.18]),.055,.034),.03)
        o=smin(o,cap(q,np.array([.02,.075,.075]),np.array([.085,.052,.03]),.026,.024),.02);o=smin(o,cap(q,np.array([.045,-.01,.08]),np.array([.075,-.04,.0]),.03,.04),.03);o=smin(o,cap(q,np.array([0,-.01,-.04]),np.array([0,-.20,-.06]),.10,.135),.07)
        o=smax(o,-ell(q,(.066,.036,.082),(.022,.016,.022)),.012);o=smax(o,-ell(q,(.026,-.078,.268),(.013,.010,.018)),.010);o=smax(o,-sbox(q,(0,-.118,.20),(.05,.0035,.07),.003),.008);return o+.004*vnoise(Q,60)
    hd=march(f,c-[.2,.36,.24],c+[.2,.18,.34],.0075,15000,'skin',None,1);hd.W=np.zeros((len(hd.V),NJ));t=sstep(c[1]-.10,c[1]-.24,hd.V[:,1]);hd.W[:,JI['head']]=1-t;hd.W[:,JI['neck']]=t*.6;hd.W[:,JI['upper']]=t*.4;parts.append(hd)
    for sx in(-1,1):
        parts.append(xf(lathe([(.0165*np.sin(a),.0165*np.cos(a)) for a in np.linspace(.001,np.pi-.001,10)],14,'glow','head','z'),c+[sx*.064,.036,.072]))
        t=np.linspace(0,1,22);pt=np.stack([sx*(.07+.36*np.sin(t*1.75)),.075+.02*np.sin(t*3)+.34*t**2.6,-.01+.22*t**1.7-.05*np.sin(t*3.1)],1)+c;parts.append(tube(pt,.047*(1-t)**.62+.003+.0022*np.sin(t*95)*(1-t),None,'horn',16,joint='head'));parts.append(tube(pt[[14,15,16]],[.0305,.031,.029],None,'gold',16,joint='head'))
        e=np.array([[0,0],[.05,.026],[.12,.018],[.155,-.012],[.10,-.030],[.04,-.022]]);parts.append(xf(prism([(sx*x,y) for x,y in (e if sx>0 else e[::-1])],.012,'fur',.004,'head'),c+[sx*.085,.028,-.035],(0,sx*.5,0)))
    a=np.linspace(0,2*np.pi,28,endpoint=False);parts.append(tube(np.stack([np.sin(a)*.040,-.125+np.cos(a)*.042,0*a+.262],1)+c,.0075,None,'gold',8,True,joint='head'))
    B=b['body'];N=normals(V,b['bodyF']);y0=P['upper'][1]-.10;cand=[i for i in B if V[i,1]>y0 and W[i,JI['head']]<.4 and W[i,JI['elbowL']]+W[i,JI['elbowR']]+W[i,JI['handL']]+W[i,JI['handR']]<.05 and abs(V[i,0])<.26]
    for i in r.permutation(cand)[:420]: p=V[i];q=cone(p,N[i]*.5+np.array([0,-.8,-.15]),r.uniform(.07,.15),r.uniform(.010,.018),'fur',(0,-.02,.0),n=4,seg=5);q.W=np.repeat(W[i][None],len(q.V),0);parts.append(q)
    for i in range(150): a=r.uniform(-2.2,2.2);p=c+[np.sin(a)*.085,r.uniform(-.02,.11),-np.cos(a)*.10-.02];parts.append(cone(p,(np.sin(a)*.5,-.7,-np.cos(a)*.6),r.uniform(.07,.14),.012,'fur',n=4,seg=5,joint='head'))
    for i in range(60): p=c+[r.uniform(-.05,.05),.10+r.uniform(-.01,.03),.06+r.uniform(-.05,.03)];parts.append(cone(p,(r.uniform(-.3,.3),-.25,1),r.uniform(.05,.09),.010,'fur',(0,-.04,0),n=4,seg=5,joint='head'))
    for S in 'LR':
        t2,d2,l2=limb(P,'elbow'+S,'hand'+S);g=shell(b,lambda V,t2=t2,S=S:np.minimum.reduce([(t2(V)-.34)*l2,(.93-t2(V))*l2,b['_w']['fore'+S](V)+.45]),.010,5,.010,'bronzeDark',rim=.008)
        for q in g: q.W=np.zeros_like(q.W);q.W[:,JI['elbow'+S]]=1
        parts+=g;e=P['elbow'+S]+d2*l2*.74+np.array([0,-.06,0])
        for i in range(9): a=np.linspace(0,2*np.pi,12,endpoint=False);pt=np.stack([np.cos(a)*.016*(i%2==0),np.sin(a)*.024,np.cos(a)*.016*(i%2)],1);parts.append(tube(pt+e-[0,.037*i,0],.0055,None,'iron',6,True,joint='elbow'+S))
        t,d,l_=limb(P,'knee'+S,'foot'+S);g=shell(b,lambda V,t=t,S=S:np.minimum((t(V)+.05)*.45,(.9-t(V))*.45),.010,4,.008,'bronzeDark',rim=.006)
        for q in g: q.W=np.zeros_like(q.W);q.W[:,JI['knee'+S]]=1
        parts+=g
    yw=P['spine'][1]-.01;parts.append(skirt(b,yw,.46,.008,'fur',17,.018,.07,rows=14,seg=150,ragged=.7));parts.append(skirt(b,yw+.01,.26,.02,'leatherDk',9,.014,.05,rows=9,seg=100,ragged=.6));parts+=belt(b,yw+.015,.028,.04,'bronzeDark')
    keep=np.where((W[:,JI['head']]>.35),-1,1.);v,f,w=hcut(b,keep);v,f,w=subdiv(v,f,w);parts.append(Part(v,f,w,'skin'));finish('titan_bull',b,parts,M,2048,True,budget=88000)
def herald():
    b=body([('macrodetails/caucasian-female-young',1),('macrodetails/universal-female-young-maxmuscle-averageweight',1)],1.80,True);wfield(b);V,W,P=b['V'],b['W'],b['P'];M=mats_common();parts=[];r=np.random.RandomState(9)
    M['skin']=material('hs2',(.50,.40,.36),.45,color2=(.38,.30,.30),nscale=5,bscale=200,bstr=.2,dirt=(.12,.08,.08),dirtw=.8);M['cloth']=material('hc',(.60,.62,.70),.85,color2=(.36,.40,.52),nscale=5,wear=(.85,.87,.95),wearw=.7,bscale=160,bstr=.5,kind='weave');M['fe']=material('hf',(.74,.72,.70),.7,color2=(.46,.45,.50),nscale=9,wear=(.95,.93,.9),wearw=.6,bscale=180,bstr=.5);M['fe2']=material('hf2',(.80,.56,.22),.45,.6,color2=(.5,.32,.12),nscale=7,wear=(1,.85,.5),wearw=.6,bscale=180,bstr=.5);M['glow']=material('hg',(.7,.85,1),.2,emit=(.55,.8,1))
    yw=P['spine'][1]+.01;ft=torsof(b,yw,.0,.0);cu=shell(b,ft,.012,3,.007,'gold',rim=.0065,rimmat='bronze',noise=muscles(b,.004),sub=1);parts+=lighten(cu,12000)
    parts+=pteruges(b,yw+.02,.24,21,.006,'bronze',.07);parts.append(skirt(b,yw+.01,.95,.002,'cloth',28,.018,.22,rows=30,seg=260,ragged=.25));parts+=belt(b,yw+.012,.018,.022,'gold')
    for S in 'LR':
        t2,d2,l2=limb(P,'elbow'+S,'hand'+S);g=shell(b,lambda V,t2=t2,S=S:np.minimum.reduce([(t2(V)-.22)*l2,(.93-t2(V))*l2,b['_w']['fore'+S](V)+.45]),.006,5,.005,'gold',rim=.0045)
        for q in g: q.W=np.zeros_like(q.W);q.W[:,JI['elbow'+S]]=1
        parts+=g;d=P['elbow'+S]-P['shoulder'+S];d/=np.linalg.norm(d)
        for k in range(3): pd=lathe([(0,.062-.012*k),(.03,.058-.012*k),(.055,.040-.012*k),(.068+.004*k,.012-.012*k),(.066+.004*k,.006-.012*k)],26,'gold','shoulder'+S,'y');parts.append(xf(pd,P['shoulder'+S]+d*(.02+.028*k)+[0,.012,0],frame(np.array([d[0]*.9,.75,0]))))
    hp,hc=corinthian(b,'gold',9000);parts+=hp+crest(hc,'cloth','gold',h=.16,n=90);l,h=b['hb'];HV=V
    for q in eyes(b):
        if q.mat=='eye': q.mat='glow';parts.append(q)
    for S,sx in(('L',1),('R',-1)):      # wings live on the unused foot (outer) and toe (inner) joints; the game re-roots them to the back
        root=P['upper']+np.array([sx*.075,.06,-.115]);mid=root+np.array([sx*.52,.50,-.20]);tip=mid+np.array([sx*.95,.10,-.16])
        for (p0,p1,j,n_,L0,L1) in((root,mid,'toe'+S,20,.46,.92),(mid,tip,'foot'+S,30,.95,1.18)):
            ax=(p1-p0)/np.linalg.norm(p1-p0);parts.append(tube(np.array([p0+(p1-p0)*t for t in np.linspace(0,1,7)]),np.linspace(.045,.034,7) if j[0]=='t' else np.linspace(.034,.010,7),None,'fe',10,joint=j,flat=.7));nrm=np.cross(ax,[0,-1,0]);nrm/=np.linalg.norm(nrm);nrm*=np.sign(nrm[2])
            for row,(lm,wm,mt,off) in enumerate(((1,.115,'fe',-.012),(.60,.095,'fe',.0),(.36,.075,'fe2',.012),(.18,.06,'gold',.02))):
                for i in range(n_):
                    t=(i+.5*(row%2))/n_;ln=(L0+(L1-L0)*t)*lm*r.uniform(.96,1.04);fan=(1.15*t**1.3 if j[0]=='f' else -.15*(1-t))*sx;dn=np.array([np.sin(fan),-np.cos(fan),-.06]);vv,ff=feather(ln,wm*(1+.15*t),-.05,5);y=-dn/np.linalg.norm(dn);z=nrm-y*(nrm@y);z/=np.linalg.norm(z);x=np.cross(y,z);parts.append(Part(vv@np.stack([x,y,z],1).T+p0+(p1-p0)*t+z*off,ff,mat=mt,joint=j))
        P['toe'+S]=root;P['foot'+S]=mid
    leg=sum(W[:,JI[j+S]] for j in('knee','foot','toe') for S in 'LR');keep=np.where((ft(V)>.02)|(leg>.2)|((W[:,JI['head']]>.5)&(V[:,1]>hc[1]+.035)),-1,1.);v,f,w=hcut(b,keep);v,f,w=subdiv(v,f,w);parts.append(Part(v,f,w,'skin'))
    hl=[]
    for i in range(90): a=r.uniform(-1.5,1.5);p=np.array([np.sin(a)*.06,l[1]+.07,hc[2]-np.cos(a)*.075]);hl.append(cone(p,(np.sin(a)*.4,-1,-np.cos(a)*.5),r.uniform(.18,.36),.010,'fe2',(0,-.03,-.03),n=6,seg=5,joint='head'))
    finish('titan_herald',b,parts+hl,M,2048,True,budget=86000)
def ferryman():
    old=bc.finish
    def hook(name,b,parts,mats,size,emit=False,extra=None,**k):
        P=b['P'];s=b.get('s',1);l,h=b['hb'];c=(l+h)/2;r=np.random.RandomState(4);M=mats;C=mats_common()
        for q in('gold','iron','bronzeDark','horn'): M[q]=C.get(q) or material('fh',(.42,.36,.27),.6,color2=(.2,.16,.11),nscale=8,bscale=60,bstr=.7)
        M['shroud']=material('fs',(.055,.075,.068),.95,color2=(.025,.035,.034),nscale=6,wear=(.16,.20,.17),wearw=.6,bscale=150,bstr=.7,kind='weave',c3=(.10,.09,.05),c3scale=4,c3w=.6);M['soul']=material('so',(.3,1,.65),.2,emit=(.16,1,.5))
        parts=list(parts)
        for i in range(15): a=-1.9+3.8*i/14;p=c+[np.sin(a)*.082,.075,np.cos(a)*.095-.005];parts.append(cone(p,(np.sin(a)*.75,1.3,np.cos(a)*.35),.20+.13*(i%2)+.06*np.cos(a),.013,'bronzeDark',seg=7,joint='head'))
        a=np.linspace(0,2*np.pi,40,endpoint=False);parts.append(tube(np.stack([np.sin(a)*.088+c[0],0*a+c[1]+.07,np.cos(a)*.10+c[2]-.005],1),.013,None,'gold',8,True,joint='head'))
        nr,na=40,84;g=[]
        for j in range(nr):
            t=j/(nr-1);y=P['neck'][1]+.10-t*(P['neck'][1]-P['hips'][1]+.35);k=sstep(0,.16,t);wd=.10+.20*k+.05*t;dp=.10+.09*k;am=2.35-.75*sstep(.2,1,t)
            for i in range(na): q=-am+2*am*i/(na-1);f=1+.07*np.sin(q*15+t*6)+.04*np.sin(q*29-t*8);g.append([np.sin(q)*wd*f,y-(.10*abs(np.sin(q*9+1.3*np.sin(q*4)))*sstep(.75,1,t)),c[2]-.03-np.cos(q)*dp*f])
        F=[(j*na+i,j*na+i+1,(j+1)*na+i+1,(j+1)*na+i) for j in range(nr-1) for i in range(na-1) if not(j>22 and vnoise(np.array([[i*.9,j*.5,0.]]),.22)[0]>.33)];g=np.array(g);N=normals(g,F)
        if (N[na*20+na//2]@[0,0,-1])<0: F=[q[::-1] for q in F];N=-N
        n=len(g);parts.append(Part(np.vstack([g+N*.004,g-N*.004]),F+[tuple(x+n for x in q[::-1]) for q in F],mat='shroud'))
        hrt=(P['chest']+P['upper'])/2+[0,.03,.03];parts.append(xf(march(lambda Q:ell(Q,(0,0,0),(.06,.075,.05))+.014*vnoise(Q,26),np.array([-.1,-.12,-.09]),np.array([.1,.12,.09]),.012,1600,'soul','upper'),hrt))
        for i in range(70): a=r.uniform(-1.1,1.1);p=np.array([np.sin(a)*.05,l[1]+.03,c[2]+np.cos(a)*.07]);parts.append(cone(p,(np.sin(a)*.2,-1,.1),r.uniform(.16,.42)*(1.1-.5*abs(a)),.007,'shroud',(0,0,-.03),n=6,seg=5,joint='head'))
        old('titan_ferryman',b,parts,M,2048,True,extra,budget=72000)
    bc.finish=hook
    try: bone()
    finally: bc.finish=old
def wyrm():
    """desert wyrm: skull and jaw as separate meshes on one atlas; the body is grown in the game along a curve"""
    M={'hide':material('wh',(.36,.22,.12),.72,color2=(.19,.11,.065),nscale=4,wear=(.62,.44,.27),wearw=.9,dirt=(.06,.032,.02),dirtw=1.1,c3=(.20,.16,.10),c3scale=4,c3w=.6,bscale=34,bstr=1.1),'plate':material('wp',(.24,.14,.085),.5,color2=(.12,.07,.045),nscale=6,wear=(.58,.40,.24),wearw=1,dirtw=1,bscale=45,bstr=.8),'bone':material('wb',(.66,.56,.40),.4,color2=(.36,.27,.16),nscale=8,wear=(.85,.77,.6),wearw=.6,bscale=60,bstr=.4),'gum':material('wg',(.28,.055,.045),.35,color2=(.15,.03,.03),nscale=6,bscale=50,bstr=.5),'glow':material('wgl',(1,.6,.1),.2,emit=(1,.5,.06))}
    r=np.random.RandomState(2);top=[];jaw=[];Z=lambda q:q   # 1 unit = head half-length; +Z is the snout
    def f(Q):
        q=Q.copy();q[...,0]=np.abs(q[...,0]);o=smin(ell(q,(0,.10,-.35),(.46,.36,.55)),cap(q,np.array([0,.05,-.05]),np.array([0,-.02,.98]),.34,.19),.16);o=smin(o,cap(q,np.array([.14,.30,.02]),np.array([.40,.24,-.42]),.10,.13),.09);o=smin(o,cap(q,np.array([.06,.17,.35]),np.array([.05,.12,1.0]),.10,.075),.07);o=smin(o,ell(q,(.36,-.02,-.35),(.18,.22,.34)),.1)
        o=smax(o,-ell(q,(.335,.195,.07),(.085,.065,.12)),.04);o=smax(o,-ell(q,(.085,.145,1.10),(.035,.028,.07)),.03);o=smax(o,-(q[...,1]+.105+.05*sstep(.2,1.1,q[...,2])),.045);o=smax(o,-cap(q,np.array([0,-.20,-.6]),np.array([0,-.16,.98]),.22,.09),.05);return o+.020*np.abs(vnoise(Q,7))+.010*vnoise(Q,17)
    top.append(march(f,np.array([-.8,-.45,-1.1]),np.array([.8,.7,1.35]),.026,26000,'hide',None,1))
    def fj(Q):
        q=Q.copy();q[...,0]=np.abs(q[...,0]);o=smin(cap(q,np.array([.30,-.20,-.50]),np.array([.10,-.22,.92]),.12,.085),cap(q,np.array([0,-.27,-.2]),np.array([0,-.25,.94]),.12,.09),.1);o=smin(o,ell(q,(.36,-.16,-.45),(.13,.17,.22)),.08);o=smax(o,(q[...,1]+.135),.03);return o+.014*np.abs(vnoise(Q,8))+.008*vnoise(Q,19)
    jaw.append(march(fj,np.array([-.7,-.6,-.9]),np.array([.7,.05,1.2]),.026,11000,'hide',None,1))
    for sx in(-1,1):
        for i in range(15):
            t=i/14;z=1.07-1.12*t;x=sx*(.075+.215*t**.8);big=1+.9*(i in(1,2,7))+.25*r.rand();top.append(cone((x,-.085,z),(sx*.12,-1,.10),.105*big,.026*big**.5,'bone',(0,0,-.035*big),n=7,seg=8));top.append(xf(march(lambda Q:ell(Q,(0,0,0),(.035,.03,.04)),np.array([-.05]*3),np.array([.05]*3),.02,40,'gum',None,0),(x,-.085,z)))
            z=1.0-1.02*t;x=sx*(.07+.20*t**.8);big=1+.9*(i in(0,1,6))+.25*r.rand();jaw.append(cone((x,-.165,z),(sx*.10,1,.10),.095*big,.024*big**.5,'bone',(0,0,-.03*big),n=7,seg=8))
        top.append(xf(lathe([(.062*np.sin(a),.062*np.cos(a)) for a in np.linspace(.001,np.pi-.001,12)],18,'glow',None,'z'),(sx*.335,.195,.085)))
        for i,(p,d,ln,w,bd) in enumerate([((.30,.36,-.45),(.55,.45,-1),1.15,.105,(.15,.42,-.1)),((.42,.18,-.55),(.9,.1,-1),.75,.08,(.1,.22,-.1)),((.44,-.02,-.55),(1,-.2,-.8),.5,.065,(.05,.06,-.12)),((.16,.43,-.35),(.15,.8,-1),.55,.06,(0,.18,-.1)),((.22,.36,-.02),(.3,.9,-.5),.24,.05,(0,.04,-.05))]):
            t=np.linspace(0,1,16);dd=np.array(d,float);dd/=np.linalg.norm(dd);pt=np.array(p)+np.outer(t,dd)*ln+np.outer(t*t,bd);pt[:,0]*=sx;top.append(tube(pt,w*(1-t)**.7+.006+.006*np.sin(t*70)*(1-t),None,'bone' if i<2 else 'plate',12))
    for i in range(9): t=i/8;top.append(cone((0,.20+.25*(1-t),.95-1.5*t if False else -.45+1.35*t),(0,1,-.9),.16*(1.1-.7*t),.045,'plate',(0,.02,-.05),n=6,seg=7))
    jaw.append(xf(march(lambda Q:ell(Q,(0,0,0),(.13,.045,.62))+.012*vnoise(Q,9),np.array([-.2,-.1,-.7]),np.array([.2,.1,.7]),.03,900,'gum',None,1),(0,-.165,.25)))
    sp=[cone((0,0,0),(0,1,-.75),1.0,.24,'plate',(0,.05,-.35),n=12,seg=12)]
    objs=[to_object('head',top,M),to_object('jaw',jaw,M),to_object('spine',sp,M)];print('wyrm',[sum(p.tri() for p in q) for q in(top,jaw,sp)],flush=True)
    if os.environ.get('PV'): preview(objs[:2],'/tmp/titan_wyrm.png',cams=[(2.2,.9,3.2),(-2.6,1.5,.6)],w=760,h=560,look=(0,.1,-.1),lens=55)
    if os.environ.get('NOBAKE'): return
    for i,o in enumerate(objs): o.location=(i*6,0,0)
    bpy.context.view_layer.update();bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True);o.data.uv_layers.new(name='UVMap')
    bpy.context.view_layer.objects.active=objs[0];bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=math.radians(60),island_margin=.0025);bpy.ops.object.mode_set(mode='OBJECT')
    src=[o.copy() for o in objs]
    for c_,o in zip(src,objs): c_.data=o.data.copy();bpy.context.scene.collection.objects.link(c_)
    bpy.ops.object.select_all(action='DESELECT')
    for c_ in src: c_.select_set(True)
    bpy.context.view_layer.objects.active=src[0];bpy.ops.object.join();j=bpy.context.view_layer.objects.active;bake(j,OUT,'titan_wyrm',2048,True,uv=False);bpy.data.objects.remove(j)
    for o in objs: o.location=(0,0,0)
    export(objs,f'{OUT}/titan_wyrm.glb')
if __name__=='__main__':
    os.makedirs(OUT,exist_ok=True)
    for n in sys.argv[1:]: reset();globals()[n]()

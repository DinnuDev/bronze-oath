"""Authors every character in Blender: MakeHuman CC0 body + modelled armour -> one atlas-baked skinned GLB each."""
import sys,os,json;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from kit import *
import mhbody
from mhbody import make,bind,offsets
OUT=os.environ.get('OUT','/home/claude/bronze-oath/public/models');rs=np.random.RandomState(7);SKT=15000
def base(tg,h):
    b=make(tg,h);b['bodyF']=[tuple(i-1 for i,_ in f) for f in b['F']['body']];b['Q']=bind(b['P'])
    hv=[i for i in b['body'] if b['W'][i,JI['head']]>.9];H=b['V'][hv];b['hb']=(H.min(0),H.max(0));return b
def hcut(b,keep):
    """body skin where keep(p)>0"""
    V,F,u=compact(b['V'],[f for f in b['bodyF'] if max(keep[i] for i in f)>0]);return V,F,b['W'][u]
def eyes(b,iris=(.16,.08,.03),mat='eye'):
    r=[]
    for s in 'lr':
        V,F,u=compact(b['V'],[tuple(i-1 for i,_ in f) for f in b['F'][f'helper-{s}-eye']]);r.append(Part(V,F,mat=mat,joint='head'))
        c=(V.min(0)+V.max(0))/2;R=np.ptp(V[:,0])/2;r.append(xf(lathe([(0,.0012),(R*.48,.0006),(R*.5,-.001)],16,'iris','head','z'),c+[0,0,R*1.0]));r.append(xf(lathe([(0,.0018),(R*.2,.0014),(R*.21,0)],12,'black','head','z'),c+[0,0,R*1.0]))
    return r
def limb(P,a,b_):
    d=P[b_]-P[a];l=np.linalg.norm(d);d=d/l;return lambda V:((V-P[a])@d)/l,d,l
# ---- garment generators
def ring(b,y0,y1,yref):
    """body silhouette radius by angle round the pelvis"""
    V=b['V'][b['body']];V=V[(V[:,1]>y0-.03*b['s'])&(V[:,1]<y1+.02*b['s'])&(abs(V[:,0])<.3*b['s'])];c=np.array([0,b['P']['hips'][2]]);a=np.arctan2(V[:,0],V[:,2]-c[1]);r=np.hypot(V[:,0],V[:,2]-c[1])
    g=np.linspace(-np.pi,np.pi,49);R=np.array([r[np.abs(np.angle(np.exp(1j*(a-x))))<.16].max() for x in g]);R=gaussian_filter(R,1.5,mode='wrap');return lambda x:np.interp((x+np.pi)%(2*np.pi)-np.pi,g,R),c[1]
def skirtW(V,P,top,ln,k=.8):
    d=np.clip((top-V[:,1])/ln,0,1);t=sstep(.05,1,d)*k;l=sstep(-.05,.05,V[:,0]);W=np.zeros((len(V),NJ));W[:,JI['hips']]=1-t;W[:,JI['thighL']]=t*l;W[:,JI['thighR']]=t*(1-l);return W
def pteruges(b,top,ln,n,off,mat,flare=.10,wid=1.02,stud='bronze',phase=0,tip=.02):
    R,cz=ring(b,b['P']['thighL'][1]-.02,top+.03,top);out=[];nv=9
    for i in range(n):
        a=2*np.pi*(i+phase)/n;V=[];hw=np.pi/n*wid
        for j in range(nv):
            t=j/(nv-1);y=top-ln*t;r=R(a)+off+flare*t**1.3+.006*np.sin(i*2.1)*t
            for k in(-1,-.5,0,.5,1):
                w=hw*(1-.35*max(0,t-.85)/.15*abs(k));aa=a+k*w*(R(a)+off)/r;bow=.004*(1-k*k)
                V.append([np.sin(aa)*(r+bow),y-(tip*(1-abs(k)) if j==nv-1 else 0),cz+np.cos(aa)*(r+bow)])
        V=np.array(V);F=[(j*5+k,(j+1)*5+k,(j+1)*5+k+1,j*5+k+1) for j in range(nv-1) for k in range(4)]
        N=normals(V,F);m=len(V);VV=np.vstack([V+N*.003,V-N*.002]);bd=[k for k in range(5)]+[j*5+4 for j in range(1,nv)]+[(nv-1)*5+k for k in(3,2,1,0)]+[j*5 for j in range(nv-2,0,-1)]
        FF=F+[tuple(q+m for q in f[::-1]) for f in F]+[(p,q,q+m,p+m) for p,q in zip(bd,bd[1:]+bd[:1])]
        p=Part(VV,FF,mat=mat);p.W=skirtW(VV,b['P'],top,ln);out.append(p)
        if stud:
            for t in(.86,):
                j=int(t*(nv-1));c=V[j*5+2];nrm=N[j*5+2];q=lathe([(0,.005),(.006,.004),(.0095,0)],10,stud,axis='z');a2=np.arctan2(nrm[0],nrm[2]);xf(q,c+nrm*.003,(0,a2,0));q.W=np.repeat(skirtW(c[None],b['P'],top,ln),len(q.V),0);out.append(q)
    return out
def skirt(b,top,ln,off,mat,folds=22,amp=.012,flare=.09,rows=14,seg=132,ragged=0):
    R,cz=ring(b,b['P']['thighL'][1]-.02,top+.03,top);V=[];F=[]
    for j in range(rows):
        t=j/(rows-1)
        for k in range(seg):
            a=2*np.pi*k/seg;f=np.sin(a*folds+np.sin(a*3)*1.5)*amp*sstep(0,.5,t)+np.sin(a*9+1)*amp*.6*t;r=R(a)+off+flare*t**1.2+f
            V.append([np.sin(a)*r,top-ln*t*(1-ragged*(.5+.5*vnoise(np.array([a*4,0,3.]),1.7))*(t>.8)),cz+np.cos(a)*r])
    for j in range(rows-1):
        for k in range(seg): q=(k+1)%seg;F.append((j*seg+k,(j+1)*seg+k,(j+1)*seg+q,j*seg+q))
    V=np.array(V);n=len(V);N=normals(V,F);FF=F+[tuple(i+n for i in f[::-1]) for f in F]+[((rows-1)*seg+k,(rows-1)*seg+k+n,(rows-1)*seg+(k+1)%seg+n,(rows-1)*seg+(k+1)%seg) for k in range(seg)]
    p=Part(np.vstack([V,V-N*.004]),FF,mat=mat);p.W=skirtW(p.V,b['P'],top,ln);return p
def belt(b,y,off,h,mat,buckle='gold'):
    R,cz=ring(b,y-.03,y+.03,y);P=np.array([[np.sin(a)*(R(a)+off),y,cz+np.cos(a)*(R(a)+off)] for a in np.linspace(0,2*np.pi,72,endpoint=False)]);o=[]
    V=[];
    for dy,dr in((-h,0),(-h*.8,.006),(h*.8,.006),(h,0)): V.append(P+np.array([0,dy,0])+np.c_[np.sin(np.linspace(0,2*np.pi,72,endpoint=False)),np.zeros(72),np.cos(np.linspace(0,2*np.pi,72,endpoint=False))]*dr)
    V=np.vstack(V);F=[(r*72+k,r*72+(k+1)%72,(r+1)*72+(k+1)%72,(r+1)*72+k) for r in range(3) for k in range(72)];o.append(Part(V,F,mat=mat,joint='hips'))
    if buckle: q=lathe([(0,.012),(.012,.013),(.02,.008),(.03,.010),(.034,.004),(.035,-.004)],28,buckle,'hips','z');o.append(xf(q,P[0]+[0,0,.008]))
    return o
def bands(b,joint,a,b_,ts,w,off,mat,f2=None):
    t,d,l=limb(b['P'],a,b_);o=[]
    for x in ts: o+=shell(b,lambda V,x=x:np.minimum(w-np.abs(t(V)-x)*l,b['_w'][joint](V)),off,1,.004,mat,rim=0,sub=2)
    return o
def wfield(b):
    tr=cKDTree(b['V'][b['body']]);W=b['W'][b['body']];b['_w']={}
    def fld(js):
        k=[JI[j] for j in js]
        return lambda V:W[tr.query(V)[1]][:,k].sum(1)-.5
    for S in 'LR':
        b['_w']['arm'+S]=fld(['shoulder'+S,'elbow'+S]);b['_w']['fore'+S]=fld(['elbow'+S,'hand'+S]);b['_w']['leg'+S]=fld(['knee'+S,'foot'+S,'toe'+S]);b['_w']['foot'+S]=fld(['foot'+S,'toe'+S]);b['_w']['uarm'+S]=fld(['shoulder'+S]);b['_w']['shin'+S]=fld(['knee'+S])
    b['_w']['trunk']=fld(['spine','chest','upper','hips','clavL','clavR']);b['_w']['torso']=fld(['spine','chest','upper','hips','clavL','clavR','neck','shoulderL','shoulderR','thighL','thighR'])
def torsof(b,ylow,arm=.0,neck=.0,ylow_side=0,scoop=.05):
    P=b['P'];s=b['s']
    def f(V):
        r=np.minimum(V[:,1]-(ylow-scoop*s*np.exp(-(V[:,0]/(.09*s))**2)),b['_w']['torso'](V)+.45)
        for S,sx in(('L',1),('R',-1)):
            d=P['elbow'+S]-P['shoulder'+S];d=d/np.linalg.norm(d);n=d*[1,.35,0];n/=np.linalg.norm(n);r=np.minimum(r,np.maximum(arm*s-(V-P['shoulder'+S])@n,np.minimum((P['shoulder'+S][1]-.155*s-V[:,1])*.8,b['_w']['trunk'](V)+.15)))
        n=np.array([0,.82,.57]);return np.minimum(r,(P['neck']+np.array([0,neck*s,0])-V)@n+.01*s)
    return f
def muscles(b,amp=.006):
    P=b['P'];s=b['s'];y0=P['shoulderL'][1]
    g=lambda d,w:np.exp(-(d/(w*s))**2)
    def f(V):
        x=np.abs(V[:,0])/s;y=(V[:,1]-y0)/s;front=sstep(-.01,.05,(V[:,2]-P['upper'][2])/s);r=0*x
        pec=np.hypot((x-.075)/.088,(y+.075)/.062);r+=1.5*(1-sstep(.75,1.06,pec))-.9*g((pec-1.06)*.07,.010)*(y<-.06)
        r-=1.2*g(x,.008)*(y<-.03)*(y>-.36)
        for yy in(-.185,-.245,-.305): r-=.9*g(y-yy+x*.10,.0075)*(1-sstep(.055,.075,x))
        r+=.7*(1-sstep(.0,.07,np.abs(x-.036)))*(y<-.15)*(y>-.35)
        r-=.8*g(x-.078-.10*np.clip(y+.36,0,1),.009)*(y<-.15);r-=.8*g(y+.36-(x*.9),.009)*(x<.14)
        bk=-.9*g(x,.010)*(y<.02)+1.0*g(np.hypot((x-.085)/1,(y+.07)/1.5),.045)-.5*g(np.hypot((x-.085)/1,(y+.07)/1.5)-.07,.010)
        return amp*(r*front+bk*(1-front))
    return f
def lighten(parts,n):
    return [decimate(p,n) if p.tri()>n else p for p in parts]
def bulk(b,arm=1.14,leg=1.05,torso=0.0):
    P=b['P'];V=b['V'];W=b['W']
    for S in 'LR':
        for j,c,k in(('shoulder','elbow',arm),('elbow','hand',1+(arm-1)*.8),('thigh','knee',leg),('knee','foot',leg)):
            a=P[j+S];d=P[c+S]-a;l=np.linalg.norm(d);d=d/l;q=V-a;t=np.clip(q@d/l,0,1);ax=q-np.outer(q@d,d);w=W[:,JI[j+S]]*np.sin(np.pi*np.clip(t*.9+.08,0,1))**.6
            V+=ax*((k-1)*w)[:,None]
    if torso:
        w=(W[:,JI['upper']]+W[:,JI['chest']]+.6*W[:,JI['clavL']]+.6*W[:,JI['clavR']]).clip(0,1);V[:,0]*=1+torso*w;V[:,2]=P['upper'][2]+(V[:,2]-P['upper'][2])*(1+torso*.6*w)
def sandals(b,S,leather='leather',boot=False):
    P=b['P'];y=lambda V:V[:,1];w=b['_w']['foot'+S];o=[]
    o+=shell(b,lambda V:np.minimum(.028*b['s']-y(V),b['_w']['leg'+S](V)+.3),.006,2,.008,leather,rim=0)
    if boot: return o+shell(b,lambda V:np.minimum(.30*b['s']-y(V),b['_w']['leg'+S](V)+.2),.012,22,.005,'leatherDk',rim=.005,rimmat=leather)
    z0=P['foot'+S][2]
    for z in(.055,.095,.135): o+=shell(b,lambda V,z=z:np.minimum(.0085-np.abs(V[:,2]-z0-z*b['s']-(V[:,1]-.05)*.3),w(V)+.3),.004,1,.004,leather,rim=0,sub=2)
    for h in(.1,.135): o+=shell(b,lambda V,h=h:np.minimum(.0085-np.abs(y(V)-h*b['s']-(V[:,2]-z0)*.25),b['_w']['leg'+S](V)+.3),.004,1,.004,leather,rim=0,sub=2)
    return o
def beard(b,mat='hair',ln=.03,top=.45,mouth=True):
    lo,hi=b['hb'];c=(lo+hi)/2
    ym=lo[1]+(hi[1]-lo[1])*.36   # mouth line
    def f(V):
        side=np.abs(V[:,0]-c[0]);jaw=ym+.02+np.clip(side-.03,0,1)*.9
        mo=np.hypot((V[:,0]-c[0])/.026,(V[:,1]-ym+.004)/.0085)-1 if mouth else 9+0*side
        return np.minimum.reduce([jaw-V[:,1],V[:,1]-lo[1]-.0,(V[:,2]-c[2]+.02),mo*.01])
    def nz(V): return ln*sstep(0,.02,f(V))*(.55+.45*np.abs(np.sin(V[:,0]*190+vnoise(V,25)*3)))*(.6+.6*sstep(ym,lo[1],V[:,1]))
    return shell(b,f,.002,1,.004,mat,rim=0,noise=nz,joint='head',sub=1)
# ---- helmets (SDF sculpted)
def corinthian(b,mat='bronze',tris=5200,closed=False):
    lo,hi=b['hb'];c=np.array([0,(hi[1]+.01)-.145,(lo[2]+hi[2])/2+.002]);
    def outer(P,g=0):
        d=ell(P,c+[0,.03,-.002],(.099+g,.128+g,.126+g));n=ell(P,c+[0,-.05,-.008],(.094+g,.14+g,.122+g));d=smin(d,n,.03)
        fl=ell(P,c+[0,-.125,-.085],(.085+g,.05+g,.055+g));d=smin(d,fl,.035)       # neck guard flare
        ck=sbox(P,c+[0,-.10,.075],(.052+g,.055+g,.035+g),.03);return smin(d,ck,.04)
    def f(P):
        x=np.abs(P[...,0]);y=P[...,1]-c[1];z=P[...,2]-c[2]
        d=smax(outer(P),-outer(P,-.0065),.002);d=smax(d,-(y+.145+.25*np.clip(z-.02,-.2,.2)*-1),.004)
        Q=P.copy();Q[...,0]=x
        ey=ell(Q,(.036,c[1]-.012,c[2]+.115),(.027,.0145,.07));d=smax(d,-ey,.003)
        if not closed:
            w=.011+np.clip(-y-.05,0,1)*.16;slit=np.maximum(np.maximum(x-w,y+.047),-(z-.03));d=smax(d,-slit,.004)
        else:
            for k in range(4): d=smax(d,-sbox(Q,(.022+.016*k,c[1]-.085-.004*k,c[2]+.1),(.003,.026,.06),.002),.002)
        br=np.abs(outer(P)-.002)-.0035;arc=np.abs(y-(.012+.018*np.exp(-((x-.045)/.03)**2)-.25*x*(x>.06)))-.005;d=smin(d,np.maximum(np.maximum(br,arc),-(z-.01)),.006)
        ns=sbox(P,(0,c[1]-.028,c[2]+.128),(.0075,.034,.006),.004);ns=np.maximum(ns,-(P[...,2]-c[2]-.09));d=smin(d,ns,.006)
        return d
    h=march(f,c-[.15,.2,.18],c+[.15,.19,.19],.0032,tris,mat,'head',2);o=[h]
    return o,c
def crest(c,mat='plume',holder='bronze',h=.115,n=74,rowsx=3,a0=-.62,a1=2.45,thick=.017,rad=.142,cz=0):
    o=[];A=np.linspace(a0,a1,40);ctr=c+[0,.03,cz];arc=lambda a,r:ctr+np.stack([0*a,np.cos(a)*r,-np.sin(a)*r*.98],-1)
    o.append(tube(arc(A,rad),.011,None,holder,8,joint='head'));o[-1].V[:,0]*=1.7
    for x in np.linspace(-1,1,rowsx):
        for i in range(n):
            a=a0+.05+(a1-a0-.08)*(i+.5+rs.uniform(-.3,.3))/n;u=(a-a0)/(a1-a0);ln=h*(.72+.5*np.sin(u*np.pi*.9+.25))*(1-.1*abs(x))*rs.uniform(.93,1.05)
            p0=arc(np.array(a),rad);d=np.array([0,np.cos(a),-np.sin(a)]);t=np.array([0,-np.sin(a),-np.cos(a)]);lean=.22+.25*u;V=[];w0=(a1-a0)*rad/n*1.25
            for k,(s,ww) in enumerate(((0,1),(.35,1.25),(.75,1.2),(1,.5))):
                q=p0+d*ln*s+t*ln*lean*s*s+np.array([x*thick*(.8+.5*s),0,0]);
                for sx,st in((-1,-1),(1,-1),(1,1),(-1,1)): V.append(q+np.array([sx*thick*.42*(1-.4*s),0,0])+t*st*w0*ww*.5)
            F=[(k*4+m,k*4+(m+1)%4,k*4+4+(m+1)%4,k*4+4+m) for k in range(3) for m in range(4)]+[(12,13,14,15)];o.append(Part(V,F,mat=mat,joint='head'))
    return o
def finish(name,b,parts,mats,size,emit=False,extra=None,pv=True,budget=None):
    for p in parts:
        if p.W is None: p.weight_from(b,b['body'])
    tot=sum(p.tri() for p in parts);R=min(1,(budget or 1e9)/tot)
    if R<1: parts=[decimate(p,int(p.tri()*R)) if p.tri()>160 else p for p in parts]
    ob=to_object(name,parts,mats);T={};[T.__setitem__(p.mat,T.get(p.mat,0)+p.tri()) for p in parts];print(name,'tris',sum(T.values()),T,flush=True)
    if os.environ.get('PV'): preview([ob],f'/tmp/{name}.png',cams=[(1.1*b['s'],1.35*b['s'],4.0*b['s']),(-1.6*b['s'],1.5*b['s'],-3.7*b['s'])],w=620,h=900,look=(0,.93*b['s'],0));
    if os.environ.get('HEAD'):
        c=sum(b['hb'])/2;preview([ob],f'/tmp/{name}_head.png',cams=[tuple(c+[.35*b['s'],.06,.95*b['s']]),tuple(c+[-.9*b['s'],.1,.25*b['s']])],w=620,h=620,look=tuple(c),lens=70)
    if os.environ.get('NOBAKE'): return
    bake(ob,OUT,name,size,emit);arm=armature(ob);export([ob],f'{OUT}/{name}.glb',arm)
    m=ob.modifiers.new('lod','DECIMATE');m.ratio=.36;bpy.context.view_layer.objects.active=ob
    while ob.modifiers[0]!=m: bpy.ops.object.modifier_move_up(modifier='lod')
    bpy.ops.object.modifier_apply(modifier='lod');export([ob],f'{OUT}/{name}_lo.glb',arm)
    P,Q=b['P'],b['Q'];m={'off':{j:[round(float(x),5) for x in v] for j,v in offsets(P,Q).items()},'bindQ':{j:[round(float(x),6) for x in Q[j]] for j in JOINTS},'bindP':{j:[round(float(x),5) for x in P[j]] for j in JOINTS},'emit':emit}
    m.update(extra or {});json.dump(m,open(f'{OUT}/{name}.json','w'))
SKIN=dict(rough=.52,color2=(.36,.17,.095),nscale=6,bscale=260,bstr=.18,dirt=(.10,.045,.025),dirtw=.55,c3=(.40,.14,.09),c3scale=14,c3w=.25)
def mats_common():
    return {'skin':material('skin',(.47,.245,.145),**SKIN),'eye':material('eye',(.75,.7,.64),.15,dirtw=.3),'iris':material('iris',(.13,.07,.03),.1),'black':material('black',(.01,.008,.006),.1),
    'bronze':material('bronze',(.56,.31,.11),.3,1,color2=(.40,.20,.07),nscale=5,wear=(.95,.68,.34),wearw=.9,dirt=(.05,.035,.015),dirtw=.8,bscale=38,bstr=.22,c3=(.10,.22,.16),c3scale=16,c3w=.28),
    'bronzeDark':material('bronzeDark',(.23,.13,.055),.42,1,color2=(.14,.085,.04),wear=(.62,.42,.2),wearw=.8,bscale=40,bstr=.35),
    'gold':material('gold',(.95,.62,.2),.24,1,wear=(1,.85,.5),wearw=.8,dirtw=.8),
    'leather':material('leather',(.17,.075,.03),.62,color2=(.10,.045,.02),nscale=9,wear=(.30,.15,.07),wearw=.35,bscale=120,bstr=.5),
    'leatherDk':material('leatherDk',(.06,.032,.02),.6,color2=(.035,.02,.014),wear=(.22,.13,.07),wearw=.7,bscale=120,bstr=.5),
    'crimson':material('crimson',(.30,.010,.010),.82,color2=(.19,.006,.008),nscale=5,wear=(.42,.03,.02),wearw=.4,bscale=160,bstr=.4,kind='weave'),
    'plume':material('plume',(.50,.018,.015),.75,color2=(.30,.008,.01),nscale=20,bscale=200,bstr=.6,dirt=(.07,.004,.004),dirtw=.9),
    'hair':material('hair',(.035,.02,.012),.7,color2=(.06,.035,.02),bscale=240,bstr=.8),
    'teal':material('teal',(.045,.125,.115),.85,color2=(.03,.08,.085),nscale=5,wear=(.12,.22,.2),wearw=.4,bscale=160,bstr=.4,kind='weave',c3=(.14,.10,.06),c3scale=5,c3w=.5),
    'linen':material('linen',(.42,.34,.23),.88,color2=(.30,.23,.15),nscale=5,bscale=160,bstr=.4,kind='weave',c3=(.16,.10,.06),c3scale=4,c3w=.6),
    'iron':material('iron',(.17,.165,.16),.45,1,color2=(.10,.095,.09),wear=(.6,.58,.55),wearw=.8,c3=(.20,.075,.03),c3scale=12,c3w=.6,bscale=45,bstr=.4)}
def hero():
    b=base([('macrodetails/caucasian-male-young',.7),('macrodetails/african-male-young',.15),('macrodetails/universal-male-young-maxmuscle-averageweight',1),('macrodetails/proportions/male-young-maxmuscle-averageweight-idealproportions',.8)],1.84);b['s']=1.84/1.82;bulk(b,1.3,1.13,.10);wfield(b);P=b['P'];M=mats_common();parts=[]
    yw=P['spine'][1]+.005;ft=torsof(b,yw,.005,-.005)
    cu=shell(b,ft,.011,3,.007,'bronze',rim=.0062,rimmat='bronze',noise=muscles(b),sub=1);parts+=lighten(cu,9000)
    keep=-ft(b['V'])+.012
    # gold chest emblem: sunburst gorget + trim
    for S in 'LR':
        t,d,l=limb(P,'knee'+S,'foot'+S);ang=lambda V:(V[:,2]-P['knee'+S][2])
        gf=lambda V,t=t,S=S:np.minimum.reduce([(t(V)+.10)*.45,(.86-t(V))*.45,b['_w']['leg'+S](V)+.45,.05+(V[:,2]-P['knee'+S][2]-(P['foot'+S][2]-P['knee'+S][2])*t(V))+.0])
        g=shell(b,gf,.0085,4,.005,'bronze',rim=.0048);
        for q in g: q.W=np.zeros_like(q.W);q.W[:,JI['knee'+S]]=1
        parts+=g
        for x in(.18,.62): parts+=shell(b,lambda V,x=x,t=t,S=S:np.minimum(.007-np.abs(t(V)-x)*l,b['_w']['shin'+S](V)+.4),.0035,1,.004,'leather',rim=0,sub=2)
        t2,d2,l2=limb(P,'elbow'+S,'hand'+S)
        bf=lambda V,t2=t2,S=S:np.minimum.reduce([(t2(V)-.30)*l2,(.93-t2(V))*l2,b['_w']['fore'+S](V)+.45])
        g=shell(b,bf,.006,5,.005,'bronze',rim=.0045)
        for q in g: q.W=np.zeros_like(q.W);q.W[:,JI['elbow'+S]]=1
        parts+=g
        keep=np.minimum(keep,np.maximum(-bf(b['V'])+.01,0)*1e3 if False else np.where(bf(b['V'])>.012,-1,keep))
        parts+=sandals(b,S)
        # shoulder pteruges
        d=P['elbow'+S]-P['shoulder'+S];d/=np.linalg.norm(d);sx=1 if S=='L' else -1
        V=b['V'][b['body']];q=V-P['shoulder'+S];ax=q@d;sel=(ax>.02)&(ax<.1)&(b['W'][b['body']][:,JI['shoulder'+S]]>.6);e1=np.cross(d,[0,0,1.]);e1/=np.linalg.norm(e1);e2=np.cross(d,e1);rad=np.percentile(np.linalg.norm(q[sel]-np.outer(ax[sel],d),axis=1),92);cc=(q[sel]-np.outer(ax[sel],d)).mean(0)
        for i in range(11):
            a=-2.05+4.1*i/10;u=e1*np.cos(a)*(-1)+e2*np.sin(a);u0=u if (e1@np.array([0,1,0]))<0 else -u;vv=np.cross(d,u0);pr=[]
            for j in range(6):
                for k in(-1,0,1): t=j/5;pr.append(P['shoulder'+S]+cc+d*(-.005+.115*t)+u0*(rad+.012+.016*t-.003*abs(k))+vv*k*.0185*(1-.3*(t==1)*abs(k))+d*(.012*(1-abs(k)) if j==5 else 0))
            pr=np.array(pr);F=[(j*3+k,j*3+k+1,j*3+4+k,j*3+3+k) for j in range(5) for k in range(2)];N=normals(pr,F)
            if (N.mean(0)@u0)<0: F=[f[::-1] for f in F];N=-N
            n=18;bd=[0,1,2,5,8,11,14,17,16,15,12,9,6,3];FF=F+[tuple(z+n for z in f[::-1]) for f in F]+[(p,q_,q_+n,p+n) for p,q_ in zip(bd,bd[1:]+bd[:1])]
            p=Part(np.vstack([pr+N*.002,pr-N*.002]),FF,mat='leather');p.W=np.zeros((36,NJ));p.W[:,JI['shoulder'+S]]=.8;p.W[:,JI['clav'+S]]=.2;parts.append(p)
            parts.append(Part(*(lambda q_:(q_.V,q_.F))(xf(lathe([(0,.004),(.005,.0035),(.008,0)],8,'bronze',axis='y'),pr[12+1]+N[13]*.002,frame(N[13]))),mat='bronze',W=np.repeat(p.W[:1],24,0)))
    parts+=pteruges(b,yw+.02,.25,19,.004,'leather',.07);parts+=pteruges(b,yw+.02,.17,17,.012,'leather',.055,phase=.5);parts.append(skirt(b,yw+.01,.33,-.004,'crimson',26,.010,.075))
    parts+=belt(b,yw+.012,.016,.018,'leatherDk')
    hp,hc=corinthian(b);parts+=hp+crest(hc);parts+=eyes(b)
    lo,hi=b['hb'];HV=b['V'];inside=(HV[:,1]>hc[1]+.035)&(b['W'][:,JI['head']]>.5);keep=np.where(inside|((b['W'][:,JI['head']]>.5)&(HV[:,2]<hc[2]+.02)&(HV[:,1]>hc[1]-.09)),-1,keep)
    for S in 'LR':   # hidden under the skirt lining
        pass
    V,F,W=hcut(b,keep);parts+=lighten([Part(V,F,W,'skin')],SKT);bd=beard(b,ln=.02,mouth=False)
    for q in bd: q.V[:,0]*=.42
    parts+=lighten(bd,900)
    parts=[p if p.mat not in('leather',) or p.tri()<400 else decimate(p,260) for p in parts]
    finish('hero',b,parts,M,2048,budget=52000)
def frame(n):
    n=n/np.linalg.norm(n);x=np.cross(n,[.3,.1,.9]);x/=np.linalg.norm(x);return np.stack([x,n,np.cross(x,n)],1)
def raider():
    b=base([('macrodetails/african-male-young',.5),('macrodetails/caucasian-male-young',.5),('macrodetails/universal-male-young-maxmuscle-averageweight',.6),('macrodetails/universal-male-young-averagemuscle-averageweight',.4)],1.8);b['s']=1.8/1.82;bulk(b,1.16,1.05,.03);wfield(b);P=b['P'];M=mats_common();parts=[]
    M['skin']=material('skinD',(.27,.13,.07),**{**SKIN,'color2':(.19,.085,.045),'c3':(.22,.08,.05)})
    yw=P['spine'][1]+.005;ft=torsof(b,yw-.06,.05,-.012,scoop=0)
    wr=lambda V:.007*fbm(V*[1,.45,1],16,3)+.003
    parts+=lighten(shell(b,ft,.009,10,.004,'teal',rim=0,noise=wr,sub=1),5000)
    fl=torsof(b,yw+.0,-.035,-.055,scoop=.0);lam=lambda V:.0035*(((V[:,1]*22)%1)<.82)+.001
    parts+=lighten(shell(b,fl,.016,8,.006,'leatherDk',rim=.005,rimmat='leather',noise=lam,sub=1),6000)
    parts.append(skirt(b,yw+.0,.40,.002,'teal',18,.014,.10,ragged=.22));parts+=pteruges(b,yw+.015,.20,15,.012,'leatherDk',.05,stud='iron')
    parts+=belt(b,yw+.012,.018,.022,'leather','iron')
    keep=-np.maximum(ft(b['V']),0)+.012
    for S in 'LR':
        t2,d2,l2=limb(P,'elbow'+S,'hand'+S);bf=lambda V,t2=t2,l2=l2,S=S:np.minimum.reduce([(t2(V)-.35)*l2,(.95-t2(V))*l2,b['_w']['fore'+S](V)+.45])
        parts+=shell(b,bf,.005,4,.004,'leatherDk',rim=.004,rimmat='leather')
        parts+=lighten(sandals(b,S,'leather',boot=True),900)
        for x in(.2,.4,.6): 
            t,d,l=limb(P,'knee'+S,'foot'+S);parts+=lighten(shell(b,lambda V,x=x,t=t,S=S,l=l:np.minimum(.007-np.abs(t(V)-x+.1*(V[:,0]-P['knee'+S][0])/.1)*l,b['_w']['shin'+S](V)+.4),.004,1,.004,'leather',rim=0,sub=2),260)
    lo,hi=b['hb'];c=np.array([0,hi[1]-.105,(lo[2]+hi[2])/2])
    def pilos(Q):
        y=Q[...,1]-c[1];r=np.hypot(Q[...,0]/.83,(Q[...,2]-c[2]+.002));R=.118*np.sqrt(np.clip(1-((y-.005)/.185),0,1))*(1-.12*np.clip(y/.18,0,1));d=(r-R)*.8;d=np.maximum(d,-(y-.012));inn=(r-R+.007)*.8;d=smax(d,-np.maximum(inn,y-.15),.002)
        rim=np.hypot(r-.121,y-.016)-.0075;d=smin(d,rim,.005);rib=np.maximum(np.abs(Q[...,0])-.004,r-R-.004);return smin(d,np.maximum(rib,-(y-.02)),.004)
    parts.append(march(pilos,c-[.14,.02,.16],c+[.14,.21,.16],.0032,2600,'bronzeDark','head'))
    # cheek flaps
    parts+=shell(b,lambda V:np.minimum.reduce([c[1]+.02-V[:,1],V[:,1]-c[1]+.085,.030-np.abs(V[:,2]-c[2]-.012-.25*(c[1]-V[:,1])),np.abs(V[:,0])-.03,b['W'][cKDTree(b['V']).query(V)[1]][:,JI['head']]-.5]),.006,2,.004,'bronzeDark',rim=.003,joint='head',sub=1)
    parts+=eyes(b);inside=(b['V'][:,1]>c[1]+.04)&(b['W'][:,JI['head']]>.5);keep=np.where(inside,-1,keep)
    V,F,W=hcut(b,keep);parts+=lighten([Part(V,F,W,'skin')],SKT);parts+=lighten(beard(b,ln=.022),1800)
    # shaggy fur mantle
    fm=torsof(b,P['shoulderL'][1]-.06,.075,-.02,scoop=0)
    parts+=lighten(shell(b,fm,.018,6,.006,'fur',rim=0,noise=lambda V:.016*np.abs(np.sin(V[:,0]*95+3*vnoise(V,30)))*(.5+.8*np.abs(vnoise(V*[1,.4,1],45))),sub=2),4200)
    M['fur']=material('fur',(.10,.06,.035),.95,color2=(.05,.03,.02),nscale=24,wear=(.26,.17,.1),wearw=.7,bscale=260,bstr=.9)
    finish('raider',b,parts,M,1024,budget=32000)
def sentinel():
    b=base([('macrodetails/caucasian-male-young',1),('macrodetails/universal-male-young-maxmuscle-averageweight',.6),('macrodetails/universal-male-young-maxmuscle-maxweight',.4)],2.4);s=b['s']=2.4/1.82;bulk(b,1.38,1.16,.12);wfield(b);P=b['P'];parts=[];M=mats_common()
    M['skin']=material('verd',(.16,.115,.06),.46,1,color2=(.10,.16,.12),nscale=2.5,wear=(.75,.5,.24),wearw=.9,dirt=(.03,.12,.09),dirtw=.9,bscale=18,bstr=.5,c3=(.07,.25,.19),c3scale=7,c3w=.8)
    M['bronze']=material('verd2',(.30,.18,.075),.38,1,color2=(.16,.13,.07),nscale=3,wear=(.9,.62,.3),wearw=1,dirt=(.03,.13,.10),dirtw=.95,bscale=22,bstr=.4,c3=(.07,.26,.2),c3scale=9,c3w=.7)
    M['glow']=material('glow',(.9,.35,.08),.4,emit=(1,.36,.06))
    yw=P['spine'][1]+.01;ft=torsof(b,yw,.01,.0);parts+=lighten(shell(b,ft,.02,2,.012,'bronze',rim=.011,noise=muscles(b,.011),sub=1),9000)
    keep=-np.maximum(ft(b['V']),0)+.02
    for S in 'LR':
        t,d,l=limb(P,'knee'+S,'foot'+S);g=shell(b,lambda V:np.minimum.reduce([(t(V)+.12)*.45*s,(.9-t(V))*.45*s,b['_w']['leg'+S](V)+.45]),.016,3,.01,'bronze',rim=.009)
        t2,d2,l2=limb(P,'elbow'+S,'hand'+S);g2=shell(b,lambda V:np.minimum.reduce([(t2(V)-.18)*l2,(.95-t2(V))*l2,b['_w']['fore'+S](V)+.45]),.014,3,.01,'bronze',rim=.009)
        for q in g: q.W=np.zeros_like(q.W);q.W[:,JI['knee'+S]]=1
        for q in g2: q.W=np.zeros_like(q.W);q.W[:,JI['elbow'+S]]=1
        parts+=lighten(g+g2,1500)
        # layered pauldrons
        d=P['elbow'+S]-P['shoulder'+S];d/=np.linalg.norm(d);sx=1 if S=='L' else -1;up=np.array([0,1,0])-d*d[1];up/=np.linalg.norm(up);fw=np.cross(up,d)*sx
        R=np.stack([d*sx,up,fw],1) if sx>0 else np.stack([-d*sx*-1,up,fw],1)
        R=np.stack([d,up,np.cross(d,up)],1)
        for k,(rr,o,w) in enumerate(((.125,.0,.8),(.112,.065,1),(.098,.125,1))):
            rr*=s;V=[];F=[];nu,nv=20,8
            for j in range(nv):
                for i in range(nu): a=-1.75+3.5*i/(nu-1);e=j/(nv-1);q=rr*(1-.55*(1-e)**2.2 if k==0 else 1+.05*e);V.append([(-.06+.15*e)*s if k==0 else (-.02+.07*e)*s,np.cos(a)*q,np.sin(a)*q*1.02])
            for j in range(nv-1):
                for i in range(nu-1): F.append((j*nu+i,j*nu+i+1,(j+1)*nu+i+1,(j+1)*nu+i))
            V=np.array(V)+[o*s,.0,0];N=normals(V,F)
            if (N@[0,1,0]).mean()<0: F=[f[::-1] for f in F];N=-N
            n=len(V);bd=list(range(nu))+[j*nu+nu-1 for j in range(1,nv)]+[(nv-1)*nu+i for i in range(nu-2,-1,-1)]+[j*nu for j in range(nv-2,0,-1)];VV=np.vstack([V,V-N*.012])@R.T+P['shoulder'+S]+np.array([0,.02*s,0])
            if np.linalg.det(R)<0: raise SystemExit('det')
            p=Part(VV,F+[tuple(i+n for i in f[::-1]) for f in F],mat='bronze');p.W=np.zeros((2*n,NJ));p.W[:,JI['shoulder'+S]]=w*.8;p.W[:,JI['clav'+S]]=1-w*.8;parts.append(p);q=tube(VV[bd],.007*s,None,'bronze',6,True);q.W=np.repeat(p.W[:1],len(q.V),0);parts.append(q)
        # furnace light leaking from the elbow and knee joints
        for j,r in(('elbow',.056),('knee',.066)): c=P[j+S];parts.append(xf(lathe([(0,r),(r*.7,r*.7),(r,0),(r*.7,-r*.7),(0,-r)],20,'glow',j+S),c+[0,0,.012],s=s*1.0))
    parts+=pteruges(b,yw+.03,.34,15,.012,'bronze',.10,stud='gold');parts+=pteruges(b,yw+.03,.22,13,.024,'bronze',.08,phase=.5,stud='gold');parts+=belt(b,yw+.02,.034,.032,'bronze','gold')
    h,c=corinthian(b,'bronze',5200,closed=True)
    for q in h: q.V=c+(q.V-c)*1.13
    parts+=h;cr=crest(c,'bronze','bronze',.13,34,2,-.55,2.1,.015,.162);parts+=cr
    for sx in(-1,1): parts.append(xf(lathe([(0,.03),(.026,.022),(.03,0)],14,'glow','head','z'),c+[sx*.04,-.012,.09],s=(1.1,.8,1)))
    inside=(b['W'][:,JI['head']]>.6);keep=np.where(inside,-1,keep);V,F,W=hcut(b,keep);parts+=lighten([Part(V,F,W,'skin')],SKT);finish('sentinel',b,parts,M,1024,True,budget=36000)
def bone():
    """Undead warrior: an anatomical skeleton sculpted with distance fields on the same joints as the living body."""
    b=base([('macrodetails/caucasian-male-young',1),('macrodetails/universal-male-young-averagemuscle-averageweight',1)],1.8);s=b['s']=1.8/1.82;wfield(b);P=b['P'];M=mats_common();parts=[]
    M['bone']=material('bone',(.50,.42,.29),.68,color2=(.33,.25,.15),nscale=7,wear=(.72,.65,.5),wearw=.5,dirt=(.055,.035,.018),dirtw=1,bscale=70,bstr=.6,c3=(.15,.11,.06),c3scale=13,c3w=.7)
    M['glow']=material('glowB',(.2,.9,.45),.4,emit=(.10,1,.38))
    def lo(f,c,r,step,tr,j,mat='bone'):
        c=np.asarray(c,float);q=march(f,c-r,c+np.asarray(r),step,tr,mat,j,1);parts.append(q);return q
    nz=lambda Q,a=.0012:a*vnoise(Q,70)
    # --- skull
    l,h=b['hb'];c=np.array([0,h[1]-.095,(l[2]+h[2])/2-.004])
    def skull(Q):
        X=Q.copy();X[...,0]=np.abs(X[...,0]);x,y,z=X[...,0],Q[...,1]-c[1],Q[...,2]-c[2]
        d=ell(Q,c+[0,.022,-.014],(.071,.073,.088));d=smin(d,ell(Q,c+[0,.012,.035],(.058,.052,.052)),.02)
        d=smin(d,ell(X,(.033,c[1]-.034,c[2]+.052),(.026,.026,.030)),.018);d=smin(d,sbox(Q,c+[0,-.052,.058],(.024,.018,.020),.014),.015)
        d=smin(d,cap(X,(.030,c[1]+.013,c[2]+.083),(.052,c[1]+.006,c[2]+.062),.009),.008);d=smin(d,cap(X,(.049,c[1]-.024,c[2]+.055),(.066,c[1]-.022,c[2]+.002),.0065),.008)
        d=smax(d,-ell(X,(.029,c[1]-.010,c[2]+.083),(.0185,.0165,.034)),.005);ns=np.maximum(ell(X,(.005,c[1]-.034,c[2]+.084),(.0075,.014,.030)),-1);d=smax(d,-ns,.004)
        d=smax(d,-ell(X,(.064,c[1]+.0,c[2]+.030),(.016,.026,.026)),.012);d=smax(d,-ell(Q,c+[0,-.06,.0],(.036,.034,.042)),.01)
        t=np.abs(((np.arctan2(x,z-.02)*30)%1)-.5);teeth=np.maximum(np.maximum(np.abs(y+.075)-.0085,np.abs(np.hypot(x/.82,z-.045)-.033)-.0045),-(z-.035));d=smin(d,teeth+(t>.42)*.0025,.002)
        return d+nz(Q)
    lo(skull,c,[.1,.12,.13],.0031,2600,'head')
    def jaw(Q):
        X=Q.copy();X[...,0]=np.abs(X[...,0]);x,y,z=X[...,0],Q[...,1]-c[1],Q[...,2]-c[2];y=y+.012
        d=cap(X,(.0,c[1]-.122,c[2]+.073),(.047,c[1]-.104,c[2]+.018),.0125,.010);d=smin(d,cap(X,(.047,c[1]-.104,c[2]+.018),(.056,c[1]-.045,c[2]+.002),.010,.007),.01)
        t=np.abs(((np.arctan2(x,z-.02)*30)%1)-.5);teeth=np.maximum(np.maximum(np.abs(y+.087)-.0075,np.abs(np.hypot(x/.82,z-.042)-.032)-.004),-(z-.032));return smin(d,teeth+(t>.42)*.0025,.004)+nz(Q)
    lo(jaw,c+[0,-.09,.03],[.09,.07,.09],.003,1200,'head')
    for sx in(-1,1): parts.append(xf(lathe([(0,.009),(.007,.006),(.009,0),(.007,-.006),(0,-.009)],12,'glow','head','z'),c+[sx*.029,-.010,.062]))
    # --- spine
    up=[('hips',P['hips']+[0,.03,-.045]),('spine',P['spine']+[0,.0,-.04]),('chest',P['chest']+[0,.02,-.045]),('upper',P['upper']+[0,.03,-.055]),('upper',P['upper']+[0,.16,-.075]),('upper',P['clavL']*[0,1,1]+[0,-.02,-.075]),('neck',P['neck']+[0,.02,-.03]),('head',c+[0,-.07,-.012])]
    pts=np.array([q for _,q in up]);T=np.linspace(0,len(pts)-1,24)
    for k,t in enumerate(T):
        p=np.array([np.interp(t,range(len(pts)),pts[:,i]) for i in range(3)]);j=up[int(round(t))][0];r=.021-.007*k/24
        f=lambda Q,p=p,r=r:smin(smin(np.maximum(np.hypot(Q[...,0]-p[0],Q[...,2]-p[2])-r*(.86+90*(Q[...,1]-p[1])**2/r*r*9),np.abs(Q[...,1]-p[1])-.0125),cap(Q,p-[0,0,.015],p-[0,.016,.045],.0065,.005),.008),cap(np.abs(Q-[p[0],0,0])*[1,0,0]+Q*[0,1,1],p*[0,1,1]+[.01,0,-.016],p*[0,1,1]+[.036,.002,-.024],.006,.005),.006)
        lo(f,p+[0,0,-.015],[.055,.03,.055],.005,190,j)
    # --- ribcage: 10 pairs, sternum, clavicles, scapulae
    up0=P['upper'];cy=P['clavL'][1];cz=up0[2]+.005
    for i in range(10):
        y0=cy-.025-.031*i;w=(.062,.092,.112,.124,.130,.131,.127,.120,.108,.092)[i];dp=(.055,.075,.09,.10,.106,.108,.106,.10,.09,.078)[i]
        for sx in(-1,1):
            A=np.linspace(0,1,15) if i<8 else np.linspace(0,.62,11);a=np.pi*(1-A);pt=np.stack([sx*np.maximum(np.sin(a),0)*w+sx*.012*(A>.95),y0-.055*A-.018*np.sin(A*np.pi)+(.05*np.clip(A-.72,0,1)/.28 if 3<i<8 else 0*A),cz-.0+np.cos(a)*-dp*-1*1.0],1);pt[:,2]=cz-np.cos(np.pi*A)*dp
            parts.append(tube(pt,np.full(len(A),.0072)*(1-.25*(A>.9)),None,'bone',6,joint='upper' if i<7 else 'chest',flat=.62))
    lo(lambda Q:smin(sbox(Q,(0,cy-.05,cz+.066),(.019,.03,.004),.006),sbox(Q@euler(-.22,0,0),np.array([0,cy-.135,cz+.094])@euler(-.22,0,0),(.012,.07,.0035),.006),.02)+nz(Q),(0,cy-.11,cz+.08),[.05,.13,.06],.005,500,'upper')
    for S,sx in(('L',1),('R',-1)):
        sh=P['shoulder'+S];parts.append(tube(np.array([[sx*.018,cy-.012,cz+.062],[sx*.07,cy+.006,cz+.058],[sx*.13,cy+.004,cz+.03],sh+[-sx*.012,.022,.0]]),[.0105,.008,.0085,.010],None,'bone',7,joint='clav'+S))
        sc=np.array([sx*.105,cy-.085,cz-.098]);lo(lambda Q,sx=sx,sc=sc,sh=sh:smin(np.maximum(sbox(Q,sc,(.046,.066,.0035),.004),((Q[...,0]-sc[0])*-sx*.75-(Q[...,1]-sc[1])*.5-.028)),cap(Q,sc+[-sx*.04,.035,-.008],sh+[0,.022,-.012],.0065,.009),.012)+nz(Q),(sc+sh)/2,[.11,.12,.1],.0055,420,'clav'+S)
        # long bones with condyles
        def lb(j,a,b_,r,ends,off=(0,0,0),tr=420):
            A=a+np.asarray(off);B=b_+np.asarray(off);d=(B-A)/np.linalg.norm(B-A);n=np.cross(d,[0,0,1.]);n/=np.linalg.norm(n);e0,e1=ends
            def f(Q):
                q=cap(Q,A,B,r*1.0);m=np.clip(((Q-A)@d)/np.linalg.norm(B-A),0,1);q=q+r*.28*np.sin(m*np.pi)
                for s_ in(-1,1): q=smin(q,np.linalg.norm(Q-A-n*s_*e0*.55,axis=-1)-e0,.014);q=smin(q,np.linalg.norm(Q-B-n*s_*e1*.6,axis=-1)-e1,.014)
                return q+nz(Q)
            c_=(A+B)/2;h_=np.abs(B-A)/2+.045;lo(f,c_,h_,.0062,tr,j)
        e,w=P['elbow'+S],P['hand'+S];lb('shoulder'+S,sh,e,.0125,(.019,.016));n=np.cross((w-e)/np.linalg.norm(w-e),[0,1,0]);lb('elbow'+S,e,w,.0078,(.012,.011),n*.012,260);lb('elbow'+S,e,w,.0072,(.013,.009),-n*.012,260)
        th,kn,ft=P['thigh'+S],P['knee'+S],P['foot'+S];lb('thigh'+S,th+[sx*.018,-.01,0],kn+[0,.02,0],.0165,(.021,.024),tr=520);lo(lambda Q:np.linalg.norm(Q-th-[-sx*.012,.012,0],axis=-1)-.023,th+[-sx*.012,.012,0],[.04]*3,.006,160,'thigh'+S);lb('knee'+S,kn-[0,.025,0],ft+[0,.01,0],.0145,(.023,.017),tr=480);lb('knee'+S,kn+[sx*.026,-.045,-.012],ft+[sx*.022,0,-.005],.0065,(.009,.010),tr=200)
        lo(lambda Q:ell(Q,kn+[0,.0,.036],(.021,.024,.011)),kn+[0,0,.036],[.04]*3,.006,120,'knee'+S)
        # hands and feet: real finger bones come from the fleshless body hand, thinned
        V,F,u=compact(b['V'],[f for f in b['bodyF'] if min(b['W'][i,JI['hand'+S]] for i in f)>.5]);N=normals(V,F);V=V-N*.0032;parts.append(decimate(Part(V,F,mat='bone',joint='hand'+S),900))
        V,F,u=compact(b['V'],[f for f in b['bodyF'] if min(b['W'][i,JI['foot'+S]]+b['W'][i,JI['toe'+S]] for i in f)>.6]);W=b['W'][u];N=normals(V,F);V=V-N*.006;r_=decimate(Part(V,F,W,'bone'),900);parts.append(r_)
    # --- pelvis
    hp=P['hips']
    def pel(Q):
        X=Q.copy();X[...,0]=np.abs(X[...,0]);d=9
        w=ell(X@euler(0,0,.35),np.array([.082,hp[1]+.045,hp[2]-.022])@euler(0,0,.35),(.054,.064,.05));w=smax(w,-ell(X@euler(0,0,.35),np.array([.070,hp[1]+.06,hp[2]+.012])@euler(0,0,.35),(.052,.066,.05)),.006);d=w
        d=smin(d,ell(Q,hp+[0,.015,-.055],(.042,.055,.018)),.02);d=smin(d,cap(X,(.085,hp[1]-.02,hp[2]-.005),(.0,hp[1]-.045,hp[2]+.045),.017,.012),.015);d=smin(d,cap(X,(.085,hp[1]-.03,hp[2]-.01),(.045,hp[1]-.095,hp[2]-.02),.016,.013),.015);return d+nz(Q)
    lo(pel,hp,[.16,.13,.1],.0055,1500,'hips')
    # --- battered gear
    tb=torsof(b,P['spine'][1]+.03,.03,-.03,scoop=0)
    fr=shell(b,lambda V:np.minimum(tb(V),.06*vnoise(V,9)+.02+V[:,0]*.35),.016,6,.006,'bronzeDark',rim=.005,noise=lambda V:.004*vnoise(V,22),sub=1);parts+=lighten(fr,2600)
    parts.append(skirt(b,P['spine'][1]-.02,.42,-.028,'rag',14,.016,.05,rows=12,seg=90,ragged=.75));M['rag']=material('rag',(.10,.075,.05),.95,color2=(.05,.035,.025),nscale=8,wear=(.2,.16,.11),wearw=.5,bscale=150,bstr=.7,kind='weave')
    parts+=belt(b,P['spine'][1]-.02,-.022,.02,'leatherDk','iron')
    hm,hc=corinthian(b,'bronzeDark',2600)
    for q in hm:
        q.V=hc+(q.V-hc)*.95+[0,.022,-.004];fv=(q.V[:,1]-hc[1]-.045+.05*vnoise(q.V,14)+.22*q.V[:,0]);q.F=[f for f in q.F if min(fv[i] for i in f)>0];q.V,q.F,_=compact(q.V,q.F);q.W=None;q.W=np.zeros((len(q.V),NJ));q.W[:,JI['head']]=1
    parts+=hm;finish('bone',b,parts,M,1024,True,budget=30000)
def cyclops():
    b=base([('macrodetails/african-male-young',.6),('macrodetails/caucasian-male-young',.4),('macrodetails/universal-male-old-maxmuscle-maxweight',.75),('macrodetails/universal-male-young-maxmuscle-maxweight',.35)],4.7);s=b['s']=4.7/1.82;bulk(b,1.42,1.18,.16);V=b['V'];W=b['W'];P=b['P'];M=mats_common();parts=[]
    # head surgery: erase the two eyes and brow, sculpt one socket
    l,h=b['hb'];hd=W[:,JI['head']]>.5;ec=[V[sorted({i-1 for f in b['F'][f'helper-{q}-eye'] for i,_ in f})].mean(0) for q in 'lr'];e0=(ec[0]+ec[1])/2;u=.1*s
    F=b['bodyF'];idx=np.where(hd&(np.abs(V[:,1]-e0[1])<.6*u)&(V[:,2]>e0[2]-.45*u)&(np.abs(V[:,0])<.85*u))[0];sel=set(idx.tolist());N,_=neigh(len(V),[f for f in F if any(i in sel for i in f)])
    for _ in range(260):
        A=np.array([V[list(N[i])].mean(0) if N[i] else V[i] for i in idx]);V[idx]+=(A-V[idx])*.7
    front=V[idx][np.hypot(V[idx][:,0],V[idx][:,1]-e0[1])<.3*u][:,2].max();E=np.array([0,e0[1]+.06*u,front-.12*u])
    d=V[hd]-E;r=np.hypot(d[:,0]/1.15,d[:,1]/.85);fr=sstep(-.35*u,.1*u,d[:,2]);dz=(-.33*np.exp(-(r/(.27*u))**4)+.17*np.exp(-((r-.40*u)/(.12*u))**2)*(1+.9*sstep(0,.3*u,d[:,1])))*u*fr;V[hd,2]+=dz
    # heavier jaw and neck
    jw=hd&(V[:,1]<e0[1]-.45*u);k=sstep(e0[1]-.4*u,l[1],V[jw,1]);V[jw,0]*=1+.22*k;V[jw,2]+=.16*u*k
    nk=W[:,JI['neck']];V[:,0]*=1+.25*nk
    for S in 'LR':
        w=W[:,JI['hand'+S]];V+=((V-P['hand'+S])*.28)*w[:,None]
        w=W[:,JI['foot'+S]]+W[:,JI['toe'+S]];q=(V-P['foot'+S])*[.2,0,.2];V+=q*w[:,None]
    wfield(b);R=.235*u;ey=E+[0,0,-.27*u]
    parts.append(xf(lathe([(R*np.sin(a),R*np.cos(a)) for a in np.linspace(.001,np.pi-.001,18)],30,'eyeC','head','z'),ey))
    parts.append(xf(lathe([(0,R*1.025),(R*.2,R*1.005),(R*.42,R*.93),(R*.46,R*.88)],28,'glow','head','z'),ey));parts.append(xf(lathe([(0,R*1.05),(R*.10,R*1.04),(R*.17,R*1.0)],20,'black','head','z'),ey,s=(.55,1.35,1)))
    for sy,a0 in((1,.28),(-1,-.22)):   # eyelids
        Vv=[];Fq=[];nu,nv=22,7
        for j in range(nv):
            for i in range(nu): th=-1.45+2.9*i/(nu-1);el=a0+(1.35*sy-a0)*j/(nv-1);rr=R*(1.07+.05*np.sin(j/(nv-1)*np.pi));Vv.append([np.sin(th)*np.cos(el)*rr,np.sin(el)*rr,np.cos(th)*np.cos(el)*rr])
        for j in range(nv-1):
            for i in range(nu-1): q=(j*nu+i,j*nu+i+1,(j+1)*nu+i+1,(j+1)*nu+i);Fq.append(q if sy>0 else q[::-1])
        parts.append(Part(np.array(Vv)+ey,Fq,mat='skin',joint='head'));parts.append(tube(np.array(Vv[:nu])+ey,R*.055,None,'skin',6,joint='head'))
    # horn, tusks, ears stay; stone growths on the shoulders
    def horn(p,d,ln,r,bend,mat='horn',n=12):
        d=np.asarray(d,float);d/=np.linalg.norm(d);t=np.linspace(0,1,n);pt=p+np.outer(t,d)*ln+np.outer(t*t,bend);q=tube(pt,r*(1-t)**.8+r*.04+r*.05*np.sin(t*55),None,mat,10,joint='head');parts.append(q)
    top=np.array([0,E[1]+.62*u,E[2]-.22*u]);horn(top,(0,1,.55),.55*u,.15*u,np.array([0,.25,-.12])*u)
    for sx in(-1,1): horn(np.array([sx*.22*u,E[1]-.74*u,E[2]-.05*u]),(sx*.25,1,.5),.30*u,.05*u,np.array([sx*.06,.1,.02])*u)
    M['skin']=material('cyc',(.20,.135,.09),.66,color2=(.115,.088,.07),nscale=1.6,wear=(.34,.26,.19),wearw=.4,dirt=(.045,.028,.018),dirtw=.9,bscale=9,bstr=1.0,c3=(.26,.11,.07),c3scale=3,c3w=.5);M['eyeC']=material('eyeC',(.72,.55,.35),.12,color2=(.6,.25,.1),nscale=6,emit=(.10,.035,.01));M['glow']=material('glowC',(1,.42,.05),.2,emit=(1,.33,.03));M['horn']=material('horn',(.32,.25,.16),.45,color2=(.12,.085,.05),nscale=4,bscale=14,bstr=.6);M['rock']=material('rockC',(.17,.15,.13),.9,color2=(.10,.09,.08),nscale=3,wear=(.38,.34,.29),wearw=.8,bscale=12,bstr=1,kind='crack')
    for S,sx in(('L',1),('R',-1)):
        for i in range(8):
            q=P['shoulder'+S]+np.array([sx*rs.uniform(-.13,.06),rs.uniform(.085,.13),rs.uniform(-.14,.04)])*s*.62;r=rs.uniform(.03,.065)*s*.8;k=march(lambda Q:ell(Q,q,(r,r*rs.uniform(.7,1.1),r))+.35*r*vnoise(Q,1.3/r*.4),q-r*1.6,q+r*1.6,r/4.5,150,'rock',None,0);k.W=np.zeros((len(k.V),NJ));k.W[:,JI['clav'+S]]=.5;k.W[:,JI['shoulder'+S]]=.5;parts.append(k)
        t2,d2,l2=limb(P,'elbow'+S,'hand'+S);g=shell(b,lambda V:np.minimum.reduce([(t2(V)-.55)*l2,(.93-t2(V))*l2,b['_w']['fore'+S](V)+.45]),.03,5,.03,'iron',rim=.022)
        for q in g: q.W=np.zeros_like(q.W);q.W[:,JI['elbow'+S]]=1
        parts+=lighten(g,900);c=P['elbow'+S]+d2*l2*.74+np.array([0,-.135,0])*s*.85   # broken chain links
        for i in range(4+(sx>0)*2):
            a=np.linspace(0,2*np.pi,14,endpoint=False);pt=np.stack([np.cos(a)*.034*s*(i%2==0),np.sin(a)*.05*s,np.cos(a)*.034*s*(i%2)],1);k=tube(pt+c-[0,.078*s*i,0],.011*s,None,'iron',6,True,joint='elbow'+S);parts.append(k)
    yw=P['spine'][1]-.02*s;parts.append(skirt(b,yw,.40*s,.01*s,'furC',17,.02*s,.06*s,rows=12,seg=110,ragged=.7));M['furC']=material('furC',(.10,.055,.03),.95,color2=(.045,.028,.018),nscale=7,wear=(.24,.15,.09),wearw=.6,bscale=90,bstr=1);parts.append(skirt(b,yw+.01*s,.24*s,.028*s,'leatherDk',9,.016*s,.05*s,rows=9,seg=90,ragged=.6));parts+=belt(b,yw+.015*s,.032*s,.035*s,'leather',None)
    sk=xf(march(lambda Q:smax(smin(ell(Q,(0,.02,0),(.075,.08,.08)),sbox(Q,(0,-.06,.03),(.03,.03,.03),.015),.02),-smin(ell(Q*[1,1,1]-[.03,0,0],(0,0,.075),(.02,.02,.04)),ell(Q+[.03,0,0],(0,0,.075),(.02,.02,.04)),.001),.006),(-.1,-.12,-.1),(.1,.12,.12),.006,900,'horn','hips'),np.array([0,yw-.03*s,ring(b,yw-.03,yw+.03,yw)[1]+ring(b,yw-.03,yw+.03,yw)[0](0.)+.075*s]),s=s*.85);parts.append(sk)
    parts+=lighten([Part(V,F,W,'skin')],24000);finish('cyclops',b,parts,M,2048,True,extra={'eye':[float(x) for x in (ey+[0,0,R]-P['head'])]},budget=48000)
def feather(ln,w,bend=.15,n=4):
    V=[];
    for j in range(n):
        t=j/(n-1);ww=w*np.sin(np.pi*(.16+.84*t)**.8)**.7 if t<1 else 0.002
        for k in(-1,0,1): V.append([k*ww*.5,-ln*t,bend*ln*t*t+(.10*w if k==0 else 0)])
    F=[(j*3+k,(j+1)*3+k,(j+1)*3+k+1,j*3+k+1) for j in range(n-1) for k in(0,1)];return np.array(V),F
def harpy():
    b=base([('macrodetails/caucasian-female-young',1),('macrodetails/universal-female-young-averagemuscle-averageweight',1)],1.62);s=b['s']=1.62/1.82;wfield(b);P=b['P'];V,W=b['V'],b['W'];M=mats_common();parts=[]
    M['skin']=material('hs',(.33,.25,.21),.6,color2=(.22,.15,.14),nscale=5,bscale=160,bstr=.3,dirt=(.05,.025,.03),c3=(.2,.08,.09),c3scale=9,c3w=.5);M['fe']=material('fe',(.10,.062,.045),.7,color2=(.035,.025,.028),nscale=9,wear=(.30,.2,.13),wearw=.5,bscale=180,bstr=.5);M['fe2']=material('fe2',(.24,.11,.05),.7,color2=(.11,.05,.03),nscale=7,wear=(.5,.3,.16),wearw=.5,bscale=180,bstr=.5);M['scale']=material('sc',(.22,.15,.05),.45,color2=(.12,.08,.03),nscale=20,bscale=90,bstr=1,kind='crack');M['claw']=material('cl',(.02,.016,.014),.3);M['glow']=material('gH',(1,.2,.05),.3,emit=(1,.12,.03))
    armw=sum(W[:,JI[j+S]] for j in('elbow','hand') for S in 'LR')+.9*(W[:,JI['shoulderL']]+W[:,JI['shoulderR']]);legw=sum(W[:,JI[j+S]] for j in('foot','toe') for S in 'LR')+W[:,JI['kneeL']]*.95+W[:,JI['kneeR']]*.95
    keep=np.where((armw>.75)|(legw>.8),-1,1.);v,f,w=hcut(b,keep);parts+=lighten([Part(v,f,w,'skin')],7000);parts+=[q for q in eyes(b) if q.mat=='eye']
    for q in 'lr':
        c=V[sorted({i-1 for f in b['F'][f'helper-{q}-eye'] for i,_ in f})];parts.append(xf(lathe([(0,.0135),(.005,.0128),(.0075,.0105)],14,'glow','head','z'),(c.min(0)+c.max(0))/2))
    body=b['body'];tr=cKDTree(V[body]);N=normals(V,b['bodyF'])
    def plume_at(p,nrm,down,ln,w,mat,bend,wt):
        vv,ff=feather(ln,w,bend);y=-np.asarray(down,float);y-=nrm*(y@nrm);y/=np.linalg.norm(y)+1e-9;x=np.cross(y,nrm);R=np.stack([x,y,nrm],1);q=Part(vv@R.T+p+nrm*.004,ff,mat=mat);q.W=np.repeat(wt[None],len(vv),0);q.V=np.vstack([q.V]);parts.append(q)
    cand=[i for i in body if armw[i]<.3 and W[i,JI['head']]<.05]
    for i in cand:
        p=V[i];y=p[1];neckl=P['neck'][1]
        if y>neckl or rs.rand()>.5 or W[i,JI['footL']]+W[i,JI['footR']]+W[i,JI['toeL']]+W[i,JI['toeR']]>.05: continue
        th=W[i,JI['thighL']]+W[i,JI['thighR']];knee=W[i,JI['kneeL']]+W[i,JI['kneeR']]
        if knee>.6: continue
        belly=(N[i][2]>.35)&(P['spine'][1]<y<P['upper'][1]+.02)
        if belly and rs.rand()>.7: continue
        sz=.055 if y>P['upper'][1] else .075 if th<.5 else .085;plume_at(p,N[i],(0,-1,-.35),sz*rs.uniform(.8,1.3),.03*rs.uniform(.8,1.2),'fe2' if rs.rand()<.3 else 'fe',.25,W[i])
    for a in np.linspace(-2.6,2.6,34):   # ruff
        for r in range(2): d=np.array([np.sin(a),-.25-.3*r,np.cos(a)]);p=P['neck']+np.array([np.sin(a)*.062,-.012-.015*r,np.cos(a)*.055+.0]);n=np.array([np.sin(a)*.5,.85,np.cos(a)*.5]);n/=np.linalg.norm(n);plume_at(p,n,d,.11+.03*rs.rand(),.034,'fe2' if r else 'fe',-.2,W[body[tr.query(p)[1]]])
    l,h=b['hb'];c=(l+h)/2;hw=np.eye(NJ)[JI['head']]
    for k in range(150):   # head feathers
        a=rs.uniform(-2.55,2.55);e=rs.uniform(-.1,1.45);d=np.array([np.sin(a)*np.cos(e),np.sin(e),-np.cos(a)*np.cos(e)])
        if d[2]>.35 and e<.9: continue
        p=np.array([0,c[1]+.012,c[2]-.004])+d*[.072,.095,.09];plume_at(p,d/np.linalg.norm(d),np.array([d[0]*.5,-.35,-1.0]),.16*rs.uniform(.7,1.4),.034,'fe2' if rs.rand()<.25 else 'fe',-.1,hw)
    for S,sx in(('L',1),('R',-1)):
        kn,ft,to=P['knee'+S],P['foot'+S],P['toe'+S];parts.append(tube(np.array([kn+[0,.05,-.005],kn+[0,0,.005],kn+(ft-kn)*.3,kn+(ft-kn)*.7,ft+[0,.01,0]]),[.045,.036,.024,.0175,.021],None,'scale',10,joint='knee'+S))
        for a,ln in((-.5,.13),(0,.15),(.5,.13),(np.pi,.085)):
            d=np.array([np.sin(a),0,np.cos(a)]);q=ft+[0,-.01,0];t=np.linspace(0,1,7);pt=q+np.outer(t,d)*ln+np.c_[0*t,.018*np.sin(t*np.pi)-.04*t,0*t];parts.append(tube(pt,.0165*(1-.35*t),None,'scale',8,joint='foot'+S));e=pt[-1];t=np.linspace(0,1,6);parts.append(tube(e+np.outer(t,d)*.045+np.c_[0*t,.012*np.sin(t*3)-.028*t*t,0*t],.0105*(1-t)+.0008,None,'claw',7,joint='foot'+S))
        # shoulder stumps become wing roots: the wing is its own part, weighted to the (animated) shoulder/elbow/hand chain
        for n_ in range(3):
            pass
        sh,el,wr=P['shoulder'+S],P['elbow'+S],P['hand'+S];d=(el-sh)/np.linalg.norm(el-sh);R=b['Q']
        # build in T-pose along +-X then map with the bind rotations
        L1,L2,L3=np.linalg.norm(el-sh),np.linalg.norm(wr-el),.30*s
        def put(p,j,nrm,down,ln,w_,mat,bend=.1):
            q0=b['Q'][j+S];o={'shoulder':sh,'elbow':el,'hand':wr}[j];vv,ff=feather(ln,w_,bend);y=-np.asarray(down,float);nrm=np.asarray(nrm,float);y/=np.linalg.norm(y);x=np.cross(y,nrm);RR=np.stack([x,y,nrm],1);vv=vv@RR.T+p;q=Part(o+qr(q0,vv),ff,mat=mat,joint=j+S);parts.append(q)
        for j,o,ln,r0,r1 in(('shoulder',sh,L1,.042,.032),('elbow',el,L2,.032,.022),('hand',wr,L3,.022,.008)):
            x=np.linspace(0,ln,6);pt=np.stack([sx*x,0*x,0*x],1);parts.append(tube(o+qr(b['Q'][j+S],pt),np.linspace(r0,r1,6),None,'fe',10,joint=j+S,flat=.7))
            nn={'shoulder':11,'elbow':14,'hand':11}[j]
            for row,(lnm,wm,mt,y0) in enumerate(((1,.095,'fe',-.010),(.55,.075,'fe2',.0),(.30,.06,'fe',.010))):
                for i in range(nn):
                    t=(i+.5*(row%2))/nn;prog={'shoulder':0,'elbow':1,'hand':2}[j]+t;LN=(.34+.30*sstep(.6,2.6,prog)+.14*sstep(1.8,3,prog))*lnm*rs.uniform(.95,1.05);fan=sstep(1.2,3,prog)*1.25;dn=(sx*np.sin(fan),0,-np.cos(fan))
                    put(np.array([sx*t*ln,y0,-.008]),j,(0,1,0),dn,LN,wm*(1+.2*sstep(1,3,prog)),mt,-.06)
    finish('harpy',b,parts,M,1024,True,budget=26000)
def qr(q,v):
    from glbio import qrot
    return qrot(np.broadcast_to(q,(len(v),4)),v)
def gear():
    """Weapons and shields share one baked atlas. Hand space: grip at the origin, blade along +Z, flat normal +Y. Shields: centre at origin, face +Y."""
    M=mats_common();M['steel']=material('steel',(.46,.46,.47),.26,1,color2=(.33,.33,.35),nscale=6,wear=(.9,.9,.9),wearw=.8,dirt=(.07,.05,.035),dirtw=.6,bscale=60,bstr=.25,c3=(.16,.12,.09),c3scale=18,c3w=.3)
    M['sun']=material('sun',(1,.62,.18),.2,1,emit=(1,.30,.04),color2=(1,.45,.1));M['wood']=material('wood',(.17,.085,.04),.6,color2=(.09,.045,.022),nscale=14,wear=(.34,.2,.1),wearw=.6,bscale=55,bstr=.7);M['rawhide']=material('rawhide',(.26,.15,.08),.75,color2=(.15,.08,.04),nscale=8,wear=(.42,.28,.17),wearw=.5,bscale=90,bstr=.6);M['verd']=material('verdG',(.24,.15,.065),.4,1,color2=(.12,.12,.07),nscale=5,wear=(.85,.58,.28),wearw=1,dirt=(.03,.13,.1),dirtw=.9,bscale=30,bstr=.4,c3=(.07,.26,.2),c3scale=14,c3w=.7)
    Z=lambda q,t=(0,0,0):xf(q,t,(np.pi/2,0,0));obs={}
    def blade(out,ln,mat,thick=.011,n=26,ridge=.5):
        """diamond-section blade from a half-width profile out(t)->(left,right)"""
        V=[];F=[]
        for i in range(n):
            t=i/(n-1);a,b_=out(t);z=t*ln;h=thick*.5*min(1,(1-t)*9+.06)*(.7+.3*(1-t));m=(b_-a)*.0
            for x,y in((-a,0),(-a*ridge*.5,h*.8),(0,h),(b_*ridge*.5,h*.8),(b_,0),(b_*ridge*.5,-h*.8),(0,-h),(-a*ridge*.5,-h*.8)): V.append((x,y,z))
        for i in range(n-1):
            for k in range(8): q=(k+1)%8;F.append((i*8+k,i*8+q,(i+1)*8+q,(i+1)*8+k))
        F.append(tuple(range(8))[::-1]);F.append(tuple((n-1)*8+k for k in range(8)));return Part(V,[f[::-1] for f in F],mat=mat)
    def grip(z0,z1,mat='leather',wrap=9,r=.0165):
        n=44;t=np.linspace(0,1,n);return xf(lathe([(r*(1+.10*np.sin(x*np.pi))*(1+.10*(np.sin(x*wrap*2*np.pi)>.0)),z0+(z1-z0)*x) for x in t],16,mat,axis='z'),s=(.82,1.1,1))
    def ball(z,r,mat,k=10): return lathe([(r*np.sin(a),z-r*np.cos(a)) for a in np.linspace(.001,np.pi-.001,k)],16,mat,axis='z')
    leaf=lambda w:(lambda t:((w*(.62+.55*np.exp(-((t-.60)/.24)**2)))*(1-max(0,(t-.78)/.22)**2.1)+1e-4,)*2)
    # xiphos
    pr=[(-.075,-.012),(-.06,.012),(.06,.012),(.075,-.012),(.055,-.02),(-.055,-.02)]
    g=Z(prism(pr,.034,'bronze',.004),(0,0,.072));obs['sword']=[blade(leaf(.031),.60,'steel'),grip(-.058,.056),g,xf(ball(-.074,.024,'bronze'),s=(1.15,1,1))];xf(obs['sword'][0],(0,0,.08));obs['sword'].append(xf(lathe([(0,.008),(.009,.0075),(.013,.0)],14,'gold',axis='y'),(0,.017,.072)))
    obs['helios']=[xf(blade(leaf(.036),.74,'sun',.013),(0,0,.085)),grip(-.062,.058,'leatherDk'),xf(ball(-.08,.027,'gold'),s=(1.1,1,1))]
    for k in range(9):
        a=-np.pi*.5+np.pi*k/8;r0,r1=.03,.083 if k%2==0 else .062;obs['helios'].append(Z(xf(prism([(-.010,r0),(0,r1),(.010,r0)],.012,'gold',.002),r=(0,0,a)),(0,0,.068)))
    obs['helios'].append(xf(lathe([(0,.018),(.03,.016),(.036,0),(.03,-.016),(0,-.018)],24,'gold'),(0,0,.068)))
    # dory spear
    sh=[(.013,-1.0),(.0155,-.6),(.0165,0),(.0155,.8),(.0125,1.22)];obs['spear']=[lathe(sh,14,'wood',axis='z'),lathe([(.0195,-.13),(.0205,-.12),(.0195,.12),(.0185,.13)],14,'leather',axis='z'),lathe([(.0165,1.14),(.019,1.15),(.017,1.2),(.014,1.30)],14,'bronze',axis='z'),xf(blade(leaf(.040),.34,'steel',.016),(0,0,1.27)),lathe([(.0165,-.98),(.018,-1.0),(.013,-1.08),(.011,-1.2),(.001,-1.30)],10,'bronze',axis='z')]
    for z in(-.1,.1,1.12,-.96): obs['spear'].append(lathe([(.017,z-.008),(.022,z-.003),(.022,z+.003),(.017,z+.008)],14,'gold',axis='z'))
    # kopis: forward-curved cleaver
    def ko(t): c=-.055*np.sin(t*np.pi*.9)*0+(.075*t*t-.03*np.sin(t*np.pi));w=.020+.040*np.exp(-((t-.74)/.24)**2);e=np.sqrt(max(1e-4,1-max(0,(t-.72)/.28)**2.4));return (w*.45*e-c+1e-4,w*e+c+1e-4)
    k=blade(ko,.66,'steel',.013,30,1.0);xf(k,(0,0,.075),s=(-1,1,1));obs['kopis']=[k,grip(-.06,.06,'leather'),xf(tube(np.array([[-.005,0,.07],[-.045,0,.055],[-.058,0,.0],[-.040,0,-.06],[-.005,0,-.078]]),[.009,.009,.0085,.009,.011],None,'bronze',8),s=(1,1.2,1)),xf(ball(-.078,.022,'bronze'),s=(1.2,1,1)),Z(prism([(-.04,-.010),(-.03,.012),(.032,.012),(.036,-.010)],.032,'bronze',.004),(0,0,.068))]
    # enemy arms
    q=blade(leaf(.029),.58,'iron',.011);xf(q,(0,0,.075));obs['rusty']=[q,grip(-.055,.055,'leatherDk'),Z(prism([(-.06,-.010),(-.06,.012),(.06,.012),(.06,-.010)],.03,'bronzeDark',.003),(0,0,.068)),ball(-.07,.02,'bronzeDark')]
    q=[lathe([(.026,-.55),(.030,-.54),(.027,-.45),(.026,.5),(.034,.62)],14,'wood',axis='z'),lathe([(.033,-.16),(.034,.14),(.030,.15)],14,'leatherDk',axis='z')]
    hd=march(lambda Q:smin(sbox(Q,(0,0,.74),(.135,.075,.085),.012),np.maximum(np.hypot(Q[...,0],Q[...,1])-.055,np.abs(Q[...,2]-.74)-.125),.015)+.004*vnoise(Q,24),(-.17,-.12,.58),(.17,.12,.9),.007,2000,'verd');q.append(hd)
    for x in(-.137,.137): q.append(xf(lathe([(0,.012),(.052,.010),(.062,.004),(.064,-.01)],20,'gold',axis='x'),(x,0,.74),s=(np.sign(x),1,1)))
    obs['hammer']=q
    cl=march(lambda Q:np.hypot(Q[...,0]+.02*np.sin(Q[...,2]*4),Q[...,1]+.018*np.sin(Q[...,2]*5+1))-np.interp(Q[...,2],[-.42,-.36,0,.4,.9,1.12,1.22,1.30],[.0,.052,.050,.066,.118,.145,.125,0])+.013*fbm(Q*[1,1,.35],11,3),(-.2,-.2,-.45),(.2,.2,1.34),.0115,3600,'wood');q=[cl]
    for z in(.55,1.0): q.append(xf(lathe([(np.interp(z,[.4,.9,1.12],[.074,.124,.15]),-.035),(np.interp(z,[.4,.9,1.12],[.088,.138,.164]),-.028),(np.interp(z,[.4,.9,1.12],[.092,.14,.166]),.028),(np.interp(z,[.4,.9,1.12],[.08,.13,.152]),.035)],22,'iron',axis='z'),(0,0,z)))
    for i in range(20):
        a=i*2.4;z=.62+.028*i;r=np.interp(z,[.4,.9,1.12,1.22],[.066,.118,.145,.125])-.01;d=np.array([np.cos(a),np.sin(a),0]);p0=np.array([0,0,z])+d*r;q.append(tube(np.array([p0,p0+d*.03,p0+d*.075+[0,0,.012]]),[.020,.014,.001],None,'iron',7))
    obs['club']=q
    # shields
    def disc(R,bulge,mat,rim,relief=None,seg=72,nr=26,thick=.010):
        V=[];F=[]
        for j in range(nr):
            r=R*j/(nr-1)+1e-4
            for k in range(seg): a=2*np.pi*k/seg;y=bulge*np.sqrt(max(0,1-(r/R*.97)**2))+(relief(r/R,a) if relief else 0);V.append((np.sin(a)*r,y,np.cos(a)*r))
        for j in range(nr-1):
            for k in range(seg): q=(k+1)%seg;F.append((j*seg+k,(j+1)*seg+k,(j+1)*seg+q,j*seg+q))
        back=[(x*.985,y-thick,z*.985) for x,y,z in V];n=len(V);bF=[tuple(i for i in f[::-1]) for f in F];o=[Part(V,F,mat=mat),Part(back,bF,mat='rawhide')];a=np.linspace(0,2*np.pi,seg,endpoint=False);o.append(xf(tube(np.stack([np.sin(a)*R,0*a+bulge*.24,np.cos(a)*R],1),.018,None,rim,8,True),s=(1,1,1)));return o
    sun=lambda r,a:.010*(sstep(.16,.14,r)) +.0075*(sstep(.02,-.02,r-(.30+.26*np.abs(((a*16/(2*np.pi))%1)-.5)*2*(1-.25*(int(a*16/(2*np.pi))%2)))))*(r>.17)+.005*np.exp(-((r-.64)/.018)**2)+.005*np.exp(-((r-.92)/.02)**2)+.0055*(sstep(.45,.6,np.abs(np.sin(a*18+4*np.sin((r-.78)*22))))*(np.abs(r-.78)<.085))
    obs['aspis']=disc(.44,.115,'bronze','gold',sun,112,40);obs['aspis'].append(lathe([(0,.142),(.03,.138),(.052,.120),(.058,.108)],24,'gold'))
    obs['round']=disc(.37,.055,'rawhide','bronzeDark',lambda r,a:.0025*np.sin(a*3+r*9));obs['round']+=[lathe([(0,.115),(.04,.108),(.07,.085),(.088,.060),(.10,.058),(.102,.05)],26,'bronzeDark')]
    for k in range(6): a=k*np.pi/3;obs['round'].append(tube(np.array([[np.sin(a)*r,.055*np.sqrt(max(0,1-(r/.37*.97)**2))+.004,np.cos(a)*r] for r in np.linspace(.09,.365,9)]),.009,None,'bronzeDark',6,flat=.5))
    for k in range(18): a=k*np.pi/9+.17;obs['round'].append(xf(lathe([(0,.008),(.008,.006),(.012,0)],10,'bronzeDark'),(np.sin(a)*.335,.026,np.cos(a)*.335)))
    V=[];F=[];nx,ny=30,40    # tower shield: X across, Z up, face +Y
    for j in range(ny):
        for i in range(nx):
            u=2*i/(nx-1)-1;v=2*j/(ny-1)-1;x=.40*u*(1-.10*abs(v)**4);z=.74*v;y=.13*(1-u*u)+.010*(abs(abs(u)-.82)<.035 or abs(abs(v)-.88)<.02)+.014*sstep(.34,.26,np.hypot(u*.55,v))*(1-.6*sstep(.22,.14,np.hypot(u*.55,v)))+.006*(abs(abs(u)-abs(v)*.9)<.04)*(np.hypot(u*.55,v)>.34);V.append((x,y,z))
    for j in range(ny-1):
        for i in range(nx-1): F.append((j*nx+i,(j+1)*nx+i,(j+1)*nx+i+1,j*nx+i+1))
    V=np.array(V);bd=list(range(nx))+[j*nx+nx-1 for j in range(1,ny)]+[(ny-1)*nx+i for i in range(nx-2,-1,-1)]+[j*nx for j in range(ny-2,0,-1)];obs['tower']=[Part(V,F,mat='verd'),Part(V-[0,.014,0],[f[::-1] for f in F],mat='iron'),tube(V[bd],.017,None,'bronze',7,True),xf(march(lambda Q:smin(ell(Q,(0,0,0),(.10,.07,.12)),ell(Q,(0,.045,-.03),(.04,.04,.05)),.02)-.006*np.abs(np.sin(np.arctan2(Q[...,0],Q[...,2])*9))*sstep(.05,.1,np.hypot(Q[...,0],Q[...,2])),(-.13,-.01,-.15),(.13,.11,.15),.007,900,'bronze'),(0,.125,0))]
    # straps for every shield
    for n,w in(('aspis',.10),('round',.09),('tower',.12)):
        for z in(-.06,.10): obs[n].append(tube(np.array([[-w,-.005,z],[-w*.8,-.05,z],[0,-.075,z],[w*.8,-.05,z],[w,-.005,z]])@euler(0,np.pi/2,0).T,.010,None,'leather',6,flat=.4))
    for n,k in(('aspis',8000),('round',3600),('tower',4800)): obs[n]=[decimate(q,int(q.tri()*k/sum(x.tri() for x in obs[n]))) if q.tri()>300 else q for q in obs[n]]
    # one atlas
    objs=[];
    for n,ps in obs.items(): objs.append(to_object(n,ps,M));print(n,sum(p.tri() for p in ps))
    if os.environ.get('PV'):
        for i,o in enumerate(objs): o.location=((i%6)*1.0-2.4,0,(i//6)*1.9);o.rotation_mode='XYZ';o.rotation_euler=((0,0,0) if i<9 else (0,0,0))
        preview(objs,'/tmp/gear.png',cams=[(0,4.6,.9)],w=1500,h=1000,look=(0,0,.95001),lens=38)
        for o in objs: o.location=(0,0,0)
    if os.environ.get('NOBAKE'): return
    for i,o in enumerate(objs): o.location=(i*5,0,0)   # keep AO separate
    bpy.context.view_layer.update();bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True);o.data.uv_layers.new(name='UVMap')
    bpy.context.view_layer.objects.active=objs[0];bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=math.radians(60),island_margin=.0025);bpy.ops.object.mode_set(mode='OBJECT')
    import bmesh as bmm;ids=[o.name for o in objs];src=[o.copy() for o in objs]
    for c_,o in zip(src,objs): c_.data=o.data.copy();bpy.context.scene.collection.objects.link(c_)
    bpy.ops.object.select_all(action='DESELECT')
    for c_ in src: c_.select_set(True)
    bpy.context.view_layer.objects.active=src[0];bpy.ops.object.join();j=bpy.context.view_layer.objects.active;bake(j,OUT,'gear',2048,True,uv=False);bpy.data.objects.remove(j)
    for o in objs: o.location=(0,0,0)
    export(objs,f'{OUT}/gear.glb')
if __name__=='__main__':
    os.makedirs(OUT,exist_ok=True)
    for n in sys.argv[1:]: reset();globals()[n]()

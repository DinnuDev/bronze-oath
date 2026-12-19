"""Architecture and props (modelled here) + Poly Haven CC0 photoscans, optimised for the web."""
import sys,os,json;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from kit import *
from PIL import Image,ImageDraw
OUT=os.environ.get('OUT','/home/claude/bronze-oath/public/models');SRC=os.environ.get('POLYHAVEN','/home/claude/src_assets');rs=np.random.RandomState(11)
os.makedirs(OUT,exist_ok=True)
def block(c,s,mat='marble',res=.35,r=.03,chip=.06,f=2.2,rot=None,amp=.006,seed=0):
    """weathered ashlar block: rounded, chipped edges"""
    h=np.asarray(s,float)/2;V=[];F=[]
    for ax in range(3):
        u,v=(ax+1)%3,(ax+2)%3;nu=max(2,int(np.ceil(s[u]/res))+2);nv=max(2,int(np.ceil(s[v]/res))+2)
        gu=np.concatenate([[-h[u]],np.linspace(-h[u]+r*1.5,h[u]-r*1.5,nu-1),[h[u]]]);gv=np.concatenate([[-h[v]],np.linspace(-h[v]+r*1.5,h[v]-r*1.5,nv-1),[h[v]]])
        for sg in(-1,1):
            o=len(V)
            for a in gu:
                for b in gv: p=np.zeros(3);p[ax]=sg*h[ax];p[u]=a;p[v]=b;V.append(p)
            m=len(gv)
            for i in range(len(gu)-1):
                for j in range(m-1): q=(o+i*m+j,o+(i+1)*m+j,o+(i+1)*m+j+1,o+i*m+j+1);F.append(q if sg>0 else q[::-1])
    V=np.array(V);k,inv=np.unique(np.round(V,5),axis=0,return_inverse=True);V=k;inv=inv.ravel();F=[tuple(inv[i] for i in q) for q in F]
    q=np.clip(V,-(h-r),h-r);n=V-q;n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9);edge=(np.abs(V)>h-r*1.01).sum(1)
    P=V+np.asarray(c)+seed;V=q+n*r;cn=np.clip(vnoise(P,f)*1.4-.15,0,1)*(edge>=2);V=V-np.sign(V)*(np.abs(V)>h-r*1.6)*(cn*chip)[:,None]+n*(amp*vnoise(P,5))[:,None]
    if rot is not None: V=V@euler(*rot).T
    return Part(V+np.asarray(c,float),F,mat=mat)
def weather(p,amp=.01,f=3,chip=0):
    N=normals(p.V,p.F);p.V=p.V+N*(amp*fbm(p.V,f,3)-chip*np.clip(vnoise(p.V,f*.6)-.45,0,1)*2)[:,None];return p
def column(broken=0,seed=0,r=.55,H=6.9):
    """Doric: stylobate plinth, fluted drums with entasis, echinus and abacus"""
    S=60;o=[];cap=.62;h=H-cap-.12;ys=[];y=0;D=[0,1.55,3.1,4.6,h]
    for a,b in zip(D,D[1:]): ys+=[a+.002,a+.03]+list(np.linspace(a+.4,b-.4,2))+[b-.03,b-.002]
    ph=seed*1.7;fl=lambda k:-.055*np.abs(np.cos(10*(2*np.pi*k/S)))**.8
    V=[];top=broken*h if broken else h
    if broken: ys=[q for q in ys if q<top-.1]+list(np.linspace(top-.06,top,3))
    for y in ys:
        ent=1-.16*(y/h)+.022*np.sin(np.pi*y/h);gr=.965 if min(abs(y-d) for d in D[1:-1])<.004 else 1
        for k in range(S):
            a=2*np.pi*k/S;p=np.array([np.sin(a)*r,y,np.cos(a)*r]);c=np.clip(vnoise(p*[1,1,1]+ph*7,2.4)-.38,0,1)*.16+np.clip(vnoise(p+ph*9,7)-.5,0,1)*.06
            rr=r*(ent*gr*(1+fl(k+.5)*(1-np.clip(c*6,0,1)))-c);yy=y
            if broken and y>top-.3: yy=y+(.55*vnoise(np.array([np.sin(a)*1.1+ph,0,np.cos(a)*1.1]),1.3)+.12*vnoise(np.array([np.sin(a)*4+ph,0,np.cos(a)*4]),1.3))*sstep(top-.3,top,y)
            V.append([np.sin(a)*rr,.12+yy,np.cos(a)*rr])
    n=len(ys);F=[(i*S+k,i*S+(k+1)%S,(i+1)*S+(k+1)%S,(i+1)*S+k) for i in range(n-1) for k in range(S)]
    if broken:
        V=np.array(V);c0=len(V);ring_=V[-S:];inner=[]
        for t in(.6,.25): q=ring_.mean(0)+(ring_-ring_.mean(0))*t;q[:,1]+=.16*vnoise(q+ph,3)-.06;inner.append(q)
        V=np.vstack([V]+inner+[ring_.mean(0)[None]-[0,.08,0]]);b=(n-1)*S
        for x in(0,1): F+=[((b+x*S)+k,(b+x*S)+(k+1)%S,(b+(x+1)*S)+(k+1)%S,(b+(x+1)*S)+k) for k in range(S)]
        F+=[(b+2*S+k,b+2*S+(k+1)%S,c0+2*S) for k in range(S)]
    o.append(Part(np.array(V),F,mat='marble'));o.append(block((0,.06,0),(r*2.75,.12,r*2.75),r=.02,chip=.07,seed=seed))
    if not broken:
        y=.12+h;rt=r*(1-.16);pr=[(rt*.97,0),(rt*1.0,.02),(rt*.97,.035),(rt*1.0,.05),(rt*.98,.065),(rt*1.16,.14),(rt*1.36,.24),(rt*1.46,.31),(rt*1.45,.345),(rt*1.2,.35)];e=lathe([(a,b+y) for a,b in pr],40,'marble');o.append(weather(e,.004,6));o.append(block((0,y+.35+.135,0),(rt*3.05,.27,rt*3.05),r=.018,chip=.09,seed=seed+3))
    return o
def drum(seed):
    q=column(0,seed)[0];V=q.V;F=[f for f in q.F if max(V[i][1] for i in f)<1.665];V,F,_=compact(V,F);p=Part(V,F,mat='marble');S=80
    V=p.V-[0,.12+.775,0]
    for y,fl in((V[:,1].min(),0),(V[:,1].max(),1)):
        idx=[i for i in range(len(V)) if abs(V[i,1]-y)<1e-5];idx.sort(key=lambda i:np.arctan2(V[i,0],V[i,2]));c=len(V);V=np.vstack([V,[[0,y+(-.04 if fl else .04),0]]]);F+=[(a,b,c) if fl else (b,a,c) for a,b in zip(idx,idx[1:]+idx[:1])]
    p.V,p.F=V,F;return [weather(p,.012,2.2,.05)]
def entab(L,depth=1.25,both=True,mat='marble',trig=1.17,s=1.0,seed=0):
    """architrave + triglyph frieze + cornice along Z, bottom at y=0"""
    o=[];n=max(1,int(round(L/2.35)))
    for i in range(n): o.append(block((0,.29*s,(i+.5)*L/n-L/2),(depth,.58*s,L/n-.012),r=.018,chip=.09,seed=seed+i))
    o.append(box((0,.615*s,0),(depth+.09,.07*s,L),mat,bevel=.012));o.append(block((0,.94*s,0),(depth-.07,.58*s,L),r=.015,chip=.03,res=.6,seed=seed));k=int(L/trig)
    for sd in((-1,1) if both else (1,)):
        for i in range(k):
            z=(i+.5)*L/k-L/2
            for q in(-1,0,1): o.append(box((sd*(depth/2-.01),.94*s,z+q*.145*s),(.10,.56*s,.105*s),mat,bevel=.022,seg=1))
            o.append(box((sd*(depth/2+.005),1.205*s,z),(.12,.06*s,.45*s),mat,bevel=.008,seg=1))
            for q in np.linspace(-.17,.17,5): o.append(xf(lathe([(0,-.022),(.02,-.02),(.016,.02)],7,mat),(sd*(depth/2+.03),.565*s,z+q*s)))
            if i<k-1 and (i*7+seed)%3==0: o.append(xf(lathe([(0,.035),(.06,.03),(.085,.012),(.14,.018),(.17,.0)],20,mat,axis='x'),(sd*(depth/2-.035),.93*s,z+L/k/2),s=(sd,1,1)))
    for i in range(n): o.append(block((0,1.31*s,(i+.5)*L/n-L/2),(depth+.62,.16*s,L/n-.01),r=.02,chip=.10,seed=seed+i*3))
    o.append(block((0,1.45*s,0),(depth+.74,.12*s,L),r=.03,chip=.08,res=.5,seed=seed+9));return o
def facade():
    o=[]
    for i in range(3):
        W=34-i*1.5;D=8-i*.75;z=-249+i*.4;nb=13
        for k in range(nb): o.append(block(((k+.5)*W/nb-W/2,.25+i*.5,z),(W/nb-.012,.5,D),r=.025,chip=.08,res=2.4,seed=k+i*20))
    e=entab(32,2.3,True,trig=2.0,s=1.35,seed=2);R=euler(0,np.pi/2,0)
    for q in e: xf(q,(0,0,0),R);q.V+=[0,12.4,-248]
    o+=e;y0=12.4+2.04
    o.append(prism([(-16.6,0),(16.6,0),(0,4.35)],1.7,'marble',.03));o[-1].V+=[0,y0,-248.1]
    for sx in(-1,1):
        L=np.hypot(17.2,4.5);a=np.arctan2(4.5,17.2);nb=7
        for k in range(nb): t=(k+.5)/nb;o.append(block((sx*17.2*(1-t),y0+.18+4.5*t,-248.0),(L/nb-.02,.42,2.7),rot=(0,0,-sx*a),r=.03,chip=.12,res=.5,seed=k+60))
        o.append(xf(lathe([(0,1.5),(.1,1.3),(.5,.75),(.42,.3),(.25,.12),(.45,0)],14,'gold'),(sx*17.1,y0+.35,-247.6)))
    o.append(xf(lathe([(0,2.5),(.12,2.2),(.75,1.25),(.6,.5),(.3,.2),(.6,0)],16,'gold'),(0,y0+4.75,-247.6)))
    sun=[(np.sin(a)*(1.75 if i%2 else 1.12),np.cos(a)*(1.75 if i%2 else 1.12)) for i,a in enumerate(np.linspace(0,2*np.pi,32,endpoint=False))];o.append(prism(sun,.28,'gold',.02));o[-1].V+=[0,y0+1.75,-247.15];o.append(xf(lathe([(0,.35),(.5,.3),(.85,.12),(.95,0)],30,'bronze',axis='z'),(0,y0+1.75,-247.05)))
    for sx in(-1,1):   # serpents coiling along the tympanum
        t=np.linspace(0,1,60);P=np.stack([sx*(2.6+t*10.5),y0+.62+(1-t)*1.15*np.abs(np.sin(t*16))*.8+.1,-247.15+.07*np.cos(t*16)],1);o.append(tube(P,.26*(1-t)**.6+.04,None,'marble',9))
        o.append(xf(lathe([(0,.28),(.2,.2),(.26,0),(.2,-.2),(0,-.28)],12,'marble'),P[0]+[-sx*.2,.1,.05],s=(1.5,.9,1)))
    # cella wall with a great doorway
    for r_ in range(12):
        y=1.5+.45+r_*.9;off=(r_%2)*1.1
        for k in range(16):
            x=-16.5+off+k*2.2
            if x>16.5: continue
            if abs(x)<2.75 and y<9.4: continue
            o.append(block((x,y,-251.6),(2.18,.88,.9),'stoneB',r=.03,chip=.06,res=3,seed=k+r_*16))
    for sx in(-1,1): o.append(block((sx*2.0,5.4,-251.2),(.8,7.8,1.2),r=.04,chip=.08,res=.6))
    o.append(block((0,9.75,-251.2),(5.6,1.0,1.4),r=.04,chip=.08,res=.6));o.append(box((0,5.2,-251.9),(3.3,7.4,.3),'bronzeDoor',bevel=.02))
    for sx in(-1,1):
        for i in range(4): o.append(box((sx*.82,2.5+i*1.75,-251.72),(1.15,1.4,.12),'bronzeDoor',bevel=.05));o.append(xf(lathe([(0,.14),(.12,.10),(.2,0)],16,'gold',axis='z'),(sx*.82,2.5+i*1.75,-251.66)))
    # roof slopes
    for sx in(-1,1):
        for i in range(34): a=np.arctan2(4.5,17.2);t=(i+.5)/34;o.append(xf(box((0,0,0),(.50,.10,5.4),'roof',bevel=.03),(sx*17.2*(1-t),y0+.48+4.5*t,-251.2),(0,0,-sx*(a+.10))))
    return o
def ringblocks(r0,r1,y,h,n,mat='marble',seed=0):
    o=[]
    for i in range(n):
        a0,a1=2*np.pi*i/n+.004,2*np.pi*(i+1)/n-.004;m=5;V=[]
        for j in range(m):
            a=a0+(a1-a0)*j/(m-1)
            for r,yy in((r0,y),(r1,y),(r1+.0,y+h-.03),(r1-.03,y+h),(r0,y+h)): c=.05*np.clip(vnoise(np.array([a*3+seed,yy*3,r]),1.7)-.2,0,1)*(r>r0);V.append([np.sin(a)*(r-c),yy,np.cos(a)*(r-c)])
        F=[(j*5+k,(j+1)*5+k,(j+1)*5+(k+1)%5,j*5+(k+1)%5) for j in range(m-1) for k in range(5)]+[(4,3,2,1,0),tuple((m-1)*5+k for k in range(5))];p=Part(V,F,mat=mat);p.smooth=False;o.append(p)
    return o
def tholos():
    o=[]
    for i,(r,h) in enumerate(((4.5,.28),(4.2,.27),(3.9,.25))): o+=ringblocks(.0 if i==2 else 2.5,r,[0,.28,.55][i],h,18,seed=i*7)
    y=.8+4.83;o+=ringblocks(2.95,3.75,y,.42,14,seed=3);o+=ringblocks(3.0,3.68,y+.42,.40,14,seed=4);o+=ringblocks(2.8,4.1,y+.82,.18,14,seed=5)
    for i in range(24): a=2*np.pi*i/24;o.append(xf(box((0,0,0),(.26,.38,.09),'marble',bevel=.02),(np.sin(a)*3.7,y+.62,np.cos(a)*3.7),(0,a,0)))
    n=30
    for i in range(n):   # tiled conical roof, with a collapsed bite
        if 17<=i<=22: continue
        a0=2*np.pi*i/n;pts=np.array([[np.sin(a0)*r,yy,np.cos(a0)*r] for r,yy in((4.25,y+1.02),(2.8,y+1.62),(1.3,y+2.22),(.25,y+2.62))]);o.append(tube(pts,[.10,.09,.07,.04],None,'roof',7))
        a1=2*np.pi*(i+1)/n;V=[]
        for r,yy in((4.2,y+.98),(2.8,y+1.56),(1.3,y+2.17),(.2,y+2.6)):
            for a in(a0,a1): V.append([np.sin(a)*r,yy,np.cos(a)*r])
        V=np.array(V);m=8;F=[(0,1,3,2),(2,3,5,4),(4,5,7,6)];o.append(Part(np.vstack([V,V-[0,.1,0]]),F+[tuple(x+m for x in f[::-1]) for f in F]+[(1,0,8,9)],mat='roof'));o[-1].smooth=False
    o.append(xf(lathe([(0,1.0),(.08,.9),(.32,.5),(.25,.2),(.14,.08),(.3,0)],16,'gold'),(0,y+2.6,0)))
    o.append(xf(lathe([(.55,0),(.55,.1),(.38,.18),(.34,.85),(.5,.95),(.52,1.05),(0,1.06)],24,'marble'),(0,.8,0)));return o
def ship(sail=True):
    o=[];nz,ng=44,13;Z_=np.linspace(-8.5,8.5,nz)
    bw=lambda z:2.05*np.clip(1-np.abs(z/8.7)**2.8,0,1)**.75+.05;kl=lambda z:-1.15+1.5*np.clip((np.abs(z)-5)/3.6,0,1)**2;gw=lambda z:.95+.95*np.clip((np.abs(z)-3)/5.6,0,1)**2
    def sec(z,g,off=0):
        a=g*np.pi/2;b=bw(z);k,t=kl(z),gw(z);x=b*np.sin(a)**.72;y=k+(t-k)*(1-np.cos(a)**.85);return np.array([x,y,z])
    for sx in(-1,1):
        V=[];F=[]
        for i,z in enumerate(Z_):
            for j in range(ng*2):   # clinker strakes: two rows per plank, stepped outwards
                g=(j//2+(j%2))/ng;p=sec(z,g);d=np.array([.8,-.35,0])*(.035 if j%2==0 else .0);V.append((p+d)*[sx,1,1])
        m=ng*2
        for i in range(nz-1):
            for j in range(m-1): q=(i*m+j,i*m+j+1,(i+1)*m+j+1,(i+1)*m+j);F.append(q if sx>0 else q[::-1])
        V=np.array(V);n=len(V);o.append(Part(np.vstack([V,V*[.955,1,1]+[0,.04,0]]),F+[tuple(i+n for i in f[::-1]) for f in F],mat='wood'));o[-1].smooth=False
        P=np.array([sec(z,1.)*[sx,1,1] for z in Z_]);o.append(tube(P+[0,.03,0],.085,None,'woodDark',7));o.append(tube(np.array([sec(z,.72)*[sx*1.03,1,1] for z in Z_]),.07,None,'woodDark',6))
        for i in range(10):
            z=-5+i*1.1;b=sec(z,.86)*[sx,1,1];e=b+np.array([sx*3.1,-1.75+.1*(i%3),.5-.1*i%.4]);o.append(tube(np.array([b-[sx*.5,-.25,0],b,(b+e)/2,e]),.035,None,'woodDark',6));bl=prism([(-.06,0),(-.11,.5),(-.09,.95),(0,1.02),(.09,.95),(.11,.5),(.06,0)],.03,'woodDark',.008);d=(e-b)/np.linalg.norm(e-b);x=np.array([0,0,1.]);R=np.stack([x,d,np.cross(x,d)],1);o.append(xf(bl,e-d*.2,R))
        for i in range(8): z=-4.6+i*1.25;p=sec(z,1.)*[sx,1,1];q=lathe([(0,.13),(.06,.125),(.09,.07),(.28,.045),(.38,.0)],22,'shieldRed' if i%2 else 'bronze',axis='x');o.append(xf(q,p+[sx*.10,.10,0],s=(sx,1,1)))
        o.append(xf(lathe([(0,.03),(.10,.03),(.11,0)],16,'black',axis='x'),sec(6.6,.82)*[sx*1.12,1,1],(0,-sx*.45,0),s=(sx,1,1)));o.append(xf(lathe([(0,.02),(.22,.02),(.24,0)],20,'white',axis='x'),sec(6.6,.82)*[sx*1.10,1,1],(0,-sx*.45,0),s=(sx,.75,1)))
    for i in range(22): z=-7.0+i*.62;b=bw(z)*.86;o.append(xf(box((0,0,0),(b*2,.06,.56),'wood',bevel=.01),(0,.02+.75*max(0,(abs(z)-4.4)/4.2)**2,z),(0,0,rs.uniform(-.01,.01))))
    t=np.linspace(0,1,14);o.append(tube(np.stack([0*t,gw(8.5)-.3+3.0*t-.2*t*t,8.4+.75*np.sin(t*2.6)-1.1*t*t],1),.19*(1-t*.55),None,'woodDark',8));o.append(tube(np.stack([0*t,gw(8.5)-.3+3.6*np.sin(t*1.9),-8.4-.5*np.sin(t*2.2)+2.3*t*t],1),.18*(1-t*.5),None,'woodDark',8))
    for k in(-.16,.16): o.append(tube(np.stack([k*t*2.2,gw(8.5)-.3+3.3*np.sin(t*1.9),-8.4-.4*np.sin(t*2.2)+2.0*t*t],1),.10*(1-t*.6),None,'woodDark',6))
    ram=tube(np.array([[0,-.55,7.2],[0,-.55,8.4],[0,-.5,9.4],[0,-.45,9.9]]),[.26,.30,.24,.10],None,'bronze',12);o.append(ram)
    for k in(-1,0,1): o.append(box((0,-.5+k*.17,9.55),(.62,.06,.62),'bronze',bevel=.02))
    ms=np.array([[0,-.5,.4],[0,3,.4],[0,8.4,.4]]);o.append(tube(ms,[.17,.15,.10],None,'woodDark',10));o.append(tube(np.array([[-3.6,7.5,.55],[-1.5,7.72,.6],[1.5,7.72,.6],[3.6,7.5,.55]]),[.06,.09,.09,.06],None,'woodDark',8))
    if sail:
        V=[];F=[];nx,ny=26,20
        for j in range(ny):
            for i in range(nx):
                u=2*i/(nx-1)-1;v=j/(ny-1);bel=(1-u*u)*np.sin(np.pi*min(1,v*.95+.05))**.8*1.35;V.append([u*(3.35+.15*v),7.45-.2*abs(u)**2-v*4.6+.35*abs(u)**2*v,.68+bel+.05*np.sin(u*22)*v])
        for j in range(ny-1):
            for i in range(nx-1):
                if vnoise(np.array([i*.31,j*.35,2.]),1)>.30 and j>ny*.45: continue
                F.append((j*nx+i,(j+1)*nx+i,(j+1)*nx+i+1,j*nx+i+1))
        o.append(Part(V,F,mat='sail'))
        for sx in(-1,1):
            o.append(tube(np.array([[sx*3.3,2.95,.8],[sx*2.3,1.4,-1.8]]),.02,None,'rope',5));o.append(tube(np.array([[0,8.2,.4],[sx*1.95,1.0,-1.6]]),.022,None,'rope',5));o.append(tube(np.array([[0,8.2,.4],[sx*1.95,1.0,2.4]]),.022,None,'rope',5))
    o.append(tube(np.array([[0,8.3,.4],[0,2.6,8.2]]),.022,None,'rope',5));o.append(tube(np.array([[0,8.3,.4],[0,3.0,-8.0]]),.022,None,'rope',5));return o
def wall(L,H,seed=0,ruin=.0,d=.8,mat='stoneB'):
    o=[];rows=int(round(H/.55));
    for r_ in range(rows):
        x=-L/2-(.55 if r_%2 else 0);k=0
        while x<L/2-.1:
            w=rs.uniform(.9,1.5);x1=min(L/2,x+w);x0=max(-L/2,x);x+=w;k+=1
            if x1-x0<.2: continue
            hl=H*(1-ruin*(.5+.6*vnoise(np.array([x0*.5+seed*3,0,0.]),1.0)))
            if (r_+1)*.55>hl+.01: continue
            o.append(block(((x0+x1)/2,(r_+.5)*.55,rs.uniform(-.02,.02)),(x1-x0-.01,.54,d),mat,r=.035,chip=.10,res=.6,seed=seed+r_*9+k))
    return o
def amphora():
    pr=[(.0,0),(.105,0),(.115,.025),(.085,.05),(.12,.12),(.20,.28),(.262,.46),(.275,.58),(.245,.70),(.165,.79),(.10,.845),(.085,.90),(.088,.99),(.135,1.03),(.142,1.06),(.12,1.07),(.085,1.03),(.07,.9)]
    from scipy.interpolate import PchipInterpolator as PI
    t=np.linspace(0,1,len(pr));q=np.linspace(0,1,46);R=PI(t,[a for a,_ in pr])(q);Y=PI(t,[b for _,b in pr])(q);b=lathe(list(zip(R.clip(.001),Y)),36,'pot');o=[b]
    for sx in(-1,1): a=np.linspace(0,1,12);o.append(tube(np.stack([sx*(.09+.135*np.sin(a*np.pi)**.8+.10*a),.98-.26*a+.05*np.sin(a*np.pi),0*a],1),.021,None,'potH',8,flat=.7))
    return o
def brazier():
    o=[lathe([(0,1.02),(.22,1.03),(.40,1.12),(.50,1.27),(.545,1.36),(.56,1.36),(.555,1.33),(.52,1.24),(.43,1.09),(.25,.99),(0,.97)][::-1],36,'bronze'),xf(tube(np.array([[np.sin(a)*.55,1.36,np.cos(a)*.55] for a in np.linspace(0,2*np.pi,36,endpoint=False)]),.024,None,'bronze',7,True))]
    for k in range(3):
        a=k*2*np.pi/3;d=np.array([np.sin(a),0,np.cos(a)]);P=np.array([d*.36+[0,1.09,0],d*.46+[0,.92,0],d*.33+[0,.6,0],d*.30+[0,.3,0],d*.42+[0,.08,0],d*.52+[0,.03,0]]);t=np.linspace(0,5,22);P=np.stack([np.interp(t,range(6),P[:,i]) for i in range(3)],1);P[1:-1]=(P[:-2]+P[2:]+2*P[1:-1])/4;o.append(tube(P,np.interp(t,[0,2,5],[.045,.028,.05]),None,'bronze',8))
        o.append(xf(march(lambda Q:smin(ell(Q,(0,.02,0),(.06,.07,.055)),ell(Q,(0,-.01,.05),(.032,.03,.04)),.02),(-.09,-.09,-.09),(.09,.11,.12),.012,220,'bronze'),d*.50+[0,1.18,0],(0,a,0)))
    o.append(tube(np.array([[np.sin(a)*.31,.45,np.cos(a)*.31] for a in np.linspace(0,2*np.pi,24,endpoint=False)]),.016,None,'bronze',6,True))
    for i in range(26): a,r=rs.uniform(0,6.28),rs.uniform(0,.40)**1;o.append(xf(block((0,0,0),(.16,.11,.13),'coal',r=.03,chip=.03,res=.2,seed=i),(np.sin(a)*r,1.2+.07*(1-r/.42)+rs.uniform(0,.05),np.cos(a)*r),(rs.uniform(0,3),rs.uniform(0,3),0)))
    return o
def stele():
    o=[block((0,.12,0),(1.25,.24,.7),r=.03,chip=.08,res=.2),block((0,1.28,0),(.92,2.1,.28),r=.025,chip=.10,res=.14,amp=.008),prism([(-.58,0),(.58,0),(.58,.08),(0,.44),(-.58,.08)],.36,'marble',.02)];o[-1].V+=[0,2.3,0]
    for sx in(-1,1): o.append(xf(lathe([(0,.16),(.06,.14),(.09,.05),(.05,0)],10,'marble'),(sx*.54,2.38,0)))
    o.append(xf(lathe([(0,.03),(.05,.028),(.07,.01),(.10,.015),(.12,0)],20,'gold',axis='z'),(0,2.46,.18)))
    for r_ in range(9):
        x=-.34
        while x<.33: w=rs.uniform(.03,.06);o.append(box((x+w/2,2.02-r_*.145,.142),(w*.8,.075*rs.uniform(.6,1),.012),'glyph'));o[-1].smooth=False;x+=w+.025
    return o
def chest():
    b=[];l=[]
    for k in range(4): b.append(box((0,.08+k*.145,.33),(1.1,.135,.05),'wood',bevel=.012));b.append(box((0,.08+k*.145,-.33),(1.1,.135,.05),'wood',bevel=.012))
    for sx in(-1,1):
        for k in range(4): b.append(box((sx*.53,.08+k*.145,0),(.05,.135,.62),'wood',bevel=.012))
        b.append(box((sx*.40,.3,.0),(.09,.62,.74),'bronze',bevel=.012));b.append(tube(np.array([[sx*.56,.42,-.14],[sx*.64,.36,-.10],[sx*.66,.33,0],[sx*.64,.36,.10],[sx*.56,.42,.14]]),.018,None,'iron',7))
    b.append(box((0,.02,0),(1.06,.04,.64),'wood'))
    for i in range(60): b.append(xf(lathe([(0,.008),(.045,.008),(.05,0),(0,-.004)],10,'gold'),(rs.uniform(-.46,.46),.46+rs.uniform(0,.07),rs.uniform(-.26,.26)),(rs.uniform(-.8,.8),0,rs.uniform(-.8,.8))))
    for k in range(9): a=np.pi*(k+.5)/9;l.append(xf(box((0,0,0),(1.1,.11,.045),'wood',bevel=.01),(0,np.sin(a)*.30,.35-np.cos(a)*.33),(-(np.pi/2-a)+np.pi/2*0+ (0),0,0)))
    for k,q in enumerate(l): pass
    for x in(-.40,.40): P=np.array([[x,np.sin(a)*.325,.35-np.cos(a)*.355] for a in np.linspace(0,np.pi,14)]);l.append(tube(P,.045,None,'bronze',4,flat=.35))
    l.append(box((0,.0,.72),(.2,.2,.05),'gold',bevel=.02));return b,l
def tent():
    o=[];nx,ny=15,10
    for sx in(-1,1):
        V=[];F=[]
        for j in range(ny):
            for i in range(nx): t=j/(ny-1);z=(i/(nx-1)-.5)*4.2;V.append([sx*(.04+2.05*t**1.12),2.45-2.42*t-.16*np.sin(np.pi*i/(nx-1)*3)**2*(1-t)*.6-.10*np.sin(t*np.pi),z*(1+.07*t)])
        for j in range(ny-1):
            for i in range(nx-1): q=(j*nx+i,(j+1)*nx+i,(j+1)*nx+i+1,j*nx+i+1);F.append(q if sx<0 else q[::-1])
        V=np.array(V);n=len(V);N=normals(V,F);o.append(Part(np.vstack([V,V-N*.03]),F+[tuple(k+n for k in f[::-1]) for f in F],mat='hide'))
    for z in(-2.0,2.0):
        for sx in(-1,1): o.append(tube(np.array([[sx*-.25,2.85,z],[0,2.45,z],[sx*1.9,.0,z*1.05]]),.045,None,'woodDark',7))
    o.append(tube(np.array([[0,2.47,-2.3],[0,2.47,2.3]]),.05,None,'woodDark',7));return o
def stakes():
    o=[]
    for i in range(9): x=(i-4)*.42+rs.uniform(-.06,.06);a=rs.uniform(.75,1.0);L=rs.uniform(2.0,2.5);d=np.array([rs.uniform(-.1,.1),np.cos(a),np.sin(a)]);o.append(tube(np.array([[x,-.1,-.5],np.array([x,-.1,-.5])+d*L*.85,np.array([x,-.1,-.5])+d*L]),[.085,.075,.006],None,'woodDark',8))
    o.append(tube(np.array([[-2,.62,.10],[2,.66,.12]]),.08,None,'woodDark',8));return o
def weaponrack():
    o=[]
    for sx in(-1,1): o.append(tube(np.array([[sx*.9,0,-.25],[sx*.9,1.35,0]]),.04,None,'woodDark',7));o.append(tube(np.array([[sx*.9,0,.25],[sx*.9,1.35,0]]),.04,None,'woodDark',7))
    o.append(tube(np.array([[-1.05,1.3,0],[1.05,1.3,0]]),.04,None,'woodDark',7))
    for i in range(5): x=-.7+i*.35;a=np.array([x,0,.42]);b=np.array([x+.03,2.25,-.18]);o.append(tube(np.array([a,b]),.018,None,'woodDark',6));d=(b-a)/np.linalg.norm(b-a);o.append(tube(np.array([b,b+d*.08,b+d*.15,b+d*.32]),[.018,.045,.04,.001],None,'iron',6,flat=.35))
    return o
def banner():
    o=[tube(np.array([[0,0,0],[0,4.7,0]]),[.05,.035],None,'woodDark',8),tube(np.array([[-.1,4.35,0],[1.5,4.35,0]]),.03,None,'woodDark',7),xf(lathe([(0,.34),(.05,.2),(.09,.08),(.04,0)],10,'bronze'),(0,4.7,0))];V=[];F=[]
    for j in range(16):
        for i in range(10): u,v=i/9,j/15;V.append([.12+1.25*u,4.33-2.5*v+(-.35*abs(u-.5)*2*(v>.9)),.05*np.sin(u*9+v*4)*v])
    F=[(j*10+i,(j+1)*10+i,(j+1)*10+i+1,j*10+i+1) for j in range(15) for i in range(9)];return o,[Part(V,F,mat='banner')]
def altar():
    o=[];[o.extend(ringblocks(0,r,y,h,14,seed=s)) for r,y,h,s in((3.6,0,.2,1),(3.3,.2,.2,2))]
    o+=[block((0,.55,0),(2.5,.3,1.7),r=.03,chip=.06,res=.25),block((0,1.05,0),(2.0,.75,1.25),r=.02,chip=.05,res=.25),block((0,1.53,0),(2.4,.22,1.6),r=.03,chip=.06,res=.25)]
    for sx in(-1,1): a=np.linspace(0,9,40);o.append(tube(np.stack([sx*(.93-.0*a)+np.cos(a)*.15*(1-a/10)*sx,1.73+np.sin(a)*.15*(1-a/10),0*a+.62],1),.035,None,'marble',6))
    o.append(xf(lathe([(0,.03),(.2,.028),(.28,.01),(.30,0)],28,'gold',axis='z'),(0,1.05,.63)));return o
def block_pile(seed):
    return [xf(block((0,0,0),(rs.uniform(.7,1.4),rs.uniform(.45,.7),rs.uniform(.6,1.0)),'marble',r=.04,chip=.16,res=.25,seed=seed*7+i),(rs.uniform(-.9,.9),.28+.5*(i>2),rs.uniform(-.7,.7)),(rs.uniform(-.15,.15)+(i>2)*.4,rs.uniform(0,3),rs.uniform(-.15,.15))) for i in range(4)]
def env_object(name,parts,uvs=.25):
    used=[];V=[];F=[];M=[];S=[];o=0
    for p in parts:
        if p.mat not in used: used.append(p.mat)
        V.append(p.V);F+=[tuple(int(i)+o for i in f) for f in p.F];M+=[used.index(p.mat)]*len(p.F);S+=[p.smooth]*len(p.F);o+=len(p.V)
    V=np.vstack(V);me=bpy.data.meshes.new(name);me.from_pydata(V.tolist(),[],F);ob=bpy.data.objects.new(name,me);bpy.context.scene.collection.objects.link(ob)
    for m in used: me.materials.append(bpy.data.materials.get(m) or bpy.data.materials.new(m))
    me.polygons.foreach_set('material_index',M);me.polygons.foreach_set('use_smooth',S);uv=me.uv_layers.new(name='UVMap').data
    potY=1.07
    for p in me.polygons:
        n=p.normal;ax=max(range(3),key=lambda k:abs(n[k]));mt=used[p.material_index]
        for li in p.loop_indices:
            v=me.vertices[me.loops[li].vertex_index].co
            if mt=='pot':
                a=math.atan2(v.x,v.z)/(2*math.pi)+.5;ca=math.atan2(p.center.x,p.center.z)/(2*math.pi)+.5
                if a-ca>.5: a-=1
                if ca-a>.5: a+=1
                uv[li].uv=(a*2,v.y/potY)
            elif mt in('sail','banner'): uv[li].uv=((v.x+3.4)/6.8,(v.y-2.8)/4.8) if mt=='sail' else ((v.x-.12)/1.25,(v.y-1.8)/2.55)
            else: u,w=((v.z,v.y),(v.x,v.z),(v.x,v.y))[ax];uv[li].uv=(u*uvs,w*uvs)
    for e in me.edges: pass
    me.validate();return ob
def vertex_ao(obs,dist=1.2,samples=24):
    s=bpy.context.scene;s.cycles.samples=samples;s.render.bake.target='VERTEX_COLORS';s.world.light_settings.distance=dist
    for ob in obs:
        for o in obs: o.hide_render=o is not ob
        me=ob.data;a=me.color_attributes.new('AO','BYTE_COLOR','POINT');me.color_attributes.active_color=a;bpy.ops.object.select_all(action='DESELECT');ob.select_set(True);bpy.context.view_layer.objects.active=ob
        for m in me.materials: m.use_nodes=True
        bpy.ops.object.bake(type='AO')
    for o in obs: o.hide_render=False
def exportenv(objs,path):
    slots(objs,path.replace('.glb','.json'))
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path,use_selection=True,export_yup=False,export_animations=False,export_materials='PLACEHOLDER',export_vertex_color='ACTIVE',export_all_vertex_colors=True,export_morph=False)
def slots(obs,path):
    """placeholder materials lose their names in glTF: keep slot names (in primitive order) beside the file"""
    json.dump({o.name:[m.name.split('.')[0] for i,m in enumerate(o.data.materials) if any(p.material_index==i for p in o.data.polygons)] for o in obs},open(path,'w'))
def split_norm(ob,ang=42):
    bpy.context.view_layer.objects.active=ob;bpy.ops.object.select_all(action='DESELECT');ob.select_set(True);bpy.ops.object.shade_smooth_by_angle(angle=math.radians(ang))
def architecture():
    O={'colA':column(0,0),'colB':column(0,1),'colC':column(.36,2),'colD':column(.62,3),'drumA':drum(4),'entab':entab(7.0),'facade':facade(),'tholos':tholos(),'ship':ship(),'wallA':wall(10,4.2,1,.35),'wallB':wall(6,2.6,2,.6),'crackwall':wall(12.2,4.4,3,0,1.0),'amphora':amphora(),'brazier':brazier(),'stele':stele(),'tent':tent(),'stakes':stakes(),'rack':weaponrack(),'altar':altar(),'pile':block_pile(1),'ped':[block((0,.15,0),(3.7,.3,3.7),r=.04,chip=.1,res=.3),block((0,.85,0),(3.1,1.1,3.1),r=.04,chip=.1,res=.3),block((0,1.5,0),(3.5,.22,3.5),r=.04,chip=.1,res=.3)],'rockped':[block((0,.65,0),(2.5,1.3,2.5),'basalt',r=.08,chip=.22,res=.18,f=1.6,amp=.04)]}
    O['chest'],O['chestLid']=chest();O['pole'],O['flag']=banner();T=0;obs=[]
    for n,p in O.items(): k=sum(q.tri() for q in p);T+=k;print(f'{n}:{k}',end=' ',flush=True);ob=env_object(n,p);split_norm(ob);obs.append(ob)
    print('total',T,flush=True)
    if os.environ.get('PV'): return obs
    vertex_ao(obs);exportenv(obs,f'{OUT}/arch.glb')
    for ob in obs:      # phone version of the same pieces
        n=sum(len(p.vertices)-2 for p in ob.data.polygons);r=.22 if n>30000 else .30 if n>2500 else .5 if n>900 else 1
        if r==1: continue
        bpy.ops.object.select_all(action='DESELECT');ob.select_set(True);bpy.context.view_layer.objects.active=ob;m=ob.modifiers.new('lo','DECIMATE');m.ratio=r;bpy.ops.object.modifier_apply(modifier='lo')
    print('lo total',sum(len(p.vertices)-2 for o in obs for p in o.data.polygons));exportenv(obs,f'{OUT}/arch_lo.glb')
# ---- scans -----------------------------------------------------------------
def scan(dirn,name,tris,out,cap=1024):
    """decimate a photoscan, keep its UVs, pack its 1k maps"""
    d=[x for x in __import__('glob').glob(f'{SRC}/polyhaven-models*/{dirn}/1k') if os.path.isdir(x)][0]
    bpy.ops.import_scene.gltf(filepath=f'{d}/{dirn}_1k.gltf');o=[x for x in bpy.context.selected_objects if x.type=='MESH'];bpy.context.view_layer.objects.active=o[0]
    if len(o)>1: bpy.ops.object.join()
    o=bpy.context.view_layer.objects.active;bpy.ops.object.transform_apply(location=True,rotation=True,scale=True);n=sum(len(p.vertices)-2 for p in o.data.polygons)
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.remove_doubles(threshold=.0004);bpy.ops.object.mode_set(mode='OBJECT')
    m=o.modifiers.new('d','DECIMATE');m.ratio=tris/n;bpy.ops.object.modifier_apply(modifier='d');o.name=name;o.data.name=name;o.data.materials.clear();o.data.materials.append(bpy.data.materials.new(name));bpy.ops.object.shade_smooth()
    co=np.array([v.co[:] for v in o.data.vertices]);co=co[:,[0,2,1]]*[1,1,-1]   # blender z-up -> y-up
    o.data.vertices.foreach_set('co',co.ravel());c=(co.min(0)+co.max(0))/2;c[1]=co[:,1].min();co-=c;o.data.vertices.foreach_set('co',co.ravel());o.data.update();o.matrix_world.identity()
    from PIL import ImageEnhance as IE;gr=lambda im,k:IE.Brightness(IE.Color(im).enhance(.52)).enhance(1.22) if k=='diff' else im   # the desert scans are redder than this coast
    for k,kk in(('diff','col'),('nor_gl','nor'),('arm','orm')): gr(Image.open(f'{d}/textures/{dirn}_{k}_1k.jpg').convert('RGB').resize((cap,cap),Image.LANCZOS),k).save(f'{OUT}/{name}_{kk}.webp',quality=84 if kk!='nor' else 88)
    print(name,n,'->',len(o.data.polygons),np.ptp(co,0).round(1),flush=True);return o
def scans():
    L=[scan('namaqualand_boulder_02','rockA',1900,OUT,768),scan('namaqualand_boulder_03','rockB',1700,OUT,768),scan('namaqualand_boulder_04','rockC',1700,OUT,768),scan('namaqualand_cliff_02','cliffA',9000,OUT),scan('namaqualand_cliff_01','cliffB',5000,OUT)]
    import copy
    for o,t,sfx in((L[0],420,'_lo'),(L[1],420,'_lo'),(L[2],420,'_lo'),(L[3],3800,'_lo'),(L[4],2400,'_lo'),(L[0],800,'_mid'),(L[1],800,'_mid'),(L[2],800,'_mid')):   # distance / pebble versions share the same maps
        q=o.copy();q.data=o.data.copy();q.name=o.name+sfx;q.data.name=q.name;bpy.context.scene.collection.objects.link(q);bpy.context.view_layer.objects.active=q;m=q.modifiers.new('d','DECIMATE');m.ratio=t/len(o.data.polygons);bpy.ops.object.select_all(action='DESELECT');q.select_set(True);bpy.ops.object.modifier_apply(modifier='d');L.append(q)
    exportenv(L,f'{OUT}/rocks.glb')
def tree():
    d=f'{SRC}/polyhaven-models-nature-2/island_tree_01/1k';bpy.ops.import_scene.gltf(filepath=f'{d}/island_tree_01_1k.gltf');o=[x for x in bpy.context.selected_objects if x.type=='MESH'][0];bpy.context.view_layer.objects.active=o
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.separate(type='MATERIAL');bpy.ops.object.mode_set(mode='OBJECT');P={x.data.materials[0].name:x for x in bpy.context.scene.objects if x.type=='MESH'};print(P.keys())
    lf=P['island_tree_01_leaves'];co=np.empty(len(lf.data.vertices)*3,np.float32);lf.data.vertices.foreach_get('co',co);co=co.reshape(-1,3)[:,[0,2,1]]*[1,1,-1];objs=[]
    for k,t in(('island_tree_01',2000),('island_tree_01_branches',2000)):
        x=P[k];bpy.ops.object.select_all(action='DESELECT');x.select_set(True);bpy.context.view_layer.objects.active=x
        if 'branches' in k:   # keep only the thicker limbs
            import bmesh as B;bm=B.new();bm.from_mesh(x.data);seen=set();kill=[]
            for v in bm.verts:
                if v in seen: continue
                st=[v];seen.add(v);cp=[v]
                while st:
                    q=st.pop()
                    for e in q.link_edges:
                        w=e.other_vert(q)
                        if w not in seen: seen.add(w);st.append(w);cp.append(w)
                if len(cp)<400: kill+=cp
            print('kill',len(kill),'of',len(bm.verts));
            if len(kill)<len(bm.verts)*.98: B.ops.delete(bm,geom=kill,context='VERTS')
            bm.to_mesh(x.data);bm.free()
        n=sum(len(p.vertices)-2 for p in x.data.polygons);m=x.modifiers.new('d','DECIMATE');m.ratio=min(1,t/max(n,1));bpy.ops.object.modifier_apply(modifier='d');objs.append(x);c=np.array([v.co[:] for v in x.data.vertices])[:,[0,2,1]]*[1,1,-1];x.data.vertices.foreach_set('co',c.ravel());x.matrix_world.identity();x.name='trunk' if t and 'branches' not in k else 'limbs';x.data.materials.clear();x.data.materials.append(bpy.data.materials.new('bark'))
    # leaf sprays: cards placed on real leaf positions
    idx=rs.choice(len(co),1700,replace=False);ctr=co.mean(0);V=[];F=[];UV=[];NN=[]
    for q in co[idx]:
        d_=q-ctr;d_/=np.linalg.norm(d_)+1e-6;n=d_+rs.normal(size=3)*.55;n/=np.linalg.norm(n);u=np.cross(n,rs.normal(size=3));u/=np.linalg.norm(u);v=np.cross(n,u);s=rs.uniform(.17,.30);o0=len(V)
        for a,b in((-1,-1),(1,-1),(1,1),(-1,1)): V.append(q+(u*a+v*b)*s+n*(.05 if a*b>0 else -.05));NN.append(d_*.8+np.array([0,.5,0]))
        F.append((o0,o0+1,o0+2,o0+3));cx,cy=rs.randint(2)*.5,rs.randint(2)*.5;UV+=[(cx,cy),(cx+.5,cy),(cx+.5,cy+.5),(cx,cy+.5)]
    me=bpy.data.meshes.new('leaves');me.from_pydata([tuple(map(float,x)) for x in V],[],F);ob=bpy.data.objects.new('leaves',me);bpy.context.scene.collection.objects.link(ob);l=me.uv_layers.new(name='UVMap').data
    for i,x in enumerate(UV): l[i].uv=x
    me.materials.append(bpy.data.materials.new('leaf'));NN=np.array(NN);NN/=np.linalg.norm(NN,axis=1,keepdims=True);me.normals_split_custom_set_from_vertices([tuple(x) for x in NN]);objs.append(ob);exportenv(objs,f'{OUT}/tree.glb')
    for k,kk in(('diff','col'),('nor_gl','nor')): Image.open(f'{d}/textures/island_tree_01_{k}_1k.jpg').convert('RGB').resize((512,512)).save(f'{OUT}/bark_{kk}.webp',quality=84)
    # olive spray atlas with alpha, painted leaf by leaf
    import cv2;S=2048;A=np.zeros((S,S,4),np.float32)
    for cx in(0,1):
        for cy in(0,1):
            o_=np.array([cx*S/2+S/4,cy*S/2+S/4])
            for b in range(7):
                a=rs.uniform(0,6.28);p=o_.copy()-np.array([np.cos(a),np.sin(a)])*60;dirn=a
                for k in range(26):
                    q=p+np.array([np.cos(dirn),np.sin(dirn)])*16;cv2.line(A,tuple(map(int,p)),tuple(map(int,q)),(.12,.09,.06,1),5,cv2.LINE_AA);p=q;dirn+=rs.normal()*.07
                    for sd in(-1,1):
                        an=dirn+sd*rs.uniform(.5,1.1);L=rs.uniform(46,88);w=L*.15;t=np.linspace(0,1,14);bend=rs.uniform(-.25,.25);cxy=p+np.stack([np.cos(an+bend*t)*L*t,np.sin(an+bend*t)*L*t],1);nrm=np.array([-np.sin(an),np.cos(an)]);ww=w*np.sin(np.pi*t**.8)[:,None]
                        if np.abs(cxy-o_).max()>S/4-12: continue
                        g=rs.uniform(.75,1.15);col=np.array([.205,.245,.115] if rs.rand()<.62 else [.36,.40,.30])*g;poly=np.vstack([cxy+nrm*ww,(cxy-nrm*ww)[::-1]]);cv2.fillPoly(A,[np.int32(poly*8)],(*col.tolist(),1),cv2.LINE_AA,3);cv2.polylines(A,[np.int32(cxy*8)],False,(*(col*1.35).tolist(),1),2,cv2.LINE_AA,3)
    sm=cv2.resize(A,(1024,1024),interpolation=cv2.INTER_AREA);al=sm[...,3:4];rgb=sm[...,:3]/np.maximum(al,.02);bl=cv2.blur(sm[...,:3],(31,31))/np.maximum(cv2.blur(sm[...,3],(31,31))[...,None],.02);rgb=np.where(al>.05,rgb,bl);rgb=np.clip(rgb,0,1)**(1/2.2);Image.fromarray((np.dstack([rgb,al]).clip(0,1)*255).astype(np.uint8)).save(f'{OUT}/leaf.webp',quality=86)
def textures():
    """tiling surface sets, 1k -> webp"""
    g=__import__('glob').glob
    T={'sand':('coast_sand_01',1024),'cliff':('marble_cliff_06',1024),'grass':('withered_grass',1024),'basalt':('dark_rock_02',1024),'ash':('burned_ground_01',1024),'paving':('rock_tile_floor',1024),'stoneB':('medieval_blocks_05',768),'marble':('marble_rock_02',1024),'wood':('brown_planks_03',768),'cloth':('caban',512),'damp':('damp_beach_sand',768)}
    for n,(s,r) in T.items():
        d=g(f'{SRC}/polyhaven-textures*/{s}/1k')[0];q=lambda k:Image.open(f'{d}/{s}_{k}_1k.jpg').convert('RGB').resize((r,r),Image.LANCZOS)
        q('diff').save(f'{OUT}/t_{n}_col.webp',quality=82,method=6);q('nor_gl').save(f'{OUT}/t_{n}_nor.webp',quality=86,method=6)
        try: a=q('arm')
        except Exception: a=Image.merge('RGB',[Image.open(f'{d}/{s}_{k}_1k.jpg').convert('L').resize((r,r)) for k in('ao','rough')]+[Image.new('L',(r,r))])
        a.save(f'{OUT}/t_{n}_orm.webp',quality=80,method=6)
    import cv2;S=2;W,H=1024*S,512*S;im=np.full((H,W,3),(176,92,48),np.uint8);k=(26,18,15);Y=lambda v:int((1-v)*H)   # black-figure pottery
    def band(a,b): im[Y(b):Y(a)]=k
    band(0,.11);band(.86,1);band(.70,.715);band(.60,.612);band(.335,.35);band(.255,.268)
    for i in range(32): x=i*W//32;cv2.fillPoly(im,[np.array([[x,Y(.11)],[x+W//32,Y(.11)],[x+W//64,Y(.245)]])],k,cv2.LINE_AA)
    n=24;c=W//n;h=Y(.61)-Y(.70);y0=Y(.70)
    for i in range(n): x=i*c;p=np.array([[0,.95],[0,.08],[.82,.08],[.82,.72],[.36,.72],[.36,.42],[.56,.42]])*[c,h]+[x,y0];cv2.polylines(im,[np.int32(p)],False,k,7*S//2,cv2.LINE_AA);cv2.line(im,(x,int(y0+.95*h)),(x+c,int(y0+.95*h)),k,7*S//2)
    for i in range(48): x=int((i+.5)*W/48);cv2.ellipse(im,(x,Y(.78)),(W//130,int(.055*H)),0,0,360,k,-1,cv2.LINE_AA)
    for i in range(6):      # running hoplites
        x=(i+.5)*W/6;u=H*.0023;P=lambda a,b:(int(x+a*u),int(Y(.36)-b*u));L=lambda pts,w:cv2.polylines(im,[np.array([P(*q) for q in pts])],False,k,int(w*u),cv2.LINE_AA)
        L([(0,52),(6,30)],15);L([(0,32),(22,20),(18,0),(26,0)],8);L([(4,32),(-14,18),(-32,14),(-34,6)],8);L([(0,62),(-18,66),(-26,74)],6);cv2.circle(im,P(8,74),int(8*u),k,-1,cv2.LINE_AA);cv2.ellipse(im,P(2,84),(int(17*u),int(8*u)),-25,180,360,k,int(5*u),cv2.LINE_AA);cv2.circle(im,P(20,50),int(19*u),k,-1,cv2.LINE_AA);cv2.circle(im,P(20,50),int(14*u),(176,92,48),int(1.6*u),cv2.LINE_AA);cv2.circle(im,P(20,50),int(6*u),(120,24,16),-1,cv2.LINE_AA);L([(-46,80),(44,70)],2.6)
    nz=cv2.resize((np.random.RandomState(1).rand(64,128,1)*36-18).astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC);im=np.clip(im+nz[...,None],0,255).astype(np.uint8);Image.fromarray(im).resize((1024,512),Image.LANCZOS).save(f'{OUT}/t_pot.webp',quality=88)
    S=1024;im=np.full((S,S,3),(40,34,32),np.float32);yy,xx=np.mgrid[0:S,0:S]/S;st=(np.sin(xx*2*np.pi*5)>.15)[...,None];im=np.where(st,np.array([96,20,16.]),im);im=im.astype(np.uint8).copy();ce=(512,470);cv2.circle(im,ce,230,(196,168,120),-1,cv2.LINE_AA);cv2.circle(im,ce,205,(60,14,12),-1,cv2.LINE_AA);cv2.ellipse(im,ce,(165,92),0,0,360,(205,178,128),-1,cv2.LINE_AA);cv2.circle(im,ce,74,(150,30,18),-1,cv2.LINE_AA);cv2.ellipse(im,ce,(20,66),0,0,360,(20,10,8),-1,cv2.LINE_AA)
    r=np.random.RandomState(2);no=sum(cv2.resize(r.rand(2**(i+3),2**(i+3)).astype(np.float32),(S,S),interpolation=cv2.INTER_CUBIC)*.5**i for i in range(5))/1.94;im=np.clip(im*(.45+.85*no[...,None]),0,255).astype(np.uint8);Image.fromarray(im).resize((512,512),Image.LANCZOS).save(f'{OUT}/t_sail.webp',quality=85)
if __name__=='__main__':
    for n in sys.argv[1:]:
        reset();r=globals()[n]()
        if os.environ.get('PV') and r:
            C={'marble':(.75,.68,.57),'stoneB':(.5,.4,.28),'wood':(.22,.12,.06),'woodDark':(.1,.055,.03),'gold':(.9,.6,.2),'bronze':(.55,.32,.12),'sail':(.2,.04,.03),'pot':(.5,.2,.08),'roof':(.45,.16,.08)};M={}
            for o in r:
                for i,m in enumerate(o.data.materials):
                    k=m.name
                    if k not in M: M[k]=material('x'+k,C.get(k,(.15,.12,.1)))
                    o.data.materials[i]=M[k]
            D={o.name:o for o in r};sh=lambda ns,cam,look,f,lens=35:(([setattr(o,'hide_render',o.name not in ns) for o in r]),preview([D[n] for n in ns],f,cams=[cam],w=1100,h=620,look=look,lens=lens,samples=12))
            D['facade'].location=(0,0,248);sh(['facade'],(9,6,34),(0,8,0),'/tmp/e1.png',30)
            D['ship'].location=(0,0,0);sh(['ship'],(14,5,12),(0,2.4,0),'/tmp/e2.png',30)
            x=0
            for k,nm in enumerate(['colA','colC','colD','drumA','tholos','wallA','tent','rack','stakes']): D[nm].location=(-13+[0,2,4,6,11,0,6,10,14][k],0,0 if k<5 else 8)
            sh(['colA','colC','colD','drumA','tholos','wallA','tent','rack','stakes'],(2,6,24),(1,2.5,0),'/tmp/e3.png',32)
            for k,nm in enumerate(['amphora','brazier','stele','chest','altar','pile','pole','flag','rockped']): D[nm].location=([0,1.4,3,4.6,8,12,-1.6,-1.6,15.2][k]-6,0,0)
            D['entab'].location=(0,0,-6);sh(['amphora','brazier','stele','chest','altar','pile','pole','flag','entab','rockped'],(2,3,11.5),(1,1.4,0),'/tmp/e4.png',30)

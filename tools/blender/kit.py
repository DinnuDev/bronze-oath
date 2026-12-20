"""Modelling + baking helpers on top of bpy. Everything is authored Y-up in metres."""
import bpy,bmesh,os,math,numpy as np
from mathutils import Vector
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
from mhbody import JOINTS,PARENT
NJ=len(JOINTS);JI={j:i for i,j in enumerate(JOINTS)}
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.device='CPU';s.render.threads_mode='AUTO'
    s.world=bpy.data.worlds.new('w');s.cycles.use_denoising=False
def sstep(a,b,x): t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
class Part:
    """V (n,3), F list of index tuples, W (n,NJ) weights, mat name"""
    def __init__(s,V,F,W=None,mat='skin',smooth=True,joint=None):
        s.V=np.asarray(V,float);s.F=[tuple(int(i) for i in f) for f in F];s.mat=mat;s.smooth=smooth
        if joint is not None: W=np.zeros((len(s.V),NJ));W[:,JI[joint]]=1
        s.W=W
    def weight_from(s,body,idx=None,k=4):
        V=body['V'] if idx is None else body['V'][idx];W=body['W'] if idx is None else body['W'][idx]
        d,i=cKDTree(V).query(s.V,k=k);w=1/(d+1e-4);w/=w.sum(1,keepdims=True);s.W=(W[i]*w[...,None]).sum(1);return s
    def tri(s): return sum(len(f)-2 for f in s.F)
def normals(V,F):
    N=np.zeros_like(V)
    for f in F:
        for k in range(1,len(f)-1):
            a,b,c=V[f[0]],V[f[k]],V[f[k+1]];n=np.cross(b-a,c-a)
            for i in(f[0],f[k],f[k+1]): N[i]+=n
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
def compact(V,F,*ex):
    u=sorted({i for f in F for i in f});m={o:i for i,o in enumerate(u)};return (V[u],[tuple(m[i] for i in f) for f in F],u)+tuple(e[u] for e in ex)
def neigh(n,F):
    N=[set() for _ in range(n)];E={}
    for f in F:
        for a,b in zip(f,f[1:]+f[:1]): N[a].add(b);N[b].add(a);e=(min(a,b),max(a,b));E[e]=E.get(e,0)+1
    return N,[e for e,c in E.items() if c==1]
def smooth_mesh(V,F,it,lam=.5,pin=True):
    N,B=neigh(len(V),F);bs={i for e in B for i in e};BN={i:[] for i in bs}
    for a,b in B: BN[a].append(b);BN[b].append(a)
    L=[sorted(x) for x in N];V=V.copy()
    for _ in range(it):
        A=np.array([V[l].mean(0) if l else V[i] for i,l in enumerate(L)])
        for i in bs: A[i]=V[BN[i]].mean(0) if pin and BN[i] else V[i]
        V+=(A-V)*lam
    return V
def cut(V,F,W,f):
    """keep region f>0 with the border snapped onto f=0"""
    V=V.copy();fv=f(V);K=[q for q in F if any(fv[i]>0 for i in q)];N,_=neigh(len(V),K);snap={}
    for i in range(len(V)):
        if fv[i]<=0 and N[i]:
            ps=[j for j in N[i] if fv[j]>0]
            if ps:
                t=[fv[j]/(fv[j]-fv[i]) for j in ps];snap[i]=np.mean([V[j]+(V[i]-V[j])*x for j,x in zip(ps,t)],0)
    K=[q for q in K if all(fv[i]>0 or i in snap for i in q)]
    for i,p in snap.items(): V[i]=p
    V,K,u=compact(V,K);return V,K,W[u]
def subdiv(V,F,W):
    V=list(V);W=list(W);E={};R=[]
    def mid(a,b):
        k=(min(a,b),max(a,b))
        if k not in E: E[k]=len(V);V.append((V[a]+V[b])/2);W.append((W[a]+W[b])/2)
        return E[k]
    for f in F:
        c=len(V);V.append(np.mean([V[i] for i in f],0));W.append(np.mean([W[i] for i in f],0));m=[mid(a,b) for a,b in zip(f,f[1:]+f[:1])]
        for i,a in enumerate(f): R.append((a,m[i],c,m[i-1]))
    return np.array(V),R,np.array(W)
def shell(body,f,offset=.01,smooth=3,thick=.005,mat='bronze',rim=.005,rimmat=None,noise=None,joint=None,sub=0):
    """armour plate: region of the body, offset outwards, with thickness and rolled rim"""
    BV,BF,BW=body['V'],body['bodyF'],body['W']
    for _ in range(sub):
        fv=f(BV);BV,BF,u=compact(BV,[q for q in BF if max(fv[i] for i in q)>-.03]);BV,BF,BW=subdiv(BV,BF,BW[u])
    V,F,W=cut(BV,BF,BW,f)
    if not F: raise RuntimeError('empty shell')
    V=smooth_mesh(V,F,smooth);N=normals(V,F);V=V+N*offset
    if noise is not None: V=V+N*noise(V)[:,None]
    n=len(V);_,B=neigh(n,F);VV=np.vstack([V,V-N*thick]);FF=list(F)+([] if rim else [tuple(i+n for i in q[::-1]) for q in F])
    dirE=set((a,b) for q in F for a,b in zip(q,q[1:]+q[:1]))
    for a,b in B:
        if (a,b) not in dirE: a,b=b,a
        FF.append((b,a,a+n,b+n))
    WW=np.vstack([W,W])
    if joint: WW=np.zeros_like(WW);WW[:,JI[joint]]=1
    out=[Part(VV,FF,WW,mat)]
    if rim:
        for loop in loops(B):
            P=V[loop];w=W[loop] if not joint else np.eye(NJ)[[JI[joint]]*len(loop)]
            closed=True
            for _ in range(3): P=(np.roll(P,1,0)+np.roll(P,-1,0)+2*P)/4
            out.append(tube(P,rim,w,rimmat or mat,closed=closed))
    return out
def loops(B):
    adj={}
    for a,b in B: adj.setdefault(a,[]).append(b);adj.setdefault(b,[]).append(a)
    seen=set();R=[]
    for s in adj:
        if s in seen: continue
        l=[s];seen.add(s);c=s
        while True:
            n=[x for x in adj[c] if x not in seen]
            if not n: break
            c=n[0];seen.add(c);l.append(c)
        if len(l)>6: R.append(l)
    return R
def tube(P,r,W=None,mat='bronze',seg=6,closed=False,joint=None,flat=1.0,caps=True):
    P=np.asarray(P,float);n=len(P);r=np.broadcast_to(r,(n,))
    T=np.roll(P,-1,0)-np.roll(P,1,0) if closed else np.gradient(P,axis=0);T/=np.maximum(np.linalg.norm(T,axis=1,keepdims=True),1e-9)
    u=np.cross(T[0],[0.31,.91,.27]);u/=np.linalg.norm(u);U=[]
    for t in T: u=u-t*(u@t);u/=np.linalg.norm(u);U.append(u)
    U=np.array(U);Bn=np.cross(T,U);V=[]
    for k in range(seg): a=2*np.pi*k/seg;V.append(P+(U*np.cos(a)+Bn*np.sin(a)*flat)*r[:,None])
    V=np.stack(V,1).reshape(-1,3);F=[]
    for i in range(n if closed else n-1):
        j=(i+1)%n
        for k in range(seg): q=(k+1)%seg;F.append((i*seg+k,i*seg+q,j*seg+q,j*seg+k))
    if not closed and caps: F+=[tuple(range(seg))[::-1],tuple((n-1)*seg+k for k in range(seg))]
    WW=None if W is None else np.repeat(W,seg,0)
    return Part(V,F,WW,mat,joint=joint)
def lathe(prof,seg=32,mat='bronze',joint=None,axis='y',squash=1,flute=None):
    """prof [(r,y)...]"""
    V=[];F=[];n=len(prof)
    for i,(r,y) in enumerate(prof):
        for k in range(seg):
            a=2*np.pi*k/seg;rr=r*(1 if flute is None else flute(a,i));V.append((np.sin(a)*rr,y,np.cos(a)*rr*squash))
    for i in range(n-1):
        for k in range(seg): q=(k+1)%seg;F.append((i*seg+k,i*seg+q,(i+1)*seg+q,(i+1)*seg+k))
    V=np.array(V)
    if prof[0][1]>prof[-1][1]: F=[f[::-1] for f in F]
    if axis=='x': V=V[:,[1,2,0]]
    if axis=='z': V=V[:,[2,0,1]]
    return Part(V,F,mat=mat,joint=joint)
def box(c,s,mat='stone',joint=None,bevel=.0,seg=2,rot=None):
    bm=bmesh.new();bmesh.ops.create_cube(bm,size=1);bmesh.ops.scale(bm,vec=s,verts=bm.verts)
    if bevel: bmesh.ops.bevel(bm,geom=bm.edges[:]+bm.verts[:],offset=bevel,segments=seg,profile=.7,affect='EDGES')
    V=np.array([v.co[:] for v in bm.verts]);F=[tuple(v.index for v in f.verts) for f in bm.faces];bm.free()
    if rot is not None: V=V@euler(*rot).T
    return Part(V+np.asarray(c,float),F,mat=mat,joint=joint,smooth=False if not bevel else True)
def euler(x,y,z):
    cx,sx,cy,sy,cz,sz=np.cos(x),np.sin(x),np.cos(y),np.sin(y),np.cos(z),np.sin(z)
    return np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]])@np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]])@np.array([[cz,-sz,0],[sz,cz,0],[0,0,1]])
def xf(p,t=(0,0,0),r=None,s=1):
    p.V=p.V*np.asarray(s,float)
    if r is not None: p.V=p.V@(np.asarray(r) if np.ndim(r)==2 else euler(*r)).T
    p.V=p.V+np.asarray(t,float)
    if np.ndim(s) and np.prod(s)<0: p.F=[f[::-1] for f in p.F]
    return p
def prism(poly,depth,mat='bronze',bevel=.002,joint=None,seg=2):
    """extruded outline in XY, centred on Z"""
    bm=bmesh.new();vs=[bm.verts.new((x,y,-depth/2)) for x,y in poly];f=bm.faces.new(vs)
    r=bmesh.ops.extrude_face_region(bm,geom=[f]);bmesh.ops.translate(bm,vec=(0,0,depth),verts=[v for v in r['geom'] if isinstance(v,bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    if bevel: bmesh.ops.bevel(bm,geom=[e for e in bm.edges],offset=bevel,segments=seg,profile=.6,affect='EDGES',clamp_overlap=True)
    bm.verts.index_update();V=np.array([v.co[:] for v in bm.verts]);F=[tuple(v.index for v in q.verts) for q in bm.faces];bm.free()
    return Part(V,F,mat=mat,joint=joint)
# ---- SDF sculpting -------------------------------------------------------
def smin(a,b,k):
    h=np.clip(.5+.5*(b-a)/k,0,1);return b+(a-b)*h-k*h*(1-h)
def smax(a,b,k): return -smin(-a,-b,k)
def ell(P,c,r):
    r=np.asarray(r,float);q=(P-np.asarray(c,float))/r;k=np.linalg.norm(q,axis=-1);k2=np.linalg.norm(q/r,axis=-1);return k*(k-1)/np.maximum(k2,1e-9)
def cap(P,a,b,ra,rb=None):
    a=np.asarray(a,float);b=np.asarray(b,float);rb=ra if rb is None else rb;d=b-a;h=np.clip(((P-a)@d)/(d@d),0,1);return np.linalg.norm(P-a-h[...,None]*d,axis=-1)-(ra+(rb-ra)*h)
def sbox(P,c,h,r=0):
    q=np.abs(P-np.asarray(c,float))-np.asarray(h,float)+r;return np.linalg.norm(np.maximum(q,0),axis=-1)+np.minimum(q.max(-1),0)-r
def march(f,lo,hi,step,tris=None,mat='bronze',joint=None,smooth=1):
    from skimage.measure import marching_cubes
    lo=np.asarray(lo,float);hi=np.asarray(hi,float);ax=[np.arange(lo[i],hi[i]+step,step) for i in range(3)]
    P=np.stack(np.meshgrid(*ax,indexing='ij'),-1);d=np.empty(P.shape[:3])
    for i in range(P.shape[0]): d[i]=f(P[i])
    V,F,_,_=marching_cubes(d,0,spacing=(step,)*3);V=V+lo;F=F[:,::-1]
    p=Part(V,F,mat=mat,joint=joint)
    if smooth: p.V=smooth_mesh(p.V,p.F,smooth)
    return decimate(p,tris) if tris else p
def decimate(p,tris):
    me=bpy.data.meshes.new('d');me.from_pydata(p.V.tolist(),[],p.F);o=bpy.data.objects.new('d',me);bpy.context.scene.collection.objects.link(o)
    m=o.modifiers.new('d','DECIMATE');m.ratio=min(1,tris/max(1,p.tri()));dg=bpy.context.evaluated_depsgraph_get();e=o.evaluated_get(dg).to_mesh()
    V=np.array([v.co[:] for v in e.vertices]);F=[tuple(q.vertices) for q in e.polygons];bpy.data.objects.remove(o);bpy.data.meshes.remove(me)
    j=None
    q=Part(V,F,mat=p.mat)
    if p.W is not None: q.W=p.W[cKDTree(p.V).query(V)[1]]
    return q
# ---- noise ---------------------------------------------------------------
_rs=np.random.RandomState(3);_G=_rs.rand(64,64,64)
def vnoise(P,f=1.0):
    from scipy.ndimage import map_coordinates
    return map_coordinates(_G,(np.asarray(P)*f+100).reshape(-1,3).T,order=1,mode='grid-wrap').reshape(np.asarray(P).shape[:-1])*2-1
def fbm(P,f=1.0,o=4): return sum(vnoise(P,f*2**i)*.5**i for i in range(o))
# ---- scene objects -------------------------------------------------------
def to_object(name,parts,mats):
    V=[];F=[];M=[];W=[];S=[];o=0;used=[]
    for p in parts:
        if p.mat not in used: used.append(p.mat)
        V.append(p.V);F+=[tuple(i+o for i in f) for f in p.F];M+=[used.index(p.mat)]*len(p.F);S+=[p.smooth]*len(p.F)
        W.append(p.W if p.W is not None else np.zeros((len(p.V),NJ)));o+=len(p.V)
    V=np.vstack(V);W=np.vstack(W);me=bpy.data.meshes.new(name);me.from_pydata(V.tolist(),[],F);ob=bpy.data.objects.new(name,me);bpy.context.scene.collection.objects.link(ob)
    for m in used: me.materials.append(mats[m])
    me.polygons.foreach_set('material_index',M);me.polygons.foreach_set('use_smooth',S);me.validate()
    if W.any():
        for j in range(NJ): ob.vertex_groups.new(name=JOINTS[j])
        for i in range(len(V)):
            w=W[i];k=np.argsort(w)[-4:];t=w[k].sum()
            for q in k:
                if w[q]/t>.004: ob.vertex_groups[int(q)].add([i],float(w[q]/t),'REPLACE')
    return ob
def material(name,color,rough=.6,metal=0.,bump=None,color2=None,nscale=8,wear=None,wearw=.0,dirt=(.04,.03,.02),dirtw=.6,emit=None,bscale=30,bstr=.3,rough2=None,kind='noise',c3=None,c3scale=30,c3w=0.):
    """Procedural PBR with large-scale variation, edge wear (pointiness), AO dirt and micro bump. Outputs are rewired per bake pass."""
    m=bpy.data.materials.new(name);m.use_nodes=True;nt=m.node_tree;n=nt.nodes;L=nt.links;n.clear()
    tc=n.new('ShaderNodeTexCoord').outputs['Object']
    def N(scale,detail=5,rough=.6,typ='noise'):
        if typ=='vor': t=n.new('ShaderNodeTexVoronoi');t.feature='DISTANCE_TO_EDGE'
        else: t=n.new('ShaderNodeTexNoise');t.inputs['Detail'].default_value=detail;t.inputs['Roughness'].default_value=rough
        t.inputs['Scale'].default_value=scale;L.new(tc,t.inputs['Vector']);return t.outputs[0]
    def ramp(v,a,b):
        r=n.new('ShaderNodeMapRange');r.inputs['From Min'].default_value=a;r.inputs['From Max'].default_value=b;r.interpolation_type='SMOOTHSTEP';L.new(v,r.inputs[0]);return r.outputs[0]
    def mix(f,a,b):
        x=n.new('ShaderNodeMix');x.data_type='RGBA'
        if hasattr(f,'node'): L.new(f,x.inputs['Factor'])
        else: x.inputs['Factor'].default_value=f
        for s,v in((x.inputs[6],a),(x.inputs[7],b)):
            if hasattr(v,'node'): L.new(v,s)
            else: s.default_value=(*v,1)
        return x.outputs[2]
    def mul(a,b,op='MULTIPLY'):
        x=n.new('ShaderNodeMath');x.operation=op
        for s,v in zip(x.inputs,(a,b)):
            if hasattr(v,'node'): L.new(v,s)
            else: s.default_value=v
        x.use_clamp=True;return x.outputs[0]
    big=N(nscale);c=color
    if color2: c=mix(ramp(big,.35,.65),color,color2)
    if c3: c=mix(mul(ramp(N(c3scale,3),.52,.66),c3w),c,c3)
    if kind=='crack': c=mix(mul(ramp(N(bscale*.5,typ='vor'),.06,0),.7),c,tuple(x*.35 for x in color))
    pt=n.new('ShaderNodeNewGeometry').outputs['Pointiness'];w=None
    if wear: w=mul(ramp(pt,.505,.56),ramp(N(22,4),.35,.6));w=mul(w,wearw);c=mix(w,c,wear)
    cav=mul(ramp(pt,.5,.43),dirtw);ao=n.new('ShaderNodeAmbientOcclusion');ao.samples=6;ao.inputs['Distance'].default_value=.06
    d=mul(mul(ramp(ao.outputs['AO'],.75,.25),dirtw),cav,'MAXIMUM');c=mix(d,c,dirt)
    vr=mul(mul(ramp(N(nscale*2.3),.3,.7),.22),rough-.1,'ADD')
    if w is not None: vr=mul(vr,mul(w,.25),'SUBTRACT')
    vr=mul(vr,mul(d,.3),'ADD');mt=mul(metal,mul(1.,mul(d,.8),'SUBTRACT'))
    ao2=n.new('ShaderNodeAmbientOcclusion');ao2.samples=8;ao2.inputs['Distance'].default_value=.18
    rgb=n.new('ShaderNodeCombineColor')
    for s,v in zip(rgb.inputs,(ao2.outputs['AO'],vr,mt)): L.new(v,s)
    bs=n.new('ShaderNodeBsdfPrincipled');bp=n.new('ShaderNodeBump');bp.inputs['Strength'].default_value=bstr;bp.inputs['Distance'].default_value=.002
    h=N(bscale,6,.65) if kind!='crack' else mul(ramp(N(bscale*.5,typ='vor'),0,.12),mul(N(bscale*2),.4),'ADD')
    if kind=='weave':
        wv=n.new('ShaderNodeTexWave');wv.inputs['Scale'].default_value=90;wv.inputs['Distortion'].default_value=1;L.new(tc,wv.inputs['Vector']);h=mul(mul(wv.outputs[1],.5),mul(h,.5),'ADD')
    L.new(h,bp.inputs['Height']);L.new(bp.outputs[0],bs.inputs['Normal'])
    em={k:n.new('ShaderNodeEmission') for k in('col','orm','emi')};out=n.new('ShaderNodeOutputMaterial')
    L.new(c,em['col'].inputs[0]) if hasattr(c,'node') else setattr(em['col'].inputs[0],'default_value',(*c,1))
    L.new(rgb.outputs[0],em['orm'].inputs[0]);em['emi'].inputs[0].default_value=(*(emit or (0,0,0)),1)
    m['em']={k:v.name for k,v in em.items()};m['bs']=bs.name;m['out']=out.name
    return m
def save_img(img,path,q=88,size=None,srgb=False):
    from PIL import Image
    a=np.empty(img.size[0]*img.size[1]*4,np.float32);img.pixels.foreach_get(a);a=a.reshape(img.size[1],img.size[0],4)[::-1,:,:3]
    if srgb: a=np.where(a<=.0031308,a*12.92,1.055*np.maximum(a,1e-9)**(1/2.4)-.055)
    im=Image.fromarray((a.clip(0,1)*255+.5).astype(np.uint8))
    if size: im=im.resize((size,size),Image.LANCZOS)
    im.save(path,quality=q,method=6);return path
def bake(ob,out,name,size=1024,emit=False,uv=True,samples=6,margin=6,island=.002):
    """UV unwrap then bake base colour, ORM, normal (and emissive) to webp."""
    s=bpy.context.scene;bpy.ops.object.select_all(action='DESELECT');ob.select_set(True);bpy.context.view_layer.objects.active=ob
    if uv:
        while ob.data.uv_layers: ob.data.uv_layers.remove(ob.data.uv_layers[0])
        ob.data.uv_layers.new(name='UVMap');bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(62),island_margin=island,area_weight=.3);bpy.ops.object.mode_set(mode='OBJECT')
    s.cycles.samples=samples;s.render.bake.margin=margin;s.render.bake.use_clear=True
    P={}
    for k in ['col','orm','nor']+(['emi'] if emit else []):
        img=bpy.data.images.new(name+k,size,size,float_buffer=True);img.colorspace_settings.name='Non-Color'
        for m in ob.data.materials:
            nt=m.node_tree;o=nt.nodes[m['out']];src=nt.nodes[m['bs'] if k=='nor' else m['em'][k]];nt.links.new(src.outputs[0],o.inputs[0])
            t=nt.nodes.get('bk') or nt.nodes.new('ShaderNodeTexImage');t.name='bk';t.image=img;nt.nodes.active=t
        bpy.ops.object.bake(type='NORMAL' if k=='nor' else 'EMIT',**({'normal_space':'TANGENT'} if k=='nor' else {}))
        P[k]=save_img(img,f'{out}/{name}_{k}.webp',q=90 if k=='nor' else 74 if k=='orm' else 85,size=(size//2 if k=='emi' or (k=='orm' and size>1024) else 768 if k=='orm' else None),srgb=k in('col','emi'));bpy.data.images.remove(img)
    return P
def export(objs,path,arm=None):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True);o.data.materials.clear() if o.type=='MESH' else None
    if arm: arm.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path,use_selection=True,export_yup=False,export_animations=False,export_skins=bool(arm),export_materials='NONE',export_tangents=False,export_morph=False,export_vertex_color='NONE')
def armature(ob):
    a=bpy.data.armatures.new('rig');o=bpy.data.objects.new('rig',a);bpy.context.scene.collection.objects.link(o);bpy.context.view_layer.objects.active=o
    bpy.ops.object.mode_set(mode='EDIT')
    for i,j in enumerate(JOINTS): b=a.edit_bones.new(j);b.head=(i*.1,0,0);b.tail=(i*.1,0,.1)
    bpy.ops.object.mode_set(mode='OBJECT');m=ob.modifiers.new('a','ARMATURE');m.object=o;ob.parent=o;return o
def preview(obs,path,cams=((0,1,4.2),),w=700,h=900,look=(0,.95,0),lens=60,imgs=None,samples=24):
    """quick Cycles look-dev render with the procedural or baked materials"""
    s=bpy.context.scene
    from mathutils import Matrix
    for o in obs:
        for m in o.data.materials:
            nt=m.node_tree;bs=nt.nodes[m['bs']];L=nt.links
            e=nt.nodes[m['em']['col']];r=nt.nodes[m['em']['orm']];sp=nt.nodes.get('sp') or nt.nodes.new('ShaderNodeSeparateColor');sp.name='sp'
            if e.inputs[0].links: L.new(e.inputs[0].links[0].from_socket,bs.inputs['Base Color'])
            else: bs.inputs['Base Color'].default_value=e.inputs[0].default_value
            L.new(r.inputs[0].links[0].from_socket,sp.inputs[0]);L.new(sp.outputs[1],bs.inputs['Roughness']);L.new(sp.outputs[2],bs.inputs['Metallic'])
            ec=nt.nodes[m['em']['emi']].inputs[0].default_value;bs.inputs['Emission Color'].default_value=ec;bs.inputs['Emission Strength'].default_value=3 if max(ec[:3])>0 else 0
            L.new(bs.outputs[0],nt.nodes[m['out']].inputs[0])
    s.world.use_nodes=True;bg=s.world.node_tree.nodes.get('Background') or s.world.node_tree.nodes.new('ShaderNodeBackground');bg.inputs[0].default_value=(.45,.5,.62,1);bg.inputs[1].default_value=.7
    for d,e,c in(((2,3,3),5,(1,.85,.65)),((-3,2,-2),3,(.6,.75,1))):
        l=bpy.data.lights.new('s','SUN');l.energy=e;l.color=c;l.angle=.05;lo=bpy.data.objects.new('s',l);s.collection.objects.link(lo);lo.rotation_mode='QUATERNION';lo.rotation_quaternion=Vector(d).to_track_quat('Z','Y')
    s.render.resolution_x=w;s.render.resolution_y=h;s.cycles.samples=samples;s.cycles.use_denoising=True;s.view_settings.view_transform='AgX';ims=[]
    c=bpy.data.cameras.new('c');c.lens=lens;co=bpy.data.objects.new('c',c);s.collection.objects.link(co);s.camera=co
    for i,cm in enumerate(cams):
        p=Vector(cm);z=(p-Vector(look)).normalized();x=Vector((0,1,0)).cross(z).normalized();y=z.cross(x);M=Matrix((x,y,z)).transposed().to_4x4();M.translation=p;co.matrix_world=M
        s.render.filepath=f'/tmp/pv{i}.png';bpy.ops.render.render(write_still=True);ims.append(s.render.filepath)
    from PIL import Image
    A=[Image.open(f).convert('RGB') for f in ims];W=Image.new('RGB',(w*len(A),h));[W.paste(a,(i*w,0)) for i,a in enumerate(A)];W.save(path)

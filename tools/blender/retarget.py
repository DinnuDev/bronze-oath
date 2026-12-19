"""Retarget Quaternius Universal Animation Library (CC0) clips to the game's axis-aligned rig."""
import os,numpy as np
from glbio import GLB,qmul,qinv,qrot
from mhbody import JOINTS,PARENT
SRC=os.environ.get('UAL','/home/claude/src_assets/tilakverse-assets/quaternius')
MAP={'hips':'pelvis','spine':'spine_01','chest':'spine_02','upper':'spine_03','neck':'neck_01','head':'Head'}
for S,s in(('L','l'),('R','r')): MAP.update({'clav'+S:'clavicle_'+s,'shoulder'+S:'upperarm_'+s,'elbow'+S:'lowerarm_'+s,'hand'+S:'hand_'+s,'thigh'+S:'thigh_'+s,'knee'+S:'calf_'+s,'foot'+S:'foot_'+s,'toe'+S:'ball_'+s})
class Lib:
    def __init__(s):
        s.g=[GLB(f'{SRC}/universal-animation-library/Unreal-Godot/UAL1.glb'),GLB(f'{SRC}/universal-animation-library-2/Unreal-Godot/UAL2.glb')]
    def clip(s,name,fps=30):
        g=next(x for x in s.g if name in x.anims)
        T0,R0=g.rest();W0T,W0=g.world(T0,R0);t,T,R=g.sample(name,fps);WT,W=g.world(T,R)
        n=len(t);Q=np.zeros((n,len(JOINTS),4));WQ={}
        for k,j in enumerate(JOINTS):
            i=g.name[MAP[j]];WQ[j]=qmul(W[:,i],np.broadcast_to(qinv(W0[i]),(n,4)))
            Q[:,k]=WQ[j] if PARENT[j] is None else qmul(qinv(WQ[PARENT[j]]),WQ[j])
        for f in range(1,n):
            fl=(Q[f]*Q[f-1]).sum(-1)<0;Q[f][fl]*=-1
        i=g.name['pelvis'];hp=WT[:,i]-W0T[i]
        leg=W0T[g.name['thigh_l'],1]-W0T[g.name['foot_l'],1]
        return t,Q,hp/leg      # hip travel in leg lengths
def fk(off,Q,hp,leg):
    n=len(Q);P={};W={}
    for k,j in enumerate(JOINTS):
        p=PARENT[j]
        if p is None: W[j]=Q[:,k];P[j]=off[j]+hp*leg
        else: W[j]=qmul(W[p],Q[:,k]);P[j]=P[p]+qrot(W[p],np.broadcast_to(off[j],(n,3)))
    return P,W

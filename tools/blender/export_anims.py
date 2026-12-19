"""Bake the chosen clips to public/models/anims.bin (int16 quaternions @30fps) + anims.json."""
import sys,json,os,numpy as np
from retarget import Lib
from mhbody import JOINTS,PARENT
from retarget import fk
from glbio import qrot
OFF={'hips':[0,1,0],'spine':[0,.07,-.02],'chest':[0,.07,.01],'upper':[0,.06,-.01],'neck':[0,.36,.04],'head':[0,.1,.03],'clavL':[.02,.28,.05],'shoulderL':[.17,-.03,-.01],'elbowL':[.26,0,0],'handL':[.27,0,0],'thighL':[.11,-.03,0],'kneeL':[0,-.45,0],'footL':[0,-.46,0],'toeL':[0,-.05,.15]}
for k in list(OFF):
    if k[-1]=='L': OFF[k[:-1]+'R']=[-OFF[k][0],*OFF[k][1:]]
OFF={k:np.array(v,float) for k,v in OFF.items()}
C={ # game name: (source, start, end, loop)
'idle':('Sword_Idle',1),'idleCalm':('Idle_Loop',1),'guard':('Idle_Shield_Loop',1),'tired':('Idle_Tired_Loop',1),
'walkF':('Walk_Fwd_Loop',1),'walkB':('Walk_Bwd_Loop',1),'walkL':('Walk_L_Loop',1),'walkR':('Walk_R_Loop',1),
'jogF':('Jog_Fwd_Loop',1),'jogB':('Jog_Bwd_Loop',1),'jogL':('Jog_Left_Loop',1),'jogR':('Jog_Right_Loop',1),
'sprint':('Sprint_Shield_Loop',1),'run':('Sprint_Loop',1),
'roll':('Roll',0,0,1.2),'dodgeL':('Dodge_Left',0),'dodgeR':('Dodge_Right',0),
'jump':('Jump_Start',0,0,.6),'air':('Jump_Loop',1),'land':('Jump_Land',0,0,.9),
'regA':('Sword_Regular_A',0),'regAr':('Sword_Regular_A_Rec',0),'regB':('Sword_Regular_B',0),'regBr':('Sword_Regular_B_Rec',0),'regC':('Sword_Regular_C',0),
'ligA':('Sword_Light_A',0),'ligAr':('Sword_Light_A_Rec',0),'ligB':('Sword_Light_B',0),'ligBr':('Sword_Light_B_Rec',0),'ligC':('Sword_Light_C',0),'ligCr':('Sword_Light_C_Rec',0),'ligD':('Sword_Light_D',0),
'hvyA':('Sword_Heavy_A',0),'hvyAr':('Sword_Heavy_A_Rec',0),'hvyB':('Sword_Heavy_B',0),'hvyBr':('Sword_Heavy_B_Rec',0),'hvyC':('Sword_Heavy_C',0),'hvyCr':('Sword_Heavy_C_Rec',0),'hvyD':('Sword_Heavy_D',0),
'chop':('Sword_Attack',0),'pound':('Sword_GroundPound',0),'upper':('Sword_UpperCut',0),'dashCut':('Sword_Dash',0),
'bash':('Shield_Dash',0),'guardHit':('Idle_Shield_Break',0),
'hitA':('Hit_Stomach',0),'hitB':('Hit_Shoulder_L',0),'hitC':('Hit_Shoulder_R',0),'hitHead':('Hit_Head',0),'knock':('Hit_Knockback',0),'getup':('LayToIdle',0),
'deathA':('Death01',0),'deathB':('Death02',0),
'interact':('Interact',0),'draw':('Sword_Enter',0),'cheer':('Celebration',0,0,2.4),
'zIdle':('Zombie_Idle_Loop',1),'zRun':('Zombie_Run_Fwd_Loop',1),'zWalk':('Zombie_Walk_Fwd_Loop',1),'zWalkL':('Zombie_Walk_L_Loop',1),'zWalkR':('Zombie_Walk_R_Loop',1),'zWalkB':('Zombie_Walk_Bwd_Loop',1),'zScratch':('Zombie_Scratch',0),
'roar':('MonsterTransformation',0),'throw':('OverhandThrow',0),'walk':('Walk_Loop',1),
}
out=sys.argv[1];L=Lib();meta={'fps':30,'joints':JOINTS,'parent':[(-1 if PARENT[j] is None else JOINTS.index(PARENT[j])) for j in JOINTS],'clips':{}};buf=[];o=0
for n,c in C.items():
    t,Q,hp=L.clip(c[0])
    if len(c)>3: k=int(c[3]*30)+1;Q,hp=Q[:k],hp[:k]
    f=len(Q);a=np.concatenate([Q.reshape(f,-1),hp.clip(-1.99,1.99)/2],1);buf.append((a*32767).round().astype('<i2').tobytes())
    d=dict(o=o,n=f,loop=bool(c[1]))
    if c[1] and any(x in n for x in('walk','jog','sprint','run','Run','Walk')):   # stride speed (m/s, per metre of leg) and foot phase, for slide-free blending
        P,_=fk(OFF,Q,hp,.91);L_,R_=P['footL']-P['hips']*[1,0,1],P['footR']-P['hips']*[1,0,1];lo=np.where(L_[:,1]<R_[:,1],0,1);v=[]
        for i in range(f-1):
            if lo[i]==lo[i+1]: q=(L_,R_)[lo[i]];v.append(np.hypot(*(q[i+1]-q[i])[[0,2]])*30)
        ax=0 if n[-1] in'LR' and n[-2:]!='gL'*0 and n not in('run',) and n[-1]!='n' else 2;D=(L_-R_)[:-1];w=np.exp(-2j*np.pi*np.arange(f-1)/(f-1));c1=(D[:,ax]*w).sum();d['ph']=round(float((-np.angle(c1)/(2*np.pi))%1),3);d['spd']=round(float(np.percentile(v,60))/.91,3);print(n,d['ph'],d['spd'],(f-1)/30)
    d.update({'spd':{'sprint':7.0,'run':7.0,'jogF':4.3,'zRun':3.9}[n]} if n in('sprint','run','jogF','zRun') else {})   # flight phases hide the true speed of runs
    meta['clips'][n]=d;o+=f*a.shape[1]
os.makedirs(out,exist_ok=True);open(f'{out}/anims.bin','wb').write(b''.join(buf));json.dump(meta,open(f'{out}/anims.json','w'),separators=(',',':'))
print(len(C),'clips',o*2//1024,'KB')

"""Motion capture to compact looping clips: world rotation of 20 body parts relative to a T-pose.
Source: CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu), BVH conversion by B. Hahne.
usage: python3 motion.py <cmu-mocap/data> <out.bin>"""
import sys,json,struct,gzip,numpy as np
from scipy.spatial.transform import Rotation as R, Slerp
D,OUT=sys.argv[1:3]
B=[("hips","Hips",-1),("spine","LowerBack",0),("chest","Spine1",1),("neck","Neck1",2),("head","Head",3),
("clavL","LeftShoulder",2),("armL","LeftArm",5),("foreL","LeftForeArm",6),("handL","LeftHand",7),("clavR","RightShoulder",2),("armR","RightArm",9),("foreR","RightForeArm",10),("handR","RightHand",11),
("legL","LeftUpLeg",0),("shinL","LeftLeg",13),("footL","LeftFoot",14),("toeL","LeftToeBase",15),("legR","RightUpLeg",0),("shinR","RightLeg",17),("footR","RightFoot",18),("toeR","RightToeBase",19)]
def bvh(f):
    L=open(f).read().split("\n");J=[];st=[];i=0
    while True:
        t=L[i].split();i+=1
        if not t:continue
        if t[0] in("ROOT","JOINT"):J.append(dict(n=t[1],p=st[-1] if st else -1,o=None,c=[]));st.append(len(J)-1)
        elif t[0]=="End":st.append(None)
        elif t[0]=="OFFSET" and st[-1] is not None:J[st[-1]]["o"]=np.array(list(map(float,t[1:4])))
        elif t[0]=="CHANNELS":J[st[-1]]["c"]=t[2:]
        elif t[0]=="}":st.pop()
        elif t[0]=="Frames:":break
    X=np.array([list(map(float,l.split())) for l in L[i+1:] if l.strip()]);n=len(X);k=0;W=[None]*len(J);P=[None]*len(J)
    for a,j in enumerate(J):
        pos=np.tile(j["o"],(n,1));rot=[c for c in j["c"] if "rot" in c]
        for c in j["c"]:
            if "pos" in c:pos[:,"XYZ".index(c[0])]=X[:,k+j["c"].index(c)]
        e=R.from_euler("".join(c[0] for c in rot),X[:,[k+j["c"].index(c) for c in rot]],degrees=True);k+=len(j["c"])
        if j["p"]<0:W[a]=e;P[a]=pos
        else:W[a]=W[j["p"]]*e;P[a]=P[j["p"]]+W[j["p"]].apply(pos)
    N={j["n"]:a for a,j in enumerate(J)};return {q:W[N[s]] for q,s,_ in B},{q:P[N[s]] for q,s,_ in B}
# frame 0 of every recording is the calibration T-pose, so spans must start late enough that the loop blend never reaches it
def clip(name,f,mode,span=None,n=32,look=-.15):
    W,P=bvh(f"{D}/{f}.bvh");Rl={q:W[q]*W[q][0].inv() for q in W};leg=np.linalg.norm(P["legL"][0]-P["footL"][0]);h0=P["hips"][0,1]-min(P["footL"][0,1],P["footR"][0,1])
    T=len(P["hips"]);s=P["footL"]-P["footR"];hip=P["hips"]
    if mode=="cycle":
        a,b=span or (int(T*.2),T);v=hip[b-1]-hip[a];v[1]=0;d=v/np.linalg.norm(v);g=(s@d);best=None
        lo=66 if name=="run" else 110
        up=np.stack([Rl[q].as_quat() for q in Rl],1)
        for i in range(a,b-lo,2):
            for p in range(lo,min(112 if name=="run" else 170,b-i)):
                e=(1-np.abs((up[i]*up[i+p]).sum(-1))).sum()
                if best is None or e<best[0]:best=(e,i,p)
        _,i,p=best;y=np.arctan2(d[0],d[2]);F=np.linspace(i,i+p,n+1)[:-1];adv=(hip[i+p]-hip[i])@d
    else:
        i,p=span;y=None;F=np.linspace(i,i+p,n+1)[:-1];adv=0
    sm={q:Slerp(np.arange(T),Rl[q]) for q in Rl};X={q:sm[q](F) for q in Rl}
    bl=max(2,n//6) if mode!="cycle" else max(2,n//8)          # ease the end back into the start
    for q in X:
        A=X[q].as_quat()
        for k in range(bl):
            w=(k+1)/(bl+1)
            pre=sm[q](max(0,F[0]-(bl-k)*(F[1]-F[0])));A[n-bl+k]=Slerp([0,1],R.concatenate([R.from_quat(A[n-bl+k]),pre]))(w).as_quat()
        X[q]=R.from_quat(A)
    hp=np.stack([np.interp(F,np.arange(T),hip[:,c]) for c in range(3)],1)
    if y is None:
        f0=X["hips"].apply([0,0,1]).mean(0);y=np.arctan2(f0[0],f0[2]);c0=hp.mean(0);hp=hp-[c0[0],0,c0[2]]
    else:
        t=(F-F[0])/p;hp=hp-np.outer(t,d*adv);c0=hp.mean(0);hp=hp-[c0[0],0,c0[2]]
    un=R.from_euler("y",-y);X={q:un*X[q] for q in X};hp=un.apply(hp);g=min(P["footL"][int(F[0]):int(F[-1])+1,1].min(),P["footR"][int(F[0]):int(F[-1])+1,1].min());hp[:,1]=hp[:,1]-hp[:,1].mean() if mode!="cycle" else hp[:,1]-g-(P["hips"][0,1]-min(P["footL"][0,1],P["footR"][0,1]))
    if mode=="cycle":fr=F.astype(int);z=un.apply(P["footL"][fr]-P["footR"][fr])[:,2];r=-int(z.argmax());X={q:R.from_quat(np.roll(X[q].as_quat(),r,0)) for q in X};hp=np.roll(hp,r,0)      # start each cycle with the left foot furthest forward
    for q,a in(('neck',-.08),('head',look if mode=='cycle' else -.17)):X[q]=R.from_euler('x',a)*X[q]      # this skeleton looks at the floor when retargeted
    for q in('arm','fore','hand'):
        for k,g in(('L',-1),('R',1)):X[q+k]=R.from_euler('z',g*.15)*X[q+k]
    hp/=leg;dur=p/120.;print(name,"frames",int(F[0]),p,"dur",round(dur,2),"stride/leg",round(adv/leg,2),"speed m/s for .82m leg",round(adv/leg*.82/dur,2),"hip y",hp[:,1].min().round(3),hp[:,1].max().round(3))
    Q=np.stack([X[q].as_quat() for q,_,_ in B],1);Q*=np.sign(Q[...,3:4])+(Q[...,3:4]==0);return dict(name=name,n=n,dur=dur,stride=float(adv/leg)),Q,hp
C=[clip("walk","007/07_01","cycle",n=36),clip("run","127/127_07","cycle",span=(14,145),n=28,look=.02),clip("idle","077/77_02","hold",span=(200,600),n=48),clip("chat","018/18_08","hold",span=(1230,480),n=96)]
h=dict(bones=[b[0] for b in B],parents=[b[2] for b in B],clips=[c[0] for c in C]);j=json.dumps(h).encode();j+=b" "*(-len(j)%4)
raw=struct.pack("<I",len(j))+j+b"".join((q*32767).round().astype("<i2").tobytes()+(p*8192).round().astype("<i2").tobytes()+(b"\0\0" if (q.size+p.size)%2 else b"") for _,q,p in C);open(OUT,"wb").write(gzip.compress(raw,9,mtime=0));np.save("/tmp/clips.npy",np.array([(c[0]["name"],c[1],c[2]) for c in C],dtype=object),allow_pickle=True)

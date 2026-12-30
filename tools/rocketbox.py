"""Microsoft Rocketbox people and recordings for the game (MIT licence, github.com/microsoft/Microsoft-Rocketbox).
Writes one plain .glb per person for people.py, and data/motion.bin: looping clips stored as world turns relative to a T-pose.
usage: python3 -I rocketbox.py <Rocketbox/Assets> <folder for the .glb people> <out motion.bin>"""
import bpy,sys,os,re,json,struct,gzip,glob
import numpy as np
from mathutils import Matrix
SRC,OUT,MOT=sys.argv[1:4]
PEOPLE=dict(arjun="Male_Adult_08",vikram="Male_Adult_07",rohit="Male_Adult_17",suresh="Male_Adult_14",daniel="Male_Adult_02",meera="Female_Adult_05",divya="Female_Adult_09",priya="Female_Adult_15",kavya="Female_Adult_03",sneha="Female_Adult_08")
CLIPS=[("walk","m_walk_neutral","xy",0),("brisk","m_walk_fast_02","xy",0),("run","m_run_neutral","xy",0),("sprint","m_run_fast_01","xy",0),("idle","m_idle_neutral_01","static",5),("chat","m_gestic_talk_neutral_01","static",4),("walkf","f_walk_neutral","xy",0),("idlef","f_idle_neutral_01","static",5),("chatf","f_gestic_talk_neutral_01","static",4)]          # last: seconds to keep of a standing clip, 0 for a walk cycle
B=["hips","spine","chest","neck","head","clavL","armL","foreL","handL","clavR","armR","foreR","handR","legL","shinL","footL","toeL","legR","shinR","footR","toeR"]
PAR=[-1,0,1,2,3,2,5,6,7,2,9,10,11,0,13,14,15,0,17,18,19]
N=["Pelvis","Spine","Spine2","Neck","Head"]+[f"{s} {n}" for s in "LR" for n in("Clavicle","UpperArm","Forearm","Hand")]+[f"{s} {n}" for s in "LR" for n in("Thigh","Calf","Foot","Toe0")]
LIFT=.095
AX=np.array([[1,0,0],[0,0,1],[0,-1,0]],float)          # Blender to game: x to the person's left, y up, z ahead
def imp(f):bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.fbx(filepath=f);return [o for o in bpy.data.objects if o.type=="ARMATURE"][0]
def mats(arm,pose):
    W=[];P=[]
    for n in N:
        m=arm.matrix_world@(arm.pose.bones["Bip01 "+n].matrix if pose else arm.data.bones["Bip01 "+n].matrix_local);W.append(AX@np.array(m.to_3x3().normalized())@np.eye(3));P.append(AX@np.array(m.translation))
    return np.array(W),np.array(P)
def between(a,b):          # shortest turn from a to b
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);v=np.cross(a,b);c=a@b;K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]);return np.eye(3)+K+K@K/(1+c)
def fixes(P):
    C=[np.eye(3)]*21;I=B.index
    for s,x in(("L",1.),("R",-1.)):
        for a,b,t in(("arm","fore",[x,0,0]),("fore","hand",[x,0,0]),("leg","shin",[0,-1.,0]),("shin","foot",[0,-1.,0])):C[I(a+s)]=between(P[I(b+s)]-P[I(a+s)],np.array(t))
        C[I("hand"+s)]=C[I("fore"+s)]
    return np.array(C)
def quat(m):q=Matrix(m.tolist()).to_quaternion();return np.array([q.x,q.y,q.z,q.w])
def person(name,av):
    d=f"{SRC}/Avatars/Adults/{av}";arm=imp(f"{d}/Export/{av}.fbx");W,P=mats(arm,0)
    for b in list(arm.data.bones):
        n=b.name.replace("Bip01 ","");p=b;hd=False
        while p.parent:
            p=p.parent;hd=hd or p.name.startswith(("Bip01 Head","Head","head_"))
        if hd:b.name="head_jaw_"+re.sub(r"\W","",n);continue
        m=re.match(r"([LR]) (.*)",n)
        if m:n=("Left" if m[1]=="L" else "Right")+{"Clavicle":"Shoulder","UpperArm":"Arm","Forearm":"ForeArm","Thigh":"UpLeg","Calf":"Leg","Toe0":"ToeBase"}.get(m[2],m[2]);n=re.sub("(Left|Right)Finger",r"\1HandFinger",n)
        b.name=n
    for m in list(bpy.data.materials):
        k=re.search("body|head|opacity",m.name)
        if not k:continue
        k=k[0];f=glob.glob(f"{d}/Textures/*_{k}_color.tga")[0];m.name="skin_"+k;m.use_nodes=True;t=m.node_tree;t.nodes.clear();o=t.nodes.new("ShaderNodeOutputMaterial");s=t.nodes.new("ShaderNodeBsdfPrincipled");i=t.nodes.new("ShaderNodeTexImage");i.image=bpy.data.images.load(f);i.image.scale(1024,1024);t.links.new(i.outputs[0],s.inputs["Base Color"]);t.links.new(s.outputs[0],o.inputs[0])
        if k=="opacity":t.links.new(i.outputs[1],s.inputs["Alpha"])
    os.makedirs(f"{OUT}/{name}",exist_ok=True);bpy.ops.export_scene.gltf(filepath=f"{OUT}/{name}/scene.glb",export_animations=False,export_yup=True,export_all_influences=False,export_rest_position_armature=True);return W,P
def slerp(a,b,t):
    d=(a*b).sum(-1,keepdims=True);b=np.where(d<0,-b,b);d=np.clip(abs(d),0,1);th=np.arccos(d);s=np.sin(th);k=s<1e-4;s=np.where(k,1,s);r=np.where(k,a*(1-t)+b*t,(np.sin((1-t)*th)*a+np.sin(t*th)*b)/s);return r/np.linalg.norm(r,axis=-1,keepdims=True)
def stand_up(W,P,d):
    """The recorded sprint is run half squatting. Lift the body by d metres and straighten the knees, with the feet landing where they did."""
    W=W.copy();P=P.copy();up=np.array([0,d,0]);O=P.copy();P[:13]+=up
    for a in(13,17):
        k,f,t=a+1,a+2,a+3;h=O[a]+up;l1=np.linalg.norm(O[k]-O[a]);l2=np.linalg.norm(O[f]-O[k]);w=np.clip((min(O[t,1],O[f,1]-.10)-.02)/.22,0,1);A=O[f]+up*(w*w*(3-2*w));v=A-h;r=np.linalg.norm(v);m=(l1+l2)*.988
        if r>m:A=h+v*m/r;v=A-h;r=m
        n=v/r;b=O[k]-O[a];e=O[f]-O[a];e/=np.linalg.norm(e);b=b-e*(b@e);b=b-n*(b@n);b/=np.linalg.norm(b);c=(l1*l1+r*r-l2*l2)/(2*r);K=h+n*c+b*np.sqrt(max(0,l1*l1-c*c))
        W[a]=between(O[k]-O[a],K-h)@W[a];W[k]=between(O[f]-O[k],A-K)@W[k];P[t]+=A-O[f];P[a],P[k],P[f]=h,K,A
    return W,P
def clip(name,f,kind,keep,rest):
    cyc=not keep
    arm=imp(f"{SRC}/Animations/all_animations_max_motextr_{kind}/{f}.max.fbx");a,b=[int(round(x)) for x in bpy.data.actions[0].frame_range];W0,P0=rest;C=fixes(P0);leg=P0[13,1]-P0[15,1];Q=[];H=[];FT=[];GY=[];step=1 if b-a<200 else 2;fr=list(range(a,b+1,step)) if cyc else list(range(a+30,a+31+keep*30))
    for k in fr:bpy.context.scene.frame_set(k);W,P=mats(arm,1);W,P=stand_up(W,P,LIFT) if name=='sprint' else (W,P);Q.append([quat(W[i]@W0[i].T@C[i].T) for i in range(21)]);H.append(P[0]);FT.append(P[15]-P[19]);GY.append(min(P[16,1],P[20,1]))
    Q=np.array(Q);H=np.array(H);dur=(fr[-1]-fr[0])/30;n=(32 if cyc else min(96,int(dur*12)));T=len(fr)-1
    if not cyc:
        L=T//4          # ease the end into the start
        for j in range(L+1):w=j/L;w=w*w*(3-2*w);Q[T-L+j]=slerp(Q[T-L+j],Q[0],w);H[T-L+j]=H[T-L+j]*(1-w)+H[0]*w
    adv=H[-1]-H[0] if cyc else np.zeros(3);x=np.arange(n)/n*T;i=x.astype(int);t=(x-i)[:,None];q=slerp(Q[i],Q[i+1],t[:,None]);h=H[i]*(1-t)+H[i+1]*t-np.outer(x/T,adv);h[:,[0,2]]-=h[:,[0,2]].mean(0) if cyc else H[0][[0,2]];h[:,1]-=P0[0,1]
    if cyc:z=np.interp(x,range(T+1),np.array(FT)[:,2]);r=-int(z.argmax());q=np.roll(q,r,0);h=np.roll(h,r,0)
    h/=leg;q=q*np.where(q[...,3:]<0,-1,1);st=abs(adv[2])/leg;print(name,f,"seconds",round(dur,2),"metres/s",round(abs(adv[2])/dur,2),"toe low",round(min(GY),3),"hip",h[:,1].min().round(3),h[:,1].max().round(3));return dict(name=name,n=n,dur=dur,stride=float(st)),q,h
R={}
for n,a in PEOPLE.items():R[n]=person(n,a)
C=[clip(*c,R["meera" if c[1][0]=="f" else "arjun"]) for c in CLIPS]
j=json.dumps(dict(bones=B,parents=PAR,clips=[c[0] for c in C])).encode();j+=b" "*(-len(j)%4)
raw=struct.pack("<I",len(j))+j+b"".join((q*32767).round().astype("<i2").tobytes()+(p*8192).round().astype("<i2").tobytes()+(b"\0\0" if (q.size+p.size)%2 else b"") for _,q,p in C);open(MOT,"wb").write(gzip.compress(raw,9,mtime=0));print("kB",os.path.getsize(MOT)//1024)

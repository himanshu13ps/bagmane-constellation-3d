"""Rebind a downloaded rigged character to the game's 21 plain bones, in two detail levels with one texture atlas.
usage: python3 people.py <folder with models> <out folder> <texture folder> [name ...]"""
import bpy,sys,os,json,re,struct,gzip,base64,io
import numpy as np,cv2
SRC,OUT,TEX=sys.argv[1:4]
CFG={"casuals":dict(height=1.76,drop="Teeth|Eyelash|Cornea|none",tiles={"AvatarHead":(0,0,1024,1024),"outfit_top":(1024,0,512,512),"outfit_bottom":(1536,0,512,512),"AvatarBody":(1024,512,512,512),"outfit_shoes":(1536,512,256,256),"AvatarLeftEyeball":(1792,512,128,128),"AvatarRightEyeball":(1792,512,128,128),"glasses":(1792,640,128,128)},parts={"outfit_top":1,"outfit_bottom":2,"AvatarHead":3,"AvatarBody":3,"glasses":4},tris=(17000,2600),keep=dict(AvatarHead=.42))}
CFG["indianman"]={**CFG["casuals"],"height":1.74}
for n,h in(("eric",1.80),("nathan",1.79),("carla",1.68)):CFG[n]=dict(height=h,drop="none",size=(1024,1024),tiles={"*":(0,0,1024,1024)},parts={},tris=(20000,2700))
# Microsoft Rocketbox people, written out by rocketbox.py. The player keeps full size textures, the crowd half.
for n,h in(("arjun",1.77),("vikram",1.76),("rohit",1.75),("suresh",1.73),("daniel",1.78),("meera",1.66),("divya",1.68),("priya",1.65),("kavya",1.64),("sneha",1.67)):CFG[n]=dict(height=h,drop="none",size=(2048,1536),tiles={"skin_head":(0,0,1024,1024),"skin_body":(1024,0,1024,1024),"skin_opacity":(0,1024,1024,512)},parts={},tris=(9000,2700),cut="opacity",keep=dict(skin_head=1,skin_body=1,skin_opacity=1),double="opacity")
B=["hips","spine","chest","neck","head","clavL","armL","foreL","handL","clavR","armR","foreR","handR","legL","shinL","footL","toeL","legR","shinR","footR","toeR"]
PAR=[-1,0,1,2,3,2,5,6,7,2,9,10,11,0,13,14,15,0,17,18,19]
def canon(n):
    m=re.sub(r"^rp_.*?_(?=root|hip|spine|neck|head|jaw|eye|mouth|shoulder|upper|lower|hand|thumb|index|middle|ring|pinky|foot|ball)","",re.sub(r"_0?\d+$","",n));l=m.lower();s="L" if re.search(r"left|_l(_|$)",l) else "R" if re.search(r"right|_r(_|$)",l) else ""
    if "eye" in l or "mouth" in l or "headtop" in l or l.endswith("head") or "jaw" in l:return "head"
    if "neck" in l:return "neck"
    if "hand" in l or "thumb" in l or "index" in l or "middle" in l or "ring" in l or "pinky" in l:return "hand"+s
    if "forearm" in l or "lowerarm" in l:return "fore"+s
    if "shoulder" in l and s:return "clav"+s
    if s and ("arm" in l):return "arm"+s
    if "upleg" in l or "upperleg" in l or "thigh" in l:return "leg"+s
    if "toe" in l or "ball" in l:return "toe"+s
    if "foot" in l:return "foot"+s
    if s and("leg" in l or "calf" in l):return "shin"+s
    if re.search("spine2|spine_03|spine1$|spine_02|chest",l):return "chest"
    if "spine" in l:return "spine"
    return "hips"
CT={5120:"i1",5121:"u1",5122:"<i2",5123:"<u2",5125:"<u4",5126:"<f4"};NC=dict(SCALAR=1,VEC2=2,VEC3=3,VEC4=4,MAT4=16)
def load(f):
    d=os.path.dirname(f)
    if f.endswith(".glb"):b=open(f,"rb").read();n=struct.unpack("<I",b[12:16])[0];J=json.loads(b[20:20+n]);BIN=[b[28+n:]]
    else:J=json.load(open(f));BIN=[open(os.path.join(d,x["uri"]),"rb").read() for x in J["buffers"]]
    def acc(i):
        a=J["accessors"][i];v=J["bufferViews"][a["bufferView"]];t=np.dtype(CT[a["componentType"]]);c=NC[a["type"]];o=v.get("byteOffset",0)+a.get("byteOffset",0);st=v.get("byteStride",0) or t.itemsize*c;buf=BIN[v["buffer"]];r=np.ndarray((a["count"],c),t,buf,o,(st,t.itemsize)).copy()
        return r/np.iinfo(t).max if a.get("normalized") else r
    def image(i):
        im=J["images"][i]
        if "uri" in im:return cv2.imread(os.path.join(d,im["uri"]),-1)
        v=J["bufferViews"][im["bufferView"]];o=v.get("byteOffset",0);return cv2.imdecode(np.frombuffer(BIN[v["buffer"]][o:o+v["byteLength"]],np.uint8),-1)
    return J,acc,image
def rot(a,b):
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);v=np.cross(a,b);c=a@b;q=np.append(v,1+c);return q/np.linalg.norm(q)
def build(name):
    s=CFG[name];f=[os.path.join(SRC,name,x) for x in("scene.gltf","scene.glb","model.glb") if os.path.exists(os.path.join(SRC,name,x))][0];J,acc,image=load(f);JN=J["nodes"];JP={};P=[];Nn=[];U=[];JI=[];JW=[];M=[];F=[];mats=[];base=0
    for nd in JN:
        if "mesh" not in nd or "skin" not in nd:continue
        sk=J["skins"][nd["skin"]];ibm=acc(sk["inverseBindMatrices"]).reshape(-1,4,4).transpose(0,2,1);names=[canon(JN[j]["name"]) for j in sk["joints"]]
        for j,m in zip(sk["joints"],ibm):JP.setdefault(j,np.linalg.inv(m)[:3,3])
        for pr in J["meshes"][nd["mesh"]]["primitives"]:
            mn=J["materials"][pr["material"]]["name"] if "material" in pr else "none"
            if re.search(s["drop"],mn):continue
            a=pr["attributes"];p=acc(a["POSITION"]);k=len(p);P.append(p);U.append(acc(a["TEXCOORD_0"]) if "TEXCOORD_0" in a else np.zeros((k,2)));ji=acc(a["JOINTS_0"]).astype(int);w=acc(a["WEIGHTS_0"]).astype(float);W=np.zeros((k,21));
            for c in range(4):np.add.at(W,(np.arange(k),np.array([B.index(names[x]) for x in ji[:,c]])),w[:,c])
            JW.append(W/np.maximum(W.sum(1,keepdims=True),1e-6));mats.append(mn) if mn not in mats else 0;ix=acc(pr["indices"]).ravel().astype(int).reshape(-1,3);F.append(ix+base);M+= [mats.index(mn)]*len(ix);base+=k
    P=np.vstack(P);U=np.vstack(U);W=np.vstack(JW);F=np.vstack(F);M=np.array(M)
    # joint heads: first joint in the chain that maps to each of our bones
    par={c:i for i,n in enumerate(JN) for c in n.get("children",[])};HD={}
    for j,p in JP.items():
        c=canon(JN[j]["name"])
        if j in par and par[j] in JP and canon(JN[par[j]]["name"])==c:continue
        if c not in HD:HD[c]=p
    for j,p in JP.items():
        if re.search("^(mixamorig:)?hips?_|pelvis|_hip(_|$)",JN[j]["name"],re.I) and "up" not in JN[j]["name"].lower():HD["hips"]=p;break
    up=HD["head"]-HD["hips"];ax=int(np.argmax(abs(up)));A=np.eye(3)
    left=HD["armL"]-HD["armR"];u=up*0;u[ax]=np.sign(up[ax]);l=left*0;l[int(np.argmax(abs(left)))]=np.sign(left[int(np.argmax(abs(left)))]);A=np.stack([l,u,np.cross(l,u)]);P=P@A.T;HD={k:A@v for k,v in HD.items()}
    k=s["height"]/(P[:,1].max()-P[:,1].min());o=np.array([HD["hips"][0],P[:,1].min(),HD["hips"][2]]);P=(P-o)*k;HD={q:(v-o)*k for q,v in HD.items()};print(name,"tris",len(F),"verts",len(P),"missing",[b for b in B if b not in HD],{q:v.round(2).tolist() for q,v in HD.items() if q in("hips","head","armL","handL","shinL","footL","toeL")})
    H=np.array([HD[b] for b in B]);C=np.tile([0,0,0,1.],(21,1));T=dict(armL=[1,0,0],foreL=[1,0,0],armR=[-1,0,0],foreR=[-1,0,0],legL=[0,-1,0],shinL=[0,-1,0],legR=[0,-1,0],shinR=[0,-1,0]);NX=dict(armL="foreL",foreL="handL",armR="foreR",foreR="handR",legL="shinL",shinL="footL",legR="shinR",shinR="footR")
    for b,t in T.items():C[B.index(b)]=rot(H[B.index(NX[b])]-H[B.index(b)],np.array(t,float))
    for a,b in(("handL","foreL"),("handR","foreR")):C[B.index(a)]=C[B.index(b)]
    # atlas
    JM={m["name"]:m for m in J["materials"]};AW,AH=s.get("size",(2048,1024));AT=np.zeros((AH,AW,4),np.uint8);AT[...,3]=255;part=np.zeros(len(P));uv=np.zeros_like(U)
    vm=np.zeros(len(P),int);vm[F.ravel()]=np.repeat(M,3)
    for i,n in enumerate(mats):
        x,y,w,h=s["tiles"].get(n) or s["tiles"]["*"];p=JM[n].get("pbrMetallicRoughness",{});t=p.get("baseColorTexture");c=np.array(p.get("baseColorFactor",[1,1,1,1])[:3])**.4545
        if t:im=image(J["textures"][t["index"]]["source"]);al=im[:,:,3] if im.ndim==3 and im.shape[2]==4 else None;im=im[:,:,:3] if im.ndim==3 else cv2.cvtColor(im,cv2.COLOR_GRAY2BGR);im=cv2.resize(im,(w,h),interpolation=cv2.INTER_AREA)
        else:im=np.full((h,w,3),255,np.uint8)
        if n=="AvatarHead":f=im.astype(np.float32);lum=f.mean(2,keepdims=True);im=f*(1-.55*np.clip((95-lum)/40,0,1))      # hair reads grey in daylight
        if t and al is not None and re.search('glass',n,re.I):print('glass alpha',np.unique(al,return_counts=True)[0][[0,-1]],(al<200).mean());AT[y:y+h,x:x+w,3]=np.where(cv2.resize(al,(w,h))>238,0,255)
        if t and al is not None and s.get("cut") and s["cut"] in n:AT[y:y+h,x:x+w,3]=cv2.resize(al,(w,h),interpolation=cv2.INTER_AREA)
        AT[y:y+h,x:x+w,:3]=np.clip(im*c[::-1],0,255).astype(np.uint8);q=vm==i;a=U[q];a=np.where((a<0)|(a>1),a%1,a);uv[q]=np.stack([(x+1+a[:,0]*(w-2))/AW,(y+1+a[:,1]*(h-2))/AH],1);part[q]=s["parts"].get(n,0)
    cv2.imwrite(os.path.join(TEX,f"p_{name}.webp"),AT,[cv2.IMWRITE_WEBP_QUALITY,84])
    for l,nt in enumerate(s["tris"]):
        bpy.ops.wm.read_factory_settings(use_empty=True);objs=[]
        for i,n in enumerate(mats):
            f=F[M==i];us,inv=np.unique(f,return_inverse=True);me=bpy.data.meshes.new(n);me.from_pydata(P[us].tolist(),[],inv.reshape(-1,3).tolist());ul=me.uv_layers.new(name="UVMap");ul.data.foreach_set("uv",uv[f.ravel()].ravel());ob=bpy.data.objects.new(n,me);bpy.context.collection.objects.link(ob)
            for b in range(21):
                g=ob.vertex_groups.new(name=B[b]);w=W[us,b]
                for v in np.nonzero(w>.004)[0]:g.add([int(v)],float(w[v]),"REPLACE")
            import bmesh
            bm=bmesh.new();bm.from_mesh(me);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.00005);bm.to_mesh(me);bm.free()
            r=min(1,nt/len(F)*(s.get("keep",{}).get(n,1)/.7 if l==0 else (.8 if "Head" in n else 1.15)))
            if l and re.search("Eye",n):r=.02
            if l and re.search("glass",n):r=.03
            if r<.98:m=ob.modifiers.new("d","DECIMATE");m.ratio=r;m.use_collapse_triangulate=True;dg=bpy.context.evaluated_depsgraph_get();me=bpy.data.meshes.new_from_object(ob.evaluated_get(dg),preserve_all_data_layers=True,depsgraph=dg)
            objs.append((n,me))
        R=[]
        for n,me in objs:
            for p in me.polygons:p.use_smooth=True
            me.calc_loop_triangles();cn=me.corner_normals;ul=me.uv_layers[0].data;pt=s["parts"].get(n,0);WV=[]
            for v in me.vertices:
                g=sorted(((x.weight,x.group) for x in v.groups),reverse=True)[:4];t=sum(x for x,_ in g) or 1;g=[(round(x/t*255),i) for x,i in g]+[(0,0)]*4;WV.append((g[0][1],g[1][1],g[2][1],g[3][1],255-g[1][0]-g[2][0]-g[3][0],g[1][0],g[2][0],g[3][0]))
            for t in me.loop_triangles:
                for lp in t.loops:
                    vi=me.loops[lp].vertex_index;c=me.vertices[vi].co;q=cn[lp].vector;w=ul[lp].uv;R.append((round(c.x*8000),round(c.y*8000),round(c.z*8000),round(w[0]*65535),round(w[1]*65535),round(q.x*126),round(q.y*126),round(q.z*126),pt,*WV[vi]))
        R=np.array(R,np.int64);u,inv=np.unique(R,axis=0,return_inverse=True);inv=inv.ravel();o=np.full(len(u),-1);k=0;ix=np.empty(len(inv),np.int64)
        for i,v in enumerate(inv):
            if o[v]<0:o[v]=k;k+=1
            ix[i]=o[v]
        v=np.empty_like(u);v[o]=u;h=dict(name=name,n=len(v),i=len(ix),rest=H.round(4).tolist(),fix=C.round(5).tolist(),mean=[int(x) for x in (cv2.mean(AT)[:3])]);j=json.dumps(h).encode();j+=b" "*(-(len(j)+4)%4)
        raw=struct.pack("<I",len(j))+j+v[:,:3].astype("<i2").tobytes()+v[:,3:5].astype("<u2").tobytes()+v[:,5:8].astype("i1").tobytes()+v[:,8:17].astype("u1").tobytes();raw+=b"\0"*(-len(raw)%4)+ix.astype("<u2").tobytes();fn=os.path.join(OUT,f"p_{name}_{l}.bin");open(fn,"wb").write(gzip.compress(raw,9,mtime=0));print("  lod",l,"tris",len(ix)//3,"verts",len(v),"kB",os.path.getsize(fn)//1024)
for n in sys.argv[4:] or [c for c in CFG if os.path.isdir(os.path.join(SRC,c))]:build(n)

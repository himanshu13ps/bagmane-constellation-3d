"""Export the campus for the browser: compact quad chunks, ground layers, collision field, trees, lanes.
   usage: python export_web.py world.json osm.json outdir      (needs the `bpy` wheel, shapely, scipy, opencv)"""
import sys,os,json,math,random,gzip,collections
from unittest.mock import MagicMock
import numpy as np,cv2
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy,lib,materials,heroes,city,props
from mathutils import Vector,Euler
from mathutils.geometry import tessellate_polygon
from shapely.geometry import Polygon,LineString,Point,box
from shapely.ops import unary_union
from shapely import constrained_delaunay_triangles as cdt,STRtree
W=json.load(open(sys.argv[1]));OSM=json.load(open(sys.argv[2]))["elements"];OUT=sys.argv[3];os.makedirs(OUT,exist_ok=True)
HALF=520                                 # walkable half-size in metres
# ------------------------------------------------ materials: record the recipes used for the Blender version
TAB={}
def rec(kind):
    def f(name,*a,**k):TAB[name]=(kind,a,k)
    return f
for k in("plain","panel","glass","emis"):setattr(materials,k,rec(k))
materials.tex=lambda *a,**k:None;materials.N=MagicMock();materials.make("x");TAB["purple"]=("plain",((.22,.05,.32),.4),{})
def lin(c):return [round(float(x),4) for x in c]
MATS=[];MI={}
def add(name,type=0,col=(1,1,1),rough=.6,metal=0,var=.1,pw=1,ph=1,off=0,joint=0,jc=.5,emit=0):
    MI[name]=len(MATS);MATS.append(dict(name=name,type=type,col=lin(col),rough=rough,metal=metal,var=var,pw=pw,ph=ph,off=off,joint=joint,jc=jc,emit=emit))
def g(a,k,i,n,d):return a[i] if len(a)>i else k.get(n,d)
for n,(k,a,kw) in TAB.items():
    if k=="plain":add(n,0,a[0],g(a,kw,1,"r",.6),g(a,kw,2,"m",0),g(a,kw,3,"var",.12))
    elif k=="panel":add(n,1,a[0],g(a,kw,5,"r",.55),g(a,kw,6,"m",0),g(a,kw,3,"var",.1),a[1],a[2],g(a,kw,7,"off",0),g(a,kw,4,"joint",.012),g(a,kw,8,"jc",.45))
    elif k=="glass":add(n,9,a[1],.02,0,a[0],*a[2])        # reflectance tint, base mix, interior colour packed in pw/ph/off
    elif k=="emis":add(n,5,a[0],.4,emit=a[2],var=a[1])
add("roof",0,(.28,.26,.24),.92,0,.22);add("solar",3,(.012,.02,.06),.15);add("green_wall",4,(.06,.13,.025),.9,0,.6);add("hedge",4,(.05,.12,.02),.9,0,.6);add("paint",2,(1,1,1),.85,0,.12)
for k,c in dict(w=(.72,.72,.71),s=(.42,.43,.44),k=(.02,.02,.022),g=(.16,.17,.18),r=(.38,.018,.015),b=(.02,.07,.26),n=(.24,.17,.11)).items():add("car_"+k,0,c,.28,.1,0)
for k,c in dict(auto_green=(.02,.16,.05),auto_yellow=(.75,.42,.02),bus_blue=(.03,.16,.42)).items():add(k,0,c,.35,0,0)
add("car_glass",0,(.012,.014,.018),.05,.2,0);add("chrome",0,(.6,.6,.6),.25,.9,0);add("palm_leaf",0,(.10,.155,.025),.7,0,.25);add("bark",0,(.16,.12,.085),.95,0,.25);add("kerb",0,(.48,.47,.45),.85,0,.15)
add("g_asphalt",0,(.095,.097,.10),.95,0,.25);add("g_plaza",0,(.16,.15,.14),.9,0,.2)
GLASS={i for i,m in enumerate(MATS) if m["type"]==9}
# ------------------------------------------------ capture instead of building Blender objects
CAP=[];real_build=lib.MB.build
lib.MB.build=lambda s,coll=None,smooth=False:CAP.append(s) or s
SIGNS=[]
def text(coll,s,w,u,z,h,d,mat,align="LEFT",stand=None,M=None):
    SIGNS.append(dict(t=s,p=[round(v,2) for v in w.p(u,z,d)],n=[round(w.n[0],4),round(w.n[1],4)],h=h,c="light" if mat=="alu_white" else "blue" if mat=="sign_blue" else "dark"))
    if stand and M:
        for i in range(5):M.cyl(w.p(u-stand/2+i*stand/4,z-2.2,d-.5),w.p(u-stand/2+i*stand/4,z+h*.7,d-.3),.07,"alu_dark",5)
heroes.text=text
def rdp(P,eps):
    if len(P)<3:return P
    a,b=np.array(P[0]),np.array(P[-1]);Q=np.array(P);d=b-a;l=np.dot(d,d) or 1;t=np.clip(((Q-a)@d)/l,0,1)[:,None];e=np.linalg.norm(Q-(a+t*d),axis=1);i=int(e.argmax())
    return [P[0],P[-1]] if e[i]<eps else rdp(P[:i+1],eps)[:-1]+rdp(P[i:],eps)
METRO=[];osweep=city.sweep
def sweep(M,pts,prof,mats):
    if "viaduct" in M.name:
        if not METRO:METRO.append([p for p in pts if abs(p[0])<1500 and abs(p[1])<1500])
        pts=METRO[0]
    return osweep(M,rdp([tuple(p) for p in pts],.05),prof,mats)
city.sweep=sweep
QUADS=lambda M:M
def faces(M):
    """Yield (4 points, 4 uvs, mat, rnd, col) for every face; n-gons are split into triangles (last corner repeated)."""
    for f,m,uv,r,c in zip(M.f,M.m,M.uv,M.r,M.c):
        n=MI[M.mats[m]];P=[M.v[i] for i in f]
        if len(P)==4:yield P,uv,n,r,c
        else:
            for t in tessellate_polygon([[Vector(p) for p in P]]):
                q=[P[i] for i in t];e1=Vector(q[1])-Vector(q[0]);e2=Vector(q[2])-Vector(q[0]);want=1
                up=M_updir(P);
                if e1.cross(e2).dot(up)<0:t=(t[0],t[2],t[1])
                q=[P[i] for i in t];u=[uv[i] for i in t];yield q+[q[2]],u+[u[2]],n,r,c
def M_updir(P):
    n=Vector((0,0,0))
    for i in range(len(P)):a,b=P[i-1],P[i];n+=Vector(((a[1]-b[1])*(a[2]+b[2]),(a[2]-b[2])*(a[0]+b[0]),(a[0]-b[0])*(a[1]+b[1])))
    return n
PALC={}
class Pack:
    def __init__(s):s.head=[];s.blob=b""
    def arr(s,a):
        a=np.ascontiguousarray(a);o=len(s.blob);s.blob+=a.tobytes();pad=(-len(s.blob))%4;s.blob+=b"\0"*pad;return [o,int(a.size),a.dtype.name]
    def chunk(s,name,fs,**meta):
        """Split into opaque and glass, quantise to centimetres around the chunk centre, delta-code each channel."""
        if not fs:return
        allp=np.array([p for f in fs for p in f[0]],np.float64);org=np.round((allp.min(0)+allp.max(0))/2);org[2]=0;h=dict(name=name,o=org.tolist(),lo=(allp.min(0)-org).round(2).tolist(),hi=(allp.max(0)-org).round(2).tolist(),**meta)
        for key,sel in(("opaque",[f for f in fs if f[2] not in GLASS]),("glass",[f for f in fs if f[2] in GLASS])):
            if not sel:continue
            p=np.array([f[0] for f in sel],np.float64).reshape(-1,3)-org;uv=np.array([f[1] for f in sel],np.float64)
            uv-=np.floor(uv.min(1,keepdims=True)/60)*60
            q=np.concatenate([np.round(p*100),np.clip(np.round(uv.reshape(-1,2)*100),-32000,32000)],1).astype(np.int64)
            assert abs(q).max()<32767,(name,abs(q).max(0))
            d=np.diff(q,axis=0,prepend=0).astype(np.int16)
            pal=[PALC.setdefault(tuple(round(x,3) for x in f[4]),len(PALC)) if MATS[f[2]]["type"]==2 else 0 for f in sel]
            h[key]=dict(n=len(sel),v=s.arr(d.T),m=s.arr(np.array([f[2] for f in sel],np.uint8)),r=s.arr(np.array([int(f[3]*255) for f in sel],np.uint8)),c=s.arr(np.array(pal,np.uint8)))
        s.head.append(h)
    def save(s,name,**extra):
        j=json.dumps(dict(chunks=s.head,**extra),separators=(",",":")).encode();j+=b" "*((-len(j)-4)%4);b=len(j).to_bytes(4,"little")+j+s.blob
        with open(os.path.join(OUT,name),"wb") as f:f.write(gzip.compress(b,9,mtime=0))
        print(f"{name}: raw {len(b)/1e6:.2f} MB, gz {os.path.getsize(os.path.join(OUT,name))/1e6:.2f} MB, quads {sum(h.get(k,{}).get('n',0) for h in s.head for k in('opaque','glass'))}")
def tiled(fs,size):
    T=collections.defaultdict(list)
    for f in fs:c=np.mean(f[0],0);T[(int(c[0]//size),int(c[1]//size))].append(f)
    return T
OBST=[]                                  # faces that can block a walker
core=Pack()
# ------------------------------------------------ campus buildings, full detail
heroes.build_all(None,W["hero"])
ANCHOR={"Taurus 1":(11,-148),"Taurus 2":(135,-178),"Taurus 3":(98,30),"Taurus 4":(195,-42),"Virgo":(-30,140),"Aquila":(-146,95),"Carina (Qualcomm)":(175,170),"Phoenix":(50,-70),"Orion":(-158,-80)}
for M in CAP:fs=list(faces(M));OBST+=fs;core.chunk(M.name,fs,hero=1)
CAP.clear()
# ------------------------------------------------ roads as raised structures
city.flyover(None,W);city.metro(None,W)
for M in CAP:
    if M.name=="Metro train":continue
    fs=list(faces(M));fs=[f for f in fs if max(abs(f[0][0][0]),abs(f[0][0][1]))<1450];OBST+=fs
    for k,t in tiled(fs,280).items():core.chunk(M.name,t)
CAP.clear()
M=lib.MB("Metro car");L=19.3;S=lambda u,v:[(-u,-v),(u,-v),(u,v),(-u,v)]
M.prism(S(L/2,1.42),.9,1.8,"silver_panel");M.prism(S(L/2-.02,1.40),1.8,2.9,"car_glass");M.prism(S(L/2,1.42),2.9,3.8,"silver_panel","metal_grey");M.prism(S(L/2,1.44),1.65,1.82,"purple");M.prism(S(L/2-2,1.2),.45,.9,"rubber");M.prism(S(2.2,.9),3.8,4.15,"metal_grey","metal_grey")
for u in(-7,-2.4,2.4,7):[M.abox(u,s*1.43,.9,1.5,.04,2.3,"silver_panel") for s in(1,-1)]
props_pack=Pack();props_pack.chunk("metro_car",list(faces(M)))
# ------------------------------------------------ ground layers
def ring(r):return [tuple(p) for p in r]
def fromtri(k):
    V,F=W["tri"][k]
    if not F:return Polygon()
    return unary_union([Polygon([V[i] for i in f]).buffer(.004,join_style=2) for f in F]).simplify(.05)
def polys(gm):
    if gm.is_empty:return []
    if gm.geom_type=="Polygon":return [gm]
    return [q for x in getattr(gm,"geoms",[]) for q in polys(x)]
LAY={k:fromtri(k) for k in("dirt","grass","forest","parking","plaza","foot","road","walk","median","pitch","pool","water")}
podium=unary_union([Polygon(lib.offset(p,4)).buffer(0) for p in W["hero"].values()])
_p=unary_union([LAY["plaza"],podium]);_r=unary_union([LAY["road"],LAY["walk"]]);_p=unary_union([_p,unary_union([_p,_r]).buffer(.6).buffer(-.6).difference(_r).intersection(_p.buffer(1.5))])   # close slivers beside kerbs
LAY["plaza"]=_p.difference(LAY["road"].buffer(-.12)).difference(LAY["walk"].buffer(-.12))
Z=dict(dirt=.03,grass=.05,forest=.06,parking=.07,plaza=.12,foot=.10,road=.09,walk=.24,median=.28,pitch=.13,pool=.14,water=.05)
ground=[]
for k,gm in LAY.items():
    idx={};V=[];F=[]
    for p in polys(gm):
        if p.area<1:continue
        for t in cdt(p).geoms:
            c=list(t.exterior.coords)[:3]
            if Polygon(c).exterior.is_ccw is False:c=c[::-1]
            f=[]
            for q in c:
                q=(int(round(q[0]*100)),int(round(q[1]*100)))
                if q not in idx:idx[q]=len(V);V.append(q)
                f.append(idx[q])
            if len(set(f))==3:F+=f
    v=np.array(V,np.int32);ground.append(dict(k=k,z=Z[k],v=core.arr(np.diff(v,axis=0,prepend=0).T.astype(np.int32)),i=core.arr(np.diff(np.array(F,np.int64),prepend=0).astype(np.int32)),n=len(V)));print(k,len(V),len(F)//3)
M=lib.MB("Kerbs")
for k in("walk","median","plaza","foot"):              # every raised layer needs an edge face, or you see under it
    for p in polys(LAY[k]):
        for r in [p.exterior]+list(p.interiors):
            c=list(r.coords)
            for a,b in zip(c,c[1:]):
                if math.dist(a,b)>.05 and max(abs(a[0]),abs(a[1]))<760:M.quad((*b,0),(*a,0),(*a,Z[k]),(*b,Z[k]),"kerb",r=.5)
fs=list(faces(M))
M=lib.MB("Marks")
for x,y,a,l,w in W["marks"]:
    if max(abs(x),abs(y))>760:continue
    c,s=math.cos(a),math.sin(a);M.quad(*[(x+u*c-v*s,y+u*s+v*c,.105) for u,v in((-l/2,-w/2),(l/2,-w/2),(l/2,w/2),(-l/2,w/2))],"marking",r=.5)
fs+=list(faces(M))
M=lib.MB("Walls");roadb=LAY["road"].buffer(1.2);WALLS=[]
for l in W["walls"]:
    gm=LineString(l).difference(roadb)                  # leave gateways where a road passes through
    for ln in ([gm] if gm.geom_type=="LineString" else getattr(gm,"geoms",[])):
        c=list(ln.coords)
        for a,b in zip(c,c[1:]):
            if math.dist(a,b)>.3:w=lib.Wall(a,b);lib.wbox(M,w,0,w.L,0,1.9,-.1,.1,"concrete",True);lib.wbox(M,w,0,w.L,1.9,2.0,-.16,.16,"paint_white",True)
wf=list(faces(M));OBST+=wf;fs+=wf
for k,t in tiled(fs,280).items():core.chunk("street",t)
# ------------------------------------------------ neighbourhood: light everywhere, full detail near the campus
def lite(M,b):
    P=lib.ccw(b["p"]);H,n=b["h"],max(1,b["n"]);rg=random.Random(b["s"]);col=rg.choice(city.PAL);acc=rg.choice(city.PAL);fh=H/n;M.col=col
    M.prism(P,0,H+.9,"paint",None);M.ngon([(x,y,H+.75) for x,y in P],"roof");Wl=lib.walls(P)
    d=math.hypot(*P[0])
    if d>1000:return
    for w in Wl:
        k=int(w.L/3.3)
        if k<1:continue
        bw=w.L/k
        for f in range(n):
            if d<760 and f:M.col=acc;lib.wq(M,w,0,w.L,f*fh-.16,f*fh,.04,"paint")
            for i in range(k):
                if rg.random()<.18:continue
                c=(i+.5)*bw;z=f*fh+.95;lib.wq(M,w,c-.7,c+.7,z,z+1.25,.05,"window")
    a=abs(lib.area2(P))/2
    if a>45:
        cx=sum(p[0] for p in P)/len(P);cy=sum(p[1] for p in P)/len(P);M.col=col;M.abox(cx,cy,H,3,3,2.6,"paint",0,"roof")
        if d<700:M.cyl((cx+2.6,cy,H+.7),(cx+2.6,cy,H+2.2),.62,rg.choice(("tank_black","paint_white")),7,cap=True)
oribbon,ocurtain,opunched=lib.ribbon,lib.curtain,lib.punched
near=lambda p:math.hypot(*p)<360
LT=collections.defaultdict(lambda:lib.MB("lite"));FT=collections.defaultdict(lambda:lib.MB("full"));misc=lib.MB("misc");SZ=130;GB=[]
for b in W["bld"]:
    if b["id"]==472634019:b["h"],b["n"],b["c"]=4.8,1,"roof"
    p=b["p"][0];k=(int(p[0]//SZ),int(p[1]//SZ))
    if b["c"]!="roof":GB.append(Polygon(b["p"]).buffer(0))
    if b["c"] in("house","apt"):
        lk=k if math.hypot(*p)<620 else ("f",int(p[0]//500),int(p[1]//500));lite(LT[lk],b)
        if math.hypot(*p)<560:city.house(FT[k],b,True)
    elif b["c"]=="office":
        far=not near(p);city.math=math
        if far:   # one pane per floor-bay; mullions are drawn in the shader
            city.ribbon=lambda M,w,u0,u1,z0,z1,n,m,gl="glass_blue",band=.48,proj=.3,bay=1.6,mull="alu_dark",lip=None:[(lib.wbox(M,w,u0,u1,z0+f*(z1-z0)/n,z0+(f+band)*(z1-z0)/n,-.1,proj,m),lib.wq(M,w,u0,u1,z0+(f+band)*(z1-z0)/n,z0+(f+1)*(z1-z0)/n,0,gl)) for f in range(n)]
            city.curtain=lambda M,w,u0,u1,z0,z1,n,d=0,bay=1.5,glass="glass_blue",**k:[lib.wq(M,w,u0+i*(u1-u0)/kk,u0+(i+1)*(u1-u0)/kk,z0+f*(z1-z0)/n,z0+(f+1)*(z1-z0)/n,d,glass) for kk in[max(1,int((u1-u0)/8))] for f in range(n) for i in range(kk)]
        else:city.ribbon,city.curtain=oribbon,ocurtain
        n0=len(CAP);city.office(None,b);fs=list(faces(CAP.pop()));core.chunk(b["name"] or "office",fs)
    else:
        if near(p) or b["c"]!="const" or math.hypot(*p)<700:city.misc(misc,b)
city.ribbon,city.curtain=oribbon,ocurtain
for k,t in tiled(list(faces(misc)),280).items():core.chunk("sheds",t)
FAR=lib.MB("far");rg=random.Random(3)
for _ in range(4200):
    a=rg.random()*6.283;r=1030+rg.random()**1.3*2900;x,y=r*math.cos(a)*1.1,r*math.sin(a)*1.1
    if abs(x)<1030 and abs(y)<1030:continue
    FAR.col=rg.choice(city.PAL);t=rg.random();h=rg.uniform(5,14) if t<.95 else rg.uniform(30,62);s=rg.uniform(11,24) if t<.95 else rg.uniform(20,30);FAR.abox(x,y,0,s,s*rg.uniform(.6,1.2),h,"paint",rg.choice([-.35,-.2,1.2]),"roof")
ff=[f for f in faces(FAR) if min(q[2] for q in f[0])>0 or f[0][0][2]!=f[0][2][2]]
for k,t in tiled(ff,600).items():core.chunk("far",t)
full=[]
for k,M in LT.items():
    key=f"{k[0]}_{k[1]}" if len(k)==2 else "far";core.chunk("houses",list(faces(M)),tile=key if k in FT else None)
for k,M in FT.items():
    P=Pack();fs=list(faces(M));P.chunk("houses",fs);n=f"h_{k[0]}_{k[1]}.bin";P.save(n);full.append(dict(key=f"{k[0]}_{k[1]}",f=n,c=[(k[0]+.5)*SZ,(k[1]+.5)*SZ]))
# ------------------------------------------------ vehicles (real meshes, smooth normals), lamp, trees
lib.MB.build=real_build;[materials.N];
for n in MI:
    if n not in bpy.data.materials:bpy.data.materials.new(n)
C=bpy.context.scene.collection;VEH={}
def solid(o):
    me=o.data;me.calc_loop_triangles();cn=me.corner_normals;P=[];Nn=[];Mt=[];names=[m.name for m in me.materials]
    for t in me.loop_triangles:
        for l,v in zip(t.loops,t.vertices):P.append(me.vertices[v].co[:]);Nn.append(cn[l].vector[:]);Mt.append(MI[names[t.material_index]])
    return np.array(P),np.array(Nn),np.array(Mt,np.uint8)
def mesh(name,o):
    P,Nn,Mt=solid(o);q=np.round(P*500).astype(np.int16);return dict(name=name,n=len(P),p=props_pack.arr(q),nr=props_pack.arr(np.round(Nn*127).astype(np.int8)),m=props_pack.arr(Mt),dim=[round(float(x),2) for x in np.abs(P).max(0)])
fl=props.fleet(C);meshes=[]
for k,v in fl.items():
    for i,o in enumerate(v):meshes.append(dict(mesh(o.name,o),kind=k));print(o.name,meshes[-1]["n"]//3,"tris")
meshes.append(mesh("lamp",props.lamp(C)))
def tree(name,seed,h,rx,rz,trunk,n,size,shell=.55):
    rgn=np.random.default_rng(seed);M=lib.MB(name);top=h-rz*1.15;M.cyl((0,0,0),(0,0,top),trunk,"bark",8,trunk*.7);cz=h-rz
    for i in range(9):
        u=rgn.normal(size=3);u/=np.linalg.norm(u);u[2]=u[2]*.8+.1;e=u*np.array([rx,rx,rz])*rgn.uniform(.5,.8)+np.array([0,0,cz]);m=np.array([0,0,top])*.5+e*.5+rgn.normal(size=3)*.25;m[2]=max(m[2],top*.98);M.cyl((0,0,top*rgn.uniform(.85,1)),tuple(m),trunk*.5,"bark",4,trunk*.28);M.cyl(tuple(m),tuple(e),trunk*.28,"bark",4,.03)
    d=mesh(name,M.build(C));P=[];Nn=[];U=[]
    for i in range(n):
        u=rgn.normal(size=3);u/=np.linalg.norm(u);r=rgn.uniform(shell,1)**.6
        if u[2]<-.45 and rgn.random()<.7:u[2]*=-1
        lump=1+.16*math.sin(u[0]*4+seed)+.14*math.sin(u[1]*5+seed*2)+.1*math.sin(u[2]*6);p=u*np.array([rx,rx,rz])*r*lump+np.array([0,0,cz]);out=Vector((u[0],u[1],u[2]*.5+.35)).normalized();q=np.array(out.to_track_quat("Y","Z").to_matrix()@Euler((rgn.uniform(-.6,.6),rgn.uniform(-1.1,1.1),rgn.uniform(-.6,.6))).to_matrix());s=rgn.uniform(.85,1.25)*size;b=rgn.integers(2)
        w=s*1.7;c=np.array([[-.5*w,-.25*w,0],[.5*w,-.25*w,0],[.5*w,.75*w,-.12*w],[-.5*w,.75*w,-.12*w]])
        for j in(0,1,2,0,2,3):
            P.append(c[j]@q.T+p);nn=(P[-1]-np.array([0,0,cz-rz*.5]))/np.array([rx,rx,rz]);Nn.append(nn/np.linalg.norm(nn));U.append([(b+(0 if j in(0,3) else 1))*.5,(0 if j in(0,1) else 1)])
    P=np.array(P);d["leaf"]=dict(n=len(P),p=props_pack.arr(np.round(P*500).astype(np.int16)),nr=props_pack.arr(np.round(np.array(Nn)*127).astype(np.int8)),uv=props_pack.arr((np.array(U)*255).astype(np.uint8)));d["r"]=round(float(np.abs(P[:,:2]).max()),2);d["top"]=round(float(P[:,2].max()),2);return d
trees=[tree("rain",1,11.5,5.6,3.4,.34,330,1.55),tree("round",2,8.6,3.5,3.0,.22,230,1.3),tree("roundb",5,9.8,3.9,3.6,.24,250,1.35),tree("ashoka",3,11,1.5,5.0,.14,190,1.0,.3)]
for nm,sd,h in(("palm",1,7.5),("palmb",2,9.5)):
    o=props.palm(C,nm,sd,h);d=mesh(nm,o);d["r"]=d["dim"][0];d["top"]=d["dim"][2];trees.append(d)
PICK={0:[(0,1.0),(0,1.12)],1:[(1,1.05),(2,1.05)],2:[(0,1.05),(2,1)],3:[(4,1.15),(5,1.1)],4:[(3,1)]}
rg=random.Random(1);TR=[]
for x,y,k,s,r in W["trees"]:v,f=rg.choice(PICK[k]);TR.append((x,y,v,s*f,r))
nin=len(TR);r2=random.Random(5)
while len(TR)<nin+7000:
    a=r2.random()*6.283;d=1000+r2.random()**1.5*2400;x,y=d*math.cos(a)*1.02,d*math.sin(a)*1.02
    if abs(x)>1004 or abs(y)>1004:TR.append((x,y,r2.randint(0,2),r2.uniform(1,1.6),r2.random()*6.28))
TR=np.array(TR);SH=np.array([s for s in W["shrubs"] if abs(s[0])<HALF and abs(s[1])<HALF])
inst=lambda A,v:dict(n=len(A),xy=core.arr(np.round(A[:,:2]*10).astype(np.int32).T),v=core.arr(v),s=core.arr(np.round(A[:,-2]*100).astype(np.uint8)),r=core.arr((A[:,-1]/6.284*255).astype(np.uint8)))
treeH=inst(TR,TR[:,2].astype(np.uint8));shH=inst(SH,np.arange(len(SH),dtype=np.uint8)%4)
# ------------------------------------------------ vehicles: parked ones stay, lanes for the moving ones
rin=LAY["road"].buffer(-.7);tree_=STRtree(polys(rin));PK=[]
for x,y,a,k,z in W["cars"]:
    if z>.05:continue
    driving=len(tree_.query(Point(x,y),predicate="intersects"))>0
    if not driving or max(abs(x),abs(y))>680:PK.append((x,y,a,k))
PK=np.array(PK);parked=dict(n=len(PK),v=core.arr(np.round(PK[:,:2]*10).astype(np.int32).T),a=core.arr(np.round(PK[:,2]*1000).astype(np.int16)),k=core.arr(PK[:,3].astype(np.uint8)))
la0,lo0=12.9807,77.6972;kx=111320*math.cos(math.radians(la0));ky=110600;ways=[];cnt=collections.Counter()
WD={"trunk":10.8,"trunk_link":5,"primary":12,"residential":5.5,"service":5}
for e in OSM:
    t=e.get("tags",{});h=t.get("highway")
    if e["type"]!="way" or h not in("trunk","trunk_link","tertiary","unclassified","residential","service","tertiary_link"):continue
    p=[((q["lon"]-lo0)*kx,(q["lat"]-la0)*ky) for q in e["geometry"]]
    for q in p:cnt[(round(q[0],1),round(q[1],1))]+=1
    cnt[(round(p[0][0],1),round(p[0][1],1))]+=1;cnt[(round(p[-1][0],1),round(p[-1][1],1))]+=1
    if t.get("bridge")=="yes" or not any(max(abs(x),abs(y))<640 for x,y in p):continue
    if h=="service" and not any(-300<x<280 and -240<y<330 for x,y in p):continue
    o=t.get("oneway")=="yes";l=t.get("lanes");w=(max(3.4*int(l),4.5) if l else 6.8 if o else 8.5) if h in("tertiary","unclassified","tertiary_link") else WD[h];ways.append((p,w,o,h))
lanes=[]
for p,w,o,h in ways:
    cur=[p[0]]
    for q in p[1:]:
        cur.append(q)
        if cnt[(round(q[0],1),round(q[1],1))]>=3 or q is p[-1]:
            if len(cur)>1:lanes.append(dict(p=[[round(a,1),round(b,1)] for a,b in cur],w=round(w,1),o=int(o),h={"trunk":0,"trunk_link":0,"primary":0,"tertiary":1,"unclassified":1,"tertiary_link":1,"service":2,"residential":3}[h]))
            cur=[q]
fly=[[[round(a[0],1),round(a[1],1),round(a[2]+.1,2)] for a in rdp([tuple(q[:3]) for q in f],.05)] for f in W["fly"]]
lamps=[l for l in W["lamps"] if max(abs(l[0]),abs(l[1]))<700]
# ------------------------------------------------ collision distance field and surface map
RES=.25;NN=int(2*HALF/RES);img=np.zeros((NN,NN),np.uint8);px=lambda p:np.round((np.asarray(p,float).reshape(-1,2)+HALF)/RES*8).astype(np.int32)
def fill(im,poly,v):cv2.fillPoly(im,[px(poly.exterior.coords)]+[px(i.coords) for i in poly.interiors],v,cv2.LINE_8,3)
clip=box(-HALF-20,-HALF-20,HALF+20,HALF+20)
GB+=[Polygon(lib.offset(W["hero"]["taurus4"],-3)).buffer(0)]          # hollow lobbies count as solid
for p in GB:
    for q in polys(p):
        if q.intersects(clip):fill(img,q,255)
for f in OBST:
    z=[q[2] for q in f[0]]
    if min(z)<1.75 and max(z)>.55 and max(abs(f[0][0][0]),abs(f[0][0][1]))<HALF+30:
        q=[tuple(c) for c in f[0]]
        for lim,sg in((.55,1),(1.75,-1)):               # keep only the part between shin and head height
            r=[]
            for a,b in zip(q,q[1:]+q[:1]):
                ia,ib=(a[2]-lim)*sg>=0,(b[2]-lim)*sg>=0
                if ia:r.append(a)
                if ia!=ib:t=(lim-a[2])/(b[2]-a[2]);r.append(tuple(a[j]+(b[j]-a[j])*t for j in range(3)))
            q=r
        if len(q)<2:continue
        q=np.array([c[:2] for c in q]);cv2.fillPoly(img,[px(q)],255,cv2.LINE_8,3);cv2.polylines(img,[px(q)],True,255,1,cv2.LINE_8,3)
for x,y,v,s,r in TR[:nin]:
    if max(abs(x),abs(y))<HALF:cv2.circle(img,tuple(int(i) for i in px((x,y))[0]),int((.18+.14*s)/RES*8),255,-1,cv2.LINE_8,3)
for x,y,a in lamps:cv2.circle(img,tuple(int(i) for i in px((x,y))[0]),int(.2/RES*8),255,-1,cv2.LINE_8,3)
HL={0:(1.85,.9),1:(2.2,.92),2:(2.1,.95),3:(1.3,.7),4:(5.8,1.25),5:(2.7,1),6:(.9,.35)}
for x,y,a,k in PK:
    if max(abs(x),abs(y))>HALF:continue
    l,w=HL[int(k)];c,s=math.cos(a),math.sin(a);cv2.fillPoly(img,[px([(x+u*c-v*s,y+u*s+v*c) for u,v in((-l,-w),(l,-w),(l,w),(-l,w))])],255,cv2.LINE_8,3)
for k in("water","pool"):
    for q in polys(LAY[k]):fill(img,q,255)
SPAWN=(-158.0,34.5)
from scipy.ndimage import distance_transform_edt as edt,label
free=img==0;big=edt(free)*RES>.3;lab,_=label(big);i=lambda p:(int((p[1]+HALF)/RES),int((p[0]+HALF)/RES));L0=lab[i(SPAWN)];print("spawn label",L0,"reach %.3f of open"%((lab==L0).sum()/big.sum()))
assert L0>0
reach=edt(lab!=L0)*RES<.32;img=(~(reach&free));sd=np.where(img,-edt(img),edt(~img))*RES;sd=sd.reshape(NN//2,2,NN//2,2).mean((1,3));sdf=np.clip(sd*24+128,0,255).astype(np.uint8)
print("hero reach",{k:round(float(sd[int((p[1]+HALF)*2),int((p[0]+HALF)*2)]),1) for k,p in ANCHOR.items()})
SID=["base","dirt","grass","forest","parking","foot","plaza","road","pitch","pool","water","walk","median"];sm=np.zeros((NN//2,NN//2),np.uint8)
pxs=lambda p:np.round((np.asarray(p,float).reshape(-1,2)+HALF)/.5*8-4).astype(np.int32)
for n,k in enumerate(SID):
    if n:
        for q in polys(LAY[k]):
            if q.intersects(clip):cv2.fillPoly(sm,[pxs(q.exterior.coords)]+[pxs(r.coords) for r in q.interiors],n,cv2.LINE_8,3)
sdH=core.arr(np.diff(sdf.astype(np.int16),axis=1,prepend=0).astype(np.uint8));smH=core.arr(sm)
cv2.imwrite("/tmp/sdf.png",cv2.applyColorMap(sdf[::-1],cv2.COLORMAP_VIRIDIS));cv2.imwrite("/tmp/surf.png",(sm[::-1]*19).astype(np.uint8))
pal=[None]*len(PALC)
for c,i_ in PALC.items():pal[i_]=lin(c)
props_pack.save("props.bin",meshes=meshes,trees=trees)
core.save("core.bin",mats=MATS,pal=pal,signs=SIGNS,ground=ground,trees=treeH,near_trees=nin,shrubs=shH,parked=parked,lanes=lanes,fly=fly,lamps=lamps,metro=[[round(a,2) for a in p] for p in rdp(METRO[0],.08)],full=full,half=HALF,sdf=sdH,surf=smH,surfZ=[0]+[Z[k] for k in SID[1:]],spawn=SPAWN,
  places=[dict(n=k,p=list(v)) for k,v in ANCHOR.items()],foot={k:v for k,v in W["hero"].items()})
print("mats",len(MATS),"pal",len(PALC),"parked",len(PK),"lanes",len(lanes),"signs",[s["t"] for s in SIGNS],"full",sum(os.path.getsize(os.path.join(OUT,f["f"])) for f in full)/1e6)

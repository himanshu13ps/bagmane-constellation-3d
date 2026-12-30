"""Turn the downloaded Sketchfab vehicles into three light detail levels for the browser.
usage: python3 vehicles.py <folder with unzipped models> <output folder> [name ...]
Each model needs scene.gltf in its own folder; authors and licences are listed in data/CREDITS.md."""
import bpy,bmesh,sys,os,json,math,gzip,struct,re
import numpy as np,cv2
from mathutils import Vector,Matrix
from mathutils.bvhtree import BVHTree
SRC,OUT=sys.argv[1:3]
# front: which model axis points forwards; len: real length in metres; mirror: flip to right-hand drive; tris: ext, wheels, interior for the driven car
V={"tata_nano":dict(kind=0,front="-x",mirror=1,len=3.10,tyre="pneu",paint=["carpaint"],tris=(15000,5200,15000)),
"honda_city":dict(kind=1,front="-y",len=4.44,tyre="ban_Material",paint=["Body"],drop="material_0",tris=(16000,3000,0)),
"tata_punch":dict(kind=2,front="-y",len=3.83,tyre="EXT_TYRE_SIDE|EXT_TRYE_GRIP",paint=["EXT_COLORBODY","INT_COLORBODY","EXT_COLORBODY_2"],tris=(16000,5200,17000)),
"innova":dict(kind=5,front="+y",len=4.585,tyre=r"Ban\.007",paint=["pAINT"],tris=(15000,5600,6000)),
"city_bus":dict(kind=4,front="-y",len=10.6,mirror=1,tyre="Rubber",paint=["BusPaint"],drop="Shadow",tris=(9000,5200,2000)),
"vespa":dict(kind=6,front="-y",len=1.80,tyre="lambert2",paint=["blinn4"],tris=(13000,3200,0))}
V["auto"]=dict(kind=3,front="+y",len=2.63,paint=[],tris=(6400,1700,0),map=1,wheels=[[1.06,.205,.195,0,.06],[-.66,.205,.195,.5,.06],[-.66,.205,.195,-.5,.06]])
# our own model: wheels are separate objects, colours come from a small palette, and the web mesh is light enough to use unslimmed
V["be6"]=dict(kind=7,front="-y",len=4.361,paint=["Paint"],drop="ContactShadow",palette=1,file="BE6_Sporteq_web.glb",wheelobj="Wheel_",wheels=[[1.3875,.3725,.3725,y,.124] for y in(.817,-.817)]+[[-1.3875,.3725,.3725,y,.124] for y in(.817,-.817)],tris=(30000,20000,30000),far=((5200,2200,.07),(1300,320,.20)))
# our own bike, coupe and buggy, straight from Blender. wheelobj: objects (or their parents) that roll; steerobj: parts that turn with the front wheel;
# pre: heavy parts thinned first; steer: pivot of the steering head (forwards, up) and its rake in degrees; atlas: painted textures joined side by side
_w=lambda f,r:[[f[0],f[1],f[1],y,f[3]] for y in(f[2],-f[2])]+[[r[0],r[1],r[1],y,r[3]] for y in(r[2],-r[2])]
V["superbike"]=dict(kind=8,front="-y",len=0,paint=["Electric Cobalt"],file="Superbike.glb",wheelobj="(Front|Rear) Wheel",steerobj="Steering",steer=[1.150,.915,24],wheels=[[1.47,.30,.30,0,.07],[0,.336,.336,0,.11]],pre={"Tyre":.10,"Drive Chain":.10,"Disc":.22,"Rim":.45,"Fairing Screws|Bolts|Fins|Grip|Spring|Sprocket":.35},whole=1,tris=(40000,15000,6000),far=((7000,3000,.03),(1700,560,.09)))
V["coupe"]=dict(kind=9,front="-y",len=0,mirror=1,paint=["Body Paint"],drop="Clear Lens",file="Sports_Coupe.glb",wheelobj="Wheel (Front|Rear) [LR]",wheels=_w((1.33,.345,.815,.14),(-1.33,.36,.805,.16)),whole=1,tris=(52000,18000,12000),far=((9000,3200,.05),(2300,520,.14)))
V["buggy"]=dict(kind=10,hw=.97,front="-y",len=0,paint=[],file="Desert_Buggy.glb",wheelobj=r"(wheel|rim|bead)_[FR][LR]|discs_",wheels=_w((1.45,.38,.83,.14),(-1.25,.42,.83,.18)),whole=1,map=1,atlas=["atlas","atlas.001","atlas.002"],tris=(40000,20000,12000),far=((9000,3000,.05),(2300,640,.14)))
try:V.update(json.load(open(os.path.join(SRC,"extra.json"))))
except FileNotFoundError:pass
KIND=dict(plain=0,paint=1,glass=2,head=3,tail=4)
def rule(car,m,cen,L):
    n=m["name"];p=m.get("pbrMetallicRoughness",{});c=p.get("baseColorFactor",[1,1,1,1]);f=cen/(L/2)
    if n in V[car]["paint"]:return "paint",[1,1,1],.28,.1
    low=n.lower()
    if re.search("glass|window|lambert5",low) and not re.search("taill|drl|fog|light|red_|archit",low):return "glass",[.012,.016,.02],.04,0
    if car=="be6":
        if n=="Lights_Front":return "head",[.93,.94,.95],.12,0
        if n=="Lights_Rear":return "tail",[.55,.008,.005],.15,0
    if car in("superbike","coupe","buggy"):
        if re.search("LED White|LED Projector|Light White|Head$",n):return "head",[.95,.96,.97],.15,0
        if re.search("LED Red|Light Red|Tail$",n):return "tail",[.5,.008,.005],.2,0
        if n=="Smoked Screen":return "glass",[.012,.014,.018],.04,0
        fix={"Machined Aluminium":(.30,.85),"Brake Steel":(.28,.9),"Tyre Rubber Dusty":(.85,0),"Carbon Twill":(.28,.2)}
        if n in fix:return "plain",c[:3],*fix[n]
    if car=="tata_nano":
        if n in("chrome_red","red_glass"):return "tail",[.35,.006,.006],.12,0
        if n=="chrome_orage":return "plain",[.6,.12,.01],.2,0
        if n=="Architectural_Glass":return ("head",[.62,.66,.70],.06,.2) if f>0 else ("tail",[.35,.01,.01],.1,0)
    if car=="tata_punch":
        if re.search("DRL|PROJECTOR|FOGLIGHT_GL|FRONT_IND",n):return "head",[.62,.66,.70],.08,.2
        if re.search("TAIL|RED_CHROME|STOPL",n):return "tail",[.32,.005,.005],.12,0
    if car=="innova":
        if n in("mica_lampu","LAMPU","LAMPU.001","LAMPU.002"):return ("head",[.60,.63,.66],.08,.2) if f>0 else ("tail",[.34,.008,.008],.12,0)
        if n in("innerside_lamp","LAMP"):return "plain",[.5,.52,.54],.15,.8
        if n in("Windows","windows2"):return "glass",[.012,.016,.02],.04,0
        if re.search("SILVERRIM|crome|disc",n):return "plain",[.52,.53,.54],.25,.85
        if re.search("BLACK|Plastic|Ram|Material.00[28]",n):return "plain",[.012,.012,.013],.55,0
    if car=="honda_city":
        if n in("Kaca","bodyList1"):return "plain",[.008,.01,.012],.05,.2
        if n=="Lamp_1Material":return ("head",[.55,.58,.62],.1,.2) if f>0 else ("tail",[.34,.008,.008],.12,0)
        if n=="TransLampu":return "head",[.55,.58,.62],.05,.2
    if car=="city_bus":
        if n in("LightW","LightGlass"):return "head",[.7,.72,.74],.1,.1
        if n=="LightR":return "tail",[.4,.01,.01],.2,0
        if n=="material":return "plain",[.5,.5,.5],.3,.7
    if car=="vespa" and n=="blinn3":return "plain",[.42,.42,.43],.2,.85
    if len(c)>3 and c[3]<.6 and m.get("alphaMode")=="BLEND" and "baseColorTexture" not in p:return "head" if f>.6 else "tail" if f<-.6 else "glass",[.5,.5,.5] if f>.6 else [.3,.01,.01],.1,0
    mt=0. if "metallicRoughnessTexture" in p else min(1,p.get("metallicFactor",1));r=p.get("roughnessFactor",1);r=.5 if "metallicRoughnessTexture" in p else r
    return "plain",c[:3],max(.08,min(.95,r)),mt*.9
def mesh(name):
    for o in list(bpy.data.objects):bpy.data.objects.remove(o)
    for me in list(bpy.data.meshes):bpy.data.meshes.remove(me)
    for ma in list(bpy.data.materials):bpy.data.materials.remove(ma)
def tri(o):return sum(len(p.vertices)-2 for p in o.data.polygons)
def dup(o,faces,name):
    b=bmesh.new();b.from_mesh(o.data);b.faces.ensure_lookup_table();k=set(faces);bmesh.ops.delete(b,geom=[f for f in b.faces if f.index not in k],context="FACES");me=bpy.data.meshes.new(name);b.to_mesh(me);b.free()
    for m in o.data.materials:me.materials.append(m)
    q=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(q);return q
def slim(o,n,smooth=38):
    b=bmesh.new();b.from_mesh(o.data);bmesh.ops.remove_doubles(b,verts=b.verts,dist=.0007);bmesh.ops.dissolve_degenerate(b,edges=b.edges,dist=.0004);b.to_mesh(o.data);b.free()
    for _ in range(3):
        t=tri(o)
        if t<=n*1.03:break
        m=o.modifiers.new("d","DECIMATE");m.ratio=max(.004,n/t);m.use_collapse_triangulate=True;dg=bpy.context.evaluated_depsgraph_get();me=bpy.data.meshes.new_from_object(o.evaluated_get(dg));o.modifiers.clear();o.data=me
    return o
def seen(o,opaque,eyes,rays=46,floor=-.15):
    """faces that can be seen from outside, or from the driver's eye"""
    me=o.data;co=[v.co for v in me.vertices];block=[p for p in me.polygons if opaque or not o_glass[p.material_index]];bvh=BVHTree.FromPolygons(co,[tuple(p.vertices) for p in block]);g=(1+5**.5)/2;D=[]
    for i in range(rays):
        z=1-2*(i+.5)/rays;r=math.sqrt(1-z*z);D.append(Vector((r*math.cos(2*math.pi*i/g),r*math.sin(2*math.pi*i/g),z)))
    D=[d for d in D if d.z>floor];keep=[]
    for p in me.polygons:
        c=p.center;ok=False
        for s in(1,-1):
            if s<0 and p.area>1:continue
            n=p.normal*s
            for d in D:
                if d.dot(n)<.05:continue
                if bvh.ray_cast(c+n*.0015+d*.001,d,30)[0] is None:ok=True;break
            if ok:break
        if not ok:
            for e in eyes:
                d=e-c;l=d.length
                if l<.02:continue
                h=bvh.ray_cast(c+d/l*.004,d/l,l-.01)
                if h[0] is None:ok=True;break
        if ok:keep.append(p.index)
    return keep
def export(o,car,mats,par,tex):
    me=o.data;me.calc_loop_triangles()
    # normals: smooth across gentle bends, sharp across creases and between materials
    b=bmesh.new();b.from_mesh(me)
    for e in b.edges:e.smooth=len(e.link_faces)==2 and e.calc_face_angle(9)<math.radians(40) and e.link_faces[0].material_index==e.link_faces[1].material_index
    for f in b.faces:f.smooth=True
    b.to_mesh(me);b.free();me.calc_loop_triangles();uv=me.uv_layers[0].data if me.uv_layers else None;cn=me.corner_normals;R=[];PT=[]
    for t in me.loop_triangles:
        k,c,r,mt=par[t.material_index];c=list(c)
        if t.material_index in tex and uv and k in("plain",):
            im=tex[t.material_index];u=[uv[l].uv for l in t.loops];x=sum(a.x for a in u)/3%1;y=sum(a.y for a in u)/3%1;q=im[min(im.shape[0]-1,int((1-y)*im.shape[0])),min(im.shape[1]-1,int(x*im.shape[1]))]/255.;c=[max(.004,(v**2.2)*w) for v,w in zip(q[2::-1],c)]
        if t.material_index in rm and uv and k=="plain":
            x=sum(uv[l].uv.x for l in t.loops)/3%1;y=sum(uv[l].uv.y for l in t.loops)/3%1;im=rm[t.material_index]
            q=rm[t.material_index][min(im.shape[0]-1,int((1-y)*im.shape[0])),min(im.shape[1]-1,int(x*im.shape[1]))]/255.;r,mt=max(.06,q[1]),q[0]*.9
        if V[car].get("atlas") and k=="plain":r=round(r*6)/6;mt=.9 if mt>.4 else 0
        PT+=[PART.get(t.material_index,0)]*3
        for l in t.loops:
            v=me.vertices[me.loops[l].vertex_index].co;n=cn[l].vector;R.append((round(v.x*2000),round(v.y*2000),round(v.z*2000),round(n.x*126),round(n.y*126),round(n.z*126),*[round(min(1,max(0,x))**.4545*255) for x in c],round(r*255),round(mt*255),KIND[k],*((round(uv[l].uv.x%1*65535),round((1-uv[l].uv.y%1)*65535)) if V[car].get("map") else())))
    A=np.array(R,dtype=np.int32).reshape(-1,14 if V[car].get("map") else 12);PARTS[id(A)]=(A,PT);return A
PART={};PARTS={}
o_glass=[];rm={}
def read(f):
    b=open(f,"rb").read()
    if b[:4]!=b"glTF":return json.loads(b)
    n=struct.unpack("<I",b[12:16])[0];J=json.loads(b[20:20+n]);J["bin"]=b[28+n:];return J
def image(d,J,t):
    im=J["images"][J["textures"][t]["source"]]
    if "uri" in im:return cv2.imread(os.path.join(d,im["uri"]))
    v=J["bufferViews"][im["bufferView"]];a=v.get("byteOffset",0);return cv2.imdecode(np.frombuffer(J["bin"][a:a+v["byteLength"]],np.uint8),1)
def build(car):
    global o_glass
    s=V[car]=dict(V[car]);d=os.path.join(SRC,car);bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=os.path.join(d,s.get("file","scene.gltf")));J=read(os.path.join(d,s.get("file","scene.gltf")));JM={m["name"]:m for m in J["materials"]}
    O=[o for o in bpy.data.objects if o.type=="MESH" and not(s.get("drop") and any(m and re.search(s["drop"],m.name) for m in o.data.materials))];X={"-x":Matrix.Rotation(math.pi,4,"Z"),"+x":Matrix(),"+y":Matrix.Rotation(-math.pi/2,4,"Z"),"-y":Matrix.Rotation(math.pi/2,4,"Z")}[s["front"]]
    def up(o):
        while o:yield o;o=o.parent
    if car=="superbike":   # the model has no stand, so give it one: down and out to the left, reaching the ground when the bike leans on it
        bm_=bmesh.new()
        for a_,b_,r_ in(((.125,-.56,.29),(.300,-.47,.055),.013),((.285,-.50,.052),(.345,-.44,.050),.020)):
            a_,b_=Vector(a_),Vector(b_);q_=(b_-a_).to_track_quat("Z","Y").to_matrix().to_4x4();bmesh.ops.create_cone(bm_,cap_ends=True,segments=8,radius1=r_,radius2=r_,depth=(b_-a_).length,matrix=Matrix.Translation((a_+b_)/2)@q_)
        me_=bpy.data.meshes.new("Stand");bm_.to_mesh(me_);bm_.free();me_.materials.append(bpy.data.materials["Satin Black"]);o_=bpy.data.objects.new("Stand",me_);bpy.context.collection.objects.link(o_);O.append(o_);bpy.context.view_layer.update()
    for o in O:
        for k_,r_ in s.get("pre",{}).items():
            if re.search(k_,o.name):
                m_=o.modifiers.new("p","DECIMATE");m_.ratio=r_;dg=bpy.context.evaluated_depsgraph_get();me_=bpy.data.meshes.new_from_object(o.evaluated_get(dg));o.modifiers.clear();o.data=me_;break
    if s.get("atlas"):
        for t_,nm_ in(("baseColorTexture","c"),("metallicRoughnessTexture","r")):
            j_=np.hstack([cv2.resize(image(d,J,m["pbrMetallicRoughness"][t_]["index"]),(1024,1024),interpolation=cv2.INTER_AREA) for m in J["materials"]])
            if nm_=="c":cv2.imwrite(os.path.join(OUT,"..","..","textures",f"v_{car}.webp"),j_,[cv2.IMWRITE_WEBP_QUALITY,84])
            else:orm=j_
    b=bmesh.new();uvl=b.loops.layers.uv.new("UVMap");names=[];mi={}
    for o in O:
        me=o.data;M=X@o.matrix_world;vs=[b.verts.new(M@v.co) for v in me.vertices];uv=me.uv_layers[0].data if me.uv_layers else None;flip=M.determinant()<0
        for p in me.polygons:
            n=me.materials[p.material_index].name if me.materials and me.materials[p.material_index] else "none"
            if s.get("atlas"):cell=s["atlas"].index(n);n=f"A{cell}"+("Head" if re.match("headlights$|light_bar_lens",o.name) else "Tail" if o.name=="tail_lights" else "")
            if s.get("wheelobj") and any(re.match(s["wheelobj"],q.name) for q in up(o)):n+="@w"
            elif s.get("steerobj") and any(re.match(s["steerobj"],q.name) for q in up(o)):n+="@s"
            elif o.name=="Stand":n+="@k"
            if n not in mi:mi[n]=len(names);names.append(n)
            vi=list(p.vertices);li=list(p.loop_indices)
            if flip:vi.reverse();li.reverse()
            try:f=b.faces.new([vs[i] for i in vi])
            except ValueError:continue
            f.material_index=mi[n]
            if uv:
                for lp,l in zip(f.loops,li):lp[uvl].uv=((uv[l].uv.x%1*.998+.001+cell)/3,uv[l].uv.y%1) if s.get("atlas") else uv[l].uv
    co=np.array([v.co for v in b.verts]);body=np.unique([v.index for f in b.faces for v in f.verts]) if 0 else None;lo,hi=co.min(0),co.max(0);s["len"]=s["len"] or float(hi[0]-lo[0]);k=s["len"]/(hi[0]-lo[0]);S=Matrix.Diagonal((k,-k if s.get("mirror") else k,k,1))@Matrix.Translation((-(lo[0]+hi[0])/2,-(lo[1]+hi[1])/2,0));b.transform(S)
    if s.get("mirror"):bmesh.ops.reverse_faces(b,faces=b.faces)
    if "wheels" in s:
        W=[[float(x) for x in (w[0]*k-(lo[0]+hi[0])/2*k,w[1]*k,w[2]*k,w[3]*k,w[4]*k)] for w in s["wheels"]];z0=lo[2]*k;bmesh.ops.translate(b,verts=b.verts,vec=(0,0,-z0));T=None
    else:ty=[mi[n] for n in names if re.fullmatch(s["tyre"],re.sub(r"\.\d{3}$","",n) if n not in JM else n)];T=np.array([v.co for f in b.faces if f.material_index in ty for v in f.verts]);z0=T[:,2].min();bmesh.ops.translate(b,verts=b.verts,vec=(0,0,-z0));T[:,2]-=z0
    if T is not None:W=[]
    for sx in(1,-1) if T is not None else():
        A=T[(T[:,0]>0)==(sx>0)]
        for sy in((0,) if s["kind"]==6 else (1,-1)):
            q=A if sy==0 else A[(A[:,1]>0)==(sy>0)];a,c=q.min(0),q.max(0);r=(c[2]-a[2])/2;W.append([float((a[0]+c[0])/2),float((a[2]+c[2])/2),float(r),float((a[1]+c[1])/2),float((c[1]-a[1])/2)])
    if s["kind"]==6:   # the front tyre may sit higher than the stand; both touch the road
        pass
    me=bpy.data.meshes.new(car);b.to_mesh(me);b.free()
    for o in list(bpy.data.objects):bpy.data.objects.remove(o)
    base=bpy.data.objects.new(car,me)
    bpy.context.collection.objects.link(base)
    for n in names:me.materials.append(bpy.data.materials.new(n))
    fc={};
    for p in me.polygons:a=fc.setdefault(p.material_index,[0,0]);a[0]+=p.center.x*p.area;a[1]+=p.area
    # lamps of one material can sit at both ends, so split them by position
    par=[];tex={};rm.clear();L=s["len"]
    split={}
    if s.get("map") and not s.get("atlas"):          # one painted texture: windows are the see-through part of it
        im=cv2.imread(os.path.join(d,J["images"][0]["uri"]),-1);cv2.imwrite(os.path.join(OUT,"..","..","textures",f"v_{car}.webp"),im[:,:,:3],[cv2.IMWRITE_WEBP_QUALITY,86]);al=im[:,:,3];U0=me.uv_layers[0].data;names.append("Glass");me.materials.append(bpy.data.materials.new("Glass"))
        for p in me.polygons:
            q=[al[min(1023,int((1-U0[l].uv.y%1)*1023)),min(1023,int(U0[l].uv.x%1*1023))] for l in p.loop_indices]
            cu=[sum(U0[l].uv[i]%1 for l in p.loop_indices)/len(p.loop_indices) for i in(0,1)]
            if np.mean(q)<243 or al[min(1023,int((1-cu[1])*1023)),int(cu[0]*1023)]<200:p.material_index=len(names)-1
    for i,n in enumerate(names):
        n=re.sub("@.$","",n);m=JM.get(n) or JM.get(re.sub(r"\.\d{3}$","",n)) or {"name":n};f=rule(car,m,L*.4,L);r=rule(car,m,-L*.4,L);par.append(f)
        if f!=r:split[i]=len(names)+len(split);
        t=m.get("pbrMetallicRoughness",{}).get("baseColorTexture")
        if s.get("atlas"):rm[i]=orm
        if t and s.get("palette"):tex[i]=image(d,J,t["index"]);rm[i]=image(d,J,m["pbrMetallicRoughness"]["metallicRoughnessTexture"]["index"])
        elif t and not s.get("map"):im=image(d,J,t["index"]);tex[i]=cv2.resize(im,(96,96),interpolation=cv2.INTER_AREA)
    for i,j in split.items():m=JM.get(names[i]) or {"name":names[i]};par.append(rule(car,m,-L*.4,L));me.materials.append(bpy.data.materials.new(names[i]+"_r"));tex.get(i) is not None and tex.__setitem__(j,tex[i])
    for p in me.polygons:
        if p.material_index in split and p.center.x<0:p.material_index=split[p.material_index]
    o_glass=[k[0]=="glass" for k in par];PART.clear();PART.update({i:9 if n.endswith("@s") else 10 for i,n in enumerate(names) if n[-2:] in("@s","@k")})
    def inwheel(p):
        if s.get("wheelobj"):return p.material_index<len(names) and names[p.material_index].endswith("@w")
        for w in W:
            if abs(p.center.y-w[3])>w[4]+(.02 if s["kind"] in(6,8) else .05):continue
            if all((me.vertices[i].co.x-w[0])**2+(me.vertices[i].co.z-w[1])**2<(w[2]*(1. if s["kind"]==6 else 1.03))**2+1e-6 and abs(me.vertices[i].co.y-w[3])<w[4]+(.02 if s["kind"] in(6,8) else .09) for i in p.vertices):return True
        return False
    wh={p.index for p in me.polygons if inwheel(p)};rest=[p.index for p in me.polygons if p.index not in wh];out={"wheels":W,"kind":s["kind"]};res={}
    if s.get("steer"):out["steer"]=[s["steer"][0]-float(lo[0]+hi[0])/2,s["steer"][1],s["steer"][2]]
    H=max(v.co.z for v in me.vertices);eye=[Vector((x,y,z)) for x in(-.1,.1,.35) for y in(-.36,-.2) for z in(1.05,1.25)] if s["kind"] in(0,1,2,5,7,9,10) else []
    body=dup(base,rest,"body");nt=tri(body)
    cap=130000 if s.get("whole") else 60000
    if nt>cap:slim(body,cap)
    vis0=set(seen(body,False,eye));vis1=set(seen(body,True,[]));P=body.data.polygons
    if s.get("palette"):   # keep the neighbours of visible faces too, so thin trim edges stay whole; the close-up model stays complete
        for _ in range(2):vv={v for i in vis1 for v in P[i].vertices};vis1|={p.index for p in P if any(v in vv for v in p.vertices)}
        vis0=set(range(len(P)))
    if s.get("whole"):
        def grow(k):vv={v for i in k for v in P[i].vertices};return k|{p.index for p in P if any(v in vv for v in p.vertices)}
        vis0=grow(vis0|vis1);vis1=grow(vis1)
    print(car,"faces",tri(base),"wheels",len(wh),"body",nt,"open",len(vis0),"solid",len(vis1),flush=True)
    inner=[i for i in vis0 if i not in vis1];outer=[i for i in vis1]
    wo=dup(base,wh,"wheels");a=bpy.data.objects
    n0,nw,ni=s["tris"];A=slim(dup(body,outer,"o0"),n0);B=slim(dup(body,inner,"i0"),ni) if inner and ni else None;C=slim(dup(base,wh,"w0"),nw)
    res["0"]=[export(q,car,names,par,tex) for q in(A,B,C) if q]
    for l,(n1,w1,sz) in dict(zip("12",s.get("far",((3000,1100,.10),(900,260,.22))))).items():
        scale={4:1.1,6:.8,3:.9}.get(s["kind"],1);q=slim(small(dup(body,outer,"o"+l),sz if s["kind"]!=6 else sz/3),int(n1*scale)) if car!="tata_nano" else shell(body,names,l);w=slim(small(dup(base,wh,"w"+l),.03),w1) if car!="tata_nano" else plainwheels(base,W,names,l);
        if car=="superbike":w=tyres(dup(base,[i for i in wh if not names[me.polygons[i].material_index].startswith("Tyre")],"wn"+l),W,names,w1,l)
        res[l]=[export(q,car,names,par,tex),export(w,car,names,par,tex)]
    al=res["0"][0];out["dim"]=[float(np.abs(al[:,0]).max()/2000),s.get("hw") or float(np.percentile(np.abs(al[:,1]),97)/2000),float(np.percentile(al[:,2],99.5)/2000)]
    return out,res
def small(q,size):
    b=bmesh.new();b.from_mesh(q.data);bmesh.ops.remove_doubles(b,verts=b.verts,dist=.002);un=set(b.faces);dl=[]
    while un:
        st=[un.pop()];isl=[st[0]]
        while st:
            for e in st.pop().edges:
                for f in e.link_faces:
                    if f in un:un.discard(f);st.append(f);isl.append(f)
        vv=[v.co for f in isl for v in f.verts];dm=max(max(v[i] for v in vv)-min(v[i] for v in vv) for i in range(3))
        if dm<size:dl+=isl
    bmesh.ops.delete(b,geom=dl,context="FACES");b.to_mesh(q.data);b.free();return q
def shell(body,names,l):
    """slim the closed outer panels first and hide the inside afterwards, so thin panels do not tear"""
    ok=[i for i,n in enumerate(names) if n in("carpaint","outdoor_plastic","Transparent_Glass","Architectural_Glass","chrome_red","red_glass","chrome_orage","plastic_mat")];q=dup(body,[p.index for p in body.data.polygons if p.material_index in ok or p.material_index>=len(names)],"sh"+l)
    b=bmesh.new();b.from_mesh(q.data);bmesh.ops.remove_doubles(b,verts=b.verts,dist=.004);b.to_mesh(q.data);b.free();slim(q,{"1":9000,"2":2600}[l]);print("shell",l,tri(q));q=dup(q,seen(q,True,[]),"sv"+l);q=slim(small(q,{"1":.12,"2":.30}[l]),{"1":4000,"2":1300}[l]);print("  seen",tri(q));return q
def plainwheels(base,W,names,l):
    """simple tyre, rim and hub for models whose wheels do not slim down"""
    V0=[];F0=[];M0=[];n=18 if l=="1" else 10;ty=names.index("outdoor_plastic");rim=names.index("kuze_nova");dk=names.index("outdoor_plastic")
    for x,z,r,y,h in W:
        s=1 if y>0 else -1;prof=[(r*.66,-h),(r*.94,-h),(r,-h*.6),(r,h*.6),(r*.94,h),(r*.72,h),(r*.68,h*.62),(r*.2,h*.70),(0,h*.70)];b=len(V0)
        for q,(a,t) in enumerate(prof):V0+=[(x+math.cos(2*math.pi*i/n)*a,y+s*t,z+math.sin(2*math.pi*i/n)*a) for i in range(n)]
        for q in range(len(prof)-1):
            for i in range(n):
                j=(i+1)%n;f=(b+q*n+i,b+q*n+j,b+(q+1)*n+j,b+(q+1)*n+i);F0.append(f if s<0 else f[::-1]);M0.append(ty if q<5 else dk if q==6 and i%3==0 else rim)
    me=bpy.data.meshes.new("pw");me.from_pydata(V0,[],F0)
    for m in base.data.materials:me.materials.append(m)
    me.polygons.foreach_set("material_index",M0);o=bpy.data.objects.new("pw",me);bpy.context.collection.objects.link(o);return o
def tyres(rims,W,names,n1,l):
    """grooved tyres do not slim down, so the distant bike gets smooth ones"""
    slim(small(rims,.03),n1);V0=[];F0=[];n=28 if l=="1" else 16;t=[i for i,q in enumerate(names) if q.startswith("Satin Black") or q.startswith("Seat Suede")][0]
    for x,z,r,y,h in W:
        pr=[(r*.775,-h*.62),(r*.86,-h*.88),(r*.935,-h*.80),(r*.985,-h*.45),(r,0),(r*.985,h*.45),(r*.935,h*.80),(r*.86,h*.88),(r*.775,h*.62)];b=len(V0)
        for a,q in pr:V0+=[(x+math.cos(2*math.pi*i/n)*a,y+q,z+math.sin(2*math.pi*i/n)*a) for i in range(n)]
        for q in range(len(pr)-1):
            for i in range(n):j=(i+1)%n;F0.append((b+q*n+i,b+(q+1)*n+i,b+(q+1)*n+j,b+q*n+j))
    me=bpy.data.meshes.new("ty");me.from_pydata(V0,[],F0)
    for m in rims.data.materials:me.materials.append(m)
    me.polygons.foreach_set("material_index",[t]*len(F0));b=bmesh.new();b.from_mesh(rims.data);b.from_mesh(me);bmesh.ops.triangulate(b,faces=b.faces);b.to_mesh(rims.data);b.free();return rims
def pack(R):
    """index the corners; wheels carry their wheel number so the shader can spin them"""
    u,inv=np.unique(R,axis=0,return_inverse=True);inv=inv.ravel();order=np.full(len(u),-1);k=0;idx=np.empty(len(inv),np.int64)
    for i,v in enumerate(inv):
        if order[v]<0:order[v]=k;k+=1
        idx[i]=order[v]
    w=np.empty_like(u);w[order]=u;return w,idx
def main():
    only=sys.argv[3:] or [c for c in V if os.path.exists(os.path.join(SRC,c,V[c].get("file","scene.gltf")))]
    for car in only:
        out,res=build(car);lod={}
        for l,parts in res.items():
            P=[]
            for i,p in enumerate(parts):
                wi=np.array(PARTS[id(p)][1],np.int32).reshape(-1,1)
                if i==len(parts)-1:
                    for n,w in enumerate(out["wheels"]):
                        dd=np.abs(p[:,0]/2000-w[0])<w[2]*1.2;dd&=True if out["kind"] in(6,8) else (np.sign(p[:,1])==np.sign(w[3]));wi[dd]=n+1
                P.append(np.hstack([p[:,:12],wi,p[:,12:]]))
            Q=np.vstack(P);g=np.repeat((Q[::3,11]==2),3);Q=np.vstack([Q[~g],Q[g]]);v,ix=pack(Q);lod[l]=(v,ix,int((~g).sum()))
        for l,(v,ix,solid) in lod.items():
            blob=[];h=dict(name=car,n=len(v),i=len(ix),solid=solid,uv=v.shape[1]>13,**out);blob=v[:,0:3].astype("<i2").tobytes()+v[:,3:6].astype("i1").tobytes()+np.hstack([v[:,6:13]]).astype("u1").tobytes();blob+=(b"\0"*(len(blob)%2)+v[:,13:15].astype("<u2").tobytes()) if v.shape[1]>13 else b"";blob+=b"\0"*(-len(blob)%4)+ix.astype("<u2" if len(v)<65536 else "<u4").tobytes();j=json.dumps(h).encode();j+=b" "*(-(len(j)+4)%4);raw=struct.pack("<I",len(j))+j+blob;f=os.path.join(OUT,f"{car}_{l}.bin");open(f,"wb").write(gzip.compress(raw,9,mtime=0));print(car,"lod",l,"tris",len(ix)//3,"verts",len(v),"kB",os.path.getsize(f)//1024,flush=True)
        print({k:([[round(a,2) for a in w] for w in v] if k=="wheels" else v) for k,v in out.items()})
main()

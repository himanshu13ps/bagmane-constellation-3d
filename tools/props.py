"""Vehicles, palms, grown trees, lamps."""
import bpy,math,random
import numpy as np
from lib import MB,Wall,wbox
from mathutils import Vector,Matrix,Euler
def wheel(M,x,y,r,w):
    s=1 if y>0 else -1;M.cyl((x,y-w/2*s,r),(x,y+w/2*s,r),r,"rubber",18,cap=True);M.cyl((x,y+w/2*s,r),(x,y+(w/2+.012)*s,r),r*.62,"chrome",12,cap=True)
def car(name,st,paint,wb,r=.32,W=.86):
    """st: stations (x, half width, floor z, belt z, roof z, roof half width, glazed)"""
    M=MB(name);R=[]
    for x,w,zb,zs,zr,wr,g in st:
        R.append([(x,0,zb),(x,w*.86,zb),(x,w*.99,zb+(zs-zb)*.35),(x,w,zb+(zs-zb)*.72),(x,w*.955,zs),(x,wr,zr-.02 if zr>zs+.1 else zr),(x,wr*.55,zr+(.045 if zr>zs+.1 else .02)),(x,0,zr+(.06 if zr>zs+.1 else .03))])
    n=len(R[0])
    for i in range(len(R)-1):
        for sg in(1,-1):
            for j in range(n-1):
                a,b,c,d=R[i][j],R[i+1][j],R[i+1][j+1],R[i][j+1];q=[(p[0],p[1]*sg,p[2]) for p in((a,b,c,d) if sg<0 else (d,c,b,a))]
                m=paint;g0,g1=st[i][6],st[i+1][6];cab0,cab1=st[i][4]>st[i][3]+.1,st[i+1][4]>st[i+1][3]+.1
                if j==4 and g0=="s" and cab0 and cab1:m="car_glass"
                if j>=5 and cab0!=cab1:m="car_glass"
                if j<=1:m="rubber"
                M.quad(*q,m)
    for e,k in((0,1),(-1,0)):
        for sg in(1,-1):
            for j in range(1,n-2):
                a,b,c=R[e][j],R[e][j+1],(R[e][0][0],0,(R[e][1][2]+R[e][4][2])/2);p=[(q[0],q[1]*sg,q[2]) for q in(a,b,c)];M.quad(p[0],p[1],p[2],p[2],paint)
    f=st[-1];b=st[0]
    for sg in(1,-1):
        for x in wb:
            M.cyl((x,sg*(W-.25),r),(x,sg*(W+.012),r),r*1.17,"rubber",20,cap=True);wheel(M,x,sg*(W-.08),r,.2)
        zh=f[2]+(f[3]-f[2])*.72;M.abox(f[0]-.05,sg*f[1]*.70,zh-.06,.14,.34,.13,"headlamp");zt=b[2]+(b[3]-b[2])*.72;M.abox(b[0]+.05,sg*b[1]*.74,zt-.06,.14,.28,.16,"taillamp")
        M.abox(st[len(st)//2+1][0]+.25,sg*(W+.09),st[0][3]+.02,.12,.17,.12,paint)
    M.abox(f[0]+.0,0,f[2]+.17,.05,.9,.18,"rubber");M.abox(b[0]-.0,0,b[2]+.3,.05,.5,.12,"paint_white")
    return M
def fleet(C):
    out={}
    hatch=lambda c:car("hatch_"+c,[(-1.80,.70,.35,.72,.74,.6,""),(-1.72,.80,.25,.92,1.0,.66,""),(-1.50,.84,.2,.95,1.44,.60,"s"),(-.55,.86,.18,.93,1.52,.62,""),(-.48,.86,.18,.93,1.52,.62,"s"),(.38,.86,.18,.90,1.46,.60,""),(1.02,.85,.18,.88,.90,.72,""),(1.60,.80,.22,.74,.76,.66,""),(1.82,.66,.3,.58,.60,.55,"")],"car_"+c,(-1.18,1.2))
    sedan=lambda c:car("sedan_"+c,[(-2.18,.70,.35,.76,.78,.6,""),(-2.08,.82,.25,.93,.95,.72,""),(-1.55,.86,.2,.95,.97,.76,""),(-.95,.87,.18,.93,1.40,.60,"s"),(-.30,.88,.18,.92,1.47,.62,""),(-.22,.88,.18,.92,1.47,.62,"s"),(.52,.88,.18,.90,1.42,.60,""),(1.18,.87,.18,.87,.89,.74,""),(1.90,.82,.22,.74,.76,.68,""),(2.18,.68,.3,.58,.60,.56,"")],"car_"+c,(-1.33,1.38),W=.88)
    suv=lambda c:car("suv_"+c,[(-2.05,.80,.42,.95,.98,.7,""),(-1.98,.88,.32,1.08,1.2,.72,""),(-1.80,.90,.28,1.08,1.68,.70,"s"),(-.62,.91,.26,1.06,1.76,.72,""),(-.54,.91,.26,1.06,1.76,.72,"s"),(.45,.91,.26,1.04,1.70,.70,""),(.98,.90,.26,1.04,1.07,.80,""),(1.85,.87,.32,.96,.98,.76,""),(2.08,.76,.42,.74,.76,.66,"")],"car_"+c,(-1.28,1.32),.37,.90)
    van=lambda c:car("van_"+c,[(-2.7,.90,.4,1.05,1.1,.8,""),(-2.65,.95,.35,1.15,2.3,.82,"s"),(-1.2,.96,.33,1.15,2.42,.84,""),(-1.1,.96,.33,1.15,2.42,.84,"s"),(.4,.96,.33,1.15,2.40,.84,""),(.5,.96,.33,1.15,2.40,.84,"s"),(1.35,.96,.33,1.12,2.30,.82,""),(2.15,.94,.33,1.1,1.13,.8,""),(2.6,.84,.42,.85,.87,.72,"")],"car_"+c,(-1.6,1.75),.37,.95)
    out[0]=[hatch(c) for c in "wwsrbg"];out[1]=[sedan(c) for c in "wwskgn"];out[2]=[suv(c) for c in "wwksgr"];out[5]=[van("w")]
    # auto-rickshaw
    M=MB("auto_rickshaw");M.abox(-.45,0,.32,1.5,1.3,.55,"auto_green");M.abox(.65,0,.32,.75,.95,.5,"auto_green");M.abox(1.05,0,.45,.22,.62,.62,"auto_green")
    M.prism([(-1.2,-.62),(.55,-.60),(.72,-.45),(.72,.45),(.55,.60),(-1.2,.62)],1.42,1.68,"auto_yellow","auto_yellow","rubber");M.abox(-1.17,0,.85,.06,1.24,.6,"auto_yellow");M.abox(.88,0,.95,.04,.95,.55,"car_glass")
    for x,y in((-1.15,.6),(-1.15,-.6),(.55,.57),(.55,-.57),(.0,.6),(.0,-.6)):M.abox(x,y,.8,.06,.05,.65,"rubber")
    M.abox(-.75,0,.85,.4,1.1,.35,"rubber");[wheel(M,-.72,s*.52,.21,.13) for s in(1,-1)];wheel(M,1.05,.02,.21,.12);M.cyl((1.16,0,.78),(1.2,0,.78),.1,"headlamp",12,cap=True);out[3]=[M]
    # city bus
    for nm,c in(("bus_blue","bus_blue"),("bus_white","car_w")):
        M=MB(nm);P=[(-5.8,-1.2),(5.6,-1.2),(5.8,-1.0),(5.8,1.0),(5.6,1.2),(-5.8,1.2)];M.prism(P,.4,1.35,c);M.prism([(x*.997,y*.985) for x,y in P],1.35,2.55,"car_glass");M.prism(P,2.55,3.15,c,"paint_white");M.prism(P,.38,.4,None,None,"rubber")
        for x in(-4.6,-3.2,-1.8,-.4,1,2.4,3.8):[M.abox(x,s*1.195,1.3,.12,.03,1.3,c) for s in(1,-1)]
        for x in(-3.6,3.7):[wheel(M,x,s*1.08,.5,.3) for s in(1,-1)]
        for s in(1,-1):M.abox(5.8,s*.85,.75,.06,.35,.2,"headlamp");M.abox(-5.8,s*.95,.8,.06,.2,.35,"taillamp")
        out.setdefault(4,[]).append(M)
    M=MB("scooter");[M.cyl((x,-.05,.25),(x,.05,.25),.25,"rubber",16,cap=True) for x in(-.6,.62)];M.abox(-.35,0,.3,.9,.3,.35,"car_g");M.abox(-.3,0,.65,.75,.28,.12,"rubber");M.abox(.42,0,.3,.12,.34,.6,"car_r");M.cyl((.45,-.32,1.0),(.45,.32,1.0),.02,"rubber",6);M.cyl((.55,0,.3),(.42,0,1.0),.03,"chrome",6);out[6]=[M]
    R={k:[m.build(C) for m in v] for k,v in out.items()}
    import bmesh
    for k in(0,1,2,5):          # weld the lofted shells and shade smoothly, keeping real creases sharp
        for o in R[k]:
            bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.002);bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
            for f in bm.faces:f.smooth=True
            for e in bm.edges:e.smooth=not(len(e.link_faces)!=2 or e.calc_face_angle(0)>math.radians(42) or e.link_faces[0].material_index!=e.link_faces[1].material_index)
            bm.to_mesh(o.data);bm.free()
    return R
def lamp(C):
    M=MB("street_lamp");M.cyl((0,0,0),(0,0,8.2),.09,"metal_grey",10,.055);M.cyl((0,0,8.1),(1.9,0,8.6),.045,"metal_grey",8);M.abox(2.1,0,8.52,.75,.28,.1,"metal_grey");M.abox(2.1,0,8.50,.6,.22,.03,"lamp_glow");M.abox(0,0,0,.35,.35,.35,"concrete");return M.build(C)
def palm(C,name,seed,h=7.5):
    rg=random.Random(seed);M=MB(name);p=Vector((0,0,0));lean=Vector((rg.uniform(-.05,.05),rg.uniform(-.05,.05),1))
    for i in range(10):q=p+lean.normalized()*h/10;lean.x*=.9;lean.y*=.9;M.cyl(p,q,.19-.006*i,"bark",10,.185-.006*i);p=q
    for i in range(26):
        a=i*2.4+rg.uniform(-.2,.2);el=1.15-1.75*(i/26);L=rg.uniform(2.5,3.1);q=p.copy();d=Vector((math.cos(a)*math.cos(el),math.sin(a)*math.cos(el),math.sin(el)));s=Vector((-math.sin(a),math.cos(a),0))
        for k in range(16):
            n=q+d*L/16;d.z-=.085;d.normalize();w=.62*math.sin(math.pi*min(1,(k+2.2)/18))**.7
            up=s.cross(d)
            for sg in(1,-1):
                t=(d*.55+s*sg*.9-up*.28).normalized()*w;hw=d*.045
                M.quad(tuple(q-hw),tuple(q+hw),tuple(q+hw*.4+t),tuple(q-hw*.4+t),"palm_leaf")
            M.cyl(q,n,.02,"palm_leaf",3);q=n
    return M.build(C)
def grown(C,name,seed,h,rx,rz,trunk,twigs,n,leafmat,barkmat,shell=.55):
    """Tree grown from scanned twigs: trunk + limbs + twigs spread through an ellipsoid crown."""
    rg=np.random.default_rng(seed);M=MB(name+"_wood");top=h-rz*1.15;M.cyl((0,0,0),(0,0,top),trunk,"bark",12,trunk*.7);cz=h-rz
    cl=[]
    for i in range(16):
        u=rg.normal(size=3);u/=np.linalg.norm(u);u[2]=u[2]*.8+.1;e=u*np.array([rx,rx,rz])*rg.uniform(.45,.8)+np.array([0,0,cz]);m=np.array([0,0,top])*.5+e*.5+rg.normal(size=3)*.25;m[2]=max(m[2],top*.98)
        M.cyl((0,0,top*rg.uniform(.85,1)),tuple(m),trunk*.5,"bark",7,trunk*.28);M.cyl(tuple(m),tuple(e),trunk*.28,"bark",6,.03);cl.append(e)
    wood=M.build(C)
    T=[]
    for t in twigs:
        me=t.data;v=np.empty(len(me.vertices)*3,np.float32);me.vertices.foreach_get("co",v);ls=np.empty(len(me.loops),np.int32);me.loops.foreach_get("vertex_index",ls);lt=np.empty(len(me.polygons),np.int32);me.polygons.foreach_get("loop_total",lt);mi=np.empty(len(me.polygons),np.int32);me.polygons.foreach_get("material_index",mi);uv=np.empty(len(me.loops)*2,np.float32);me.uv_layers[0].data.foreach_get("uv",uv);T.append((v.reshape(-1,3),ls,lt,mi,uv))
    V,Ls,Lt,Mi,Uv=[],[],[],[],[];off=0
    for i in range(n):
        u=rg.normal(size=3);u/=np.linalg.norm(u);r=rg.uniform(shell,1)**.6
        if u[2]<-.45 and rg.random()<.7:u[2]*=-1
        lump=1+.16*math.sin(u[0]*4+seed)+.14*math.sin(u[1]*5+seed*2)+.1*math.sin(u[2]*6);p=u*np.array([rx,rx,rz])*r*lump+np.array([0,0,cz])
        v,ls,lt,mi,uv=T[rg.integers(len(T))];out=Vector((u[0],u[1],u[2]*.5+.35)).normalized();q=(out.to_track_quat("Y","Z").to_matrix()@Euler((rg.uniform(-.5,.5),rg.uniform(-.8,.8),rg.uniform(-.6,.6))).to_matrix());s=rg.uniform(.8,1.25)
        V.append((v*s)@np.array(q).T+p);Ls.append(ls+off);Lt.append(lt);Mi.append(mi);Uv.append(uv);off+=len(v)
    me=bpy.data.meshes.new(name);V=np.concatenate(V).astype(np.float32);Ls=np.concatenate(Ls).astype(np.int32);Lt=np.concatenate(Lt).astype(np.int32)
    me.vertices.add(len(V));me.vertices.foreach_set("co",V.ravel());me.loops.add(len(Ls));me.loops.foreach_set("vertex_index",Ls);me.polygons.add(len(Lt));me.polygons.foreach_set("loop_start",np.concatenate([[0],np.cumsum(Lt)[:-1]]).astype(np.int32));me.polygons.foreach_set("material_index",np.concatenate(Mi).astype(np.int32))
    me.uv_layers.new(name="UVMap").data.foreach_set("uv",np.concatenate(Uv));me.update(calc_edges=True)
    for m in twigs[0].data.materials:me.materials.append(leafmat if "leaves" in m.name else m)
    o=bpy.data.objects.new(name,me);C.objects.link(o)
    with bpy.context.temp_override(active_object=o,object=o,selected_objects=[o,wood],selected_editable_objects=[o,wood]):bpy.ops.object.join()
    return o

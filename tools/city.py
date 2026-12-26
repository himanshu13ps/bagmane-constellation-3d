"""Ground, roads, viaducts, context buildings and instancing."""
import bpy,math,random
import numpy as np
from lib import *
PAL=[(.70,.68,.62),(.72,.66,.52),(.66,.55,.40),(.70,.60,.36),(.62,.42,.30),(.50,.22,.14),(.70,.70,.70),(.60,.64,.66),(.55,.62,.50),(.72,.50,.38),(.44,.42,.40),(.75,.73,.69),(.66,.46,.44)]
def layer(C,name,tri,z,mat):
    V,F=tri
    if not F:return
    me=bpy.data.meshes.new(name);v=np.zeros((len(V),3),np.float32);v[:,:2]=V;v[:,2]=z;me.vertices.add(len(V));me.vertices.foreach_set("co",v.ravel());f=np.array(F,np.int32);me.loops.add(f.size);me.loops.foreach_set("vertex_index",f.ravel());me.polygons.add(len(f));me.polygons.foreach_set("loop_start",np.arange(0,f.size,3,dtype=np.int32));me.update(calc_edges=True);me.materials.append(bpy.data.materials[mat]);o=bpy.data.objects.new(name,me);C.objects.link(o);return o
def ground(C,W):
    T=W["tri"];me=bpy.data.meshes.new("Ground");s=7000;me.from_pydata([(-s,-s,0),(s,-s,0),(s,s,0),(-s,s,0)],[],[(0,1,2,3)]);me.materials.append(bpy.data.materials["g_base"]);C.objects.link(bpy.data.objects.new("Ground",me))
    for k,z,m in(("dirt",.03,"g_dirt"),("grass",.05,"g_grass"),("forest",.06,"g_forest"),("parking",.07,"g_parking"),("plaza",.12,"g_plaza"),("foot",.10,"g_walk"),("road",.09,"g_asphalt"),("walk",.24,"g_walk"),("median",.28,"g_grass"),("pitch",.13,"pitch_green"),("pool",.14,"pool_water"),("water",.05,"water")):layer(C,k.title(),T[k],z,m)
    M=MB("Kerbs")
    for k,z in(("walk",.24),("median",.28)):
        for poly in W[k]:
            for r in poly:
                for i in range(len(r)):
                    a,b=r[i-1],r[i]
                    if math.dist(a,b)>.05:M.quad((*a,0),(*b,0),(*b,z),(*a,z),"kerb")
    M.build(C)
    M=MB("Road markings")
    for x,y,a,l,w in W["marks"]:
        c,s=math.cos(a),math.sin(a);p=[(x+u*c-v*s,y+u*s+v*c,.105) for u,v in((-l/2,-w/2),(l/2,-w/2),(l/2,w/2),(-l/2,w/2))];M.quad(*p,"marking")
    M.build(C);M=MB("Compound walls")
    for l in W["walls"]:
        for a,b in zip(l,l[1:]):
            if math.dist(a,b)>.3:w=Wall(a,b);wbox(M,w,0,w.L,0,1.9,-.1,.1,"concrete",True);wbox(M,w,0,w.L,1.9,2.0,-.16,.16,"paint_white",True)
    M.build(C)
def sweep(M,pts,prof,mats):
    """Sweep a closed cross-section [(offset, dz)] along pts [(x,y,z)]."""
    R=[]
    for i,p in enumerate(pts):
        a,b=pts[max(0,i-1)],pts[min(len(pts)-1,i+1)];l=math.hypot(b[0]-a[0],b[1]-a[1]) or 1;nx,ny=(b[1]-a[1])/l,-(b[0]-a[0])/l;R.append([(p[0]+nx*o,p[1]+ny*o,p[2]+dz) for o,dz in prof])
    u=0
    for i in range(len(R)-1):
        d=math.dist(pts[i][:2],pts[i+1][:2])
        for j in range(len(prof)):
            k=(j+1)%len(prof);w=math.dist(prof[j],prof[k]);M.quad(R[i][j],R[i+1][j],R[i+1][k],R[i][k],mats[j%len(mats)],((u,0),(u+d,0),(u+d,w),(u,w)))
        u+=d
def flyover(C,W):
    M=MB("Outer Ring Road flyover");H=5.4
    for f in W["fly"]:
        P=[(x,y,z+.1) for x,y,z,_ in f];sweep(M,P,[(-H,0),(-H,1),(-H-.25,1),(-H-.25,-1.3),(-H*.5,-2.0),(H*.5,-2.0),(H+.25,-1.3),(H+.25,1),(H,1),(H,0)],["concrete"]*9+["g_asphalt"])
        acc=99
        for i in range(1,len(P)-1):
            a,b=P[i-1],P[i+1];an=math.atan2(b[1]-a[1],b[0]-a[0]);acc+=math.dist(P[i][:2],P[i-1][:2])
            if f[i][3]:
                if acc>26:acc=0;M.abox(P[i][0],P[i][1],0,1.8,3.2,P[i][2]-2,"concrete_col",an);M.abox(P[i][0],P[i][1],P[i][2]-3.2,2.2,7.5,1.3,"concrete_col",an)
            elif P[i][2]>1.2:
                for sg in(1,-1):
                    q=[(P[j][0]-math.sin(an)*(H+.2)*sg,P[j][1]+math.cos(an)*(H+.2)*sg) for j in(i,i+1)];z0,z1=P[i][2]-1,P[i+1][2]-1;c=[(*q[0],0),(*q[1],0),(*q[1],z1),(*q[0],z0)];M.quad(*(c if sg<0 else c[::-1]),"concrete",((0,0),(4,0),(4,z1),(0,z0)))
    M.build(C);M=MB("Flyover markings")
    for f in W["fly"]:
        for i in range(0,len(f)-1):
            a,b=f[i],f[i+1];an=math.atan2(b[1]-a[1],b[0]-a[0])
            for o in(-1.8,1.8,-5.1,5.1):
                if abs(o)<2 and i%2:continue
                nx,ny=-math.sin(an),math.cos(an);t=.07;M.quad((a[0]+nx*(o-t),a[1]+ny*(o-t),a[2]+.115),(b[0]+nx*(o-t),b[1]+ny*(o-t),b[2]+.115),(b[0]+nx*(o+t),b[1]+ny*(o+t),b[2]+.115),(a[0]+nx*(o+t),a[1]+ny*(o+t),a[2]+.115),"marking")
    M.build(C)
def resample(l,s):
    r=[];acc=0
    for a,b in zip(l,l[1:]):
        d=math.dist(a,b);t=acc
        while t<d:r.append((a[0]+(b[0]-a[0])*t/d,a[1]+(b[1]-a[1])*t/d));t+=s
        acc=t-d
    return r
def metro(C,W):
    A,B=[resample(l,4) for l in W["metro"][:2]];Bn=np.array(B);P=[]
    for a in A:
        d=np.hypot(Bn[:,0]-a[0],Bn[:,1]-a[1]);j=d.argmin();b=B[j] if d[j]<12 else a;P.append(((a[0]+b[0])/2,(a[1]+b[1])/2,15.6))
    for _ in range(3):P=[P[0]]+[tuple((P[i-1][k]+P[i][k]*2+P[i+1][k])/4 for k in range(3)) for i in range(1,len(P)-1)]+[P[-1]]
    Q=[]   # OSM traces the line over one carriageway; the real viaduct stands in the median, 8.3 m to the right
    for i,p in enumerate(P):
        a,b=P[max(0,i-1)],P[min(len(P)-1,i+1)];l=math.dist(a[:2],b[:2]) or 1;Q.append((p[0]+(b[1]-a[1])/l*8.3,p[1]-(b[0]-a[0])/l*8.3,p[2]))
    P=Q
    M=MB("Namma Metro viaduct");sweep(M,P,[(-4.4,0),(-4.4,1.25),(-4.7,1.25),(-4.7,-.4),(-2.2,-2.1),(2.2,-2.1),(4.7,-.4),(4.7,1.25),(4.4,1.25),(4.4,0)],["concrete"])
    for o in(-2.9,-1.45,1.45,2.9):sweep(M,P,[(o-.04,.35),(o+.04,.35),(o+.04,.2),(o-.04,.2)],["metal_grey"])
    for o in(-2.17,2.17):sweep(M,P,[(o-1.1,.2),(o+1.1,.2),(o+1.1,0),(o-1.1,0)],["concrete_col"])
    for i in range(3,len(P)-1,7):
        x,y,z=P[i];an=math.atan2(P[i+1][1]-P[i-1][1],P[i+1][0]-P[i-1][0]);M.cyl((x,y,0),(x,y,z-3.2),1.0,"concrete_col",20);M.cyl((x,y,z-4.8),(x,y,z-3.1),1.0,"concrete_col",20,1.7);M.abox(x,y,z-3.2,2.2,6.6,1.15,"concrete_col",an)
    M.build(C)
    k=min(range(len(P)),key=lambda i:math.dist(P[i][:2],(-300,90)));M=MB("Metro train")
    for c in range(6):
        i=k-12+c*5+ (0);a,b=P[i],P[i+5];an=math.atan2(b[1]-a[1],b[0]-a[0]);x=(a[0]+b[0])/2+math.sin(an)*2.17;y=(a[1]+b[1])/2-math.cos(an)*2.17;L=19.3
        q=lambda u,v:(x+u*math.cos(an)-v*math.sin(an),y+u*math.sin(an)+v*math.cos(an));S=lambda u,v:[q(-u,-v),q(u,-v),q(u,v),q(-u,v)]
        M.prism(S(L/2,1.42),16.5,17.4,"silver_panel");M.prism(S(L/2-.02,1.40),17.4,18.5,"car_glass");M.prism(S(L/2,1.42),18.5,19.4,"silver_panel","metal_grey");M.prism(S(L/2,1.44),17.25,17.42,"purple");M.prism(S(L/2-2,1.2),16.05,16.5,"rubber");M.prism(S(2.2,.9),19.4,19.75,"metal_grey","metal_grey")
        for u in(-7,-2.4,2.4,7):[M.abox(*q(u,s*1.43),16.5,1.5,.04,2.3,"silver_panel",an) for s in(1,-1)]
    M.build(C)
def house(M,b,near):
    P=ccw(b["p"]);H,n=b["h"],max(1,b["n"]);rg=random.Random(b["s"]);col=rg.choice(PAL);acc=rg.choice(PAL);M.col=col;fh=H/n;W=walls(P)
    apt=b["c"]=="apt"
    M.prism(P,0,H,"paint",None);M.ngon([(x,y,H) for x,y in P],"roof")
    lon=max(W,key=lambda w:w.L)
    for w in W:
        M.col=col;wbox(M,w,0,w.L,H-.12,H+.95,-.2,.03,"paint",True)
        if not near or w.L<1.8:continue
        M.col=acc
        for f in range(1,n+1):wbox(M,w,0,w.L,f*fh-.16,f*fh,0,.09,"paint")
        k=int(w.L/3.3)
        if k<1:continue
        bal=apt or (w is lon and rg.random()<.75);bw=w.L/k
        for f in range(n):
            z=f*fh+.95;bi=set(range(rg.randint(0,1),k,2 if apt else 3)) if bal and f>0 else set()
            if not apt and f==0 and w is lon:
                M.col=(.12,.06,.03);wbox(M,w,bw*.3,bw*.3+1.1,0.05,2.2,0,.05,"paint")
            for i in range(k):
                if rg.random()<.16:continue
                c=(i+.5)*bw;ww=1.5 if rg.random()<.7 else .9
                if i in bi:
                    e=min(bw*.46,1.7);M.col=acc;wbox(M,w,c-e,c+e,f*fh-.14,f*fh+.02,0,1.25,"paint")
                    if rg.random()<.5:wbox(M,w,c-e,c+e,f*fh+.02,f*fh+.95,1.13,1.25,"paint",True)
                    else:
                        for q in(.3,.6,.95):wbox(M,w,c-e,c+e,f*fh+q,f*fh+q+.05,1.18,1.23,"alu_dark",True)
                    wq(M,w,c-1,c+1,f*fh+.05,f*fh+2.25,.025,"window");continue
                wq(M,w,c-ww/2,c+ww/2,z,z+1.25,.03,"window");wbox(M,w,c-.03,c+.03,z,z+1.25,.03,.07,"alu_white")
                for A in((c-ww/2-.06,c-ww/2,z-.05,z+1.3),(c+ww/2,c+ww/2+.06,z-.05,z+1.3)):wbox(M,w,*A,0,.08,"alu_white")
                M.col=col;wbox(M,w,c-ww/2-.2,c+ww/2+.2,z+1.38,z+1.46,0,.5,"paint")
                if rg.random()<.12:x,y=w.xy(c+ww/2+.5,.22);M.abox(x,y,z+.1,.8,.32,.6,"paint_white",math.atan2(w.t[1],w.t[0]))
    # rooftop: stair head, tanks, sheet awning
    cx=sum(p[0] for p in P)/len(P);cy=sum(p[1] for p in P)/len(P);an=math.atan2(lon.t[1],lon.t[0]);a=abs(area2(P))/2;s=min(3.4,math.sqrt(a)*.35)
    c,d=math.cos(an),math.sin(an);sx=math.sqrt(a)*.2;M.col=col;hx,hy=cx+sx*c,cy+sx*d
    if a>45:
        M.abox(hx,hy,H,s,s,2.5,"paint",an,"roof")
        for i in range(1 if a<200 else 3):
            tx,ty=(hx,hy) if i==0 else (cx-sx*c*(i*.9),cy-sx*d*(i*.9));z=H+2.5 if i==0 else H+.5;m=rg.choice(("tank_black","tank_black","paint_white","paint_white"));M.cyl((tx,ty,z),(tx,ty,z+1.25),.62,m,12);M.cyl((tx,ty,z+1.25),(tx,ty,z+1.5),.62,m,12,.22,True)
        if rg.random()<.3:M.col=rg.choice([(.10,.20,.34),(.32,.10,.07),(.30,.32,.33)]);M.abox(cx-sx*c,cy-sx*d,H+2.4,math.sqrt(a)*.45,math.sqrt(a)*.55,.08,"paint",an)
        elif rg.random()<.25:
            for i in range(2):
                ox=(i-.5)*1.3;px,py=cx-sx*c-ox*d,cy-sx*d+ox*c;M.quad(*[(px+u*c-v*d,py+u*d+v*c,H+(.4 if v<0 else .95)) for u,v in((-1.9,-.5),(1.9,-.5),(1.9,.5),(-1.9,.5))],"solar",((0,0),(4,0),(4,2),(0,2)))
def office(C,b):
    P=ccw(b["p"]);H=b["h"];rg=random.Random(b["s"]);i=b["id"];M=MB(b["name"] or f"Office {i}");n=max(2,b["n"])
    dell=i in(150582724,150582730);st="ribbon" if dell else rg.choice(["ribbon","ribbon","curtain","curtain","frame"])
    if i==1065104467:st="curtain"
    clad="white_panel" if dell else rg.choice(["white_panel","silver_panel","grey_panel","beige_metal","tan_panel","yellow_stone","red_panel"]);g="glass_dark" if i==1065104467 else rg.choice(["glass_blue","glass_teal","glass_green","glass_dark"])
    M.prism(offset(P,-.12),0,H,"glass_dark_sp");z0=min(5,H*.18)
    far=math.hypot(P[0][0],P[0][1])>520;bay=5 if far else 2.0
    for w in walls(P):
        wbox(M,w,0,w.L,0,z0,-.1,.12,"grey_granite")
        if st=="ribbon" or w.L<5:ribbon(M,w,0,w.L,z0,H,max(1,n-1),clad,g,.5,.28,bay)
        elif st=="curtain":
            e=min(3,w.L*.12);wbox(M,w,0,e,z0,H,-.1,.5,clad);wbox(M,w,w.L-e,w.L,z0,H,-.1,.5,clad);curtain(M,w,e,w.L-e,z0,H,max(1,n-1),0,bay,g,sph=.25,fin=None)
        else:punched(M,w,0,w.L,z0,H,max(1,n-1),max(1,round(w.L/4)),2.4,(H-z0)/max(1,n-1)*.6,clad,g,cross=False)
    a=max(walls(P),key=lambda w:w.L);roof(M,P,H,1.2,clad,math.atan2(a.t[1],a.t[0]),abs(area2(P))/2>250);M.build(C)
def misc(M,b):
    P=ccw(b["p"]);H=b["h"];rg=random.Random(b["s"])
    if b["c"]=="roof":
        M.prism(P,H,H+.25,"metal_grey","metal_grey","metal_grey");[M.cyl((x,y,0),(x,y,H),.12,"metal_grey",8) for x,y in offset(P,-.5)]
    elif b["c"]=="const":
        for f in range(1,b["n"]+1):M.prism(P,f*3.6-.25,f*3.6,"concrete","concrete","concrete")
        a,q=max(walls(P),key=lambda w:w.L),offset(P,-1);xs=[p[0] for p in P];ys=[p[1] for p in P];x=min(xs)
        while x<max(xs):
            y=min(ys)
            while y<max(ys):
                if inside(x,y,q):M.abox(x,y,0,.6,.6,b["n"]*3.6+1,"concrete_col")
                y+=6.5
            x+=6.5
    else:
        M.col=rg.choice(PAL);M.prism(P,0,H,"paint");c=rg.choice([(.10,.20,.34),(.34,.34,.35),(.30,.12,.08)]);M.col=c;Q=offset(P,.5);M.prism(Q,H,H+.3,"paint","paint")
        for w in walls(P):
            k=int(w.L/4.5)
            for i in range(k):
                M.col=rg.choice([(.32,.34,.36),(.10,.16,.24),(.4,.38,.34)]);wq(M,w,(i+.12)*w.L/k,(i+.88)*w.L/k,.1,3,.03,"paint" if rg.random()<.6 else "window")
                if b["c"]=="retail":M.col=rg.choice([(.5,.05,.04),(.05,.16,.42),(.62,.42,.04),(.06,.30,.14),(.6,.6,.6)]);wbox(M,w,(i+.06)*w.L/k,(i+.94)*w.L/k,3.1,4,0,.18,"paint")
def buildings(C,W):
    tiles={};M2=MB("Sheds, shops and sites")
    for b in W["bld"]:
        if b["id"]==472634019:b["h"],b["n"],b["c"]=4.8,1,"roof"
        if b["c"] in("house","apt"):
            x,y=b["p"][0]
            if b["c"]=="apt" and b["n"]>=9:M=MB(b["name"] or f"Tower {b['id']}");house(M,b,True);M.build(C);continue
            k=(int(x//250),int(y//250));house(tiles.setdefault(k,MB(f"Houses {k[0]},{k[1]}")),b,math.hypot(x,y)<900)
        elif b["c"]=="office":office(C,b)
        else:misc(M2,b)
    M2.build(C);[m.build(C) for m in tiles.values()]
def far(C):
    """Low-detail city beyond the mapped square, so the horizon is never empty."""
    M=MB("Distant city");rg=random.Random(3)
    for _ in range(9000):
        a=rg.random()*6.283;r=1010*math.sqrt(2)*.72+rg.random()**1.3*4200;x,y=r*math.cos(a),r*math.sin(a)
        if abs(x)<1030 and abs(y)<1030:continue
        M.col=rg.choice(PAL);t=rg.random();h=rg.uniform(5,14) if t<.95 else rg.uniform(30,62);s=rg.uniform(9,20) if t<.95 else rg.uniform(20,30);an=rg.choice([-.35,-.2,1.2]);M.abox(x,y,0,s,s*rg.uniform(.6,1.2),h,"paint",an,"roof")
        if h>25:
            for f in range(int(h/3.2)):M.abox(x,y,f*3.2+1.2,s+.1,s*.55,1.4,"window",an)
    M.build(C)
def scatter(C,name,src,pts,rot,sc,mir=None):
    """One geometry-nodes instancer: src object on points with per-point rotation and scale."""
    if not len(pts):return
    me=bpy.data.meshes.new(name);p=np.array(pts,np.float32);me.vertices.add(len(p));me.vertices.foreach_set("co",p.ravel())
    r=np.zeros((len(p),3),np.float32);r[:,2]=rot;a=me.attributes.new("rot","FLOAT_VECTOR","POINT");a.data.foreach_set("vector",r.ravel());a=me.attributes.new("sc","FLOAT","POINT");a.data.foreach_set("value",np.array(sc,np.float32)*np.ones(len(p),np.float32));o=bpy.data.objects.new(name,me);C.objects.link(o)
    g=bpy.data.node_groups.new("Scatter "+name,"GeometryNodeTree");g.interface.new_socket("Geometry",in_out="INPUT",socket_type="NodeSocketGeometry");g.interface.new_socket("Geometry",in_out="OUTPUT",socket_type="NodeSocketGeometry");N=g.nodes.new;L=g.links.new
    i,ou,m2p,ins,oi,ar,asc=N("NodeGroupInput"),N("NodeGroupOutput"),N("GeometryNodeMeshToPoints"),N("GeometryNodeInstanceOnPoints"),N("GeometryNodeObjectInfo"),N("GeometryNodeInputNamedAttribute"),N("GeometryNodeInputNamedAttribute")
    oi.inputs["Object"].default_value=src;oi.inputs["As Instance"].default_value=True;ar.data_type="FLOAT_VECTOR";ar.inputs["Name"].default_value="rot";asc.data_type="FLOAT";asc.inputs["Name"].default_value="sc";e=N("FunctionNodeEulerToRotation")
    L(i.outputs[0],m2p.inputs[0]);L(m2p.outputs[0],ins.inputs["Points"]);L(oi.outputs["Geometry"],ins.inputs["Instance"]);L(ar.outputs[0],e.inputs[0]);L(e.outputs[0],ins.inputs["Rotation"]);L(asc.outputs[0],ins.inputs["Scale"]);L(ins.outputs[0],ou.inputs[0]);mo=o.modifiers.new("Scatter","NODES");mo.node_group=g;return o

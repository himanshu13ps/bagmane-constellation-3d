"""Mesh toolkit: walls, curtain glazing, punched windows, ribbons, prisms. Units: metres."""
import bpy,math,random
import numpy as np
from mathutils import Vector
class MB:
    def __init__(s,name):s.name=name;s.v=[];s.f=[];s.m=[];s.uv=[];s.r=[];s.c=[];s.mats=[];s.mi={};s.rng=random.Random(name);s.col=(1,1,1)
    def mat(s,n):
        if n not in s.mi:s.mi[n]=len(s.mats);s.mats.append(n)
        return s.mi[n]
    def quad(s,a,b,c,d,m,uv=None,r=None):
        i=len(s.v);s.v+=[a,b,c,d];s.f.append((i,i+1,i+2,i+3));s.m.append(s.mat(m))
        s.uv.append(uv or ((0,0),(1,0),(1,1),(0,1)));s.r.append(s.rng.random() if r is None else r);s.c.append(s.col)
    def ngon(s,p,m,r=None):
        i=len(s.v);s.v+=p;s.f.append(tuple(range(i,i+len(p))));s.m.append(s.mat(m));s.uv.append(tuple((q[0],q[1]) for q in p));s.r.append(s.rng.random() if r is None else r);s.c.append(s.col)
    def prism(s,poly,z0,z1,side,top=None,bot=None):
        poly=ccw(poly);n=len(poly);u=0
        for i in range(n):
            a,b=poly[i],poly[(i+1)%n];l=math.dist(a,b)
            if side:s.quad((a[0],a[1],z0),(b[0],b[1],z0),(b[0],b[1],z1),(a[0],a[1],z1),side,((u,z0),(u+l,z0),(u+l,z1),(u,z1)))
            u+=l
        if top:s.ngon([(x,y,z1) for x,y in poly],top)
        if bot:s.ngon([(x,y,z0) for x,y in reversed(poly)],bot)
    def cyl(s,p,q,r,m,n=14,r2=None,cap=False):
        p,q=Vector(p),Vector(q);d=(q-p).normalized();a=d.orthogonal().normalized();b=d.cross(a);r2=r if r2 is None else r2;L=(q-p).length
        A=[p+(a*math.cos(t)+b*math.sin(t))*r for t in [2*math.pi*i/n for i in range(n)]];B=[q+(a*math.cos(t)+b*math.sin(t))*r2 for t in [2*math.pi*i/n for i in range(n)]]
        for i in range(n):
            j=(i+1)%n;u0,u1=2*math.pi*r*i/n,2*math.pi*r*(i+1)/n
            s.quad(tuple(A[i]),tuple(A[j]),tuple(B[j]),tuple(B[i]),m,((u0,0),(u1,0),(u1,L),(u0,L)),r=.5)
        if cap:s.ngon([tuple(x) for x in B],m)
    def abox(s,cx,cy,z0,sx,sy,sz,m,ang=0,top=None):
        c,sn=math.cos(ang),math.sin(ang)
        s.prism([(cx+x*c-y*sn,cy+x*sn+y*c) for x,y in((-sx/2,-sy/2),(sx/2,-sy/2),(sx/2,sy/2),(-sx/2,sy/2))],z0,z0+sz,m,top or m,m)
    def build(s,coll,smooth=False):
        me=bpy.data.meshes.new(s.name);n=len(s.v)
        me.vertices.add(n);me.vertices.foreach_set("co",np.array(s.v,np.float32).ravel())
        ln=np.array([len(f) for f in s.f],np.int32);st=np.concatenate([[0],np.cumsum(ln)[:-1]]).astype(np.int32)
        me.loops.add(int(ln.sum()));me.loops.foreach_set("vertex_index",np.concatenate([np.array(f,np.int32) for f in s.f]) if len(set(ln))>1 else np.array(s.f,np.int32).ravel())
        me.polygons.add(len(ln));me.polygons.foreach_set("loop_start",st)
        me.polygons.foreach_set("material_index",np.array(s.m,np.int32))
        me.update(calc_edges=True)
        uv=me.uv_layers.new(name="UVMap");uv.data.foreach_set("uv",np.array([c for f in s.uv for q in f for c in q],np.float32))
        a=me.attributes.new("rnd","FLOAT","FACE");a.data.foreach_set("value",np.array(s.r,np.float32))
        a=me.attributes.new("col","FLOAT_COLOR","FACE");a.data.foreach_set("color",np.array([(*c,1) for c in s.c],np.float32).ravel())
        for m in s.mats:me.materials.append(bpy.data.materials[m])
        me.validate();o=bpy.data.objects.new(s.name,me);coll.objects.link(o)
        if smooth:me.shade_smooth()
        return o
def area2(p):return sum(p[i-1][0]*p[i][1]-p[i][0]*p[i-1][1] for i in range(len(p)))
def ccw(p):
    p=[tuple(q[:2]) for q in p];return p if area2(p)>0 else p[::-1]
class Wall:
    """Vertical wall frame: u along, z up, d outward."""
    def __init__(s,a,b):
        s.a=a;s.L=math.dist(a,b);s.t=((b[0]-a[0])/s.L,(b[1]-a[1])/s.L);s.n=(s.t[1],-s.t[0])
    def p(s,u,z,d=0):return (s.a[0]+s.t[0]*u+s.n[0]*d,s.a[1]+s.t[1]*u+s.n[1]*d,z)
    def xy(s,u,d=0):return s.p(u,0,d)[:2]
def walls(poly):
    poly=ccw(poly);return [Wall(poly[i],poly[(i+1)%len(poly)]) for i in range(len(poly))]
def offset(poly,d):
    """Offset a CCW polygon outward by d (mitred)."""
    poly=ccw(poly);n=len(poly);r=[]
    for i in range(n):
        A=Wall(poly[i-1],poly[i]);B=Wall(poly[i],poly[(i+1)%n])
        mx,my=A.n[0]+B.n[0],A.n[1]+B.n[1];k=mx*A.n[0]+my*A.n[1]
        k=max(k,.35);r.append((poly[i][0]+mx*d/k,poly[i][1]+my*d/k))
    return r
def rounded(poly,idx,rad,n=8):
    poly=ccw(poly);r=[]
    for i,p in enumerate(poly):
        if i not in idx:r.append(p);continue
        a,b=Vector(poly[i-1]),Vector(poly[(i+1)%len(poly)]);p=Vector(p);u=(a-p).normalized();v=(b-p).normalized();h=u.angle(v)/2
        t=rad/math.tan(h);c=p+(u+v).normalized()*(rad/math.sin(h));s=p+u*t-c;e=p+v*t-c;an=math.atan2(s.y,s.x);sw=math.atan2(e.y,e.x)-an
        while sw>math.pi:sw-=2*math.pi
        while sw<-math.pi:sw+=2*math.pi
        r+=[(c.x+rad*math.cos(an+sw*k/n),c.y+rad*math.sin(an+sw*k/n)) for k in range(n+1)]
    return r
def wbox(M,w,u0,u1,z0,z1,d0,d1,m,back=False,r=None):
    P=w.p
    M.quad(P(u0,z0,d1),P(u1,z0,d1),P(u1,z1,d1),P(u0,z1,d1),m,((u0,z0),(u1,z0),(u1,z1),(u0,z1)),r)
    M.quad(P(u0,z0,d0),P(u0,z0,d1),P(u0,z1,d1),P(u0,z1,d0),m,((d0,z0),(d1,z0),(d1,z1),(d0,z1)),r)
    M.quad(P(u1,z0,d1),P(u1,z0,d0),P(u1,z1,d0),P(u1,z1,d1),m,((d1,z0),(d0,z0),(d0,z1),(d1,z1)),r)
    M.quad(P(u0,z1,d1),P(u1,z1,d1),P(u1,z1,d0),P(u0,z1,d0),m,((u0,d1),(u1,d1),(u1,d0),(u0,d0)),r)
    M.quad(P(u0,z0,d0),P(u1,z0,d0),P(u1,z0,d1),P(u0,z0,d1),m,((u0,d0),(u1,d0),(u1,d1),(u0,d1)),r)
    if back:M.quad(P(u1,z0,d0),P(u0,z0,d0),P(u0,z1,d0),P(u1,z1,d0),m,((u1,z0),(u0,z0),(u0,z1),(u1,z1)),r)
def wq(M,w,u0,u1,z0,z1,d,m,r=None):
    P=w.p;M.quad(P(u0,z0,d),P(u1,z0,d),P(u1,z1,d),P(u0,z1,d),m,((u0,z0),(u1,z0),(u1,z1),(u0,z1)),r)
def bar(M,w,a,b,t,d0,d1,m):
    """Slanted bar on a wall from (u,z) a to b, thickness t."""
    dx,dz=b[0]-a[0],b[1]-a[1];l=math.hypot(dx,dz);nx,nz=-dz/l*t/2,dx/l*t/2;P=w.p
    c=[(a[0]-nx,a[1]-nz),(b[0]-nx,b[1]-nz),(b[0]+nx,b[1]+nz),(a[0]+nx,a[1]+nz)]
    if (c[1][0]-c[0][0])*(c[2][1]-c[0][1])-(c[1][1]-c[0][1])*(c[2][0]-c[0][0])<0:c=c[::-1]
    M.quad(*[P(u,z,d1) for u,z in c],m,tuple(c))
    for i in range(4):
        p,q=c[i],c[(i+1)%4];M.quad(P(*p,d0),P(*q,d0),P(*q,d1),P(*p,d1),m)
def curtain(M,w,u0,u1,z0,z1,n,d=0,bay=1.5,glass="glass_blue",sp=None,mull="alu_dark",mw=.06,md=.1,sph=.28,h=True,fin=None,find=.45,finw=.1,finskip=None,hm=None):
    k=max(1,round((u1-u0)/bay));fh=(z1-z0)/n;bw=(u1-u0)/k;sp=sp or glass+"_sp"
    for f in range(n):
        a=z0+f*fh;b=a+fh*sph
        for i in range(k):
            x=u0+i*bw
            if sph>0:wq(M,w,x,x+bw,a,b,d,sp)
            wq(M,w,x,x+bw,b,a+fh,d,glass)
        if h:
            wbox(M,w,u0,u1,a-.04,a+.04,d,d+md*.8,hm or mull)
            if sph>0:wbox(M,w,u0,u1,b-.03,b+.03,d,d+md*.6,mull)
    for i in range(k+1):
        x=u0+i*bw;wbox(M,w,x-mw/2,x+mw/2,z0,z1,d,d+md,mull)
        if fin:
            for f in range(n):
                if finskip and finskip(x,f):continue
                wbox(M,w,x-finw/2,x+finw/2,z0+f*fh,z0+(f+1)*fh,d+md,d+find,fin)
def punched(M,w,u0,u1,z0,z1,n,k,ww,wh,m,glass="glass_blue",frame="alu_white",rec=.35,sill=None,d=0,cross=True):
    fh=(z1-z0)/n;bw=(u1-u0)/k;sill=(fh-wh)/2 if sill is None else sill
    for f in range(n):
        a=z0+f*fh;b=a+sill;c=b+wh;e=a+fh
        wq(M,w,u0,u1,a,b,d,m);wq(M,w,u0,u1,c,e,d,m)
        x=u0
        for i in range(k):
            l=u0+i*bw+(bw-ww)/2;r=l+ww
            wq(M,w,x,l,b,c,d,m);x=r;P=w.p;q=d-rec
            M.quad(P(l,b,q),P(l,b,d),P(l,c,d),P(l,c,q),m);M.quad(P(r,b,d),P(r,b,q),P(r,c,q),P(r,c,d),m)
            M.quad(P(l,b,d),P(l,b,q),P(r,b,q),P(r,b,d),m);M.quad(P(l,c,q),P(l,c,d),P(r,c,d),P(r,c,q),m)
            wq(M,w,l,r,b,c,q,glass)
            if frame:
                t=.07
                for A in((l,l+t,b,c),(r-t,r,b,c),(l,r,b,b+t),(l,r,c-t,c))+(((l+ww*.3-t/2,l+ww*.3+t/2,b,c),(l,r,b+wh*.22-t/2,b+wh*.22+t/2)) if cross else ()):wbox(M,w,*A,q,q+.07,frame)
        wq(M,w,x,u1,b,c,d,m)
def ribbon(M,w,u0,u1,z0,z1,n,m,glass="glass_blue",band=.48,proj=.3,bay=1.6,mull="alu_dark",lip=None):
    fh=(z1-z0)/n
    for f in range(n):
        a=z0+f*fh;b=a+fh*band;wbox(M,w,u0,u1,a,b,-.1,proj,m)
        if lip:wbox(M,w,u0,u1,b-.12,b+.02,proj,proj+.12,lip)
        k=max(1,round((u1-u0)/bay));bw=(u1-u0)/k
        for i in range(k):
            wq(M,w,u0+i*bw,u0+(i+1)*bw,b,a+fh,0,glass)
            if i:wbox(M,w,u0+i*bw-.03,u0+i*bw+.03,b,a+fh,0,.06,mull)
def stripes(M,w,u0,u1,z0,z1,n,bay=3.1,tan="tan_panel",dark="bronze_dark",glass="glass_dark",pier=.5,phase=None):
    k=max(1,round((u1-u0)/bay));bw=(u1-u0)/k;fh=(z1-z0)/n;rg=M.rng
    for i in range(k):
        x=u0+i*bw;p=bw*pier*rg.choice((.8,1,1,1.25));wbox(M,w,x,x+p,z0,z1,-.1,.4,tan)
        for f in range(n):
            a=z0+f*fh;wq(M,w,x+p,x+bw,a,a+fh*.36,.06,dark);wq(M,w,x+p,x+bw,a+fh*.36,a+fh,0,glass)
            wbox(M,w,x+p,x+bw,a+fh*.36-.05,a+fh*.36+.05,0,.12,"alu_dark");wbox(M,w,x+p,x+bw,a+fh*.72,a+fh*.72+.06,0,.08,"alu_dark")
def frame(M,w,u0,u1,z0,z1,t,d0,d1,m):
    for A in((u0,u0+t,z0,z1),(u1-t,u1,z0,z1),(u0+t,u1-t,z0,z0+t),(u0+t,u1-t,z1-t,z1)):wbox(M,w,*A,d0,d1,m,back=True)
def rail(M,poly,z,h=1.1,m="alu_white",closed=True):
    W=walls(poly) if closed else [Wall(poly[i],poly[i+1]) for i in range(len(poly)-1)]
    for w in W:
        for q in(.35,.7,h):wbox(M,w,0,w.L,z+q-.03,z+q+.03,-.03,.03,m,True)
        k=max(1,int(w.L/1.8))
        for i in range(k+1):wbox(M,w,i*w.L/k-.03,i*w.L/k+.03,z,z+h,-.03,.03,m,True)
def inside(x,y,p):
    c=False
    for i in range(len(p)):
        a,b=p[i-1],p[i]
        if (a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:c=not c
    return c
def roof(M,poly,z,par=1.2,wall="paint_white",ang=0,plant=True,solar=0,scr=None):
    """Roof slab, parapet, and rooftop plant."""
    poly=ccw(poly);M.ngon([(x,y,z) for x,y in poly],"roof")
    inn=offset(poly,-.35)
    for a,b in((walls(poly),0),):
        for w in a:
            wbox(M,w,0,w.L,z-.3,z+par,-.35,.02,wall,True)
    if not plant:return
    c,s=math.cos(ang),math.sin(ang);xs=[p[0] for p in poly];ys=[p[1] for p in poly];rg=M.rng;safe=offset(poly,-4)
    A=abs(area2(poly))/2;used=[]
    def fit(x,y,sx,sy):
        for i in(-1,1):
            for j in(-1,1):
                if not inside(x+i*sx/2*c-j*sy/2*s,y+i*sx/2*s+j*sy/2*c,safe):return False
        return all(math.hypot(x-a,y-b)>(max(sx,sy)+q)*.56 for a,b,q in used)
    def tryp(sx,sy,fn,cnt,tries=60):
        k=0
        for _ in range(tries*cnt):
            if k>=cnt:break
            x,y=rg.uniform(min(xs),max(xs)),rg.uniform(min(ys),max(ys))
            if fit(x,y,sx,sy):used.append((x,y,max(sx,sy)));fn(x,y);k+=1
    def core(x,y):
        M.abox(x,y,z,9,7,4.2,wall,ang,"roof");M.abox(x+3*c,y+3*s,z+4.2,3,4,1.6,wall,ang)
    def chill(x,y):
        M.abox(x,y,z+.5,6.5,2.4,2.3,"metal_grey",ang)
        for q in(-2.2,-.75,.75,2.2):M.cyl((x+q*c,y+q*s,z+2.8),(x+q*c,y+q*s,z+3.1),.62,"bronze_dark",12,cap=True)
    def tank(x,y):M.cyl((x,y,z+.6),(x,y,z+2.9),1.25,"paint_white",16,cap=True)
    def duct(x,y):M.abox(x,y,z+.4,14,1.1,.9,"metal_grey",ang)
    def sol(x,y):
        for i in range(5):
            o=(i-2)*2.3;px,py=x-o*s,y+o*c;ax=(c*6,s*6);b=(-s*.9,c*.9)
            q=[(px-ax[0]-b[0],py-ax[1]-b[1],z+.5),(px+ax[0]-b[0],py+ax[1]-b[1],z+.5),(px+ax[0]+b[0],py+ax[1]+b[1],z+1.05),(px-ax[0]+b[0],py-ax[1]+b[1],z+1.05)]
            M.quad(*q,"solar",((0,0),(12,0),(12,2),(0,2)))
    if solar:tryp(13,12,sol,solar)
    tryp(9,7,core,2 if A>2500 else 1);tryp(7,3,chill,max(2,int(A/650)));tryp(14,2,duct,int(A/900));tryp(3,3,tank,2+int(A/1500))

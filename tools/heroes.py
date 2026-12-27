"""The Bagmane Constellation buildings. Footprints from OpenStreetMap, facades modelled from photographs."""
import math
from lib import *
def shade(poly,d):return offset(poly,d)
def lerp(a,b,t):return(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t)
def text(coll,s,w,u,z,h,d,mat,align="LEFT",stand=None,M=None):
    c=bpy.data.curves.new("sign_"+s,"FONT");c.body=s;c.size=h;c.extrude=.12;c.align_x=align;c.offset=.02*h
    o=bpy.data.objects.new("sign_"+s,c);o.location=w.p(u,z,d);o.rotation_euler=(math.pi/2,0,math.atan2(w.t[1],w.t[0]));c.materials.append(bpy.data.materials[mat]);coll.objects.link(o)
    if stand and M:
        for i in range(5):M.cyl(w.p(u-stand/2+i*stand/4,z-2.2,d-.5),w.p(u-stand/2+i*stand/4,z+h*.7,d-.3),.07,"alu_dark",6)
    return o
def colonnade(M,w,u0,u1,z0,z1,n,s,d,m="concrete_col"):
    for i in range(n):
        u=u0+(u1-u0)*i/max(1,n-1);x,y=w.xy(u,d);M.abox(x,y,z0,s,s,z1-z0,m,math.atan2(w.t[1],w.t[0]))
def longang(p):
    w=max(walls(p),key=lambda w:w.L);return math.atan2(w.t[1],w.t[0])
# ------------------------------------------------------------------ TAURUS 3
def taurus3(C,F):
    M=MB("Taurus 3");bar=ccw([(47,48),(59,74),(155,31),(136,-11),(80,14),(84,41)]);H=52;ang=math.atan2(-43,96)
    M.prism(offset(bar,-.12),0,H,"bronze_dark")
    for w in walls(bar):
        mx,my=w.xy(w.L/2)
        if inside(*w.xy(w.L/2,2),[(40,3),(77,-3),(84,41),(47,48)]):continue
        south=w.L>55 and w.n[1]<0;west=w.L<32 and w.n[0]<0
        wbox(M,w,0,w.L,0,5.2,-.1,.12,"bronze_dark")
        if south:
            stripes(M,w,0,w.L,30,H,5.5 and 5);ribbon(M,w,3,w.L-1,6,30,6,"grey_panel","glass_dark",.52,1.6,1.7);wbox(M,w,2.6,w.L-.6,5.2,6,-.1,1.9,"bronze_soffit");curtain(M,w,3,w.L-2,.3,5.2,1,.15,2.4,"glass_clear",sph=0)
            colonnade(M,w,4,w.L-2,0,5.4,9,.8,1.1)
        elif west:
            # stripes nearest the north corner, blank bronze-tan return beside the glass box
            u=w.L*.62;a,b=(u,w.L) if math.dist(w.xy(w.L),(59,74))>1 else (0,w.L-u);s=(b,w.L) if a==0 else (0,a)
            stripes(M,w,min(s),max(s),0,H,13);wbox(M,w,a,b,0,H,-.1,.42,"tan_panel")
        else:stripes(M,w,0,w.L,5.2,H,12);[wbox(M,w,i*w.L/14,i*w.L/14+1.2,0,5.2,0,.4,"tan_panel") for i in range(14)]
    roof(M,bar,H,1.4,"bronze_dark",ang)
    G=rounded([(40,3),(77,-3),(84,41),(47,48)],[0,1,3],5,8);z0,z1=9.6,53.8
    M.prism(offset(G,-.25),z0,z1,"glass_dark_sp");n=11
    def skip(x,f):return (f==2 and x>9) or (f==8 and 6<x<26)
    for w in walls(G):
        if inside(*w.xy(w.L/2,1.5),bar) or w.n[0]>.75 and w.xy(0)[1]>20:continue
        curtain(M,w,0,w.L,z0,z1,n,0,1.45,"glass_teal" if False else "glass_blue",fin="bronze_dark" if w.L>8 else None,find=.26,finw=.09,finskip=skip,sph=.2)
    M.prism(offset(G,1.5),z0-.9,z0,"bronze_soffit","bronze_soffit","bronze_soffit");roof(M,G,z1,1.0,"alu_dark",ang,True)
    lob=[lerp(p,(66,24),.38) for p in [(40,3),(77,-3),(84,41),(47,48)]]
    for w in walls(lob):curtain(M,w,0,w.L,0,z0-.9,1,0,3,"glass_clear",sph=0);wq(M,w,0,w.L,0,z0-1,-2.5,"warm_strip")
    P=ccw([(42.6,5),(74.6,.2),(81,38.6),(49,45)])
    for w in walls(P):
        k=5 if w.L>30 else 5
        for i in range(k):x,y=w.xy(w.L*i/k);M.abox(x,y,0,1.7,1.7,z0-.8,"beige_stone",math.atan2(w.t[1],w.t[0]))
    w=[w for w in walls([(40,3),(77,-3),(84,41),(47,48)]) if w.n[0]<-.8][0];text(C,"RAIN TREE",w,w.L*.30,z1+2.6,2.6,-1.2,"sign_black","CENTER",12,M);text(C,"TAURUS 3",w,w.L*.30,z1+1.2,1.0,-1.2,"sign_black","CENTER")
    M.build(C)
# ------------------------------------------------------------------ TAURUS 1
def taurus1(C,F):
    M=MB("Taurus 1");P=ccw(F["taurus1"]);H=49;ang=longang(P);M.prism(offset(P,-.12),0,H,"glass_dark_sp")
    for w in walls(P):
        L=w.L;north=w.n[1]>.5;south=w.n[1]<-.5
        wbox(M,w,0,L,0,8.4,-.1,.55,"terracotta_tile")
        k=int(L/9)
        for i in range(k):
            u=(i+.5)*L/k;wbox(M,w,u-2.6,u+2.6,5.2,6.6,.5,.6,"alu_dark");[wbox(M,w,u-2.6,u+2.6,5.3+q*.3,5.42+q*.3,.6,.72,"terracotta_tile") for q in range(4)]
            if i%3==1:wq(M,w,u-1.6,u+1.6,0,3.4,.57,"glass_dark")
        ribbon(M,w,0,L,8.4,H,10,"silver_panel","glass_blue",.5,.32,1.7)
        def fg(u0,u1,z0,z1,deep=False):
            if deep:
                wq(M,w,u0,u1,z0,z1,.36,"glass_dark");frame(M,w,u0,u1,z0,z1,1.1,0,1.5,"terracotta_tile");curtain(M,w,u0+1.1,u1-1.1,z0+1.1,z1-1.1,2,.38,1.7,"glass_blue",sph=0)
            else:
                curtain(M,w,u0+1.3,u1-1.3,z0+1.3,z1-1.3,max(1,round((z1-z0)/4)),1.0,1.6,"glass_blue",sph=0);frame(M,w,u0,u1,z0,z1,1.4,0,1.45,"terracotta_tile")
        if north:   # u runs east -> west
            fg(1.2,14,19,46);fg(30,47,33.5,44,True);fg(L-27,L-3,19,46.6)
            wbox(M,w,14,L*.55,8.4,12.4,0,1.0,"terracotta_tile");wbox(M,w,L*.42,L*.42+9,0,6.2,0,4.5,"terracotta_tile");curtain(M,w,L*.42+.8,L*.42+8.2,0,5.2,1,4.55,1.8,"glass_clear",sph=0)
        elif south:fg(4,24,19,46);fg(44,62,33.5,44,True)
        elif w.n[0]>0:fg(L-9,L-1.2,19,46);[wbox(M,w,4,L-12,8.4+f*4.06,8.4+f*4.06+.9,0,1.5,"silver_panel") for f in range(10)]
        else:fg(L*.3,L*.72,24,46)
    roof(M,P,H,.6,"silver_panel",ang)
    can=offset(P,2.0);ins=offset(P,-3.5)
    for a,b in zip(walls(can),walls(ins)):
        c=[(*a.xy(0),H+3.2),(*a.xy(a.L),H+3.2),(*b.xy(b.L),H+3.2),(*b.xy(0),H+3.2)];M.quad(*c,"silver_panel");M.quad(*[(x,y,z-.35) for x,y,z in c[::-1]],"silver_panel");wbox(M,a,0,a.L,H+2.85,H+3.2,-.05,.02,"silver_panel")
        for i in range(int(a.L/4)):M.cyl((*a.xy(i*4+1,-2.4),H),(*a.xy(i*4+1,-2.4),H+3),.14,"alu_dark",6)
    M.build(C)
# ------------------------------------------------------------------ TAURUS 2
def taurus2(C,F):
    M=MB("Taurus 2");P=ccw(F["taurus2"]);H=50.5;ang=math.atan2(-13,55);M.prism(offset(P,-.12),0,H,"glass_dark_sp")
    for w in walls(P):
        L=w.L;ax,ay=w.a;wbox(M,w,0,L,0,8,-.1,.4,"grey_granite")
        k=max(1,int(L/8))
        for i in range(k):wq(M,w,(i+.18)*L/k,(i+.82)*L/k,.5,6.5,.42,"glass_dark")
        step=abs(L-math.dist((132,-157),(135,-145)))<1.2 and w.n[0]<0
        if step:continue
        ribbon(M,w,0,L,8,H,10,"lilac_panel","glass_blue",.5,.32,1.7)
        for u0 in ([L*.45] if L>20 else []):wbox(M,w,u0,u0+3.5,8,H+1.5,0,.6,"lilac_panel")
    # projecting glass box with terracotta trim, wrapping the north-west corner
    nw=min(P,key=lambda p:math.dist(p,(90,-147)));i=P.index(nw);N_=Wall(P[i-1],nw);W_=Wall(nw,P[(i+1)%len(P)])
    a=N_.xy(N_.L-22);b=nw;c=W_.xy(15);dd=(a[0]+c[0]-b[0],a[1]+c[1]-b[1]);B=offset([a,b,c,dd],2.0)
    for w in walls(B):
        curtain(M,w,0,w.L,25.5,46.5,5,0,1.7,"glass_clear" if False else "glass_blue",sph=.3);wbox(M,w,0,w.L,24.2,25.5,-.3,.25,"terracotta_tile");wbox(M,w,0,w.L,46.5,47.6,-.3,.25,"terracotta_tile")
        for q in(0,w.L-.8):wbox(M,w,q,q+.8,24.2,47.6,-.2,.25,"terracotta_tile")
    M.prism(B,24.2,24.4,None,None,"white_panel");M.prism(B,47.3,47.6,None,"roof")
    # blue glass stair tower and terracotta fin in the notch
    T=ccw([(130.8,-157.2),(133.9,-145),(142,-147),(139,-159)]);M.prism(offset(T,-.1),0,56,"glass_dark_sp","roof")
    for w in walls(T):curtain(M,w,0,w.L,.2,56,14,0,1.5,"glass_blue",sph=.12);wbox(M,w,0,w.L,56,57,-.3,.2,"white_panel")
    S=ccw([(132.6,-144.6),(146,-147.9),(146.7,-145.2),(133.3,-141.9)]);M.prism(S,0,46.5,"terracotta_tile","terracotta_tile")
    for w in walls(S):
        if w.L<4:[wbox(M,w,.7,w.L-.7,5+f*4,7.2+f*4,0,.05,"glass_dark") for f in range(10)]
    # entrance canopy
    w=Wall((132,-157),(90,-147));wbox(M,w,3,12,6.2,6.6,0,7,"glass_clear",True);[M.cyl((*w.xy(u,6.4),0),(*w.xy(u,6.4),6.2),.18,"alu_white",10) for u in(3.6,11.4)]
    roof(M,P,H,1.5,"lilac_panel",ang);M.build(C)
# ------------------------------------------------------------------ TAURUS 4
def taurus4(C,F):
    M=MB("Taurus 4");P=ccw(F["taurus4"]);H=50;z0=8.5;n=10;M.prism(offset(P,-.15),z0,H,"glass_dark_sp");fh=(H-z0)/n
    core=offset(P,-3.2) if False else [lerp(p,(195,-45),.0) for p in P]
    M.prism(offset(P,1.0),z0-1,z0,"bronze_soffit","bronze_soffit","bronze_soffit")
    for w in walls(P):
        L=w.L;curve=L<9;glassy=curve or w.n[0]<-.5
        if curve:
            curtain(M,w,0,L,z0,H,n,0,1.45,"glass_sky",mull="alu_dark",sph=0);[wbox(M,w,0,L,z0+f*fh-.22,z0+f*fh+.22,0,.32,"tan_panel") for f in range(n+1)]
            for f in range(n):
                if M.rng.random()<.8:wbox(M,w,L/2-.06,L/2+.06,z0+f*fh,z0+(f+1)*fh,.05,.5,"tan_panel")
        elif glassy:
            curtain(M,w,0,L,z0,H,n,0,1.5,"glass_sky",sph=0);k=round(L/1.5)
            for f in range(n+1):wbox(M,w,0,L,z0+f*fh-.22,z0+f*fh+.22,0,.32,"tan_panel")
            for f in range(n):
                for i in range(k+1):
                    if (i+f*2)%4!=1:wbox(M,w,i*L/k-.07,i*L/k+.07,z0+f*fh,z0+(f+1)*fh,.05,.55,"tan_panel")
        else:
            curtain(M,w,0,L,z0,H,n,0,1.5,"glass_dark",sph=.25,mull="alu_dark");k=round(L/3)
            for i in range(k+1):wbox(M,w,i*L/k-.32,i*L/k+.32,z0-.5,H+.6,0,.75,"tan_panel")
            for f in range(0,n+1,2):wbox(M,w,0,L,z0+f*fh-.2,z0+f*fh+.2,0,.6,"bronze_dark")
    # recessed double-height ground floor with a colonnade
    I=offset(P,-.01);acc=0
    for w in walls(P):
        g=Wall(w.xy(0,-3),w.xy(w.L,-3))
        curtain(M,g,0,g.L,0,z0-1,2,0,2.6,"glass_clear",sph=0,mull="tan_panel")
        s=-acc%7.5
        while s<w.L:M.cyl((*w.xy(s,-.7),0),(*w.xy(s,-.7),z0-1),.5,"beige_stone",14);s+=7.5
        acc+=w.L
    roof(M,P,H,1.3,"tan_panel",math.atan2(-24,53),solar=2)
    for x,y,a,l,t in((207,8,-.41,24,15),(186,-88,-.20,20,17)):
        M.abox(x,y,H,l,t,4.6,"bronze_dark",a);[M.abox(x,y,H+.4+q*.5,l+.3,t+.3,.16,"metal_grey",a) for q in range(8)]
    w=[w for w in walls(P) if w.L>40 and w.n[0]<-.5][0];text(C,"JACARANDA",w,w.L*.5,H+1.7,2.0,-1,"alu_white","CENTER",10,M)
    M.build(C)
# ------------------------------------------------------------------ VIRGO
def virgo(C,F):
    M=MB("Virgo");t="terracotta"
    def framed(w,z0,z1,n,b=1.1,d=1.0,g="glass_blue"):
        frame(M,w,0,w.L,z0,z1,b,-.4,d,t);curtain(M,w,b,w.L-b,z0+b,z1-b,n,0,1.55,g,sph=0)
    def box(P,z0,z1,n,style,top=True):
        P=ccw(P);M.prism(offset(P,-.45),z0,z1,"glass_dark_sp");M.ngon([(x,y,z0) for x,y in reversed(P)],"white_panel")
        for w in walls(P):
            s=style(w)
            if s=="g":framed(w,z0,z1,n)
            elif s=="p":punched(M,w,0,w.L,z0,z1,n,max(1,round(w.L/4.15)),2.3,2.35,t)
            else:wq(M,w,0,w.L,z0,z1,0,t)
        if top:M.ngon([(x,y,z1) for x,y in P],"roof")
        else:
            for w in walls(P):wq(M,w,0,w.L,z1-.01,z1,0,t)
    def terrace(P,z0,z1):
        q=offset(P,-3.2)
        for w in walls(q):curtain(M,w,0,w.L,z0,z1,1,0,1.6,"glass_dark",sph=.2);
        for w in walls(offset(P,-1.6)):
            k=max(2,int(w.L/7));[M.abox(*w.xy(w.L*i/k),z0,1,1,z1-z0,"concrete_col",math.atan2(w.t[1],w.t[0])) for i in range(k)]
        rail(M,offset(P,-.35),z0)
    A=[(-45,94.4),(-17,89),(-7,142),(-35,147.4)];B=[(-80,101),(-51.5,95.6),(-43.5,136.5),(-72,142)];Cn=[(-62,140),(-11,153),(3,151),(14,205),(-48,217)]
    E=lambda w:w.n[0]>.7;S=lambda w:w.n[1]<-.7;Wst=lambda w:w.n[0]<-.7
    # A: south-east tower on tall granite columns
    a1=offset(A,.0);box(a1,12.2,27.2,3,lambda w:"g" if E(w) else("p" if S(w) else "b"));terrace(a1,27.2,30.6)
    a2=[(x-.6+(1 if y<100 else 0),y-(1.6 if y<100 else 0)) for x,y in A];box(a2,30.6,51.4,5,lambda w:"g" if S(w) else("p" if E(w) else "b"),False);roof(M,a2,51.4,.9,t,-.19)
    w=[w for w in walls(A) if E(w)][0]
    for d in(-1.4,-9.5):colonnade(M,w,1.5,w.L-1.5,0,12.2,7,1.7,d)
    cr=offset(A,-11);M.prism(cr,0,12.2,"grey_granite")
    for q in walls(cr):curtain(M,q,1,q.L-1,.2,6,1,.1,2.4,"glass_clear",sph=0)
    # B: south-west tower
    M.prism(offset(B,-2),0,8,"grey_granite");box(B,8,27.2,5,lambda w:"g" if S(w) else("p" if Wst(w) else "b"));terrace(B,27.2,30.6)
    b2=[(x+.8,y-(1.6 if y<110 else 0)) for x,y in B];box(b2,30.6,44.4,3,lambda w:"p" if S(w) else("g" if Wst(w) else "b"),False);roof(M,b2,44.4,.9,t,-.19)
    # C: north block
    Cq=ccw(Cn);M.prism(offset(Cq,-.8),0,10.4,"grey_granite")
    for q in walls(offset(Cq,-.8)):
        for i in range(int(q.L/6)):wq(M,q,i*6+1,i*6+5,6.4,7.6,.02,"glass_dark")
    box(Cq,10.4,27.2,4,lambda w:"p" if E(w) or Wst(w) else("g" if w.n[1]>.7 else "p"));terrace(Cq,27.2,30.6)
    c2=offset(Cq,.0);box(c2,30.6,47.4,4,lambda w:"g" if E(w) or Wst(w) else "p",False);roof(M,c2,47.4,.9,t,-.19)
    # recessed glass link
    K=[(-52,101),(-44,99.5),(-34,150),(-44,152)]
    for q in walls(K):curtain(M,q,0,q.L,8,45.5,9,0,1.6,"glass_dark",sph=.25)
    M.prism(K,45.4,45.6,None,"roof");M.prism([(-60,130),(-12,130),(-9,156),(-58,156)],10,44,"grey_panel","roof")
    # green drums and the food-court terrace
    for x,y,r,h in((-43,84,8.5,9.4),(-63,89,7,8.2)):
        M.cyl((x,y,0),(x,y,h),r,"green_wall",64);M.ngon([(x+r*math.cos(i*math.pi/32),y+r*math.sin(i*math.pi/32),h) for i in range(64)],"roof")
        for z in(h-.15,):
            for i in range(64):M.cyl((x+(r+.1)*math.cos(i*math.pi/32),y+(r+.1)*math.sin(i*math.pi/32),z),(x+(r+.1)*math.cos((i+1)*math.pi/32),y+(r+.1)*math.sin((i+1)*math.pi/32),z),.2,"alu_white",6)
        for ph in(0,2.4,4.2):
            for i in range(48):
                f=lambda k:(x+(r+.12)*math.cos(ph+k*.06),y+(r+.12)*math.sin(ph+k*.06),1.2+(h-2)*k/48);M.cyl(f(i),f(i+1),.16,"alu_white",6)
    w=[w for w in walls(b2) if S(w)][0];text(C,"GULMOHAR",w,w.L*.5,46.6,2.6,-1,"sign_black","CENTER",13,M)
    M.build(C)
# ------------------------------------------------------------------ AQUILA
def aquila(C,F):
    M=MB("Aquila");S0=(-182,43);e=(.9790,-.2040);n_=(.2040,.9790);Q=lambda a,b:(S0[0]+a*e[0]+b*n_[0],S0[1]+a*e[1]+b*n_[1]);R=lambda a0,a1,b0,b1:[Q(a0,b0),Q(a1,b0),Q(a1,b1),Q(a0,b1)];ang=math.atan2(e[1],e[0])
    zs,zt=14.4,46.6
    def glassbox(P,z0,z1,n,fins,skipw=lambda w:False,g="glass_blue",**k):
        M.prism(offset(P,-.12),z0,z1,"glass_dark_sp")
        for w in walls(P):
            if skipw(w):continue
            curtain(M,w,0,w.L,z0,z1,n,0,1.5,g,fin="alu_white" if fins else None,find=.55,finw=.14,mull="alu_dark",sph=.16,**k)
    # white-finned L-shaped volume
    glassbox(R(0,19.5,0,58),zs,zt,8,True);glassbox(R(19.5,48.5,0,40),31.8,zt,4,True,skipw=lambda w:w.n[0]<-.7,finskip=lambda x,f:x<.5)
    M.prism(R(19.5,48.5,.1,40),31.5,31.8,None,None,"bronze_soffit");roof(M,R(0,48.5,0,58),zt,1.0,"alu_white",ang,solar=1)
    for w in walls(R(19.5,48,5,30)):curtain(M,w,0,w.L,zs,31.8,4,0,1.5,"glass_dark",sph=.2)
    # projecting blue box, white-framed panes of uneven width
    Lb=R(23.5,60,-3.2,31);M.prism(offset(Lb,-.12),zs,30.2,"glass_dark_sp","roof")
    for w in walls(Lb):
        fh=(30.2-zs)/3.35
        curtain(M,w,0,w.L,zs,30.2,1,0,1.5,"glass_blue",sph=0,mw=.04,md=.04,mull="alu_dark",h=False)
        for f in range(4):
            z=zs+.35*fh+f*fh
            wbox(M,w,0,w.L,z-.07,z+.07,0,.16,"alu_white")
            if f<3:
                u=M.rng.uniform(1,5)
                while u<w.L-1:wbox(M,w,u-.07,u+.07,z,z+fh,0,.16,"alu_white");u+=M.rng.choice((4.5,6,6,7.5))
        for A in((0,.14,zs,30.2),(w.L-.14,w.L,zs,30.2),(0,w.L,30.0,30.35)):wbox(M,w,*A,0,.2,"alu_white")
    rail(M,offset(Lb,-.4),30.3,1.0,"alu_white")
    # white precast block with random ribbon windows
    WB=ccw([Q(12,28),Q(56,28),Q(56,60),(-112,145),(-147,153),Q(12,60)]);M.prism(offset(WB,-.4),0,zt-.2,"glass_dark_sp")
    for w in walls(WB):
        wbox(M,w,0,w.L,0,10,-.35,.05,"beige_stone");n=9;fh=(zt-10)/n
        for f in range(n):
            a=10+f*fh;wq(M,w,0,w.L,a,a+fh*.36,0,"white_panel");wq(M,w,0,w.L,a+fh*.8,a+fh,0,"white_panel");u=M.rng.uniform(.8,3);x=0
            while u<w.L-2:
                v=min(w.L-.8,u+M.rng.choice((4.5,6,9,12)));wq(M,w,x,u,a+fh*.36,a+fh*.8,0,"white_panel");wq(M,w,u,v,a+fh*.36,a+fh*.8,-.3,"glass_blue");wbox(M,w,u,v,a+fh*.36-.05,a+fh*.36,-.3,.03,"white_panel");x=v;u=v+M.rng.choice((1.2,1.6,3))
            wq(M,w,x,w.L,a+fh*.36,a+fh*.8,0,"white_panel")
    roof(M,WB,zt-.2,1.3,"white_panel",ang,solar=2)
    # ribbed white soffit on V-columns
    for P in(R(0,24,0,40),R(23.5,60,-3.2,30)):M.prism(P,zs-.35,zs,"alu_white",None,"alu_white")
    for i in range(38):
        a=i*1.58+.6;p,q=Q(a,0 if a<23.5 else -3),Q(a,28);M.cyl((*p,zs-.5),(*q,zs-.5),.16,"alu_white",4)
    for b in(3,14,25):
        for a in(5,17,29.5,41.5,54):
            for da in(-4.6,4.6):M.cyl((*Q(a+(.8 if da>0 else -.8),b),0),(*Q(a+da,b),zs-.4),.62,"alu_white",18)
    LB=R(8,56,27,30)
    for w in walls(LB):curtain(M,w,0,w.L,0,zs-.4,3,0,2.4,"glass_dark",sph=0)
    M.build(C)
# ------------------------------------------------------------------ CARINA (Qualcomm)
def carina(C,F):
    M=MB("Carina (Qualcomm)");z0=9.7;fh=4.04;n=9;H=z0+n*fh;b="beige_metal"
    def bands(w,s0,s1,f):   # one spandrel band + glass strip, in wall u
        a=z0+f*fh
        if s1-s0<.3:return
        wbox(M,w,s0,s1,a,a+fh*.52,-.1,.7,b);wbox(M,w,s0,s1,a+fh*.24,a+fh*.28,.7,.78,"alu_dark")
        k=max(1,round((s1-s0)/1.6));bw=(s1-s0)/k
        for i in range(k):wq(M,w,s0+i*bw,s0+(i+1)*bw,a+fh*.52,a+fh,.08,"glass_blue")
    for key in("carinaE","carinaW"):
        P=ccw(F[key]);top=[]
        M.prism(offset(P,-.15),z0,H-2*fh,"glass_dark_sp");M.prism(offset(P,-.15),z0-1.0,z0,b,None,"white_panel")
        inner=(181,150);nq=[w for w in walls(P) if w.n[1]>.7 and w.L>40][0];Oc=nq.a if math.dist(nq.a,inner)>math.dist(nq.xy(nq.L),inner) else nq.xy(nq.L)
        for w in walls(P):
            L=w.L;north=w.n[1]>.7 and L>40;m=w.xy(L/2)
            if north:
                flip=math.dist(w.xy(0),inner)>math.dist(w.xy(L),inner);U=(lambda s:L-s) if flip else (lambda s:s)
                def B_(s0,s1,f):a,c=sorted((U(s0),U(s1)));bands(w,a,c,f)
                for f in(0,1,6):B_(0,L,f)
                B_(L-13,L,2);B_(L-22,L,5);B_(L-20,L,4) if False else None
                for f in(7,8):B_(0,L-20,f)
                a,c=sorted((U(0),U(L)));curtain(M,w,a,c,z0+2*fh,z0+6*fh,4,.02,1.6,"glass_blue",sph=.0)
                q=lambda s,z:(U(s),z)
                pass
                wbox(M,w,*sorted((U(L-20.6),U(L-19.6))),z0+7*fh,H,0,.75,b)
                # sky terrace cut into the glass
                a,c=sorted((U(1),U(27)));wq(M,w,a,c,z0+2.15*fh,z0+3.45*fh,.14,"sign_black");wbox(M,w,a,c,z0+2.05*fh,z0+2.2*fh,0,1.2,"beige_stone");wbox(M,w,a,c,z0+3.4*fh,z0+3.55*fh,0,1.2,b)
                bar(M,w,q(27,z0+3.5*fh),q(32,z0+2.1*fh),.8,0,1.2,b)
                for s in(2.5,13,24):wbox(M,w,U(s)-.65,U(s)+.65,z0+2.1*fh,z0+3.5*fh,.1,1.2,"beige_stone")
                for s in(2,12,22,32,42,52):M.abox(*w.xy(U(min(s,L-2)),-1.2),0,1.4,1.4,z0-.8,"beige_stone",math.atan2(w.t[1],w.t[0]))
            else:
                side=min(math.dist(w.xy(0),Oc),math.dist(w.xy(L),Oc))<.5
                for f in range(n):
                    a0,a1=(0,L) if f<7 or not side else ((7.2,L) if math.dist(w.xy(0),Oc)<.5 else (0,L-7.2));bands(w,a0,a1,f)
                if L>40:
                    wbox(M,w,L*.42,L*.42+13,0,H+2,-.1,1.3,"beige_stone")
                    [wbox(M,w,L*.42+2+q*3.2,L*.42+3.4+q*3.2,z0+f*fh+1,z0+f*fh+2.6,1.3,1.34,"glass_dark") for f in range(n) for q in range(4)]
                k=int(L/9);[M.abox(*w.xy((i+.5)*L/max(k,1),-1.2),0,1.4,1.4,z0-.8,"beige_stone",math.atan2(w.t[1],w.t[0])) for i in range(k)]
        # upper two storeys: stepped back on the outer end of the north face
        nw=[w for w in walls(P) if w.n[1]>.7 and w.L>40][0];fl=math.dist(nw.xy(0),inner)>math.dist(nw.xy(nw.L),inner);O=nw.a if fl else nw.xy(nw.L);i=min(range(len(P)),key=lambda q:math.dist(P[q],O));nb=P[i-1] if fl else P[(i+1)%len(P)];sd=Wall(O,nb)
        X=nw.xy(20 if fl else nw.L-20);X2=nw.xy(20 if fl else nw.L-20,-7);O2=sd.xy(7.2);seq=[O2,X2,X] if fl else [X,X2,O2];T2=P[:i]+seq+P[i+1:]
        M.ngon([(x,y,H-2*fh) for x,y in P],"roof");M.prism(offset(T2,-.3),H-2*fh,H,"glass_blue");roof(M,T2,H,1.3,b,-.35)
        for w2 in(Wall(X2,X) if not fl else Wall(X,X2),):curtain(M,Wall(*( (X,X2) if fl else (X2,X))),0,7,H-2*fh,H,2,.1,1.6,"glass_blue",sph=.2)
        rail(M,[O2,O,nw.xy(20 if fl else nw.L-20)],H-2*fh+.1,1.1,"alu_white",False)
        cr=offset(P,-6);M.prism(cr,0,z0-.9,"beige_stone")
        for q in walls(cr):
            for i in range(int(q.L*1.2)):
                u=M.rng.uniform(1,max(1.1,q.L-4));z=M.rng.uniform(1.2,7.4);wbox(M,q,u,min(q.L-.5,u+M.rng.uniform(1,3)),z,z+.28,0,.06,"sign_black")
    K=[(158,168),(166,141),(190,141),(194,166)]
    K=[(160,171),(166,150),(188,146),(191,165)]
    for w in walls(K):curtain(M,w,0,w.L,6,34,8,0,1.6,"glass_blue",sph=.15)
    M.prism(K,0,6,"terracotta_tile");M.prism(K,33.9,34.2,None,"roof")
    w=[w for w in walls(F["carinaW"]) if w.L>40 and w.n[1]<-.7]
    if w:text(C,"TWIN PALMS",w[0],w[0].L*.42+6.5,H-4.5,2.3,1.5,"sign_blue","CENTER")
    M.build(C)
# ------------------------------------------------------------------ neighbours: Phoenix, Orion
def phoenix(C,F):
    M=MB("Phoenix");P=ccw(F["phoenix"]);H=53;M.prism(offset(P,-.12),0,H,"glass_dark_sp")
    for w in walls(P):
        L=w.L
        if L<25:wq(M,w,0,L,0,H,.02,"grey_panel");[wq(M,w,L/2-1,L/2+1,8+f*4,10+f*4,.05,"glass_dark") for f in range(11)];continue
        for a,c in((0,L*.16),(L*.84,L)):wbox(M,w,a,c,0,H-(3 if a else 0),-.1,.9,"yellow_stone")
        wbox(M,w,L*.16,L*.84,0,7,-.1,.5,"grey_panel");m=L*.5
        for a,c in((L*.16,m-3),(m+3,L*.84)):
            curtain(M,w,a,c,7,H-3,11,0,1.6,"glass_teal",sph=.0);[wbox(M,w,a,c,7+f*3.9-.35,7+f*3.9+.35,0,.5,"alu_dark" if f%3 else "yellow_stone") for f in range(12)]
        wbox(M,w,m-3,m+3,0,H+4,-.1,1.2,"grey_panel");[wq(M,w,m-1,m+1,8+f*4,9.4+f*4,1.24,"glass_teal") for f in range(11)]
        wbox(M,w,0,L,H-3,H,-.1,1.0,"yellow_stone")
        for i in range(10):wbox(M,w,L*.16+i*L*.068,L*.16+i*L*.068+1.4,H-2.4,H-.8,1.0,1.05,"sign_black")
    roof(M,P,H,1.2,"yellow_stone",math.atan2(-19,78));M.build(C)
def orion(C,F):
    M=MB("Orion");P=ccw(F["orion"]);H=52;M.prism(offset(P,-.12),0,H,"glass_dark_sp");cols=("red_panel","beige_stone","red_panel","beige_stone")
    for i,w in enumerate(walls(P)):
        L=w.L;m=cols[i%4];wbox(M,w,0,L,0,8,-.1,.4,"yellow_stone")
        if L<14:punched(M,w,0,L,8,H,11,max(1,int(L/4)),1.6,1.8,m,"glass_teal",cross=False);continue
        ribbon(M,w,0,L,H-9,H,2,m,"glass_teal",.55,.3);wbox(M,w,0,L*.16,8,H-9,-.1,.35,m);wbox(M,w,L*.84,L,8,H-9,-.1,.35,m);wbox(M,w,0,L,8,12,-.1,.35,m)
        frame(M,w,L*.16,L*.84,12,H-9,1.2,0,1.3,"terracotta_tile" if m!="red_panel" else "beige_stone");curtain(M,w,L*.16+1.2,L*.84-1.2,13.2,H-10.2,7,.2,1.6,"glass_teal",sph=.0)
        [wbox(M,w,L*.05,L*.05+1.5,13+f*4,14.8+f*4,.35,.39,"glass_teal") for f in range(7)]
    roof(M,P,H,1.4,"beige_stone",.3);M.build(C)
def build_all(C,F):
    for f in(taurus1,taurus2,taurus3,taurus4,virgo,aquila,carina,phoenix,orion):f(C,F)

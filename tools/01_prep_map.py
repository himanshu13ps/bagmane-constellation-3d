"""Turn raw OpenStreetMap JSON into clean, layered geometry (metres, origin = campus centre)."""
import json,math,random,sys,collections
from shapely.geometry import Polygon,LineString,MultiLineString,Point,box,MultiPolygon
from shapely.ops import unary_union,linemerge,substring,polygonize
from shapely.prepared import prep
from shapely.strtree import STRtree
from shapely import set_precision
random.seed(7)
src,out=sys.argv[1:3]
E=json.load(open(src))["elements"]
la0,lo0=12.9807,77.6972;kx=111320*math.cos(math.radians(la0));ky=110600
P=lambda g:[((p["lon"]-lo0)*kx,(p["lat"]-la0)*ky) for p in g]
R=1000;AREA=box(-R,-R,R,R)
def polys(g):
    if g.is_empty:return []
    if g.geom_type=="Polygon":return [g]
    if hasattr(g,"geoms"):return [q for x in g.geoms for q in polys(x)]
    return []
def lines(g):
    if g.is_empty:return []
    if g.geom_type=="LineString":return [g]
    if hasattr(g,"geoms"):return [q for x in g.geoms for q in lines(x)]
    return []
rd=lambda c:[[round(x,2),round(y,2)] for x,y in c]
def ser(g,mina=2):
    r=[]
    for p in polys(g):
        if p.area<mina:continue
        r.append([rd(p.exterior.coords[:-1])]+[rd(i.coords[:-1]) for i in p.interiors if Polygon(i).area>1])
    return r
HERO={1065147882:"aquila",1065147881:"virgo",631823666:"carinaW",1065105695:"carinaE",1065147887:"taurus1",1065147886:"taurus2",1065105694:"taurus3",1235735228:"taurus4",
      354222915:"orion",1065147884:"phoenix"}
W={"trunk":10.8,"trunk_link":5,"primary":12,"living_street":4.5,"residential":5.5,"service":5,"construction":4}
ways=[];foot=[];bld=[];hero={};area=collections.defaultdict(list);rail=[];metro=[];walls=[]
def width(t):
    h=t["highway"];o=t.get("oneway")=="yes";l=t.get("lanes")
    if h in("tertiary","unclassified","tertiary_link"):
        if l:return max(3.4*int(l),4.5)
        return 6.8 if o else 8.5
    return W.get(h,5)
for e in E:
    t=e.get("tags",{})
    if e["type"]=="relation":
        rings=[LineString(P(m["geometry"])) for m in e.get("members",[]) if m.get("role")!="inner" and m.get("geometry") and len(m["geometry"])>1]
        inn=[LineString(P(m["geometry"])) for m in e.get("members",[]) if m.get("role")=="inner" and m.get("geometry") and len(m["geometry"])>1]
        g=unary_union(list(polygonize(unary_union(rings)))) if rings else Polygon()
        if inn:g=g.difference(unary_union(list(polygonize(unary_union(inn)))))
        if t.get("natural")=="water":area["water"].append(g)
        elif "building" in t:
            for p in polys(g):bld.append((e["id"],p,t))
        continue
    if e["type"]!="way" or "geometry" not in e:continue
    p=P(e["geometry"])
    if len(p)<2:continue
    if "highway" in t:
        ln=LineString(p)
        if not ln.intersects(AREA):continue
        if t["highway"] in("footway","path","cycleway","steps","pedestrian"):
            foot.append(ln)
        elif t["highway"]!="proposed":ways.append((ln,t))
    elif t.get("railway")=="subway":metro.append(LineString(p).intersection(box(-R-900,-R-900,R+900,R+900)))
    elif t.get("railway")=="rail":rail.append(LineString(p).intersection(AREA))
    elif t.get("barrier")=="wall":
        walls.append(LineString(p))
    elif len(p)>3 and p[0]==p[-1]:
        g=Polygon(p).buffer(0)
        if not g.intersects(AREA):continue
        if "building" in t or "building:part" in t:
            if e["id"] in HERO:hero[HERO[e["id"]]]=rd(p[:-1])
            elif "building" in t:
                for q in polys(g):bld.append((e["id"],q,t))
        elif t.get("natural")=="water":area["water"].append(g)
        elif t.get("natural") in("scrub","wood"):area["wood"].append(g)
        elif t.get("landuse") in("grass","recreation_ground","cemetery") or t.get("leisure") in("park","garden","playground"):area["grass"].append(g)
        elif t.get("leisure")=="pitch":area["pitch"].append(g)
        elif t.get("leisure")=="swimming_pool":area["pool"].append(g)
        elif t.get("landuse")=="construction":area["dirt"].append(g)
        elif t.get("amenity")=="parking":area["parking"].append(g)
        elif t.get("landuse") in("commercial",):area["commercial"].append(g)
# ---- flyover carriageways
trunk=[(l,t) for l,t in ways if t["highway"]=="trunk"]
fly=[];flycut=[]
m=linemerge(unary_union([l for l,t in trunk]))
for ln,t in trunk:
    if t.get("bridge")!="yes":continue
    host=min(lines(m),key=lambda q:q.distance(ln.interpolate(.5,normalized=True)))
    a,b=sorted((host.project(Point(ln.coords[0])),host.project(Point(ln.coords[-1]))))
    RA=120;s0=max(0,a-RA);s1=min(host.length,b+RA);seg=substring(host,s0,s1)
    pts=[]
    n=int(seg.length/4)
    for i in range(n+1):
        s=s0+seg.length*i/n;q=host.interpolate(s)
        k=1 if a<=s<=b else ((s-s0)/(a-s0) if s<a else (s1-s)/(s1-b))
        k=k*k*(3-2*k);pts.append([round(q.x,2),round(q.y,2),round(7.2*k,2),1 if a+6<=s<=b-6 else 0])
    fly.append(pts);flycut.append(seg.buffer(W["trunk"]/2,cap_style=2))
flyA=unary_union(flycut) if flycut else Polygon()
# ---- ground road surfaces
G=[(l,t) for l,t in ways if not(t["highway"]=="trunk" and t.get("bridge")=="yes")]
surf=lambda f:unary_union([l.buffer(width(t)/2,cap_style=1) for l,t in G if f(t)])
allr=unary_union([l.buffer(width(t)/2,cap_style=1) for l,t in G]).buffer(2.5).buffer(-2.5)
B=unary_union([g for _,g,_ in bld]+[Polygon(h).buffer(0) for h in hero.values()])
heroU=unary_union([Polygon(h).buffer(0) for h in hero.values()])
allr=allr.difference(B.buffer(.6)).intersection(AREA)
roadg=allr
big=surf(lambda t:t["highway"] in("trunk","tertiary","unclassified","primary","trunk_link","tertiary_link"))
camp=box(-300,-240,280,330)
campr=unary_union([l.buffer(width(t)/2) for l,t in G if l.intersects(camp)])
median=big.buffer(4.5).buffer(-4.5).difference(allr.buffer(.15)).difference(B).difference(flyA)
median=unary_union([p for p in polys(median.buffer(-.4).buffer(.4)) if p.area>12])
walk=unary_union([big.buffer(2.6),campr.intersection(camp).buffer(2.0)]).difference(allr).difference(median.buffer(.2)).difference(B.buffer(.2)).difference(flyA.buffer(.5)).intersection(AREA)
walk=unary_union([p for p in polys(walk.buffer(-.3).buffer(.3)) if p.area>8])
footp=unary_union([l.buffer(1.1) for l in foot]).difference(allr).difference(B).difference(walk).intersection(AREA)
# ---- lane markings [x,y,ang,len,wid]
marks=[]
ends=collections.Counter()
for l,t in ways:
    cs=[(round(x,1),round(y,1)) for x,y in l.coords]
    for c in cs[1:-1]:ends[c]+=2
    ends[cs[0]]+=1;ends[cs[-1]]+=1
J=[Point(c) for c,n in ends.items() if n>=3];JT=STRtree(J)
def nearJ(q,d):return len(JT.query(q.buffer(d),predicate="intersects"))>0
def along(l,off,dash,gap,w,jd):
    try:o=l.parallel_offset(abs(off),"left" if off>0 else "right") if abs(off)>.01 else l
    except Exception:return
    for o in lines(o):
        s=2
        while s+dash<o.length:
            a,b=o.interpolate(s),o.interpolate(s+dash);mid=Point((a.x+b.x)/2,(a.y+b.y)/2)
            if AREA.contains(mid) and not nearJ(mid,jd):
                marks.append([round(mid.x,2),round(mid.y,2),round(math.atan2(b.y-a.y,b.x-a.x),3),round(a.distance(b),2),w])
            s+=dash+gap
for l,t in G:
    h=t["highway"];w=width(t);o=t.get("oneway")=="yes"
    if h in("trunk","tertiary","unclassified","primary"):
        n=max(2,round(w/3.4))
        for i in range(1,n):along(l,-w/2+w*i/n,3,5,.14,9)
        for sg in(-1,1):along(l,sg*(w/2-.35),4,.01,.12,8)
    elif h=="service" and l.intersects(camp):along(l,0,2,3,.12,8)
zeb=[]
for l,t in G:
    if t["highway"] not in("tertiary","unclassified","service") or not l.intersects(box(-260,-220,260,330)):continue
    w=width(t)
    for s,s2 in((0,11),(l.length,l.length-11)):
        q=l.interpolate(s);c=(round(q.x,1),round(q.y,1))
        if ends[c]>=3 and l.length>34 and random.random()<.45:
            a=l.interpolate(s2);b=l.interpolate(s2+.5);ang=math.atan2(b.y-a.y,b.x-a.x)
            k=int(w/.9)
            for i in range(k):
                d=-w/2+.6+i*.9
                marks.append([round(a.x-math.sin(ang)*d,2),round(a.y+math.cos(ang)*d,2),round(ang,3),3.0,.45])
# ---- buildings
def simp(p):
    p=p.simplify(.25);return p if p.is_valid and p.geom_type=="Polygon" else p.buffer(0)
bout=[];seen=[]
for i,p,t in bld:
    if p.area<14 or not AREA.contains(p.centroid):continue
    if heroU.contains(p.centroid):continue
    p=simp(p)
    if p.geom_type!="Polygon":continue
    a=p.area;k=t["building"];lv=t.get("building:levels")
    try:lv=float(lv)
    except Exception:lv=None
    if k=="roof" :c="roof"
    elif k=="construction":c="const"
    elif k in("office","commercial","hospital","hotel") or (k=="yes" and a>1500):c="office"
    elif k in("industrial","warehouse"):c="ind"
    elif k=="retail":c="retail"
    elif k=="apartments" or a>420:c="apt"
    else:c="house"
    if lv is None or lv<1:
        lv={"house":random.choice([1,2,2,2,3,3,3,4]) if a>55 else 1,"apt":random.choice([4,4,5,5]),"office":random.choice([4,5,6]) if a<3000 else 7,"ind":2,"retail":random.choice([1,2,3]),"const":random.choice([4,6,8]),"roof":1}[c]
    H=t.get("height")
    try:H=float(H)
    except Exception:H=lv*(3.9 if c=="office" else 3.6 if c in("ind","retail") else 3.1)
    bout.append(dict(id=i,c=c,h=round(H,1),n=int(lv),p=rd(p.exterior.coords[:-1]),name=t.get("name",""),s=random.randint(0,99999)))
# ---- trees  [x,y,kind,scale,rot]
Bx=B.buffer(2.2);block=unary_union([Bx,allr.buffer(.8),flyA.buffer(1)]+area["water"]+area["pool"]+area["pitch"])
FOREST=None;blockp=prep(block);trees=[];cell={}
def ok(x,y,d):
    c=(int(x//6),int(y//6))
    for i in range(-2,3):
        for j in range(-2,3):
            for (a,b) in cell.get((c[0]+i,c[1]+j),()):
                if (a-x)**2+(b-y)**2<d*d:return False
    return True
clear=prep(heroU.buffer(6.5));aq=prep(Polygon([(-192,40),(-112,24),(-108,8),(-196,20)]))
def put(x,y,k,s,d,force=False):
    q=Point(x,y)
    if clear.contains(q) or aq.contains(q):return False
    if FOREST is None or (camp.contains(q) and not FOREST.contains(q)):s*=.78
    if not AREA.contains(Point(x,y)) or (blockp.contains(Point(x,y)) and not force) or not ok(x,y,d):return False
    cell.setdefault((int(x//6),int(y//6)),[]).append((x,y));trees.append([round(x,1),round(y,1),k,round(s,2),round(random.random()*6.283,2)]);return True
for e in E:
    if e["type"]=="node":x,y=P([e])[0];put(x,y,0,random.uniform(.8,1.1),3)
metroU=unary_union([m.buffer(9) for m in metro])
# street trees
for l,t in G:
    if t["highway"] in("tertiary","unclassified") or (t["highway"]=="service" and l.intersects(camp)):
        w=width(t)/2+1.5
        for sg in(-1,1):
            s=random.uniform(3,8)
            while s<l.length:
                a=l.interpolate(s);b=l.interpolate(min(l.length,s+.5));an=math.atan2(b.y-a.y,b.x-a.x)
                x,y=a.x-math.sin(an)*w*sg,a.y+math.cos(an)*w*sg
                if not metroU.contains(Point(x,y)) and random.random()<.85:put(x,y,random.choice([1,1,1,2,0,3]) ,random.uniform(.55,.85),5)
                s+=random.uniform(6.5,10)
for p in polys(median):
    n=int(p.area/14)
    for _ in range(n):
        a,b,c,d=p.bounds;x,y=random.uniform(a,c),random.uniform(b,d)
        if p.contains(Point(x,y)):put(x,y,random.choice([1,3,3]),random.uniform(.45,.7),5)
def scatter(g,dens,d,ks,s0,s1):
    for p in polys(g.intersection(AREA)):
        a,b,c,e=p.bounds;pp=prep(p)
        for _ in range(int((c-a)*(e-b)*dens)):
            x,y=random.uniform(a,c),random.uniform(b,e)
            if pp.contains(Point(x,y)):put(x,y,random.choice(ks),random.uniform(s0,s1),d)
ex=unary_union(area["pitch"]+area["dirt"]+[walk])
lawn3=box(0,-20,62,72)   # Taurus 3 lawn kept open
forest=unary_union([g.buffer(0) for g in area["wood"]]+[Polygon([(-278,192),(-168,182),(-155,335),(-275,300)]),Polygon([(-160,180),(-75,215),(-60,235),(60,220),(68,285),(-135,335),(-150,250)]),Polygon([(85,215),(160,225),(300,190),(330,215),(95,285)])]).difference(ex).difference(heroU.buffer(9))
FOREST=prep(forest);scatter(forest,1/34,4.2,[0,0,1,1,1,2],.6,1.15)
gr=unary_union([g.buffer(0) for g in area["grass"]]).difference(ex).difference(forest).difference(lawn3)
scatter(gr,1/70,6,[0,1,1,2,3],.55,.95)
cp=camp.difference(unary_union([heroU.buffer(8),ex,forest,gr,lawn3]));scatter(cp,1/90,6,[1,1,0,2,3],.5,.85)
rest=AREA.difference(unary_union([camp,forest,gr,ex,heroU.buffer(8)]))
scatter(rest,1/115,5.5,[0,1,1,1,2,2,3,4],.45,.95)
# ---- vehicles [x,y,ang,kind,z]
cars=[];cc={}
def car(x,y,a,k,z=0,d=5.2):
    if not AREA.contains(Point(x,y)):return
    c=(int(x//8),int(y//8))
    for i in(-1,0,1):
        for j in(-1,0,1):
            for u,v,w,q in cc.get((c[0]+i,c[1]+j),()):
                if abs(w-z)<2 and (u-x)**2+(v-y)**2<max(d,q)**2:return
    cc.setdefault(c,[]).append((x,y,z,d));cars.append([round(x,2),round(y,2),round(a,3),k,round(z,2)])
kinds=[0]*30+[1]*22+[2]*22+[3]*14+[4]*5+[5]*7   # hatch sedan suv auto bus van
def drive(l,w,o,gap,big=True):
    n=max(1,round(w/3.4)) if o else 2
    for i in range(n):
        off=(-w/2+w*(i+.5)/n) if o else (w/4 if i==0 else -w/4)      # left-hand traffic
        s=random.uniform(3,gap)
        while s<l.length-3:
            a=l.interpolate(s);b=l.interpolate(s+1);an=math.atan2(b.y-a.y,b.x-a.x);j=off+random.uniform(-.3,.3)
            x,y=a.x-math.sin(an)*j,a.y+math.cos(an)*j
            k=random.choice(kinds)
            if not big and k==4:k=0
            ang=an if (o or off>0) else an+math.pi
            if not flyA.contains(Point(x,y)):car(x,y,ang,k,0,12.5 if k==4 else 5.6)
            s+=random.uniform(.45,1.7)*gap
for l,t in G:
    h=t["highway"];o=t.get("oneway")=="yes"
    g={"trunk":22,"primary":30,"tertiary":34,"unclassified":42,"service":75,"residential":95}.get(h)
    if g:drive(l,width(t),o,g,h!="residential" and h!="service")
    if h=="residential":   # kerbside parking
        s=random.uniform(4,20)
        while s<l.length-4:
            a=l.interpolate(s);b=l.interpolate(s+.5);an=math.atan2(b.y-a.y,b.x-a.x);sg=random.choice([-1,1]);j=sg*(width(t)/2+.4)
            x,y=a.x-math.sin(an)*j,a.y+math.cos(an)*j
            if not B.intersects(Point(x,y).buffer(1.6)):car(x,y,an,random.choice([0,0,1,2,2,6,6]))
            s+=random.uniform(9,40)
for pts in fly:
    for i in range(3):
        k0=random.randint(0,6)
        while k0<len(pts)-2:
            a,b=pts[k0],pts[k0+1];an=math.atan2(b[1]-a[1],b[0]-a[0]);j=(-3.4+3.4*i)
            k=random.choice(kinds);d=pts is not fly[0]
            car(a[0]-math.sin(an)*j,a[1]+math.cos(an)*j,an,k,a[2],12.5 if k==4 else 6);k0+=random.randint(3,9)
for g in area["parking"]:
    for p in polys(g.difference(B.buffer(1))):
        r=p.minimum_rotated_rectangle.exterior.coords;L1=math.dist(r[0],r[1]);L2=math.dist(r[1],r[2])
        a0,a1,a2=(r[0],r[1],r[2]) if L1>L2 else (r[1],r[2],r[3])
        ux,uy=(a1[0]-a0[0]),(a1[1]-a0[1]);L=math.hypot(ux,uy);ux/=L;uy/=L;vx,vy=a2[0]-a1[0],a2[1]-a1[1];M=math.hypot(vx,vy);vx/=M;vy/=M
        v=3;row=0
        while v<M-2:
            u=2
            while u<L-1.5:
                x,y=a0[0]+ux*u+vx*v,a0[1]+uy*u+vy*v
                if random.random()<.72 and p.buffer(-1).contains(Point(x,y)):car(x,y,math.atan2(vy,vx)+random.choice([0,math.pi]),random.choice([0,0,1,2,2,5]),0,2.5)
                u+=2.7
            v+=5.4 if row%2==0 else 11.5;row+=1
# ---- lamps [x,y,ang]
lamps=[]
for l,t in G:
    if t["highway"] in("tertiary","unclassified","primary") or(t["highway"]=="service" and l.intersects(camp)):
        s=12
        while s<l.length:
            a=l.interpolate(s);b=l.interpolate(min(s+.5,l.length));an=math.atan2(b.y-a.y,b.x-a.x) if a.distance(b)>0 else 0;w=width(t)/2+.7
            q=Point(a.x-math.sin(an)*w,a.y+math.cos(an)*w)
            if not allr.contains(q) and not B.contains(q) and AREA.contains(q) and all((u[0]-q.x)**2+(u[1]-q.y)**2>300 for u in lamps):lamps.append([round(q.x,1),round(q.y,1),round(an-math.pi/2,3)])
            s+=26
U=lambda k:unary_union([g.buffer(0) for g in area[k]]).intersection(AREA) if area[k] else Polygon()
low=unary_union([allr,walk,median,B])
plaza=heroU.buffer(13,join_style=2).buffer(6).buffer(-6).difference(unary_union([low,U("pitch"),U("water"),U("pool")]))
plaza=plaza.difference(lawn3.difference(heroU.buffer(6)))
L=dict(
 road=ser(roadg.difference(flyA) if not flyA.is_empty else roadg),walk=ser(walk),median=ser(median),foot=ser(footp),
 forest=ser(forest.difference(low)),grass=ser(unary_union([gr,lawn3,cp]).difference(low).difference(plaza).difference(U("pitch")).difference(U("pool")).difference(footp)),
 plaza=ser(plaza.difference(footp)),pitch=ser(U("pitch").difference(low)),pool=ser(U("pool")),water=ser(U("water")),dirt=ser(U("dirt").difference(low)),parking=ser(U("parking").difference(low)),
 hero=hero,bld=bout,marks=marks,trees=trees,cars=cars,lamps=lamps,fly=fly,
 metro=[rd(q.coords) for m in metro for q in lines(m)],rail=[rd(q.coords) for m in rail for q in lines(m)],walls=[rd(w.coords) for w in walls if w.intersects(AREA)],
 hedge=[rd(l.coords) for l in []])
# hedge / shrub rows beside campus pavements, plus planting in medians [x,y,scale,rot]
shr=[];gz=prep(unary_union([low,plaza,U("pitch"),U("pool"),U("parking"),footp,flyA.buffer(1)]))
for ln in lines(walk.buffer(.75).boundary):
    s=0
    while s<ln.length:
        q=ln.interpolate(s)
        if camp.contains(q) and not gz.contains(q):shr.append([round(q.x,1),round(q.y,1),round(random.uniform(.75,1.25),2),round(random.random()*6.28,2)])
        s+=1.15
for p in polys(median):
    a,b,c,d=p.bounds;pp=prep(p.buffer(-.4))
    for _ in range(int((c-a)*(d-b)*.35)):
        x,y=random.uniform(a,c),random.uniform(b,d)
        if pp.contains(Point(x,y)):shr.append([round(x,1),round(y,1),round(random.uniform(.6,1),2),round(random.random()*6.28,2)])
L["shrubs"]=shr
from shapely import constrained_delaunay_triangles as cdt
tri={}
for k in("road","walk","median","foot","forest","grass","plaza","pitch","pool","water","dirt","parking"):
    idx={};V=[];F=[]
    for r in L[k]:
        p=Polygon(r[0],r[1:])
        if not p.is_valid:p=p.buffer(0)
        for q in polys(p):
            for t in cdt(q).geoms:
                f=[]
                for c in list(t.exterior.coords)[:3]:
                    c=(round(c[0],2),round(c[1],2))
                    if c not in idx:idx[c]=len(V);V.append(c)
                    f.append(idx[c])
                a,b,c=[V[i] for i in f]
                if len(set(f))==3:
                    F.append(f if (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])>0 else f[::-1])
    tri[k]=[V,F]
L["tri"]=tri
for k in("road","foot","forest","grass","plaza","dirt","parking"):L.pop(k)
json.dump(L,open(out,"w"),separators=(",",":"))
print({k:len(v) for k,v in L.items()},collections.Counter(b["c"] for b in bout),collections.Counter(t[2] for t in trees))

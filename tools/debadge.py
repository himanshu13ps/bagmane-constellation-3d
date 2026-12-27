"""Take makers' logos and lettering off the converted vehicles. Run after vehicles.py: python3 tools/debadge.py data/v
Each rule removes small separate shapes whose middle lies in a box: x forwards, y left, z up, in metres."""
import gzip,struct,json,sys,os,numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
BOX={"be6":[((-9,-2),(-.5,-.25),(.8,.93),.09),((-9,-2),(-.12,.12),(.64,.74),.09),((1.9,9),(-.09,.09),(.87,.95),.09),((2.05,9),(-.13,.13),(.57,.67),.09)],
"tata_nano":[((-9,-1.38),(-.08,.08),(1.05,1.16),.14),((1.3,9),(-.08,.08),(.73,.86),.14)],
"honda_city":[((-9,-2.05),(-.08,.08),(.97,1.09),.13),((-9,-2.05),(-.56,.56),(.98,1.06),.2),((2.03,9),(-.03,.03),(.62,.78),.2)],
"tata_punch":[((-9,-1.84),(-.08,.08),(.96,1.08),.15),((-9,-1.86),(-.24,.24),(.78,.84),.05),((1.78,9),(-.08,.08),(.8,.93),.15),((1.7,9),(.15,.29),(.8,.94),.1)],
"innova":[((2.1,9),(-.1,.1),(.76,.88),.17)]}
SMALL={"be6":((63,63,66),(231,231,231))}   # lettering colours that appear nowhere else on this car
# the badges covered gaps in the bodywork, so a small panel closes each gap: box, inset in metres, "paint" or a flat colour
PANEL={"honda_city":[((1.9,9),(-.15,.15),(.60,.80),.05,(30,31,33)),((-9,-2.0),(-.62,.62),(.985,1.10),.022,"paint")],
"tata_punch":[((-9,-1.78),(-.12,.12),(.90,1.10),.02,"paint")],"innova":[((-9,-1.95),(-.62,.62),(.90,1.09),.03,"paint")]}
def run(f):
    car=os.path.basename(f)[:-6]
    b=gzip.open(f).read();n=struct.unpack("<I",b[:4])[0];h=json.loads(b[4:4+n]);N=h["n"];o=4+n;p=np.frombuffer(b,"<i2",N*3,o).reshape(-1,3);C=np.frombuffer(b,"u1",N*7,o+N*9).reshape(-1,7);e=o+N*16
    if h.get("uv"):e+=e%2+N*4
    e=(e+3)//4*4;t="<u2" if N<65536 else "<u4";I=np.frombuffer(b,t,h["i"],e).reshape(-1,3);u,inv=np.unique(p,axis=0,return_inverse=True);T=inv.ravel()[I];g=coo_matrix((np.ones(len(T)*2),(np.r_[T[:,0],T[:,1]],np.r_[T[:,1],T[:,2]])),(len(u),len(u)));L=connected_components(g,False)[1][T[:,0]];P=p/2000.;drop=np.zeros(len(I),bool);k=0
    for l in np.unique(L):
        s=L==l;v=I[s].ravel();a,z=P[v].min(0),P[v].max(0);m=(a+z)/2;d=(z-a).max();c=tuple(C[v[0],:3])
        if any(all(r[i][0]<=m[i]<=r[i][1] for i in range(3)) and d<=r[3] for r in BOX.get(car,[])) or (d<.075 and c in SMALL.get(car,())):drop|=s;k+=1
    Q=np.frombuffer(b,"i1",N*3,o+N*6).reshape(-1,3);fl=0;add=[];P0,C0=P,C
    for bx,by,bz,inset,to in PANEL.get(car,[]) if f[-5]!="2" else []:
        w=np.all([(P[:,i]>=r[0])&(P[:,i]<=r[1]) for i,r in enumerate((bx,by,bz))],0)&(C0[:,6]==0);sgn=1 if bx[0]>0 else -1
        if w.sum()<4:continue
        A=np.c_[np.ones(w.sum()),P0[w,2],P[w,1]**2];k_=np.linalg.lstsq(A,P[w,0],rcond=None)[0];Y=np.linspace(*by,7);Z=np.linspace(*bz,3);g=np.array([[k_@[1,z,y*y]-sgn*inset,y,z] for z in Z for y in Y]);nn=np.array([1,-k_[1],0])*sgn;nn=nn/np.linalg.norm(nn)
        c=C[C[:,5]==1][0].copy() if to=="paint" else np.array([*to,150,0,0,0],np.uint8);n0=len(p);p=np.vstack([p,np.round(g*2000).astype("<i2")]);Q=np.vstack([Q,np.tile(np.round(nn*126).astype("i1"),(21,1))]);C=np.vstack([C,np.tile(c,(21,1))]).astype(np.uint8);fl+=1
        for i in range(2):
            for j in range(6):q=n0+i*7+j;add+=[[q,q+1,q+8],[q,q+8,q+7]]
    if not k and not fl:return print(os.path.basename(f),"nothing to remove")
    solid=h["solid"]-3*int(drop[:h["solid"]//3].sum());I=np.vstack([np.array(add,I.dtype if len(p)<65536 else np.int64).reshape(-1,3),I[~drop]]);solid+=3*len(add);assert not(h.get("uv") and fl);h["n"]=len(p);t="<u2" if len(p)<65536 else "<u4";h["i"]=int(I.size);h["solid"]=solid;j=json.dumps(h).encode();j+=b" "*(-(len(j)+4)%4);assert (n+4)%4==0
    open(f,"wb").write(gzip.compress(struct.pack("<I",len(j))+j+(lambda B:B+b"\0"*(-len(B)%4))(p.astype("<i2").tobytes()+Q.astype("i1").tobytes()+C.astype("u1").tobytes())+I.astype(t).tobytes(),9,mtime=0));print(os.path.basename(f),"shapes",k,"triangles",int(drop.sum()),"panels",fl)
for c in BOX:
    for l in "012":run(os.path.join(sys.argv[1],f"{c}_{l}.bin"))

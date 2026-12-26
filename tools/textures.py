"""Shrink the Poly Haven (CC0) sources to web size. usage: textures.py assets_dir web_assets_dir out"""
import os,sys;os.environ["OPENCV_IO_ENABLE_OPENEXR"]="1"
import cv2,numpy as np,json,math
A,B,O=sys.argv[1:4]
for f,n,s in(("asphalt_02","asphalt",1024),("leafy_grass","grass",1024),("pavement_04","walk",1024),("brick_pavement_02","plaza",1024),("dirt_aerial_03","dirt",512),("forrest_ground_01","forest",512),("concrete_floor_02","concrete",512)):
    i=cv2.imread(f"{A}/tex/{f}_Diffuse.jpg");cv2.imwrite(f"{O}/{n}.webp",cv2.resize(i,(s,s),interpolation=cv2.INTER_AREA),[cv2.IMWRITE_WEBP_QUALITY,78])
    q=f"{A}/tex/{f}_nor_gl.jpg"
    if os.path.exists(q):cv2.imwrite(f"{O}/{n}_n.webp",cv2.resize(cv2.imread(q),(512,512),interpolation=cv2.INTER_AREA),[cv2.IMWRITE_WEBP_QUALITY,80])
def bleed(i):                                   # spread colour under transparent pixels so mip-maps keep clean edges
    a=i[...,3:].astype(np.float32)/255;c=i[...,:3].astype(np.float32)*a;C,Wt=c.copy(),a.copy()
    for k in(3,9,27,81,161):
        cb,wb=cv2.GaussianBlur(c,(k,k),0),cv2.GaussianBlur(a,(k,k),0)[...,None];m=Wt<.02;C=np.where(m,cb,C);Wt=np.where(m,wb,Wt)
    return np.dstack([np.clip(C/np.maximum(Wt,1e-4),0,255),i[...,3]]).astype(np.uint8)
def atlas(names,out,px,q=86):
    r=[]
    for n in names:
        i=cv2.imread(f"{B}/{n}.png",-1);a=i[...,3:]/255.;i[...,:3]=np.clip(i[...,:3],0,255);r.append(bleed(cv2.resize(i,(px,px),interpolation=cv2.INTER_AREA)))
    cv2.imwrite(out,cv2.hconcat(r),[cv2.IMWRITE_WEBP_QUALITY,q])
atlas(["twig_a","twig_b"],f"{O}/twigs.webp",512)
import bpy
im=bpy.data.images.load(os.path.abspath(f"{A}/sky.exr"));im.colorspace_settings.name="Non-Color";q=np.empty(im.size[0]*im.size[1]*4,np.float32);im.pixels.foreach_get(q);e=np.ascontiguousarray(q.reshape(im.size[1],im.size[0],4)[::-1,:,2::-1])
h,w=e.shape[:2];L=e.sum(2);y,x=np.unravel_index(cv2.GaussianBlur(L,(9,9),0).argmax(),L.shape)
# Blender equirectangular: u=.5-atan2(y,x)/2pi, v=.5+elev/pi
u,v=(x+.5)/w,1-(y+.5)/h;az=(.5-u)*2*math.pi;el=(v-.5)*math.pi;d=[math.cos(az)*math.cos(el),math.sin(az)*math.cos(el),math.sin(el)];print("sun dir (x east,y north,z up)",d,"elev",math.degrees(el),"median sky",np.median(e[:h//2],(0,1))[::-1],"size",e.shape)
s=cv2.resize(e,(3072,1536),interpolation=cv2.INTER_AREA)[:800];K=.62;im=np.clip(s*K,0,1);im=np.where(im<=.0031308,im*12.92,1.055*im**(1/2.4)-.055);cv2.imwrite(f"{O}/sky.jpg",(im*255+.5).astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,84])
json.dump(dict(sun=d,rows=800/1536),open(f"{O}/sky.json","w"))

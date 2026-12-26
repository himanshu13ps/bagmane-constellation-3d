"""Procedural + CC0-texture PBR materials."""
import bpy,os
def reset():
    for m in list(bpy.data.materials):bpy.data.materials.remove(m)
class N:
    def __init__(s,name):
        m=bpy.data.materials.get(name) or bpy.data.materials.new(name)
        if hasattr(m,"use_nodes") and not m.node_tree:m.use_nodes=True
        s.m=m;s.t=m.node_tree;s.t.nodes.clear();s.out=s("ShaderNodeOutputMaterial")
    def __call__(s,k,**kw):
        n=s.t.nodes.new(k)
        for a,b in kw.items():setattr(n,a,b)
        return n
    def l(s,a,b):s.t.links.new(a,b)
    def attr(s,n):return s("ShaderNodeAttribute",attribute_name=n)
    def math(s,op,a,b=None,c=None):
        n=s("ShaderNodeMath",operation=op)
        for i,v in enumerate((a,b,c)):
            if v is None:continue
            if isinstance(v,(int,float)):n.inputs[i].default_value=v
            else:s.l(v,n.inputs[i])
        return n.outputs[0]
    def mix(s,f,a,b,mode="MIX"):
        n=s("ShaderNodeMix",data_type="RGBA",blend_type=mode)
        for i,v in((0,f),(6,a),(7,b)):
            if isinstance(v,(int,float)):n.inputs[i].default_value=v
            elif isinstance(v,(tuple,list)):n.inputs[i].default_value=(*v[:3],1)
            else:s.l(v,n.inputs[i])
        return n.outputs[2]
    def noise(s,scale,det=3,vec=None):
        n=s("ShaderNodeTexNoise");n.inputs["Scale"].default_value=scale;n.inputs["Detail"].default_value=det
        if vec:s.l(vec,n.inputs["Vector"])
        return n.outputs[0]
    def ramp(s,f,*st):
        n=s("ShaderNodeValToRGB");e=n.color_ramp.elements
        while len(e)<len(st):e.new(.5)
        for q,(p,c) in zip(e,st):q.position=p;q.color=(*c,1) if len(c)==3 else c
        s.l(f,n.inputs[0]);return n.outputs[0]
    def bsdf(s,col,rough=.6,metal=0,nor=None,spec=None):
        b=s("ShaderNodeBsdfPrincipled")
        for k,v in(("Base Color",col),("Roughness",rough),("Metallic",metal)):
            if isinstance(v,(int,float)):b.inputs[k].default_value=v
            elif isinstance(v,(tuple,list)):b.inputs[k].default_value=(*v,1)
            else:s.l(v,b.inputs[k])
        if spec is not None:b.inputs["Specular IOR Level"].default_value=spec
        if nor:s.l(nor,b.inputs["Normal"])
        s.l(b.outputs[0],s.out.inputs[0]);return b
    def pos(s):return s("ShaderNodeNewGeometry").outputs["Position"]
    def bump(s,h,st=.3,d=.05):
        n=s("ShaderNodeBump");n.inputs["Strength"].default_value=st;n.inputs["Distance"].default_value=d;s.l(h,n.inputs["Height"]);return n.outputs[0]
def night_group():
    g=bpy.data.node_groups.get("NIGHT")
    if not g:
        g=bpy.data.node_groups.new("NIGHT","ShaderNodeTree");g.interface.new_socket("Night",in_out="OUTPUT",socket_type="NodeSocketFloat")
        v=g.nodes.new("ShaderNodeValue");v.name="V";o=g.nodes.new("NodeGroupOutput");g.links.new(v.outputs[0],o.inputs[0]);v.outputs[0].default_value=0
    return g
def ngt(n):
    q=n("ShaderNodeGroup");q.node_tree=night_group();return q.outputs[0]
def plain(name,c,r=.6,m=0,var=.12,sc=.6,bump=0):
    n=N(name);p=n.pos();f=n.noise(sc,4,p);d=tuple(x*(1-var) for x in c);u=tuple(min(1,x*(1+var)) for x in c)
    n.bsdf(n.ramp(f,(.3,d),(.7,u)),r,m,n.bump(n.noise(14,3,p),bump,.02) if bump else None)
def panel(name,c,pw,ph,var=.1,joint=.012,r=.55,m=0,off=0,jc=.45,streak=.12):
    """Cladding panels laid out in wall metres, with tone variation, joints and faint weather streaks."""
    n=N(name);uv=n("ShaderNodeUVMap",uv_map="UVMap").outputs[0]
    b=n("ShaderNodeTexBrick",offset=off,squash=1);b.inputs["Scale"].default_value=1
    for k,v in(("Mortar Size",joint),("Mortar Smooth",.1),("Bias",0),("Brick Width",pw),("Row Height",ph)):b.inputs[k].default_value=v
    b.inputs["Color1"].default_value=(*[x*(1-var) for x in c],1);b.inputs["Color2"].default_value=(*[min(1,x*(1+var)) for x in c],1);b.inputs["Mortar"].default_value=(*[x*jc for x in c],1)
    n.l(uv,b.inputs["Vector"]);mp=n("ShaderNodeMapping");mp.inputs["Scale"].default_value=(1.3,.05,1);n.l(uv,mp.inputs[0])
    st=n.ramp(n.noise(1,4,mp.outputs[0]),(.35,(1-streak*2,)*3),(.65,(1,1,1)))
    n.bsdf(n.mix(1,b.outputs[0],st,"MULTIPLY"),r,m,n.bump(b.outputs[1],-.4,.03))
def glass(name,tint,refl,inner,dark=1.0,lit=(1,.86,.62)):
    """Coated facade glass: reflective skin over a dim interior; each pane is slightly out of plane."""
    n=N(name);r=n.attr("rnd").outputs["Fac"];w=n("ShaderNodeTexWhiteNoise",noise_dimensions="1D");n.l(r,w.inputs["W"])
    ge=n("ShaderNodeNewGeometry").outputs["Normal"]
    v=n("ShaderNodeVectorMath",operation="SUBTRACT");n.l(w.outputs["Color"],v.inputs[0]);v.inputs[1].default_value=(.5,.5,.5)
    v2=n("ShaderNodeVectorMath",operation="SCALE");n.l(v.outputs[0],v2.inputs[0]);v2.inputs["Scale"].default_value=.012
    v3=n("ShaderNodeVectorMath",operation="ADD");n.l(ge,v3.inputs[0]);n.l(v2.outputs[0],v3.inputs[1]);nm=n("ShaderNodeVectorMath",operation="NORMALIZE");n.l(v3.outputs[0],nm.inputs[0]);nor=nm.outputs[0]
    g=n("ShaderNodeBsdfGlossy");g.inputs["Color"].default_value=(*refl,1);g.inputs["Roughness"].default_value=.015;n.l(nor,g.inputs["Normal"])
    d=n("ShaderNodeBsdfDiffuse");n.l(n.ramp(w.outputs["Value"],(0,tuple(x*.6 for x in inner)),(.8,inner),(.92,tuple(min(1,x*1.7+.015) for x in inner)),(1,tuple(min(1,x*2.4+.03) for x in inner))),d.inputs[0])
    lw=n("ShaderNodeFresnel");lw.inputs["IOR"].default_value=1.5
    f=n.math("ADD",n.math("MULTIPLY",lw.outputs[0],1-tint),tint);mx=n("ShaderNodeMixShader");n.l(f,mx.inputs[0]);n.l(d.outputs[0],mx.inputs[1]);n.l(g.outputs[0],mx.inputs[2])
    # after dark: whole office bays light up per floor, brightest near the ceiling
    p=n.pos();sc=n("ShaderNodeVectorMath",operation="DIVIDE");n.l(p,sc.inputs[0]);sc.inputs[1].default_value=(17,17,4.1);fl=n("ShaderNodeVectorMath",operation="FLOOR");n.l(sc.outputs[0],fl.inputs[0]);wc=n("ShaderNodeTexWhiteNoise",noise_dimensions="3D");n.l(fl.outputs[0],wc.inputs["Vector"])
    z=n("ShaderNodeSeparateXYZ");n.l(sc.outputs[0],z.inputs[0]);fz=n.math("FRACT",z.outputs[2]);on=n.math("GREATER_THAN",wc.outputs["Value"],.42);lv=n.math("MULTIPLY",n.math("ADD",n.math("MULTIPLY",wc.outputs["Value"],.30),.05),n.math("ADD",n.math("MULTIPLY",w.outputs["Value"],.35),.75));lv=n.math("MULTIPLY",lv,n.math("ADD",n.math("MULTIPLY",fz,.9),.35))
    e=n("ShaderNodeEmission");n.l(n.mix(wc.outputs["Value"],lit,(1,.93,.80)),e.inputs[0]);n.l(n.math("MULTIPLY",n.math("MULTIPLY",on,ngt(n)),lv),e.inputs[1])
    a=n("ShaderNodeAddShader");n.l(mx.outputs[0],a.inputs[0]);n.l(e.outputs[0],a.inputs[1]);n.l(a.outputs[0],n.out.inputs[0])
def emis(name,c,day,night):
    n=N(name);b=n.bsdf(tuple(min(1,x) for x in c),.4);b.inputs["Emission Color"].default_value=(*c,1);n.l(n.math("ADD",n.math("MULTIPLY",ngt(n),night-day),day),b.inputs["Emission Strength"])
def tex(name,file,T,scale,tint=(1,1,1),sat=1,val=1,rough=None,blend=None,nst=.7):
    """World-projected CC0 texture; optional second texture mixed by large noise to hide tiling."""
    n=N(name);p=n.pos()
    def img(f,sc,cs,rot=0):
        m=n("ShaderNodeMapping");m.inputs["Scale"].default_value=(1/sc,)*3;m.inputs["Rotation"].default_value=(0,0,rot);n.l(p,m.inputs[0])
        i=n("ShaderNodeTexImage");i.image=bpy.data.images.load(os.path.join(T,f),check_existing=True);i.image.colorspace_settings.name=cs;n.l(m.outputs[0],i.inputs[0]);return i.outputs[0]
    c=img(file+"_Diffuse.jpg",scale,"sRGB");c2=img(file+"_Diffuse.jpg",scale*2.7,"sRGB",.7);c=n.mix(n.ramp(n.noise(.05,2,p),(.4,(0,0,0)),(.6,(1,1,1))),c,c2)
    if blend:
        f2,s2,lo,hi=blend;c=n.mix(n.ramp(n.noise(.045,5,p),(lo,(0,0,0)),(hi,(1,1,1))),c,img(f2+"_Diffuse.jpg",s2,"sRGB",.3))
    h=n("ShaderNodeHueSaturation");h.inputs["Saturation"].default_value=sat;h.inputs["Value"].default_value=val;n.l(c,h.inputs["Color"])
    c=n.mix(1,h.outputs[0],tint,"MULTIPLY");c=n.mix(1,c,n.ramp(n.noise(.02,4,p),(.3,(.78,)*3),(.7,(1.0,)*3)),"MULTIPLY")
    nm=n("ShaderNodeNormalMap",space="WORLD");n.l(img(file+"_nor_gl.jpg",scale,"Non-Color"),nm.inputs[1]);nm.inputs[0].default_value=nst
    r=img(file+"_Rough.jpg",scale,"Non-Color") if rough is None else rough
    n.bsdf(c,r,0,nm.outputs[0])
def make(A):
    T=os.path.join(A,"tex")
    # facade glass
    glass("glass_blue",.30,(.50,.68,.92),(.012,.028,.060));glass("glass_blue_sp",.24,(.40,.56,.82),(.010,.020,.045))
    glass("glass_teal",.30,(.48,.82,.86),(.012,.045,.05));glass("glass_teal_sp",.24,(.42,.72,.76),(.012,.035,.04))
    glass("glass_dark",.24,(.62,.72,.80),(.010,.013,.018));glass("glass_dark_sp",.18,(.45,.52,.58),(.010,.012,.015))
    glass("glass_sky",.34,(.66,.84,.95),(.05,.085,.10));glass("glass_sky_sp",.28,(.55,.72,.82),(.035,.06,.07));glass("glass_clear",.16,(.85,.95,1),(.05,.06,.06));glass("glass_clear_sp",.16,(.7,.8,.86),(.035,.04,.042))
    glass("glass_green",.28,(.62,.86,.80),(.015,.035,.030));glass("glass_green_sp",.22,(.5,.7,.66),(.012,.026,.024))
    # cladding
    panel("terracotta",(.46,.195,.105),1.25,.62,.17,.006,.7,jc=.7,off=.5);panel("terracotta_tile",(.56,.20,.095),.9,.6,.07,.012,.55)
    panel("white_panel",(.66,.67,.67),3.0,1.9,.03,.02,.45);panel("silver_panel",(.50,.52,.545),2.4,1.05,.04,.018,.38,.35)
    panel("lilac_panel",(.42,.43,.50),2.4,1.05,.04,.018,.4,.3);panel("beige_metal",(.47,.42,.35),1.5,.95,.05,.02,.42,.25)
    panel("tan_panel",(.47,.335,.205),20,4.0,.05,.012,.55,jc=.5);panel("bronze_dark",(.055,.048,.043),3,1.3,.1,.015,.5,.2)
    panel("yellow_stone",(.58,.38,.16),1.2,.8,.16,.008,.7,jc=.75,off=.5);panel("beige_stone",(.52,.42,.32),1.6,.8,.07,.01,.7,jc=.7,off=.5)
    panel("grey_granite",(.17,.18,.19),1.5,.75,.16,.01,.45,off=.5);panel("grey_panel",(.34,.36,.40),1.8,1.8,.05,.02,.5);panel("red_panel",(.42,.10,.05),2.4,1.0,.05,.03,.5)
    plain("concrete",(.40,.39,.37),.85,var=.2,bump=.2);plain("concrete_col",(.38,.37,.35),.75,var=.16,sc=1.2,bump=.15)
    plain("alu_white",(.75,.76,.77),.35,.3,.03);plain("alu_dark",(.05,.055,.06),.4,.6,.05);plain("paint_white",(.72,.71,.68),.7,var=.1,sc=.3);plain("metal_grey",(.38,.40,.41),.45,.6,.1)
    plain("bronze_soffit",(.36,.22,.12),.4,.4,.06);plain("lobby",(.55,.42,.28),.5,var=.1);plain("rubber",(.02,.02,.02),.85);plain("sign_black",(.03,.03,.035),.5);plain("sign_blue",(.02,.05,.30),.5)
    n=N("roof");p=n.pos();n.bsdf(n.mix(n.ramp(n.noise(.35,6,p),(.35,(.30,.28,.255)),(.65,(.50,.47,.425))),(1,1,1),n.ramp(n.noise(3,4,p),(.3,(.8,)*3),(.7,(1,1,1))),"MULTIPLY") if False else n.ramp(n.noise(.35,8,p),(.32,(.20,.19,.175)),(.68,(.35,.33,.30))),.9,0,n.bump(n.noise(5,4,p),.2,.03))
    n=N("solar");uv=n("ShaderNodeUVMap",uv_map="UVMap").outputs[0];b=n("ShaderNodeTexBrick",offset=0);b.inputs["Scale"].default_value=1
    for k,v in(("Mortar Size",.03),("Brick Width",1),("Row Height",2)):b.inputs[k].default_value=v
    b.inputs["Color1"].default_value=b.inputs["Color2"].default_value=(.012,.02,.06,1);b.inputs["Mortar"].default_value=(.5,.5,.52,1);n.l(uv,b.inputs[0]);n.bsdf(b.outputs[0],.12)
    # green wall drum
    n=N("green_wall");p=n.pos();f=n.noise(5,8,p);n.bsdf(n.ramp(f,(.3,(.012,.035,.008)),(.55,(.05,.12,.02)),(.75,(.12,.21,.05))),.9,0,n.bump(f,1,.25))
    # context paint: colour comes from the per-face attribute
    n=N("paint");p=n.pos();mp=n("ShaderNodeMapping");mp.inputs["Scale"].default_value=(1.1,1.1,.12);n.l(p,mp.inputs[0])
    n.bsdf(n.mix(1,n.attr("col").outputs["Color"],n.ramp(n.noise(1,6,mp.outputs[0]),(.28,(.58,.56,.52)),(.6,(1,1,1))),"MULTIPLY"),.85,0,n.bump(n.noise(9,3,p),.12,.02))
    glass("window",.20,(.6,.72,.8),(.018,.022,.026));plain("roof_tile",(.38,.13,.07),.8,var=.25,sc=2,bump=.3);plain("tank_black",(.02,.02,.022),.5)
    # ground
    tex("g_base","leafy_grass",T,4,(.70,.95,.64),.85,.68,.95,("dirt_aerial_03",9,.52,.66));tex("g_grass","leafy_grass",T,3.2,(.58,.95,.62),.95,.72,.95,("aerial_grass_rock",12,.60,.75))
    tex("g_lawn","leafy_grass",T,2.6,(.56,.95,.55),1.0,.85,.95);tex("g_forest","forrest_ground_01",T,4,(.8,.95,.7),1,.6,.95,("leafy_grass",3,.45,.55));tex("g_dirt","dirt_aerial_03",T,9,(1,.90,.78),.9,.92,.95,("sparse_grass",6,.50,.72))
    tex("g_asphalt","asphalt_02",T,4.5,(.92,.93,.96),.5,.62);tex("g_walk","pavement_04",T,2.6,(1,.97,.94),.7,.92);tex("g_plaza","brick_pavement_02",T,2.8,(1,.94,.88),.6,.95);tex("g_parking","concrete_floor_02",T,6,(1,1,1),.6,.72)
    plain("kerb",(.48,.47,.45),.85,var=.15);plain("marking",(.72,.72,.69),.7,var=.18,sc=3)
    plain("pitch_green",(.035,.16,.06),.9,var=.15);plain("ballast",(.20,.17,.15),.95,var=.3,sc=4,bump=.6)
    n=N("water");p=n.pos();b=n.bsdf((.012,.035,.028),.05,0,n.bump(n.noise(1.6,4,p),.12,.05));n=N("pool_water");p=n.pos();n.bsdf((.03,.42,.52),.05,0,n.bump(n.noise(2.5,3,p),.15,.05))
    # vehicles
    for k,c in dict(w=(.72,.72,.71),s=(.42,.43,.44),k=(.02,.02,.022),g=(.16,.17,.18),r=(.38,.018,.015),b=(.02,.07,.26),n=(.24,.17,.11)).items():
        n=N("car_"+k);b=n.bsdf(c,.32,.35 if k in"sg" else 0);b.inputs["Coat Weight"].default_value=1;b.inputs["Coat Roughness"].default_value=.03
    for k,c in dict(auto_green=(.02,.16,.05),auto_yellow=(.75,.42,.02),bus_blue=(.03,.16,.42)).items():n=N(k);n.bsdf(c,.4).inputs["Coat Weight"].default_value=.5
    n=N("car_glass");n.bsdf((.01,.012,.015),.03,0,None,.8);n=N("chrome");n.bsdf((.7,.7,.7),.15,1);emis("headlamp",(.95,.93,.85),0,22);emis("taillamp",(.5,.01,.01),0,12);emis("lamp_glow",(1,.80,.52),0,260);emis("warm_strip",(1,.75,.45),.6,9)
    n=N("palm_leaf");p=n("ShaderNodeObjectInfo").outputs["Random"];b=n.bsdf(n.ramp(p,(0,(.075,.13,.018)),(1,(.13,.18,.03))),.75,0,None,.2);n=N("bark");p=n.pos();n.bsdf((.16,.12,.085),.95,0,n.bump(n.noise(8,5,p),.6,.04))
    n=N("hedge");p=n.pos();f=n.noise(7,7,p);n.bsdf(n.ramp(f,(.3,(.008,.025,.006)),(.55,(.035,.10,.018)),(.75,(.09,.18,.035))),.85,0,n.bump(f,1,.2))

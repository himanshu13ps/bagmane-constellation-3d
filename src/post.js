// The cinematic finish: glow around bright things, a touch of blur at speed, and a soft vignette.
import * as THREE from 'three';
const V = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
export class Post {
  constructor(r) {
    this.r = r; const o = { type: THREE.HalfFloatType, depthBuffer: false }; this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.a = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(4, 4, o)); this.b = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(4, 4, o));
    const mk = (f, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: V, fragmentShader: f, depthTest: false, depthWrite: false }); this.bright = mk('uniform sampler2D t;uniform vec2 px;uniform float k;varying vec2 u;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i&1,i>>1)*2.-1.;c+=min(texture2D(t,u+o*px).rgb,vec3(12.));}c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(k,k*2.4,l),1.);}', { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1.6 } });
    this.blur = mk('uniform sampler2D t;uniform vec2 d;varying vec2 u;void main(){vec3 c=texture2D(t,u).rgb*.227;c+=(texture2D(t,u+d*1.385).rgb+texture2D(t,u-d*1.385).rgb)*.316;c+=(texture2D(t,u+d*3.231).rgb+texture2D(t,u-d*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}', { t: { value: null }, d: { value: new THREE.Vector2() } });
    this.out = mk(`uniform sampler2D t,b0,b1,b2;uniform float glow,speed;varying vec2 u;void main(){vec2 q=u-.5;vec3 c=texture2D(t,u).rgb;float e=smoothstep(.10,.55,length(q));if(speed>.01&&e>.0){for(int i=1;i<6;i++)c+=texture2D(t,u-q*float(i)*.010*speed*e).rgb;c/=6.;}
      c+=(texture2D(b0,u).rgb*.5+texture2D(b1,u).rgb*.35+texture2D(b2,u).rgb*.4)*glow;c*=1.-.30*smoothstep(.35,.85,length(q*vec2(1.,.86)));gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`, { t: { value: this.main.texture }, b0: { value: this.a[0].texture }, b1: { value: this.a[1].texture }, b2: { value: this.a[2].texture }, glow: { value: .5 }, speed: { value: 0 } });
    this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.out); this.q.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(this.q); this.c = new THREE.Camera();
  }
  size(w, h) { this.main.setSize(w, h); for (let i = 0; i < 3; i++) { const d = 4 << i, W = Math.max(2, w / d | 0), H = Math.max(2, h / d | 0); this.a[i].setSize(W, H); this.b[i].setSize(W, H); } }
  pass(m, to) { this.q.material = m; this.r.setRenderTarget(to); this.r.render(this.s, this.c); }
  render(scene, cam) {
    const r = this.r; r.setRenderTarget(this.main); r.render(scene, cam); const su = r.shadowMap.autoUpdate; this.bright.uniforms.t.value = this.main.texture; this.bright.uniforms.px.value.set(1 / this.main.width, 1 / this.main.height); this.pass(this.bright, this.a[0]);
    for (let i = 0; i < 3; i++) { const A = this.a[i], B = this.b[i], src = i ? this.a[i - 1] : A; this.blur.uniforms.t.value = src.texture; this.blur.uniforms.d.value.set(1 / A.width, 0); this.pass(this.blur, B); this.blur.uniforms.t.value = B.texture; this.blur.uniforms.d.value.set(0, 1 / A.height); this.pass(this.blur, A); }
    this.pass(this.out, null); r.shadowMap.autoUpdate = su;
  }
}

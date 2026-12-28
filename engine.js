/* 보정 엔진 (WebGL2) — 카메라 화면을 그래픽칩에서 바로 보정한다.
   순서: 줄이기+피부색 찾기 → 윤곽은 살리는 흐림 → 빛번짐용 넓은 흐림 → 메이크업 자리 → 얼굴형을 밀면서 모두 합치기 → 스티커 */
(function () {
  'use strict';
  const FILTERS = DATA.FILTERS, MAXW = 32, GX = 44, GY = 60;

  const VS = `#version 300 es
  in vec2 p; out vec2 uv;
  void main(){ uv = p*.5+.5; gl_Position = vec4(p,0.,1.); }`;

  const HEAD = `#version 300 es
  precision highp float; in vec2 uv; out vec4 o;
  float luma(vec3 c){ return dot(c, vec3(.299,.587,.114)); }
  `;

  const FS_DOWN = HEAD + `
  uniform sampler2D src; uniform vec4 crop; uniform float mirror; uniform vec2 px;
  float skinOf(vec3 c){
    float y=luma(c), cb=.5-.1687*c.r-.3313*c.g+.5*c.b, cr=.5+.5*c.r-.4187*c.g-.0813*c.b;
    return smoothstep(.512,.55,cr)*(1.-smoothstep(.67,.71,cr))
         * smoothstep(.26,.32,cb)*(1.-smoothstep(.485,.505,cb))*smoothstep(.07,.2,y);
  }
  vec3 at(vec2 q){ return texture(src, crop.xy + q*crop.zw).rgb; }
  void main(){
    vec2 q = uv; if(mirror>.5) q.x = 1.-q.x;
    vec3 c = (at(q+px*vec2(-.25,-.25))+at(q+px*vec2(.25,-.25))+at(q+px*vec2(-.25,.25))+at(q+px*vec2(.25,.25)))*.25;
    o = vec4(c, skinOf(c));
  }`;

  // 색 차이가 큰 곳(눈썹·머리카락)은 섞지 않는 흐림. 알파(피부 지도)는 보통 흐림
  const FS_BLUR = HEAD + `
  uniform sampler2D src; uniform vec2 dir; uniform float range;
  void main(){
    vec4 m = texture(src, uv); vec3 sum = m.rgb; float w = 1., a = m.a, aw = 1.;
    for(int i=1;i<=6;i++){
      float x = float(i), g = exp(-x*x/20.);
      for(int s=-1;s<=1;s+=2){
        vec4 t = texture(src, uv + dir*x*float(s));
        vec3 d = t.rgb-m.rgb; float k = g*exp(-dot(d,d)/(range*range));
        sum += t.rgb*k; w += k; a += t.a*g; aw += g;
      }
    }
    o = vec4(sum/w, a/aw);
  }`;

  const VS_MASK = `#version 300 es
  in vec2 p; in vec2 c; flat out int ch; out float a;
  void main(){ ch = int(c.x+.5); a = c.y; gl_Position = vec4(p*2.-1.,0.,1.); }`;
  const FS_MASK = `#version 300 es
  precision highp float; flat in int ch; in float a;
  layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
  vec4 pick(int b){ return vec4(ch==b, ch==b+1, ch==b+2, ch==b+3)*a; }
  void main(){ o0 = pick(0); o1 = pick(4); o2 = pick(8); }`;

  // 얼굴형 보정은 촘촘한 그물의 꼭짓점에서만 계산해서 가볍다
  const VS_WARP = `#version 300 es
  precision highp float;
  in vec2 p; out vec2 uv; out vec2 at; uniform float flip, asp; uniform int n; uniform vec4 W[${MAXW}]; uniform vec2 D[${MAXW}];
  uniform float waist, legs; uniform vec2 mid;
  void main(){
    vec2 q = vec2(p.x, p.y/asp), m = vec2(0.);
    for(int i=0;i<n;i++){
      vec2 d = q-W[i].xy; float t = dot(d,d)/(W[i].z*W[i].z);
      if(t<1.){ float f=(1.-t)*(1.-t); m -= D[i]*f + d*W[i].w*f; }
    }
    vec2 e = smoothstep(vec2(0.),vec2(.04),p)*smoothstep(vec2(0.),vec2(.04),1.-p);
    m *= e; at = p; uv = p + vec2(m.x, m.y*asp);
    // 몸매: 허리 높이 둘레를 가운데로 당기고, 아래 절반은 위쪽(허벅지)을 늘린다. 화면 끝은 그대로
    if(waist>0.){ float dx = p.x-mid.x, dy = (p.y-mid.y)/.11; uv.x += dx*waist*.22*exp(-dy*dy)*exp(-dx*dx/.05)*e.x; }
    if(legs>0. && p.y>.5) uv.y -= legs*.3*(p.y-.5)*(1.-p.y)/.5;
    gl_Position = vec4(p.x*2.-1., flip>.5 ? 1.-p.y*2. : p.y*2.-1., 0., 1.);
  }`;

  const FS_FINAL = HEAD + `
  in vec2 at;
  uniform sampler2D src, soft, wide, mA, mB, mC, seg;
  uniform float hasSeg, wrinkle, hair, bgblur, bgfill; uniform vec3 hairC, bgfillC; uniform vec4 crop; uniform float mirror, asp; uniform vec2 texel;
  uniform float skin, blem, tone, glow, dark, teeth, eyeb, bloom, sharp, bright, con2, sat2, temp2, tint2, vig2, grain2, amt, hasFace, seed;
  uniform float lip, blush, brow, shadow, lens, aegyo, contour, hilite;
  uniform vec4 oval[2]; uniform vec2 turn[2];
  uniform vec3 lipC, blushC, browC, shadowC, lensC;
  uniform float temp, tint, sat, con, gam, fade, grain, vig; uniform vec3 sh, hi;
  float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  vec3 raw(vec2 q){ if(mirror>.5) q.x = 1.-q.x; return texture(src, crop.xy+q*crop.zw).rgb; }
  vec3 curve(vec3 c, float k){ return k>0. ? mix(c, c*c*(3.-2.*c), k) : mix(c, vec3(.55), -k*.5); }
  vec3 balance(vec3 c, float t, float g){ return clamp(c*vec3(1.+t*.13+g*.03, 1.+t*.02-g*.06, 1.-t*.15+g*.04),0.,1.); }
  float edge(){ vec2 v = at-.5; return smoothstep(.12,.55,dot(v,v)*1.15); }
  // 얼굴 안쪽이면 1. 머리카락·갈색 옷이 피부색과 비슷해도 뭉개지지 않게 얼굴 밖은 약하게 한다
  float inFace(){
    float f = 0.; vec2 q = vec2(uv.x, uv.y/asp);
    for(int i=0;i<2;i++){ vec2 d = q-oval[i].xy; d = vec2(dot(d,turn[i]), dot(d,vec2(-turn[i].y,turn[i].x)))*oval[i].zw; f = max(f, 1.-smoothstep(.8,1.15,length(d))); }
    return f;
  }
  float noise(){ return hash(floor(at*vec2(asp,1.)*1400.)+seed)-.5; }
  vec3 look(vec3 c){
    c = curve(pow(max(balance(c,temp,tint),0.), vec3(1./gam)), con);
    float l = luma(c);
    c = mix(vec3(l), c, sat);
    c += sh*(1.-l)*(1.-l) + hi*l*l;
    c = c*(1.-fade)+fade*vec3(.95,.93,.92)*(1.-c);
    c += noise()*grain*2.*(1.-l*.6);
    return clamp(c*(1.-vig*edge()),0.,1.);
  }
  void main(){
    vec3 c = raw(uv); vec4 b = texture(soft, uv);
    float back = 0., locks = 0.;
    if(hasSeg>.5){ vec2 q = uv; if(mirror>.5) q.x = 1.-q.x; vec2 s = texture(seg, crop.xy+q*crop.zw).rg; back = smoothstep(.25,.75,s.r); locks = smoothstep(.2,.8,s.g); }
    c = mix(c, texture(wide, uv).rgb, back*min(1., bgblur*1.25));
    vec4 A = vec4(0.), B = vec4(0.), C = vec4(0.);
    if(hasFace>.5){ A = texture(mA,uv); B = texture(mB,uv); C = texture(mC,uv); }
    float guard = 1.-smoothstep(.1,.6,B.w), eye = smoothstep(.8,.97,B.w), sk = b.a*guard;
    if(hasFace>.5) sk *= mix(.25,1.,inFace());
    sk *= 1.-back;

    // 피부: 원본과 부드러운 판의 작은 차이(결·잡티)만 줄이고 큰 차이(윤곽)는 둔다. 잡티는 어두운 점을 더 넓게 잡는다
    vec3 d = c-b.rgb; float n = length(d), down = step(luma(d),0.);
    float keep = smoothstep(.10,.26,n), keepD = smoothstep(.22,.42,n);
    c -= d*sk*max(skin*(1.-keep)*.88, blem*down*(1.-keepD)*.95);
    if(sharp>0.){
      vec3 s4 = (raw(uv+vec2(texel.x,0.))+raw(uv-vec2(texel.x,0.))+raw(uv+vec2(0.,texel.y))+raw(uv-vec2(0.,texel.y)))*.25;
      c += (raw(uv)-s4)*sharp*1.6*(1.-sk*max(skin,blem)*.85)*(1.-back*bgblur);
    }
    // 주름: 얼굴 피부에서 주위보다 어두운 골을 메운다
    if(wrinkle>0. && hasFace>.5) c -= min(d, vec3(0.))*sk*inFace()*wrinkle*(1.-smoothstep(.24,.5,n));
    c = clamp(c,0.,1.); float l = luma(c);
    // 피부 톤: + 맑고 하얗게, - 건강하게 그을린
    if(tone>0.) c = mix(c, mix(vec3(l),1.-(1.-c)*(1.-c*.36),.86)+vec3(.030,.006,.026), sk*tone);
    else if(tone<0.) c = mix(c, pow(c,vec3(1.22,1.34,1.5)), sk*-tone);
    c = clamp(c,0.,1.);                  // 1을 넘으면 아래 pow 가 깨져 검은 점이 생긴다

    if(hasFace>.5){
      c = mix(c, 1.-pow(1.-c, vec3(1.42,1.5,1.52)), B.y*dark*(1.-smoothstep(.55,.85,l)));
      float mx=max(c.r,max(c.g,c.b)), mn=min(c.r,min(c.g,c.b)), sa=(mx-mn)/(mx+.001);
      float white = B.z*teeth*smoothstep(.22,.42,l)*(1.-smoothstep(.34,.55,sa));
      c = mix(c, clamp(vec3(luma(c))*vec3(1.1,1.12,1.15)+.02,0.,1.), white*.85);
      if(eyeb>0.) c = mix(c, clamp((c-.42)*1.35+.5,0.,1.), eye*eyeb*.75);
      l = luma(c);
      c = mix(c, lensC*(l*1.7+.14)+l*l*.5, C.w*eye*lens*.85*(1.-smoothstep(.55,.8,l)));
      c *= 1.-C.y*contour*vec3(.26,.33,.36)*guard;
      c = 1.-(1.-c)*(1.-C.z*hilite*vec3(.34,.31,.27)*smoothstep(.2,.6,l));
      c = 1.-(1.-c)*(1.-C.x*aegyo*vec3(.26,.21,.19)*(1.-eye));
      c = mix(c, c*(blushC*.75+.32)+blushC*.10, A.y*blush*.85*(.4+.6*guard));
      c = mix(c, c*(shadowC*.8+.18)+shadowC*.06, A.w*shadow*.9*(1.-eye));
      c = mix(c, browC*(l*.9+.28), A.z*brow*.6*(1.-smoothstep(.45,.85,l)*.5));
      l = luma(c);
      c = mix(c, lipC*(l*1.25+.28)+pow(l,3.)*.25, A.x*lip*.8);
      c = mix(c, vec3(.075,.05,.05), B.x*.92);
    }

    if(hair>0.){ c = clamp(c,0.,1.); l = luma(c); c = mix(c, clamp(hairC*(l*1.7+.18)+l*l*.3,0.,1.), locks*hair*.85); }
    vec3 wi = texture(wide, uv).rgb;
    c = clamp(c,0.,1.);
    c = bright>=0. ? 1.-pow(1.-c, vec3(1.+bright*.9)) : pow(c, vec3(1.-bright*.8));
    if(glow>0.){
      l = luma(c);
      c += glow*.34*c*(1.-c);
      c = 1.-(1.-c)*(1.-wi*wi*glow*.12);
      c += glow*sk*vec3(.022,.004,.010)*(1.-l);
    }
    if(bloom>0.) c = 1.-(1.-clamp(c,0.,1.))*(1.-smoothstep(.35,1.,wi)*bloom*.6)*(1.-wi*bloom*.12);
    c = curve(balance(clamp(c,0.,1.), temp2, tint2), con2>0. ? con2 : con2*.8);
    c = clamp(mix(vec3(luma(c)), c, 1.+sat2*(sat2>0.?.7:1.)),0.,1.);
    if(amt>0.) c = mix(c, look(c), amt);
    c *= 1.-vig2*.75*edge();
    c = mix(c, bgfillC, back*bgfill);
    c += noise()*grain2*.22 + (hash(gl_FragCoord.xy)-.5)/255.;
    o = vec4(clamp(c,0.,1.),1.);
  }`;

  const VS_SPRITE = `#version 300 es
  in vec2 p; out vec2 uv; uniform vec4 box; uniform float rot, asp, flip, turn;
  void main(){ uv = p; if(turn>.5) uv.x = 1.-uv.x; vec2 q=(p-.5)*box.zw; float s=sin(rot),c=cos(rot);
    q = box.xy + vec2(q.x*c-q.y*s, q.x*s+q.y*c); q.y *= asp;
    gl_Position = vec4(q.x*2.-1., flip>.5 ? 1.-q.y*2. : q.y*2.-1., 0., 1.); }`;
  const FS_SPRITE = `#version 300 es
  precision highp float; in vec2 uv; out vec4 o; uniform sampler2D tex; uniform float alpha;
  void main(){ o = texture(tex, uv)*alpha; }`;

  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const COLORS = {};
  DATA.TABS.forEach((t) => (t.items || []).forEach((i) => { if (i.colors) COLORS[i.k] = i.colors.map((c) => rgb(c[1])); }));

  class Engine {
    constructor(canvas) {
      this.canvas = canvas;
      this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
      if (!this.gl) throw new Error('webgl2');
      this.init();
    }

    init() {
      const gl = this.gl;
      this.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
      this.pDown = this.program(VS, FS_DOWN); this.pBlur = this.program(VS, FS_BLUR);
      this.pMask = this.program(VS_MASK, FS_MASK); this.pFinal = this.program(VS_WARP, FS_FINAL);
      this.pSprite = this.program(VS_SPRITE, FS_SPRITE);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      const vao = (data, attrs, usage, index) => {
        const a = gl.createVertexArray(), b = gl.createBuffer();
        gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, b);
        if (data) gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), usage);
        attrs.forEach(([loc, size, stride, off]) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off); });
        if (index) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW); }
        gl.bindVertexArray(null);
        return { a, b };
      };
      this.tri = vao([-1, -1, 3, -1, -1, 3], [[0, 2, 0, 0]], gl.STATIC_DRAW);
      this.quad = vao([0, 0, 1, 0, 0, 1, 1, 1], [[0, 2, 0, 0]], gl.STATIC_DRAW);
      const g = [], ix = [];
      for (let y = 0; y <= GY; y++) for (let x = 0; x <= GX; x++) g.push(x / GX, y / GY);
      for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) { const i = y * (GX + 1) + x; ix.push(i, i + 1, i + GX + 1, i + 1, i + GX + 2, i + GX + 1); }
      this.grid = vao(g, [[0, 2, 0, 0]], gl.STATIC_DRAW, ix); this.gridN = ix.length;
      this.shape = vao(null, [[0, 2, 16, 0], [1, 2, 16, 8]]);
      this.src = this.texture(); this.srcW = this.srcH = 0;
      this.work = [this.target(), this.target()]; this.wide = [this.target(), this.target()]; this.thumb = this.target();
      this.mask = { fb: gl.createFramebuffer(), tex: [this.texture(), this.texture(), this.texture()], w: 0, h: 0 };
      this.pics = new Map();
      this.Wa = new Float32Array(MAXW * 4); this.Da = new Float32Array(MAXW * 2);
    }

    program(vs, fs) {
      const gl = this.gl, p = gl.createProgram();
      for (const [type, text] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, text); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      gl.bindAttribLocation(p, 0, 'p'); gl.bindAttribLocation(p, 1, 'c');
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
      const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
      for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); }
      return { p, u };
    }

    texture() {
      const gl = this.gl, t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      return t;
    }
    target() { return { tex: this.texture(), fb: this.gl.createFramebuffer(), w: 0, h: 0 }; }
    blank(tex, w, h, at) {
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + at, gl.TEXTURE_2D, tex, 0);
    }
    size(t, w, h) {
      if (t.w === w && t.h === h) return;
      const gl = this.gl;
      gl.activeTexture(gl.TEXTURE0); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
      if (Array.isArray(t.tex)) { t.tex.forEach((x, i) => this.blank(x, w, h, i)); gl.drawBuffers([0, 1, 2].map((i) => gl.COLOR_ATTACHMENT0 + i)); } else this.blank(t.tex, w, h, 0);
      t.w = w; t.h = h;
    }

    // el: video 또는 canvas
    upload(el, w, h, still) {
      const gl = this.gl;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.src);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, el);
      if (still) gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, still ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      this.srcW = w; this.srcH = h;
    }

    use(prog, vao, fb, w, h) {
      const gl = this.gl;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h);
      gl.useProgram(prog.p); gl.bindVertexArray(vao.a);
      return prog.u;
    }
    bind(unit, tex) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); }
    blur(from, to, dx, dy, range) {
      const gl = this.gl, u = this.use(this.pBlur, this.tri, to.fb, to.w, to.h);
      this.bind(0, from.tex); gl.uniform1i(u.src, 0); gl.uniform2f(u.dir, dx / to.w, dy / to.h); gl.uniform1f(u.range, range);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // 부드러운 판은 미리보기든 저장이든 같은 크기라서 보이는 그대로 저장된다
    prepare(s) {
      const gl = this.gl, crop = s.crop, cw = crop[2] * this.srcW, ch = crop[3] * this.srcH, L = s.look;
      const dim = (n) => { const k = n / Math.min(cw, ch); return [Math.max(2, Math.round(cw * k)), Math.max(2, Math.round(ch * k))]; };
      const [w, h] = dim(480), [w2, h2] = dim(120), [w3, h3] = dim(720);
      this.work.forEach((t) => this.size(t, w, h)); this.wide.forEach((t) => this.size(t, w2, h2));
      const u = this.use(this.pDown, this.tri, this.work[0].fb, w, h);
      this.bind(0, this.src);
      gl.uniform1i(u.src, 0); gl.uniform4fv(u.crop, crop); gl.uniform1f(u.mirror, s.mirror ? 1 : 0); gl.uniform2f(u.px, 1 / w, 1 / h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (L.bloom || L.glow || L.bgblur) { this.blur(this.work[0], this.wide[1], 1, 0, 9); this.blur(this.wide[1], this.wide[0], 0, 1, 9); }
      this.hasSeg = !!s.seg;
      if (this.hasSeg) this.segTex = this.picture(s.seg);
      if (L.skin || L.blem || L.wrinkle) {
        const r = 0.17 + 0.13 * Math.max(L.blem, L.wrinkle) / 100;
        this.blur(this.work[0], this.work[1], 1.6, 0, r); this.blur(this.work[1], this.work[0], 0, 1.6, r);
        this.blur(this.work[0], this.work[1], 1, 0, r); this.blur(this.work[1], this.work[0], 0, 1, r);
      }
      this.hasFace = s.shape && s.shape.length > 0;
      if (this.hasFace) {
        this.size(this.mask, w3, h3);
        this.use(this.pMask, this.shape, this.mask.fb, w3, h3);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.shape.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(s.shape), gl.DYNAMIC_DRAW);
        gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
        gl.drawArrays(gl.TRIANGLES, 0, s.shape.length / 4);
        gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
      }
    }

    final(fb, w, h, flip, s, L) {
      const gl = this.gl, u = this.use(this.pFinal, this.grid, fb, w, h), f = FILTERS[L.filter] || FILTERS[0], one = (k, v) => { if (u[k]) gl.uniform1f(u[k], v); };
      [this.src, this.work[0].tex, this.wide[0].tex, ...this.mask.tex].forEach((t, i) => this.bind(i, t));
      ['src', 'soft', 'wide', 'mA', 'mB', 'mC'].forEach((k, i) => gl.uniform1i(u[k], i));
      this.bind(6, this.hasSeg ? this.segTex : this.wide[0].tex); gl.uniform1i(u.seg, 6); one('hasSeg', this.hasSeg ? 1 : 0);
      const mid = s.mid || [0.5, 0.6];
      gl.uniform2f(u.mid, mid[0], mid[1] + (L.waistY || 0) / 100 * 0.2);
      gl.uniform4fv(u.crop, s.crop); one('mirror', s.mirror ? 1 : 0); one('asp', w / h); one('flip', flip ? 1 : 0); one('hasFace', this.hasFace ? 1 : 0); one('seed', s.seed || 0);
      gl.uniform2f(u.texel, 1 / (540 * Math.max(1, w / h)) * 0.6, 1 / (540 * Math.max(1, h / w)) * 0.6);
      const ov = new Float32Array(8), tu = new Float32Array(4);
      (s.ovals || []).slice(0, 2).forEach((a, i) => { ov.set(a.slice(0, 4), i * 4); tu.set(a.slice(4), i * 2); });
      gl.uniform4fv(u.oval, ov); gl.uniform2fv(u.turn, tu);
      const n = Math.min(MAXW, s.warps.length);
      for (let i = 0; i < n; i++) { const a = s.warps[i]; this.Wa.set(a.slice(0, 4), i * 4); this.Da.set(a.slice(4), i * 2); }
      gl.uniform1i(u.n, n); if (n) { gl.uniform4fv(u.W, this.Wa); gl.uniform2fv(u.D, this.Da); }
      for (const k of ['skin', 'blem', 'tone', 'glow', 'dark', 'teeth', 'eyeb', 'bloom', 'sharp', 'bright', 'lip', 'blush', 'brow', 'shadow', 'lens', 'aegyo', 'contour', 'hilite', 'wrinkle', 'hair', 'bgblur', 'bgfill', 'waist', 'legs']) one(k, L[k] / 100);
      for (const k of ['con', 'sat', 'temp', 'tint', 'vig', 'grain']) one(k + '2', L[k] / 100);
      for (const k in COLORS) gl.uniform3fv(u[k + 'C'], COLORS[k][L[k + 'C']] || COLORS[k][0]);
      one('amt', L.filter ? L.amount / 100 : 0);
      for (const k of ['temp', 'tint', 'con', 'fade', 'grain', 'vig']) one(k, f[k] || 0);
      one('sat', f.sat === undefined ? 1 : f.sat); one('gam', f.gam || 1);
      gl.uniform3fv(u.sh, f.sh || [0, 0, 0]); gl.uniform3fv(u.hi, f.hi || [0, 0, 0]);
      gl.drawElements(gl.TRIANGLES, this.gridN, gl.UNSIGNED_SHORT, 0);
    }

    picture(canvas) {
      let t = this.pics.get(canvas);
      const gl = this.gl;
      if (t && t.v === canvas.version) return t.tex;
      if (!t) { t = { tex: this.texture() }; this.pics.set(canvas, t); }
      this.bind(0, t.tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      t.v = canvas.version;
      return t.tex;
    }

    sprites(list, w, h) {
      if (!list.length) return;
      const gl = this.gl;
      const tex = list.map((s) => this.picture(s.pic));
      const u = this.use(this.pSprite, this.quad, null, w, h);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1i(u.tex, 0); gl.uniform1f(u.asp, w / h); gl.uniform1f(u.flip, 1);
      list.forEach((s, i) => {
        this.bind(0, tex[i]);
        gl.uniform4f(u.box, s.x, s.y, s.w, s.h); gl.uniform1f(u.rot, s.rot || 0); gl.uniform1f(u.alpha, s.alpha === undefined ? 1 : s.alpha); gl.uniform1f(u.turn, s.turn ? 1 : 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      });
      gl.disable(gl.BLEND);
    }

    // s: { crop, mirror, look, warps, shape, sprites, seed }
    render(w, h, s) {
      if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
      this.prepare(s);
      const gl = this.gl, bw = gl.drawingBufferWidth, bh = gl.drawingBufferHeight;
      this.final(null, bw, bh, true, s, s.look);
      this.sprites(s.sprites, bw, bh);
    }

    // 필터 고르기 칸의 작은 그림들 (render 바로 뒤에 부른다)
    thumbs(s, canvases) {
      const gl = this.gl, S = 112, cw = s.crop[2] * this.srcW, ch = s.crop[3] * this.srcH;
      const w = cw < ch ? S : Math.round(S * cw / ch), h = cw < ch ? Math.round(S * ch / cw) : S;
      this.size(this.thumb, w, h);
      const px = new Uint8Array(S * S * 4);
      canvases.forEach((c, i) => {
        this.final(this.thumb.fb, w, h, false, s, Object.assign({}, s.look, { filter: i, amount: 100 }));
        gl.readPixels((w - S) >> 1, Math.round((h - S) * 0.35), S, S, gl.RGBA, gl.UNSIGNED_BYTE, px);
        c.width = c.height = S;
        const g = c.getContext('2d'), im = g.createImageData(S, S);
        im.data.set(px); g.putImageData(im, 0, 0);
      });
    }
  }
  window.Engine = Engine;
})();

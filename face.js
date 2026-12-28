/* 얼굴 인식(MediaPipe, 폰 안에서만 돎)과 얼굴 점으로 만드는 모양:
   - warps(): 얼굴형 보정에 쓰는 «밀기·키우기» 점들
   - masks(): 메이크업을 칠할 자리(삼각형 묶음) */
(function () {
  'use strict';

  const UP_LIP = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291], LO_LIP = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291];
  const UP_IN = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308], LO_IN = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308];
  // 한쪽 얼굴씩: 눈(바깥→안쪽), 눈썹(바깥→안쪽), 턱선(귀→턱끝)
  const SIDES = [
    { up: [33, 246, 161, 160, 159, 158, 157, 173, 133], lo: [33, 7, 163, 144, 145, 153, 154, 155, 133],
      browU: [70, 63, 105, 66, 107], browL: [46, 53, 52, 65, 55], iris: 468, wing: 129, cheek: 50, mouth: 61, ear: 234,
      jaw: [234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152], push: [132, 172, 150], bone: 117, noseTop: 193, noseSide: 198 },
    { up: [263, 466, 388, 387, 386, 385, 384, 398, 362], lo: [263, 249, 390, 373, 374, 380, 381, 382, 362],
      browU: [300, 293, 334, 296, 336], browL: [276, 283, 282, 295, 285], iris: 473, wing: 358, cheek: 280, mouth: 291, ear: 454,
      jaw: [454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152], push: [361, 397, 379], bone: 346, noseTop: 417, noseSide: 420 }
  ];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k];
  const mid = (a, b, k) => [a[0] + (b[0] - a[0]) * (k === undefined ? 0.5 : k), a[1] + (b[1] - a[1]) * (k === undefined ? 0.5 : k)];
  const len = (a) => Math.hypot(a[0], a[1]), dist = (a, b) => len(sub(a, b)), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };

  class Faces {
    constructor() {
      this.state = 'off'; this.list = []; this.ms = 0; this.stamp = 0; this.skip = 0; this.mode = 'VIDEO';
      this.small = document.createElement('canvas');
      this.ctx = this.small.getContext('2d', { alpha: false });
    }

    load() {
      if (this.job) return this.job;
      this.state = 'loading';
      this.job = (async () => {
        const base = new URL('vendor/mediapipe/', document.baseURI).href;
        const { FaceLandmarker } = await import(base + 'vision_bundle.js');
        const files = { wasmLoaderPath: base + 'wasm/vision_wasm_internal.js', wasmBinaryPath: base + 'wasm/vision_wasm_internal.wasm' };
        const make = (delegate) => FaceLandmarker.createFromOptions(files, {
          canvas: document.createElement('canvas'), runningMode: 'VIDEO', numFaces: 2,
          baseOptions: { modelAssetPath: base + 'face_landmarker.task', delegate }
        });
        // 첫 인식은 준비 때문에 오래 걸리므로 빈 그림으로 미리 한 번 돌려 둔다. 그래픽칩이 안 되면 CPU 로
        const warm = (t) => { this.small.width = 48; this.small.height = 64; t.detectForVideo(this.small, this.tick()); return t; };
        try { this.task = warm(await make('GPU')); this.kind = '그래픽칩'; }
        catch (e) { console.warn('얼굴 인식: 그래픽칩 실패, CPU 로', e); this.task = warm(await make('CPU')); this.kind = 'CPU'; }
        this.state = 'on';
      })().catch((e) => { console.error(e); this.state = 'failed'; });
      return this.job;
    }

    tick() { return (this.stamp = Math.max(this.stamp + 1, Math.round(performance.now()))); }
    reset() { this.list = []; this.skip = 0; }

    draw(el, w, h, side) {
      const k = Math.min(1, side / Math.max(w, h)), sw = Math.round(w * k), sh = Math.round(h * k);
      if (this.small.width !== sw || this.small.height !== sh) { this.small.width = sw; this.small.height = sh; }
      this.ctx.drawImage(el, 0, 0, sw, sh);
    }

    // 카메라 한 장면. 인식이 느린 폰에서는 한두 장면씩 건너뛴다
    live(el, w, h) {
      if (this.state !== 'on') return;
      if (this.skip > 0) { this.skip--; return; }
      const t0 = performance.now();
      if (this.mode !== 'VIDEO') { this.task.setOptions({ runningMode: 'VIDEO' }); this.mode = 'VIDEO'; }
      this.draw(el, w, h, 512);
      let found = [];
      try { found = this.task.detectForVideo(this.small, this.tick()).faceLandmarks; } catch (e) { console.warn(e); }
      this.follow(found, w / h, t0);
      const ms = performance.now() - t0;
      this.ms = this.ms ? this.ms * 0.9 + ms * 0.1 : ms;
      this.skip = this.ms > 30 ? 2 : this.ms > 15 ? 1 : 0;
    }

    async still(el, w, h) {
      await this.load();
      if (this.state !== 'on') return;
      if (this.mode !== 'IMAGE') { await this.task.setOptions({ runningMode: 'IMAGE' }); this.mode = 'IMAGE'; }
      this.draw(el, w, h, 1280);
      const found = this.task.detect(this.small).faceLandmarks;
      this.list = found.map((f) => ({ pts: f.map((p) => [p.x, p.y]), on: 1, seen: 0 }));
    }

    // 떨림은 줄이고 빠른 움직임은 바로 따라간다
    follow(found, asp, now) {
      const left = this.list.slice(), next = [];
      for (const f of found) {
        const size = Math.hypot(f[234].x - f[454].x, (f[234].y - f[454].y) / asp) || 0.01;
        let best = -1, bd = size * 0.8;
        left.forEach((o, i) => { const d = Math.hypot(o.pts[1][0] - f[1].x, (o.pts[1][1] - f[1].y) / asp); if (d < bd) { bd = d; best = i; } });
        if (best < 0) { next.push({ pts: f.map((p) => [p.x, p.y]), on: 0.2, seen: now }); continue; }
        const o = left.splice(best, 1)[0];
        const move = Math.hypot(o.pts[1][0] - f[1].x, (o.pts[1][1] - f[1].y) / asp) / size;
        const a = Math.min(1, 0.35 + move * 22);
        f.forEach((p, i) => { const q = o.pts[i]; q[0] += (p.x - q[0]) * a; q[1] += (p.y - q[1]) * a; });
        o.on = Math.min(1, o.on + 0.2); o.seen = now; next.push(o);
      }
      for (const o of left) if (now - o.seen < 350) { o.on = Math.max(0, o.on - 0.12); next.push(o); }
      this.list = next.slice(0, 2);
    }

    // 원본 좌표 → 화면 좌표(너비를 1로 둔 정사각 눈금). crop·거울 반영
    view(crop, mirror, asp) {
      return this.list.map((f) => {
        const P = f.pts.map(([x, y]) => { const u = (x - crop[0]) / crop[2]; return [mirror ? 1 - u : u, (y - crop[1]) / crop[3] / asp]; });
        const a = mid(P[33], P[133]), b = mid(P[263], P[362]);
        const right = unit(a[0] < b[0] ? sub(b, a) : sub(a, b)), down = [-right[1], right[0]];
        // 옆을 보면 너비가 줄어드니 세로 길이로도 재서 큰 쪽을 쓴다
        const w = Math.max(dist(P[234], P[454]), dist(P[10], P[152]) * 0.74);
        const yaw = (dist(P[234], P[1]) - dist(P[454], P[1])) / (dist(P[234], P[454]) || 1);
        return { P, on: f.on, right, down, w, yaw };
      });
    }
  }

  function warps(faces, L) {
    const W = [];
    for (const F of faces) {
      const P = F.P, on = F.on / 100, w = F.w;
      const push = (c, r, d) => W.push([c[0], c[1], r, 0, d[0], d[1]]);
      const grow = (c, r, s) => W.push([c[0], c[1], r, s, 0, 0]);
      const chin = mid(P[13], P[152], 0.55);
      SIDES.forEach((S) => {
        if (L.slim) [[0.034, P[2]], [0.044, P[14]], [0.03, chin]].forEach(([k, to], i) => {
          const p = P[S.push[i]], t = Math.min(1, dist(p, to) / (w * 0.3));
          const u = unit(sub(to, p)); push(p, w * 0.34, [u[0] * w * k * t * L.slim * on, u[1] * w * k * t * L.slim * on]);
        });
        if (L.eyes) { const c = mid(P[S.up[0]], P[S.up[8]]), e = dist(P[S.up[0]], P[S.up[8]]); grow(c, Math.max(e * 1.15, w * 0.16), 0.3 * L.eyes * on); }
        if (L.nose) { const u = sub(P[4], P[S.wing]); push(P[S.wing], w * 0.13, [u[0] * 0.3 * L.nose * on, u[1] * 0.1 * L.nose * on]); }
        if (L.smile) { const m = P[S.mouth], o = unit(sub(m, P[14])); push(m, w * 0.15, [(o[0] * 0.4 - F.down[0]) * w * 0.035 * L.smile * on, (o[1] * 0.4 - F.down[1]) * w * 0.035 * L.smile * on]); }
      });
      if (L.small) grow(mid(P[10], P[152]), w * 1.15, -0.13 * L.small * on);
      if (L.jaw) push(P[152], w * 0.4, [F.down[0] * w * 0.07 * L.jaw * on, F.down[1] * w * 0.07 * L.jaw * on]);
      if (L.noseL) push(P[2], w * 0.17, [F.down[0] * w * 0.04 * L.noseL * on, F.down[1] * w * 0.04 * L.noseL * on]);
      if (L.mouth) grow(mid(P[13], P[14]), Math.max(dist(P[61], P[291]) * 0.85, w * 0.25), 0.28 * L.mouth * on);
    }
    return W;
  }

  // 자리 번호: 0입술 1볼 2눈썹 3섀도 | 4라인 5눈밑 6치아 7보호(눈=1) | 8애교살 9음영 10광채 11렌즈
  function masks(faces, asp, L) {
    const V = [];
    const v = (p, ch, a) => V.push(p[0], p[1] * asp, ch, a);
    const strip = (A, B, ch, a, b) => {
      for (let i = 0; i + 1 < A.length; i++) {
        const a0 = a[i] === undefined ? a : a[i], a1 = a[i + 1] === undefined ? a : a[i + 1], b0 = b[i] === undefined ? b : b[i], b1 = b[i + 1] === undefined ? b : b[i + 1];
        v(A[i], ch, a0); v(B[i], ch, b0); v(A[i + 1], ch, a1); v(A[i + 1], ch, a1); v(B[i], ch, b0); v(B[i + 1], ch, b1);
      }
    };
    const blob = (c, X, Y, ch, a) => {
      const N = 20, rings = [[0, 1], [0.35, 0.78], [0.7, 0.26], [1, 0]];
      const at = (r, i) => { const t = i / N * Math.PI * 2; return [c[0] + (X[0] * Math.cos(t) + Y[0] * Math.sin(t)) * r, c[1] + (X[1] * Math.cos(t) + Y[1] * Math.sin(t)) * r]; };
      for (let k = 0; k < 3; k++) { const A = [], B = []; for (let i = 0; i <= N; i++) { A.push(at(rings[k][0], i)); B.push(at(rings[k + 1][0], i)); } strip(A, B, ch, rings[k][1] * a, rings[k + 1][1] * a); }
    };
    for (const F of faces) {
      const P = F.P, on = F.on, w = F.w, get = (ids) => ids.map((i) => P[i]), up = [-F.down[0], -F.down[1]];
      const shift = (A, d, k) => A.map((p, i) => add(p, d, k[i] === undefined ? k : k[i]));
      // 입술
      const uo = get(UP_LIP), lo = get(LO_LIP), ui = get(UP_IN), li = get(LO_IN), e = w * 0.012;
      strip(shift(uo, up, e), uo, 0, 0, on); strip(uo, ui, 0, on, on); strip(shift(lo, F.down, e), lo, 0, 0, on); strip(lo, li, 0, on, on);
      strip(uo, ui, 7, 0.6 * on, 0.6 * on); strip(lo, li, 7, 0.6 * on, 0.6 * on);
      if (dist(P[13], P[14]) > w * 0.012) strip(ui, li, 6, on, on);
      // 광채: 콧대·이마·턱
      if (L.hilite) {
        blob(mid(P[168], P[4], 0.45), [F.right[0] * w * 0.035, F.right[1] * w * 0.035], [(P[4][0] - P[168][0]) * 0.62, (P[4][1] - P[168][1]) * 0.62], 10, on);
        blob(P[151], [F.right[0] * w * 0.17, F.right[1] * w * 0.17], [F.down[0] * w * 0.08, F.down[1] * w * 0.08], 10, 0.5 * on);
        blob(P[199], [F.right[0] * w * 0.07, F.right[1] * w * 0.07], [F.down[0] * w * 0.04, F.down[1] * w * 0.04], 10, 0.5 * on);
      }
      SIDES.forEach((S, si) => {
        const U = get(S.up), D = get(S.lo), eye = dist(U[0], U[8]), out = unit(sub(U[0], U[8]));
        const near = Math.max(0.15, Math.min(1, dist(P[S.ear], P[1]) / (w * 0.4)));      // 돌아간 쪽 볼은 약하게
        const open = dist(U[4], D[4]) / (eye || 1);
        // 눈: 보호 자리
        strip(U, D, 7, on, on);
        strip(U, shift(U, up, eye * 0.16), 7, on * 0.7, 0); strip(D, shift(D, F.down, eye * 0.12), 7, on * 0.7, 0);
        // 눈썹
        const bu = get(S.browU), bl = get(S.browL);
        if (L.brow) { strip(shift(bu, up, w * 0.012), bu, 2, 0, on); strip(bu, bl, 2, on, on); strip(bl, shift(bl, F.down, w * 0.012), 2, on, 0); }
        strip(bu, bl, 7, 0.6 * on, 0.6 * on);
        // 섀도: 속눈썹 선에서 눈썹 쪽으로 옅어진다
        if (L.shadow) {
          const lift = dist(U[4], mid(S.browL[2] === undefined ? U[4] : P[S.browL[2]], U[4], 0)) * 0.62;
          const k = [0.55, 0.8, 0.95, 1, 1, 1, 0.9, 0.65, 0.3], ends = [0.35, 0.65, 0.9, 1, 1, 0.95, 0.85, 0.6, 0.25];
          const T1 = U.map((p, i) => add(add(p, up, lift * 0.45 * k[i]), out, i < 3 ? eye * 0.06 * (3 - i) : 0)), T2 = U.map((p, i) => add(add(p, up, lift * k[i]), out, i < 3 ? eye * 0.09 * (3 - i) : 0));
          strip(U, T1, 3, ends.map((x) => x * on), ends.map((x) => x * 0.62 * on)); strip(T1, T2, 3, ends.map((x) => x * 0.62 * on), 0);
        }
        if (L.liner) {
          const th = [0.085, 0.085, 0.08, 0.075, 0.07, 0.062, 0.05, 0.04, 0.02].map((x) => x * eye), a = on * L.liner / 100;
          strip(U, shift(U, up, th.map((x) => x * 0.5)), 4, a, a); strip(shift(U, up, th.map((x) => x * 0.5)), shift(U, up, th), 4, a, 0);
          const tip = add(add(U[0], out, eye * 0.2), up, eye * 0.1);
          v(add(U[0], F.down, eye * 0.01), 4, a); v(add(U[0], up, eye * 0.08), 4, a); v(tip, 4, a * 0.6);
        }
        if (L.lash) {
          const a = on * L.lash / 100, N = 11, at = (t) => { const x = t * 8, i = Math.min(7, Math.floor(x)); return mid(U[i], U[i + 1], x - i); };
          for (let i = 0; i < N; i++) {
            const t = 0.02 + i / (N - 1) * 0.8, p = at(t), q = at(Math.min(1, t + 0.035)), sp = 0.75 - t * 1.05;
            const dir = unit(add([up[0], up[1]], out, sp)), l = eye * (0.2 - 0.09 * t) * (0.65 + Math.min(0.35, open)), bend = add(mid(p, q), dir, l * 0.55), end = add(add(bend, dir, l * 0.4), up, l * 0.22);
            const n = [-dir[1] * eye * 0.009, dir[0] * eye * 0.009];
            v(p, 4, a); v(q, 4, a); v(add(bend, n, 1), 4, a); v(p, 4, a); v(add(bend, n, 1), 4, a); v(add(bend, n, -1), 4, a);
            v(add(bend, n, 1), 4, a); v(add(bend, n, -1), 4, a); v(end, 4, a * 0.5);
          }
        }
        // 다크서클·애교살
        const inn = [0.1, 0.35, 0.65, 0.85, 1, 1, 1, 0.9, 0.55].map((x) => x * on);
        if (L.dark) { const a = shift(D, F.down, eye * 0.07), b = shift(D, F.down, eye * 0.22), c = shift(D, F.down, eye * 0.46); strip(a, b, 5, 0, inn); strip(b, c, 5, inn, 0); }
        if (L.aegyo) { const a = shift(D, F.down, eye * 0.03), b = shift(D, F.down, eye * 0.11), c = shift(D, F.down, eye * 0.21); strip(a, b, 8, 0, inn); strip(b, c, 8, inn, 0); }
        // 볼
        const cx = add(P[S.cheek], F.down, w * 0.02), rx = w * 0.19 * near;
        if (L.blush) blob(cx, [out[0] * rx + up[0] * rx * 0.3, out[1] * rx + up[1] * rx * 0.3], [F.down[0] * w * 0.12, F.down[1] * w * 0.12], 1, on * near);
        if (L.hilite) blob(P[S.bone], [out[0] * rx * 0.55 + up[0] * rx * 0.3, out[1] * rx * 0.55 + up[1] * rx * 0.3], [F.down[0] * w * 0.035, F.down[1] * w * 0.035], 10, 0.7 * on * near);
        // 음영: 턱선과 콧대 옆
        if (L.contour) {
          const J = get(S.jaw), c = mid(P[4], P[14]), k = [0.3, 0.7, 1, 1, 1, 0.9, 0.7, 0.4, 0.2, 0.05, 0].map((x) => x * on * near);
          const o = J.map((p) => add(p, sub(p, c), 0.06)), m = J.map((p) => mid(p, c, 0.1)), i2 = J.map((p) => mid(p, c, 0.3));
          strip(o, J, 9, 0, k); strip(J, m, 9, k, k.map((x) => x * 0.75)); strip(m, i2, 9, k.map((x) => x * 0.75), 0);
          const n = [P[S.browL[4]], P[S.noseTop], P[S.noseSide]], q = w * 0.022;
          strip(shift(n, out, q), n, 9, 0, [0.35 * on, 0.5 * on, 0.3 * on]); strip(n, shift(n, out, -q), 9, [0.35 * on, 0.5 * on, 0.3 * on], 0);
        }
        // 렌즈: 눈동자 가장자리로 갈수록 진하게(가운데 검은자는 남긴다)
        if (L.lens && open > 0.1) {
          const c = P[S.iris], ring = [1, 2, 3, 4].map((i) => dist(c, P[S.iris + i])), r = Math.max(...ring) * 1.08, N = 20, R = [[0.3, 0], [0.48, 0.85], [0.85, 1], [1.0, 0.8], [1.12, 0]];
          for (let k = 0; k < R.length - 1; k++) {
            const A = [], B = [];
            for (let i = 0; i <= N; i++) { const t = i / N * Math.PI * 2; A.push([c[0] + Math.cos(t) * r * R[k][0], c[1] + Math.sin(t) * r * R[k][0]]); B.push([c[0] + Math.cos(t) * r * R[k + 1][0], c[1] + Math.sin(t) * r * R[k + 1][0]]); }
            strip(A, B, 11, R[k][1] * on, R[k + 1][1] * on);
          }
        }
      });
    }
    return V;
  }

  window.Faces = Faces;
  const ovals = (faces) => faces.map((F) => {
    const a = F.P[10], b = F.P[152], h = dist(a, b) / 2, c = mid(a, b);
    return [c[0], c[1], 1 / Math.max(F.w * 0.56, 0.001), 1 / Math.max(h * 1.08, 0.001), F.right[0], F.right[1]];
  });
  window.FaceShape = { ovals, warps, masks, SIDES };
})();

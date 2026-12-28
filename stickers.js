/* 스티커·효과 — 모두 코드로 직접 그린 그림(가져온 그림 없음) */
(function () {
  'use strict';
  const cache = {};
  // 그림 한 장을 그려 두고 다시 쓴다. 좌표는 0~100 눈금
  function pic(id, w, h, draw) {
    if (cache[id]) return cache[id];
    const c = document.createElement('canvas'), k = 4;
    c.width = w * k; c.height = h * k; c.version = 1;
    const g = c.getContext('2d'); g.scale(k, k); g.lineCap = g.lineJoin = 'round';
    draw(g); return (cache[id] = c);
  }
  const fill = (g, color, path) => { g.beginPath(); path(); g.fillStyle = color; g.fill(); };
  const line = (g, color, w, path) => { g.beginPath(); path(); g.strokeStyle = color; g.lineWidth = w; g.stroke(); };
  const oval = (g, color, x, y, rx, ry, r) => fill(g, color, () => g.ellipse(x, y, rx, ry, r || 0, 0, 7));
  const heart = (g, x, y, s) => { g.moveTo(x, y + s * 0.9); g.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.8, y - s * 1.1, x, y - s * 0.35); g.bezierCurveTo(x + s * 0.8, y - s * 1.1, x + s * 1.5, y - s * 0.1, x, y + s * 0.9); };
  const star = (g, x, y, r, n, k) => { for (let i = 0; i <= n * 2; i++) { const a = i * Math.PI / n - Math.PI / 2, q = i % 2 ? r * k : r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } };
  const flower = (g, x, y, r, petal, core) => { for (let i = 0; i < 5; i++) { const a = i * 1.2566 - 1.57; oval(g, petal, x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58, r * 0.5, r * 0.4, a); } oval(g, core, x, y, r * 0.28, r * 0.28); };
  const leaf = (g, x, y, l, a) => { g.save(); g.translate(x, y); g.rotate(a); fill(g, '#7fae6b', () => { g.moveTo(0, 0); g.quadraticCurveTo(l * 0.5, -l * 0.35, l, 0); g.quadraticCurveTo(l * 0.5, l * 0.35, 0, 0); }); g.restore(); };

  // 귀 한 쪽(왼쪽). 오른쪽은 뒤집어 쓴다
  const ear = {
    cat: () => pic('cat', 60, 60, (g) => { fill(g, '#4a4048', () => { g.moveTo(6, 56); g.quadraticCurveTo(2, 20, 12, 4); g.quadraticCurveTo(40, 14, 54, 44); g.quadraticCurveTo(30, 46, 6, 56); }); fill(g, '#f3a5b5', () => { g.moveTo(14, 46); g.quadraticCurveTo(10, 26, 16, 15); g.quadraticCurveTo(34, 24, 42, 39); g.quadraticCurveTo(26, 40, 14, 46); }); }),
    rabbit: () => pic('rabbit', 44, 110, (g) => { oval(g, '#fbf8f9', 22, 56, 18, 52, 0); oval(g, '#f6b6c4', 22, 60, 9, 38, 0); }),
    bear: () => pic('bear', 50, 50, (g) => { oval(g, '#9a6a45', 25, 27, 22, 22); oval(g, '#e0b48c', 26, 30, 12, 12); }),
    dog: () => pic('dog', 56, 84, (g) => { fill(g, '#8d5f3f', () => { g.moveTo(46, 8); g.bezierCurveTo(14, -4, -2, 34, 8, 70); g.bezierCurveTo(14, 88, 34, 78, 36, 56); g.bezierCurveTo(38, 38, 54, 28, 46, 8); }); fill(g, '#734a30', () => { g.moveTo(36, 18); g.bezierCurveTo(16, 18, 12, 44, 16, 64); g.bezierCurveTo(24, 70, 28, 52, 30, 42); g.bezierCurveTo(31, 32, 40, 28, 36, 18); }); }),
    horn: () => pic('horn', 40, 60, (g) => { fill(g, '#c9293f', () => { g.moveTo(8, 58); g.quadraticCurveTo(-4, 24, 14, 2); g.quadraticCurveTo(14, 32, 36, 50); g.quadraticCurveTo(22, 52, 8, 58); }); fill(g, 'rgba(255,255,255,.25)', () => { g.moveTo(11, 46); g.quadraticCurveTo(4, 26, 12, 14); g.quadraticCurveTo(11, 32, 17, 45); }); })
  };
  const whisk = (id, nose) => pic(id, 120, 44, (g) => {
    fill(g, nose, () => { g.moveTo(50, 8); g.quadraticCurveTo(60, 3, 70, 8); g.quadraticCurveTo(68, 18, 60, 20); g.quadraticCurveTo(52, 18, 50, 8); });
    for (const s of [-1, 1]) for (const [y0, y1] of [[18, 10], [23, 23], [28, 36]]) line(g, 'rgba(60,50,56,.85)', 1.3, () => { g.moveTo(60 + s * 24, y0); g.quadraticCurveTo(60 + s * 42, (y0 + y1) / 2 - 2, 60 + s * 58, y1); });
  });
  const dogNose = () => pic('dogNose', 60, 60, (g) => { fill(g, '#ef7f92', () => { g.moveTo(20, 34); g.lineTo(40, 34); g.bezierCurveTo(42, 62, 18, 62, 20, 34); }); line(g, '#d45f75', 1.6, () => { g.moveTo(30, 36); g.lineTo(30, 48); }); oval(g, '#33272a', 30, 14, 17, 12); oval(g, 'rgba(255,255,255,.5)', 24, 9, 5, 3, -0.4); });
  const crown = () => pic('crown', 120, 70, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 70); gr.addColorStop(0, '#ffe08a'); gr.addColorStop(1, '#d99a2b');
    fill(g, gr, () => { g.moveTo(10, 62); g.lineTo(4, 20); g.lineTo(32, 40); g.lineTo(60, 6); g.lineTo(88, 40); g.lineTo(116, 20); g.lineTo(110, 62); g.quadraticCurveTo(60, 72, 10, 62); });
    [[4, 18], [60, 6], [116, 18]].forEach(([x, y]) => oval(g, '#fff4cf', Math.min(114, Math.max(6, x)), y, 5, 5)); [[30, 54, '#e2446c'], [60, 55, '#4c86c8'], [90, 54, '#e2446c']].forEach(([x, y, c]) => oval(g, c, x, y, 5, 6));
  });
  const wreath = () => pic('wreath', 160, 70, (g) => {
    line(g, '#6f9a5c', 3, () => { g.moveTo(8, 58); g.quadraticCurveTo(80, -8, 152, 58); });
    for (let i = 0; i < 9; i++) { const t = i / 8, x = 8 + 144 * t, y = 58 - 66 * 2 * t * (1 - t); leaf(g, x, y, 15, -1.9 + t * 1.2); leaf(g, x, y, 13, 0.9 + t * 1.2); }
    [[14, 52, 11, '#f7b6c6'], [34, 38, 14, '#fff3f4'], [57, 28, 13, '#f28aa4'], [80, 25, 17, '#fbd0da'], [103, 28, 13, '#fff3f4'], [126, 38, 14, '#f28aa4'], [146, 52, 11, '#fbd0da']].forEach(([x, y, r, c]) => flower(g, x, y, r, c, '#f3c24d'));
  });
  const halo = () => pic('halo', 120, 40, (g) => { g.shadowColor = '#ffe58a'; g.shadowBlur = 24; line(g, '#ffe9a3', 6, () => g.ellipse(60, 20, 46, 11, 0, 0, 7)); line(g, '#fffbe8', 2.4, () => g.ellipse(60, 20, 46, 11, 0, 0, 7)); });
  const ribbon = () => pic('ribbon', 110, 70, (g) => {
    for (const s of [-1, 1]) { fill(g, '#e2607f', () => { g.moveTo(55, 32); g.bezierCurveTo(55 + s * 18, 4, 55 + s * 52, 0, 55 + s * 50, 30); g.bezierCurveTo(55 + s * 52, 60, 55 + s * 18, 56, 55, 32); }); fill(g, '#c5476a', () => { g.moveTo(55, 32); g.quadraticCurveTo(55 + s * 22, 22, 55 + s * 36, 28); g.quadraticCurveTo(55 + s * 22, 38, 55, 32); }); fill(g, '#d4557a', () => { g.moveTo(55, 34); g.lineTo(55 + s * 26, 68); g.lineTo(55 + s * 12, 66); g.closePath(); }); }
    oval(g, '#f08aa4', 55, 32, 10, 11);
  });
  const shades = (id, color, shape) => pic(id, 140, 54, (g) => {
    line(g, '#2a262c', 4, () => { g.moveTo(56, 20); g.quadraticCurveTo(70, 12, 84, 20); });
    for (const x of [36, 104]) { const path = shape === 'heart' ? () => heart(g, x, 26, 24) : () => g.ellipse(x, 27, 28, 23, 0, 0, 7); fill(g, color, path); line(g, shape === 'heart' ? '#c22e55' : '#2a262c', 3, path); fill(g, 'rgba(255,255,255,.28)', () => g.ellipse(x - 9, 18, 8, 4, -0.5, 0, 7)); }
  });
  const cheekHeart = () => pic('cheekHeart', 50, 46, (g) => { fill(g, '#f0607f', () => heart(g, 25, 23, 17)); oval(g, 'rgba(255,255,255,.55)', 16, 15, 4, 2.6, -0.7); });
  const freckles = () => pic('freckles', 140, 40, (g) => { [[14, 14, 5, '#f6c945'], [28, 24, 3.4, '#f58fa8'], [40, 13, 3.6, '#8fc3ec'], [20, 31, 3, '#fff'], [100, 13, 3.6, '#8fc3ec'], [112, 24, 3.4, '#f58fa8'], [126, 14, 5, '#f6c945'], [120, 31, 3, '#fff'], [58, 22, 2.6, '#fff'], [82, 22, 2.6, '#f6c945']].forEach(([x, y, r, c]) => fill(g, c, () => star(g, x, y, r, 5, 0.45))); });
  const blushPic = () => pic('blushPic', 60, 40, (g) => { const r = g.createRadialGradient(30, 20, 2, 30, 20, 20); r.addColorStop(0, 'rgba(245,110,140,.62)'); r.addColorStop(1, 'rgba(245,110,140,0)'); g.fillStyle = r; g.fillRect(0, 0, 60, 40); for (const x of [22, 30, 38]) line(g, 'rgba(215,70,105,.7)', 1.6, () => { g.moveTo(x + 2, 14); g.lineTo(x - 3, 24); }); });

  const round = () => pic('round', 140, 54, (g) => { line(g, '#b98a3a', 3, () => { g.moveTo(58, 22); g.quadraticCurveTo(70, 14, 82, 22); }); for (const x of [36, 104]) { fill(g, 'rgba(255,255,255,.12)', () => g.arc(x, 27, 23, 0, 7)); line(g, '#b98a3a', 3, () => g.arc(x, 27, 23, 0, 7)); } });
  const bloomOne = () => pic('bloomOne', 70, 60, (g) => { leaf(g, 30, 38, 34, 0.3); leaf(g, 30, 34, 30, 2.7); flower(g, 34, 30, 26, '#fbd0da', '#f3c24d'); });
  const mustache = () => pic('mustache', 120, 40, (g) => fill(g, '#3a2a24', () => { g.moveTo(60, 12); g.bezierCurveTo(82, -2, 92, 34, 118, 14); g.bezierCurveTo(108, 46, 74, 36, 60, 22); g.bezierCurveTo(46, 36, 12, 46, 2, 14); g.bezierCurveTo(28, 34, 38, -2, 60, 12); }));

  // 붙이는 자리. w: 얼굴 너비를 1로 둔 크기, x/y: 자리에서 옆/아래로 옮김
  const pair = (p, w, x, y, rot) => [{ at: 'head', p, w, x: -x, y, rot: -(rot || 0) }, { at: 'head', p, w, x, y, rot: rot || 0, turn: 1 }];
  const STICKERS = [
    { name: '없음', parts: [] },
    { name: '고양이', parts: () => [...pair(ear.cat(), 0.36, 0.33, -0.2, 0.12), { at: 'nose', p: whisk('catN', '#ee8ba0'), w: 1.0, x: 0, y: 0.05 }] },
    { name: '토끼', parts: () => [...pair(ear.rabbit(), 0.24, 0.2, -0.32, 0.16), { at: 'nose', p: whisk('rabN', '#f59db0'), w: 0.8, x: 0, y: 0.05 }, { at: 'cheeks', p: blushPic(), w: 0.3 }] },
    { name: '강아지', parts: () => [...pair(ear.dog(), 0.34, 0.45, 0.06), { at: 'nose', p: dogNose(), w: 0.3, x: 0, y: 0.09 }] },
    { name: '곰', parts: () => [...pair(ear.bear(), 0.32, 0.36, -0.06), { at: 'cheeks', p: blushPic(), w: 0.3 }] },
    { name: '꽃 화관', parts: () => [{ at: 'head', p: wreath(), w: 1.12, x: 0, y: 0.04 }] },
    { name: '왕관', parts: () => [{ at: 'head', p: crown(), w: 0.66, x: 0, y: -0.14 }] },
    { name: '리본', parts: () => [{ at: 'head', p: ribbon(), w: 0.5, x: 0.28, y: -0.05, rot: 0.3 }] },
    { name: '천사 링', parts: () => [{ at: 'head', p: halo(), w: 0.8, x: 0, y: -0.3, bob: 1 }] },
    { name: '악마 뿔', parts: () => pair(ear.horn(), 0.2, 0.28, -0.1, 0.1) },
    { name: '선글라스', parts: () => [{ at: 'eyes', p: shades('sg', 'rgba(30,26,34,.82)'), w: 0.98, x: 0, y: 0.02 }] },
    { name: '하트 안경', parts: () => [{ at: 'eyes', p: shades('hg', 'rgba(238,84,124,.72)', 'heart'), w: 1.04, x: 0, y: 0.02 }] },
    { name: '하트 볼', parts: () => [{ at: 'cheeks', p: cheekHeart(), w: 0.17 }] },
    { name: '별 주근깨', parts: () => [{ at: 'nose', p: freckles(), w: 0.78, x: 0, y: -0.1 }] },
    { name: '동그란 안경', parts: () => [{ at: 'eyes', p: round(), w: 0.98, x: 0, y: 0.02 }] },
    { name: '귀 옆 꽃', parts: () => [{ at: 'head', p: bloomOne(), w: 0.34, x: 0.42, y: 0.12 }] },
    { name: '콧수염', parts: () => [{ at: 'nose', p: mustache(), w: 0.5, x: 0, y: 0.11 }] }
  ];

  const dot = {
    snow: () => pic('snow', 24, 24, (g) => { const r = g.createRadialGradient(12, 12, 1, 12, 12, 11); r.addColorStop(0, '#fff'); r.addColorStop(0.5, 'rgba(255,255,255,.85)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 24, 24); }),
    petal: () => pic('petal', 24, 24, (g) => fill(g, '#f9bccb', () => { g.moveTo(12, 22); g.bezierCurveTo(-2, 12, 6, 0, 11, 5); g.lineTo(12, 8); g.lineTo(13, 5); g.bezierCurveTo(18, 0, 26, 12, 12, 22); })),
    heart: () => pic('fheart', 24, 24, (g) => fill(g, '#f2607f', () => heart(g, 12, 12, 8))),
    spark: () => pic('spark', 40, 40, (g) => { g.shadowColor = '#fff3c0'; g.shadowBlur = 20; fill(g, '#fffdf2', () => star(g, 20, 20, 16, 4, 0.14)); }),
    bubble: () => pic('bubble', 40, 40, (g) => { const r = g.createRadialGradient(20, 20, 8, 20, 20, 18); r.addColorStop(0, 'rgba(255,255,255,.02)'); r.addColorStop(0.8, 'rgba(190,225,255,.18)'); r.addColorStop(1, 'rgba(255,205,240,.6)'); fill(g, r, () => g.arc(20, 20, 18, 0, 7)); line(g, 'rgba(255,255,255,.7)', 1, () => g.arc(20, 20, 17.5, 0, 7)); oval(g, 'rgba(255,255,255,.85)', 13, 12, 4, 2.4, -0.7); }),
    paper: (i) => { const c = ['#f2607f', '#f6c945', '#6fb6e8', '#8ccf7c'][i % 4]; return pic('paper' + i % 4, 16, 24, (g) => { g.fillStyle = c; g.fillRect(3, 3, 10, 18); }); }
  };
  const EFFECTS = [
    { name: '없음' },
    { name: '눈 내림', dot: 'snow', n: 46, size: [0.012, 0.04], fall: 0.12, sway: 0.03 },
    { name: '꽃잎', dot: 'petal', n: 26, size: [0.025, 0.055], fall: 0.13, sway: 0.07, spin: 1.4 },
    { name: '하트', dot: 'heart', n: 20, size: [0.025, 0.07], fall: -0.14, sway: 0.03, tilt: 0.3 },
    { name: '반짝이', dot: 'spark', n: 22, size: [0.03, 0.09], twinkle: 1 },
    { name: '비눗방울', dot: 'bubble', n: 16, size: [0.05, 0.15], fall: -0.07, sway: 0.05 },
    { name: '색종이', dot: 'paper', n: 40, size: [0.014, 0.026], fall: 0.26, sway: 0.05, spin: 3 }
  ];
  const rnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

  function place(si, ei, faces, asp, t) {
    const out = [], H = 1 / asp, e = EFFECTS[ei] || EFFECTS[0], parts = STICKERS[si] && si ? STICKERS[si].parts() : [];
    for (let i = 0; i < (e.n || 0); i++) {
      const s = e.size[0] + (e.size[1] - e.size[0]) * rnd(i, 1), p = dot[e.dot](i), v = 0.6 + rnd(i, 2) * 0.8;
      if (e.twinkle) {
        const c = t * 0.5 * v + rnd(i, 3), n = Math.floor(c), f = Math.sin((c - n) * Math.PI);
        out.push({ pic: p, x: rnd(i + n * 7, 4), y: rnd(i + n * 13, 5) * H, w: s * f, h: s * f, alpha: f }); continue;
      }
      const span = H + 0.3, y = (((rnd(i, 3) * span + t * e.fall * v) % span) + span) % span - 0.15;
      out.push({ pic: p, x: rnd(i, 4) + Math.sin(t * v + i) * e.sway, y, w: s, h: s * p.height / p.width, rot: e.spin ? t * e.spin * v + i : Math.sin(t + i) * (e.tilt || 0), alpha: 0.92 });
    }
    for (const F of faces) {
      const P = F.P, r = F.right, d = F.down, base = Math.atan2(r[1], r[0]);
      const put = (o, q, w, x, turn, alpha) => {
        const y = (o.y || 0) + (o.bob ? Math.sin(t * 2) * 0.015 : 0), W = w * F.w;
        out.push({ pic: o.p, x: q[0] + (r[0] * x + d[0] * y) * F.w, y: q[1] + (r[1] * x + d[1] * y) * F.w, w: W, h: W * o.p.height / o.p.width, rot: base + (o.rot || 0), turn, alpha });
      };
      const eyes = [(P[33][0] + P[263][0]) / 2, (P[33][1] + P[263][1]) / 2];
      for (const o of parts) {
        if (o.at === 'cheeks') {
          const a = P[50], b = P[280], L = (a[0] - b[0]) * r[0] + (a[1] - b[1]) * r[1] < 0 ? a : b;
          put(Object.assign({ y: 0.03 }, o), a, o.w, a === L ? -0.03 : 0.03, a !== L, F.on); put(Object.assign({ y: 0.03 }, o), b, o.w, b === L ? -0.03 : 0.03, b !== L, F.on);
        } else put(o, o.at === 'head' ? P[10] : o.at === 'eyes' ? eyes : P[4], o.w, o.x, o.turn, F.on);
      }
    }
    return out;
  }

  // 고르기 칸 그림
  function icon(kind, i, c) {
    c.width = c.height = 112;
    const g = c.getContext('2d'); g.fillStyle = kind === 'sticker' ? '#f3e3da' : '#8f8a9c'; g.fillRect(0, 0, 112, 112);
    let list;
    if (kind === 'sticker') {
      if (i) { g.fillStyle = '#e7c4b0'; g.beginPath(); g.ellipse(56, 68, 27, 33, 0, 0, 7); g.fill(); }
      const P = []; P[10] = [0.5, 0.36]; P[33] = [0.4, 0.56]; P[263] = [0.6, 0.56]; P[4] = [0.5, 0.67]; P[50] = [0.36, 0.69]; P[280] = [0.64, 0.69];
      list = place(i, 0, [{ P, right: [1, 0], down: [0, 1], w: 0.5, on: 1 }], 1, 0);
    } else list = place(0, i, [], 1, 2.3).map((s) => Object.assign(s, { w: s.w * 2.2, h: s.h * 2.2 })).slice(0, 16);
    if (!i) { g.strokeStyle = kind === 'sticker' ? '#a08a80' : '#fff'; g.lineWidth = 4; g.beginPath(); g.arc(56, 56, 20, 0, 7); g.moveTo(42, 70); g.lineTo(70, 42); g.stroke(); return; }
    for (const s of list) { g.save(); g.translate(s.x * 112, s.y * 112); g.rotate(s.rot || 0); if (s.turn) g.scale(-1, 1); g.globalAlpha = s.alpha === undefined ? 1 : s.alpha; g.drawImage(s.pic, -s.w * 56, -s.h * 56, s.w * 112, s.h * 112); g.restore(); }
  }

  // 날짜 도장
  let stamp = null;
  function dateStamp(asp) {
    const d = new Date(), p = (n) => String(n).padStart(2, '0'), text = `'${p(d.getFullYear() % 100)} ${p(d.getMonth() + 1)} ${p(d.getDate())}  ${p(d.getHours())}:${p(d.getMinutes())}`;
    if (!stamp) { stamp = document.createElement('canvas'); stamp.width = 520; stamp.height = 80; stamp.version = 0; }
    if (stamp.text !== text) {
      const g = stamp.getContext('2d'); g.clearRect(0, 0, 520, 80);
      g.font = '600 50px "Courier New", Menlo, monospace'; g.textAlign = 'right'; g.textBaseline = 'middle';
      g.shadowColor = 'rgba(255,90,20,.9)'; g.shadowBlur = 12; g.fillStyle = '#ffb066'; g.fillText(text, 505, 42);
      stamp.text = text; stamp.version++;
    }
    return { pic: stamp, x: 0.78, y: 1 / asp - 0.06, w: 0.4, h: 0.4 * 80 / 520 };
  }

  window.Stickers = { STICKERS, EFFECTS, place, icon, dateStamp };
})();

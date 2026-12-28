/* 화면·카메라·찍기. 보정 계산은 engine.js, 얼굴은 face.js, 보관함은 shots.js */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const { FILTERS, TABS, ZERO, PRESETS, LAYOUTS, PAPERS } = DATA, { STICKERS, EFFECTS } = Stickers;
  const view = $('view'), cam = $('cam'), file = $('file'), frame = $('frame'), stage = $('stage'), slider = $('slider');
  const RATIOS = ['3:4', '1:1', '9:16'], CROPS = ['원본', '3:4', '4:3', '1:1', '9:16', '16:9'], TIMERS = [0, 3, 5, 10];
  const ratioOf = (t) => { const [a, b] = t.split(':').map(Number); return a / b; };
  const MODES = [['burst', '연사'], ['photo', '사진'], ['video', '동영상'], ['cut4', '네컷'], ['collage', '콜라주']];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

  // ── 기억해 두는 설정 ─────────────────────────────
  const S = { facing: 'user', timer: 0, ratio: '3:4', flash: false, grid: false, shoot: 'photo', autoSave: true, mirror: true, stamp: false, sound: true, hires: false, speed: false, started: false,
    sticker: 0, effect: 0, layout: 's4', paper: 0, mine: [], look: Object.assign({}, PRESETS[1].look) };
  try {
    const old = JSON.parse(localStorage.getItem('camera-settings') || '{}');
    for (const k in S) if (typeof old[k] === typeof S[k]) S[k] = old[k];
    S.look = Object.assign({}, ZERO, S.look);
  } catch (e) { /* 저장된 설정이 없거나 깨졌으면 기본값 */ }
  if (!RATIOS.includes(S.ratio)) S.ratio = '3:4';
  if (!TIMERS.includes(S.timer)) S.timer = 0;
  if (!STICKERS[S.sticker]) S.sticker = 0;
  if (!EFFECTS[S.effect]) S.effect = 0;
  if (!Array.isArray(S.mine)) S.mine = [];
  const remember = () => { try { localStorage.setItem('camera-settings', JSON.stringify(S)); } catch (e) { /* 비공개 모드 */ } };

  let mode = 'start', tab = '', item = null, engine = null, stream = null, camToken = 0, zoom = 1, wideCam = null, useWide = false;
  const faces = new Faces(), seg = new Segment();
  const needSeg = (L) => !!(L.hair || L.bgblur || L.bgfill);
  function loadSeg() {
    if (seg.state === 'on') return Promise.resolve();
    if (seg.state !== 'failed') toast('배경·머리 인식을 준비하고 있어요(처음만 조금 걸려요)', 8000);
    return seg.load().then(() => { $('toast').classList.remove('on'); if (seg.state === 'failed') toast('이 폰에서는 배경·머리색 기능이 켜지지 않아요.'); dirty = true; });
  }
  async function findSeg() {
    const a = album;
    if (!a || !needSeg(S.look)) return;
    await loadSeg(); await seg.still(a.work, a.work.width, a.work.height);
    if (album === a) dirty = true;
  }
  let album = null;                 // { img, rot, flip, angle, zoom, x, y, ratio, work }
  let sheet = null;                 // 네컷·콜라주 진행 중인 판
  let dirty = true, comparing = false, lastTime = -1, thumbsDue = false, countTimer = 0, busy = false, rec = null;

  let toastTimer = 0;
  function toast(text, ms) {
    $('toast').textContent = text; $('toast').classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), ms || 2600);
  }
  const live = () => mode === 'live';
  function setMode(m) {
    mode = m; document.body.dataset.mode = m;
    if (m !== 'album' && tab === 'crop') tab = '';
    if (m === 'live') faces.reset();
    drawTabs(); drawModes(); layout();
  }

  // ── 무엇을 어떻게 그릴지 ───────────────────────────
  const srcSize = () => (mode === 'album' && album ? [album.work.width, album.work.height] : cam.videoWidth ? [cam.videoWidth, cam.videoHeight] : [3, 4]);
  const layoutNow = () => (S.shoot === 'cut4' ? LAYOUTS[S.layout === 'g4' ? 1 : 0] : LAYOUTS.find((l) => l.id === S.layout) || LAYOUTS[2]);
  function cropRect() {
    if (mode === 'album') return [0, 0, 1, 1];
    const [w, h] = srcSize();
    let r = ratioOf(S.ratio);
    if (S.shoot === 'cut4' || S.shoot === 'collage') { const c = layoutNow().cells[sheet ? Math.min(sheet.n, layoutNow().cells.length - 1) : 0]; r = c[2] / c[3]; } else if (w > h) r = 1 / r;
    let cw = 1, ch = 1;
    if (w / h > r) cw = r * h / w; else ch = w / r / h;
    cw /= zoom; ch /= zoom;
    return [(1 - cw) / 2, (1 - ch) / 2, cw, ch];
  }
  const NONE = Object.assign({}, ZERO);
  function scene(mirror) {
    const [w, h] = srcSize(), crop = cropRect(), asp = (crop[2] * w) / (crop[3] * h), t = performance.now() / 1000;
    const s = { crop, mirror, look: S.look, warps: [], shape: null, sprites: [], seed: live() ? (t * 13) % 7 : 0 };
    if (comparing) { s.look = NONE; return s; }
    const F = faces.view(crop, mirror, asp);
    if (needSeg(S.look) && seg.ready) s.seg = seg.out;
    if (F.length) { const P = F[0].P, fh = P[152][1] - P[10][1]; s.mid = [(P[10][0] + P[152][0]) / 2, clamp((P[152][1] + fh * 1.7) * asp, 0.35, 0.9)]; }
    if (F.length) { s.warps = FaceShape.warps(F, S.look); s.shape = FaceShape.masks(F, asp, S.look); s.ovals = FaceShape.ovals(F); }
    if (S.sticker || S.effect) s.sprites = Stickers.place(S.sticker, S.effect, F, asp, t);
    if (S.stamp && S.shoot !== 'cut4' && S.shoot !== 'collage') s.sprites.push(Stickers.dateStamp(asp));
    return s;
  }

  let viewW = 300, viewH = 400, quality = 1080;
  function layout() {
    document.body.classList.toggle('tall', live() && S.ratio === '9:16' && !['cut4', 'collage'].includes(S.shoot) && cam.videoWidth <= cam.videoHeight);
    const [w, h] = srcSize(), c = cropRect(), r = (c[2] * w) / (c[3] * h), bw = stage.clientWidth, bh = stage.clientHeight;
    if (!bw || !bh) return;
    const cssW = Math.min(bw, bh * r), cssH = cssW / r;
    frame.style.width = cssW + 'px'; frame.style.height = cssH + 'px';
    if (!rec) {
      const k = Math.min(Math.min(window.devicePixelRatio || 1, 3), quality / Math.min(cssW, cssH));
      viewW = Math.max(2, Math.round(cssW * k / 2) * 2); viewH = Math.max(2, Math.round(cssH * k / 2) * 2);
    }
    dirty = true;
  }

  // ── 화면 그리기 ────────────────────────────────
  const speed = { n: 0, t: 0, fps: 0, cost: 0, slow: 0 };
  function measure(ms) {
    const now = performance.now();
    speed.n++; speed.cost = speed.cost * 0.9 + ms * 0.1;
    if (!speed.t) speed.t = now;
    if (now - speed.t < 1000) return;
    speed.fps = speed.n * 1000 / (now - speed.t); speed.n = 0; speed.t = now;
    $('speed').textContent = `${speed.fps.toFixed(0)}장/초 · ${viewW}×${viewH} · 얼굴 ${faces.ms.toFixed(0)}ms`;
    // 2초 넘게 느리면 미리보기만 조금 작게 그린다(사진은 원래 크기로 저장)
    const want = (stream && stream.getVideoTracks()[0].getSettings().frameRate) || 30;
    speed.slow = speed.fps < Math.min(30, want) * 0.78 ? speed.slow + 1 : 0;
    if (speed.slow >= 3 && quality > 540 && !rec && !document.hidden) { quality = quality > 900 ? 810 : quality > 700 ? 640 : 540; speed.slow = 0; layout(); }
  }
  function paint() {
    const s = scene(live() && S.facing === 'user');
    engine.render(viewW, viewH, s);
    if (thumbsDue && tab === 'filter' && !comparing && !rec) { thumbsDue = false; engine.thumbs(s, [...document.querySelectorAll('#items canvas')]); }
  }
  function loop() {
    requestAnimationFrame(loop);
    if (!engine || engine.gl.isContextLost() || !$('shots').hidden || !$('viewer').hidden) { speed.t = speed.n = 0; if (!rec) return; }
    if (live()) {
      if (cam.readyState < 2 || !cam.videoWidth) return;
      const fresh = newFrame || (!cam.requestVideoFrameCallback && cam.currentTime !== lastTime);
      if (!fresh && !dirty) return;
      const t0 = performance.now();
      if (cam.videoWidth !== engine.srcW || cam.videoHeight !== engine.srcH) { engine.srcW = cam.videoWidth; engine.srcH = cam.videoHeight; faces.reset(); seg.reset(); layout(); thumbsDue = true; }
      lastTime = cam.currentTime; dirty = newFrame = false;
      if (fresh) faces.live(cam, cam.videoWidth, cam.videoHeight);
      if (needSeg(S.look)) { if (seg.state === 'off') loadSeg(); else if (fresh) seg.live(cam, cam.videoWidth, cam.videoHeight); } else seg.ready = false;
      engine.upload(cam, cam.videoWidth, cam.videoHeight, false);
      paint();
      if (fresh) measure(performance.now() - t0);
    } else if (mode === 'album' && album && (dirty || S.sticker === 8 || S.effect)) { dirty = false; paint(); }
  }

  // 카메라가 새 장면을 줄 때만 다시 그린다(같은 장면을 두 번 계산하지 않게)
  let newFrame = false;
  if (cam.requestVideoFrameCallback) { const seen = () => { newFrame = true; cam.requestVideoFrameCallback(seen); }; cam.requestVideoFrameCallback(seen); }

  // ── 카메라 ────────────────────────────────────
  function stopCamera() {
    camToken++;
    if (stream) stream.getTracks().forEach((t) => { t.onended = null; t.stop(); });
    stream = null; cam.srcObject = null; speed.t = speed.n = 0;
  }
  const CAM_ERRORS = {
    NotAllowedError: '카메라 사용이 막혀 있어요.\n아이폰 설정 > 앱 > Safari > 카메라에서 ‘허용’으로 바꾼 뒤 다시 눌러 주세요.',
    NotFoundError: '이 기기에서 카메라를 찾지 못했어요.\n앨범 사진은 보정할 수 있어요.',
    NotReadableError: '다른 앱이 카메라를 쓰고 있어요.\n그 앱을 닫고 다시 눌러 주세요.'
  };
  function showStart(text) { $('startMsg').textContent = text; $('btnStart').textContent = '다시 켜기'; setMode('start'); }
  async function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showStart(window.isSecureContext ? '이 브라우저에서는 카메라를 쓸 수 없어요.\n사파리로 열어 주세요.' : '주소가 https:// 로 시작해야 카메라가 켜져요.\n앨범 사진은 지금도 보정할 수 있어요.');
      return;
    }
    stopCamera();
    faces.load().then(() => { if (faces.state === 'failed') toast('얼굴 인식을 켜지 못했어요. 필터와 피부 보정은 쓸 수 있어요.', 4000); });
    const token = camToken, size = S.hires ? [4032, 3024] : [1920, 1440];
    const want = { width: { ideal: size[0] }, height: { ideal: size[1] }, frameRate: { ideal: 30 } };
    if (useWide && wideCam) want.deviceId = { exact: wideCam }; else want.facingMode = { ideal: S.facing };
    try {
      const got = await navigator.mediaDevices.getUserMedia({ audio: false, video: want });
      if (token !== camToken) { got.getTracks().forEach((t) => t.stop()); return; }
      stream = got;
      got.getVideoTracks()[0].onended = () => { if (live() && !document.hidden) startCamera(); };
      cam.srcObject = got; lastTime = -1;
      await cam.play().catch(() => {});
      if (token !== camToken) return;
      S.started = true; remember();
      $('flipText').textContent = S.facing === 'user' ? '후면' : '전면';
      thumbsDue = true;
      if (!live()) setMode('live'); else { faces.reset(); layout(); }
      // 초광각 렌즈가 있는 폰이면 0.5x 버튼을 보여 준다
      const all = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      const w = all.find((d) => d.kind === 'videoinput' && /초광각|ultra ?wide/i.test(d.label) && !/front|전면/i.test(d.label));
      wideCam = w ? w.deviceId : null; drawZooms();
    } catch (e) {
      if (token !== camToken) return;
      if (useWide) { useWide = false; startCamera(); return; }
      showStart(CAM_ERRORS[e.name] || '카메라를 켜지 못했어요.\n잠시 뒤 다시 눌러 주세요.');
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelCount(); if (rec) stopVideo(); if (live()) stopCamera(); } else if (live()) startCamera();
  });
  function drawZooms() {
    const back = S.facing === 'environment';
    $('zooms').replaceChildren(...[...(back && wideCam ? [0.5] : []), 1, 2, 3].map((z) => {
      const now = useWide ? 0.5 : zoom, near = z === 0.5 ? now === 0.5 : z === 1 ? now >= 1 && now < 2 : z === 2 ? now >= 2 && now < 3 : now >= 3;
      const b = el('button', near ? 'on' : '', near && now !== z ? now.toFixed(1) + 'x' : z + 'x');
      b.onclick = () => { const was = useWide; useWide = z === 0.5; zoom = Math.max(1, z); drawZooms(); if (was !== useWide) startCamera(); else layout(); };
      return b;
    }));
  }

  // ── 찍기 ─────────────────────────────────────
  // 아이폰 캔버스는 약 1,677만 화소가 한계
  function limit(w, h) {
    const k = Math.min(1, Math.min(engine.maxTex, 8192) / Math.max(w, h), Math.sqrt(16000000 / (w * h)));
    return [Math.max(2, Math.floor(w * k / 2) * 2), Math.max(2, Math.floor(h * k / 2) * 2)];
  }
  // 지금 보이는 그 장면을 카메라 원래 크기로 다시 그려 낸다
  function grab(mirror) {
    const [sw, sh] = srcSize(), c = cropRect();
    let w = c[2] * sw, h = c[3] * sh;
    const k = Math.max(1, 1080 / Math.min(w, h)); w *= k; h *= k;
    const [ow, oh] = limit(Math.round(w), Math.round(h)), out = el('canvas');
    out.width = ow; out.height = oh;
    engine.render(ow, oh, scene(mirror));
    out.getContext('2d', { alpha: false }).drawImage(view, 0, 0);
    paint();
    return out;
  }
  const jpeg = (c) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('blob'))), 'image/jpeg', 0.95));
  async function keep(canvas) {
    const [blob, thumb] = await Promise.all([jpeg(canvas), Shots.small(canvas, canvas.width, canvas.height)]);
    canvas.width = canvas.height = 0;
    return Shots.add(blob, thumb, 'jpg');
  }
  async function deliver(shots) {
    if (S.autoSave) await Shots.send(shots, true); else toast('보관함에 담았어요');
  }
  const blink = () => { const b = $('blink'); b.classList.remove('go'); void b.offsetWidth; b.classList.add('go'); };
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  async function torch(on) {
    const t = stream && stream.getVideoTracks()[0], caps = t && t.getCapabilities ? t.getCapabilities() : {};
    if (!caps.torch) return false;
    try { await t.applyConstraints({ advanced: [{ torch: on }] }); return true; } catch (e) { return false; }
  }
  async function withLight(act) {
    if (!S.flash) return act();
    const back = S.facing === 'environment' ? await torch(true) : false;
    if (!back) $('light').hidden = false;                     // 전면은 화면을 하얗게 밝혀 얼굴을 비춘다
    await wait(back ? 500 : 650);
    try { return await act(); } finally { $('light').hidden = true; if (back) torch(false); }
  }
  const ready = () => live() && engine && cam.readyState >= 2 && engine.srcW > 0;
  const mirrorOut = () => S.facing === 'user' && S.mirror;

  async function shutter() {
    if (rec) { stopVideo(); return; }
    if (countTimer) { cancelCount(); return; }
    if (busy || !ready()) return;
    if (S.shoot === 'cut4') { cutFour(); return; }
    if (S.timer && !(await countdown(S.timer))) return;
    if (!ready()) return;
    if (S.shoot === 'video') { startVideo(); return; }
    busy = true; $('btnShot').classList.toggle('busy', S.shoot === 'burst');
    try {
      if (S.shoot === 'collage') await collageShot();
      else if (S.shoot === 'burst') await withLight(async () => {
        const got = [];
        for (let i = 0; i < 8 && ready(); i++) {
          hud(`${i + 1} / 8`); const c = grab(mirrorOut()); blink();
          got.push(keep(c)); await Promise.all([got[i], wait(220)]);
        }
        hud(''); toast(`${got.length}장을 보관함에 담았어요`);
      });
      else {
        const c = await withLight(async () => { const x = grab(mirrorOut()); blink(); return x; });
        await deliver([await keep(c)]);
      }
    } catch (e) { console.error(e); toast('사진을 찍지 못했어요. 다시 눌러 주세요.'); } finally { busy = false; hud(''); $('btnShot').classList.remove('busy'); }
  }
  function hud(text, isRec) { $('hud').textContent = text; $('hud').hidden = !text; $('hud').classList.toggle('rec', !!isRec); }
  let countDone = null;
  function countdown(n) {
    return new Promise((ok) => {
      let left = n; countDone = ok;
      $('count').textContent = left; $('btnShot').classList.add('busy');
      countTimer = setInterval(() => { left--; if (left > 0) $('count').textContent = left; else endCount(true); }, 1000);
    });
  }
  function endCount(okay) {
    clearInterval(countTimer); countTimer = 0; $('count').textContent = ''; $('btnShot').classList.remove('busy');
    const f = countDone; countDone = null; if (f) f(okay);
  }
  const cancelCount = () => { if (countTimer) endCount(false); };

  // 네컷·콜라주
  function newSheet() {
    const l = layoutNow(), c = el('canvas'), g = (c.width = l.w, c.height = l.h, c.getContext('2d', { alpha: false })), p = PAPERS[S.paper] || PAPERS[0];
    g.fillStyle = p[1]; g.fillRect(0, 0, l.w, l.h);
    const last = l.cells[l.cells.length - 1], top = Math.max(...l.cells.map((x) => x[1] + x[3])), d = new Date();
    g.fillStyle = p[2]; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `500 ${Math.round(Math.min(l.w * 0.034, (l.h - top) * 0.42))}px -apple-system, "Malgun Gothic", sans-serif`;
    if (last) g.fillText(`${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}`, l.w / 2, (top + l.h) / 2);
    sheet = { l, c, g, n: 0 };
  }
  function putCell() {
    const c = sheet.l.cells[sheet.n], shot = grab(mirrorOut());
    blink(); sheet.g.drawImage(shot, c[0], c[1], c[2], c[3]);
    shot.width = shot.height = 0; sheet.n++; layout();
    return sheet.n >= sheet.l.cells.length;
  }
  const sheetHud = () => hud(sheet && sheet.n ? `${sheet.n} / ${sheet.l.cells.length}` : '');
  function dropSheet() { sheet = null; hud(''); drawOptions(); layout(); }
  async function finishSheet() { const c = sheet.c; dropSheet(); await deliver([await keep(c)]); }
  async function cutFour() {
    busy = true; newSheet(); layout(); drawOptions();
    try {
      for (;;) {
        hud(`${sheet.n + 1} / 4`);
        busy = false;                                            // 숫자를 세는 동안 다시 누르면 그만둔다
        const go = await countdown(S.timer || 3);
        busy = true;
        if (!go || !ready() || !sheet) { dropSheet(); toast('네컷을 그만뒀어요'); return; }
        if (await withLight(async () => putCell())) break;
      }
      await finishSheet();
    } catch (e) { console.error(e); dropSheet(); toast('네컷을 만들지 못했어요. 다시 눌러 주세요.'); } finally { busy = false; }
  }
  async function collageShot() {
    if (!sheet) { newSheet(); drawOptions(); }
    if (await withLight(async () => putCell())) await finishSheet(); else sheetHud();
  }

  // 동영상: 보정된 화면을 그대로 녹화
  const VIDEO_TYPES = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
  async function startVideo() {
    if (!window.MediaRecorder || !view.captureStream) { toast('이 폰에서는 동영상을 찍을 수 없어요. iOS를 업데이트해 주세요.', 4000); return; }
    busy = true;
    let mic = null;
    if (S.sound) try { mic = await navigator.mediaDevices.getUserMedia({ audio: true, video: false }); } catch (e) { toast('마이크를 쓸 수 없어 소리 없이 찍어요'); }
    busy = false;
    if (!ready()) { if (mic) mic.getTracks().forEach((t) => t.stop()); return; }
    const out = view.captureStream(30), type = VIDEO_TYPES.find((t) => MediaRecorder.isTypeSupported(t)) || '';
    if (mic) mic.getAudioTracks().forEach((t) => out.addTrack(t));
    const r = { parts: [], t0: performance.now(), mic, out };
    try {
      r.m = new MediaRecorder(out, Object.assign({ videoBitsPerSecond: 10000000 }, type ? { mimeType: type } : {}));
      r.m.ondataavailable = (e) => { if (e.data.size) r.parts.push(e.data); };
      r.m.onstop = () => saveVideo(r);
      r.m.onerror = () => stopVideo();
      r.thumb = Shots.small((paint(), view), viewW, viewH);
      r.m.start(1000);
    } catch (e) { console.error(e); if (mic) mic.getTracks().forEach((t) => t.stop()); toast('녹화를 시작하지 못했어요. 다시 눌러 주세요.'); return; }
    rec = r; $('btnShot').classList.add('busy');
    if (S.flash) torch(true);
    const tick = () => { const s = Math.floor((performance.now() - r.t0) / 1000); hud(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, true); if (s >= 180) stopVideo(); };
    tick(); r.timer = setInterval(tick, 500);
  }
  function stopVideo() {
    if (!rec) return;
    const r = rec; rec = null; clearInterval(r.timer); hud(''); $('btnShot').classList.remove('busy');
    if (S.flash) torch(false);
    try { r.m.stop(); } catch (e) { saveVideo(r); }
  }
  async function saveVideo(r) {
    if (r.saved) return; r.saved = true;
    if (rec === r) stopVideo();
    r.out.getTracks().forEach((t) => t.stop()); if (r.mic) r.mic.getTracks().forEach((t) => t.stop());
    layout();
    const type = (r.m.mimeType || 'video/mp4').split(';')[0], blob = new Blob(r.parts, { type });
    if (!blob.size) { toast('녹화된 내용이 없어요. 다시 찍어 주세요.'); return; }
    await deliver([await Shots.add(blob, await r.thumb, type.includes('mp4') ? 'mp4' : 'webm')]);
  }

  // ── 앨범 사진 ──────────────────────────────────
  const pick = () => { cancelCount(); if (rec) return; file.value = ''; file.click(); };
  file.onchange = async () => {
    const f = file.files && file.files[0];
    if (!f || !engine) return;
    toast('사진을 여는 중이에요', 8000);
    const url = URL.createObjectURL(f), im = new Image();
    try {
      await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = url; });
      const [w, h] = limit(im.naturalWidth, im.naturalHeight), c = el('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d', { alpha: false });
      g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, h);
      if (album) album.img.width = album.work.width = 0;
      if (sheet) dropSheet();
      stopCamera(); faces.reset(); seg.reset();
      album = { img: c, rot: 0, flip: false, angle: 0, zoom: 1, x: 0.5, y: 0.5, ratio: '원본', work: el('canvas') };
      bake(album.work, 1600); engine.upload(album.work, album.work.width, album.work.height, true);
      thumbsDue = true; setMode('album'); $('toast').classList.remove('on');
      findFaces(true).then(findSeg);
    } catch (e) { console.error(e); toast('이 사진은 열 수 없어요. 다른 사진을 골라 주세요.'); } finally { URL.revokeObjectURL(url); }
  };
  let faceTimer = 0;
  async function findFaces(first) {
    clearTimeout(faceTimer);
    const a = album;
    if (first && faces.state !== 'on') toast('얼굴을 찾는 중이에요', 8000);
    await faces.still(a.work, a.work.width, a.work.height);
    if (album !== a) return;
    if (first) { if (faces.state === 'on' && !faces.list.length) toast('얼굴을 찾지 못했어요. 필터와 피부 보정은 쓸 수 있어요.'); else $('toast').classList.remove('on'); }
    dirty = thumbsDue = true;
  }
  // 자르기·회전 계산: 원본에서 잘라 낼 창의 크기와 위치
  function windowOf(a) {
    const turned = a.rot % 2, W = turned ? a.img.height : a.img.width, H = turned ? a.img.width : a.img.height;
    const r = a.ratio === '원본' ? W / H : ratioOf(a.ratio), t = Math.abs(a.angle) * Math.PI / 180, cs = Math.cos(t), sn = Math.sin(t);
    let vw = Math.min(W, H * r), vh = vw / r;
    const k = Math.max(1, (vw * cs + vh * sn) / W, (vw * sn + vh * cs) / H) * a.zoom; vw /= k; vh /= k;
    const hx = (vw * cs + vh * sn) / 2, hy = (vw * sn + vh * cs) / 2;
    return { W, H, vw, vh, hx, hy, cx: hx + (W - 2 * hx) * a.x, cy: hy + (H - 2 * hy) * a.y };
  }
  function bake(out, side) {
    const a = album, v = windowOf(a), s = Math.min(1, side / Math.max(v.vw, v.vh));
    const w = Math.max(2, Math.round(v.vw * s)), h = Math.max(2, Math.round(v.vh * s));
    if (out.width !== w || out.height !== h) { out.width = w; out.height = h; }
    const g = out.getContext('2d', { alpha: false });
    g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingQuality = 'high';
    g.translate(w / 2, h / 2); g.scale(s, s); g.rotate(a.angle * Math.PI / 180); g.translate(-v.cx, -v.cy);
    g.translate(v.W / 2, v.H / 2); if (a.flip) g.scale(-1, 1); g.rotate(a.rot * Math.PI / 2);
    g.drawImage(a.img, -a.img.width / 2, -a.img.height / 2);
  }
  function recrop() {
    bake(album.work, 1600); engine.upload(album.work, album.work.width, album.work.height, true);
    faces.reset(); seg.reset(); layout(); clearTimeout(faceTimer); faceTimer = setTimeout(() => findFaces(false).then(findSeg), 180);
  }
  $('btnSave').onclick = async () => {
    const btn = $('btnSave');
    if (!album || btn.classList.contains('busy')) return;
    btn.classList.add('busy');
    try {
      if (!faces.list.length && faces.state === 'on') await findFaces(false);
      if (needSeg(S.look) && !seg.ready) await findSeg();
      const full = el('canvas'); bake(full, 8192);
      const [w, h] = limit(full.width, full.height), out = el('canvas');
      out.width = w; out.height = h;
      engine.upload(full, full.width, full.height, true); full.width = full.height = 0;
      engine.render(w, h, scene(false));
      out.getContext('2d', { alpha: false }).drawImage(view, 0, 0);
      engine.upload(album.work, album.work.width, album.work.height, true); paint();
      await Shots.send([await keep(out)]);
    } catch (e) { console.error(e); toast('사진을 만들지 못했어요. 다시 눌러 주세요.'); } finally { btn.classList.remove('busy'); }
  };
  $('btnClose').onclick = () => { if (album) album.img.width = album.work.width = 0; album = null; startCamera(); };

  // ── 손가락 조작: 카메라는 벌려서 확대, 앨범 자르기는 밀고 벌리기 ──
  const touches = new Map(); let pinch = null;
  view.onpointerdown = (e) => {
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    try { view.setPointerCapture(e.pointerId); } catch (x) { /* 없어도 됨 */ }
    if (touches.size === 1 && live() && tab) { openTab(''); }
    if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: album ? album.zoom : zoom }; }
  };
  view.onpointermove = (e) => {
    const was = touches.get(e.pointerId);
    if (!was) return;
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size === 2 && pinch) {
      const [a, b] = [...touches.values()], z = pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d;
      if (live()) { zoom = clamp(z, 1, 5); drawZooms(); layout(); } else if (album && tab === 'crop') { album.zoom = clamp(z, 1, 5); recrop(); }
    } else if (touches.size === 1 && album && mode === 'album' && tab === 'crop') {
      const v = windowOf(album), k = v.vw / frame.clientWidth, rx = v.W - 2 * v.hx, ry = v.H - 2 * v.hy;
      if (rx > 1) album.x = clamp(album.x - (e.clientX - was[0]) * k / rx, 0, 1);
      if (ry > 1) album.y = clamp(album.y - (e.clientY - was[1]) * k / ry, 0, 1);
      recrop();
    }
  };
  view.onpointerup = view.onpointercancel = (e) => { touches.delete(e.pointerId); pinch = null; };

  // ── 보정 고르기 ─────────────────────────────────
  function changed() { dirty = true; thumbsDue = true; }
  function openTab(id) { tab = tab === id ? '' : id; item = null; const t = TABS.find((x) => x.id === tab); if (t && t.items) item = t.items[0]; drawTabs(); }
  function drawTabs() {
    $('tabs').replaceChildren(...TABS.filter((t) => t.id !== 'crop' || mode === 'album').map((t) => {
      const b = el('button', t.id === tab ? 'on' : '', t.name);
      b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', t.id === tab);
      b.onclick = () => openTab(t.id);
      return b;
    }));
    drawTray();
  }
  const same = (a, b) => Object.keys(ZERO).every((k) => a[k] === b[k] || (k.endsWith('C') && !a[k.slice(0, -1)]) || (k === 'amount' && !a.filter));
  function tile(name, on, act) { const b = el('button', 'tile' + (on ? ' on' : '')), c = el('canvas'); b.append(c, el('span', '', name)); b.onclick = act; b.setAttribute('aria-pressed', on); return [b, c]; }
  function chip(name, cls, act) { const b = el('button', 'chip' + (cls || ''), name); b.onclick = act; return b; }
  function drawTray() {
    const t = TABS.find((x) => x.id === tab), box = $('items'), at = box.dataset.tab === tab ? box.scrollLeft : 0;
    $('tray').hidden = !t; document.body.classList.toggle('tray-open', !!t); box.dataset.tab = tab;
    if (!t) return;
    let kids = [];
    if (tab === 'preset') {
      const mine = S.mine.findIndex((m) => same(S.look, m.look));
      const set = (look) => () => { S.look = Object.assign({}, ZERO, look); remember(); changed(); drawTray(); if (mode === 'album') findSeg(); };
      kids = PRESETS.map((p) => chip(p.name, same(S.look, p.look) ? ' on' : '', set(p.look)));
      S.mine.forEach((m, i) => kids.push(chip(m.name, i === mine ? ' on' : ' set', set(m.look))));
      if (mine >= 0) kids.push(chip('이 조합 지우기', '', () => { const [m] = S.mine.splice(mine, 1); remember(); drawTray(); toast(`‘${m.name}’ 조합을 지웠어요`); }));
      else kids.unshift(chip('＋ 지금 보정 저장', '', () => {
        if (S.mine.length >= 20) { toast('내 조합은 20개까지예요. 하나를 지우고 저장해 주세요.'); return; }
        let n = 1; while (S.mine.some((m) => m.name === '내 조합 ' + n)) n++;
        S.mine.push({ name: '내 조합 ' + n, look: Object.assign({}, S.look) }); remember(); drawTray(); toast(`‘내 조합 ${n}’으로 저장했어요`);
      }));
    } else if (tab === 'filter') {
      kids = FILTERS.map((f, i) => tile(f.name, S.look.filter === i, () => { S.look.filter = i; remember(); dirty = true; mark(i); drawSlider(); })[0]); thumbsDue = dirty = true;
    } else if (tab === 'sticker' || tab === 'effect') {
      kids = (tab === 'sticker' ? STICKERS : EFFECTS).map((s, i) => { const [b, c] = tile(s.name, S[tab] === i, () => { S[tab] = i; remember(); changed(); mark(i); if (tab === 'sticker') needFace(); }); Stickers.icon(tab, i, c); return b; });
    } else if (tab === 'crop' && album) {
      const a = album, go = (f) => () => { f(); recrop(); drawTray(); };
      const idPhoto = () => {                                    // 증명사진 3.5×4.5: 흰 배경, 얼굴을 가운데로
        a.ratio = '7:9'; a.angle = 0; a.x = a.y = 0.5; a.zoom = 1;
        bake(a.work, 1600);
        const f = faces.list[0];
        if (f) {
          const v = windowOf(a), P = f.pts, W = a.work.width, H = a.work.height;
          const fh = (P[152][1] - P[10][1]) * H * v.vh / H, cx = (P[10][0] + P[152][0]) / 2 * v.vw + v.cx - v.vw / 2, cy = (P[10][1] + P[152][1]) / 2 * v.vh + v.cy - v.vh / 2;
          a.zoom = clamp(v.vh * 0.52 / fh, 1, 5);
          const n = windowOf(a), rx = n.W - 2 * n.hx, ry = n.H - 2 * n.hy;
          a.x = rx > 1 ? clamp((cx - n.hx) / rx, 0, 1) : 0.5; a.y = ry > 1 ? clamp((cy + n.vh * 0.04 - n.hy) / ry, 0, 1) : 0.5;
        }
        S.look.bgfill = 100; S.look.bgfillC = 0; S.look.bgblur = 0; remember(); thumbsDue = true;
      };
      kids = [chip('증명사진', a.ratio === '7:9' ? ' on' : '', go(idPhoto)), chip('왼쪽으로 돌리기', '', go(() => { a.rot = (a.rot + 3) % 4; a.x = a.y = 0.5; })), chip('좌우 뒤집기', a.flip ? ' set' : '', go(() => { a.flip = !a.flip; a.x = 1 - a.x; })),
        ...CROPS.map((r) => chip(r, a.ratio === r ? ' on' : '', go(() => { a.ratio = r; a.x = a.y = 0.5; a.zoom = 1; })))];
    } else kids = t.items.map((i) => chip(i.name, i === item ? ' on' : S.look[i.k] ? ' set' : '', () => {
      item = i; if (!S.look[i.k]) S.look[i.k] = i.def;             // 처음 고르면 알맞은 세기로 켠다
      if (i.face) needFace(); remember(); changed(); drawTray();
      if (i.seg) { if (mode === 'album') findSeg(); else loadSeg(); }
    }));
    box.replaceChildren(...kids); box.scrollLeft = at;
    drawSlider(); drawColors();
  }
  function mark(i) { [...$('items').children].forEach((b, n) => { b.classList.toggle('on', n === i); b.setAttribute('aria-pressed', n === i); }); }
  function needFace() {
    if (faces.state === 'loading') toast('얼굴 인식을 준비하고 있어요. 잠시 뒤에 보여요.');
    else if (faces.state === 'failed') toast('이 폰에서는 얼굴 인식이 켜지지 않아 이 기능을 쓸 수 없어요.');
    else if (faces.state === 'on' && !faces.list.length) toast('얼굴이 화면에 보이면 적용돼요');
  }
  function drawColors() {
    const list = item && item.colors; $('colors').hidden = !list;
    if (list) $('colors').replaceChildren(...list.map(([name, hex], i) => {
      const b = el('button', S.look[item.k + 'C'] === i ? 'on' : ''), dot = el('i'); dot.style.background = hex; b.append(dot, name);
      b.onclick = () => { S.look[item.k + 'C'] = i; remember(); changed(); drawColors(); }; return b;
    }));
  }
  const slot = () => (tab === 'filter' ? { get: () => S.look.amount, set: (v) => { S.look.amount = v; }, min: 0, max: 100, name: '필터 세기', on: S.look.filter > 0 }
    : tab === 'crop' && album ? { get: () => album.angle, set: (v) => { album.angle = v; recrop(); }, min: -30, max: 30, name: '기울기', on: true, unit: '°' }
    : item ? { get: () => S.look[item.k], set: (v) => { S.look[item.k] = v; }, min: item.min || 0, max: 100, name: item.name, on: true } : null);
  function drawSlider() {
    const s = slot(); $('slide').hidden = !s || !s.on;
    if (!s) return;
    const v = s.get(), pos = (x) => (x - s.min) / (s.max - s.min) * 100;
    $('slideName').textContent = s.name; slider.setAttribute('aria-label', s.name);
    slider.min = s.min; slider.max = s.max; slider.value = v;
    $('slideVal').textContent = (v > 0 && s.min < 0 ? '+' : '') + v + (s.unit || '');
    slider.style.setProperty('--a', Math.min(pos(0), pos(v)) + '%'); slider.style.setProperty('--b', Math.max(pos(0), pos(v)) + '%');
  }
  slider.oninput = () => {
    const s = slot(); let v = Number(slider.value);
    if (s.min < 0 && Math.abs(v) < s.max * 0.04) v = 0;           // 가운데에 살짝 붙게
    s.set(v); dirty = true; drawSlider();
  };
  slider.onchange = () => { remember(); thumbsDue = true; };

  // ── 나머지 버튼 ─────────────────────────────────
  function drawModes() {
    $('modes').replaceChildren(...MODES.map(([id, name]) => {
      const b = el('button', S.shoot === id ? 'on' : '', name); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', S.shoot === id);
      b.onclick = () => { if (rec || busy) return; cancelCount(); S.shoot = id; if (sheet) dropSheet(); remember(); drawModes(); layout(); }; return b;
    }));
    drawOptions();
  }
  function drawOptions() {
    const cut = S.shoot === 'cut4', on = live() && (cut || S.shoot === 'collage');
    $('options').hidden = !on || !!sheet && cut; $('btnRatio').disabled = on; $('btnRatio').style.opacity = on ? 0.35 : '';
    if (!on) return;
    if (sheet) { const b = el('button', '', '처음부터 다시'); b.onclick = dropSheet; $('options').replaceChildren(b); return; }
    const now = layoutNow();
    $('options').replaceChildren(...(cut ? LAYOUTS.slice(0, 2) : LAYOUTS.slice(1)).map((l) => { const b = el('button', l === now ? 'on' : '', l.name); b.onclick = () => { S.layout = l.id; remember(); drawOptions(); layout(); }; return b; }),
      ...PAPERS.map((p, i) => { const b = el('button', 'dot' + (S.paper === i ? ' on' : '')); b.style.background = p[1]; b.setAttribute('aria-label', '틀 색 ' + p[0]); b.onclick = () => { S.paper = i; remember(); drawOptions(); }; return b; }));
  }
  function drawTop() {
    const set = (id, text, on) => { $(id).lastElementChild.textContent = text; $(id).classList.toggle('on', on); };
    set('btnFlash', S.flash ? '조명 켬' : '조명 끔', S.flash); set('btnTimer', S.timer ? `타이머 ${S.timer}초` : '타이머 끔', S.timer > 0);
    set('btnRatio', S.ratio, false); set('btnGrid', '격자', S.grid); $('grid').hidden = !S.grid; $('speed').hidden = !S.speed;
  }
  const next = (list, v) => list[(list.indexOf(v) + 1) % list.length];
  const top = (id, act) => { $(id).onclick = () => { cancelCount(); if (rec) return; act(); remember(); drawTop(); layout(); }; };
  top('btnFlash', () => { S.flash = !S.flash; }); top('btnTimer', () => { S.timer = next(TIMERS, S.timer); });
  top('btnRatio', () => { S.ratio = next(RATIOS, S.ratio); thumbsDue = true; }); top('btnGrid', () => { S.grid = !S.grid; });
  $('btnShot').onclick = shutter;
  $('btnFlip').onclick = () => { if (rec || busy) return; cancelCount(); S.facing = S.facing === 'user' ? 'environment' : 'user'; zoom = 1; useWide = false; remember(); drawZooms(); startCamera(); };
  $('btnAlbum').onclick = $('btnAlbum2').onclick = $('btnStartAlbum').onclick = pick;
  $('btnStart').onclick = startCamera;
  document.querySelectorAll('.hold-original').forEach((b) => {
    const set = (on) => { comparing = on; dirty = true; b.classList.toggle('on', on); };
    b.onpointerdown = (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) { /* 없어도 됨 */ } set(true); };
    b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => { if (comparing) set(false); };
    b.style.touchAction = 'none';
  });
  document.addEventListener('contextmenu', (e) => { if (!e.target.closest('.viewbox')) e.preventDefault(); });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  $('btnInfo').onclick = $('btnInfo2').onclick = () => { if (rec) return; cancelCount(); document.querySelectorAll('[data-opt]').forEach((i) => { i.checked = S[i.dataset.opt]; }); $('info').hidden = false; };
  $('btnInfoClose').onclick = () => { $('info').hidden = true; };
  $('info').onclick = (e) => { if (e.target === $('info')) $('info').hidden = true; };
  document.querySelectorAll('[data-opt]').forEach((i) => { i.onchange = () => { S[i.dataset.opt] = i.checked; remember(); drawTop(); dirty = true; if (i.dataset.opt === 'hires' && live()) startCamera(); }; });

  // ── 시작 ─────────────────────────────────────
  new ResizeObserver(layout).observe(stage);
  view.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (rec) stopVideo(); });
  view.addEventListener('webglcontextrestored', () => { engine.init(); if (album) engine.upload(album.work, album.work.width, album.work.height, true); changed(); });
  drawTop(); drawTabs(); drawModes(); drawZooms(); Shots.start(toast);
  try { engine = new Engine(view); requestAnimationFrame(loop); } catch (e) {
    console.error(e);
    $('startMsg').textContent = '이 브라우저에서는 보정 화면을 열 수 없어요.\n아이폰 iOS 16.4 이상의 사파리에서 열어 주세요.';
    $('btnStart').hidden = $('btnStartAlbum').hidden = true;
  }
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  $('startTip').hidden = !(/iPhone|iPad|iPod/.test(navigator.userAgent) && !standalone);
  if (engine && S.started) startCamera();
  if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
  window.APP = { S, seg, faces, speed, get engine() { return engine; }, scene, paint, size: () => [viewW, viewH] };   // PC 점검용
})();

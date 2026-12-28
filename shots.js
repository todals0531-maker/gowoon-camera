/* 보관함 — 찍은 사진·동영상을 이 폰의 브라우저 저장소에 두고, 사진 앱으로 내보낸다 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const KEEP = 60;
  let db = null, list = [], picking = false, picked = new Set(), open = null, openUrl = '', toast = () => {};
  const urls = new Map();

  const ask = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  async function start(say) {
    toast = say;
    try {
      const r = indexedDB.open('camera-shots', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('shots', { keyPath: 'id' });
      db = await ask(r);
      const old = await ask(db.transaction('shots').objectStore('shots').getAll());
      list = list.concat(old.sort((a, b) => b.id - a.id));
    } catch (e) { db = null; }                                  // 비공개 모드면 켜 둔 동안만 기억
    badge();
  }
  const store = () => db.transaction('shots', 'readwrite').objectStore('shots');
  const thumbUrl = (s) => { if (!urls.has(s.id)) urls.set(s.id, URL.createObjectURL(s.thumb)); return urls.get(s.id); };
  function badge() { $('lastShot').style.backgroundImage = list[0] ? `url("${thumbUrl(list[0])}")` : ''; }

  const small = (el, w, h) => new Promise((ok) => {
    const c = document.createElement('canvas'), S = 240, k = S / Math.min(w, h);
    c.width = c.height = S; c.getContext('2d').drawImage(el, (S - w * k) / 2, (S - h * k) / 2, w * k, h * k);
    c.toBlob(ok, 'image/jpeg', 0.8);
  });

  async function add(blob, thumb, ext) {
    let id = Date.now();
    while (list.some((s) => s.id === id)) id++;
    const d = new Date(id), p = (n) => String(n).padStart(2, '0');
    const name = `${blob.type.startsWith('video') ? 'video' : 'photo'}_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}_${String(id % 1000).padStart(3, '0')}.${ext}`;
    const s = { id, blob, thumb, name, type: blob.type.split(';')[0] };
    list.unshift(s); badge();
    if (db) try { await ask(store().put(s)); } catch (e) { toast('폰 저장 공간이 모자라 보관함에 오래 남지 않아요. 바로 저장해 주세요.', 4500); }
    while (list.length > KEEP) remove(list[list.length - 1]);
    return s;
  }
  function remove(s) {
    list = list.filter((x) => x !== s); picked.delete(s);
    if (urls.has(s.id)) { URL.revokeObjectURL(urls.get(s.id)); urls.delete(s.id); }
    if (db) try { store().delete(s.id); } catch (e) { /* 다음에 다시 정리 */ }
    badge();
  }

  // 사진 앱으로 보내기. 아이폰은 버튼을 누른 직후에만 공유창을 열어 준다
  const touch = () => navigator.maxTouchPoints > 0;
  async function send(shots, quiet) {
    const files = shots.map((s) => new File([s.blob], s.name, { type: s.type }));
    if (touch() && navigator.canShare && navigator.canShare({ files })) {
      try { await navigator.share({ files }); return true; } catch (e) {
        if (e.name === 'AbortError') return false;
        if (quiet) { toast('보관함에 담았어요. 왼쪽 아래를 눌러 저장하세요.'); return false; }
        if (e.name === 'NotAllowedError') { toast('저장을 한 번 더 눌러 주세요'); return false; }
      }
    }
    if (touch()) { view(shots[0]); toast('사진을 길게 눌러 ‘사진 앱에 저장’을 고르세요', 4000); return false; }
    files.forEach((f) => { const a = document.createElement('a'), u = URL.createObjectURL(f); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 30000); });
    toast('다운로드 폴더에 저장했어요');
    return true;
  }

  function draw() {
    $('shotsEmpty').hidden = list.length > 0; $('shotsGrid').hidden = !list.length; $('shotsPick').style.visibility = list.length ? '' : 'hidden';
    $('shotsPick').textContent = picking ? '취소' : '여러 장'; $('shotsFoot').hidden = !picking;
    $('shotsTitle').textContent = picking ? `${picked.size}장 고름` : '보관함';
    $('shotsGrid').replaceChildren(...list.map((s) => {
      const b = document.createElement('button');
      b.style.backgroundImage = `url("${thumbUrl(s)}")`; b.className = picked.has(s) ? 'on' : ''; b.setAttribute('aria-label', s.name);
      if (s.type.startsWith('video')) b.dataset.video = '';
      b.onclick = () => { if (!picking) { view(s); return; } if (picked.has(s)) picked.delete(s); else picked.add(s); draw(); };
      return b;
    }));
  }
  function view(s) {
    closeView(); open = s; openUrl = URL.createObjectURL(s.blob);
    const video = s.type.startsWith('video'), el = document.createElement(video ? 'video' : 'img');
    if (video) { el.controls = true; el.playsInline = true; el.loop = true; } else el.alt = '찍은 사진';
    el.src = openUrl; $('viewTip').hidden = video; $('viewBox').replaceChildren(el); $('viewer').hidden = false;
  }
  function closeView() { if (openUrl) URL.revokeObjectURL(openUrl); openUrl = ''; open = null; $('viewBox').replaceChildren(); $('viewer').hidden = true; }

  $('btnShots').onclick = () => { picking = false; picked.clear(); draw(); $('shots').hidden = false; };
  $('shotsClose').onclick = () => { $('shots').hidden = true; };
  $('shotsPick').onclick = () => { picking = !picking; picked.clear(); draw(); };
  $('pickSave').onclick = () => { if (picked.size) send([...picked]); else toast('사진을 먼저 골라 주세요'); };
  // 지우기는 한 번 더 눌러야 지워진다
  const twice = (btn, act) => { let t = 0; btn.onclick = () => { if (t) { clearTimeout(t); t = 0; btn.textContent = '지우기'; act(); return; } btn.textContent = '정말 지우기'; t = setTimeout(() => { t = 0; btn.textContent = '지우기'; }, 2500); }; };
  twice($('pickDelete'), () => { [...picked].forEach(remove); draw(); });
  twice($('viewDelete'), () => { if (open) remove(open); closeView(); draw(); });
  $('viewClose').onclick = closeView;
  $('viewSave').onclick = () => { if (open) send([open]); };

  window.Shots = { start, add, send, small, get list() { return list; } };
})();

/* 고를 수 있는 것들의 목록: 필터·보정 항목·색·기본 조합 */
(function () {
  'use strict';

  // temp 따뜻함, tint 분홍(+)/초록(-), sat 채도, con 대비, gam 중간톤 밝기, fade 바랜 느낌,
  // grain 알갱이, vig 가장자리 어둡게, sh 어두운 곳 색, hi 밝은 곳 색
  const FILTERS = [
    { name: '필터 없음' },
    { name: '맑은 아침', temp: -0.15, tint: 0.05, sat: 1.08, con: 0.12, gam: 1.12, sh: [0, 0.01, 0.03], hi: [0, 0.01, 0.02] },
    { name: '복숭아빛', temp: 0.25, tint: 0.35, sat: 1.05, con: -0.05, gam: 1.1, fade: 0.03, sh: [0.04, 0, 0.02], hi: [0.04, 0, 0.01] },
    { name: '우유 한 잔', temp: 0.05, tint: 0.08, sat: 0.82, con: -0.18, gam: 1.22, fade: 0.06, sh: [0.02, 0.02, 0.03], hi: [0.01, 0.01, 0] },
    { name: '벚꽃길', temp: -0.1, tint: 0.55, sat: 0.95, con: -0.08, gam: 1.12, fade: 0.04, sh: [0.03, 0, 0.05], hi: [0.03, 0, 0.02] },
    { name: '노을 창가', temp: 0.75, tint: 0.12, sat: 1.12, con: 0.12, vig: 0.15, sh: [0.03, 0, 0.02], hi: [0.05, 0.02, -0.04] },
    { name: '여름 숲', temp: 0.1, tint: -0.35, con: 0.1, gam: 1.05, fade: 0.03, sh: [-0.01, 0.03, 0.02], hi: [0.02, 0.02, -0.03] },
    { name: '새벽 골목', temp: -0.55, tint: 0.05, sat: 0.85, con: 0.15, gam: 0.98, fade: 0.05, vig: 0.2, sh: [-0.02, 0.01, 0.06], hi: [0, 0.01, 0.01] },
    { name: '오래된 앨범', temp: 0.4, sat: 0.72, con: 0.05, gam: 1.05, fade: 0.11, grain: 0.05, vig: 0.22, sh: [0.03, 0.01, -0.01], hi: [0.03, 0.01, -0.05] },
    { name: '밤거리', temp: -0.1, tint: 0.1, sat: 1.12, con: 0.35, gam: 1.02, grain: 0.03, vig: 0.2, sh: [-0.03, 0.02, 0.05], hi: [0.05, 0.01, -0.02] },
    { name: '크림 라떼', temp: 0.45, tint: 0.05, sat: 0.78, con: -0.06, gam: 1.14, fade: 0.05, sh: [0.03, 0.015, 0], hi: [0.02, 0.01, -0.02] },
    { name: '바닷바람', temp: -0.3, tint: -0.12, sat: 1.1, con: 0.08, gam: 1.1, sh: [-0.02, 0.02, 0.04], hi: [0.01, 0.02, 0.01] },
    { name: '포도맛', temp: -0.15, tint: 0.7, sat: 0.95, con: 0.1, gam: 1.05, fade: 0.05, sh: [0.03, -0.01, 0.07], hi: [0.03, 0.01, 0.03] },
    { name: '흑백 사진', sat: 0, con: 0.28, gam: 1.06, fade: 0.02, grain: 0.045, vig: 0.18 },
    { name: '똑딱이 디카', temp: -0.12, tint: 0.08, sat: 1.15, con: 0.3, gam: 1.1, grain: 0.04, vig: 0.25, sh: [0, 0.01, 0.04], hi: [0.04, 0.03, 0.03] },
    { name: '디카 밤플래시', temp: -0.25, sat: 0.95, con: 0.45, gam: 1.12, grain: 0.07, vig: 0.4, sh: [-0.02, 0, 0.05], hi: [0.05, 0.05, 0.06] },
    { name: '필름 일광', temp: 0.3, tint: -0.1, sat: 0.92, con: 0.15, gam: 1.04, fade: 0.08, grain: 0.055, sh: [0, 0.025, 0.02], hi: [0.05, 0.025, -0.03] },
    { name: '청량한 하늘', temp: -0.4, sat: 1.15, con: 0.05, gam: 1.18, sh: [0, 0.02, 0.05], hi: [-0.01, 0.01, 0.03] },
    { name: '첫눈', temp: -0.3, tint: 0.2, sat: 0.8, con: -0.1, gam: 1.25, fade: 0.07, sh: [0.02, 0.02, 0.05], hi: [0.02, 0.02, 0.04] }
  ];

  const LIP = [['장미', '#c8324f'], ['산호', '#ee6350'], ['분홍', '#e8578c'], ['벽돌', '#a63a32'], ['자두', '#8c2f57'], ['살구', '#dd8066']];
  const BLUSH = [['분홍', '#f2708f'], ['복숭아', '#f78b68'], ['장미', '#d9566f'], ['라벤더', '#c58ae0'], ['벽돌', '#c9674d']];
  const BROW = [['갈색', '#5d4032'], ['진갈색', '#3a2a24'], ['회갈색', '#6b5e58'], ['붉은갈색', '#7a4030']];
  const SHADOW = [['갈색', '#8a5a44'], ['복숭아', '#e08a6a'], ['분홍', '#d9789a'], ['보라', '#8b6bb0'], ['금빛', '#c9994f'], ['회색', '#5d5a66']];
  const LENS = [['갈색', '#8a5a33'], ['회색', '#93a0ab'], ['파랑', '#4c86c8'], ['초록', '#5c9a6a'], ['보라', '#9070c4'], ['꿀색', '#c08a3a']];

  const HAIR = [['밤색', '#7a4a32'], ['애쉬', '#8d8a92'], ['금발', '#d9b36a'], ['와인', '#8e2f45'], ['분홍', '#d9789f'], ['파랑', '#3f6cb0'], ['카키', '#6e7048']];
  const BGC = [['흰색', '#ffffff'], ['증명 파랑', '#b9d3ee'], ['회색', '#c9c9cd'], ['분홍', '#f7cdd8'], ['크림', '#f3ead8'], ['검정', '#151417']];
  // def: 처음 골랐을 때 켜지는 세기, face: 얼굴 인식이 있어야 되는 항목
  const TABS = [
    { id: 'preset', name: '조합' },
    { id: 'filter', name: '필터' },
    { id: 'skin', name: '피부', items: [
      { k: 'skin', name: '매끈하게', def: 50 }, { k: 'blem', name: '잡티', def: 50 },
      { k: 'tone', name: '피부 톤', min: -100, def: 30 }, { k: 'glow', name: '화사하게', def: 30 },
      { k: 'wrinkle', name: '주름', def: 50, face: 1 }, { k: 'dark', name: '다크서클', def: 50, face: 1 }, { k: 'teeth', name: '치아', def: 50, face: 1 }, { k: 'eyeb', name: '눈빛', def: 40, face: 1 }] },
    { id: 'face', name: '얼굴', items: [
      { k: 'slim', name: '갸름하게', def: 40, face: 1 }, { k: 'small', name: '작은 얼굴', def: 30, face: 1 }, { k: 'jaw', name: '턱 길이', min: -100, def: -30, face: 1 },
      { k: 'eyes', name: '눈 크게', def: 40, face: 1 }, { k: 'nose', name: '코 볼', def: 40, face: 1 }, { k: 'noseL', name: '코 길이', min: -100, def: -30, face: 1 },
      { k: 'mouth', name: '입 크기', min: -100, def: -25, face: 1 }, { k: 'smile', name: '입꼬리', def: 40, face: 1 }] },
    { id: 'makeup', name: '메이크업', items: [
      { k: 'lip', name: '립', def: 55, face: 1, colors: LIP }, { k: 'blush', name: '블러셔', def: 45, face: 1, colors: BLUSH },
      { k: 'brow', name: '눈썹', def: 45, face: 1, colors: BROW }, { k: 'shadow', name: '섀도', def: 45, face: 1, colors: SHADOW },
      { k: 'liner', name: '아이라인', def: 60, face: 1 }, { k: 'lash', name: '속눈썹', def: 60, face: 1 },
      { k: 'lens', name: '렌즈', def: 55, face: 1, colors: LENS }, { k: 'aegyo', name: '애교살', def: 45, face: 1 },
      { k: 'contour', name: '음영', def: 40, face: 1 }, { k: 'hilite', name: '광채', def: 40, face: 1 },
      { k: 'hair', name: '머리색', def: 55, seg: 1, colors: HAIR }] },
    { id: 'body', name: '몸매', items: [
      { k: 'waist', name: '허리 잘록', def: 40 }, { k: 'legs', name: '다리 길게', def: 40 }, { k: 'waistY', name: '허리 위치', min: -100, def: 0 }] },
    { id: 'bg', name: '배경', items: [
      { k: 'bgblur', name: '배경 흐림', def: 70, seg: 1 }, { k: 'bgfill', name: '배경 색', def: 100, seg: 1, colors: BGC }] },
    { id: 'color', name: '색감', items: [
      { k: 'bright', name: '밝기', min: -100, def: 20 }, { k: 'con', name: '대비', min: -100, def: 20 }, { k: 'sat', name: '채도', min: -100, def: 20 },
      { k: 'temp', name: '온도', min: -100, def: 20 }, { k: 'tint', name: '색조', min: -100, def: 20 }, { k: 'sharp', name: '선명하게', def: 40 },
      { k: 'bloom', name: '빛번짐', def: 40 }, { k: 'vig', name: '비네트', def: 40 }, { k: 'grain', name: '그레인', def: 40 }] },
    { id: 'sticker', name: '스티커' },
    { id: 'effect', name: '효과' },
    { id: 'crop', name: '자르기' }
  ];

  const ZERO = { filter: 0, amount: 80 };
  TABS.forEach((t) => (t.items || []).forEach((i) => { ZERO[i.k] = 0; if (i.colors) ZERO[i.k + 'C'] = 0; }));
  const mix = (o) => Object.assign({}, ZERO, o);
  const PRESETS = [
    { name: '그대로', look: mix({}) },
    { name: '자연스럽게', look: mix({ skin: 45, blem: 30, glow: 20, dark: 30, slim: 15, eyes: 12 }) },
    { name: '뽀얗게', look: mix({ skin: 65, blem: 50, tone: 40, glow: 45, dark: 50, slim: 25, eyes: 20, lip: 25, lipC: 2, filter: 3, amount: 40 }) },
    { name: '생기있게', look: mix({ skin: 50, blem: 40, glow: 30, dark: 40, slim: 25, eyes: 25, nose: 20, lip: 45, lipC: 1, blush: 40, blushC: 1, aegyo: 30, filter: 2, amount: 45 }) },
    { name: '또렷하게', look: mix({ skin: 45, blem: 40, dark: 40, slim: 35, eyes: 35, nose: 30, brow: 40, liner: 50, lash: 50, lip: 50, lipC: 0, contour: 35, hilite: 30, con: 12, sharp: 25 }) },
    { name: '인형처럼', look: mix({ skin: 70, blem: 60, tone: 25, glow: 40, dark: 60, slim: 50, small: 30, jaw: -20, eyes: 60, nose: 40, lip: 50, lipC: 2, blush: 50, blushC: 0, lash: 70, lens: 50, lensC: 1, aegyo: 50, eyeb: 40, filter: 4, amount: 40 }) }
  ];

  // 네컷·콜라주 칸 배치: [x, y, 너비, 높이] (판 전체를 1로), asp = 판의 너비/높이
  const LAYOUTS = [
    { id: 's4', name: '세로 네컷', w: 900, h: 2640, cells: [0, 1, 2, 3].map((i) => [50, 50 + i * 600, 800, 580]) },
    { id: 'g4', name: '네모 네컷', w: 1600, h: 2160, cells: [[50, 50, 735, 940], [815, 50, 735, 940], [50, 1020, 735, 940], [815, 1020, 735, 940]] },
    { id: 'v2', name: '위아래', w: 1200, h: 1720, cells: [[40, 40, 1120, 780], [40, 850, 1120, 780]] },
    { id: 'h2', name: '좌우', w: 1600, h: 1240, cells: [[40, 40, 745, 1110], [815, 40, 745, 1110]] },
    { id: 'm3', name: '크게 하나', w: 1500, h: 1500, cells: [[40, 40, 900, 1330], [970, 40, 490, 650], [970, 720, 490, 650]] }
  ];
  const PAPERS = [['흰색', '#ffffff', '#3a3640'], ['검정', '#1b1a1e', '#f4f2f5'], ['분홍', '#f7c3d0', '#7a2f45'], ['하늘', '#bcdcf0', '#28506a'], ['연두', '#cfe3bd', '#3d5a2a']];

  window.DATA = { FILTERS, TABS, ZERO, PRESETS, LAYOUTS, PAPERS };
})();

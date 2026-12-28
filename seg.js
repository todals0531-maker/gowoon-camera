/* 사람·머리카락·배경 나누기(MediaPipe, 폰 안에서만 돎). 배경 흐림·배경색·머리색에만 쓰고, 켤 때 처음 불러온다.
   결과는 작은 그림 한 장: 빨강 = 배경, 초록 = 머리카락 (원본 좌표 그대로) */
(function () {
  'use strict';
  class Segment {
    constructor() {
      this.state = 'off'; this.mode = 'VIDEO'; this.ms = 0; this.skip = 0; this.stamp = 0; this.ready = false;
      this.small = document.createElement('canvas'); this.ctx = this.small.getContext('2d', { alpha: false });
      this.out = document.createElement('canvas'); this.octx = this.out.getContext('2d'); this.out.version = 0;
      this.img = null;
    }
    load() {
      if (this.job) return this.job;
      this.state = 'loading';
      this.job = (async () => {
        const base = new URL('vendor/mediapipe/', document.baseURI).href;
        const { ImageSegmenter } = await import(base + 'vision_bundle.js');
        const files = { wasmLoaderPath: base + 'wasm/vision_wasm_internal.js', wasmBinaryPath: base + 'wasm/vision_wasm_internal.wasm' };
        const make = (delegate) => ImageSegmenter.createFromOptions(files, {
          canvas: document.createElement('canvas'), runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false,
          baseOptions: { modelAssetPath: base + 'selfie_multiclass_256x256.tflite', delegate }
        });
        try { this.task = await make('GPU'); } catch (e) { console.warn('배경 나누기: 그래픽칩 실패, CPU 로', e); this.task = await make('CPU'); }
        this.state = 'on';
      })().catch((e) => { console.error(e); this.state = 'failed'; });
      return this.job;
    }
    reset() { this.ready = false; this.skip = 0; }
    draw(el, w, h) {
      const k = Math.min(1, 256 / Math.max(w, h)), sw = Math.round(w * k), sh = Math.round(h * k);
      if (this.small.width !== sw || this.small.height !== sh) { this.small.width = sw; this.small.height = sh; this.ready = false; }
      this.ctx.drawImage(el, 0, 0, sw, sh);
    }
    put(result, smooth) {
      const m = result.confidenceMasks;
      if (!m) return;
      const bg = m[0].getAsFloat32Array(), hair = m[1].getAsFloat32Array(), w = m[0].width, h = m[0].height;
      if (!this.img || this.img.width !== w || this.img.height !== h) { this.out.width = w; this.out.height = h; this.img = this.octx.createImageData(w, h); this.ready = false; }
      const d = this.img.data, a = smooth && this.ready ? 0.65 : 1;       // 앞 장면과 섞어 떨림을 줄인다
      for (let i = 0; i < bg.length; i++) {
        const p = i * 4;
        d[p] += (bg[i] * 255 - d[p]) * a; d[p + 1] += (hair[i] * 255 - d[p + 1]) * a; d[p + 3] = 255;
      }
      this.octx.putImageData(this.img, 0, 0); this.out.version++; this.ready = true;
      m.forEach((x) => x.close());
    }
    live(el, w, h) {
      if (this.state !== 'on') return;
      if (this.skip > 0) { this.skip--; return; }
      const t0 = performance.now();
      if (this.mode !== 'VIDEO') { this.task.setOptions({ runningMode: 'VIDEO' }); this.mode = 'VIDEO'; }
      this.draw(el, w, h);
      this.stamp = Math.max(this.stamp + 1, Math.round(t0));
      try { this.task.segmentForVideo(this.small, this.stamp, (r) => this.put(r, true)); } catch (e) { console.warn(e); }
      const ms = performance.now() - t0;
      this.ms = this.ms ? this.ms * 0.9 + ms * 0.1 : ms;
      this.skip = this.ms > 45 ? 3 : this.ms > 22 ? 2 : 1;
    }
    async still(el, w, h) {
      await this.load();
      if (this.state !== 'on') return;
      if (this.mode !== 'IMAGE') { await this.task.setOptions({ runningMode: 'IMAGE' }); this.mode = 'IMAGE'; }
      this.draw(el, w, h);
      this.task.segment(this.small, (r) => this.put(r, false));
    }
  }
  window.Segment = Segment;
})();

/* 禁域 — js/ui/tvfx.js — アナログテレビ（タイトル・メインメニュー）
   G.ui.tvFx.set(content, {small}) → { el, glass }  アンテナ・つまみ付きのテレビ。content を画面に映す
   G.ui.tvFx.attach(glass) → stop()
     テレビの画面の中だけで、砂嵐をちらつかせ、ときどきノイズの帯を流し、たまに映像を乱す。
     アニメーション設定が「なし」か、OSの「視差効果を減らす」がオンなら、止まった砂嵐だけにする。
   G.ui.tvFx.noise()   → 砂嵐のテクスチャ（data URL、1回だけ作る）
   G.ui.tvFx.icon(name) → メニュー用の小さなアイコン（SVG文字列） */
(function (G) {
  'use strict';
  const ui = G.ui;
  const h = ui.h;

  let noiseUrl = null;
  function noise() {
    if (noiseUrl) return noiseUrl;
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 160;
      const x = c.getContext('2d');
      const im = x.createImageData(160, 160);
      for (let i = 0; i < im.data.length; i += 4) {
        const v = (Math.random() * 255) | 0;
        im.data[i] = im.data[i + 1] = im.data[i + 2] = v;
        im.data[i + 3] = 255;
      }
      x.putImageData(im, 0, 0);
      noiseUrl = c.toDataURL();
    } catch (e) { noiseUrl = ''; }
    return noiseUrl;
  }

  function still() {
    try {
      if (document.documentElement.dataset.anim === 'none') return true;
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) { return false; }
  }

  function rand(a, b) { return a + Math.random() * (b - a); }

  // アナログテレビの受像機（アンテナ・つまみ・脚）。content を画面の中に映す。{ small: true } でメニュー用の小さい版
  function set(content, opts) {
    opts = opts || {};
    const glass = h('div', { class: 'tv-glass' }, content);
    const el = h('div', { class: 'tv-set' + (opts.small ? ' tv-set-s' : '') },
      h('div', { class: 'tv-ant', 'aria-hidden': 'true' }, h('i')),
      h('div', { class: 'tv-case' },
        glass,
        h('div', { class: 'tv-knobs', 'aria-hidden': 'true' }, h('b'), h('b'), h('span'), h('span'))),
      h('div', { class: 'tv-legs', 'aria-hidden': 'true' }, h('i'), h('i')));
    return { el, glass };
  }

  // テレビの画面（glass）の中だけで、砂嵐をちらつかせ、ときどきノイズの帯を流し、たまに映像を乱す。
  // 戻り値 stop() でタイマーを止める。動きを止める設定のときは、止まった砂嵐だけ。
  function attach(glass) {
    const url = noise();
    if (url) glass.style.setProperty('--tv-noise', 'url(' + url + ')');
    const band = h('div', { class: 'tvfx-band' });
    const slices = [h('div', { class: 'tvfx-slice' }), h('div', { class: 'tvfx-slice' }), h('div', { class: 'tvfx-slice' })];
    glass.appendChild(h('div', { class: 'tvfx', 'aria-hidden': 'true' }, band, slices));
    if (still()) { glass.classList.add('tv-still'); return function stop() {}; }

    const timers = [];
    let alive = true;
    function later(fn, ms) { const id = setTimeout(() => { if (alive && glass.isConnected) fn(); else stop(); }, ms); timers.push(id); }
    // ノイズの帯：ときどき上から下へ流れる
    function roll() {
      band.style.setProperty('--h', rand(12, 30).toFixed(0) + '%');
      band.style.setProperty('--dur', rand(1.0, 1.9).toFixed(2) + 's');
      band.classList.remove('roll'); void band.offsetWidth; band.classList.add('roll');
      later(roll, rand(5000, 11000));
    }
    // たまに映像が乱れる：横にずれる・色がにじむ・細い砂嵐の筋が走る
    function glitch() {
      slices.forEach((s) => { s.style.top = rand(5, 90).toFixed(1) + '%'; s.style.height = rand(3, 12).toFixed(0) + 'px'; });
      glass.classList.add('tv-glitching');
      later(() => glass.classList.remove('tv-glitching'), rand(220, 420));
      if (Math.random() < 0.35) later(() => { glass.classList.add('tv-glitching'); later(() => glass.classList.remove('tv-glitching'), 140); }, 560);
      later(glitch, rand(8000, 16000));
    }
    later(roll, rand(1500, 4000));
    later(glitch, rand(3500, 7000));
    function stop() {
      alive = false;
      timers.forEach(clearTimeout);
      glass.classList.remove('tv-glitching');
    }
    return stop;
  }

  const ICONS = {
    tv: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M22 6l10 10 10-10"/><rect x="6" y="16" width="52" height="38" rx="6"/><rect x="11" y="21" width="34" height="28" rx="5"/><circle cx="51" cy="27" r="2.6"/><circle cx="51" cy="37" r="2.6"/><path d="M16 54l-3 5M48 54l3 5"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l13-7.5z"/></svg>',
    tape: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2.5" y="5" width="19" height="14" rx="2"/><circle cx="8.5" cy="11.5" r="2.3"/><circle cx="15.5" cy="11.5" r="2.3"/><path d="M8.5 13.8h7M6 19l1.5-3h9l1.5 3"/></svg>',
    two: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="6" width="10" height="9" rx="1.6"/><rect x="12" y="9" width="10" height="9" rx="1.6"/><path d="M5 4l2 2 2-2"/></svg>',
    antenna: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 13v8M8 21h8M12 13L6 4M12 13l6-9"/><path d="M4 9a9 9 0 0 1 3-5M20 9a9 9 0 0 0-3-5" opacity=".7"/></svg>',
    guide: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
    rec: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/></svg>',
    knob: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="7.5"/><path d="M12 12l3.5-4.5"/><path d="M12 1.5v2M22.5 12h-2M1.5 12h2M19.4 4.6l-1.4 1.4M4.6 4.6l1.4 1.4"/></svg>',
    power: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3v8"/><path d="M6.3 6.6a8 8 0 1 0 11.4 0"/></svg>',
  };
  function icon(name) { return ICONS[name] || ICONS.tv; }

  ui.tvFx = { set, attach, noise, icon, still };
})(globalThis.G = globalThis.G || {});

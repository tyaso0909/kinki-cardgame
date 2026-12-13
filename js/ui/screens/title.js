/* 禁域 — js/ui/screens/title.js */
(function (G) {
  'use strict';
  const ui = G.ui;
  const h = ui.h;

  const FALLBACK_GRAFFITI = [
    'ここで無限を見た者、手を挙げろ',
    '祭壇は売るな。買え。',
    '三周目で止めろ。四周目は向こうが止める。',
    '鏡の奥の奴、先に砂時計を使った',
    '禁忌は捨てたんじゃない。ここに置いたんだ。',
  ];

  function pickGraffiti() {
    let pool = null;
    if (G.Texts && Array.isArray(G.Texts.graffiti) && G.Texts.graffiti.length) pool = G.Texts.graffiti;
    else pool = FALLBACK_GRAFFITI;
    const i = Math.floor(Math.random() * pool.length);
    const g = pool[i];
    return typeof g === 'string' ? g : (g && g.text) || '';
  }

  function sky() {
    const wrap = h('div', { class: 'title-sky', 'aria-hidden': 'true' });
    const lins = ui.LINEAGES;
    const N = 14;
    for (let i = 0; i < N; i++) {
      const lin = lins[i % lins.length];
      const d = h('span', {
        class: 'drift lin-' + lin,
        style: {
          '--x': (6 + ((i * 37) % 88)) + '%',
          '--dur': (18 + ((i * 7) % 16)) + 's',
          '--delay': (-(i * 3.1) % 24) + 's',
          fontSize: (18 + ((i * 11) % 26)) + 'px',
        },
      }, ui.lineageGlyph(lin));
      wrap.appendChild(d);
    }
    wrap.appendChild(h('div', { class: 'veil' }));
    return wrap;
  }

  let started = false;
  let stopFx = null;
  function go() {
    if (started) return;
    started = true;
    // 電源を入れる：ブラウン管が一瞬光ってしぼんでから、メニューへ
    const glass = document.querySelector('.scr-title .tv-glass');
    const still = ui.tvFx && ui.tvFx.still();
    if (glass && !still) {
      glass.classList.add('tv-off');
      setTimeout(() => ui.app.show('menu', null, { transition: 'fade' }), 380);
    } else ui.app.show('menu', null, { transition: 'fade' });
  }

  // アナログテレビの受像機（アンテナ・つまみ・脚）。画面の中に禁域のロゴを映す
  function tvSet(logo) {
    return h('div', { class: 'tv-set', 'aria-hidden': 'false' },
      h('div', { class: 'tv-ant', 'aria-hidden': 'true' }, h('i')),
      h('div', { class: 'tv-case' },
        h('div', { class: 'tv-glass' }, logo),
        h('div', { class: 'tv-knobs', 'aria-hidden': 'true' }, h('b'), h('b'), h('span'), h('span'))),
      h('div', { class: 'tv-legs', 'aria-hidden': 'true' }, h('i'), h('i')));
  }

  ui.app.register('title', {
    transition: 'fade',
    mount(root) {
      started = false;
      root.appendChild(sky());
      root.appendChild(h('div', { class: 'title-version' }, 'prototype'));
      const logo = h('h1', { class: 'logo', 'aria-label': '禁域' }, h('span', { class: 'kanji' }, '禁'), h('span', { class: 'kanji' }, '域'));
      const power = ui.tvFx ? h('span', { class: 'tv-power-icon', html: ui.tvFx.icon('power') }) : null;
      const body = h('div', { class: 'title-body' },
        ui.tvFx ? tvSet(logo) : logo,
        h('p', { class: 'subtitle' }, '―― 強すぎる力が捨てられる場所 ――'),
        h('button', { class: 'title-tap' + (ui.tvFx ? ' tv-power' : ''), type: 'button', onClick: go }, power, ui.tvFx ? '電源を入れる' : 'タップして開始'),
      );
      root.appendChild(body);
      root.appendChild(h('div', { class: 'title-graffiti' }, pickGraffiti()));
      if (ui.tvFx) stopFx = ui.tvFx.attach(root);
      root.addEventListener('click', go);
      root.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') go(); });
      root.tabIndex = -1;
      setTimeout(() => root.focus({ preventScroll: true }), 50);
    },
    unmount() { if (stopFx) { stopFx(); stopFx = null; } },
  });
})(globalThis.G = globalThis.G || {});

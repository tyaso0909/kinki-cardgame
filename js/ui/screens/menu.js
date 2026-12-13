/* 禁域 — js/ui/screens/menu.js — the hub */
(function (G) {
  'use strict';
  const ui = G.ui;
  const h = ui.h;

  function safeDepth() {
    try {
      if (G.Save && typeof G.Save.meta === 'function') {
        const m = G.Save.meta();
        if (m && typeof m.depth === 'number') return m.depth;
      }
    } catch (e) { /* ignore */ }
    return null;
  }
  function hasRun() {
    try { return !!(G.Save && typeof G.Save.hasRun === 'function' && G.Save.hasRun()); } catch (e) { return false; }
  }

  function crest() {
    const wrap = h('div', { class: 'hub-crest', 'aria-hidden': 'true' });
    wrap.appendChild(h('div', { class: 'ring' }));
    ui.LINEAGES.forEach((lin, i) => {
      wrap.appendChild(h('span', { class: 'glyph lin-' + lin, style: { '--a': (i * 60) + 'deg' } }, ui.lineageGlyph(lin)));
    });
    wrap.appendChild(h('div', { class: 'core' }, '禁'));
    return wrap;
  }

  function nav(name, params) {
    return () => {
      if (ui.app.has(name)) ui.app.show(name, params);
      else ui.toast('準備中');
    };
  }
  function notReady() { ui.toast('準備中'); }

  // 深度を選んでから出発（G.ui.depthPicker は screens/codex.js が提供。無ければそのまま進む）
  function pickDepthThenGo(screen) {
    screen = screen || 'packopen';
    if (typeof ui.depthPicker !== 'function') { nav(screen)(); return; }
    ui.depthPicker().then((d) => {
      if (d === undefined) return;
      const el = document.querySelector('.hub-depth b');
      if (el) el.textContent = String(d);
      nav(screen)();
    });
  }
  function startRun(screen) {
    screen = typeof screen === 'string' ? screen : 'packopen';
    if (hasRun()) {
      ui.confirm('進行中のランがあります。\n新しく始めると、今のランは消えます。', { ok: '新しく始める', cancel: '戻る', danger: true })
        .then((ok) => { if (ok) { if (G.Run && typeof G.Run.abandon === 'function') G.Run.abandon(); pickDepthThenGo(screen); } });
      return;
    }
    if (G.Run && G.Run.state && typeof G.Run.abandon === 'function') G.Run.abandon();
    pickDepthThenGo(screen);
  }
  // 2pickモード：パックの代わりに2枚ひと組を15回選んで30枚のデッキを作る（記録は通常ランと別）
  function startTwoPick() { startRun('draft'); }
  function continueRun() {
    if (!hasRun()) { ui.toast('続きはありません'); return; }
    if (G.Run && typeof G.Run.resume === 'function') {
      try {
        const next = G.Run.resume();
        if (typeof next === 'string' && ui.run && typeof ui.run.go === 'function') { ui.run.go(next); return; }
        if (typeof next === 'string' && ui.app.has(next)) { ui.app.show(next); return; }
      } catch (e) { console.error(e); }
    }
    nav('map')();
  }

  // チャンネル番号（1ch〜）とアイコンつきのボタン（アナログテレビ風、js/ui/tvfx.js）
  let chNo = 0;
  function btn(label, sub, onClick, cls, icon) {
    const tv = !!(ui.tvFx && icon);
    if (tv) chNo++;
    return h('button', { class: 'btn ' + (cls || '') + (tv ? ' tv-ch' : ''), type: 'button', onClick },
      tv ? h('span', { class: 'ch-no', 'aria-hidden': 'true' }, chNo + 'ch') : null,
      tv ? h('span', { class: 'ch-icon', 'aria-hidden': 'true', html: ui.tvFx.icon(icon) }) : null,
      h('span', { class: tv ? 'ch-label' : null }, label), sub ? h('span', { class: 'btn-sub' }, sub) : null);
  }
  let stopFx = null;

  ui.app.register('menu', {
    transition: 'fade',
    mount(root) {
      const depth = safeDepth();
      const canContinue = hasRun();
      chNo = 0;
      // 上の紋章の代わりにアナログテレビ（砂嵐・ノイズの帯・映像の乱れはテレビの画面の中だけ）
      const tv = ui.tvFx ? ui.tvFx.set(h('div', { class: 'logo', 'aria-label': '禁域' }, h('span', { class: 'kanji' }, '禁'), h('span', { class: 'kanji' }, '域')), { small: true }) : null;
      const col = h('div', { class: 'col' },
        h('div', { class: 'hub' },
          tv ? tv.el : crest(),
          h('div', { class: 'hub-depth' }, '禁域の深度', h('b', null, depth == null ? '0' : String(depth))),
          ui.tvFx ? h('div', { class: 'hub-tv', 'aria-hidden': 'true' }, h('span', { html: ui.tvFx.icon('tv') }), h('span', null, '禁域放送'), h('i', { class: 'dot' }), h('span', null, '受信中')) : null,
          h('div', { class: 'hub-menu' },
            btn('ランを始める', 'パックを開けて出発', () => startRun('packopen'), 'primary', 'play'),
            btn('続きから', canContinue ? '進行中のラン' : '', continueRun, canContinue ? '' : 'ghost', 'tape'),
            btn('2pickラン', '2枚ひと組を選んで30枚のデッキを作る', startTwoPick, '', 'two'),
            btn('お祭りラン', '日替わりの特別ルール', nav('festival'), '', 'antenna'),
            h('div', { class: 'pair' },
              btn('図鑑', null, nav('codex'), '', 'guide'),
              btn('記録', null, nav('records'), '', 'rec'),
            ),
            h('div', { class: 'pair' },
              btn('設定', null, nav('settings'), '', 'knob'),
              btn('タイトルへ', null, () => ui.app.show('title', null, { transition: 'fade', replace: true }), 'ghost', 'power'),
            ),
          ),
        ),
      );
      const cont = col.querySelector('.hub-menu .btn:nth-child(2)');
      if (cont && !canContinue) cont.disabled = true;
      root.appendChild(col);
      if (tv) stopFx = ui.tvFx.attach(tv.glass);
    },
    unmount() { if (stopFx) { stopFx(); stopFx = null; } },
  });

  ui.menuNav = nav;
  ui.notReady = notReady;
})(globalThis.G = globalThis.G || {});

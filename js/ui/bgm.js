/* 禁域 — js/ui/bgm.js — BGM（ループする音楽）
 *
 *   G.ui.bgm.forScreen(name)   画面に合わせて曲を切り替える（app.js が画面を出すたびに呼ぶ）
 *   G.ui.bgm.play(track|null)  曲を流す（null で止める）。曲どうしはゆっくり入れ替わる。
 *                              同じ曲に戻ったときは、前に止めたところの続きから流す（戦闘のあとマップで頭から始まらないように）
 *   G.ui.bgm.refresh()         設定（bgm / bgmVol）を反映する
 *   G.ui.bgm.enabled() / volume() / current()
 *
 * 曲のファイル（audio/bgm/*.mp3）は tools/bgm/ のスクリプトで作った合成音楽。継ぎ目なくループさせるため、
 * ファイルは [目印の短い音＋無音 0.25秒][ループの最後1秒][ループ本体][ループの最初0.5秒] の形にしてある。
 * MP3 は端末によって頭に余分な無音が入るので、読み込んだあと目印の位置を探して、ループの開始・終了を
 * サンプル単位で決める（目印と前後の部分は鳴らさない）。
 * 音は効果音と同じ AudioContext（ui.sfx.audio()）で鳴らす。ブラウザの決まりで、最初のタップまでは鳴らない。
 */
(function (G) {
  'use strict';
  const ui = G.ui = G.ui || {};

  const TRACKS = {
    title:  { file: 'audio/bgm/title.mp3',  loopSamples: 4329818, rate: 44100 },   // 封印の子守歌（アナログホラー版）
    battle: { file: 'audio/bgm/battle.mp3', loopSamples: 3681391, rate: 44100 },   // 静かな駆動
    explore: { file: 'audio/bgm/explore.mp3', loopSamples: 2919724, rate: 44100 }, // 禁域の星図（パック開封・ルート選択）
  };
  const LEAD = 0.25 + 1.0;            // 目印＋無音 0.25秒と、前に付けたループの最後1秒
  // 画面 → 曲（ここに無い画面では音楽を止める。タイトル画面は無音で、メニューから流す）
  const SCREEN_TRACK = {
    menu: 'title', settings: 'title', codex: 'title', records: 'title', festival: 'title', cardgallery: 'title',
    battle: 'battle',
    packopen: 'explore', draft: 'explore', map: 'explore',
  };
  const FADE_OUT = 0.9, FADE_IN = 1.4;

  function settings() { try { return ui.settings.get(); } catch (e) { return {}; } }
  function enabled() { return settings().bgm !== false; }
  function volume() { const v = settings().bgmVol; return typeof v === 'number' ? v : 0.5; }

  let want = null;                    // 流したい曲
  let cur = null;                     // { name, src, gain, ctx, startedAt, offset }
  const buffers = {};                 // name → Promise<{ buffer, loopStart, loopEnd }>
  const resumeAt = {};                // name → ループの中で次に流し始める位置（秒）

  function audio() { return ui.sfx && typeof ui.sfx.audio === 'function' ? ui.sfx.audio() : null; }

  function decode(ctx, data) {
    return new Promise((resolve, reject) => {
      try {
        const p = ctx.decodeAudioData(data, resolve, reject);
        if (p && typeof p.then === 'function') p.then(resolve, reject);
      } catch (e) { reject(e); }
    });
  }
  function load(name, ctx) {
    if (buffers[name]) return buffers[name];
    const t = TRACKS[name];
    buffers[name] = fetch(t.file)
      .then((r) => { if (!r.ok) throw new Error('bgm ' + r.status); return r.arrayBuffer(); })
      .then((data) => decode(ctx, data))
      .then((buffer) => {
        // 目印（最初の大きな音）の位置 = この端末の MP3 の頭の余分な無音
        const ch = buffer.getChannelData(0);
        const lim = Math.min(ch.length, Math.floor(buffer.sampleRate * 0.4));
        let m = 0;
        for (let i = 0; i < lim; i++) { if (Math.abs(ch[i]) > 0.3) { m = i; break; } }
        const loopStart = m / buffer.sampleRate + LEAD;
        const loopEnd = loopStart + t.loopSamples / t.rate;
        return { buffer, loopStart, loopEnd: Math.min(loopEnd, buffer.duration) };
      })
      .catch((e) => { delete buffers[name]; throw e; });
    return buffers[name];
  }

  function stopCur(fade) {
    if (!cur) return;
    const c = cur; cur = null;
    try {   // どこまで流したかを覚えておく（フェードで消える分も含めて、だいたいの位置でよい）
      const len = c.loopEnd - c.loopStart;
      if (len > 0) resumeAt[c.name] = ((c.ctx.currentTime - c.startedAt) + c.offset) % len;
    } catch (e) { /* ignore */ }
    try {
      const now = c.ctx.currentTime;
      c.gain.gain.cancelScheduledValues(now);
      c.gain.gain.setValueAtTime(c.gain.gain.value, now);
      c.gain.gain.linearRampToValueAtTime(0, now + (fade ? FADE_OUT : 0.05));
      c.src.stop(now + (fade ? FADE_OUT : 0.05) + 0.05);
    } catch (e) { /* ignore */ }
  }

  // 実際に鳴らす（いまの曲と違えば入れ替える）。鳴らせない状態なら、次のタップで sync() がもう一度呼ばれる
  function sync() {
    const name = enabled() ? want : null;
    if (cur && (!name || cur.name !== name || cur.ctx !== audio() || cur.ctx.state === 'closed')) stopCur(true);
    if (!name || (cur && cur.name === name)) { applyVolume(); return; }
    const ctx = audio();
    if (ctx && !ctx.__bgmWatch && typeof ctx.addEventListener === 'function') {
      ctx.__bgmWatch = true;   // 動き出したら（タップで resume されたら）すぐ鳴らす
      ctx.addEventListener('statechange', () => { if (ctx.state === 'running') sync(); });
    }
    if (!ctx || ctx.state !== 'running' || document.hidden) return;
    load(name, ctx).then((t) => {
      if (want !== name || !enabled() || (cur && cur.name === name) || ctx.state !== 'running' || audio() !== ctx) return;
      const src = ctx.createBufferSource();
      src.buffer = t.buffer; src.loop = true; src.loopStart = t.loopStart; src.loopEnd = t.loopEnd;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(volume(), ctx.currentTime + FADE_IN);
      src.connect(gain); gain.connect(ctx.destination);
      const len = t.loopEnd - t.loopStart;
      const offset = len > 0 ? (resumeAt[name] || 0) % len : 0;
      src.start(0, t.loopStart + offset);
      cur = { name, src, gain, ctx, startedAt: ctx.currentTime, offset, loopStart: t.loopStart, loopEnd: t.loopEnd };
    }).catch((e) => { if (globalThis.console) console.warn('BGM を読み込めなかった', e); });
  }
  function applyVolume() {
    if (!cur) return;
    try {
      const now = cur.ctx.currentTime;
      cur.gain.gain.cancelScheduledValues(now);
      cur.gain.gain.setValueAtTime(cur.gain.gain.value, now);
      cur.gain.gain.linearRampToValueAtTime(volume(), now + 0.3);
    } catch (e) { /* ignore */ }
  }

  function play(name) { want = name && TRACKS[name] ? name : null; sync(); }
  function forScreen(screen) {
    if (Object.prototype.hasOwnProperty.call(SCREEN_TRACK, screen)) play(SCREEN_TRACK[screen]);
    else play(null);
  }
  function refresh() { sync(); }

  if (typeof document !== 'undefined') {
    // タップのたびに、まだ鳴っていなければ鳴らす（効果音の AudioContext が動き出したあと）
    ['pointerup', 'touchend', 'click', 'keydown'].forEach((t) =>
      document.addEventListener(t, () => {
        // まだ鳴っていない、または効果音側で AudioContext が作り直された（iOS で止まったまま戻らないとき）なら鳴らし直す
        if (want && enabled() && (!cur || cur.ctx !== audio() || cur.ctx.state !== 'running')) setTimeout(sync, 0);
      }, { passive: true }));
    // 裏に回ったら止め、戻ったら最初から流し直す
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopCur(false);
      else setTimeout(sync, 50);
    });
  }

  ui.bgm = { play, forScreen, refresh, enabled, volume, current: () => (cur ? cur.name : null), state: () => (cur ? { name: cur.name, offset: cur.offset } : null), wanted: () => want, tracks: () => Object.keys(TRACKS) };
})(globalThis.G = globalThis.G || {});

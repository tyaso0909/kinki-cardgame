/* 禁域 — js/ui/bgm.js — BGM（ループする音楽）
 *
 *   G.ui.bgm.forScreen(name, params)   画面に合わせて曲を切り替える（app.js が画面を出すたびに呼ぶ。戦闘は相手で曲を選ぶ）
 *   G.ui.bgm.play(track|null)  曲を流す（null で止める）。曲どうしはゆっくり入れ替わる。
 *                              同じ曲に戻ったときは、前に止めたところの続きから流す（戦闘のあとマップで頭から始まらないように）
 *   G.ui.bgm.preload(track)    先に読み込んでおく
 *   G.ui.bgm.catalog() / heard(track)   図鑑の「BGM」タブ用：曲の一覧と、一度流れたかどうか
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
    // タイトル画面の砂嵐の音（音楽ではない。図鑑の一覧にも出さない）。電源を切るときはすっと消す
    static: { file: 'audio/bgm/static.mp3', loopSamples: 529200, rate: 44100, fadeIn: 0.4, fadeOut: 0.3 },
    title:  { file: 'audio/bgm/title.mp3',  loopSamples: 4329818, rate: 44100 },   // 封印の子守歌（アナログホラー版）
    battle: { file: 'audio/bgm/battle.mp3', loopSamples: 3681391, rate: 44100 },   // 静かな駆動
    explore: { file: 'audio/bgm/explore.mp3', loopSamples: 2919724, rate: 44100 }, // 禁域の星図（パック開封・ルート選択）
    boss_loop: { file: 'audio/bgm/boss_loop.mp3', loopSamples: 1814400, rate: 44100 }, // 無限機構（ボス：ループ職人）
    boss_collector: { file: 'audio/bgm/boss_collector.mp3', loopSamples: 1512000, rate: 44100 }, // 標本室のワルツ（ボス：蒐集者）
    boss_storm: { file: 'audio/bgm/boss_storm.mp3', loopSamples: 1587600, rate: 44100 }, // 雷雲の螺旋（ボス：ストームの魔術師）
    boss_time: { file: 'audio/bgm/boss_time.mp3', loopSamples: 1840696, rate: 44100 }, // 盗まれた秒針（ボス：時間泥棒）
    boss_mirror: { file: 'audio/bgm/boss_mirror.mp3', loopSamples: 2116800, rate: 44100 }, // 鏡の玉座（最終ボス：鏡の主）
    elite: { file: 'audio/bgm/elite.mp3', loopSamples: 1603636, rate: 44100 },     // 重圧（エリート戦。9体共通）
    shop: { file: 'audio/bgm/shop.mp3', loopSamples: 2419200, rate: 44100 },       // 黒い天幕（ショップ）
    // 宝物庫の灯（勝利〜報酬）。勝利の瞬間に前奏（ファンファーレ）から始まり、報酬画面では本体がループする。
    // 前奏つきの曲は毎回頭から流し（続きからにしない）、前の曲はすばやく消して、すぐに鳴らす。
    // 禁域の口（敗北）。負けた瞬間に一度だけ鳴る。ランの終わりの画面に移っても最後まで鳴らし、そのあとは無音
    defeat: { file: 'audio/bgm/defeat.mp3', loopSamples: 0, once: true, rate: 44100, fadeIn: 0.02, fadeOutPrev: 0.3 },
    victory: { file: 'audio/bgm/victory.mp3', loopSamples: 1628308, introSamples: 407077, rate: 44100, fadeIn: 0.02, fadeOutPrev: 0.35 },
  };
  // 図鑑の「BGM」タブに並べる順と、曲名・流れる場面（boss: true はまだ流れていないとき場面を「ボス戦」とだけ出す）
  const CATALOG = [
    { id: 'title', title: '封印の子守歌', scene: 'メニュー・設定・図鑑' },
    { id: 'explore', title: '禁域の星図', scene: 'パック開封・マップ・イベント・休憩' },
    { id: 'shop', title: '黒い天幕', scene: 'ショップ' },
    { id: 'battle', title: '静かな駆動', scene: '通常戦闘' },
    { id: 'elite', title: '重圧', scene: 'エリート戦' },
    { id: 'boss_loop', title: '無限機構', scene: 'ボス：ループ職人', boss: true },
    { id: 'boss_collector', title: '標本室のワルツ', scene: 'ボス：蒐集者', boss: true },
    { id: 'boss_storm', title: '雷雲の螺旋', scene: 'ボス：ストームの魔術師', boss: true },
    { id: 'boss_time', title: '盗まれた秒針', scene: 'ボス：時間泥棒', boss: true },
    { id: 'boss_mirror', title: '鏡の玉座', scene: 'ボス：鏡の主', boss: true },
    { id: 'victory', title: '宝物庫の灯', scene: '勝利・報酬' },
    { id: 'defeat', title: '禁域の口', scene: '敗北' },
  ];
  // 一度流れた曲を記録する（図鑑で聴けるようになる）。記録は G.Save のメタデータ bgmHeard に残す
  function heardMap() { try { return (G.Save && G.Save.meta().bgmHeard) || {}; } catch (e) { return {}; } }
  function heard(name) { return !!heardMap()[name]; }
  function markHeard(name) {
    if (heard(name) || !G.Save || typeof G.Save.updateMeta !== 'function') return;
    try { G.Save.updateMeta((m) => { m.bgmHeard = Object.assign({}, m.bgmHeard || {}, { [name]: true }); }); } catch (e) { /* ignore */ }
  }

  const LEAD = 0.25 + 1.0;            // 目印＋無音 0.25秒と、前に付けたループの最後1秒
  // 画面 → 曲（ここに無い画面では音楽を止める。タイトル画面は砂嵐の音だけで、曲はメニューから流す）
  const SCREEN_TRACK = {
    title: 'static', menu: 'title', settings: 'title', codex: 'title', records: 'title', festival: 'title', cardgallery: 'title',
    battle: 'battle',
    packopen: 'explore', draft: 'explore', map: 'explore', event: 'explore', rest: 'explore',   // イベント・休憩もマップと同じ曲（続けて流れる）
    reward: 'victory',
    shop: 'shop',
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
        const head = m / buffer.sampleRate + 0.25;                       // 目印＋無音のすぐあと（前奏つきの曲はここから流す）
        const loopStart = t.introSamples ? head + t.introSamples / t.rate : m / buffer.sampleRate + LEAD;
        const loopEnd = t.once ? buffer.duration : loopStart + t.loopSamples / t.rate;
        return { buffer, head, loopStart, loopEnd: Math.min(loopEnd, buffer.duration) };
      })
      .catch((e) => { delete buffers[name]; throw e; });
    return buffers[name];
  }

  // fade: true = ふつうのフェード、数値 = その秒数で消す、false = すぐ消す
  function stopCur(fade) {
    if (!cur) return;
    const c = cur; cur = null;
    const out = typeof fade === 'number' ? fade : (fade ? (TRACKS[c.name].fadeOut || FADE_OUT) : 0.05);
    try {   // どこまで流したかを覚えておく（フェードで消える分も含めて、だいたいの位置でよい）。前奏つきの曲は毎回頭から
      const len = c.loopEnd - c.loopStart;
      if (TRACKS[c.name].once && want === c.name) want = null;   // 一度だけの曲は、止めたら（裏に回ったときも）流し直さない
      if (len > 0 && !TRACKS[c.name].introSamples && !TRACKS[c.name].once) resumeAt[c.name] = ((c.ctx.currentTime - c.startedAt) + c.offset) % len;
    } catch (e) { /* ignore */ }
    try {
      const now = c.ctx.currentTime;
      c.gain.gain.cancelScheduledValues(now);
      c.gain.gain.setValueAtTime(c.gain.gain.value, now);
      c.gain.gain.linearRampToValueAtTime(0, now + out);
      c.src.stop(now + out + 0.05);
    } catch (e) { /* ignore */ }
  }

  // 実際に鳴らす（いまの曲と違えば入れ替える）。鳴らせない状態なら、次のタップで sync() がもう一度呼ばれる
  function sync() {
    const name = enabled() ? want : null;
    if (cur && (!name || cur.name !== name || cur.ctx !== audio() || cur.ctx.state === 'closed')) stopCur((name && TRACKS[name].fadeOutPrev) || true);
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
      src.buffer = t.buffer;
      if (TRACKS[name].once) {
        src.loop = false;
        src.onended = () => { if (cur && cur.src === src) { cur = null; if (want === name) want = null; } };   // 鳴り終わったら無音のまま
      } else { src.loop = true; src.loopStart = t.loopStart; src.loopEnd = t.loopEnd; }
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(volume(), ctx.currentTime + (TRACKS[name].fadeIn || FADE_IN));
      src.connect(gain); gain.connect(ctx.destination);
      const len = t.loopEnd - t.loopStart;
      let offset;
      if (TRACKS[name].once) { offset = 0; src.start(0, t.head); }
      else if (TRACKS[name].introSamples) { offset = t.head - t.loopStart; src.start(0, t.head); }   // 前奏から（offset は負：前奏の長さ）
      else { offset = len > 0 ? (resumeAt[name] || 0) % len : 0; src.start(0, t.loopStart + offset); }
      cur = { name, src, gain, ctx, startedAt: ctx.currentTime, offset, loopStart: t.loopStart, loopEnd: t.loopEnd };
      markHeard(name);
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
  // 先に読み込んでおく（勝利のファンファーレを、勝った瞬間に遅れずに鳴らすため）
  function preload(name) {
    const ctx = audio();
    if (!TRACKS[name] || !enabled() || !ctx || ctx.state !== 'running') return;
    load(name, ctx).catch(() => {});
  }
  // 戦闘の曲は相手で選ぶ（エリートは専用曲。ボスは5体それぞれの専用曲。表にないボスは通常戦闘と同じ）
  const BOSS_TRACK = { boss_loop_artisan: 'boss_loop', boss_collector: 'boss_collector', boss_storm_magus: 'boss_storm', boss_time_thief: 'boss_time', boss_mirror_lord: 'boss_mirror' };
  function battleTrack(params) {
    const edef = (params && params.enemyDef) || {};
    if (edef.id && BOSS_TRACK[edef.id]) return BOSS_TRACK[edef.id];
    if (edef.tier === 'elite') return 'elite';
    return 'battle';
  }
  function forScreen(screen, params) {
    // タイトル画面：ブラウザが許していれば読み込んだ時点から砂嵐を鳴らせるよう、音の出口を先に作っておく（許していなければ最初のタップで鳴り出す）
    if (screen === 'title' && ui.sfx && typeof ui.sfx.audio === 'function' && !ui.sfx.audio() && typeof ui.sfx.unlock === 'function' && enabled()) { try { ui.sfx.unlock(); } catch (e) { /* ignore */ } }
    if (screen === 'battle') setTimeout(() => { preload('victory'); preload('defeat'); }, 3000);
    if (screen === 'runend' && want === 'defeat') return;   // 敗北の曲は鳴り終わるまで切らない
    if (screen === 'battle') play(battleTrack(params));
    else if (Object.prototype.hasOwnProperty.call(SCREEN_TRACK, screen)) play(SCREEN_TRACK[screen]);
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

  ui.bgm = { play, preload, forScreen, catalog: () => CATALOG.slice(), heard, refresh, enabled, volume, current: () => (cur ? cur.name : null), state: () => (cur ? { name: cur.name, offset: cur.offset } : null), wanted: () => want, tracks: () => Object.keys(TRACKS) };
})(globalThis.G = globalThis.G || {});

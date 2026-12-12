'use strict';
// tests/loop_draw.test.js — loops that draw every pass (2026-11 fix): detected with the relaxed hash,
// run until just before the deck would run out.
(function (G) {
  const T = G.Test, test = T.test, eq = T.eq, ok = T.assert;
  const F = function (n) { return new Array(n).fill('basic_01'); };
  const id = function (n) { return G.Data.idByName(n); };
  // 2026-12b: 終わりなき頁は「墓地から使った魔法は山札の下へ」、永劫の書は「山札の上へ」になったので、
  // ループ検出そのものはテスト用の紋章（墓地から使える／手札に戻る、だけ）で見る
  const DB = G.CardDB;
  if (!DB.has('tl_pages')) DB.register({ id: 'tl_pages', name: 'テスト用・墓地から使える書', type: 'crest', cost: 0, effects: { grants: [{ key: 'gravePlayable', value: true }] } });
  if (!DB.has('tl_book')) DB.register({ id: 'tl_book', name: 'テスト用・手札に戻る書', type: 'crest', cost: 0, effects: { grants: [{ key: 'spellsReturnToHand', value: true }] } });
  async function playFromGrave(g, defId, times) {
    for (let i = 0; i < times; i++) {
      const pl = g.getPlayable(0).filter(function (x) { return x.from === 'grave' && x.defId === defId; });
      if (!pl.length) return i;
      await g.playCard(0, pl[0].uid, {});
    }
    return times;
  }

  test('墓地から使える書＋火種（墓地から0マナ・マナ+1・1枚引く）は3回目でループとして検出される', async function () {
    const g = await T.sandbox({ p0: { crests: ['tl_pages'], grave: [id('火種')], mana: 3, deck: F(10) }, p1: { deck: F(8) } });
    await playFromGrave(g, id('火種'), 2);
    ok(!g.loop.detected, 'not yet after 2 plays');
    await playFromGrave(g, id('火種'), 1);
    ok(g.loop.detected && g.loop.detected.relaxed, 'detected as a draw loop');
    eq(g.loop.detected.cycle.length, 1);
  });

  test('引くループは山札が尽きる手前で止まり、山札切れで負けない', async function () {
    const g = await T.sandbox({ p0: { crests: ['tl_pages'], grave: [id('火種')], mana: 3, deck: F(10) }, p1: { deck: F(8) } });
    await playFromGrave(g, id('火種'), 3);
    const r = await g.runLoop(0, 'inf');
    eq(r.reason, 'deck'); eq(g.players[0].deck.length, 0);
    eq(g.winner, null); ok(!g.players[0].deckedOut);
    eq(g.players[0].mana, 3 + 10, 'one mana per pass, 10 passes in all');
  });

  test('手札に戻る書＋火種（手札に戻る）も引くループとして検出される', async function () {
    const g = await T.sandbox({ p0: { crests: ['tl_book'], hand: [id('火種')], mana: 3, deck: F(10) }, p1: { deck: F(8) } });
    for (let i = 0; i < 3; i++) {
      const c = g.players[0].hand.find(function (x) { return x.defId === id('火種'); });
      await g.playCard(0, c.uid, {});
    }
    ok(g.loop.detected && g.loop.detected.relaxed);
  });

  test('ループでないもの：手札の火種3枚を順に使っても検出されない／引かないループは今まで通り', async function () {
    const g = await T.sandbox({ p0: { hand: [id('火種'), id('火種'), id('火種')], mana: 3, deck: F(10) }, p1: { deck: F(8) } });
    for (let i = 0; i < 3; i++) {
      const c = g.players[0].hand.find(function (x) { return x.defId === id('火種'); });
      await g.playCard(0, c.uid, {});
    }
    ok(!g.loop.detected, 'grave grows every play → not a loop');
    const g2 = await T.sandbox({ p0: { crests: ['tl_pages'], grave: [id('静電気')], mana: 3, deck: F(10) }, p1: { deck: F(8) } });
    await playFromGrave(g2, id('静電気'), 3);
    ok(g2.loop.detected && !g2.loop.detected.relaxed, 'a non-drawing loop stays a normal loop');
  });
})(globalThis.G = globalThis.G || {});

(function (G) {
  const T = G.Test, test = T.test, eq = T.eq, ok = T.assert;
  const F = function (n) { return new Array(n).fill('basic_01'); };
  test('2026-12b 終わりなき頁＋火種: the spell goes to the bottom of the deck, so it is no longer a loop', async function () {
    const g = await T.sandbox({ p0: { crests: ['cycle_25'], grave: ['accel_06'], mana: 3, deck: F(10) }, p1: { deck: F(8) } });
    const pl = g.getPlayable(0).filter(function (x) { return x.from === 'grave'; });
    eq(pl.length, 1);
    await g.playCard(0, pl[0].uid, {});
    eq(g.players[0].grave.length, 0); eq(g.players[0].deck[g.players[0].deck.length - 1].defId, 'accel_06');
    ok(!g.loop.detected);
  });
})(globalThis.G = globalThis.G || {});

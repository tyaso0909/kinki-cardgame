'use strict';
// tests/mulligan.test.js — マリガン（2026-12-11）
(function (G) {
  const T = G.Test, test = T.test, eq = T.eq, ok = T.assert;
  if (!G.CardDB.has('tm_a')) G.CardDB.register({ id: 'tm_a', name: 'テスト用A', type: 'spell', lineage: 'generic', role: 'fuel', rarity: 'common', cost: 1, text: '何もしない', effects: {} });
  if (!G.CardDB.has('tm_b')) G.CardDB.register({ id: 'tm_b', name: 'テスト用B', type: 'spell', lineage: 'generic', role: 'fuel', rarity: 'common', cost: 1, text: '何もしない', effects: {} });
  function game(chooser, opts) {
    const deck = ['tm_a', 'tm_a', 'tm_a', 'tm_a', 'tm_a'].concat(new Array(10).fill('tm_b'));
    return G.Engine.createGame({ seed: 3, players: [{ name: 'あなた', deck: deck, isAI: false, chooser: chooser }, { name: '敵', deck: new Array(15).fill('tm_b'), isAI: true }],
      options: Object.assign({ firstPlayer: 1, noShuffle: true, mulligan: true }, opts || {}) });
  }

  test('マリガン: the picked cards are replaced (drawn first), then shuffled back into the deck', async function () {
    let seen = null;
    let onlyMine = null;
    const g = game(function (spec, cands) { if (spec.mulligan) { seen = spec; onlyMine = cands.length === 5 && cands.every(function (c) { return c.owner === 0; }); return cands.slice(0, 2); } return G.Engine.defaultChooser(spec, cands); });
    await g.start();
    ok(seen && seen.upTo && seen.optional, 'asked once with upTo'); ok(onlyMine, 'only my own 5 cards are offered');
    const p = g.players[0];
    eq(p.hand.length, 5);
    eq(p.hand.filter(function (c) { return c.defId === 'tm_a'; }).length, 3, 'two of the five A cards were swapped for B cards');
    eq(p.deck.length, 10); eq(p.deck.filter(function (c) { return c.defId === 'tm_a'; }).length, 2, 'the returned cards are in the deck');
    eq(p.drawnThisTurn, 0);
  });

  test('マリガン: choosing nothing keeps the hand; AI and games without the option never mulligan', async function () {
    const g = game(function (spec, cands) { return spec.mulligan ? [] : G.Engine.defaultChooser(spec, cands); });
    await g.start();
    eq(g.players[0].hand.filter(function (c) { return c.defId === 'tm_a'; }).length, 5);
    let asked = false;
    const g2 = game(function (spec, cands) { if (spec.mulligan) asked = true; return G.Engine.defaultChooser(spec, cands); }, { mulligan: false });
    await g2.start();
    ok(!asked, 'no mulligan without the option');
  });
})(globalThis.G = globalThis.G || {});

'use strict';
// tests/mulligan.test.js — マリガン（2026-12-11）: するか・しないか。する場合は手札をすべて山札に戻してシャッフルし、同じ枚数を引き直す
(function (G) {
  const T = G.Test, test = T.test, eq = T.eq, ok = T.assert;
  if (!G.CardDB.has('tm_a')) G.CardDB.register({ id: 'tm_a', name: 'テスト用A', type: 'spell', lineage: 'generic', role: 'fuel', rarity: 'common', cost: 1, text: '何もしない', effects: {} });
  if (!G.CardDB.has('tm_b')) G.CardDB.register({ id: 'tm_b', name: 'テスト用B', type: 'spell', lineage: 'generic', role: 'fuel', rarity: 'common', cost: 1, text: '何もしない', effects: {} });
  function game(chooser, opts) {
    const deck = ['tm_a', 'tm_a', 'tm_a', 'tm_a', 'tm_a'].concat(new Array(10).fill('tm_b'));
    return G.Engine.createGame({ seed: 3, players: [{ name: 'あなた', deck: deck, isAI: false, chooser: chooser }, { name: '敵', deck: new Array(15).fill('tm_b'), isAI: true }],
      options: Object.assign({ firstPlayer: 1, noShuffle: true, mulligan: true }, opts || {}) });
  }

  test('マリガン「引き直す」: the whole hand goes back, the deck is shuffled, and the same number is drawn', async function () {
    let seen = null;
    const g = game(function (spec, cands) { if (spec.mulligan) { seen = cands.map(function (o) { return o.id; }).join(); return 'redraw'; } return G.Engine.defaultChooser(spec, cands); });
    await g.start();
    eq(seen, 'keep,redraw', 'a yes/no choice');
    const p = g.players[0];
    eq(p.hand.length, 5); eq(p.deck.length, 10); eq(p.hand.length + p.deck.length, 15);
    eq(p.deck.filter(function (c) { return c.defId === 'tm_a'; }).length + p.hand.filter(function (c) { return c.defId === 'tm_a'; }).length, 5);
    ok(g.log.some(function (l) { return /引き直した/.test(l.msg); }), 'logged');
    eq(p.drawnThisTurn, 0);
  });

  test('マリガン「このまま始める」 keeps the hand; the default/AI chooser keeps; no option → never asked', async function () {
    const g = game(function (spec, cands) { return spec.mulligan ? 'keep' : G.Engine.defaultChooser(spec, cands); });
    await g.start();
    eq(g.players[0].hand.filter(function (c) { return c.defId === 'tm_a'; }).length, 5);
    const g2 = game(null);
    await g2.start();
    eq(g2.players[0].hand.filter(function (c) { return c.defId === 'tm_a'; }).length, 5, 'the default chooser keeps');
    let asked = false;
    const g3 = game(function (spec, cands) { if (spec.mulligan) asked = true; return G.Engine.defaultChooser(spec, cands); }, { mulligan: false });
    await g3.start();
    ok(!asked, 'no mulligan without the option');
  });
})(globalThis.G = globalThis.G || {});

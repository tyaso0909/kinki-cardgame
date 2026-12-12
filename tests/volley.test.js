'use strict';
// tests/volley.test.js — attacksRemaining (used by the 一斉攻撃 preview) with 連撃 and 一瞬の永遠 (2026-11 QA fix).
(function (G) {
  const T = G.Test, test = T.test, eq = T.eq;
  const F = function (n) { return new Array(n).fill('basic_01'); };
  // 2026-12b: 一瞬の永遠は「時限3：追加ターン」になったので、「攻撃したあともう一度」はテスト用の魔法で見る
  if (!G.CardDB.has('tv_twice')) G.CardDB.register({ id: 'tv_twice', name: 'テスト用・もう一度攻撃', type: 'spell', cost: 0, effects: { onPlay: G.Fx.statusThisTurn('attackTwice', true) } });
  test('attacksRemaining: 通常1・連撃2・一瞬の永遠で+1（1回殴った後も1回残る）', async function () {
    const g = await T.sandbox({ p0: { board: ['doom_01', 'gen_31'], hand: ['tv_twice'], mana: 5, deck: F(5) }, p1: { life: 100, deck: F(5) } }); // 2026-12: 鏡像の騎士 lost 連撃 → 不可侵の巨神 (10/10 連撃)
    const [sk, kn] = g.players[0].board;
    [sk, kn].forEach(function (m) { m.summonedTurn = -5; m.attacksLeft = g.attacksPerTurn(m); });
    eq(g.attacksRemaining(sk), 1); eq(g.attacksRemaining(kn), 2);
    await g.playCard(0, g.players[0].hand[0].uid, {});
    eq(g.attacksRemaining(sk), 2); eq(g.attacksRemaining(kn), 3);
    await g.attack(0, sk.uid, 'face');
    eq(sk.attacksLeft, 1); eq(g.attacksRemaining(sk), 1, 'the extra attack is now in attacksLeft');
    await g.attack(0, sk.uid, 'face');
    eq(g.attacksRemaining(sk), 0);
    for (let i = 0; i < 3; i++) await g.attack(0, kn.uid, 'face');
    eq(g.players[1].life, 100 - 2 - 30);
  });
})(globalThis.G = globalThis.G || {});

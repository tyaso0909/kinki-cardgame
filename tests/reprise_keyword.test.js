'use strict';
// tests/reprise_keyword.test.js — キーワード「再演（X）」（2026-12-12）：魔法だけ。墓地から（X）を払って使い、その後は除外
(function (G) {
  const T = G.Test, test = T.test, eq = T.eq, ok = T.assert;
  const DB = G.CardDB, Fx = G.Fx;
  function reg(def) { if (!DB.has(def.id)) DB.register(def); return def; }
  reg({ id: 't_rp_vanilla', name: '再演テスト兵', type: 'monster', cost: 1, atk: 2, hp: 3, effects: {} });
  reg({ id: 't_rp_cost2', name: '再演テスト2', type: 'spell', cost: 1, reprise: 2, effects: { onPlay: Fx.draw(1) } });
  reg({ id: 't_rp_x', name: '再演テストX', type: 'spell', cost: 1, reprise: 'X', effects: { onPlay: function (ctx) { return ctx.damage('face', ctx.choices.x || 0); } } });

  test('再演はモンスター・紋章・フィールドには付けられない', function () {
    ['monster', 'crest', 'field'].forEach(function (type) {
      T.throws(function () {
        DB.register({ id: 't_rp_bad_' + type, name: '不正な再演', type: type, cost: 1, atk: 1, hp: 1, reprise: 0, effects: {} });
      }, /再演/);
    });
  });

  test('墓地から（2）を払って使い、使ったあとは除外される', async function () {
    const g = await T.sandbox({ p0: { grave: ['t_rp_cost2'], deck: ['t_rp_vanilla', 't_rp_vanilla'], mana: 3 } });
    const pl = g.getPlayable(0).filter(function (p) { return p.from === 'grave'; });
    eq(pl.length, 1); eq(pl[0].cost, 2);
    await g.playCard(0, pl[0].uid);
    eq(g.players[0].mana, 1, 'paid 2');
    eq(g.players[0].grave.length, 0);
    eq(g.players[0].exile.length, 1, 'exiled after use');
  });

  test('再演（X）は使うときに X を選ぶ（墓地からの場合）', async function () {
    const g = await T.sandbox({ p0: { grave: ['t_rp_x'], mana: 4 } });
    const pl = g.getPlayable(0).filter(function (p) { return p.from === 'grave'; });
    eq(pl.length, 1); ok(pl[0].needsX, 'needsX from grave');
    const life = g.players[1].life;
    await g.playCard(0, pl[0].uid, { choices: { x: 3 } });
    eq(g.players[0].mana, 1, 'paid X=3');
    eq(g.players[1].life, life - 3);
    eq(g.players[0].exile.length, 1);
  });

  test('手札から使うときは普通のコスト（Xは聞かない）', async function () {
    const g = await T.sandbox({ p0: { hand: ['t_rp_x'], mana: 4 } });
    const pl = g.getPlayable(0).filter(function (p) { return p.from === 'hand'; });
    eq(pl.length, 1); eq(pl[0].cost, 1); ok(!pl[0].needsX);
  });
})(globalThis.G);

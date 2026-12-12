'use strict';
// tests/adjust_2026_12.test.js — 工房「既存カードの調整」40件（2026-12）のうち、ほかのテストで見ていないものと、
// それに合わせて入れた仕組み（手札にある間のコスト低下・効果で得たマナ・曇った姿見の切り直し）。
(function (G) {
  const T = G.Test, test = T.test, eq = T.eq, ok = T.assert;
  const DB = G.CardDB;
  function byDef(arr, id) { return arr.find(function (c) { return c.defId === id; }); }
  const mon = function (g, i, id) { return byDef(g.monstersOf(i), id); };
  async function play(g, i, defId, choices) {
    const c = byDef(g.players[i].hand, defId);
    ok(c, 'card ' + defId + ' in hand');
    const r = await g.playCard(i, c.uid, { choices: choices || {} });
    ok(r.ok, 'play ' + defId + ' failed: ' + r.reason);
    return r;
  }
  if (!DB.has('ta_vanilla')) DB.register({ id: 'ta_vanilla', name: 'テスト用の兵士A', type: 'monster', lineage: 'generic', role: 'fuel', rarity: 'common', cost: 1, atk: 2, hp: 3, text: '2/3', effects: {} });
  if (!DB.has('ta_spell')) DB.register({ id: 'ta_spell', name: 'テスト用の呪文A', type: 'spell', lineage: 'generic', role: 'fuel', rarity: 'common', cost: 1, text: '何もしない', effects: {} });
  const filler = function (n, id) { return new Array(n).fill(id || 'ta_spell'); };

  test('原初の焔竜: cost −2 per own dragon; other dragons get rush and +3/+3', async function () {
    const g = await T.sandbox({ p0: { hand: ['accel_38'], board: ['accel_36', 'accel_36'], mana: 20, deck: filler(3) } });
    eq(g.costOf(0, byDef(g.players[0].hand, 'accel_38')), 9 - 4);
    await play(g, 0, 'accel_38');
    const d = mon(g, 0, 'accel_38'); eq(g.atkOf(d), 12); eq(g.hpOf(d), 12);
    g.players[0].board.filter(function (m) { return m.defId === 'accel_36'; }).forEach(function (m) {
      eq(g.atkOf(m), 1 + 3); ok(g.hasKeyword(m, 'rush'));
    });
  });

  test('大渦の古竜: 10/10 guard, cost −1 per 3 grave cards; returns grave dragons and deals their total cost', async function () {
    const g = await T.sandbox({ p0: { hand: ['cycle_33'], grave: ['accel_36', 'accel_36'].concat(filler(7)), mana: 20, deck: filler(3) }, p1: { deck: filler(3) } });
    eq(g.costOf(0, byDef(g.players[0].hand, 'cycle_33')), 9 - 3);
    await play(g, 0, 'cycle_33');
    ok(g.hasKeyword(mon(g, 0, 'cycle_33'), 'guard'));
    eq(g.players[0].hand.filter(function (c) { return c.defId === 'accel_36'; }).length, 2, 'both dragons back in hand');
    eq(g.players[1].life, 40 - 2, '1 + 1 (炎竜の幼体はコスト1) with no enemy monsters → the opponent');
  });

  test('千年の時竜 / 終わらぬ刻の巨人: cost −1 at each of my turn starts while in hand', async function () {
    const g = await T.sandbox({ p0: { hand: ['time_34', 'time_26'], deck: filler(6) }, p1: { deck: filler(6) } });
    const a = byDef(g.players[0].hand, 'time_34'), b = byDef(g.players[0].hand, 'time_26');
    const a0 = g.costOf(0, a), b0 = g.costOf(0, b);
    await g.endTurn(0); await g.endTurn(1);
    eq(g.costOf(0, a), a0 - 1); eq(g.costOf(0, b), b0 - 1);
    await g.endTurn(0); await g.endTurn(1);
    eq(g.costOf(0, a), a0 - 2);
    ok(DB.get('time_26').keywords.indexOf('double') >= 0 && DB.get('time_26').keywords.indexOf('lifesteal') >= 0, '巨人: 連撃・吸命');
  });

  test('溶岩の巨竜 (2026-12b): 加護・貫通; the opponent has 3 less mana next turn; 4 damage per mana gained by an effect', async function () {
    const g = await T.sandbox({ p0: { hand: ['accel_27', 'accel_06'], mana: 10, deck: filler(5) }, p1: { deck: filler(3), maxMana: 5 } });
    await play(g, 0, 'accel_27');
    const m = mon(g, 0, 'accel_27');
    ok(g.hasKeyword(m, 'ward') && g.hasKeyword(m, 'pierce') && !g.hasKeyword(m, 'rush'), '加護・貫通（速攻なし）');
    const life = g.players[1].life;
    await play(g, 0, 'accel_06'); // 火種: mana +1
    eq(g.players[1].life, life - 4);
  });

  test('深淵の大海蛇: 8/8 charge; draw to 7, 3 per card drawn; then hand costs −1; hand limit +3', async function () {
    const g = await T.sandbox({ p0: { hand: ['cycle_26'], mana: 10, deck: filler(10, 'ta_vanilla') }, p1: { deck: filler(3) } });
    await play(g, 0, 'cycle_26');
    eq(g.players[0].hand.length, 7); eq(g.players[1].life, 40 - 21);
    eq(g.costOf(0, g.players[0].hand[0]), 0, 'a 1-cost card now costs 0');
    ok(g.hasKeyword(mon(g, 0, 'cycle_26'), 'charge'));
  });

  test('写本の巨像: ward, +1 attack per draw (kept); at my turn end, attack ≥ 10 deals that much', async function () {
    const g = await T.sandbox({ p0: { board: ['cycle_27'], deck: filler(10) }, p1: { deck: filler(5) } });
    const col = mon(g, 0, 'cycle_27');
    ok(g.hasKeyword(col, 'ward'));
    const a0 = g.atkOf(col);
    await g.makeCtx(0, null).draw(2);
    eq(g.atkOf(col), a0 + 2);
    await g.endTurn(0);
    if (g.atkOf(col) >= 10) ok(g.players[1].life < 40); else eq(g.players[1].life, 40, 'under 10: nothing');
    g.makeCtx(0, null).buff(col, { atk: 10 });
    await g.endTurn(1); // my turn starts: draws 1 + 1 (the colossus) → +2 more
    const atk = g.atkOf(col);
    ok(atk >= 10);
    const life = g.players[1].life;
    await g.endTurn(0);
    eq(g.players[1].life, life - atk);
  });

  test('百鬼夜行の主: a phantom of every own monster, everyone +2/+2, and my phantoms stay', async function () {
    const g = await T.sandbox({ p0: { hand: ['copy_26'], board: ['ta_vanilla'], phantoms: ['ta_vanilla'], mana: 10, deck: filler(5) }, p1: { deck: filler(5) } });
    await play(g, 0, 'copy_26');
    const n = g.players[0].phantoms.length;
    ok(n >= 3, 'phantoms: ' + n);
    eq(g.atkOf(mon(g, 0, 'copy_26')), 7 + 2);
    eq(g.atkOf(g.players[0].board.find(function (m) { return m.defId === 'ta_vanilla'; })), 2 + 2);
    await g.endTurn(0);
    eq(g.players[0].phantoms.length, n, 'phantoms do not vanish at turn end');
  });

  test('マナの巨人: cost 5, guard + pierce, max mana +1 on summon; X = max mana', async function () {
    const g = await T.sandbox({ p0: { hand: ['gen_42'], mana: 8, maxMana: 8, deck: filler(3) } });
    eq(g.costOf(0, byDef(g.players[0].hand, 'gen_42')), 5);
    await play(g, 0, 'gen_42');
    eq(g.players[0].maxMana, 9);
    const m = mon(g, 0, 'gen_42'); eq(g.atkOf(m), 9); ok(g.hasKeyword(m, 'guard') && g.hasKeyword(m, 'pierce'));
  });

  test('スケルトンキング: cost 6, 8/8 charge + pierce, fills the board with skeleton 朧', async function () {
    const g = await T.sandbox({ p0: { hand: ['doom_42'], mana: 6, deck: filler(3) } });
    await play(g, 0, 'doom_42');
    const k = mon(g, 0, 'doom_42'); eq(g.atkOf(k), 8); ok(g.hasKeyword(k, 'pierce'));
    eq(g.players[0].board.length, G.Engine.Game.BOARD_MAX || 5, 'board filled');
  });

  test('墓より這い出る屍竜: discarded from hand → onto the board (10/8 rush) and an 朧 of it in hand', async function () {
    const g = await T.sandbox({ p0: { hand: ['doom_43', 'ta_spell'], deck: filler(5) } });
    await g.makeCtx(0, null).discard([byDef(g.players[0].hand, 'doom_43')]);
    const d = mon(g, 0, 'doom_43'); ok(d, 'on the board'); eq(g.atkOf(d), 10); ok(g.hasKeyword(d, 'rush'));
    const o = byDef(g.players[0].hand, 'doom_43'); ok(o && o.oboro, 'an 朧 in hand');
  });

  test('冥界の門番: 7/8 guard; on summon one other ally and one enemy die; +2/+2 and curse 2 per ally death', async function () {
    const g = await T.sandbox({ p0: { hand: ['doom_24'], board: ['ta_vanilla'], mana: 10, deck: filler(3) }, p1: { board: ['ta_vanilla'], deck: filler(3) } });
    await play(g, 0, 'doom_24');
    eq(g.players[1].board.length, 0); eq(g.players[0].board.length, 1);
    const k = mon(g, 0, 'doom_24'); eq(g.atkOf(k), 9); eq(g.hpOf(k), 10); eq(g.players[1].curse, 2);
    const g2 = await T.sandbox({ p0: { hand: ['doom_24'], mana: 10, deck: filler(3) }, p1: { board: ['ta_vanilla'], deck: filler(3) } });
    await play(g2, 0, 'doom_24');
    eq(g2.players[1].board.length, 1, 'no ally to offer → nothing happens');
  });

  test('禁忌の劫火竜: max mana + the cost of the two monsters it consumed', async function () {
    const g = await T.sandbox({ p0: { hand: ['accel_39'], board: ['accel_15', 'accel_03'], mana: 0, maxMana: 6, deck: filler(3) }, p1: { life: 200, deck: filler(3) } });
    const ab = g.getAbilities(0).find(function (a) { return a.defId === 'accel_39'; });
    ok(ab, '禁忌召喚 available');
    const r = await g.useAbility(0, ab.uid, []);
    ok(r.ok, 'taboo summon: ' + r.reason);
    eq(g.players[0].maxMana, 6 + 3 + 2); eq(g.players[0].mana, g.players[0].maxMana, 'refilled');
    eq(g.players[1].life, 200, '2026-12b: no damage on summon');
    await g.endTurn(0);
    ok(g.players[1].life < 200, 'mana gained this turn → damage at the end of my turn');
  });

  test('虚無の顎: cost 4, 5/3 (2026-12b); 書庫の小人 1/2 (2026-12b)', function () {
    const d = DB.get('gen_26'); eq(d.cost, 4); eq(d.atk, 5); eq(d.hp, 3);
    eq(DB.get('cycle_01').atk, 1); eq(DB.get('cycle_01').hp, 2); eq(DB.get('cycle_21').cost, 3);
  });

  test('曇った姿見: the first time either deck runs out, its grave is shuffled back in instead of losing', async function () {
    const g = G.Engine.createGame({ seed: 4, players: [{ deck: filler(6), relics: [] }, { deck: filler(12), relics: ['relic_fogged_mirror'], isAI: true }],
      options: { firstPlayer: 0, noShuffle: true } });
    await g.start();
    const p = g.players[0];
    ['ta_vanilla', 'ta_vanilla', 'ta_vanilla'].forEach(function (id) { g.addCard(0, id, 'grave'); });
    await g.makeCtx(0, null).draw(p.deck.length + 1);
    eq(g.winner, null, 'no deck-out');
    ok(p.flags.reshuffledOnEmpty, 'reshuffled once');
    eq(p.grave.length, 0);
  });
})(globalThis.G = globalThis.G || {});

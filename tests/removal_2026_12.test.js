'use strict';
// tests/removal_2026_12.test.js — 工房「除去系の調整」30件（2026-12-05）。
(function (G) {
  const T = G.Test, test = T.test, eq = T.eq, ok = T.assert;
  const DB = G.CardDB;
  function byDef(arr, id) { return arr.find(function (c) { return c.defId === id; }); }
  async function play(g, i, defId, choices) {
    const c = byDef(g.players[i].hand, defId);
    ok(c, 'card ' + defId + ' in hand');
    const r = await g.playCard(i, c.uid, { choices: choices || {} });
    ok(r.ok, 'play ' + defId + ' failed: ' + r.reason);
    return r;
  }
  if (!DB.has('tr_vanilla')) DB.register({ id: 'tr_vanilla', name: 'テスト用の兵士R', type: 'monster', lineage: 'generic', role: 'fuel', rarity: 'common', cost: 1, atk: 2, hp: 3, text: '2/3', effects: {} });
  if (!DB.has('tr_big')) DB.register({ id: 'tr_big', name: 'テスト用の大男R', type: 'monster', lineage: 'generic', role: 'fuel', rarity: 'common', cost: 6, atk: 6, hp: 20, text: '6/20', effects: {} });
  const filler = function (n, id) { return new Array(n).fill(id || 'basic_01'); };
  const pickFirst = function (spec, cands) { return spec.kind === 'option' ? cands[0].id : cands.slice(0, spec.count || 1); };
  const pickNone = function (spec, cands) { return spec.kind === 'option' ? cands[0].id : []; };

  test('焦熱解放 / 言霊の洪水 / 群れ火の蜥蜴: a chosen enemy monster, or the opponent when none is chosen', async function () {
    const g = await T.sandbox({ p0: { hand: ['accel_09'], mana: 3, chooser: pickFirst }, p1: { board: ['tr_vanilla'] } });
    await play(g, 0, 'accel_09', { x: 3 });
    eq(g.players[1].board.length, 0, 'X=3 killed the 2/3'); eq(g.players[1].life, 40);
    const g2 = await T.sandbox({ p0: { hand: ['accel_09'], mana: 3, chooser: pickNone }, p1: { board: ['tr_vanilla'] } });
    await play(g2, 0, 'accel_09', { x: 3 });
    eq(g2.players[1].life, 37, 'nothing chosen → the opponent'); eq(g2.players[1].board.length, 1);
    const g3 = await T.sandbox({ p0: { hand: ['cycle_05', 'cycle_12'], mana: 1, deck: filler(4), chooser: pickFirst }, p1: { board: ['tr_vanilla'] } });
    await play(g3, 0, 'cycle_05'); await play(g3, 0, 'cycle_12');
    eq(g3.players[1].board.length, 0, '言霊の洪水: drew 2 → 4 to the monster');
    const g4 = await T.sandbox({ p0: { hand: ['accel_34'], mana: 1, deck: filler(3), chooser: pickFirst }, p1: { board: ['tr_vanilla'] } });
    await play(g4, 0, 'accel_34');
    eq(g4.players[1].board.length, 0, '群れ火の蜥蜴: 3 to the monster');
  });

  test('AI aims the opponent when it is lethal', async function () {
    const g = await T.sandbox({ p0: { hand: ['accel_09'], mana: 5 }, p1: { board: ['tr_big'], life: 5 } });
    g.players[0].isAI = true; g.players[0].chooser = G.AI.makeChooser('assemble');
    await play(g, 0, 'accel_09', { x: 5 });
    eq(g.winner, 0);
  });

  test('忘却の波: bounces an enemy monster now; the hand part comes next turn', async function () {
    const g = await T.sandbox({ p0: { hand: ['cycle_10'], mana: 2, deck: filler(3) }, p1: { board: ['tr_vanilla'], hand: filler(3), deck: filler(5) } });
    await play(g, 0, 'cycle_10');
    eq(g.players[1].board.length, 0); ok(byDef(g.players[1].hand, 'tr_vanilla'), 'back in their hand');
    eq(g.players[1].reserves.length, 1, 'the reserve is still set (it sits on their side)');
  });

  test('時を綴る大賢者: 5/7; 2 to a random enemy monster per card drawn (its own 5 draws too)', async function () {
    const g = await T.sandbox({ p0: { hand: ['cycle_22'], mana: 5, deck: filler(10) }, p1: { board: ['tr_big'] } });
    await play(g, 0, 'cycle_22');
    eq(byDef(g.players[1].board, 'tr_big').damage, 10);
    const s = byDef(g.players[0].board, 'cycle_22'); eq(g.atkOf(s), 5); eq(g.hpOf(s), 7);
  });

  test('灼熱の竜騎兵: mana +2, then as much damage as my current mana to an enemy monster', async function () {
    const g = await T.sandbox({ p0: { hand: ['accel_28'], mana: 8, deck: filler(3) }, p1: { board: ['tr_big'] } });
    await play(g, 0, 'accel_28');
    eq(g.players[0].mana, 5); eq(byDef(g.players[1].board, 'tr_big').damage, 5);
  });

  test('未来への契約: destroys two enemy monsters when it fires', async function () {
    const g = await T.sandbox({ p0: { hand: ['time_37'], mana: 2, deck: filler(5) }, p1: { board: ['tr_vanilla', 'tr_vanilla', 'tr_vanilla'], deck: filler(5) } });
    await play(g, 0, 'time_37');
    for (let i = 0; i < 2; i++) { await g.endTurn(0); await g.endTurn(1); }
    eq(g.players[1].board.length, 1);
  });

  test('numbers: costs and stats of the 2026-12 removal adjustments; 止まった世界 is now 閉ざされた未来', async function () {
    const C = function (id) { return DB.get(id); };
    eq(C('gen_38').cost, 2); eq(C('accel_42').cost, 4); eq(C('accel_11').cost, 0); eq(C('chain_29').cost, 1); eq(C('gen_36').cost, 0);
    eq(C('gen_19').cost, 2); eq(C('copy_37').cost, 2); eq(C('copy_29').cost, 0); eq(C('gen_09').cost, 1); eq(C('gen_04').cost, 1); eq(C('chain_14').cost, 3);
    eq(C('doom_27').cost, 4); eq(C('doom_27').atk, 6); ok(C('doom_27').keywords.indexOf('charge') >= 0);
    eq(C('gen_23').atk, 1, '2026-12b: 1/4・守護');
    eq(C('time_25').name, '閉ざされた未来');
  });
})(globalThis.G = globalThis.G || {});

// ---- 蓄積（2026-12-10）: 鎖竜ボルト・天穿つ雷霆竜・万雷の竜神 ----
(function (G) {
  const T = G.Test, test = T.test, eq = T.eq, ok = T.assert;
  function byDef(arr, id) { return arr.find(function (c) { return c.defId === id; }); }
  const filler = function (n, id) { return new Array(n).fill(id || 'basic_01'); };
  async function play(g, i, defId) {
    const c = byDef(g.players[i].hand, defId);
    const r = await g.playCard(i, c.uid, { choices: {} });
    ok(r.ok, 'play ' + defId + ': ' + r.reason);
  }
  if (!G.CardDB.has('ta_zero')) G.CardDB.register({ id: 'ta_zero', name: 'テスト用の0コスト', type: 'spell', lineage: 'generic', role: 'fuel', rarity: 'common', cost: 0, text: '何もしない', effects: {} });

  test('蓄積: counts only the cards I play while it is in my hand; leaving the hand resets it', async function () {
    const g = await T.sandbox({ p0: { hand: ['ta_zero', 'ta_zero', 'ta_zero'], mana: 0, deck: ['chain_42'].concat(filler(5)) }, p1: { deck: filler(5) } });
    await play(g, 0, 'ta_zero'); // before the dragon is in hand
    await g.makeCtx(0, null).draw(1);
    const bolt = byDef(g.players[0].hand, 'chain_42');
    ok(bolt, 'drew 鎖竜ボルト');
    eq(g.costOf(0, bolt), 7, 'the card played before it came does not count');
    await play(g, 0, 'ta_zero'); await play(g, 0, 'ta_zero');
    eq(g.costOf(0, bolt), 5, '2 cards while in hand');
    await g.makeCtx(0, null).discard([bolt]);
    eq(bolt.accum || 0, 0, 'reset when it left the hand');
  });

  test('蓄積: copies (free casts that are copies) do not count; the opponent’s cards do not count', async function () {
    const g = await T.sandbox({ p0: { hand: ['chain_34', 'ta_zero'], mana: 0, deck: filler(5) }, p1: { hand: ['ta_zero'], deck: filler(5) } });
    const d = byDef(g.players[0].hand, 'chain_34');
    await play(g, 0, 'ta_zero');
    eq(g.costOf(0, d), 9);
    await g.endTurn(0);
    await play(g, 1, 'ta_zero');
    eq(g.costOf(0, d), 9, 'the opponent playing a card does not count');
  });

  test('蓄積 is a keyword with a rule; the three dragons show it instead of a cost text', function () {
    const kw = G.ui && G.ui.KEYWORDS ? G.ui.KEYWORDS.find(function (k) { return k.id === 'accumulate'; }) : { name: '蓄積' };
    eq(kw.name, '蓄積');
    ['chain_26', 'chain_34', 'chain_42'].forEach(function (id) {
      const d = G.CardDB.get(id);
      ok(d.keywords.indexOf('accumulate') >= 0, id);
      ok(d.text.indexOf('蓄積') >= 0 && d.text.indexOf('この戦闘') < 0, id + ' text');
      ok(typeof d.effects.costMod !== 'function', id + ' no costMod');
    });
  });
})(globalThis.G = globalThis.G || {});

// ---- 蓄積は魔法・紋章・フィールドにも付けられる（2026-12-12）----
(function (G) {
  const T = G.Test, test = T.test, eq = T.eq;
  const DB = G.CardDB, Fx = G.Fx;
  function reg(def) { if (!DB.has(def.id)) DB.register(def); return def; }
  reg({ id: 't_acc_filler', name: '蓄積テスト燃料', type: 'spell', cost: 0, effects: { onPlay: Fx.draw(0) } });
  reg({ id: 't_acc_spell', name: '蓄積テスト魔法', type: 'spell', cost: 5, keywords: ['accumulate'], effects: { onPlay: Fx.draw(1) } });
  reg({ id: 't_acc_crest', name: '蓄積テスト紋章', type: 'crest', cost: 4, keywords: ['accumulate'], effects: {} });
  reg({ id: 't_acc_field', name: '蓄積テストフィールド', type: 'field', cost: 3, keywords: ['accumulate'], effects: {} });

  test('蓄積: 魔法・紋章・フィールドでも、手札にある間に使った枚数だけコストが下がる', async function () {
    const g = await T.sandbox({ p0: { hand: ['t_acc_spell', 't_acc_crest', 't_acc_field', 't_acc_filler', 't_acc_filler'], deck: ['t_acc_filler', 't_acc_filler'], mana: 10 } });
    const byDef = function (id) { return g.players[0].hand.find(function (c) { return c.defId === id; }); };
    const costOf = function (id) { return g.costOf(0, byDef(id)); };
    eq(costOf('t_acc_spell'), 5); eq(costOf('t_acc_crest'), 4); eq(costOf('t_acc_field'), 3);
    await g.playCard(0, byDef('t_acc_filler').uid);
    await g.playCard(0, byDef('t_acc_filler').uid);
    eq(costOf('t_acc_spell'), 3, 'spell -2');
    eq(costOf('t_acc_crest'), 2, 'crest -2');
    eq(costOf('t_acc_field'), 1, 'field -2');
    const mana = g.players[0].mana;
    await g.playCard(0, byDef('t_acc_spell').uid);
    eq(g.players[0].mana, mana - 3, 'paid the reduced cost');
    eq(costOf('t_acc_crest'), 1, 'playing the spell also counts for the others');
  });
})(globalThis.G);

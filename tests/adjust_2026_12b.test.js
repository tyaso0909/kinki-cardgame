'use strict';
// tests/adjust_2026_12b.test.js — カード工房「案」の実装（2026-12-12、調整b）のうち、ほかのテストで見ていないものと、
// それに合わせて入れた仕組み（次のターンに使えるマナを減らす・ターン終了時に手札に戻る・常在オーラ・呪詛の増幅・
// 期限つきコスト増・破壊したモンスターを除外・破壊時の反動・除外したカード自身が戻る）。
(function (G) {
  const T = G.Test, test = T.test, eq = T.eq, ok = T.assert;
  const DB = G.CardDB;
  function byDef(arr, id) { return arr.find(function (c) { return c.defId === id; }); }
  const mon = function (g, i, id) { return byDef(g.monstersOf(i), id); };
  async function play(g, i, defId, choices) {
    const p = g.players[i];
    const c = byDef(p.hand, defId) || byDef(p.grave, defId);
    ok(c, 'card ' + defId + ' available');
    const r = await g.playCard(i, c.uid, { choices: choices || {} });
    ok(r.ok, 'play ' + defId + ' failed: ' + r.reason);
    return r;
  }
  if (!DB.has('tb2_vanilla')) DB.register({ id: 'tb2_vanilla', name: 'テスト用の兵士B2', type: 'monster', lineage: 'generic', role: 'fuel', rarity: 'common', cost: 1, atk: 2, hp: 3, text: '2/3', effects: {} });
  if (!DB.has('tb2_big')) DB.register({ id: 'tb2_big', name: 'テスト用の大兵B2', type: 'monster', lineage: 'generic', role: 'fuel', rarity: 'common', cost: 6, atk: 6, hp: 6, text: '6/6', effects: {} });
  if (!DB.has('tb2_spell')) DB.register({ id: 'tb2_spell', name: 'テスト用の呪文B2', type: 'spell', lineage: 'generic', role: 'fuel', rarity: 'common', cost: 1, text: '何もしない', effects: {} });
  const filler = function (n, id) { return new Array(n).fill(id || 'tb2_spell'); };

  // ---------------------------------------------------------------- 加速
  test('火喰い竜: the cost I paid comes off the opponent\'s mana at their next turn start (only that turn)', async function () {
    const g = await T.sandbox({ p0: { hand: ['accel_14'], mana: 7, deck: filler(5) }, p1: { maxMana: 9, deck: filler(5) } });
    await play(g, 0, 'accel_14');
    eq(g.players[1].flags.nextTurnManaDown, 7);
    await g.endTurn(0);
    eq(g.players[1].maxMana, 10); eq(g.players[1].mana, 3, '10 − 7');
    await g.endTurn(1); await g.endTurn(0);
    eq(g.players[1].mana, g.players[1].maxMana, 'next time it refills normally');
  });

  test('炎翼の伝令: 3/2; puts out a hand monster costing 10 or less, and that monster returns to hand at my turn end', async function () {
    const g = await T.sandbox({ p0: { hand: ['accel_15', 'tb2_big', 'accel_24'], mana: 3, deck: filler(5) }, p1: { deck: filler(5) } });
    await play(g, 0, 'accel_15');
    eq(g.atkOf(mon(g, 0, 'accel_15')), 3);
    const big = mon(g, 0, 'tb2_big') || mon(g, 0, 'accel_24');
    ok(big, 'a monster came out for free');
    await g.endTurn(0);
    ok(byDef(g.players[0].hand, big.defId), 'it went back to my hand at the end of my turn');
    ok(mon(g, 0, 'accel_15'), 'the 伝令 stays');
    const g2 = await T.sandbox({ p0: { hand: ['accel_15', 'tb2_big'], mana: 3, deck: filler(5) }, p1: { deck: filler(5) } });
    DB.register({ id: 'tb2_huge', name: 'テスト用の巨兵B2', type: 'monster', lineage: 'generic', role: 'fuel', rarity: 'common', cost: 11, atk: 9, hp: 9, text: '9/9', effects: {} });
    g2.addCard(0, 'tb2_huge', 'hand');
    g2.players[0].hand = g2.players[0].hand.filter(function (c) { return c.defId !== 'tb2_big'; });
    await play(g2, 0, 'accel_15');
    eq(g2.players[0].board.length, 1, 'cost 11 cannot be put out');
  });

  test('巡る不死鳥: returns to hand only when destroyed (bounce and exile behave normally)', async function () {
    const g = await T.sandbox({ p0: { hand: ['accel_23'], mana: 0, deck: filler(3) } });
    await play(g, 0, 'accel_23');
    await g.makeCtx(1, null).destroy(mon(g, 0, 'accel_23'));
    ok(byDef(g.players[0].hand, 'accel_23'), 'destroyed → hand');
    await play(g, 0, 'accel_23');
    await g.makeCtx(1, null).toGrave(mon(g, 0, 'accel_23'));
    ok(byDef(g.players[0].grave, 'accel_23'), 'sent to the grave without being destroyed → stays there');
  });

  test('原初の焔竜: while it is on the board, my other dragons have rush and +3/+3 (gone when it leaves)', async function () {
    const g = await T.sandbox({ p0: { board: ['accel_36'], hand: ['accel_38'], mana: 20, deck: filler(3) }, p1: { board: ['accel_36'] } });
    const pup = mon(g, 0, 'accel_36'), theirs = mon(g, 1, 'accel_36');
    await play(g, 0, 'accel_38');
    const prim = mon(g, 0, 'accel_38');
    eq(g.atkOf(pup), 1 + 3); eq(g.hpOf(pup), 2 + 3); ok(g.hasKeyword(pup, 'rush'));
    eq(g.atkOf(prim), 12, 'not itself'); eq(g.atkOf(theirs), 1, 'not the opponent\'s dragons');
    await g.makeCtx(1, null).destroy(prim);
    eq(g.atkOf(pup), 1); ok(!g.hasKeyword(pup, 'rush'), 'aura gone');
  });

  test('深紅のサムライ: 貫通・突進; on summon atk +X, then X damage', async function () {
    const g = await T.sandbox({ p0: { hand: ['accel_40'], mana: 4, deck: filler(3) }, p1: { deck: filler(3) } });
    await play(g, 0, 'accel_40', { x: 4 });
    const s = mon(g, 0, 'accel_40');
    eq(g.atkOf(s), 2 + 4); ok(g.hasKeyword(s, 'pierce') && g.hasKeyword(s, 'charge'));
    eq(g.players[1].life, 36);
  });

  // ---------------------------------------------------------------- 連鎖
  test('閃光の双刃: gains 連撃 this turn when the chain reaches 5', async function () {
    const g = await T.sandbox({ p0: { hand: ['chain_16', 'tb2_spell', 'tb2_spell'], mana: 10, chain: 2, deck: filler(3) }, p1: { deck: filler(3) } });
    await play(g, 0, 'chain_16');
    const b = mon(g, 0, 'chain_16');
    ok(!g.hasKeyword(b, 'double'));
    await play(g, 0, 'tb2_spell'); await play(g, 0, 'tb2_spell');
    ok(g.hasKeyword(b, 'double'), 'chain 5 → 連撃'); eq(b.attacksLeft, 2);
    await g.endTurn(0);
    ok(!g.hasKeyword(b, 'double'), 'only this turn');
  });

  test('雷撃の連打 / 見習いの火球: may hit an enemy monster instead of the opponent', async function () {
    const g = await T.sandbox({ p0: { hand: ['chain_07', 'basic_01'], mana: 5, chain: 2 }, p1: { board: [{ id: 'tb2_vanilla', hp: 9 }] } });
    const m = g.players[1].board[0];
    await play(g, 0, 'chain_07'); // default chooser picks the monster
    await play(g, 0, 'basic_01');
    eq(m.damage + (40 - g.players[1].life), 3 + 3, '3 (chain 3) + 3 split between the monster and the opponent');
  });

  // ---------------------------------------------------------------- 複製
  test('盗み見の鏡: copies a spell chosen from the opponent\'s grave', async function () {
    const g = await T.sandbox({ p0: { hand: ['copy_10'], mana: 1 }, p1: { grave: ['basic_01'] } });
    await play(g, 0, 'copy_10');
    eq(g.players[1].life, 37); eq(g.players[1].grave.length, 1, 'their grave untouched');
  });

  test('鏡界の女王: 不可侵; on summon a phantom of one of my monsters (never another queen), and that phantom fires its summon effect', async function () {
    const g = await T.sandbox({ p0: { hand: ['copy_21'], board: ['accel_02'], mana: 5 } });
    await play(g, 0, 'copy_21');
    ok(g.hasKeyword(mon(g, 0, 'copy_21'), 'untouchable'));
    eq(g.players[0].phantoms.length, 1); eq(g.players[0].phantoms[0].defId, 'accel_02');
    eq(g.players[0].mana, 2, 'the 小妖精 phantom fired +2');
    const g2 = await T.sandbox({ p0: { hand: ['copy_21'], mana: 5 } });
    await play(g2, 0, 'copy_21');
    eq(g2.players[0].phantoms.length, 0, 'only the queen → nothing');
  });

  test('写し取りの杯: cost 1; cannot be used while my max mana is higher', async function () {
    const g = await T.sandbox({ p0: { hand: ['copy_30'], mana: 5, maxMana: 6 }, p1: { maxMana: 5 } });
    eq(g.canPlayCard(0, byDef(g.players[0].hand, 'copy_30')).reason, 'canPlay');
    g.players[1].maxMana = 6;
    ok(g.canPlayCard(0, byDef(g.players[0].hand, 'copy_30')).ok, 'equal is fine');
    g.players[1].maxMana = 9;
    await play(g, 0, 'copy_30'); eq(g.players[0].maxMana, 9); eq(g.players[0].mana, 4);
  });

  // ---------------------------------------------------------------- 循環
  test('時を綴る大賢者: grave AND exiled cards go back into the deck', async function () {
    const g = await T.sandbox({ p0: { hand: ['cycle_22'], grave: filler(3), mana: 5, deck: [] } });
    g.addCard(0, 'tb2_vanilla', 'exile'); g.addCard(0, 'tb2_vanilla', 'exile');
    await play(g, 0, 'cycle_22');
    eq(g.players[0].exile.length, 0); eq(g.players[0].grave.length, 0);
    eq(g.players[0].hand.length + g.players[0].deck.length, 5);
  });

  test('循環する水流: choose 5 grave cards → deck (shuffled); draw 3, discard 2; 再演（0）', async function () {
    const g = await T.sandbox({ p0: { hand: ['cycle_35', 'tb2_vanilla'], grave: filler(6), mana: 1, deck: [] } });
    await play(g, 0, 'cycle_35');
    eq(g.players[0].deck.length, 5 - 3, '5 back, 3 drawn');
    eq(g.players[0].hand.length, 1 + 3 - 2, 'drew 3, discarded 2');
    eq(g.players[0].grave.length, 1 + 1 + 2, 'the one not chosen + 水流 + 2 discarded');
    eq(DB.get('cycle_35').reprise, 0);
    await play(g, 0, 'cycle_35'); // from the grave for 0
    ok(byDef(g.players[0].exile, 'cycle_35'), 'exiled after 再演');
  });

  // ---------------------------------------------------------------- 終焉
  test('禁忌の黄泉竜: curse 3 to the opponent whenever a monster on EITHER side is destroyed', async function () {
    const g = await T.sandbox({ p0: { board: ['doom_36', 'tb2_vanilla'] }, p1: { board: ['tb2_vanilla'] } });
    await g.makeCtx(1, null).destroy(mon(g, 0, 'tb2_vanilla'));
    eq(g.players[1].curse, 3, 'my own monster');
    await g.makeCtx(0, null).destroy(mon(g, 1, 'tb2_vanilla'));
    eq(g.players[1].curse, 6, 'their monster'); eq(g.players[0].curse, 0);
  });

  // ---------------------------------------------------------------- 汎用
  test('結界の僧兵: heals 3 at the end of my turn (not the opponent\'s)', async function () {
    const g = await T.sandbox({ p0: { board: ['gen_02'], life: 30, deck: filler(3) }, p1: { deck: filler(3) } });
    g.players[0].maxLife = 40;
    await g.endTurn(0); eq(g.players[0].life, 33);
    await g.endTurn(1); eq(g.players[0].life, 33);
  });

  test('魔封じの猫: cost 0; sees the hand and makes the opponent discard one spell', async function () {
    const g = await T.sandbox({ p0: { hand: ['gen_03'], mana: 0 }, p1: { hand: ['tb2_vanilla', 'tb2_spell'] } });
    await play(g, 0, 'gen_03');
    eq(g.players[1].hand.length, 1); eq(g.players[1].hand[0].defId, 'tb2_vanilla');
    ok(byDef(g.players[1].grave, 'tb2_spell'));
    const g2 = await T.sandbox({ p0: { hand: ['gen_03'], mana: 0 }, p1: { hand: ['tb2_vanilla'] } });
    await play(g2, 0, 'gen_03'); eq(g2.players[1].hand.length, 1, 'no spell → nothing');
  });

  test('草原: monsters with a printed cost of 3 or less get +1 atk on both sides', async function () {
    const g = await T.sandbox({ p0: { hand: ['gen_13'], board: ['tb2_vanilla', 'tb2_big'], mana: 1, deck: filler(3) }, p1: { board: ['tb2_vanilla'] } });
    eq(DB.get('gen_13').name, '草原');
    await play(g, 0, 'gen_13');
    eq(g.atkOf(mon(g, 0, 'tb2_vanilla')), 3); eq(g.atkOf(mon(g, 0, 'tb2_big')), 6, 'cost 6 → no');
    eq(g.atkOf(mon(g, 1, 'tb2_vanilla')), 3, 'the opponent too');
    eq(g.players[0].hand.length, 1, '展開時 draw');
  });

  test('虚無の顎: monsters it destroys are exiled instead of going to the grave', async function () {
    const g = await T.sandbox({ p0: { board: [{ id: 'gen_26', summonedTurn: -5 }] }, p1: { board: [{ id: 'tb2_vanilla', hp: 3 }] } });
    const jaw = mon(g, 0, 'gen_26');
    jaw.attacksLeft = 1;
    const r = await g.attack(0, jaw.uid, mon(g, 1, 'tb2_vanilla').uid);
    ok(r.ok, 'attack: ' + r.reason);
    eq(g.players[1].grave.length, 0); ok(byDef(g.players[1].exile, 'tb2_vanilla'), 'exiled');
  });

  // ---------------------------------------------------------------- 時間
  test('砂時計の番人: on death a 時限2 is placed; when it fires, a timed card (cost ≤5) from my hand is used for free', async function () {
    const g = await T.sandbox({ p0: { board: ['time_02'], hand: ['time_07', 'tb2_spell'], mana: 0, deck: filler(6) }, p1: { deck: filler(6) } });
    await g.makeCtx(1, null).destroy(mon(g, 0, 'time_02'));
    const tok = byDef(g.players[0].timed, 'time_tok02');
    ok(tok && tok.timedCount === 2);
    await g.endTurn(0); await g.endTurn(1);
    eq(byDef(g.players[0].timed, 'time_tok02').timedCount, 1);
    await g.endTurn(0); await g.endTurn(1);
    ok(!byDef(g.players[0].timed, 'time_tok02'), 'fired and gone (it never goes to the grave)');
    const bomb = byDef(g.players[0].timed, 'time_07');
    ok(bomb, '時限爆弾 was used for free from my hand'); eq(bomb.timedCount, 2);
    ok(!byDef(g.players[0].hand, 'time_07'));
  });

  test('時の王冠: no once-per-turn limit — an extra turn with 5+ cards gives another one', async function () {
    const g = await T.sandbox({ p0: { hand: filler(10, 'tb2_spell'), crests: ['time_21'], mana: 20, deck: filler(4) }, p1: { deck: filler(3) } });
    for (let i = 0; i < 5; i++) await play(g, 0, 'tb2_spell');
    await g.endTurn(0); eq(g.active, 0); eq(g.streak, 2);
    g.players[0].mana = 10;
    for (let i = 0; i < 5; i++) await play(g, 0, 'tb2_spell');
    await g.endTurn(0); eq(g.active, 0); eq(g.streak, 3);
    await g.endTurn(0); eq(g.active, 1);
  });

  test('時を巡る魔女: 3/3; on summon a spell from the top 3 to hand, the rest to the bottom', async function () {
    const g = await T.sandbox({ p0: { hand: ['time_22'], mana: 4, deck: ['tb2_vanilla', 'tb2_spell', 'tb2_vanilla', 'tb2_big', 'tb2_big'] } });
    await play(g, 0, 'time_22');
    eq(g.atkOf(mon(g, 0, 'time_22')), 3);
    ok(byDef(g.players[0].hand, 'tb2_spell'));
    eq(g.players[0].deck.map(function (c) { return c.defId; }).join(','), 'tb2_big,tb2_big,tb2_vanilla,tb2_vanilla');
  });

  test('時告げの鐘撞き: now a crest — 2 damage whenever my timed card fires', async function () {
    eq(DB.get('time_40').type, 'crest');
    const g = await T.sandbox({ p0: { crests: ['time_40'], hand: ['time_08'], mana: 0, deck: filler(6) }, p1: { deck: filler(6) } });
    await play(g, 0, 'time_08');
    for (let i = 0; i < 2; i++) { await g.endTurn(0); await g.endTurn(1); }
    eq(g.players[1].life, 38);
  });

  // ---------------------------------------------------------------- 敵専用
  test('影の掏摸: a spell in the opponent\'s hand costs +2 until the end of their next turn', async function () {
    const g = await T.sandbox({ p0: { hand: ['boss3_06'], mana: 1, deck: filler(4) }, p1: { hand: ['tb2_spell', 'tb2_vanilla'], deck: filler(4) } });
    await play(g, 0, 'boss3_06');
    const sp = byDef(g.players[1].hand, 'tb2_spell');
    eq(g.costOf(1, sp), 3);
    await g.endTurn(0);
    eq(g.costOf(1, sp), 3, 'still +2 during their turn');
    await g.endTurn(1);
    eq(g.costOf(1, sp), 1, 'gone after their turn');
  });

  test('もう一人の挑戦者: when destroyed, its owner takes damage equal to its attack', async function () {
    const g = await T.sandbox({ p0: { hand: ['boss5_04'], mana: 6, life: 50 }, p1: { board: ['tb2_big'] } });
    await play(g, 0, 'boss5_04');
    const copy = g.players[0].board[0];
    eq(g.atkOf(copy), 6);
    await g.makeCtx(1, null).destroy(copy);
    eq(g.players[0].life, 44);
    const g2 = await T.sandbox({ p0: { hand: ['boss5_04'], mana: 6, life: 50 } });
    await play(g2, 0, 'boss5_04'); // nothing to mirror: stays 1/1
    await g2.makeCtx(1, null).destroy(g2.players[0].board[0]);
    eq(g2.players[0].life, 49);
  });
})(globalThis.G = globalThis.G || {});

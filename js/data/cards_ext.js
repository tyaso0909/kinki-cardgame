(function (G) {
  'use strict';

  // ---------------------------------------------------------------
  // cards_ext.js — 2026-11 追加カード 53枚（企画書「追加モンスター」「バフ・デバフ」「最大マナ」「軽いコンボ用の切り札」）
  //   ids continue each lineage's numbering: accel_26.., cycle_26.., copy_26.., chain_26.., time_26..,
  //   doom_26.., gen_31..
  //   New keywords (engine): ward 加護 / untouchable 不可侵 / double 連撃 / pierce 貫通 / charge 突進.
  //   朧 (oboro): battle-only cards made by ctx.createOboro — never join the run deck.
  //   New statuses: handLimitDelta, monsterAtkDelta, atkPerHandCard, curseShrink; def.effects.dynamicStats.
  // ---------------------------------------------------------------
  const Fx = G.Fx;
  const DB = G.CardDB;

  function defOf(inst) { return DB.get(inst.defId); }
  function isDragon(inst) { return defOf(inst).tags.indexOf('dragon') >= 0; }
  function isMonsterCard(inst) { return defOf(inst).type === 'monster'; }
  function keyOf(inst) { return defOf(inst).key || null; }
  function allMonsters(ctx) { return ctx.monstersOf(0).concat(ctx.monstersOf(1)); }
  async function buffAll(ctx, list, b) { for (let i = 0; i < list.length; i++) if (ctx.game.isInPlay(list[i])) await ctx.buff(list[i], b); }
  // set a monster's stats outright (clears its buffs and damage)
  async function setStats(ctx, inst, atk, hp) {
    inst.buffs = []; inst.atk = atk; inst.hp = hp; inst.maxHp = hp; inst.damage = 0;
    ctx.emit('buff', { uid: inst.uid, atk: atk, hp: hp, set: true });
    if (ctx.game.hpOf(inst) <= 0 && ctx.game.isInPlay(inst)) await ctx.destroy(inst, { source: ctx.card });
  }
  const ALLY = { kind: 'monster', side: 'ally', count: 1, prompt: '自分のモンスターを選ぶ' };
  const ENEMY = { kind: 'monster', side: 'enemy', count: 1, prompt: '相手のモンスターを選ぶ' };
  const ANY = { kind: 'monster', side: 'any', count: 1, prompt: 'モンスターを選ぶ' };
  function target(ctx) { const t = ctx.targets[0]; return t && t.uid !== undefined && ctx.game.isInPlay(t) ? t : null; }

  DB.registerAll([
    // ================================================================ 追加モンスター（17）
    // ---- 加速
    { id: 'accel_26', name: '暁焔の竜王', type: 'monster', lineage: 'accel', role: 'engine', rarity: 'legend',
      // 2026-12 工房の調整: 7/7 → 10/8・貫通、最大マナ+2
      cost: 7, atk: 10, hp: 8, keywords: ['rush', 'pierce'], tags: ['dragon'],
      text: '10/8。速攻・貫通。召喚時、最大マナ+2し、その後マナを最大値まで回復する',
      flavor: '夜明けは毎朝やって来る。この竜は、それを待たない。',
      effects: { onSummon: async function (ctx) {
        ctx.gainMaxMana(2);
        const d = ctx.me.maxMana - ctx.me.mana;
        if (d > 0) await ctx.gainMana(d); else ctx.log('マナはもう最大値だ');
      } } },
    { id: 'accel_27', name: '溶岩の巨竜', type: 'monster', lineage: 'accel', role: 'engine', rarity: 'rare',
      // 2026-12 工房の調整: 8/6・貫通、竜を1枚探す、効果でマナを得るたび4ダメージ（ターン開始時のマナは含まない）
      // 2026-12 工房の調整b: 速攻→加護。召喚時の効果を「次のターン相手が使えるマナを3減らす」に
      cost: 6, atk: 8, hp: 6, keywords: ['ward', 'pierce'], tags: ['dragon'],
      text: '8/6。加護・貫通。召喚時、次のターン相手が使えるマナを3減らす。常在：効果でマナを1得るたび、相手に4ダメージ',
      effects: {
        onSummon: async function (ctx) { ctx.reduceNextTurnMana(ctx.opp, 3); },
        onManaGained: async function (ctx, ev) {
          if (ev.who !== ctx.card.owner || !(ev.amount > 0)) return;
          await ctx.damage(ctx.game.players[1 - ctx.card.owner], ev.amount * 4);
        }
      } },
    { id: 'accel_28', name: '灼熱の竜騎兵', type: 'monster', lineage: 'accel', role: 'finisher', rarity: 'rare',
      cost: 5, atk: 5, hp: 4, keywords: ['rush', 'pierce'], tags: ['finisher'],
      // 2026-12 除去の調整（工房）: マナ+2のあと、相手のモンスター1体に今のマナと同じダメージ
      text: '5/4。速攻・貫通。召喚時、マナ+2。その後、相手のモンスター1体に、今のマナと同じダメージを与える',
      effects: { onSummon: async function (ctx) {
        await ctx.gainMana(2);
        const g = ctx.game;
        const list = ctx.monstersOf(ctx.opp).filter(function (m) { return !g.isWardedFrom(m, ctx.me.idx); });
        if (!list.length || g.winner !== null) return;
        const n = ctx.me.mana;
        if (n <= 0) return;
        const picked = await ctx.pick({ kind: 'monster', side: 'enemy', count: 1, prompt: n + 'ダメージを与える相手のモンスターを選ぶ' });
        const t = picked[0] || list[0];
        if (t && g.isInPlay(t)) await ctx.damage(t, n);
      } } },
    // ---- 循環
    { id: 'cycle_26', name: '深淵の大海蛇', type: 'monster', lineage: 'cycle', role: 'engine', rarity: 'legend',
      // 2026-12 工房の調整: コスト8→7・突進、引いた枚数×3ダメージ、その後手札のコスト-1
      cost: 7, atk: 8, hp: 8, keywords: ['charge'],
      text: '8/8。突進。召喚時、手札7枚まで引き、引いた枚数×3ダメージを相手に。その後、手札のコスト-1。常在：手札上限+3',
      flavor: '深淵を覗く者は、たいてい本を落とす。',
      effects: {
        onSummon: async function (ctx) {
          const k = 7 - ctx.me.hand.length;
          const drawn = k > 0 ? await ctx.draw(k) : [];
          const n = (drawn && drawn.length) || 0;
          if (n > 0 && ctx.game.winner === null) await ctx.damage(ctx.opp, n * 3);
          ctx.me.hand.forEach(function (c) { c.costMod = (c.costMod || 0) - 1; });
          if (ctx.me.hand.length) ctx.log('手札' + ctx.me.hand.length + '枚のコスト-1');
        },
        grants: [{ key: 'handLimitDelta', value: 3 }]
      } },
    { id: 'cycle_27', name: '写本の巨像', type: 'monster', lineage: 'cycle', role: 'disrupt', rarity: 'rare',
      // 2026-12 工房の調整: 守護→加護、毎ターン引く枚数+1、攻撃力10以上でターン終了時にその分のダメージ
      cost: 6, atk: 4, hp: 8, keywords: ['ward'],
      text: '4/8。加護。常在：毎ターン引く枚数+1。引くたび攻撃力+1（永続）。ターン終了時、攻撃力10以上ならその分のダメージ',
      effects: {
        grants: [{ key: 'drawPerTurnDelta', value: 1 }],
        onDraw: async function (ctx) { if (ctx.game.isInPlay(ctx.card)) await ctx.buff(ctx.card, { atk: 1 }); },
        onTurnEnd: async function (ctx, ev) {
          if (ev.who !== ctx.card.owner || !ctx.game.isInPlay(ctx.card)) return;
          const a = ctx.game.atkOf(ctx.card);
          if (a >= 10) await ctx.damage(ctx.game.players[1 - ctx.card.owner], a);
        }
      } },
    // ---- 複製
    { id: 'copy_26', name: '百鬼夜行の主', type: 'monster', lineage: 'copy', role: 'fuel', rarity: 'legend',
      // 2026-12 工房の調整: 7/7、出したあと自分の場すべてに+2/+2、幻影が消えない
      cost: 7, atk: 7, hp: 7, tags: ['phantomMaker'],
      text: '7/7。召喚時、自分の場のモンスター（幻影を含む）それぞれの幻影を1体ずつ出し、全員に+2/+2。常在：自分の幻影はターン終了時に消えない',
      flavor: '行列の最後尾に並んでいたのは、行列そのものだった。',
      effects: {
        grants: [{ key: 'phantomsPersist', value: true }],
        onSummon: async function (ctx) {
          const list = ctx.monstersOf(ctx.me).slice();
          for (let i = 0; i < list.length; i++) {
            const made = await ctx.createPhantom(list[i], ctx.me, { count: 1 });
            if (!made.length) break;
          }
          const all = ctx.monstersOf(ctx.me).slice();
          for (let i = 0; i < all.length; i++) if (ctx.game.isInPlay(all[i])) await ctx.buff(all[i], { atk: 2, hp: 2 });
        }
      } },
    { id: 'copy_27', name: '鏡像の騎士', type: 'monster', lineage: 'copy', role: 'finisher', rarity: 'rare',
      // 2026-12 工房の調整: 連撃→守護
      cost: 4, atk: 4, hp: 4, keywords: ['guard'], tags: ['phantomMaker', 'finisher'], // 2026-12 工房の調整b: コスト5→4
      text: '4/4。守護。召喚時、このカードの幻影を1体出す',
      effects: { onSummon: Fx.phantomOfSelf(1) } },
    // ---- 連鎖
    { id: 'chain_26', name: '天穿つ雷霆竜', type: 'monster', lineage: 'chain', role: 'finisher', rarity: 'legend',
      // 2026-12 工房の調整: 12/12・貫通。2026-12-10: 軽減はキーワード「蓄積」（手札にある間に使った枚数）
      cost: 8, atk: 12, hp: 12, keywords: ['rush', 'double', 'pierce', 'accumulate'], tags: ['dragon', 'finisher'],
      text: '12/12。速攻・連撃・貫通・蓄積',
      flavor: '空に穴が開いた日は、雨が降らない。',
      effects: {} },
    { id: 'chain_27', name: '迅雷の獅子', type: 'monster', lineage: 'chain', role: 'finisher', rarity: 'rare',
      cost: 4, atk: 4, hp: 2, keywords: ['double', 'accumulate'], tags: ['finisher'], // 2026-12 工房の調整b: 速攻→連撃・蓄積
      text: '4/2。連撃・蓄積。常在：自分がカードを使うたび、ターン終了まで攻撃力+1',
      effects: { onCardPlayed: async function (ctx, ev) {
        if (ev.card === ctx.card || !ctx.game.isInPlay(ctx.card)) return;
        await ctx.buff(ctx.card, { atk: 1, until: 'endOfTurn' });
      } } },
    // ---- 時間
    { id: 'time_26', name: '終わらぬ刻の巨人', type: 'monster', lineage: 'time', role: 'finisher', rarity: 'legend',
      // 2026-12 工房の調整: 10/10・連撃・吸命、手札にある間は毎ターンコスト-1
      cost: 9, atk: 10, hp: 10, keywords: ['double', 'lifesteal'], tags: ['finisher'],
      text: '10/10。連撃・吸命。手札にある間、自分のターン開始時にコスト-1。召喚時、このターンのあとに追加ターンを1回得る',
      flavor: '巨人の一歩は、一日では終わらない。',
      effects: { handCostDownPerTurn: 1, onSummon: Fx.extraTurn() } },
    { id: 'time_27', name: '停滞の番人', type: 'monster', lineage: 'time', role: 'disrupt', rarity: 'rare',
      // 2026-12 工房の調整: 4/10、相手から一度に受ける40以上のダメージを20にする
      cost: 6, atk: 4, hp: 10, keywords: ['guard'], tags: ['disrupt'],
      text: '4/10。守護。常在：自分が相手から一度に受ける40以上のダメージは、20になる',
      effects: { modDamage: function (ctx, ev) {
        if (!ev.isPlayer || ev.who !== ctx.card.owner || ev.sourceOwner === ctx.card.owner) return;
        if (!ctx.game.isInPlay(ctx.card)) return;
        if (ev.amount >= 40) { ctx.log('停滞の番人が衝撃を受け止めた（' + ev.amount + '→20）'); return 20; }
      } } },
    // ---- 終焉
    { id: 'doom_26', name: '骸の黒竜', type: 'monster', lineage: 'doom', role: 'finisher', rarity: 'legend',
      // 2026-12 工房の調整: 9/7・速攻、手札を好きな枚数捨ててから、墓地のモンスター1体につき+2/+2と呪詛1（除外しない）
      // 2026-12 工房の調整b: 速攻→貫通・突進
      cost: 7, atk: 9, hp: 7, keywords: ['pierce', 'charge'], tags: ['dragon', 'finisher'],
      text: '9/7。貫通・突進。召喚時、手札を好きな枚数捨てる。その後、自分の墓地のモンスター1体につき+2/+2、相手に呪詛1',
      flavor: '骨は数えられるのを嫌う。だから全部まとめて来た。',
      effects: { onSummon: async function (ctx) {
        const hand = ctx.me.hand.slice();
        if (hand.length) {
          const picked = await ctx.pick({ kind: 'handCard', side: 'ally', count: hand.length, upTo: true,
            filter: function (c2, c) { return hand.indexOf(c) >= 0; }, prompt: '捨てるカードを選ぶ（墓地のモンスター1体につき+2/+2）' });
          if (picked.length) await ctx.discard(picked);
        }
        const n = ctx.me.grave.filter(isMonsterCard).length;
        if (!n) { ctx.log('墓地にモンスターがいない'); return; }
        if (ctx.game.isInPlay(ctx.card)) await ctx.buff(ctx.card, { atk: n * 2, hp: n * 2 });
        await ctx.addCurse(ctx.opp, n);
      } } },
    { id: 'doom_27', name: '終焉を告げる騎士', type: 'monster', lineage: 'doom', role: 'disrupt', rarity: 'rare',
      // 2026-12 除去の調整（工房）: コスト5→4、6/6、突進を追加
      cost: 4, atk: 6, hp: 6, keywords: ['ward', 'charge'], tags: ['disrupt'],
      text: '6/6。加護・突進。破壊時、相手のモンスター1体を破壊する',
      effects: { onDeath: async function (ctx) {
        const picked = await ctx.pick(Object.assign({}, ENEMY, { prompt: '破壊する相手のモンスターを選ぶ' }));
        if (picked[0]) await ctx.destroy(picked[0]); else ctx.log('破壊できる相手のモンスターがいない');
      } } },
    // ---- 汎用
    { id: 'gen_31', name: '不可侵の巨神', type: 'monster', lineage: 'generic', role: 'finisher', rarity: 'legend',
      // 2026-12 工房の調整: コスト8→7、10/10、守護・連撃を追加
      cost: 7, atk: 10, hp: 10, keywords: ['guard', 'ward', 'untouchable', 'double'], tags: ['finisher'],
      text: '10/10。守護・加護・不可侵・連撃',
      flavor: '誰も触れられない。誰も、触れようとしない。',
      effects: {} },
    { id: 'gen_32', name: '呪文喰らいの魔獣', type: 'monster', lineage: 'generic', role: 'disrupt', rarity: 'rare',
      cost: 5, atk: 4, hp: 6, keywords: ['ward', 'lifesteal'], tags: ['disrupt'], // 2026-12 工房の調整b: 吸命
      text: '4/6。加護・吸命。常在：相手が魔法を使うたび、攻撃力+2（ずっと残る）',
      effects: { scope: 'any', onSpellPlayed: async function (ctx, ev) {
        if (ev.who === ctx.card.owner || !ctx.game.isInPlay(ctx.card)) return;
        await ctx.game.makeCtx(ctx.card.owner, ctx.card).buff(ctx.card, { atk: 2 });
      } } },
    { id: 'gen_33', name: '終末の獣', type: 'monster', lineage: 'generic', role: 'finisher', rarity: 'taboo',
      // 2026-12 工房の調整: 15/15・速攻・連撃、相手の場・手札・墓地をすべて山札の下へ
      cost: 10, atk: 15, hp: 15, keywords: ['rush', 'double'], tags: ['finisher'],
      text: '15/15。速攻・連撃。召喚時、相手の場・手札・墓地にあるカードをすべて山札の一番下に戻す（幻影は消える）',
      flavor: '終わりは、いつも一頭でやって来る。',
      effects: { onSummon: async function (ctx) {
        const o = ctx.opp;
        const onBoard = o.board.concat(o.phantoms);
        for (let i = 0; i < onBoard.length && ctx.game.winner === null; i++) if (ctx.game.isInPlay(onBoard[i])) await ctx.bounceToDeckBottom(onBoard[i]);
        const rest = o.hand.concat(o.grave);
        if (rest.length) ctx.putOnBottom(rest, o);
        ctx.log(o.name + 'の場・手札・墓地のカードが山札の下に沈んだ（' + (onBoard.length + rest.length) + '枚）');
      } } },

    // ================================================================ バフ（9）
    { id: 'gen_34', name: '戦の雄叫び', type: 'spell', lineage: 'generic', role: 'finisher', rarity: 'common',
      cost: 1, text: '自分のモンスター1体に+3/+3', targets: ALLY,
      effects: { onPlay: async function (ctx) { const t = target(ctx); if (t) await ctx.buff(t, { atk: 3, hp: 3 }); } } },
    { id: 'gen_35', name: '鼓舞の角笛', type: 'spell', lineage: 'generic', role: 'finisher', rarity: 'common',
      cost: 'X', text: '自分のモンスターすべて（幻影を含む）に+X/+X', // 2026-12 工房の調整b: コスト2・+1/+1 → コストX・+X/+X
      effects: { onPlay: function (ctx) { const x = ctx.choices.x || 0; if (x <= 0) { ctx.log('X=0：何も起きない'); return; } return buffAll(ctx, ctx.monstersOf(ctx.me).slice(), { atk: x, hp: x }); } } },
    { id: 'accel_29', name: '竜血の儀', type: 'spell', lineage: 'accel', role: 'finisher', rarity: 'rare',
      cost: 'X', text: '自分のモンスター1体に+X/+X', targets: ALLY,
      effects: { onPlay: async function (ctx) {
        const t = target(ctx), x = ctx.choices.x || 0;
        if (t && x > 0) await ctx.buff(t, { atk: x, hp: x });
      } } },
    { id: 'chain_28', name: '雷纏い', type: 'spell', lineage: 'chain', role: 'finisher', rarity: 'common',
      cost: 0, text: 'このターン、自分のモンスター1体の攻撃力+連鎖数', targets: ALLY,
      effects: { onPlay: async function (ctx) {
        const t = target(ctx), n = ctx.chainOf(ctx.me);
        if (t && n > 0) await ctx.buff(t, { atk: n, until: 'endOfTurn' });
      } } },
    { id: 'copy_28', name: '鏡の軍旗', type: 'crest', lineage: 'copy', role: 'engine', rarity: 'rare',
      cost: 2, text: '常在：自分の幻影は+2/+2',
      effects: { grants: [{ key: 'phantomAtkBonus', value: 2 }, { key: 'phantomHpBonus', value: 2 }] } },
    { id: 'cycle_28', name: '知識は力', type: 'crest', lineage: 'cycle', role: 'finisher', rarity: 'rare',
      cost: 3, text: '常在：自分の手札1枚につき、自分のモンスターの攻撃力+1',
      flavor: '本は重い。投げればなおさら。',
      effects: { grants: [{ key: 'atkPerHandCard', value: 1 }] } },
    { id: 'time_28', name: '時の加護', type: 'spell', lineage: 'time', role: 'finisher', rarity: 'common',
      cost: 2, timed: 3, text: '時限3：自分のモンスターすべてに+3/+3', // 2026-12 工房の調整b: 時限2→3
      effects: { onTimed: function (ctx) { return buffAll(ctx, ctx.monstersOf(ctx.me).slice(), { atk: 3, hp: 3 }); } } },
    { id: 'doom_30', name: '死者の力', type: 'spell', lineage: 'doom', role: 'finisher', rarity: 'rare',
      // 2026-12 工房の調整b: 1体→自分のモンスターすべて、墓地のモンスター1体につき+2/+1、吸命を与える
      cost: 2, text: '自分のモンスターすべてに、自分の墓地のモンスター1体につき+2/+1と「吸命」を与える',
      effects: { onPlay: async function (ctx) {
        const n = ctx.me.grave.filter(isMonsterCard).length;
        const list = ctx.monstersOf(ctx.me).slice();
        if (!list.length) { ctx.log('自分の場にモンスターがいない'); return; }
        for (let i = 0; i < list.length; i++) {
          if (!ctx.game.isInPlay(list[i])) continue;
          ctx.addKeyword(list[i], 'lifesteal');
          if (n > 0) await ctx.buff(list[i], { atk: n * 2, hp: n });
        }
        ctx.log('自分のモンスターすべてに+' + (n * 2) + '/+' + n + 'と吸命');
      } } },
    { id: 'gen_40', name: '巨人化の秘薬', type: 'spell', lineage: 'generic', role: 'finisher', rarity: 'legend',
      cost: 4, text: '自分のモンスター1体の攻撃力と体力を2倍にする', targets: ALLY,
      flavor: '用法：一滴。用量：守った者はいない。',
      effects: { onPlay: async function (ctx) {
        const t = target(ctx);
        if (t) await ctx.buff(t, { atk: ctx.atkOf(t), hp: ctx.game.maxHpOf(t) });
      } } },

    // ================================================================ デバフ（8）
    { id: 'gen_36', name: '脱力の呪い', type: 'spell', lineage: 'generic', role: 'disrupt', rarity: 'common',
      cost: 0, text: '相手のモンスター1体に-2/-2', targets: ENEMY, tags: ['disrupt'], // 2026-12 除去の調整（工房）: コスト1→0
      effects: { onPlay: async function (ctx) { const t = target(ctx); if (t) await ctx.buff(t, { atk: -2, hp: -2 }); } } },
    { id: 'gen_37', name: '衰弱の霧', type: 'spell', lineage: 'generic', role: 'disrupt', rarity: 'rare',
      cost: 3, text: '相手のモンスターすべてに-3/-3', tags: ['disrupt'], // 2026-12 除去の調整（工房）: -1/-1 → -3/-3
      effects: { onPlay: function (ctx) { return buffAll(ctx, ctx.monstersOf(ctx.opp).slice(), { atk: -3, hp: -3 }); } } },
    { id: 'gen_38', name: '縮小の呪文', type: 'spell', lineage: 'generic', role: 'disrupt', rarity: 'rare',
      cost: 2, text: '相手のモンスター1体の攻撃力と体力を1にする', targets: ENEMY, tags: ['disrupt'], // 2026-12 除去の調整（工房）: コスト3→2
      effects: { onPlay: async function (ctx) { const t = target(ctx); if (t) await setStats(ctx, t, 1, 1); } } },
    { id: 'time_29', name: '刻の剥落', type: 'spell', lineage: 'time', role: 'disrupt', rarity: 'rare',
      cost: 2, text: '相手のモンスター1体のバフをすべて消し、さらに-2/-2', targets: ENEMY, tags: ['disrupt'],
      effects: { onPlay: async function (ctx) {
        const t = target(ctx);
        if (!t) return;
        t.buffs = [];
        await ctx.buff(t, { atk: -2, hp: -2 });
      } } },
    { id: 'chain_29', name: '帯電の網', type: 'crest', lineage: 'chain', role: 'disrupt', rarity: 'rare',
      cost: 1, text: '常在：自分がカードを使うたび、相手のモンスターすべての攻撃力-1（ターン終了まで）', tags: ['disrupt'], // 2026-12 除去の調整（工房）: コスト3→1
      effects: { onCardPlayed: function (ctx) { return buffAll(ctx, ctx.monstersOf(ctx.opp).slice(), { atk: -1, until: 'endOfTurn' }); } } },
    { id: 'doom_29', name: '呪詛の重み', type: 'crest', lineage: 'doom', role: 'disrupt', rarity: 'rare',
      cost: 3, text: '常在：相手のモンスターは、相手に置かれた呪詛3つにつき-1/-1', tags: ['disrupt'], // 2026-12 除去の調整（工房）: 5つ→3つ
      effects: { grants: [{ key: 'curseShrink', value: 1, side: 'enemy' }] } },
    { id: 'copy_29', name: '入れ替えの鏡', type: 'spell', lineage: 'copy', role: 'disrupt', rarity: 'common',
      cost: 0, text: 'モンスター1体の攻撃力と体力を入れ替える', targets: ANY, tags: ['disrupt'], // 2026-12 除去の調整（工房）: コスト1→0
      effects: { onPlay: async function (ctx) {
        const t = target(ctx);
        if (!t) return;
        const a = ctx.atkOf(t), hp = ctx.hpOf(t);
        await setStats(ctx, t, hp, a);
        ctx.log(ctx.nameOf(t) + 'は' + hp + '/' + a + 'になった');
      } } },
    { id: 'gen_39', name: '重力の谷', type: 'field', lineage: 'generic', role: 'disrupt', rarity: 'rare',
      // 2026-12 除去の調整（工房）: 常に-2 → 攻撃するとき、そのターンの終わりまで-2
      cost: 3, text: 'お互いのモンスターは、攻撃するとき、そのターンの終わりまで攻撃力-2（0より下がらない）', tags: ['disrupt'],
      effects: { grants: [{ key: 'attackAtkPenalty', value: 2, side: 'any' }] } },

    // ================================================================ 最大マナ（11）
    { id: 'accel_30', name: '魔力の種', type: 'spell', lineage: 'accel', role: 'fuel', rarity: 'common',
      cost: 1, text: '最大マナ+1', // 2026-12 工房の調整b: コスト2→1
      effects: { onPlay: Fx.gainMaxMana(1) } },
    { id: 'accel_31', name: '炉心の見習い', type: 'monster', lineage: 'accel', role: 'fuel', rarity: 'common',
      cost: 2, atk: 2, hp: 2, text: '2/2。召喚時、最大マナ+1', // 2026-12 工房の調整b: コスト3→2
      effects: { onSummon: Fx.gainMaxMana(1) } },
    { id: 'accel_32', name: '竜脈の紋章', type: 'crest', lineage: 'accel', role: 'engine', rarity: 'rare',
      cost: 3, text: '自分のターン開始時、最大マナがさらに+1', // 2026-12 工房の調整b: コスト4→3
      effects: { grants: [{ key: 'maxManaGainDelta', value: 1 }] } },
    { id: 'accel_33', name: '天井知らず', type: 'spell', lineage: 'accel', role: 'engine', rarity: 'legend',
      cost: 5, text: '最大マナを2倍にする',
      flavor: '上限は、誰かが書き忘れた。',
      effects: { onPlay: function (ctx) { return ctx.gainMaxMana(ctx.me.maxMana); } } },
    { id: 'cycle_29', name: '知識の器', type: 'spell', lineage: 'cycle', role: 'fuel', rarity: 'rare',
      cost: 1, reprise: 1, text: '手札を好きな枚数捨て、1枚につきマナを1回復する。再演（1）', // 2026-12 工房の調整b: 最大マナ+1→マナ回復、再演（1）
      effects: { onPlay: async function (ctx) {
        const hand = ctx.me.hand.filter(function (c) { return c !== ctx.card; });
        if (!hand.length) { ctx.log('捨てる手札がない'); return; }
        const picked = await ctx.pick({ kind: 'handCard', side: 'ally', count: hand.length, upTo: true, filter: function (c2, c) { return hand.indexOf(c) >= 0; }, prompt: '捨てる手札を選ぶ（1枚につきマナ+1）' });
        if (!picked.length) { ctx.log('何も捨てなかった'); return; }
        await ctx.discard(picked);
        await ctx.gainMana(picked.length);
      } } },
    { id: 'time_30', name: '未来の器', type: 'spell', lineage: 'time', role: 'fuel', rarity: 'common',
      cost: 2, timed: 3, text: '時限3：マナ+2。カードを1枚引く', // 2026-12 工房の調整b: コスト1→2、時限2→3、最大マナ+3 → マナ+2と1枚引く
      effects: { onTimed: Fx.seq(Fx.gainMana(2), Fx.draw(1)) } },
    { id: 'chain_30', name: '雷の器', type: 'spell', lineage: 'chain', role: 'fuel', rarity: 'rare',
      // 2026-12 工房の調整b: 作り直し。コスト4、連鎖数1につき「1枚引く」「マナ1回復」「相手に1ダメージ」のどれかをランダムに
      cost: 4, text: '連鎖数1につき「1枚ドロー」「1マナ回復」「相手に1ダメージ」をランダムに行う',
      effects: { onPlay: async function (ctx) {
        const n = ctx.chainOf(ctx.me);
        const done = [0, 0, 0];
        for (let i = 0; i < n && ctx.game.winner === null; i++) {
          const r = ctx.rng.int(3);
          done[r]++;
          if (r === 0) await ctx.draw(1); else if (r === 1) await ctx.gainMana(1); else await ctx.damage(ctx.opp, 1);
        }
        ctx.log('雷の器：' + done[0] + '枚引き、マナ+' + done[1] + '、' + done[2] + 'ダメージ');
      } } },
    { id: 'doom_31', name: '命の器', type: 'spell', lineage: 'doom', role: 'fuel', rarity: 'common',
      cost: 0, text: 'ライフを3失い、最大マナ+1', // 2026-12 工房の調整b: コスト1→0、ライフ5→3、最大マナ+2→+1
      effects: { onPlay: async function (ctx) { await ctx.loseLife(ctx.me, 3); if (ctx.game.winner === null) ctx.gainMaxMana(1); } } },
    { id: 'copy_30', name: '写し取りの杯', type: 'spell', lineage: 'copy', role: 'fuel', rarity: 'rare',
      // 2026-12 工房の調整b: コスト2→1。自分の最大マナの方が多いときは使えない（工房のメモ）
      cost: 1, text: '最大マナを相手の最大マナと同じにする。自分の最大マナの方が多いときは使えない',
      effects: { canPlay: function (ctx) { return ctx.me.maxMana <= ctx.opp.maxMana; }, onPlay: function (ctx) {
        const d = ctx.opp.maxMana - ctx.me.maxMana;
        if (d > 0) ctx.gainMaxMana(d); else ctx.log('相手の最大マナの方が多くない');
      } } },
    { id: 'gen_41', name: '魔脈断ち', type: 'spell', lineage: 'generic', role: 'disrupt', rarity: 'rare',
      cost: 1, text: '相手の最大マナ-2', tags: ['disrupt'], // 2026-12 工房の調整b: コスト4→1
      effects: { onPlay: function (ctx) { ctx.gainMaxMana(-2, ctx.opp); } } },
    { id: 'gen_42', name: 'マナの巨人', type: 'monster', lineage: 'generic', role: 'finisher', rarity: 'rare',
      // 2026-12 工房の調整: コスト6→5、守護・貫通、召喚時に最大マナ+1
      cost: 5, atk: 0, hp: 0, xStats: true, keywords: ['guard', 'pierce'], tags: ['finisher'],
      text: 'X/X。守護・貫通。Xは自分の最大マナ。召喚時、最大マナ+1',
      effects: { onSummon: function (ctx) { ctx.gainMaxMana(1); }, dynamicStats: function (game, inst) {
        const p = game.players[inst.owner];
        const x = p ? p.maxMana : 0;
        return { atk: x, hp: x };
      } } },

    // ================================================================ 軽いコンボ用の切り札（8）— 突進・朧
    { id: 'accel_34', name: '群れ火の蜥蜴', type: 'monster', lineage: 'accel', role: 'finisher', rarity: 'rare',
      cost: 1, atk: 1, hp: 1, keywords: ['charge'], tags: ['finisher', 'loopPart'],
      text: '1/1。突進。召喚時、同名の朧カードを1枚山札に加え、相手のモンスター1体か相手に3ダメージを与える', // 2026-12 除去の調整（工房）: モンスターにも撃てる
      flavor: '一匹見たら、山札に三十匹いると思え。',
      effects: { onSummon: async function (ctx) {
        await ctx.createOboro('accel_34', ctx.me, 'deck');
        await Fx.dmgMonsterOrFace(3)(ctx);
      } } },
    { id: 'accel_35', name: '火種の子竜', type: 'monster', lineage: 'accel', role: 'fuel', rarity: 'rare',
      cost: 0, atk: 1, hp: 1, tags: ['dragon', 'loopPart'],
      text: '1/1。このカードのコスト分、攻撃と体力が上がる。召喚時、マナ+1。コストが1多い同名の朧カードを手札に加える',
      effects: {
        // +X/+X where X = this card's own cost (printed 0 + its cost modifier; the 朧 copies cost 1, 2, 3...)
        dynamicStats: function (game, inst) {
          const x = Math.max(0, 0 + (inst.costMod || 0));
          return { atk: x, hp: x };
        },
        onSummon: async function (ctx) {
          await ctx.gainMana(1);
          await ctx.createOboro('accel_35', ctx.me, 'hand', { costMod: (ctx.card.costMod || 0) + 1 });
        } } },
    { id: 'cycle_30', name: '写本喰いの紙魚', type: 'monster', lineage: 'cycle', role: 'fuel', rarity: 'rare',
      cost: 1, atk: 1, hp: 1, keywords: ['charge'], tags: ['loopPart'], // 2026-12 工房の調整b: 突進
      text: '1/1。突進。召喚時、同名の朧カードを山札の一番上に置き、カードを1枚引く',
      effects: { onSummon: async function (ctx) {
        await ctx.createOboro('cycle_30', ctx.me, 'deckTop');
        await ctx.draw(1);
      } } },
    { id: 'chain_31', name: '雷の申し子', type: 'monster', lineage: 'chain', role: 'finisher', rarity: 'rare',
      cost: 1, atk: 1, hp: 1, keywords: ['charge'], tags: ['finisher'],
      text: '1/1。突進。召喚時、連鎖数+2。連鎖数が10以上なら、相手に連鎖数と同じダメージを与える',
      effects: { onSummon: async function (ctx) {
        await ctx.addChain(2);
        const n = ctx.chainOf(ctx.me);
        if (n >= 10) await ctx.damage(ctx.opp, n);
      } } },
    { id: 'copy_31', name: '鏡の雛', type: 'monster', lineage: 'copy', role: 'finisher', rarity: 'rare',
      cost: 1, atk: 1, hp: 1, tags: ['phantomMaker', 'finisher', 'loopPart'],
      text: '1/1。召喚時、このカードの幻影を2体出す。常在：自分の幻影が出るたび、相手に1ダメージを与える',
      flavor: '鏡の前で鳴くと、鏡の向こうの雛も鳴く。その向こうの雛も。',
      effects: { onSummon: Fx.phantomOfSelf(2), onPhantomCreated: Fx.dmgOpp(1) } },
    { id: 'time_31', name: '砂粒の妖精', type: 'monster', lineage: 'time', role: 'finisher', rarity: 'rare',
      cost: 1, atk: 2, hp: 1, tags: ['finisher'], // 2026-12 工房の調整b: 攻撃1→2
      text: '2/1。召喚時、自分の時限カードすべてのカウント-1。これで発動した時限カード1枚につき、相手に2ダメージを与える',
      effects: { onSummon: async function (ctx) {
        const list = ctx.me.timed.slice();
        if (!list.length) { ctx.log('時限カードがない'); return; }
        await ctx.adjustTimed(list, -1, ctx.me);
        const fired = list.filter(function (c) { return c.zone !== 'timed'; }).length;
        if (fired && ctx.game.winner === null) await ctx.damage(ctx.opp, fired * 2);
      } } },
    { id: 'doom_32', name: '骨鳴らし', type: 'monster', lineage: 'doom', role: 'fuel', rarity: 'rare',
      cost: 1, atk: 1, hp: 1, keywords: ['charge'], tags: ['loopPart'],
      text: '1/1。突進。破壊時、同名の朧カードを2枚山札に加え、相手に呪詛2',
      flavor: 'カラカラと鳴るたびに、数が増えている気がする。',
      effects: { onDeath: async function (ctx) {
        await ctx.createOboro('doom_32', ctx.me, 'deck');
        await ctx.createOboro('doom_32', ctx.me, 'deck');
        await ctx.addCurse(ctx.opp, 2);
      } } },
    { id: 'gen_43', name: '小鬼の爆弾魔', type: 'monster', lineage: 'generic', role: 'disrupt', rarity: 'rare',
      cost: 2, atk: 2, hp: 1, keywords: ['charge'], tags: ['disrupt'],
      text: '2/1。突進。破壊時、相手と相手のモンスターすべてに3ダメージを与える', // 2026-12 除去の調整（工房）: 2→3
      effects: { onDeath: Fx.dmgOppAndBoard(3) } },
    // 願いの魔神 (2026-11): the wish logic lives in js/ai/wish.js (it reuses the AI's battle simulator).
    { id: 'gen_46', name: '願いの魔神', type: 'monster', lineage: 'generic', role: 'engine', rarity: 'legend',
      cost: 3, atk: 1, hp: 1, keywords: [], tags: [],
      text: '1/1。召喚時、今の状況に合ったカード3枚（リーサル・単体除去・一掃・回復・守り・手札補充から）を見て、1枚を朧として手札に加える',
      flavor: '望みを言え。ただし、望んだものが手に入るとは限らぬ。',
      effects: { onSummon: async function (ctx) {
        const offers = G.Wish ? await G.Wish.offers(ctx.game, ctx.me.idx) : [];
        if (!offers.length) { ctx.log('願いは届かなかった'); return; }
        const options = offers.map(function (o) {
          const card = ctx.game.createCardInst(o.defId, ctx.me.idx, {});
          card.oboro = true; card.caption = o.catName;
          return { id: o.defId, label: '【' + o.catName + '】' + DB.get(o.defId).name, card: card, caption: o.catName };
        });
        const id = await ctx.choose(options, { prompt: '願いの魔神：願いを1つ選ぶ', cards: true });
        await ctx.createOboro(id || options[0].id, ctx.me, 'hand');
      } } },
    // 回復カード (2026-11)
    { id: 'gen_47', name: '血吸いの騎士', type: 'monster', lineage: 'generic', role: 'engine', rarity: 'rare',
      cost: 3, atk: 3, hp: 3, keywords: ['lifesteal'], tags: [],
      text: '3/3。吸命',
      flavor: '傷口から吸った命は、主のもとへ還る。',
      effects: {} },
    { id: 'gen_48', name: '再生の秘術', type: 'spell', lineage: 'generic', role: 'engine', rarity: 'rare',
      cost: 3, keywords: [], tags: [],
      text: '失ったライフの半分（切り捨て）を回復する',
      effects: { onPlay: async function (ctx) {
        const lost = Math.max(0, ctx.me.maxLife - ctx.me.life);
        const n = Math.floor(lost / 2);
        if (n <= 0) { ctx.log('失ったライフがない'); return; }
        await ctx.heal(ctx.me, n);
      } } }
  ]);
})(globalThis.G = globalThis.G || {});

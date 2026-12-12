(function (G) {
  'use strict';

  // ---------------------------------------------------------------
  // cards_doom.js — 終焉系統（死霊と古の封印）doom_01..doom_25（doom_18は削除）＋ doom_37 終末への門
  // 鍵（doom_05/06/07/14/21）は oboroOnly：パック等には出ず、終末への門から朧として山札に入る
  // 勝ち筋: 封印の鍵（player.seals / def.key）・呪詛（player.curse, 20で敗北）・預言（時限付き紋章）。
  // ---------------------------------------------------------------
  const Fx = G.Fx;
  const DB = G.CardDB;

  function isMonsterDef(inst, def) { return (def || DB.get(inst.defId)).type === 'monster'; }
  function keyPred(inst, def) { return !!(def || DB.get(inst.defId)).key; }

  // ---- 終末への門 -------------------------------------------------------------------
  // 1回目（この戦闘で、そのプレイヤーとして）：鍵1〜5の朧を1枚ずつ山札に混ぜる。2回目以降：2枚引いて手札を1枚捨てる。
  // 回数は player.flags.gateUses（戦闘ごとにプレイヤーが作り直されるので戦闘単位）。複製で二重に発動した分も回数に数える。
  const GATE_KEYS = ['doom_05', 'doom_06', 'doom_07', 'doom_14', 'doom_21'];
  const Gate = G.DoomGate = {
    KEYS: GATE_KEYS,
    uses: function (p) { return (p.flags && p.flags.gateUses) || 0; },
    open: async function (ctx, p) {
      for (let i = 0; i < GATE_KEYS.length; i++) if (DB.has(GATE_KEYS[i])) await ctx.createOboro(GATE_KEYS[i], p, 'deck');
      ctx.log('終末への門が開いた。鍵の朧が山札に混ざった');
    },
    use: async function (ctx, p) {
      p.flags = p.flags || {};
      p.flags.gateUses = (p.flags.gateUses || 0) + 1;
      if (p.flags.gateUses === 1) { await Gate.open(ctx, p); return; }
      await ctx.draw(2, p);
      if (ctx.game.winner !== null || !p.hand.length) return;
      const picked = await ctx.pick({ kind: 'handCard', side: 'ally', count: 1, prompt: '捨てるカードを選ぶ' });
      await ctx.discard(picked[0] ? [picked[0]] : 1, p);
    }
  };

  // Search deck for a key card (pick if several) and add to hand.
  async function tutorKey(ctx) { return ctx.tutor(keyPred, ctx.me, { prompt: '手札に加える鍵カードを選ぶ' }); }

  // Revive one own grave monster (optional predicate). No-op with a log if none.
  async function reviveOne(ctx, pred, prompt) {
    const cands = ctx.me.grave.filter(function (c) { const d = DB.get(c.defId); return d.type === 'monster' && (!pred || pred(c, d)); });
    if (!cands.length) { ctx.log('場に出せるモンスターが墓地にない'); return null; }
    const picked = await ctx.pick({ kind: 'graveCard', side: 'ally', count: 1, filter: function (c, inst) { return cands.indexOf(inst) >= 0; }, prompt: prompt || '場に出すモンスターを選ぶ' });
    if (!picked[0]) return null;
    return ctx.reviveFromGrave(picked[0], ctx.me);
  }

  DB.registerAll([
    // 1
    { id: 'doom_01', name: '墓場の骸骨兵', type: 'monster', lineage: 'doom', role: 'fuel', rarity: 'common', cost: 0, atk: 1, hp: 1, // 2026-12 工房の調整b: コスト1→0
      text: '1/1。破壊時、相手に呪詛1',
      effects: { onDeath: Fx.curse(1) } },
    // 2
    { id: 'doom_02', name: '呪いを運ぶ鴉', type: 'monster', lineage: 'doom', role: 'disrupt', rarity: 'common', cost: 2, atk: 2, hp: 2, // 2026-12 工房の調整b: 攻撃1→2
      text: '2/2。常在：相手が魔法を使うたび、相手に呪詛1', tags: ['disrupt'],
      effects: {
        scope: 'any',
        onSpellPlayed: async function (ctx, ev) {
          if (ev.who === ctx.owner.idx) return;
          await ctx.game.makeCtx(ctx.owner.idx, ctx.card).addCurse(ctx.game.players[ev.who], 1);
        }
      } },
    // 3
    { id: 'doom_03', name: '墓守の死霊術師', type: 'monster', lineage: 'doom', role: 'fuel', rarity: 'common', cost: 3, atk: 2, hp: 3,
      text: '2/3。召喚時、墓地のコスト2以下のモンスター1体を場に出す',
      effects: { onSummon: async function (ctx) { await reviveOne(ctx, function (c, d) { return typeof d.cost === 'number' && d.cost <= 2; }, '場に出すコスト2以下のモンスターを選ぶ'); } } },
    // 4
    { id: 'doom_04', name: '骨の祭司', type: 'monster', lineage: 'doom', role: 'fuel', rarity: 'common', cost: 2, atk: 1, hp: 3,
      text: '1/3。召喚時、山札からランダムな魔法カード1枚を手札に加える',
      effects: { onSummon: async function (ctx) { await ctx.tutor(function (c, d) { return d.type === 'spell'; }, ctx.me, { random: true }); } } },
    // 5
    { id: 'doom_05', name: '終末の鍵・第一', type: 'spell', lineage: 'doom', role: 'finisher', rarity: 'common', cost: 1, key: 1, tags: ['key'], oboroOnly: true,
      text: '封印ゾーンに置く。カードを1枚引く',
      effects: { onPlay: Fx.seq(Fx.seal(), Fx.draw(1)) } },
    // 6
    { id: 'doom_06', name: '終末の鍵・第二', type: 'spell', lineage: 'doom', role: 'finisher', rarity: 'common', cost: 2, key: 2, tags: ['key'], oboroOnly: true,
      text: '封印ゾーンに置く。相手のモンスター1体に3ダメージ',
      effects: { onPlay: Fx.seq(Fx.seal(), async function (ctx) {
        if (ctx.game.winner !== null) return;
        if (!ctx.monstersOf(ctx.opp).length) { ctx.log('相手のモンスターがいない'); return; }
        const picked = await ctx.pick({ kind: 'monster', side: 'enemy', count: 1, prompt: '3ダメージを与える相手のモンスターを選ぶ' });
        if (picked[0]) await ctx.damage(picked[0], 3);
      }) } },
    // 7
    { id: 'doom_07', name: '終末の鍵・第三', type: 'spell', lineage: 'doom', role: 'finisher', rarity: 'common', cost: 2, key: 3, tags: ['key'], oboroOnly: true,
      text: '封印ゾーンに置く。墓地のモンスター1体を場に出す',
      effects: { onPlay: Fx.seq(Fx.seal(), async function (ctx) { if (ctx.game.winner === null) await reviveOne(ctx); }) } },
    // 8
    { id: 'doom_08', name: '呪詛の囁き', type: 'spell', lineage: 'doom', role: 'finisher', rarity: 'common', cost: 0,
      text: '相手に呪詛2',
      flavor: '聞こえた者は、もう数えはじめている。',
      effects: { onPlay: Fx.curse(2) } },
    // 9
    { id: 'doom_09', name: '生け贄の儀', type: 'spell', lineage: 'doom', role: 'fuel', rarity: 'common', cost: 0,
      text: '自分のモンスター1体を破壊し、マナ+2。カードを1枚引く', tags: ['loopPart'],
      targets: Fx.T.allyBoardMonster,
      effects: { onPlay: Fx.seq(Fx.destroyTarget(), Fx.gainMana(2), Fx.draw(1)) } },
    // 10
    { id: 'doom_10', name: '血の契約', type: 'spell', lineage: 'doom', role: 'fuel', rarity: 'common', cost: 0,
      text: 'ライフを2失い、カードを2枚引く', // 2026-12 工房の調整b: 4→2
      effects: { onPlay: Fx.seq(Fx.loseLife(2), async function (ctx) { if (ctx.game.winner === null) await ctx.draw(2); }) } },
    // 11
    { id: 'doom_11', name: '封印破り', type: 'spell', lineage: 'doom', role: 'disrupt', rarity: 'common', cost: 2, tags: ['disrupt'],
      text: '相手の封印ゾーンのカード1枚を墓地に送る',
      targets: Fx.T.enemySeal,
      effects: { onPlay: async function (ctx) { const t = ctx.targets[0]; if (t && t.uid !== undefined) await ctx.removeSeal(t); else ctx.log('相手の封印ゾーンは空だ'); } } },
    // 12
    { id: 'doom_12', name: '呪いの刻印', type: 'crest', lineage: 'doom', role: 'engine', rarity: 'common', cost: 2,
      // 2026-12 工房の調整b: 「ターン開始時に呪詛1」→「相手に呪詛を付与するたび、その値+1」（エンジン: curseGiveBonus）
      text: '常在：自分が相手に呪詛を付与するとき、その値を+1する',
      effects: { grants: [{ key: 'curseGiveBonus', value: 1 }] } },
    // 13
    { id: 'doom_13', name: '死者の行進', type: 'crest', lineage: 'doom', role: 'engine', rarity: 'common', cost: 1,
      text: '自分のモンスターが破壊されるたび、マナ+1', tags: ['loopPart'],
      effects: { onMonsterDestroyed: Fx.gainMana(1) } },
    // 14
    { id: 'doom_14', name: '終末の鍵・第四', type: 'spell', lineage: 'doom', role: 'finisher', rarity: 'rare', cost: 3, key: 4, tags: ['key'], oboroOnly: true,
      text: '封印ゾーンに置く。墓地の魔法カード1枚を手札に戻す',
      effects: { onPlay: Fx.seq(Fx.seal(), async function (ctx) {
        if (ctx.game.winner !== null) return;
        if (!ctx.me.grave.some(function (c) { return DB.get(c.defId).type === 'spell'; })) { ctx.log('墓地に魔法カードはない'); return; }
        const picked = await ctx.pick({ kind: 'graveCard', side: 'ally', count: 1, filter: function (c, inst) { return DB.get(inst.defId).type === 'spell'; }, prompt: '手札に戻す魔法カードを選ぶ' });
        if (picked[0]) await ctx.addToHand(picked[0], ctx.me);
      }) } },
    // 15
    { id: 'doom_15', name: '蘇りし不死の王', type: 'monster', lineage: 'doom', role: 'finisher', rarity: 'rare', cost: 4, atk: 5, hp: 5, keywords: ['lifesteal'],
      // 2026-12 工房の調整b: コスト5→4、5/5・吸命。破壊時、ライフを3払えば同名カードの朧を場に出す
      text: '5/5。吸命。破壊時、ライフを3払えば同名カードの朧を出す',
      flavor: '玉座は空かない。座る者が死なないからだ。',
      effects: {
        onDeath: async function (ctx) {
          if (ctx.me.life <= 3) { ctx.log('ライフが足りず、王は戻れない'); return; }
          const id = await ctx.choose([{ id: 'yes', label: 'ライフを3払って朧を出す' }, { id: 'no', label: '出さない' }], { prompt: '蘇りし不死の王の朧を出す？' });
          if (id !== 'yes') return;
          await ctx.loseLife(ctx.me, 3);
          if (ctx.game.winner !== null) return;
          await ctx.summonOboro('doom_15', ctx.me);
        }
      } },
    // 16
    { id: 'doom_16', name: '呪詛の爆発', type: 'spell', lineage: 'doom', role: 'finisher', rarity: 'rare', cost: 3, tags: ['finisher'],
      text: '相手の呪詛の数×3ダメージを与える', // 2026-12 工房の調整b: ×2→×3
      effects: { onPlay: Fx.dmgOpp(Fx.oppCurse(3)) } },
    // 17
    { id: 'doom_17', name: '屍山の巨人', type: 'monster', lineage: 'doom', role: 'finisher', rarity: 'rare', cost: 6, atk: 0, hp: 0, keywords: ['rush'], tags: ['finisher'],
      // 2026-12 工房の調整: Xは自分の墓地のカードの数×3。召喚時、相手のモンスターすべてと相手にXダメージ
      text: 'X/X。速攻。Xは自分の墓地のカードの数×3。召喚時、相手のモンスターすべてと相手にXダメージを与える',
      effects: {
        // stats are fixed at summon time (0/0 printed; dies immediately if the grave is empty)
        onSummon: async function (ctx) {
          const x = ctx.me.grave.length * 3;
          const inst = ctx.card;
          inst.atk = x; inst.hp = x; inst.maxHp = x; inst.damage = 0;
          ctx.log('屍山の巨人は' + x + '/' + x + 'になった');
          if (x <= 0) { await ctx.destroy(inst); return; }
          await Fx.dmgOppAndBoard(x)(ctx);
        }
      } },
    // 19
    { id: 'doom_19', name: '死者の国', type: 'field', lineage: 'doom', role: 'engine', rarity: 'rare', cost: 3,
      // 2026-12 工房の調整b: 戻るのは「1つ前の自分のターン」に破壊された自分のモンスターだけ（相手のターン中に破壊されたものは戻らない）
      text: 'お互い、自分のターン開始時、1つ前の自分のターンに破壊された自分のモンスターを墓地から出す。展開時：墓地のモンスター1体を場に出す',
      effects: {
        scope: 'any',
        onMonsterDestroyed: async function (ctx, ev) {
          if (ev.isPhantom || ev.card.isCopy) return;
          if (ctx.game.active !== ev.who) return;
          const p = ctx.game.players[ev.who];
          p.flags.deadLandQueue = (p.flags.deadLandQueue || []).concat([ev.card.uid]);
        },
        onTurnStart: async function (ctx, ev) {
          const p = ctx.game.players[ev.who];
          const q = p.flags.deadLandQueue || [];
          p.flags.deadLandQueue = [];
          for (let i = 0; i < q.length; i++) {
            const inst = ctx.game.findCard(q[i]);
            if (!inst || inst.zone !== 'grave') continue;
            const r = await ctx.reviveFromGrave(inst, p, { triggerSummon: false });
            if (r) ctx.log('死者の国から' + ctx.nameOf(inst) + 'が戻ってきた');
          }
        },
        onPlace: async function (ctx) { await reviveOne(ctx); }
      } },
    // 20
    { id: 'doom_20', name: '呪詛返し', type: 'spell', lineage: 'doom', role: 'disrupt', rarity: 'rare', cost: 1, tags: ['disrupt'],
      text: '自分に置かれた呪詛をすべて相手に移す',
      effects: { onPlay: async function (ctx) { if (!ctx.me.curse) { ctx.log('移す呪詛がない'); return; } await ctx.moveCurse(ctx.me, ctx.opp); } } },
    // 21
    { id: 'doom_21', name: '終末の鍵・第五', type: 'spell', lineage: 'doom', role: 'finisher', rarity: 'legend', cost: 4, key: 5, tags: ['key'], oboroOnly: true,
      text: '封印ゾーンに置く。山札から鍵カード1枚を探して手札に加える',
      effects: { onPlay: Fx.seq(Fx.seal(), async function (ctx) { if (ctx.game.winner === null) await tutorKey(ctx); }) } },
    // 22
    { id: 'doom_22', name: '封印の解放者', type: 'monster', lineage: 'doom', role: 'engine', rarity: 'legend', cost: 4, atk: 2, hp: 2,
      text: '2/2。召喚時、山札から紋章1枚を探して手札に加える',
      flavor: '鍵穴の形など、覚えていない。開けばいい。',
      effects: { onSummon: async function (ctx) { await ctx.tutor(function (c, d) { return d.type === 'crest'; }, ctx.me, { prompt: '手札に加える紋章を選ぶ' }); } } },
    // 23
    { id: 'doom_23', name: '冥王の宣告', type: 'spell', lineage: 'doom', role: 'finisher', rarity: 'legend', cost: 5, tags: ['finisher'],
      text: '相手の呪詛を2倍にする',
      flavor: '宣告は一度きり。聞き返しても、二度言う。',
      effects: { onPlay: async function (ctx) { if (!ctx.opp.curse) { ctx.log('相手に呪詛はない'); return; } await ctx.addCurse(ctx.opp, ctx.opp.curse); } } },
    // 24
    // 2026-12 工房の調整: 7/8・守護。召喚時、自分のほかのモンスターと相手のモンスターを1体ずつ破壊（どちらかがいなければ何も起きない）。
    // 自分のモンスターが破壊されるたび、呪詛2に加えてこのカードに+2/+2
    { id: 'doom_24', name: '冥界の門番', type: 'monster', lineage: 'doom', role: 'finisher', rarity: 'legend', cost: 7, atk: 7, hp: 8, keywords: ['guard'], tags: ['finisher', 'loopPart'],
      text: '7/8。守護。召喚時、他の味方1体と敵1体を破壊。常在：味方が破壊されるたび、相手に呪詛2、このカード+2/+2',
      effects: {
        onSummon: async function (ctx) {
          const g = ctx.game, self = ctx.card;
          const mine = ctx.monstersOf(ctx.me).filter(function (m) { return m !== self; });
          const theirs = ctx.monstersOf(ctx.opp).filter(function (m) { return !g.isWardedFrom(m, ctx.me.idx); });
          if (!mine.length || !theirs.length) { ctx.log('差し出すモンスターか、破壊する相手のモンスターがいない'); return; }
          const a = await ctx.pick({ kind: 'monster', side: 'ally', count: 1, filter: function (c2, m) { return mine.indexOf(m) >= 0; }, prompt: '差し出す自分のモンスターを選ぶ', aiHint: 'sacrifice' });
          const b = await ctx.pick({ kind: 'monster', side: 'enemy', count: 1, filter: function (c2, m) { return theirs.indexOf(m) >= 0; }, prompt: '破壊する相手のモンスターを選ぶ' });
          const mineT = a[0] || mine[0], theirT = b[0] || theirs[0];
          if (g.isInPlay(mineT)) await ctx.destroy(mineT, { source: self });
          if (g.winner === null && g.isInPlay(theirT)) await ctx.destroy(theirT, { source: self });
        },
        onMonsterDestroyed: async function (ctx, ev) {
          await ctx.addCurse(ctx.opp, 2);
          if (ev.card !== ctx.card && ctx.game.isInPlay(ctx.card)) await ctx.buff(ctx.card, { atk: 2, hp: 2 });
        }
      } },
    // 25
    { id: 'doom_25', name: '終末の預言書', type: 'crest', lineage: 'doom', role: 'finisher', rarity: 'taboo', cost: 9, timed: 3, tags: ['finisher'],
      text: '時限3：自分が勝利する。この時限カウントは、減らす効果を受けない。このカードは除去されない',
      flavor: '最後の頁は、はじめから書いてあった。',
      effects: { fixedTimer: true, indestructible: true, onTimed: async function (ctx) { ctx.log('預言は成就した'); ctx.specialWin(ctx.me, 'prophecy'); } } },
    // 終末への門（鍵1〜5の入口。鍵そのものは門から出る朧だけ）
    { id: 'doom_37', name: '終末への門', type: 'spell', lineage: 'doom', role: 'engine', rarity: 'common', cost: 2, tags: ['gate'],
      related: GATE_KEYS.slice(),
      text: 'この戦闘で初めて使ったとき、終末の鍵・第一〜第五の朧を1枚ずつ山札に混ぜる。2回目以降は、カードを2枚引いて手札を1枚捨てる',
      flavor: '扉は一度しか開かない。二度目からは、隙間風が吹くだけだ。',
      effects: { onPlay: async function (ctx) { await Gate.use(ctx, ctx.me); } } }
  ]);
})(globalThis.G = globalThis.G || {});

(function (G) {
  'use strict';

  // ---------------------------------------------------------------
  // cards_dragon.js — 竜を軸にしたカード 26枚（2026-11）
  //   各系統の子竜・補助・大きな竜（18）＋汎用2＋禁忌の竜6（汎用以外の各系統）。
  //   竜 = tags 'dragon' (shown as a 竜 chip). ids continue each lineage's numbering.
  //   禁忌の竜: uncastable (cost ∞). effects.handAbility (once per turn, from the hand): destroy 2 monsters on
  //   the field — either side, phantoms count, 加護 doesn't protect — of the same lineage, then put this card's
  //   朧 copy onto the field (counts as a summon: 召喚時 fires). The card itself stays in hand.
  // ---------------------------------------------------------------
  const Fx = G.Fx;
  const DB = G.CardDB;

  function defOf(inst) { return DB.get(inst.defId); }
  function isDragon(inst) { return defOf(inst).tags.indexOf('dragon') >= 0; }
  function myDragons(ctx) { return ctx.monstersOf(ctx.me).filter(isDragon); }
  const TABOO_COST = 2;

  // pick one dragon in my hand (not the source card) — for cost reductions
  async function pickHandDragon(ctx, prompt, extra) {
    const self = ctx.card;
    const ok = function (c) { return c !== self && isDragon(c) && (!extra || extra(c)); };
    if (!ctx.me.hand.some(ok)) { ctx.log('手札に竜がいない'); return null; }
    const picked = await ctx.pick({ kind: 'handCard', side: 'ally', count: 1, filter: function (c2, c) { return ok(c); }, prompt: prompt });
    return picked[0] || null;
  }
  async function reduceHandDragon(ctx, n) {
    const c = await pickHandDragon(ctx, 'コストを下げる手札の竜を選ぶ', function (x) { return !defOf(x).uncastable; });
    if (!c) return;
    c.costMod = (c.costMod || 0) - n;
    ctx.log(ctx.nameOf(c) + 'のコスト-' + n);
  }

  // ---- 禁忌の竜: shared hand ability -------------------------------------------------
  function tabooFodder(ctx, lineage) {
    return ctx.monstersOf(0).concat(ctx.monstersOf(1)).filter(function (m) { return defOf(m).lineage === lineage; });
  }
  function tabooAbility(lineage) {
    return {
      label: '朧を場に出す',
      oncePerTurn: true,
      canUse: function (ctx) { return tabooFodder(ctx, lineage).length >= TABOO_COST; },
      use: async function (ctx) {
        const g = ctx.game;
        const lin = G.ui && G.ui.labels && G.ui.labels.LINEAGE[lineage] ? G.ui.labels.LINEAGE[lineage].name : lineage;
        const picked = await ctx.pick({
          kind: 'monster', side: 'any', count: TABOO_COST, ignoreWard: true, alwaysAsk: true, cancelable: true,
          filter: function (c2, m) { return defOf(m).lineage === lineage; },
          prompt: '破壊する' + lin + 'のモンスターを' + TABOO_COST + '体選ぶ（相手のモンスター・幻影も選べる）'
        });
        // cancelled / not enough chosen: nothing happens and the once-per-turn use is given back
        if (picked.length < TABOO_COST) { ctx.card.flags.abilityUsedTurn = null; ctx.log('禁忌召喚をやめた'); return; }
        let sacCost = 0; // 禁忌の劫火竜: 破壊したモンスターのコストの合計
        picked.forEach(function (m) { const c = defOf(m).cost; if (typeof c === 'number' && c < 99) sacCost += c; });
        for (let i = 0; i < picked.length; i++) if (g.isInPlay(picked[i])) await ctx.destroy(picked[i], { source: ctx.card });
        if (g.winner !== null) return;
        if (ctx.me.board.length >= ctx.status(ctx.me, 'maxBoard')) { ctx.log('場がいっぱいで出せない'); return; }
        const inst = g.createCardInst(ctx.card.defId, ctx.me.idx, {});
        inst.oboro = true;
        inst.flags.tabooSacCost = sacCost;
        ctx.log(ctx.me.name + 'は朧の' + ctx.nameOf(inst) + 'を場に出した');
        await ctx.summon(inst, ctx.me);
      }
    };
  }
  function taboo(def) {
    return Object.assign({
      type: 'monster', role: 'finisher', rarity: 'taboo', cost: 99, uncastable: true,
      tags: ['dragon', 'finisher']
    }, def, {
      // 禁忌召喚 is explained in the card detail (G.ui.TERMS)
      text: '禁忌召喚（' + def.linName + TABOO_COST + '体）。' + def.text,
      effects: Object.assign({ handAbility: tabooAbility(def.lineage) }, def.effects)
    });
  }

  const DEFS = [
    // ================================================================ 加速（炎竜）
    { id: 'accel_36', name: '炎竜の幼体', type: 'monster', lineage: 'accel', role: 'fuel', rarity: 'common',
      cost: 1, atk: 1, hp: 2, tags: ['dragon'], // 2026-12 工房の調整b: コスト2→1
      text: '1/2。召喚時、手札の竜1枚のコスト-2',
      effects: { onSummon: function (ctx) { return reduceHandDragon(ctx, 2); } } },
    { id: 'accel_37', name: '竜の咆哮', type: 'spell', lineage: 'accel', role: 'finisher', rarity: 'rare',
      cost: 2, tags: ['finisher'],
      text: '自分の場の竜1体につき、相手に3ダメージを与える',
      effects: { onPlay: async function (ctx) {
        const n = myDragons(ctx).length;
        if (!n) { ctx.log('場に竜がいない'); return; }
        await ctx.damage(ctx.opp, n * 3);
      } } },
    { id: 'accel_38', name: '原初の焔竜', type: 'monster', lineage: 'accel', role: 'finisher', rarity: 'legend',
      // 2026-12 工房の調整: 12/12、場の竜1体につきコスト-2
      cost: 9, atk: 12, hp: 12, keywords: ['rush'], tags: ['dragon', 'finisher'],
      // 2026-12 工房の調整b: 召喚時の強化 → 常在（場にいる間、自分の他の竜は速攻と+3/+3）
      text: '12/12。速攻。自分の場の竜1体につき、このカードのコスト-2。常在：自分の場の他の竜すべてに速攻と+3/+3を与える',
      flavor: '最初の火は、竜が吐いた。',
      effects: { costMod: function (ctx) { return -2 * ctx.monstersOf(ctx.me).filter(isDragon).length; },
        auraFor: function (game, src, m) {
          if (src === m || m.owner !== src.owner || src.zone !== 'board' && src.zone !== 'phantoms' || !isDragon(m)) return null;
          return { atk: 3, hp: 3, keywords: ['rush'] };
        } } },
    // ================================================================ 循環（水竜・書）
    { id: 'cycle_31', name: '潮騒の子竜', type: 'monster', lineage: 'cycle', role: 'fuel', rarity: 'common',
      cost: 1, atk: 1, hp: 2, tags: ['dragon'],
      text: '1/2。召喚時、山札から竜1枚を探して手札に加える',
      effects: { onSummon: Fx.tutor(function (c, d) { return d.tags.indexOf('dragon') >= 0; }, { prompt: '手札に加える竜を選ぶ' }) } },
    { id: 'cycle_32', name: '竜の書庫', type: 'crest', lineage: 'cycle', role: 'engine', rarity: 'rare',
      cost: 2, text: '自分が竜を出すたび、カードを2枚引く', // 2026-12 工房の調整b: コスト3→2
      effects: { onMonsterSummoned: async function (ctx, ev) { if (ev.card && isDragon(ev.card)) await ctx.draw(2); } } },
    { id: 'cycle_33', name: '大渦の古竜', type: 'monster', lineage: 'cycle', role: 'engine', rarity: 'legend',
      // 2026-12 工房の調整: 10/10・守護、墓地3枚につきコスト-1、戻した竜のコスト合計を相手のモンスター（古い順）→相手に割り振る
      cost: 9, atk: 10, hp: 10, keywords: ['guard'], tags: ['dragon'],
      text: '10/10。守護。墓地3枚につきコスト-1。召喚時、墓地の竜を全て手札に戻し、そのコスト分のダメージを相手の場のすべてのモンスターと相手に割り振る', // 2026-12 工房の調整b: 文言
      flavor: '渦の底には、沈んだ竜の数だけ目がある。',
      effects: {
        costMod: function (ctx) { return -Math.floor(ctx.me.grave.length / 3); },
        onSummon: async function (ctx) {
          const list = ctx.me.grave.filter(isDragon);
          if (!list.length) { ctx.log('墓地に竜がいない'); return; }
          let total = 0;
          list.forEach(function (c) { const k = defOf(c).cost; if (typeof k === 'number' && k < 99) total += k; });
          for (let i = 0; i < list.length; i++) await ctx.addToHand(list[i], ctx.me);
          // 割り振り：場に長くいるモンスターから順に、倒しきれる分ずつ。モンスターがいなくなったら相手へ
          const g = ctx.game;
          let rest = total;
          const order = ctx.opp.board.concat(ctx.opp.phantoms).filter(function (m) { return !g.isWardedFrom(m, ctx.me.idx); });
          for (let i = 0; i < order.length && rest > 0 && g.winner === null; i++) {
            const m = order[i];
            if (!g.isInPlay(m)) continue;
            const need = Math.max(1, g.hpOf(m));
            const d = Math.min(rest, need);
            rest -= d;
            await ctx.damage(m, d);
          }
          if (rest > 0 && g.winner === null) await ctx.damage(ctx.opp, rest);
        }
      } },
    // ================================================================ 連鎖（雷竜）
    { id: 'chain_32', name: '雷竜の雛', type: 'monster', lineage: 'chain', role: 'fuel', rarity: 'common',
      cost: 0, atk: 1, hp: 1, keywords: ['charge'], tags: ['dragon'],
      text: '1/1。突進。召喚時、連鎖数+1',
      effects: { onSummon: Fx.addChain(1) } },
    { id: 'chain_33', name: '迅雷の竜翼', type: 'spell', lineage: 'chain', role: 'finisher', rarity: 'rare',
      cost: 1, tags: ['finisher'],
      text: 'このターン、自分の竜すべてに連撃を与える', // 2026-12 工房の調整b: 速攻を与えるのをやめた
      effects: { onPlay: function (ctx) {
        const list = myDragons(ctx);
        if (!list.length) { ctx.log('場に竜がいない'); return; }
        list.forEach(function (m) { ctx.addKeywordsThisTurn(m, ['double']); });
      } } },
    { id: 'chain_34', name: '万雷の竜神', type: 'monster', lineage: 'chain', role: 'finisher', rarity: 'legend',
      // 2026-12 工房の調整: この戦闘中に使ったカード1枚につきコスト-1、ダメージは連鎖数×2
      // 2026-12-10: 軽減はキーワード「蓄積」に
      cost: 10, atk: 10, hp: 10, keywords: ['rush', 'accumulate'], tags: ['dragon', 'finisher'],
      text: '10/10。速攻・蓄積。召喚時、連鎖数×2ダメージを相手と相手のモンスターすべてに与える', // 2026-12 工房の調整b: 文言
      flavor: '雷鳴の数だけ、神は大きくなる。',
      effects: { onSummon: async function (ctx) {
        const n = ctx.chainOf(ctx.me) * 2;
        if (n > 0) await Fx.dmgOppAndBoard(n)(ctx);
      } } },
    // ================================================================ 時間（時竜）
    { id: 'time_32', name: '眠る時竜', type: 'monster', lineage: 'time', role: 'disrupt', rarity: 'common',
      cost: 2, atk: 0, hp: 4, keywords: ['guard'], tags: ['dragon'],
      text: '0/4。守護。自分のターン開始時、+2/+2',
      effects: { onTurnStart: async function (ctx) { if (ctx.game.isInPlay(ctx.card)) await ctx.buff(ctx.card, { atk: 2, hp: 2 }); } } },
    { id: 'time_33', name: '竜の刻', type: 'spell', lineage: 'time', role: 'engine', rarity: 'rare',
      cost: 3, timed: 1,
      text: '時限1：手札の竜1体を、コストを払わずに出す',
      effects: { onTimed: async function (ctx) {
        if (ctx.me.board.length >= ctx.status(ctx.me, 'maxBoard')) { ctx.log('場がいっぱいで出せない'); return; }
        const c = await pickHandDragon(ctx, 'コストを払わずに出す竜を選ぶ', function (x) { return defOf(x).type === 'monster' && !defOf(x).uncastable; });
        if (c) await ctx.summon(c, ctx.me);
      } } },
    { id: 'time_34', name: '千年の時竜', type: 'monster', lineage: 'time', role: 'engine', rarity: 'legend',
      // 2026-12 工房の調整: 手札にある間、自分のターン開始時にコスト-1
      cost: 10, atk: 10, hp: 10, tags: ['dragon'],
      text: '10/10。手札にある間、自分のターン開始時にコスト-1。召喚時、追加ターンを得る。常在：自分の追加ターン開始時、手札の竜1枚のコストを0にする',
      effects: {
        handCostDownPerTurn: 1,
        onSummon: Fx.extraTurn(),
        onExtraTurnStart: async function (ctx) {
          const c = await pickHandDragon(ctx, 'コストを0にする手札の竜を選ぶ', function (x) { return !defOf(x).uncastable; });
          if (!c) return;
          c.costMod = (c.costMod || 0) - ctx.game.costOf(ctx.me.idx, c);
          ctx.log(ctx.nameOf(c) + 'のコストが0になった');
        }
      } },
    // ================================================================ 複製（幻竜）
    { id: 'copy_32', name: '鏡鱗の子竜', type: 'monster', lineage: 'copy', role: 'fuel', rarity: 'common',
      cost: 2, atk: 1, hp: 2, tags: ['dragon', 'phantomMaker'], // 2026-12 工房の調整b: 体力1→2
      text: '1/2。召喚時、このカードの幻影を2体出す（幻影も竜）',
      effects: { onSummon: Fx.phantomOfSelf(2) } },
    { id: 'copy_33', name: '竜の映し身', type: 'spell', lineage: 'copy', role: 'fuel', rarity: 'rare',
      cost: 2, tags: ['phantomMaker'],
      text: '自分の場の竜1体の幻影を3体出す',
      targets: { kind: 'monster', side: 'ally', count: 1, filter: function (c2, m) { return isDragon(m); }, prompt: '幻影を出す竜を選ぶ' },
      effects: { onPlay: Fx.phantomOfTarget(3) } },
    { id: 'copy_34', name: '千鏡の幻竜', type: 'monster', lineage: 'copy', role: 'finisher', rarity: 'legend',
      // 2026-12 工房の調整: 6/8・速攻・守護（連撃なし）。幻影が出るたびにこのカードの幻影を出す（幻影も同じ効果を持つので、上限30体まで連なる）
      // 2026-12 工房の調整b: 速攻・守護 → 貫通・突進
      cost: 8, atk: 6, hp: 8, keywords: ['pierce', 'charge'], tags: ['dragon', 'phantomMaker', 'finisher'],
      text: '6/8。貫通・突進。常在：自分の場に幻影が出るたび、このモンスターの幻影を1体出す（幻影も同じ効果を持つ）',
      effects: { onPhantomCreated: async function (ctx, ev) {
        if (ev.who !== ctx.card.owner || !ctx.game.isInPlay(ctx.card)) return;
        const p = ctx.game.players[ctx.card.owner];
        if (p.phantoms.length >= G.Engine.Game.PHANTOM_CAP) return;
        await ctx.createPhantom(ctx.card, p, { count: 1 });
      } } },
    // ================================================================ 終焉（骨竜・封印の竜）
    { id: 'doom_33', name: '骨竜の幼体', type: 'monster', lineage: 'doom', role: 'fuel', rarity: 'common',
      cost: 1, atk: 1, hp: 1, keywords: ['charge'], tags: ['dragon'],
      text: '1/1。突進。破壊時、手札の竜1枚のコスト-2',
      effects: { onDeath: function (ctx) { return reduceHandDragon(ctx, 2); } } },
    { id: 'doom_34', name: '竜葬の儀', type: 'spell', lineage: 'doom', role: 'finisher', rarity: 'rare',
      cost: 1, tags: ['finisher'],
      text: '自分の竜1体を破壊し、その攻撃力と同じ数の呪詛を相手に置く',
      targets: { kind: 'monster', side: 'ally', count: 1, filter: function (c2, m) { return isDragon(m); }, prompt: '葬る竜を選ぶ' },
      effects: { onPlay: async function (ctx) {
        const t = ctx.targets[0];
        if (!t || t.uid === undefined || !ctx.game.isInPlay(t)) return;
        const n = ctx.atkOf(t);
        await ctx.destroy(t);
        if (n > 0) await ctx.addCurse(ctx.opp, n);
      } } },
    { id: 'doom_35', name: '封じられし古竜', type: 'monster', lineage: 'doom', role: 'finisher', rarity: 'legend',
      // 2026-12 工房の調整b: 加護・不可侵。「封印」をなくし、墓地が10枚以上のあいだだけ攻撃できる（減ればまた攻撃できない）
      cost: 3, atk: 12, hp: 12, keywords: ['ward', 'untouchable'], tags: ['dragon', 'finisher'],
      text: '12/12。加護・不可侵。自分の墓地のカードが10枚以上になるまで攻撃できない',
      flavor: '鎖は十本目から、竜のほうを怖がり始める。',
      effects: {
        attackCondition: function (game, inst) { return game.players[inst.owner].grave.length >= 10; }
      } },
    // ================================================================ 汎用
    { id: 'gen_44', name: '竜狩りの大弩', type: 'spell', lineage: 'generic', role: 'disrupt', rarity: 'rare',
      // 2026-12 除去の調整（工房）: 竜に限らず相手のモンスター1体を破壊し、相手に3（竜だったらさらに5）
      cost: 3, tags: ['disrupt'],
      text: '相手のモンスター1体を破壊する。その後、相手に3ダメージ。破壊したのが竜なら、さらに5ダメージ',
      flavor: '増えすぎた竜は狩るしかない',
      targets: { kind: 'monster', side: 'enemy', count: 1, prompt: '破壊する相手のモンスターを選ぶ' },
      effects: { onPlay: async function (ctx) {
        const t = ctx.targets[0];
        if (!t || t.uid === undefined || !ctx.game.isInPlay(t)) return;
        const dragon = isDragon(t);
        await ctx.destroy(t, { source: ctx.card });
        if (ctx.game.winner === null) await ctx.damage(ctx.opp, dragon ? 8 : 3);
      } } },
    { id: 'gen_45', name: '竜の盟約', type: 'crest', lineage: 'generic', role: 'disrupt', rarity: 'rare',
      cost: 2, text: '自分の竜は加護を持つ',
      effects: { grants: [{ key: 'dragonWard', value: true }] } },

    // ================================================================ 禁忌の竜（6）
    taboo({ id: 'accel_39', name: '禁忌の劫火竜', lineage: 'accel', linName: '加速', atk: 15, hp: 15, keywords: ['rush', 'pierce'],
      // 2026-12 工房の調整: 召喚時、最大マナを禁忌召喚で破壊したモンスターのコストの合計だけ増やす
      // 2026-12 工房の調整b: ダメージは召喚時ではなく、常在で自分のターン終了時に（このターン効果で得たマナの分）
      text: '15/15。速攻・貫通。召喚時、最大マナを破壊した2体のコスト分増やす。その後マナを全回復する。常在：自分のターン終了時、このターン得たマナ分のダメージを相手に与える',
      flavor: '世界の終わりは、まず空を焼く。',
      effects: { onSummon: async function (ctx) {
        const sac = (ctx.card.flags && ctx.card.flags.tabooSacCost) || 0;
        if (sac > 0) ctx.gainMaxMana(sac);
        const d = ctx.me.maxMana - ctx.me.mana;
        if (d > 0) await ctx.gainMana(d);
      }, onTurnEnd: async function (ctx, ev) {
        if (ev.who !== ctx.card.owner || !ctx.game.isInPlay(ctx.card)) return;
        const n = ctx.me.manaGainedThisTurn;
        if (n > 0 && ctx.game.winner === null) await ctx.damage(ctx.opp, n);
      } } }),
    taboo({ id: 'cycle_34', name: '禁忌の万巻竜', lineage: 'cycle', linName: '循環', atk: 12, hp: 12, keywords: ['guard', 'ward'],
      // 2026-12 工房の調整: 手札の枚数×5ダメージ、常在：自分の手札のカードのコスト-1
      // 2026-12 工房の調整b: 守護・加護
      text: '12/12。守護・加護。召喚時、5枚引き、手札の枚数×5ダメージを相手に与える。常在：自分の手札のコスト-1',
      flavor: '読まれなかった頁から、竜は生まれる。',
      effects: { grants: [{ key: 'costDelta', value: -1 }], onSummon: async function (ctx) {
        await ctx.draw(5);
        const n = ctx.me.hand.length * 5;
        if (ctx.game.winner === null && n > 0) await ctx.damage(ctx.opp, n);
      } } }),
    taboo({ id: 'chain_35', name: '禁忌の天雷竜', lineage: 'chain', linName: '連鎖', atk: 10, hp: 10, keywords: ['rush', 'double'],
      text: '10/10。速攻・連撃。召喚時、連鎖数+10。その後、連鎖数と同じダメージを、相手と相手のモンスターすべてに与える',
      flavor: '一度落ちた雷は、二度と空へ帰らない。',
      effects: { onSummon: async function (ctx) {
        await ctx.addChain(10);
        const n = ctx.chainOf(ctx.me);
        if (ctx.game.winner === null) await Fx.dmgOppAndBoard(n)(ctx);
      } } }),
    taboo({ id: 'time_35', name: '禁忌の永劫竜', lineage: 'time', linName: '時間', atk: 12, hp: 12,
      text: '12/12。召喚時、追加ターンを2回得る。自分の時限カードすべてを、カウントに関係なく今すぐ発動する',
      flavor: '終わりの来ない一日を、竜は二度生きる。',
      effects: { onSummon: async function (ctx) {
        await ctx.extraTurn(ctx.me); await ctx.extraTurn(ctx.me);
        const list = ctx.me.timed.slice();
        for (let i = 0; i < list.length && ctx.game.winner === null; i++) await ctx.fireTimed(list[i]);
      } } }),
    taboo({ id: 'copy_35', name: '禁忌の万華竜', lineage: 'copy', linName: '複製', atk: 8, hp: 8, keywords: ['rush', 'double'],
      text: '8/8。速攻・連撃。召喚時、このカードの幻影を5体出す。常在：自分の幻影はすべて速攻を持つ',
      flavor: '覗き込んだ数だけ、竜はいる。',
      effects: { onSummon: Fx.phantomOfSelf(5), grants: [{ key: 'phantomRush', value: true }] } }),
    taboo({ id: 'doom_36', name: '禁忌の黄泉竜', lineage: 'doom', linName: '終焉', atk: 13, hp: 13, keywords: ['ward'],
      // 2026-12 工房の調整b: 相手のモンスター → お互いの場のモンスター
      text: '13/13。加護。召喚時、相手に呪詛10。常在：お互いの場のモンスターが破壊されるたび、相手に呪詛3を付与する',
      flavor: '黄泉の門は、竜の口の形をしている。',
      effects: {
        onSummon: Fx.curse(10),
        scope: 'any',
        onMonsterDestroyed: async function (ctx, ev) {
          const me = ctx.card.owner;
          if (!ctx.game.isInPlay(ctx.card)) return;
          await ctx.game.makeCtx(me, ctx.card).addCurse(ctx.game.players[1 - me], 3);
        }
      } })
  ];
  DEFS.forEach(function (d) { d.set = 'dragon'; }); // own tests in tests/cards_dragon.test.js (lineage smoke tests skip the set)
  DB.registerAll(DEFS);
})(globalThis.G = globalThis.G || {});

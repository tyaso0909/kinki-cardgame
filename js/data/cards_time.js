(function (G) {
  'use strict';

  // ---------------------------------------------------------------
  // cards_time.js — 時間系統（時の魔術）25枚  time_01..time_25
  // 時限N: timed zone / ctx.adjustTimed(cards, -1) で早める。
  // 2026-12 工房の調整b: 巻き戻しの鐘・時間逆行・歴史改変は戦闘を巻き戻さない効果に作り直した
  //   （時間逆行は game.turnSnapshotOf(pIdx, 0).state のライフだけを読む）
  // ---------------------------------------------------------------
  const Fx = G.Fx;
  const DB = G.CardDB;

  // Pick one own timed card and move its count by -1.
  async function hastenOne(ctx, prompt) {
    if (!ctx.me.timed.length) { ctx.log('時限カードがない'); return; }
    const picked = await ctx.pick({ kind: 'timedCard', side: 'ally', count: 1, prompt: prompt || 'カウントを減らす時限カードを選ぶ' });
    if (picked[0]) await ctx.adjustTimed([picked[0]], -1, ctx.me);
  }
  // All own timed cards -1.
  async function hastenAll(ctx) {
    if (!ctx.me.timed.length) { ctx.log('時限カードがない'); return; }
    await ctx.adjustTimed(ctx.me.timed.slice(), -1, ctx.me);
  }
  // Is the current turn an extra (consecutive) turn of the active player?
  function inExtraTurn(game) { return game.streak > 1; }

  // 時渡りの剣士: +3 atk while in an extra turn (buff lasts to end of turn).
  async function swordsmanBuff(ctx, inst) {
    if (inst.flags.extraBuffTurn === ctx.game.turn) return;
    inst.flags.extraBuffTurn = ctx.game.turn;
    await ctx.buff(inst, { atk: 3, until: 'endOfTurn' });
    ctx.log('時渡りの剣士は追加ターンの力で攻撃力+3');
  }


  // 巻き戻しの鐘: このターン自分が使って、いま墓地にあるカード（inst.flags.playedTurn は play.js が付ける）
  function usedThisTurnInGrave(ctx) {
    const t = ctx.game.turn;
    return ctx.me.grave.filter(function (c) { return c.flags && c.flags.playedTurn === t; });
  }
  // 砂時計の番人の時限（隠しカード。パック等には出ない）
  const HOURGLASS_TIMED = 'time_tok02';

  DB.registerAll([
    // 1
    { id: 'time_01', name: '時計仕掛けの小鳥', type: 'monster', lineage: 'time', role: 'fuel', rarity: 'common', cost: 0, atk: 1, hp: 1, // 2026-12 工房の調整b: コスト1→0
      text: '1/1。召喚時、自分の時限カード1枚のカウント-1',
      effects: { onSummon: async function (ctx) { await hastenOne(ctx); } } },
    // 2
    { id: 'time_02', name: '砂時計の番人', type: 'monster', lineage: 'time', role: 'fuel', rarity: 'common', cost: 3, atk: 2, hp: 4, keywords: ['guard'],
      // 2026-12 工房の調整b: 破壊時、「時限2：手札の時限カード（コスト5以下）を1枚、コストを払わずに使う」を時限ゾーンに置く
      text: '2/4。守護。破壊時、「時限2：手札から時限を持つコスト5以下のカードを1枚、コストを払わずに使う」を自分の時限ゾーンに置く',
      effects: { onDeath: async function (ctx) {
        const inst = ctx.game.createCardInst(HOURGLASS_TIMED, ctx.owner.idx, { isCopy: true });
        inst.oboro = true;
        await ctx.addTimed(inst, ctx.owner, 2);
      } } },
    // 3
    { id: 'time_03', name: '未来視の梟', type: 'monster', lineage: 'time', role: 'fuel', rarity: 'common', cost: 2, atk: 1, hp: 2,
      text: '1/2。召喚時、時限1：カードを2枚引く',
      flavor: '明日の新聞を読んでいる。今日の分はまだ届かない。',
      effects: {
        // the timed effect is carried by a copy of this card placed in the timed zone
        onSummon: async function (ctx) {
          const tok = ctx.game.createCardInst('time_03', ctx.me.idx, { isCopy: true });
          await ctx.addTimed(tok, ctx.me, 1);
        },
        onTimed: Fx.draw(2)
      } },
    // 4
    { id: 'time_04', name: '過去からの来訪者', type: 'monster', lineage: 'time', role: 'fuel', rarity: 'common', cost: 2, atk: 2, hp: 2,
      text: '2/2。召喚時、前のターンに自分が使った魔法1枚を、墓地から手札に戻す',
      effects: {
        onSummon: async function (ctx) {
          const prev = ctx.me.prevTurnSpells || [];
          const picked = await ctx.pick({ kind: 'graveCard', side: 'ally', count: 1,
            filter: function (c, inst) { const d = DB.get(inst.defId); return d.type === 'spell' && prev.indexOf(d.id) >= 0; },
            prompt: '手札に戻す魔法を選ぶ' });
          if (picked[0]) await ctx.addToHand(picked[0], ctx.me); else ctx.log('前のターンに使った魔法は墓地にない');
        }
      } },
    // 5
    { id: 'time_05', name: '時の歯車', type: 'spell', lineage: 'time', role: 'fuel', rarity: 'common', cost: 0,
      text: '自分の時限カードすべてのカウント-1',
      effects: { onPlay: async function (ctx) { await hastenAll(ctx); } } },
    // 6
    { id: 'time_06', name: '時の前借り', type: 'spell', lineage: 'time', role: 'fuel', rarity: 'common', cost: 0,
      text: 'マナ+3。次の自分のターン、最大マナ-2',
      effects: {
        onPlay: async function (ctx) {
          await ctx.gainMana(3);
          ctx.me.flags.nextMaxManaDelta = (ctx.me.flags.nextMaxManaDelta || 0) - 2;
          ctx.log('次のターンの最大マナ-2');
        }
      } },
    // 7
    { id: 'time_07', name: '時限爆弾', type: 'spell', lineage: 'time', role: 'finisher', rarity: 'common', cost: 1, timed: 2,
      text: '時限2：相手に10ダメージを与える', tags: ['finisher'],
      effects: { onTimed: Fx.dmgOpp(10) } },
    // 8
    { id: 'time_08', name: '未来の手紙', type: 'spell', lineage: 'time', role: 'fuel', rarity: 'common', cost: 0, timed: 2, // 2026-12 工房の調整b: 時限1→2
      text: '時限2：カードを3枚引く',
      effects: { onTimed: Fx.draw(3) } },
    // 9
    { id: 'time_09', name: '一瞬の永遠', type: 'spell', lineage: 'time', role: 'finisher', rarity: 'common', cost: 3, timed: 3, tags: ['extraTurn'],
      // 2026-12 工房の調整b: 「このターン、もう一度攻撃できる」→「時限3：追加ターンを得る」
      text: '時限3：自分は追加ターンを得る',
      effects: { onTimed: async function (ctx) { await ctx.extraTurn(ctx.me); } } },
    // 10
    { id: 'time_10', name: '時間停止', type: 'spell', lineage: 'time', role: 'disrupt', rarity: 'common', cost: 3, reserve: true,
      text: '相手の次のターン、相手のモンスターは攻撃できない', tags: ['disrupt'],
      effects: {},
      reserveHooks: { grants: [{ key: 'cannotAttack', value: true }] } },
    // 11
    { id: 'time_11', name: '足止めの砂', type: 'spell', lineage: 'time', role: 'disrupt', rarity: 'common', cost: 2, reserve: true,
      text: '相手の次のターン、相手の時限カウントは減らず、相手が追加ターンを得る効果は無効になる', tags: ['disrupt'],
      effects: {},
      reserveHooks: { grants: [{ key: 'timedFrozen', value: true }, { key: 'noExtraTurn', value: true }] } },
    // 12
    { id: 'time_12', name: '刻む時の紋章', type: 'crest', lineage: 'time', role: 'engine', rarity: 'common', cost: 2,
      text: '自分のターン開始時、自分の時限カード1枚のカウントをさらに-1',
      effects: { onTurnStart: async function (ctx) { if (ctx.me.timed.length) await hastenOne(ctx); } } },
    // 13
    { id: 'time_13', name: '小さな巻き戻し', type: 'spell', lineage: 'time', role: 'fuel', rarity: 'common', cost: 1,
      text: 'このターンに破壊された自分のモンスター1体を、場に戻す',
      effects: {
        onPlay: async function (ctx) {
          const dead = ctx.me.destroyedThisTurn.filter(function (d) { return d.turn === ctx.game.turn && !d.exiled; }).map(function (d) { return d.uid; });
          const picked = await ctx.pick({ kind: 'graveCard', side: 'ally', count: 1,
            filter: function (c, inst) { return dead.indexOf(inst.uid) >= 0 && DB.get(inst.defId).type === 'monster'; },
            prompt: '場に戻すモンスターを選ぶ' });
          if (!picked[0]) { ctx.log('このターンに破壊されたモンスターは墓地にない'); return; }
          await ctx.reviveFromGrave(picked[0], ctx.me, { triggerSummon: false });
        }
      } },
    // 14
    { id: 'time_14', name: '時喰いの砂時計', type: 'spell', lineage: 'time', role: 'engine', rarity: 'rare', cost: 4,
      text: '追加ターンを得る。墓地に時喰いの砂時計が3枚以上あるなら、このカードを手札に戻す',
      flavor: '砂は落ちきらない。誰かが毎回ひっくり返している。', tags: ['hourglass', 'extraTurn', 'loopPart'],
      effects: {
        onPlay: async function (ctx) {
          await ctx.extraTurn(ctx.me);
          const n = ctx.countZone(ctx.me, 'grave', function (c) { return c.defId === 'time_14'; });
          if (n >= 3 && ctx.card.zone === 'limbo') { ctx.log('砂時計は手札に戻る'); await ctx.returnToHand(ctx.card); }
        }
      } },
    // 15
    // 2026-12 工房の調整: 召喚時、山札から時限カード1枚をコストを払わずに使う。常在：自分のターン終了時、自分の時限カードすべてのカウントを10進める
    { id: 'time_15', name: '刻を統べる竜', type: 'monster', lineage: 'time', role: 'finisher', rarity: 'rare', cost: 7, atk: 6, hp: 6, tags: ['dragon', 'finisher'],
      text: '6/6。召喚時、山札から時限カード1枚を探し、コストを払わずに使う。常在：自分のターン終了時、自分の時限カードすべてのカウントを10進める',
      effects: {
        onSummon: async function (ctx) {
          const cands = ctx.me.deck.filter(function (c) { const d = DB.get(c.defId); return d.timed && d.type === 'spell' && !d.uncastable; });
          if (!cands.length) { ctx.log('山札に時限カードがない'); return; }
          const picked = await ctx.pick({ kind: 'deckCard', side: 'ally', count: 1, filter: function (c2, c) { return cands.indexOf(c) >= 0; }, prompt: 'コストを払わずに使う時限カードを選ぶ', aiHint: 'gain' });
          const c = picked[0] || ctx.rng.pick(cands);
          if (c.zone === 'deck') { await ctx.cast(c, ctx.me); ctx.shuffleDeck(ctx.me); }
        },
        onTurnEnd: async function (ctx, ev) {
          if (ev.who !== ctx.card.owner || !ctx.game.isInPlay(ctx.card)) return;
          const list = ctx.me.timed.slice();
          if (list.length) await ctx.adjustTimed(list, -10, ctx.me);
        }
      } },
    // 16
    { id: 'time_16', name: '未来から来た英雄', type: 'monster', lineage: 'time', role: 'finisher', rarity: 'rare', cost: 0, atk: 4, hp: 4, keywords: ['rush'], timed: 3,
      text: '4/4。速攻。使うと時限3になり、カウントが0になったとき場に出る',
      effects: {} },
    // 17
    { id: 'time_17', name: '巻き戻しの鐘', type: 'crest', lineage: 'time', role: 'engine', rarity: 'rare', cost: 3,
      // 2026-12 工房の調整b: 「戦闘をターン開始時に戻す」→「このターン使って墓地に行ったカード1枚を手札に戻す」
      text: '1ターンに1回、このターン使ったカード1枚を手札に戻す（墓地にあるものだけ）',
      flavor: '鳴らした者だけが、二度目を覚えている。',
      effects: {
        ability: {
          label: '使ったカードを手札に戻す', oncePerTurn: true,
          canUse: function (ctx) { return ctx.game.active === ctx.me.idx && usedThisTurnInGrave(ctx).length > 0; },
          use: async function (ctx) {
            const list = usedThisTurnInGrave(ctx);
            if (!list.length) { ctx.log('このターン使って墓地に行ったカードがない'); return; }
            const picked = await ctx.pick({ kind: 'graveCard', side: 'ally', count: 1, filter: function (c2, c) { return list.indexOf(c) >= 0; }, prompt: '手札に戻すカードを選ぶ' });
            await ctx.returnToHand(picked[0] || list[0]);
          }
        }
      } },
    // 18
    { id: 'time_18', name: '永遠の午後', type: 'field', lineage: 'time', role: 'engine', rarity: 'rare', cost: 3,
      text: 'お互い、時限カードのカウントは1回に2ずつ減る。展開時：カードを1枚引く',
      effects: { scope: 'any', grants: [{ key: 'timedTickRate', value: 2, side: 'any' }], onPlace: Fx.draw(1) } },
    // 19
    { id: 'time_19', name: '時渡りの剣士', type: 'monster', lineage: 'time', role: 'finisher', rarity: 'rare', cost: 3, atk: 3, hp: 2, keywords: ['rush'],
      text: '3/2。速攻。追加ターン中は攻撃力+3',
      effects: {
        onSummon: async function (ctx) { if (inExtraTurn(ctx.game)) await swordsmanBuff(ctx, ctx.card); },
        onTurnStart: async function (ctx, ev) { if (ev.extra || inExtraTurn(ctx.game)) await swordsmanBuff(ctx, ctx.card); }
      } },
    // 20
    { id: 'time_20', name: '歴史改変', type: 'spell', lineage: 'time', role: 'disrupt', rarity: 'rare', cost: 5,
      // 2026-12 工房の調整b: 作り直し。お互いの墓地・除外をすべて山札に戻し、戻した枚数の合計だけ回復
      text: 'お互いの墓地・除外されているカードをすべてそれぞれのデッキに戻す。その後戻したカードの枚数の合計分自分の体力を回復する',
      effects: { onPlay: async function (ctx) {
        const g = ctx.game;
        let total = 0;
        for (let i = 0; i < 2; i++) {
          const p = g.players[i];
          total += ctx.exileIntoDeck(p);
          total += ctx.shuffleGraveIntoDeck(p);
        }
        if (total > 0) await ctx.heal(ctx.me, total); else ctx.log('戻すカードがなかった');
      } } },
    // 21
    { id: 'time_21', name: '時の王冠', type: 'crest', lineage: 'time', role: 'engine', rarity: 'legend', cost: 5,
      // 2026-12 工房の調整b: 「1ターンに1回」をなくした（追加ターンでも5枚使えばまた得る）
      text: '自分のターン終了時、このターンに使ったカードが5枚以上なら、追加ターンを得る', tags: ['extraTurn'],
      effects: {
        onTurnEnd: async function (ctx, ev) {
          if (ev && ev.who !== undefined && ev.who !== ctx.card.owner) return;
          if (ctx.me.playedThisTurn.length < 5) return;
          ctx.log('時の王冠が輝く');
          await ctx.extraTurn(ctx.me);
        }
      } },
    // 22
    { id: 'time_22', name: '時を巡る魔女', type: 'monster', lineage: 'time', role: 'engine', rarity: 'legend', cost: 4, atk: 3, hp: 3,
      // 2026-12 工房の調整b: 攻撃2→3。召喚時、山札の上3枚から魔法1枚を手札に、残りは山札の一番下へ
      text: '3/3。召喚時、デッキの上から3枚を確認してその中から魔法を1枚手札に加える。それ以外のカードはデッキの1番下に戻す。常在：自分の追加ターン開始時、墓地の魔法1枚を手札に戻す',
      flavor: '「また会ったわね」と言われた。初対面のはずだ。', tags: ['loopPart'],
      effects: {
        onSummon: async function (ctx) {
          const top = ctx.lookTop(3, ctx.me).slice();
          if (!top.length) { ctx.log('山札がない'); return; }
          const spells = top.filter(function (c) { return DB.get(c.defId).type === 'spell'; });
          let take = null;
          if (spells.length) {
            const opts = spells.map(function (c) { return { id: String(c.uid), label: DB.get(c.defId).name, card: c }; });
            const id = spells.length > 1 ? await ctx.choose(opts, { prompt: '手札に加える魔法を選ぶ' }) : opts[0].id;
            take = (opts.find(function (o) { return o.id === id; }) || opts[0]).card;
            await ctx.addToHand(take, ctx.me);
          } else ctx.log('上3枚に魔法がなかった');
          const rest = top.filter(function (c) { return c !== take && c.zone === 'deck'; });
          for (let i = 0; i < rest.length; i++) { ctx.game.removeFromZone(rest[i]); ctx.putOnBottom(rest[i], ctx.me); }
          if (rest.length) ctx.log('残り' + rest.length + '枚を山札の一番下に戻した');
        },
        onExtraTurnStart: Fx.recoverFromGrave(Fx.isSpell, '手札に戻す魔法を選ぶ')
      } },
    // 23
    { id: 'time_23', name: '時の果て', type: 'spell', lineage: 'time', role: 'finisher', rarity: 'legend', cost: 5, timed: 3,
      // 2026-12 工房の調整b: 「ライフを1にする」→「現在の半分にする」（端数は切り上げ。ボスも同じ）
      text: '時限3：相手のライフを現在の半分にする（端数は切り上げ）', tags: ['finisher'],
      effects: {
        onTimed: async function (ctx) {
          const opp = ctx.opp;
          const half = Math.ceil(opp.life / 2);
          ctx.log(opp.name + 'のライフは半分になる');
          ctx.setLife(opp, Math.min(opp.life, half));
        }
      } },
    // 24
    { id: 'time_24', name: '時間逆行', type: 'spell', lineage: 'time', role: 'disrupt', rarity: 'legend', cost: 3,
      // 2026-12 工房の調整b: 「戦闘を2ターン前に戻す」→「お互いのライフを、直前の相手のターン開始時の値に戻す」（除外されない）
      text: 'お互いのライフを、直前の相手のターン開始時の値に戻す', tags: ['disrupt'],
      effects: {
        onPlay: async function (ctx) {
          const g = ctx.game;
          const snap = g.turnSnapshotOf(ctx.opp.idx, 0);
          if (!snap || !snap.state || !snap.state.players) { ctx.log('戻れる過去がない'); return; }
          for (let i = 0; i < 2 && g.winner === null; i++) {
            const was = snap.state.players[i].life;
            if (typeof was === 'number' && was !== g.players[i].life) {
              ctx.log(g.players[i].name + 'のライフは' + was + 'に戻った');
              ctx.setLife(g.players[i], was);
            }
          }
        }
      } },
    // 25
    // 2026-12 除去の調整（工房）: 名前を「止まった世界」→「閉ざされた未来」に
    { id: 'time_25', name: '閉ざされた未来', type: 'crest', lineage: 'time', role: 'engine', rarity: 'taboo', cost: 8,
      // 2026-12 工房の調整b: 「ライフを5失う」→「ターン開始時のドローがなくなる」
      text: '相手のターンが来なくなる。自分のターン開始時のドローがなくなる',
      flavor: '時計の針は止まった。心臓はまだ動いている。それが問題だ。',
      effects: {
        grants: [{ key: 'turnsSkipped', value: true, side: 'enemy' }, { key: 'drawPerTurn', value: 0 }]
      } },

    // ================================================================ hidden helper
    // 砂時計の番人が破壊時に置く時限（2026-12 工房の調整b）。コピー扱いなので、発動したあとは消える
    { id: HOURGLASS_TIMED, name: '砂時計の番人の時限', type: 'spell', lineage: 'time', role: 'engine', rarity: 'common',
      cost: 0, timed: 2, oboroOnly: true,
      text: '時限2：手札から時限を持つコスト5以下のカードを1枚、コストを払わずに使う',
      effects: { onTimed: async function (ctx) {
        const ok = function (c) { const d = DB.get(c.defId); return d.timed !== null && d.timed !== undefined && typeof d.cost === 'number' && d.cost <= 5; };
        const cands = ctx.me.hand.filter(ok);
        if (!cands.length) { ctx.log('手札に時限を持つコスト5以下のカードがない'); return; }
        const picked = await ctx.pick({ kind: 'handCard', side: 'ally', count: 1, filter: function (c2, c) { return ok(c); }, prompt: 'コストを払わずに使う時限カードを選ぶ' });
        const c = picked[0] || cands[0];
        ctx.log('砂時計の番人の時限：' + ctx.nameOf(c) + 'をコストを払わずに使う');
        await ctx.cast(c, ctx.me);
      } } }
  ]);
})(globalThis.G = globalThis.G || {});

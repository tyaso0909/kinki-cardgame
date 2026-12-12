(function (G) {
  'use strict';

  // ---------------------------------------------------------------
  // turn.js — battle start (coin toss, hands), turn start/end,
  // extra turns & streak, phantoms vanish, reserves/timed, hazard &
  // forecast state.
  // ---------------------------------------------------------------
  const Game = G.Engine.Game;

  // ---- start ---------------------------------------------------------------
  // マリガン（2026-12-11）: するか・しないかだけ。する場合は手札をすべて山札に戻してシャッフルし、同じ枚数を引き直す
  Game.prototype.mulligan = async function (pIdx) {
    const p = this.players[pIdx];
    if (!p.hand.length) return 0;
    const ctx = this.makeCtx(pIdx, null);
    const choice = await ctx.choose([{ id: 'keep', label: 'このまま始める' }, { id: 'redraw', label: '引き直す' }],
      { prompt: '初期手札：引き直しますか？', mulligan: true });
    if (choice !== 'redraw') { this.addLog(p.name + 'は手札をそのまま始めた'); return 0; }
    const n = p.hand.length;
    while (p.hand.length) { const c = p.hand.pop(); c.zone = 'deck'; c.accum = 0; p.deck.push(c); }
    this.rng.shuffle(p.deck);
    await ctx.draw(n, p, { noModify: true });
    p.drawnThisTurn = 0;
    this.addLog(p.name + 'は手札をすべて山札に戻し、' + n + '枚を引き直した');
    this.emit('mulligan', { who: pIdx, count: n });
    this._ver++;
    return n;
  };

  Game.prototype.start = async function () {
    if (this.phase !== 'setup') throw new Error('game already started');
    // build decks
    for (let i = 0; i < 2; i++) {
      const p = this.players[i];
      const ids = this._initialDecks[i] || [];
      for (let k = 0; k < ids.length; k++) this.addCard(i, ids[k], 'deck');
      if (!this.options.noShuffle) this.rng.shuffle(p.deck);
    }
    // field
    if (this._initialField) {
      const owner = this.options.fieldOwner != null ? this.options.fieldOwner : 1;
      const f = this.createCardInst(this._initialField, owner);
      this.placeInZone(f, owner, 'field');
      this.emit('fieldSet', { who: owner, uid: f.uid, defId: f.defId, initial: true });
    }
    // coin toss
    this.first = this.options.firstPlayer != null ? this.options.firstPlayer : this.rng.int(2);
    this.active = this.first;
    this.addLog('コイントス：' + this.players[this.first].name + 'が先攻');
    this.emit('coinToss', { first: this.first });
    // initial hands
    for (let i = 0; i < 2; i++) {
      const p = this.players[i];
      const n = (p.flags.initialHand != null ? p.flags.initialHand : this.options.initialHand) + (this.status(i, 'initialHandDelta') || 0);
      const ctx = this.makeCtx(i, null);
      await ctx.draw(Math.max(0, n), p, { noModify: true });
      p.drawnThisTurn = 0;
    }
    // マリガン（2026-12-11）: 初期手札を見て、好きな枚数を1回だけ引き直せる（人が操作するプレイヤーのみ）
    if (this.options.mulligan) {
      for (let i = 0; i < 2; i++) if (!this.players[i].isAI) await this.mulligan(i);
    }
    // relic / enemy onBattleStart hooks (first player first)
    await this.fireBattleStart();
    this.phase = 'start';
    this.turn = 0;
    await this.beginTurn(this.first, false);
    return this;
  };

  // onBattleStart: relics (as hook sources), pre-placed cards (sandbox / boss fields), then EnemyDef.onBattleStart.
  Game.prototype.fireBattleStart = async function () {
    const order = [this.first, 1 - this.first];
    for (let k = 0; k < 2; k++) {
      const i = order[k];
      await this.trigger('onBattleStart', { who: i });
      const p = this.players[i];
      if (p.enemyDefId && G.EnemyDB.has(p.enemyDefId)) {
        const edef = G.EnemyDB.get(p.enemyDefId);
        if (typeof edef.onBattleStart === 'function') await edef.onBattleStart(this.makeCtx(i, null), this);
      }
    }
  };

  // ---- turn start ------------------------------------------------------------
  Game.prototype.resetTurnCounters = function (p) {
    p.manaGainedThisTurn = 0; p.manaSpentThisTurn = 0; p.drawnThisTurn = 0;
    p.prevTurnPlayed = p.playedThisTurn; p.playedThisTurn = [];
    p.prevTurnSpells = p.spellsPlayedThisTurn; p.spellsPlayedThisTurn = [];
    p.returnedToHandThisTurn = 0; p.destroyedThisTurn = [];
    p.nextSpellTimes = 1; p.nextSummonTimes = 1; p.nextSpellCostDelta = 0;
    p.lastSpellDefId = null; p.lastSpellUid = null;
  };

  Game.prototype.beginTurn = async function (pIdx, isExtra) {
    const p = this.players[pIdx];
    const opp = this.players[1 - pIdx];
    this.turn += 1;
    this.stats.turns = this.turn;
    this.active = pIdx;
    this.phase = 'start';
    p.turnsTaken++;
    if (this.streak > this.stats.longestStreak) this.stats.longestStreak = this.streak;
    // previous-turn action bookkeeping (歴史改変 uses the previous turn of the OTHER player)
    this.prevTurnActions = this.turnActions; this.turnActions = [];
    this.prevTurnActionSnapshots = this.actionSnapshots; this.actionSnapshots = [];
    this.loop.history = [];
    if (this.loop.detected && this.loop.detected.kind !== 'turn') this.loop.detected = null;
    if (!isExtra) { this.loop.detected = null; this.loop.lastExtraTurn = null; }
    this.resetTurnCounters(p);
    // monsters refresh
    const self = this;
    this.monstersOf(pIdx).forEach(function (m) { m.attacksLeft = self.attacksPerTurn(m); m.exhausted = false; m.flags.attackedTwice = false; });
    this.addLog('――― ターン' + this.turn + '：' + p.name + (isExtra ? '（追加ターン）' : '') + ' ―――');
    this.emit('turnStart', { who: pIdx, turn: this.turn, extra: !!isExtra, streak: this.streak });
    const ctx = this.makeCtx(pIdx, null);
    // mana
    // SPEC: both players start their first turn at max mana 1 — per-turn bonuses (竜の心臓) begin from turn 2,
    // and 「戦闘開始時、マナ+N」 effects arrive as one-time extra mana on that first turn (flags.firstTurnManaBonus).
    const firstTurn = p.turnsTaken === 1;
    let gain = 1 + (firstTurn ? 0 : (this.status(pIdx, 'maxManaGainDelta') || 0));
    if (p.flags.nextMaxManaDelta) { gain += p.flags.nextMaxManaDelta; p.flags.nextMaxManaDelta = 0; }
    p.maxMana = Math.max(0, p.maxMana + gain);
    // 緊急停止（2026-12 工房の調整b）: このターン開始時はマナが回復しない（最大マナは増える）
    const noRefill = !!p.flags.noManaRefillNext; delete p.flags.noManaRefillNext;
    if (noRefill) this.addLog(p.name + 'のマナは回復しなかった');
    else if (this.status(pIdx, 'manaPersists')) p.mana += p.maxMana; else p.mana = p.maxMana;
    if (this.status(pIdx, 'manaDoubleAtStart')) p.mana *= 2;
    if (firstTurn && p.flags.firstTurnManaBonus) { p.mana += p.flags.firstTurnManaBonus; p.flags.firstTurnManaBonus = 0; }
    // 火喰い竜・溶岩の巨竜（2026-12 工房の調整b）: 「次のターン、相手が使えるマナを減らす」
    if (p.flags.nextTurnManaDown) {
      const down = Math.min(p.mana, p.flags.nextTurnManaDown); delete p.flags.nextTurnManaDown;
      p.mana -= down; if (down) this.addLog(p.name + 'の使えるマナ-' + down);
    }
    this.emit('manaChange', { who: pIdx, mana: p.mana, maxMana: p.maxMana, delta: 0 });
    this.addLog(p.name + 'のマナ：' + p.mana + '/' + p.maxMana);
    // chain: reset unless chainPersists, or ライジン left half of it at the end of the last turn; relics may start with chain>0 (雷の欠片)
    if (!this.status(pIdx, 'chainPersists') && !p.flags.chainCarried) p.chain = 0;
    delete p.flags.chainCarried;
    const startChain = this.status(pIdx, 'chainAtTurnStart') || 0;
    if (startChain) await ctx.addChain(startChain, p);
    // 2026-12: 「手札にある間、自分のターン開始時にコスト-N」(def.effects.handCostDownPerTurn)
    for (let i = 0; i < p.hand.length; i++) {
      const hdef = G.CardDB.get(p.hand[i].defId);
      const down = hdef.effects && hdef.effects.handCostDownPerTurn;
      if (down) { p.hand[i].costMod = (p.hand[i].costMod || 0) - down; this.addLog(hdef.name + 'のコスト-' + down + '（手札で時を待つ）'); }
    }
    // reserves set by opponent become active
    await this.activateReserves(pIdx);
    // timed tick
    if (!this.status(pIdx, 'timedFrozen')) {
      const rate = this.status(pIdx, 'timedTickRate') || 1;
      await ctx.tickTimed(p, rate);
    }
    if (this.winner !== null) return;
    // draw (first player skips on turn 1)
    const isFirstTurnOfFirstPlayer = (this.turn === 1 && pIdx === this.first);
    if (!isFirstTurnOfFirstPlayer) {
      let n = this.status(pIdx, 'drawPerTurn');
      if (n === undefined || n === null) n = 1;
      if (p.flags.nextDrawCount !== undefined) { n = p.flags.nextDrawCount; delete p.flags.nextDrawCount; }
      n += this.status(pIdx, 'drawPerTurnDelta') || 0; // 写本の巨像
      if (n > 0) await ctx.draw(n, p);
    } else this.addLog(p.name + 'は先攻のため最初のターンはカードを引かない');
    if (this.checkWin()) return;
    this.phase = 'main';
    // snapshot "start of turn" = after mana/draw, before onTurnStart triggers (巻き戻しの鐘 / 時間逆行 restore here)
    this.pushTurnSnapshot();
    // 時をかける女戦士（2026-12 工房の調整b）: 除外したカード自身が、この人のターン開始時に場に戻る
    const selfBack = p.flags.returnSelfAtTurnStart;
    if (selfBack && selfBack.length) {
      delete p.flags.returnSelfAtTurnStart;
      for (let i = 0; i < selfBack.length && this.winner === null; i++) {
        const inst = this.findCard(selfBack[i]);
        if (!inst || inst.zone !== 'exile') continue;
        if (p.board.length >= this.status(pIdx, 'maxBoard')) { this.addLog(p.name + 'の場はいっぱいだ'); continue; }
        this.removeFromZone(inst);
        this.addLog(G.CardDB.get(inst.defId).name + 'が時を越えて戻ってきた');
        await ctx.summon(inst, p);
      }
    }
    // 朧 that come back at the start of this player's turn
    const back = p.flags.returnAtTurnStart;
    if (back && back.length) {
      delete p.flags.returnAtTurnStart;
      for (let i = 0; i < back.length && this.winner === null; i++) {
        this.addLog(G.CardDB.get(back[i]).name + 'が時を越えて戻ってきた');
        await ctx.summonOboro(back[i], p);
      }
    }
    await this.trigger('onTurnStart', { who: pIdx, extra: !!isExtra, streak: this.streak });
    if (isExtra) await this.trigger('onExtraTurnStart', { who: pIdx, streak: this.streak });
    await this.flushVanish();
    await this.sweepDead();
    this.checkWin();
    void opp;
  };

  // ---- end turn --------------------------------------------------------------
  Game.prototype.endTurn = async function (pIdx) {
    if (this.winner !== null) return { ok: false, reason: 'gameOver' };
    if (this.active !== pIdx || this.phase !== 'main') { this.emit('illegal', { action: 'endTurn', reason: 'notYourTurn' }); return { ok: false, reason: 'notYourTurn' }; }
    const p = this.players[pIdx];
    const ctx = this.makeCtx(pIdx, null);
    this.phase = 'end';
    this.emit('turnEnd', { who: pIdx, turn: this.turn });
    await this.trigger('onTurnEnd', { who: pIdx, turn: this.turn });
    // 炎翼の伝令（2026-12 工房の調整b）: 伝令が出したモンスターはターン終了時に手札に戻る
    const back = this.monstersOf(pIdx).filter(function (m) { return !m.isPhantom && m.flags.returnToHandAtTurnEnd === pIdx; });
    for (let i = 0; i < back.length && this.winner === null; i++) {
      delete back[i].flags.returnToHandAtTurnEnd;
      if (this.isInPlay(back[i])) await ctx.returnToHand(back[i]);
    }
    // hand limit
    if (this.winner === null) await this.enforceHandLimit(pIdx);
    // chain reset (unless 世界を貫く雷); ライジン: it drops to half instead of 0 and stays into the next turn
    if (!this.status(pIdx, 'chainPersists')) {
      if (this.status(pIdx, 'chainHalfCarry')) {
        p.chain = Math.floor(p.chain / 2);
        if (p.chain > 0) { p.flags.chainCarried = true; this.addLog(p.name + 'の連鎖数は半分の' + p.chain + 'が残った'); }
      } else p.chain = 0;
      this.emit('chain', { who: pIdx, chain: p.chain });
    }
    // mana cleared (unless 天井なき空)
    if (!this.status(pIdx, 'manaPersists')) { p.mana = 0; this.emit('manaChange', { who: pIdx, mana: 0, delta: 0 }); }
    // phantoms vanish at the end of their owner's OPPONENT's turn — they attack on the owner's turn and stand
    // (and block, and can be attacked) through the opponent's next turn. A phantom made during this very turn
    // (e.g. 分裂する粘体 splitting while defending) waits for the end of the opponent's next turn.
    const oIdx = 1 - pIdx;
    const op = this.players[oIdx];
    const persistAll = this.status(oIdx, 'phantomsPersist');
    const phs = op.phantoms.slice();
    const octx = this.makeCtx(oIdx, null);
    let vanished = 0;
    for (let i = 0; i < phs.length; i++) {
      if (persistAll || phs[i].persistent) continue;
      if (phs[i].bornTurn != null && phs[i].bornTurn >= this.turn) continue;
      octx.vanishPhantom(phs[i]); vanished++;
    }
    if (vanished) this.addLog(op.name + 'の幻影' + vanished + '体が消えた');
    await this.flushVanish(); // 霧散の書・鏡の魔術師
    // end-of-turn buffs expire
    for (let i = 0; i < 2; i++) this.monstersOf(i).forEach(function (m) {
      m.buffs = m.buffs.filter(function (b) { return !(b.until && b.until.player === pIdx); });
      if (m.flags.tempKw && m.flags.tempKw.until === pIdx) delete m.flags.tempKw;
    });
    // 影の掏摸: 「次の相手のターン終了時まで」のコスト+N は、その人のターンの終わりに消える
    const nowTurn = this.turn;
    for (let i = 0; i < 2; i++) {
      const pl = this.players[i];
      [pl.hand, pl.deck, pl.grave, pl.exile].forEach(function (arr) {
        arr.forEach(function (c) {
          const t = c.flags && c.flags.tempCostUp;
          if (t && t.until === pIdx && t.setTurn < nowTurn) delete c.flags.tempCostUp;
        });
      });
    }
    // reserves targeting this player expire; statuses bound to this turn expire
    await this.expireReserves(pIdx);
    this.expireStatuses(pIdx);
    await this.sweepDead(); // e.g. an until-end-of-turn HP buff ran out on a damaged monster
    // enemy forecast handled by AI; just recompute hazard state here
    this.updateForecastState(pIdx);
    if (this.turnLimit && this.turn >= this.turnLimit && this.winner === null) this.setWinner(null, 'turnLimit');
    if (this.checkWin()) return { ok: true, over: true };
    // next player
    let next = 1 - pIdx;
    let isExtra = false;
    if (p.extraTurns > 0) {
      p.extraTurns -= 1;
      next = pIdx; isExtra = true;
      this.streak += 1;
      this.addLog(p.name + 'の追加ターン！（連続' + this.streak + 'ターン目）');
    } else if (this.status(1 - pIdx, 'turnsSkipped') || this.players[1 - pIdx].skipNextTurn) {
      const o = this.players[1 - pIdx];
      if (o.skipNextTurn) o.skipNextTurn = false;
      next = pIdx; isExtra = true;
      this.streak += 1;
      this.addLog(o.name + 'のターンはスキップされた');
      this.emit('skipTurn', { who: o.idx, skipped: true });
    } else {
      this.streak = 1;
    }
    if (isExtra && !this.loop.running) this.loopCheckExtraTurn(pIdx);
    await this.beginTurn(next, isExtra);
    return { ok: true };
  };

  // ---- hazard & forecast ----------------------------------------------------------
  // hazard(pIdx): threat meter of player pIdx (how close their combo is), 0..100. Uses EnemyDef.hazard tests
  // (or Player.hazard tests set by the sandbox).
  Game.prototype.hazard = function (pIdx) {
    const p = this.players[pIdx];
    const opp = this.players[1 - pIdx];
    let tests = p.hazardTests || null;
    if (!tests && p.enemyDefId && G.EnemyDB.has(p.enemyDefId)) tests = G.EnemyDB.get(p.enemyDefId).hazard;
    if (!tests || !tests.length) return 0;
    let sum = 0;
    for (let i = 0; i < tests.length; i++) {
      try { if (tests[i].test(this, p, opp)) sum += tests[i].weight; } catch (e) { /* defensive: a broken test adds nothing */ }
    }
    // EnemyDef.forecastFromTurn (ループ職人 = 3): the meter stops at 99 — so no forecast, and no loop — until the enemy
    // has started that many turns of its own (forecast at the end of its 3rd turn → the loop comes on its 4th at the earliest).
    if (this.forecastLockLeft(pIdx) > 0) return Math.max(0, Math.min(99, sum));
    return Math.max(0, Math.min(100, sum));
  };
  // How many more of its own turns the enemy must start before it may forecast (0 = no lock).
  Game.prototype.forecastLockLeft = function (pIdx) {
    const p = this.players[pIdx];
    const def = p && p.enemyDefId && G.EnemyDB.has(p.enemyDefId) ? G.EnemyDB.get(p.enemyDefId) : null;
    if (!def || !def.forecastFromTurn) return 0;
    return Math.max(0, def.forecastFromTurn - (p.turnsTaken || 0));
  };

  // AI decides to forecast; engine stores the state and emits events.
  Game.prototype.setForecast = function (pIdx, on, text) {
    const p = this.players[pIdx];
    const was = !!(p.statuses.forecasted && p.statuses.forecasted.value);
    if (on && !was) {
      this.setStatus(pIdx, 'forecasted', true);
      p.forecastText = text || (p.enemyDefId && G.EnemyDB.has(p.enemyDefId) ? G.EnemyDB.get(p.enemyDefId).forecastText : '次のターン、何かが起こる');
      p.forecastCancelled = false;
      this.addLog('【予告】' + p.forecastText);
      this.emit('forecast', { who: pIdx, text: p.forecastText });
    } else if (!on && was) {
      this.clearStatus(pIdx, 'forecasted');
      p.forecastCancelled = true;
      this.addLog('予告は取り消された');
      this.emit('forecastCancelled', { who: pIdx });
    }
    return !!on;
  };

  Game.prototype.isForecasted = function (pIdx) { return !!this.explicitStatus(pIdx, 'forecasted'); };

  // Called after actions and at turn end: emits hazardChange; auto-cancels a forecast when the
  // forecasting player's hazard drops below 100 during the OPPONENT's turn (parts got destroyed).
  Game.prototype.updateForecastState = function (actingIdx) {
    for (let i = 0; i < 2; i++) {
      const p = this.players[i];
      const h = this.hazard(i);
      if (p.lastHazard !== h) { p.lastHazard = h; this.emit('hazardChange', { who: i, hazard: h }); }
      if (this.isForecasted(i) && h < 100 && actingIdx !== i) this.setForecast(i, false);
    }
  };
})(globalThis.G = globalThis.G || {});

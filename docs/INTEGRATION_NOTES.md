# Integration notes (collected from Phase 2 reports — for Phase 3/4 agents)

## Data helpers (js/data/_index.js → G.Data)
- `G.Data.idByName(name)`, `defByName`, `relicIdByName`, `cardsByLineage`, `poolForPacks()` (excludes bossOnly & rarity 'boss'), `tabooCards()`, `bossTrumps(n)`, `bossAuxCards(n)`, `relicsBy(kind)`, `validateAll()`.
- `G.Data.runEffectsOf(relicIds)` → merged flags: `shopDiscount:0.2, hazardEarly:true, revealEnemyHand:1, healAfterBattle:4, hideHazard:true, rewardChoices:-1, noRestHeal:true, mapFog:true`.
- **After every battle** the run must call `G.Data.restoreVault(game)` → `[playerDefIds, enemyDefIds]`; put `[0]` back into the player's deck (蒐集箱 / 盗人の手袋).
- Relics with activated abilities (無限の巾着, 原初の炉): `G.Data.relicAbilities(game, pIdx)` / `G.Data.useRelicAbility(game, pIdx, relicId, targetUids)` — battle UI and AI must surface these (not in `game.getAbilities`).
- Hidden relics: any relic with `hidden:true` / `category:'hidden'` (e.g. `_fx_accel_overdrive_endturn`) must never be shown in UI/codex/rewards. `enemyOnly:true` / `category:'enemy'` relics never go to the player.
- Engine emits `reveal` event `{who, viewer, zone:'hand'|'deck', uids, defIds}`; `statuses.handRevealed` (魔封じの猫) → battle UI should show the enemy hand face-up while set.

## Enemy defs (js/data/enemies.js → G.EnemyDB)
- Bosses carry `isBoss:true, kind:'boss'`; elites `kind:'elite'`; normals `kind:'normal'`.
- Battle UI reads: `name, kind, lineage, introText, teaches, lastWords, winText, diary, forecastText`.
- `G.AI.enemyPlayerConfig(enemyDef, {act, depth, playerDeckIds, prevRunDeckIds})` → player config for `G.Engine.createGame`.

## Battle screen (js/ui/screens/battle.js → G.ui.battle)
- `G.ui.battle.start({game, onEnd(result), enemyDef})`; `result = {won, winner, reason, turns, stats, game}`.
- Human is always player 0, enemy player 1.

## Cards
- `basic_01` 見習いの火球 (事故防止用). Boss aux cards: `rarity:'boss'`, tag `bossAux`, `bossOnly:false` (can be rewarded after the boss). Trumps: `bossOnly:true`.

## AI (js/ai/*)
- `G.AI.takeTurn(game, pIdx, {onStep})` awaits onStep after every action; `G.AI.checkEnrage(game, enemyIdx)` may be called by the UI after player actions. Events: `enrage {who,text}`, `theftCountdown`; `player.flags.turnsUntilTheft`; `inst.residual` (鏡の主 残り香 → dimmed border).
- Hidden relics `relic_boss1..5_enrage` (`hidden:true`).
- `G.Depth.modifiers(depth)` (battle side, consumed by AI) may return `{normalLifeMul, eliteLifeMul, bossLifeMul, mistakeMul, eliteRelics, bossExtraRelics, enrageThreshold}`.

## Phase 3/4 contract (binding)

### G.Save (owned by run agent, js/meta/save.js) — localStorage keys prefixed `kinki.`
```
G.Save.meta() → {
  depth, maxDepthCleared, runsStarted, runsCleared, lineageClears:{accel:n,...},
  codex:{cards:{defId:true}, relics:{id:true}, enemies:{id:true}, diary:{id:true}},
  achievements:{id:isoDate}, records:{maxDamageOneTurn, maxChain, longestLoop, maxDepth, lineageUse:{}, cardUse:{}},
  graffitiCard: defId|null, lastRunDeck:[defIds], unlockedPacks:['gold','dual','taboo'...], settings-free
}
G.Save.updateMeta(fn(meta) => void)   // mutate + persist
G.Save.saveRun(runState) / loadRun() / hasRun() / clearRun()
G.Save.settings.get()/set(patch)       // already consumed by G.ui.settings
G.Save.wipe()
G.Save.exportString() / importString(str)
```
### G.Meta hooks (owned by meta agent, js/meta/*) — run agent calls them if present
```
G.Meta.onRunStart({seed, packs, relic, depth, festival})
G.Meta.onCardObtained(defId) / onRelicObtained(relicId) / onDiaryFound(diaryId)
G.Meta.onBattleEnd(result, {enemyDef, act, run})   // result from G.ui.battle (stats: maxDamageOneTurn, maxChain, longestLoop, won, reason, mirrorBeatenBeforeReflect, ...)
G.Meta.onRunEnd({won, run})                        // depth unlock, records, pack unlocks, lastRunDeck, achievements
G.Depth.modifiers(depth), G.Depth.runModifiers(depth) → {normalLifeMul, eliteExtra:1, shopPriceMul:1.1, sellMul:0.9, packChoices:2, bossLifeMul, startCursedRelic:true, ...} (SPEC 深度 table)
G.Festival.today() → {id, seed, name, rules:{allCostZero, twoFields, startTaboo, doubleLife, allChaosPacks}} ; run accepts `festival` param and applies rules via game.options / statuses.
```
### Run state (owned by run agent) `G.Run` — screens in js/ui/screens/{packopen,map,shop,rest,event,reward,runend}.js
- `G.Run.startNew({depth, festival})`, `G.Run.resume()` → returns next screen name, `G.Run.state` (JSON: act, mapNodes, position, deck[defIds], relics, gold, life, maxLife, seed, rng state, flags, history, stats).
- Diary data: `G.Texts.diary` (owned by meta agent, js/data/texts.js) — `[{id, text, boss?:enemyId}]`, plus `G.Texts.shopLines`, `G.Texts.graffiti`, `G.Texts.loading`.

## Drag-to-play (js/ui/battle_drag.js)
- `G.ui.battleDrag.attach(frame, api)` → detach fn; battle.js builds the api (`dragApi()`), attaches in `build()`, detaches in `teardown()`.
- Hand card dragged up and dropped above the hand → normal play flow (`commitHandCard`: X / hidden-zone picks / multi-targets open their usual UI). Single visible-target cards aim with an arrow and play on the target they are dropped on. Own monsters (and phantom stacks) dragged onto an enemy monster / face → attack. Horizontal swipes on the hand scroll it (hand cards are `touch-action:none`; the module scrolls manually). Taps and long-press detail still work.
- Drags are accepted while the human's own animations are still playing (`S.draining`): the press fast-forwards them, the board is redrawn inside the same pointer dispatch, and battle_drag.js re-finds the live card / target elements by uid (`live()`, `refreshTargets()`). Before this, a 速攻 monster dragged right after its summon did nothing (or opened the detail by long-press).

## 一斉攻撃 (battle.js)
- Action-bar button 「一斉攻撃 ×N」 appears on the human's main phase when ≥1 monster (atk > 0) has `'face'` among its `getAttackers` targets (i.e. no enemy guard blocks the face). Tap → prompt with count and total damage (×attacksLeft) → 攻撃する runs `game.attack(0, uid, 'face')` one by one, re-reading `getAttackers` after each attack (so a guard summoned mid-volley, a win, or a 2回攻撃 monster are handled). Stops on win, when no face attacker remains, or when an attack makes no progress.

## Field card layout (cardview.js / cards.css)
- Field cards render **portrait (5:7)** like every other card everywhere (packs, hand, shop, rewards, codex, deck lists, detail). Identity: squarer corners, full-width horizon "vista" art band (fixed 2.2em, not shrunk by the text fitter), ▮ name marker.
- The old landscape banner is opt-in: `G.ui.renderCard(def, { wide: true })` → `.type-field.wide`. Grid "span 2" special cases for fields were removed. The battle's shared field slot is a chip (`.bt-field`), not a card.

## Hosting note (artifact wrapper)
- When published, the page is wrapped by a host skeleton whose `body` rule sets `color:#000; background:#fff; font:14px system`. `css/base.css` therefore sets color, font and background on **`body`** as well as `html` — never rely on inheritance from `html` alone. Test pages that reproduce the wrapper: scratchpad `qa/_hosted_test.html` + `qa/hosted_scan.js`.

## Sound effects (js/ui/sfx.js → G.ui.sfx)
- All sounds are synthesized with Web Audio (no audio files): `G.ui.sfx.play(name)`; 44 named sounds (`G.ui.sfx.names()`). AudioContext is created on the first pointerdown/keydown (browser autoplay rules).
- Battle: `battle.js` `drain()` calls `G.ui.sfx.battle(type, payload, game)` for every queued event, so sounds stay in sync with animations (card type → summon/spell/crest/field, damage size → hit/hitFace/bigHit, chain ticks rising in pitch + 10/50 milestones, forecast drone, hazard heartbeat, loop/overflow, enrage, win/lose).
- App-wide: soft tap on any button; `ui.modal`/`ui.confirm` open sound; warning toasts → deny; `G.Shop` purchases/sells and reward gold → coins; `G.Run.addRelic` → relic; rest heal/remove. Pack reveals by rarity (packopen.js), run end win/lose (runend.js).
- Settings: `sound` (default on) and `soundVol` (0.3 / 0.6 / 1). The old placeholder key `sfx` is ignored.
- Unlock / recovery: phones only grant audio on a tap's pointerup / touchend / click (a touch pointerdown doesn't count), and iOS suspends ("interrupted") the context on screen lock, calls or app switches. sfx.js resumes on every gesture (any non-running state), starts a 1-sample silent buffer inside the gesture (iOS), retries on returning to the tab, and replaces a context that stays stuck. Live voices are counted with a 5 s cap so a missing `ended` event can never mute everything.

## Hand scrolling & card preview (battle.js / battle_drag.js / battle.css)
- The hand keeps its scroll position across redraws (`swap()` copies `scrollLeft`); it used to jump back to the first card after every action.
- Swipes follow the finger, then glide with the release speed and settle with a card edge at the left (`G.ui.battleDrag.glideTo / pageHand / snapPos`). CSS scroll-snap is off (it fought the manual scrolling). The hand can be swiped at any time, also on the enemy's turn. Mouse wheel over the hand scrolls it sideways (PC).
- `.bt-handnav` (same grid area as the hand): ‹ › page buttons + edge fades when more cards are off-screen that way, and a bar with 「手札 N枚」 and a thumb showing the visible part.
- Tapping a hand card shows `.bt-peek`: the card at large size (full text) above the hand / my strip, with the reason when it can't be played. The prompt bar keeps the buttons; tapping the preview closes it. It is removed by `clearMode()` (drags, target modes, etc.).

## 2026-11 additions: keywords, 45 cards, stat auras (cards_ext.js)
- Keywords (ids → JP): `ward` 加護 (opponent effects can't choose it: `Game.isWardedFrom(inst, actorIdx)` filters `ctx.candidatesFor` and play-time targets; global "all" effects still apply), `untouchable` 不可侵 (left out of `attackTargetsFor`, never a guard), `double` 連撃 (`Game.attacksPerTurn(inst)` = 2, used at summon and turn start), `pierce` 貫通 (attack that destroys a monster sends `atk − hpBefore` to its owner). UI: `G.ui.KEYWORDS` (chips + card-detail glossary), board badges `.bt-kwb`.
- New statuses (sum): `handLimitDelta`, `monsterAtkDelta`, `atkPerHandCard`, `curseShrink` (side 'enemy': −1/−1 per 5 curse). `def.effects.dynamicStats(game, inst)` adds to atk/hp (マナの巨人; `def.xStats` makes cards show X/X off the board). All folded in by `Game.statAura`.
- `Game.sweepDead()` destroys monsters at HP ≤ 0 after every action, at turn end (buff expiry) and after turn-start triggers.
- Max mana has no cap (by design).
- 突進 `charge`: on its summon turn (without 速攻) a monster may attack monsters only — `Game.attackTargetsOf(pIdx, inst)` (used by getAttackers, attack(), loop replay); `canAttackWith` is false when no enemy monster can be attacked.
- 朧 (oboro): `ctx.createOboro(defId, who, 'deck'|'deckTop'|'hand', {costMod})` makes a normal card (not isCopy: it goes to the grave etc.) flagged `inst.oboro`; `G.Data.restoreVault` skips it, so it never reaches the run deck. UI: `.card.oboro` (朧 mark, hazy), board badge, card-detail term (`G.ui.TERMS`).

## Dragons (cards_dragon.js, 26 cards; `def.set = 'dragon'`)
- 竜 = `tags: ['dragon']` → 竜 chip + card-detail term. `Game.isDragon(inst)`.
- Effective keywords: `Game.keywordsOf(inst)` / `hasKeyword` merge printed keywords, this-turn keywords (`inst.flags.tempKw` set by `ctx.addKeywordsThisTurn`, removed at that turn's end) and granted ones (`dragonWard` 竜の盟約, `phantomRush` 禁忌の万華竜). Ward/double checks go through hasKeyword.
- `def.effects.attackCondition(game, inst)` gates canAttackWith (封じられし古竜).
- 禁忌の竜: `def.uncastable` (canPlayCard → 'uncastable', cost shown ∞; free-summon effects skip them) and `effects.handAbility` — `getAbilities`/`useAbility` include hand cards. The ability picks 2 same-lineage monsters (`TABOO_COST`; was 4 until 2026-11-16) with `ignoreWard: true` (either side, phantoms count), destroys them and summons a 朧 copy. UI: hand card glows with a 効果 badge; tapping it offers the ability in the prompt bar. Text uses the term 禁忌召喚（〇〇2体） explained in G.ui.TERMS. 禁忌の万巻竜 (cycle_34): draw 5, then damage = own hand ×3 (it no longer mills the enemy).

## Enemy decks: new cards, dragon elites, deck-out fix (2026-11)
- Normal enemies used to lose by decking themselves (15 cards + many draw/mill cards; ~65% of simulated normal fights ended that way). Now: act 1 normals 15 cards (見張りの石像 20), act 2–3 normals 20 (名もなき挑戦者 builds 20), and fewer draw/mill cards (水鏡の占い, 未来の手紙, 知識の泉水, 血の契約, 沈む書庫…).
- AI (`js/ai/ai.js`): `evaluate` treats an empty own deck as almost a loss (−400; −90 at 1 card, −35 at 2). Unsimulated picks (sim budget spent) are verified and refused when worse than ending the turn. Deliberate mistakes never pick an option 100+ worse than the best. `handleLoop` caps a loop that draws so one card stays in the deck.
- Three dragon elites (one per act): 竜笛の巫女 (act 1, 38), 鏡鱗の竜騎士 (act 2, 78), 古竜の墓守 (act 3, 125). Trumps 竜笛 / 竜騎士の号令 / 竜墓の鐘 (cards_boss.js, elite7–9), enemy relics 竜笛の首飾り / 竜騎士の兜 / 竜骨の数珠, combos elite_flute / elite_dragoon / elite_tomb.
- Enemies never use 禁忌 (taboo/uncastable) cards nor 不可侵の巨神・終末の獣・縮小の呪文・巨人化の秘薬・竜狩りの大弩・重力の谷 (tests/enemy_dragon.test.js).
- 2026-11: the run's first pack choice never offers 妨害パック (`G.Packs.offer` option `exclude`); it can appear from the 2nd pick on.
- 2026-11: 火種の子竜 gains +X/+X where X = its own cost (printed 0 + costMod), via dynamicStats; the battle hand shows real stats for dynamicStats monsters.

## 願いの魔神 (2026-11)
- gen_46 願いの魔神: generic legend monster, 3 mana 1/1. On summon it offers 3 cards (from different categories) and adds the picked one to hand as 朧. Inspired by Hearthstone's Zephrys the Great, without the no-duplicates condition.
- Logic in `js/ai/wish.js` (`G.Wish.offers(game, pIdx)`, `G.Wish.POOLS`). Categories: リーサル / 単体除去 / 一掃 / 回復 / 守り / 手札補充, each with a hand-picked pool. Every candidate is tried on a private clone with the AI simulator (`AI.simulate`, now exported) using AI choosers on both sides (the real players' choosers must never be called); リーサル only when the card plus face attacks actually wins this turn; 守り reads the opponent's threats (keys, timed cards, loops, extra turns, chain, crests, board damage). Clones made by `AI.simulate` and the wish carry `_sim = true`, where the wish takes a cheap fixed answer (no nested searches).
- UI: `ctx.choose` options that carry `card` render as cards with a category caption (`.bt-pickcap`).

## 回復カード: 吸命 / 血吸いの騎士 / 再生の秘術 (2026-11)
- New keyword `lifesteal` (吸命): in `P.damage`, damage whose `source` is a card with that keyword heals the source's owner by the amount dealt (overkill included, capped at max life). Covers attacks, counter-damage, 貫通 and the monster's own effect damage. Listed in `ui.KEYWORDS`; board badge `.kwb-lifesteal`.
- gen_47 血吸いの騎士 (generic rare, 3 mana 3/3, 吸命). gen_48 再生の秘術 (generic rare spell, 3 mana: heal floor(lost life / 2)); added to the 願いの魔神 回復 pool.

## Draw loops (2026-11)
- `stateHash(relaxed)`: with `relaxed`, the active player's hand contents and deck size are ignored. `loopAfterAction` checks the strict hash first, then the relaxed one; a match on the relaxed hash with identical action cycles is a draw loop (`loop.detected.relaxed = true`), e.g. 終わりなき頁＋火種 or 永劫の書＋火種. Playing several copies from hand is still not a loop (the grave grows).
- `runLoop` on a relaxed loop measures the cards drawn per pass and stops (reason `deck`) before a pass would draw from an empty deck. The UI offer says 「同じ手順が繰り返されている」 and the end banner 「山札が尽きる前に止めた」.

## 一斉攻撃 with extra attacks (2026-11 QA fix)
- `Game.prototype.attacksRemaining(inst)`: attacksLeft plus the one extra attack 一瞬の永遠 (`attackTwice`) grants after the next attack. The 一斉攻撃 preview counts swings with it.
- `onAllOut` treated "attacksLeft unchanged after an attack" as no progress and stopped; under 一瞬の永遠 the attack is given back once, so the volley halted after the first swing. Progress is now "the attack was recorded" (`turnActions` grew).

## Prompt closes on an outside tap (2026-11)
- `setPrompt` remembers the onClick of a やめる／閉じる button as `S.promptCancel`. A click on the battle frame that is not on a button, card, face, the prompt bar, the hand guide, the action bar or the log calls it (same as pressing やめる; target modes also run their onCancel). Prompts without such a button (mandatory picks) are unaffected.

## Single-target picks ask the human (2026-11)
- `P.pick` used to resolve automatically when the candidates exactly filled the count. For a human chooser owner (`!isAI` and not a simulation clone) it now always asks, so a lone target is still chosen by tapping it. AI players keep the shortcut. (Card targets chosen before play already always asked.)

## 2pickモード（js/run/twopick.js / js/ui/screens/draft.js）
- メニュー「2pickラン」→ 深度選択 → `G.Run.startNew({mode:'twopick'})`（phase `draft`）。マップ・敵・遺物・深度補正は通常ランと同じで、初期デッキの作り方だけが違う。
- 1回のピック：7系統（加速・循環・複製・連鎖・時間・終焉・汎用）から重複なしで4系統を選び、各系統2枚（別カード）の組を出す。1組を取る（2枚）×15回＝30枚。
- レア度：奇数回はコモン2枚、偶数回はレア2枚、5回目と15回目はコモン＋伝説。各カードが個別に一段上がる確率：コモン→レア10%、レア→伝説6%、伝説→禁忌1%（`G.TwoPick.UPGRADE`）。
- 引き直し：1ドラフトで3回。4組すべてを同じスケジュールで引き直す（`G.Run.draftReroll()`）。
- 15回目の後は `phase 'packopen'` に戻り、取った組の系統（汎用以外）で `G.Packs.starterRelicOffer` → 既存の初期遺物画面。
- 記録：`meta.twoPick = {runs, clears, bestAct(4=踏破), maxDepthCleared, lastDeck}`。2pickのランでは通常の runsStarted / runsCleared / 深度の自動前進 / maxDepthCleared / lineageClears / パック解放 / ラン単位の称号判定を動かさない。図鑑登録・戦闘単位の記録（1ターン最大ダメージ等）・戦闘中の称号は共通。
- 途中のパック入手（報酬・ショップ）は通常どおりパック。
- テスト：tests/twopick.test.js。

## 終末への門と鍵まわりの再調整
- 新カード doom_37「終末への門」（終焉・コモン・2）。プレイヤーごと・戦闘ごとの使用回数 `player.flags.gateUses` で効果が変わる。
  - 1回目：終末の鍵・第一〜第五（doom_05/06/07/14/21）の朧を1枚ずつ山札に混ぜる（`G.DoomGate.open`）。
  - 2回目以降：2枚引き、手札を1枚選んで捨てる。複製で二重に発動した分も回数に数える。
- 鍵1〜5は `oboroOnly: true`。`CardDB.pool` と `Data.cardsByLineage` から外れるので、パック・報酬・ショップ・2pickには出ない。
  - 図鑑は門を手に入れたとき `def.related` で鍵5枚も登録する（`Meta.onCardObtained`）。
- 鍵の効果を変更：第二＝相手のモンスター1体に3ダメージ、第四＝墓地の魔法1枚を手札に、第五＝山札の鍵1枚を手札に。
- 骨の祭司＝山札のランダムな魔法1枚を手札に（ライフ消費なし）。封印の解放者＝山札の紋章1枚を手札に（万能鍵ではなくなった）。
- 封じられし古竜：自分の墓地が10枚以上で封印解除（`inst.flags.unsealed`、一度解けたら戻らない）。
  - 新しいエンジンのトリガー `onCardToGrave`（どこからでも墓地に置かれたとき。`ev.who` は墓地の持ち主）で、その場で解除する。
- 削除：古の封印庫（doom_18）、封印の巨像（doom_28）。古いセーブのデッキにあれば `Run.resume` で取り除く。
- 遺物：骸骨の鍵束＝戦闘開始時、門の朧を手札に。埃をかぶった鍵束（蒐集者）＝門を1回使った状態で始まる。
- 蒐集者：蒐集の目録はコスト3→5で「墓地のカード1枚を手札に」、最後の展示はコスト5→6。
  - デッキの鍵6枚は門6枚に、封印の巨像は終焉を告げる騎士に置き換え。
- 古竜の墓守：鍵3枚を門3枚に置き換え。
- シミュレーション（ランダムなパックのAIデッキ相手に30戦）：蒐集者は27勝→19勝、古竜の墓守は29勝→30勝。

## カードの見た目（2026-11 案C）
- イラストがカード全面（`.card-art` が全体を覆う。絵がまだないカードは系統色の背景＋種類のシルエット）。
- 左上のコストの丸の横に名前の帯（`.card-plate`）。大きい表示（size l）では帯に「種類・系統・レア度」の行も入る。
- 中・大（size m / l）は下側に効果の文章の帯（`.card-panel`、どのカードもカードの高さの33%で同じ大きさ。イラストがカードの約半分になる）を重ね、モンスターの攻撃（赤い四角）・体力（緑の丸）は帯の上の角に置く。文章が入りきらないときは文字が小さくなる（`fitCardText`）。
- 小（size s、スマホの手札など）は文章なし。名前の帯・イラスト・攻撃と体力。モンスター以外は下に「魔法」などの種類を出す。
- 場のモンスターも手札と同じ形（名前の帯・イラスト・攻撃と体力）。コストは出さず、名前の帯がカードの幅いっぱいになる（`.no-cost`）。
- フレーバーテキストはカードには載せず、詳細表示でカードの下に出す。詳細表示のカードは大きくし、効果の文章はカードの中で読む。
- 枠の金属色はレア度（コモン＝銅、レア＝銀、伝説＝金、禁忌＝紫、ボス＝赤い鎖）。

## カード工房の採用41枚（2026-11-18） — js/data/cards_workshop.js
- ids: accel_40–42, cycle_35–42, copy_36–44, chain_36–42, time_36–42, doom_38–43, gen_49. Hidden helper `time_tok01`（大魔導士の時限魔法: oboroOnly, non-project id → never in packs/codex）.
- Lineage counts after this (player cards): 加速・循環・連鎖・時間 42, 終焉 41 (incl. the 5 keys), 複製 44, 汎用 50.
- New engine pieces:
  - `effects.onSelfToGrave(ctx, {from, prevZone, reason})` fires from `ctx.toGrave` after `onCardToGrave` (墓地に送られた時シリーズ). `from` is the zone it left ('hand' discard / 'deck' mill / 'limbo' after destroy or resolve). 墓より這い出る屍竜 only reacts to hand/deck.
  - Phantom disappearance is queued by `ctx.vanishPhantom` and fired as `onPhantomVanished {card, who}` by `Game.flushVanish()` — called by `ctx.consumePhantom`, at the end-of-turn vanish, after every action and at the end of `beginTurn`. Destroyed phantoms don't count.
  - `effects.graveAbility` (枯れない花の戦士): `getAbilities` also scans the grave (`Game.abilityOf(inst)` picks hand/grave/in-play ability); `noGravePlay` (封じの番兵) stops it. UI: the card shows in the hand row with a 効果 badge (`battle_hud.hand`).
  - `ctx.summonOboro(defId, who)` (スケルトンキング・時をかける女戦士); `player.flags.returnAtTurnStart` → summoned as 朧 at that player's next turn start (before onTurnStart).
  - Statuses: `timedMultiplier` (effectTimes 'timed'; 年老いた大魔導士), `dragonGuard`, `allCharge` (keywordsOf), `chainHalfCarry` (endTurn halves the chain and `flags.chainCarried` skips the next reset; ライジン). `attackTargetsFor` now uses `hasKeyword(m,'guard')` so granted 守護 counts.
  - `onTimedFired` ev gains `times` (時告げの鐘撞き deals 2 per firing).

## 2026-11〜12 の調整（作業環境の入れ替えで消えたメモの作り直し）

公開中のゲーム（1796542275-9ecf）からコードを取り戻したあと、テストとこのメモを作り直した。

- **ボスまわり:** 鏡の主の体力 200→175、蒐集者 50→75。ループ職人は `forecastFromTurn: 3`（3ターン目までは危険度が99で止まる）。職人の作業台は「自分の3ターン目の開始時」。奪われた砂時計は使ったあと除外。もう一人の挑戦者は、映したコピー同士で映し合わない（`challengerMirrored`）。
- **曇った姿見:** お互い、山札が初めて尽きたときに墓地を山札に戻して切り直す（状態 `reshuffleOnEmpty`、`p.flags.reshuffledOnEmpty`）。
- **工房の既存カードの調整40件:** コメント `// 2026-12 工房の調整:` が目印。仕組みとして `p.stats.manaGained`（効果で得たマナ）、`p.manaSpentThisTurn`、`inst.paidCost`、`def.effects.handCostDownPerTurn`（手札にある間、毎ターン開始時にコスト-1）、状態 `drawPerTurnDelta`、`inst.flags.tabooSacCost` を追加。テストは tests/adjust_2026_12.test.js と各系統のテスト。
- **除去の調整30件:** コメント `// 2026-12 除去の調整（工房）:` が目印。
  - 「相手のモンスター1体か相手に」: 焦熱解放・言霊の洪水・群れ火の蜥蜴（`Fx.dmgMonsterOrFace`。選ばなければ相手に。AIはとどめになるときは相手）。
  - 忘却の波は予約魔法の `effects.onCast` で、使ったときに相手のモンスター1体を手札に戻す。
  - 重力の谷は攻撃するときだけ、そのターンの終わりまで-2（状態 `attackAtkPenalty`）。呪詛の重みは呪詛3つにつき-1/-1。
  - 世界の再創造は除外せず、全部を持ち主の山札に戻してシャッフル。5枚引いてマナ+5。最大マナ・ライフ・呪詛はそのまま。
  - 止まった世界 → 閉ざされた未来（time_25）。
  - テストは tests/removal_2026_12.test.js。
- **プレイヤーの最大ライフ:** 40→50（2026-12-08、docs/DEVIATIONS.md）。

## 工房の案の実装（調整b、2026-12-12）

カード案工房で「案」になっていた128件（既存カードの調整。同じカードに2案あったものは確認して1つに）を実装した。コメント `// 2026-12 工房の調整b:` が目印。解釈で迷ったものはその場で確認した（下の「確認した解釈」）。テストは tests/adjust_2026_12b.test.js と各系統のテスト。

- **新しい仕組み（エンジン）:**
  - `ctx.reduceNextTurnMana(who, n)` → `p.flags.nextTurnManaDown`。その人の次のターン開始時、マナが回復したあとにNを引く（火喰い竜は支払ったコスト分、溶岩の巨竜は3）。
  - `p.flags.noManaRefillNext`: 次のターン開始時にマナが回復しない（最大マナは増える。緊急停止）。
  - `m.flags.returnToHandAtTurnEnd = pIdx`: そのプレイヤーのターン終了時（onTurnEnd の直後）に手札に戻る（炎翼の伝令が出したモンスター）。
  - 常在オーラ `def.effects.auraFor(game, src, inst) → {atk, hp, keywords}`（`Game.auraOf`、statAura と keywordsOf が読む）。原初の焔竜（自分の他の竜に速攻と+3/+3）・草原（お互い、元のコスト3以下の攻撃力+1）。
  - 状態 `curseGiveBonus`（sum）: `ctx.addCurse` で相手に付与するとき+N（呪いの刻印）。
  - 状態 `spellsReturnToDeckTop`（永劫の書）、`gravePlayedToDeckBottom`（終わりなき頁：墓地から使った魔法は山札の一番下へ。`inst.flags.graveToDeckBottom`）。`spellsReturnToHand` は今は使うカードがない（テスト用の紋章でだけ見ている）。
  - `inst.flags.playedTurn`: playCard / cast（コピー以外）で使ったターンを記録（巻き戻しの鐘）。
  - `inst.flags.tempCostUp = {amount, until, setTurn}`: 手札にある間だけコスト+N、`until` のプレイヤーのターン終了時に消える（影の掏摸）。
  - `def.effects.exileWhatItDestroys`: そのモンスターが source の破壊は墓地ではなく除外（虚無の顎）。
  - `inst.flags.ownerDamageOnDeath`: 破壊されたら、その攻撃力の分だけ持ち主がダメージ（もう一人の挑戦者）。
  - `p.flags.returnSelfAtTurnStart`（uid の配列）: 除外したカード自身を次の自分のターン開始時に場に戻す（時をかける女戦士）。
  - `ctx.exileIntoDeck(who)`・`ctx.graveCardsIntoDeck(cards, who)`。
  - 隠しカード `time_tok02`（砂時計の番人の時限。oboroOnly・コピー扱いで、発動したら消える）。
- **作り直したカード:** 巻き戻しの鐘（このターン使って墓地にあるカード1枚を手札に）・歴史改変（お互いの墓地と除外を山札に戻し、戻した枚数だけ回復）・時間逆行（お互いのライフを直前の相手のターン開始時に戻す。除外されない）・一瞬の永遠（時限3：追加ターン）・静電気・雷の器・循環する水流・死者の力・呪いの刻印・時告げの鐘撞き（紋章に）など。ターン開始時のスナップショットは時間逆行がライフを読むためだけに残っている。
- **確認した解釈:** 雷鳴の残響は攻撃2（ダメージ1のまま）／未来の手紙はコスト0・時限2／もう一人の挑戦者の反動は持ち主（鏡の主）が受ける／破壊錬金術の幻影は強化も写す（文言だけ整理）／呪いの刻印は常に「相手に呪詛を付与するたび+1」／死者の国は「1つ前の自分のターンに破壊された自分のモンスター」だけ戻る（相手のターン中に破壊されたものは戻らない）／時間逆行は直前の相手のターン開始時のライフ・除外なし／巻き戻しの鐘は墓地にあるものだけ／砂時計の番人は「時限2：手札から時限を持つコスト5以下のカードを1枚コストなしで使う」を置く／死者の力は墓地のモンスター1体につき+2/+1／循環する水流の5枚は自分で選んでシャッフル／時の果ては切り上げ（ボスも同じ）／時戻しの機械人形の「召喚時マナ+4」は消す／終わりなき頁で山札の下に行くのは魔法だけ／封じられし古竜は墓地が10枚以上のあいだだけ攻撃できる。
- **こちらで決めたこと（案の文から素直に読んだもの）:** 火喰い竜・溶岩の巨竜の「使えるマナを減らす」は次のターン開始時のマナ（最大マナは減らない）／禁忌の劫火竜のダメージは自分のターン終了時、相手に、そのターン効果で得たマナ分／炎翼の伝令が出したモンスターが戻るのは自分のそのターンの終了時／写し取りの杯は工房のメモどおり「自分の最大マナの方が多いときは使えない」を本文にも書いた／鏡界の女王の召喚時の幻影は女王自身を選べない（女王どうしで出し合い続けないため）／草原の「元のコスト」は印刷のコスト（Xは0）／千の仮面は選んだ1体の幻影を「自分の場（幻影を除く）のモンスター1体につき2体」。

## BGM（2026-12-13）

- `js/ui/bgm.js` が `G.ui.bgm` を作る。`app.js` の `show()` が画面ごとに `forScreen(name)` を呼ぶ。
  - タイトル画面 → `static`（砂嵐の音だけ、`tools/bgm/title_static.py`。ブラウザの決まりで最初のタップまでは鳴らないことがある）。メニュー・設定・図鑑・記録・祭・カード一覧 → `title`（封印の子守歌・アナログホラー版）
  - 戦闘 → `battle`（静かな駆動）。エリート戦（enemyDef.tier === 'elite'）→ `elite`（重圧、`tools/bgm/elite_a.py`）。ボスは `BOSS_TRACK`（敵 id → 曲）に専用曲があればそれ：ループ職人 → `boss_loop`（無限機構、`tools/bgm/boss_loop_a.py`）、蒐集者 → `boss_collector`（標本室のワルツ、`tools/bgm/boss_collector_a.py`）、ストームの魔術師 → `boss_storm`（雷雲の螺旋、`tools/bgm/boss_storm_b.py`）、時間泥棒 → `boss_time`（盗まれた秒針、`tools/bgm/boss_time_a.py`）、鏡の主 → `boss_mirror`（鏡の玉座、`tools/bgm/boss_mirror_a.py`）。表にないボスは通常戦闘と同じ
  - パック開封・ドラフト・マップ（ルート選択）・イベント・休憩 → `explore`（禁域の星図）
  - 戦闘に負けた瞬間 → `defeat`（禁域の口、約16秒・一度だけ。`once`）。ランの終わりの画面でも最後まで鳴らし、あとは無音。負けたときも効果音のジングルは鳴らさない
  - ショップ → `shop`（黒い天幕、`tools/bgm/shop_a.py`）
  - 戦闘に勝った瞬間（'win' の合図、finish() でも念のため）→ `victory`（宝物庫の灯）。前奏のファンファーレから始まり、報酬画面ではそのまま本体がループする。
    勝ったときは効果音の勝利ジングルを鳴らさない（BGM を切っているときは鳴らす）。前奏つきの曲は毎回頭から（`introSamples`、`tools/bgm/victory_b.py`）。
  - 同じ曲に戻ったときは、前に止めた位置の続きから流す
  - それ以外の画面（マップ・ショップなど）→ 止める（ゆっくり消える）
- 効果音と同じ AudioContext（`ui.sfx.audio()`）で鳴らす。効果音を切っていても BGM が有効なら最初のタップで起こす。
- 設定: `bgm`（既定 true）、`bgmVol`（既定 0.5、小 0.25 / 中 0.5 / 大 0.8）。
- 曲ファイル `audio/bgm/*.mp3` は `tools/bgm/` のスクリプトで合成し、`tools/bgm/pack.py` で目印＋前後の継ぎ足しを付けた形にしてある。
  MP3 の頭の余分な無音を目印で測ってループ位置を決めるので、継ぎ目なく回る。
- 戦闘曲とマップ曲は低音が大半を占めていて、ノートPCやスマホのスピーカーではほとんど聴こえなかったため、
  `tools/bgm/master.py` で低音を抑えて（戦闘: 220Hz 以下 -15dB・1.8kHz +4dB、マップ: 160Hz 以下 -7dB）、耳で感じる大きさ（LUFS）をそろえた。
  例: `python3 master.py battle_normal.wav battle_m.wav --shelf-hz 220 --shelf-db -15 --presence-hz 1800 --presence-db 4 --lufs -17`
- 戦闘のカードは絵（img）の部分を押してもドラッグできる（絵は pointer-events:none・draggable=false、戦闘画面でブラウザ自身のドラッグを止める）。
- 図鑑に「BGM」タブ（`codex.js` の bgmTab）。曲の一覧は `ui.bgm.catalog()`。曲が実際に流れ始めたとき `G.Save` のメタデータ `bgmHeard` に記録し、
  一度流れた曲だけ聴ける（まだの曲は「？？？」。ボス曲は場面も「ボス戦」とだけ出す）。押すと再生、もう一度押すと図鑑の曲（封印の子守歌）に戻る。

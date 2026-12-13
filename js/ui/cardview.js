/* 禁域 — js/ui/cardview.js
   Card rendering.
   G.ui.renderCard(defOrInst, { size:'s'|'m'|'l', onClick, selectable, selected, holdDetail (long-press → detail),
                                showCost (default true), faceDown, count, disabled })
   G.ui.cardDetail(defOrInst) → Promise (modal)
   G.ui.lineageMeta(lineage) → { name, glyph(), color }
   G.ui.lineageGlyph(lineage, attrs) → svg element
   G.ui.labels: JP names for type / rarity / role / lineage
*/
(function (G) {
  'use strict';
  const ui = (G.ui = G.ui || {});
  const h = ui.h;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  // ---------- labels ----------
  const LINEAGE = {
    accel:   { name: '加速', theme: '炎と竜' },
    cycle:   { name: '循環', theme: '水と書庫' },
    chain:   { name: '連鎖', theme: '雷' },
    time:    { name: '時間', theme: '時の魔術' },
    copy:    { name: '複製', theme: '幻影' },
    doom:    { name: '終焉', theme: '死霊と古の封印' },
    generic: { name: '汎用', theme: '' },
    boss:    { name: 'ボス', theme: '切り札' },
  };
  const TYPE = { monster: 'モンスター', spell: '魔法', crest: '紋章', field: 'フィールド' };
  const RARITY = { common: 'コモン', rare: 'レア', legend: '伝説', taboo: '禁忌', boss: 'ボス専用' };
  const ROLE = { engine: 'エンジン', fuel: '燃料', finisher: '出口', disrupt: '妨害' };
  const RARITY_PIP = { common: '・', rare: '◆', legend: '◆◆', taboo: '◆◆◆', boss: '鎖' };

  // ---------- glyphs (24×24 paths, stroke-based so they tint via currentColor) ----------
  const S = 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
  const GLYPH = {
    // flame
    accel: `<path d="M12 2.5c1 3 4.5 4.5 4.5 9a4.5 4.5 0 0 1-9 0c0-1.5.6-2.7 1.4-3.6.1 1.4.8 2.3 1.6 2.6-.6-2.3.2-5.3 1.5-8z" ${S}/><path d="M12 21.5c-4.5 0-7-2-7-4.5" ${S} opacity=".5"/>`,
    // drop with wave
    cycle: `<path d="M12 2.5c3 4 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 3-7 6-11z" ${S}/><path d="M8.5 14.5c1 1 2.3 1 3.5 0s2.5-1 3.5 0" ${S}/>`,
    // bolt
    chain: `<path d="M13.5 2.5L5.5 13.5h6l-1 8 8-11.5h-6z" ${S}/>`,
    // hourglass
    time: `<path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9" ${S}/><path d="M9.5 19.5h5" ${S} opacity=".6"/>`,
    // mirror (two overlapping frames)
    copy: `<rect x="4" y="5" width="10" height="14" rx="1.5" ${S}/><path d="M9 3h10.5v14.5" ${S} opacity=".55"/><path d="M7 15l4-6" ${S} opacity=".7"/>`,
    // skull
    doom: `<path d="M12 2.5a7.5 7.5 0 0 0-7.5 7.5c0 2.8 1.4 4.6 3 5.6V19h9v-3.4c1.6-1 3-2.8 3-5.6A7.5 7.5 0 0 0 12 2.5z" ${S}/><circle cx="9.3" cy="10.5" r="1.4" fill="currentColor"/><circle cx="14.7" cy="10.5" r="1.4" fill="currentColor"/><path d="M10 19v2.5M14 19v2.5" ${S}/>`,
    // four-point star
    generic: `<path d="M12 2.5l2.2 7.3 7.3 2.2-7.3 2.2L12 21.5l-2.2-7.3-7.3-2.2 7.3-2.2z" ${S}/>`,
    // crown with chain
    boss: `<path d="M4 17l-1.5-9 5 3.5L12 5l4.5 6.5 5-3.5L20 17z" ${S}/><path d="M5 20.5h14" ${S}/><circle cx="8" cy="20.5" r="1.2" fill="currentColor"/><circle cx="12" cy="20.5" r="1.2" fill="currentColor"/><circle cx="16" cy="20.5" r="1.2" fill="currentColor"/>`,
  };
  // type-specific art silhouettes — one icon per card type (the lineage shows in the frame colour and the corner mark)
  const TYPE_ART = {
    // horned beast head
    monster: `<path d="M6.5 3.5l1.8 4.2M17.5 3.5l-1.8 4.2" ${S}/><path d="M12 6.5c-3.4 0-5.6 1.3-5.6 3.6 0 1 .3 2.2.6 3.2.7 2.6 1.6 5.2 5 6.7 3.4-1.5 4.3-4.1 5-6.7.3-1 .6-2.2.6-3.2 0-2.3-2.2-3.6-5.6-3.6z" ${S}/><path d="M8.9 11.6l1.9.8M15.1 11.6l-1.9.8" ${S}/><path d="M10.4 16.2l.8 1.2.8-1 .8 1 .8-1.2" ${S}/>`,
    spell: `<path d="M5 6.5c0-1.4 1.1-2.5 2.5-2.5H19v13H7.5A2.5 2.5 0 0 0 5 19.5z" ${S}/><path d="M5 6.5c0 1.4 1.1 2.5 2.5 2.5H19M8 13h7" ${S}/>`,
    crest: `<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" ${S}/>`,
    field: `<path d="M3 17c3-2 6-2 9 0s6 2 9 0M3 12c3-2 6-2 9 0s6 2 9 0M3 7c3-2 6-2 9 0s6 2 9 0" ${S}/>`,
  };

  function svgEl(inner, attrs) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    if (attrs) for (const k of Object.keys(attrs)) svg.setAttribute(k, attrs[k]);
    svg.innerHTML = inner;
    return svg;
  }
  function lineageGlyph(lineage, attrs) {
    return svgEl(GLYPH[lineage] || GLYPH.generic, attrs);
  }
  function lineageMeta(lineage) {
    const m = LINEAGE[lineage] || LINEAGE.generic;
    return { key: lineage in LINEAGE ? lineage : 'generic', name: m.name, theme: m.theme, glyph: (a) => lineageGlyph(lineage, a) };
  }

  // ---------- def / inst resolution ----------
  function defOf(x) {
    if (!x) return null;
    if (x.defId != null && G.CardDB && typeof G.CardDB.get === 'function') {
      const d = G.CardDB.get(x.defId);
      if (d) return d;
    }
    return x.type ? x : null;
  }
  function isInst(x) {
    return !!(x && x.defId != null && x.uid != null);
  }

  // ---------- keywords ----------
  // Monster keywords: name + one-line rule (shown as chips and explained in the card detail).
  const KEYWORDS = [
    { id: 'rush', name: '速攻', rule: '出したターンから攻撃できる' },
    { id: 'guard', name: '守護', rule: '相手は、守護を持つモンスターから先に攻撃しなければならない' },
    { id: 'ward', name: '加護', rule: '相手のカードの効果の対象にならない（「すべて」に効く効果は受ける）' },
    { id: 'untouchable', name: '不可侵', rule: '攻撃されない' },
    { id: 'double', name: '連撃', rule: '1ターンに2回攻撃できる' },
    { id: 'pierce', name: '貫通', rule: 'モンスターを攻撃して倒したとき、余ったダメージを相手のライフに与える' },
    { id: 'charge', name: '突進', rule: '出したターンでも、モンスターにだけ攻撃できる（相手のライフは狙えない）' },
    { id: 'lifesteal', name: '吸命', rule: 'このモンスターがダメージを与えると、同じだけ自分のライフが回復する' },
    { id: 'accumulate', name: '蓄積', rule: '手札にある間に自分がカードを1枚使うたび、このカードのコスト-1（手札を離れると元に戻る）' },
    // 再演は def.reprise（コスト）で持つ。魔法だけのキーワード
    { id: 'reprise', name: '再演', rule: '墓地にあるこのカードを、（ ）内のコストを払って使える。使ったあとは除外される（魔法だけが持つ）' },
  ];
  // Terms explained in the card detail when the rules text uses them (or the card itself is one).
  const TERMS = [
    { word: '朧', rule: 'この戦闘のあいだだけのカード。戦闘が終わると消え、デッキには残らない' },
    { word: '竜', rule: '竜のカード。「竜」と書かれた効果の対象になる', chip: 'dragon' },
    { word: '禁忌召喚', rule: '普通には出せない（コスト∞）。手札にあるとき1ターンに1回、場にいるこのカードと同じ系統のモンスター2体（相手のモンスター・幻影・加護を持つものも可）を破壊して、このカードの朧カードを場に出す。カード自体は手札に残る' },
  ];
  ui.TERMS = TERMS;
  ui.KEYWORDS = KEYWORDS;
  function keywordChips(def, inst) {
    const chips = [];
    const kws = (inst && inst.keywords) || def.keywords || [];
    if ((def.tags || []).indexOf('dragon') >= 0) chips.push(['竜', 'kw-dragon']);
    KEYWORDS.forEach(function (k) { if (kws.includes(k.id)) chips.push([k.name, 'kw-' + k.id]); });
    if (def.reserve) chips.push(['予約', 'kw-reserve']);
    if (def.reprise != null && def.reprise !== false) chips.push(['再演（' + def.reprise + '）', 'kw-reprise']);
    if (def.timed != null && def.timed !== false) chips.push(['時限' + def.timed, '']);
    if (def.key != null) chips.push([def.key === 'wild' ? '鍵・万能' : '鍵', 'kw-key']);
    if (def.bossOnly || def.rarity === 'boss') chips.push(['切り札', '']);
    if (inst && inst.oboro) chips.push(['朧', 'kw-oboro']);
    return chips.map(([t, c]) => h('span', { class: 'kw ' + c }, t));
  }

  // Rules text: emphasise trigger words so the eye finds the shape of the effect.
  const EMPH = /(召喚時|破壊時|常在|展開時|予約|再演|時限\d+|追加ターン|呪詛|幻影|連鎖数|除外|封印ゾーン|禁忌召喚|朧)/g;
  function textNodes(text) {
    const out = [];
    let last = 0;
    text.replace(EMPH, (m, _g, i) => {
      if (i > last) out.push(text.slice(last, i));
      out.push(h('em', null, m));
      last = i + m.length;
      return m;
    });
    if (last < text.length) out.push(text.slice(last));
    return out;
  }
  // Rough fit (first guess, before layout): how many characters the text box
  // holds at full size for this type, then step the font down until the text
  // should fit. fitCardText() below corrects this against real measurements.
  const SHRINK_LEVELS = 6;
  function shrinkClass(text, size, def, hasKw, hasFlavor) {
    const n = (text || '').length;
    if (!n) return '';
    // field cards are portrait now; their art band is taller, so a little less room for text than a spell
    // 案C: the text panel is a third of the card (monsters lose a line to the stat corners)
    let budget = def.type === 'monster' ? 32 : 45;
    if (hasKw) budget -= 12;
    if (hasFlavor) budget -= 14;
    const levels = [1, 0.78, 0.7, 0.62, 0.55, 0.5, 0.45];
    for (let i = 0; i < levels.length; i++) {
      const cap = budget / (levels[i] * levels[i]);
      if (n <= cap) return i ? ' shrink-' + i : '';
    }
    return ' shrink-' + SHRINK_LEVELS;
  }
  function currentShrink(txt) {
    for (let i = SHRINK_LEVELS; i >= 1; i--) if (txt.classList.contains('shrink-' + i)) return i;
    return 0;
  }
  function setShrink(txt, level) {
    for (let i = 1; i <= SHRINK_LEVELS; i++) txt.classList.toggle('shrink-' + i, i === level);
  }
  // Measure the rendered card and make the rules text fit the text panel (the
  // panel is the same height on every card): drop flavor, then step the font
  // down. Sizes m/l must show the whole text (size s has no panel).
  function fitCardText(el) {
    if (!el || !el.isConnected || el.classList.contains('size-s') || el.classList.contains('facedown')) return false;
    const txt = el.querySelector('.card-text');
    if (!txt || !txt.textContent) return true;
    if (el.clientWidth === 0) return false; // not laid out yet (hidden); caller may retry
    // clientHeight 0 while the card is laid out = the text was squeezed out by flavor/art
    const fits = () => txt.clientHeight > 0 && txt.scrollHeight <= txt.clientHeight + 1;
    if (fits()) return true;
    const fl = el.querySelector('.card-flavor');
    if (fl) { fl.remove(); if (fits()) return true; }
    for (let i = currentShrink(txt) + 1; i <= SHRINK_LEVELS; i++) {
      setShrink(txt, i);
      if (fits()) return true;
    }
    el.classList.add('text-overflow');
    return true;
  }
  function scheduleFit(el) {
    if (typeof requestAnimationFrame !== 'function') return;
    requestAnimationFrame(() => {
      if (fitCardText(el) === false && el.isConnected) setTimeout(() => fitCardText(el), 120);
      else if (!el.isConnected) setTimeout(() => fitCardText(el), 60);
    });
  }

  // ---------- main renderer ----------
  function renderCard(x, opts) {
    opts = opts || {};
    const def = defOf(x);
    const inst = isInst(x) ? x : null;
    const size = opts.size || 'm';

    if (!def) {
      return h('div', { class: 'card size-' + size + ' lin-generic type-spell rar-common' },
        h('div', { class: 'card-frame' }, h('div', { class: 'card-name' }, '？')));
    }
    const lineage = def.rarity === 'boss' || def.bossOnly ? 'boss' : (LINEAGE[def.lineage] ? def.lineage : 'generic');
    const rarity = def.bossOnly ? 'boss' : (RARITY[def.rarity] ? def.rarity : 'common');
    const cls = ['card', 'size-' + size, 'lin-' + lineage, 'type-' + (TYPE[def.type] ? def.type : 'spell'), 'rar-' + rarity];
    if (opts.selectable) cls.push('selectable');
    if (opts.selected) cls.push('sel');
    if (opts.disabled) cls.push('disabled');
    if (opts.onClick) cls.push('clickable');
    if (opts.faceDown) cls.push('facedown');
    if (opts.showCost === false) cls.push('no-cost');   // board monsters: the name plate takes the full width
    if (def.type === 'field' && opts.wide) cls.push('wide');   // banner layout only when explicitly asked for
    if (inst && inst.isPhantom) cls.push('phantom');
    if (inst && inst.exhausted) cls.push('exhausted');
    if (inst && inst.oboro) cls.push('oboro');      // 朧: battle-only card (hazy look)
    if (inst && inst.residual) cls.push('residual'); // 鏡の主「残り香」: 縁がくすんで表示 (SPEC) — QA: was never shown in battle
    if (opts.artOnly) cls.push('art-only');           // 詳細表示：効果の欄を出さず、イラストを大きく見せる（効果は下に全文）

    const el = h(opts.onClick ? 'button' : 'div', {
      class: cls.join(' '),
      type: opts.onClick ? 'button' : null,
      'aria-label': def.name,
      'aria-pressed': opts.selectable ? String(!!opts.selected) : null,
      dataset: { defId: def.id || '', uid: inst ? String(inst.uid) : '' },
      onClick: opts.onClick ? (e) => opts.onClick(x, e, el) : null,
    });

    if (opts.holdDetail) longPress(el, () => cardDetail(x));

    const frame = h('div', { class: 'card-frame' });
    el.appendChild(frame);

    if (opts.faceDown) {
      frame.appendChild(h('div', { class: 'card-back' }, h('span', null, '禁')));
      if (opts.count != null) el.appendChild(h('span', { class: 'card-count' }, String(opts.count)));
      return el;
    }

    // art: fills the whole card (an <img> when the card has art, else a lineage backdrop + type silhouette)
    const art = h('div', { class: 'card-art' });
    if (def.art) { const img = h('img', { src: def.art, alt: '' }); img.draggable = false; art.appendChild(img); }
    else {
      art.appendChild(lineageGlyph(lineage, { class: 'art-mark' }));
      art.appendChild(TYPE_ART[def.type] ? svgEl(TYPE_ART[def.type], { class: 'art-main' }) : lineageGlyph(lineage, { class: 'art-main' }));
    }
    frame.appendChild(art);

    // name plate (beside the cost); size l adds a small "種類・系統・レア度" line
    const nlen = (def.name || '').length;
    // the plate holds ~6 characters at full size; longer names step the font down (n7 … n12)
    const name = h('div', { class: 'card-name' + (nlen > 6 ? ' n' + Math.min(nlen, 12) : '') }, def.name || '');
    const meta = size === 'l' ? h('div', { class: 'card-meta' }, [TYPE[def.type] || '', LINEAGE[lineage].name, RARITY[rarity] || ''].filter(Boolean).join('・')) : null;
    frame.appendChild(h('div', { class: 'card-plate', title: LINEAGE[lineage].name + '・' + (RARITY[rarity] || '') }, name, meta));

    // cost
    if (opts.showCost !== false && def.type) {
      const cost = def.uncastable ? '∞' : opts.cost != null ? opts.cost : def.cost;
      const isX = cost === 'X' || cost === '∞';
      frame.appendChild(h('div', { class: 'card-cost' + (isX ? ' x' : ''), title: def.uncastable ? 'コスト∞（普通には出せない）' : 'コスト' }, h('span', null, isX ? cost : String(cost == null ? 0 : cost))));
    }

    // text panel (sizes m / l): keywords, rules text, flavor
    const kws = h('div', { class: 'card-kws' }, keywordChips(def, inst));
    const kwCount = kws.childElementCount;
    const hasPanel = size !== 's' && !opts.artOnly && (!!def.text || kwCount > 0);
    let panel = null;
    if (hasPanel) {
      // flavor text is not printed on the card (案C); the detail modal shows it under the card
      const txt = h('div', { class: 'card-text' + shrinkClass(def.text, size, def, kwCount > 0, false) }, textNodes(def.text || ''));
      panel = h('div', { class: 'card-panel' }, kws, txt);
      frame.appendChild(panel);
      el.classList.add('has-panel');
    }

    // monster stats (on the panel's top corners when there is a panel, else the card's bottom corners)
    if (def.type === 'monster') {
      // X/X monsters (マナの巨人) read "X" until they are on the board (the battle passes real atk/hp then)
      const xOut = def.xStats && !(inst && (inst.zone === 'board' || inst.zone === 'phantoms'));
      const atk = xOut ? 'X' : inst && inst.atk != null ? inst.atk : def.atk;
      const hp = xOut ? 'X' : inst && inst.hp != null ? inst.hp : def.hp;
      const hurt = inst && inst.maxHp != null && hp < inst.maxHp;
      const atkEl = h('div', { class: 'card-atk', title: '攻撃力' }, h('span', null, atk === undefined ? '?' : String(atk)));
      const hpEl = h('div', { class: 'card-hp' + (hurt ? ' hurt' : ''), title: '体力' }, h('span', null, hp === undefined ? '?' : String(hp)));
      if (inst && def.atk != null && atk > def.atk) atkEl.classList.add('card-stat-buff');
      (panel || frame).appendChild(atkEl);
      (panel || frame).appendChild(hpEl);
    } else if (!panel) {
      frame.appendChild(h('div', { class: 'card-typelbl' }, TYPE[def.type] || ''));
    }

    if (opts.count != null) el.appendChild(h('span', { class: 'card-count' }, String(opts.count)));
    if (hasPanel && def.text && opts.fit !== false) scheduleFit(el);
    return el;
  }

  // ---------- detail modal ----------
  function cardDetail(x) {
    const def = defOf(x);
    if (!def) return Promise.resolve();
    const lineage = def.rarity === 'boss' || def.bossOnly ? 'boss' : (LINEAGE[def.lineage] ? def.lineage : 'generic');
    const meta = lineageMeta(lineage);

    const facts = h('dl', null,
      h('dt', null, '系統'), h('dd', null, h('span', { class: 'lineage-tag lin-' + lineage }, lineageGlyph(lineage), meta.name, meta.theme ? '（' + meta.theme + '）' : '')),
      h('dt', null, '種類'), h('dd', null, TYPE[def.type] || def.type || '—'),
      h('dt', null, 'レアリティ'), h('dd', null, RARITY[def.bossOnly ? 'boss' : def.rarity] || '—'),
      def.role ? h('dt', null, '役割') : null, def.role ? h('dd', null, ROLE[def.role] || def.role) : null,
      h('dt', null, 'コスト'), h('dd', { class: 't-num' }, def.uncastable ? '∞（普通には出せない）' : def.cost === 'X' ? 'X' : String(def.cost == null ? 0 : def.cost)),
      def.type === 'monster' ? h('dt', null, '攻撃／体力') : null,
      def.type === 'monster' ? h('dd', { class: 't-num' }, def.xStats ? 'X / X' : String(def.atk) + ' / ' + String(def.hp)) : null,
    );
    const kwList = ((isInst(x) && x.keywords) || def.keywords || []);
    const glossary = KEYWORDS.filter(function (k) { return kwList.includes(k.id) || (k.id === 'reprise' && def.reprise != null); }).map(function (k) { return { name: k.name, rule: k.rule }; })
      .concat(TERMS.filter(function (t) {
        if (t.chip) return (def.tags || []).indexOf(t.chip) >= 0;
        return (def.text || '').indexOf(t.word) >= 0 || (t.word === '朧' && isInst(x) && x.oboro);
      }).map(function (t) { return { name: t.word, rule: t.rule }; }));
    // カードはイラストだけ（効果の欄なし）。効果はカードの下に全文を載せる。
    // カード面の数値（「5/7。」）と、上のチップと同じキーワードだけの区切り（「速攻・貫通。」）は重ねて書かない
    const kwNames = KEYWORDS.map(function (k) { return k.name; });
    const effectText = (def.text || '').split('。').filter(function (seg) {
      const s = seg.trim();
      if (/^(\d+|X)\/(\d+|X)$/.test(s)) return false;
      if (s && s.split('・').every(function (w) { return kwNames.indexOf(w) >= 0 || /^再演（(\d+|X)）$/.test(w); })) return false;
      return true;
    }).join('。');
    const kwChips = h('div', { class: 'card-kws detail-kws' }, keywordChips(def, isInst(x) ? x : null));
    // 絵をタップすると名前札と数字を消して絵だけにする（もう一度で戻す）
    const artCard = renderCard(x, { size: 'l', artOnly: true });
    artCard.classList.add('detail-art');
    artCard.setAttribute('role', 'button');
    artCard.setAttribute('tabindex', '0');
    artCard.setAttribute('aria-label', def.name + '（タップで文字を隠す／表示）');
    const toggleClean = function () { artCard.classList.toggle('art-clean'); };
    artCard.addEventListener('click', toggleClean);
    artCard.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleClean(); } });
    const body = h('div', { class: 'card-detail art-detail lin-' + lineage },
      artCard,
      h('div', { class: 'detail-art-hint' }, '絵をタップすると文字を隠せます'),
      h('section', { class: 'detail-effect' },
        kwChips.childElementCount ? kwChips : null,
        h('div', { class: 'detail-text' }, effectText ? textNodes(effectText) : def.text ? '（効果は上のキーワードだけ）' : '（効果なし）')),
      glossary.length ? h('dl', { class: 'detail-kwrules' }, glossary.map(function (k) { return [h('dt', null, k.name), h('dd', null, k.rule)]; })) : null,
      facts,
      def.flavor ? h('div', { class: 'detail-flavor' }, def.flavor) : null,
    );
    return ui.modal({ title: def.name, body, wide: true, buttons: [{ label: '閉じる', value: true }] });
  }

  // 長押し（約0.45秒）か右クリックで fn を呼ぶ。長押しのあとのクリック（選択）は打ち消す。
  // 指が少し動いたら（スクロールなど）取り消す。
  function longPress(el, fn) {
    if (!el || el.__lp) return el;
    el.__lp = true;
    let timer = null, fired = false, x0 = 0, y0 = 0;
    const cancel = () => { if (timer) clearTimeout(timer); timer = null; };
    el.addEventListener('pointerdown', (e) => {
      if (e.button != null && e.button > 0) return;
      fired = false; x0 = e.clientX; y0 = e.clientY; cancel();
      timer = setTimeout(() => { timer = null; if (!el.isConnected) return; fired = true; fn(); }, 450);
    });
    el.addEventListener('pointermove', (e) => { if (timer && Math.hypot(e.clientX - x0, e.clientY - y0) > 8) cancel(); });
    el.addEventListener('pointerup', cancel);
    el.addEventListener('pointerleave', cancel);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('click', (e) => { if (fired) { e.stopImmediatePropagation(); e.preventDefault(); fired = false; } }, true);
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); cancel(); if (!fired) fn(); });
    return el;
  }

  ui.renderCard = renderCard;
  ui.longPress = longPress;
  ui.fitCardText = fitCardText;
  ui.cardDetail = cardDetail;
  ui.lineageGlyph = lineageGlyph;
  ui.lineageMeta = lineageMeta;
  ui.labels = { LINEAGE, TYPE, RARITY, ROLE };
  ui.LINEAGES = ['accel', 'cycle', 'chain', 'time', 'copy', 'doom'];
})(globalThis.G = globalThis.G || {});

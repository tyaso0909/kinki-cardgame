'use strict';
// tests/card_art.test.js — カードイラスト（2026-12-11）：プレイヤーが手にするカードはすべて絵があり、ファイルも実在する
(function (G) {
  const T = G.Test, test = T.test, eq = T.eq, ok = T.assert;
  const fs = require('fs');
  const path = require('path');

  test('全プロジェクトカードにイラストが割り当てられ、ファイルが存在する', function () {
    const root = T.root();
    const proj = G.CardDB.pool(function (d) { return G.Data.isProjectCard(d); });
    const missing = proj.filter(function (d) { return !d.art; }).map(function (d) { return d.name; });
    eq(missing.length, 0, 'no art: ' + missing.join(','));
    G.Data.CARD_ART_IDS.forEach(function (id) {
      ok(fs.existsSync(path.join(root, 'art/cards', id + '.webp')), 'file for ' + id);
      ok(G.CardDB.tryGet(id), 'def for ' + id);
    });
  });

  test('敵専用カード（ボス・エリート・ボス戦のフィールド）にもイラストがある（2026-12-12）', function () {
    const enemy = G.CardDB.all().filter(function (d) { return /^(boss|elite)\d+_\d+$|^bossfield_\d+$/.test(d.id); });
    eq(enemy.length, 41);
    const missing = enemy.filter(function (d) { return !d.art; }).map(function (d) { return d.name; });
    eq(missing.length, 0, 'no art: ' + missing.join(','));
  });
})(globalThis.G);

// カード案工房（別アーティファクト）用の cards.js をゲームのデータから作る。使い方: node tools/gen_kobo_cards.js . <出力先>/cards.js
const path = require('path'), fs = require('fs');
const repo = path.resolve(process.argv[2] || '.'), out = process.argv[3];
globalThis.G = {}; const T = require(path.join(repo, 'tests/harness.js')); T.loadAll();
const src = fs.readFileSync(path.join(repo, 'js/ui/cardview.js'), 'utf8');
const KW = {}; for (const m of src.matchAll(/\{ id: '(\w+)', name: '([^']+)'/g)) KW[m[1]] = m[2];
const LIN = { accel: 'a', cycle: 'c', copy: 'p', chain: 'h', time: 't', doom: 'd', generic: 'g' };
const TYP = { monster: 'm', spell: 's', crest: 'k', field: 'f' };
const RAR = { common: 'c', rare: 'r', legend: 'l', taboo: 't', boss: 'b' };
const kwNames = new Set(Object.values(KW));
const STAT = /^([0-9X]+)\/([0-9X]+)$/;
// 効果文の頭にある「攻/体。」とキーワードだけの区切りは、工房では別の欄にあるので外す（禁忌召喚の前置きは残す）
function cleanText(d) {
  const segs = String(d.text || '').split('。');
  let i = 0; const outSegs = [];
  segs.forEach((sg, k) => {
    const lead = k <= 2;
    if (lead && d.type === 'monster' && STAT.test(sg)) return;
    if (lead && sg && sg.split('・').every((x) => kwNames.has(x) || /^再演（.+）$/.test(x))) return;
    outSegs.push(sg);
  });
  return outSegs.join('。').replace(/。$/, '');
}
function statsOf(d) {
  const m = String(d.text || '').split('。').slice(0, 3).map((x) => x.match(STAT)).find(Boolean);
  if (m) return [m[1], m[2]];
  return [String(d.atk == null ? '' : d.atk), String(d.hp == null ? '' : d.hp)];
}
function costStr(c) { return (c === Infinity || c >= 99) ? '∞' : String(c); }
// 敵専用カード → 使う敵の名前
const owner = {};
G.EnemyDB.all().forEach((e) => { (JSON.stringify(e).match(/(boss\d|elite\d|bossfield)_\d+/g) || []).forEach((id) => { owner[id] = owner[id] || e.name; }); });
const prefixOwner = {}; Object.keys(owner).forEach((id) => { prefixOwner[id.replace(/_\d+$/, '')] = owner[id]; });
const artIds = new Set(G.Data.CARD_ART_IDS || []);
const proj = G.CardDB.pool((d) => G.Data.isProjectCard(d));
const enemy = G.CardDB.all().filter((d) => /^(boss\d|elite\d|bossfield)_\d+$/.test(d.id));
function row(d, isEnemy) {
  const kws = (d.keywords || []).map((k) => KW[k] || k);
  if ((d.tags || []).indexOf('dragon') >= 0) kws.push('竜');
  if (d.reprise !== null && d.reprise !== undefined) kws.push('再演（' + d.reprise + '）');   // 魔法だけのキーワード
  const r = [d.id, d.name, LIN[d.lineage] || 'g', TYP[d.type] || 'm', costStr(d.cost), RAR[d.rarity] || 'c',
    d.type === 'monster' ? statsOf(d)[0] : '', d.type === 'monster' ? statsOf(d)[1] : '',
    kws, cleanText(d), d.flavor || '', artIds.has(d.id) ? 1 : 0];
  if (isEnemy) r.push(owner[d.id] || prefixOwner[d.id.replace(/_\d+$/, '')] || '敵');
  return r;
}
const rows = proj.map((d) => row(d, false)).concat(enemy.map((d) => row(d, true)));
const rev = require('child_process').execSync('git -C ' + repo + ' rev-parse --short HEAD').toString().trim();
const info = { date: new Date().toISOString().slice(0, 10), rev, count: proj.length, enemy: enemy.length, art: rows.filter((r) => r[11]).length };
let s = '// 禁域の既存カード（ゲームのデータから自動生成）。[id, 名前, 系統, 種類, コスト, レア度, 攻撃, 体力, キーワード, 効果, フレーバー, イラストあり(1/0), 敵専用なら使う敵の名前]\n';
s += 'window.KINKI_CARDS_INFO = ' + JSON.stringify(info) + ';\nwindow.KINKI_CARDS = [\n' + rows.map((r) => JSON.stringify(r)).join(',\n') + '\n];\n';
fs.writeFileSync(out, s);
console.log(info, 'kw', KW);

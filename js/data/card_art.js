'use strict';
// js/data/card_art.js — カードイラストの割り当て（art/cards/<id>.webp）。
// 元画像はユーザー提供（600×720 の WebP に縮小）。敵専用カード41枚も2026-12-12に追加。ここに無いカードは系統色の背景＋種類のシルエットのまま。
(function (G) {
  const IDS = [
    'accel_01', 'accel_02', 'accel_03', 'accel_04', 'accel_05', 'accel_06', 'accel_07', 'accel_08',
    'accel_09', 'accel_10', 'accel_11', 'accel_12', 'accel_13', 'accel_14', 'accel_15', 'accel_16',
    'accel_17', 'accel_18', 'accel_19', 'accel_20', 'accel_21', 'accel_22', 'accel_23', 'accel_24',
    'accel_25', 'accel_26', 'accel_27', 'accel_28', 'accel_29', 'accel_30', 'accel_31', 'accel_32',
    'accel_33', 'accel_34', 'accel_35', 'accel_36', 'accel_37', 'accel_38', 'accel_39', 'accel_40',
    'accel_41', 'accel_42', 'basic_01', 'chain_01', 'chain_02', 'chain_03', 'chain_04', 'chain_05',
    'chain_06', 'chain_07', 'chain_08', 'chain_09', 'chain_10', 'chain_11', 'chain_12', 'chain_13',
    'chain_14', 'chain_15', 'chain_16', 'chain_17', 'chain_18', 'chain_19', 'chain_20', 'chain_21',
    'chain_22', 'chain_23', 'chain_24', 'chain_25', 'chain_26', 'chain_27', 'chain_28', 'chain_29',
    'chain_30', 'chain_31', 'chain_32', 'chain_33', 'chain_34', 'chain_35', 'chain_36', 'chain_37',
    'chain_38', 'chain_39', 'chain_40', 'chain_41', 'chain_42', 'copy_01', 'copy_02', 'copy_03',
    'copy_04', 'copy_05', 'copy_06', 'copy_07', 'copy_08', 'copy_09', 'copy_10', 'copy_11',
    'copy_12', 'copy_13', 'copy_14', 'copy_15', 'copy_16', 'copy_17', 'copy_18', 'copy_19',
    'copy_20', 'copy_21', 'copy_22', 'copy_23', 'copy_24', 'copy_25', 'copy_26', 'copy_27',
    'copy_28', 'copy_29', 'copy_30', 'copy_31', 'copy_32', 'copy_33', 'copy_34', 'copy_35',
    'copy_36', 'copy_37', 'copy_38', 'copy_39', 'copy_40', 'copy_41', 'copy_42', 'copy_43',
    'copy_44', 'cycle_01', 'cycle_02', 'cycle_03', 'cycle_04', 'cycle_05', 'cycle_06', 'cycle_07',
    'cycle_08', 'cycle_09', 'cycle_10', 'cycle_11', 'cycle_12', 'cycle_13', 'cycle_14', 'cycle_15',
    'cycle_16', 'cycle_17', 'cycle_18', 'cycle_19', 'cycle_20', 'cycle_21', 'cycle_22', 'cycle_23',
    'cycle_24', 'cycle_25', 'cycle_26', 'cycle_27', 'cycle_28', 'cycle_29', 'cycle_30', 'cycle_31',
    'cycle_32', 'cycle_33', 'cycle_34', 'cycle_35', 'cycle_36', 'cycle_37', 'cycle_38', 'cycle_39',
    'cycle_40', 'cycle_41', 'cycle_42', 'doom_01', 'doom_02', 'doom_03', 'doom_04', 'doom_05',
    'doom_06', 'doom_07', 'doom_08', 'doom_09', 'doom_10', 'doom_11', 'doom_12', 'doom_13',
    'doom_14', 'doom_15', 'doom_16', 'doom_17', 'doom_19', 'doom_20', 'doom_21', 'doom_22',
    'doom_23', 'doom_24', 'doom_25', 'doom_26', 'doom_27', 'doom_29', 'doom_30', 'doom_31',
    'doom_32', 'doom_33', 'doom_34', 'doom_35', 'doom_36', 'doom_37', 'doom_38', 'doom_39',
    'doom_40', 'doom_41', 'doom_42', 'doom_43', 'gen_01', 'gen_02', 'gen_03', 'gen_04',
    'gen_05', 'gen_06', 'gen_07', 'gen_08', 'gen_09', 'gen_10', 'gen_11', 'gen_12',
    'gen_13', 'gen_14', 'gen_15', 'gen_16', 'gen_17', 'gen_18', 'gen_19', 'gen_20',
    'gen_21', 'gen_22', 'gen_23', 'gen_24', 'gen_25', 'gen_26', 'gen_27', 'gen_28',
    'gen_29', 'gen_30', 'gen_31', 'gen_32', 'gen_33', 'gen_34', 'gen_35', 'gen_36',
    'gen_37', 'gen_38', 'gen_39', 'gen_40', 'gen_41', 'gen_42', 'gen_43', 'gen_44',
    'gen_45', 'gen_46', 'gen_47', 'gen_48', 'gen_49', 'time_01', 'time_02', 'time_03',
    'time_04', 'time_05', 'time_06', 'time_07', 'time_08', 'time_09', 'time_10', 'time_11',
    'time_12', 'time_13', 'time_14', 'time_15', 'time_16', 'time_17', 'time_18', 'time_19',
    'time_20', 'time_21', 'time_22', 'time_23', 'time_24', 'time_25', 'time_26', 'time_27',
    'time_28', 'time_29', 'time_30', 'time_31', 'time_32', 'time_33', 'time_34', 'time_35',
    'time_36', 'time_37', 'time_38', 'time_39', 'time_40', 'time_41', 'time_42',
    // 敵専用カード（ボス・エリート・ボス戦のフィールド、2026-12-12）
    'boss1_01', 'boss1_02', 'boss1_03', 'boss1_04', 'boss1_05', 'boss2_01', 'boss2_02', 'boss2_03',
    'boss2_04', 'boss2_05', 'boss3_01', 'boss3_02', 'boss3_03', 'boss3_04', 'boss3_05', 'boss3_06',
    'boss4_01', 'boss4_02', 'boss4_03', 'boss4_04', 'boss4_05', 'boss4_06', 'boss5_01', 'boss5_02',
    'boss5_03', 'boss5_04', 'boss5_05', 'elite1_01', 'elite2_01', 'elite3_01', 'elite4_01', 'elite5_01',
    'elite6_01', 'elite7_01', 'elite8_01', 'elite9_01', 'bossfield_01', 'bossfield_02', 'bossfield_03', 'bossfield_04',
    'bossfield_05',
  ];
  // 後から登録されるカード（enemies.js のボス戦フィールド）のために、何度呼んでもよい
  function applyCardArt() {
    IDS.forEach(function (id) {
      const def = G.CardDB.tryGet(id);
      if (def && !def.art) def.art = 'art/cards/' + id + '.webp';
    });
  }
  applyCardArt();
  G.Data = G.Data || {};
  G.Data.CARD_ART_IDS = IDS;
  G.Data.applyCardArt = applyCardArt;
})(globalThis.G = globalThis.G || {});

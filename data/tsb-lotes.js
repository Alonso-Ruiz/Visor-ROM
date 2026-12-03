// Numeración de la capa Lotes_0 del visor. Manzanas identificadas en los planos ROM.
window.TSB_MANZANAS = [
  { name: 'A', family: 'T1', lots: [2, 6, 8, 9, 12, 16] },
  { name: 'B', family: 'T2', lots: [1, 3, 4, 13, 14, 15, 17] },
  { name: 'D', family: 'T3', lots: [5, 7, 10, 11, 18, 63, 64, 65] },
  { name: 'E', family: 'T4', lots: [19, 23, 24, 25, 26, 27, 30, 31, 33, 34, 35, 38, 39, 41, 42, 43, 45] },
  { name: 'G', family: 'T5', lots: [28, 37, 40, 44, 46, 49, 50, 52, 53, 54] },
  { name: 'K', family: 'T5', lots: [22, 36, 58, 59, 60] },
  { name: 'H', family: 'T6', lots: [20, 21, 29, 32, 48, 51, 61] },
  { name: 'I', family: 'T7', lots: [55, 56, 57] },
];

// Láminas 19 y 22. En las manzanas G y K se incluyen solo huellas de un único tono.
window.TSB_MODELO_POR_LOTE = {
  19: 'T4_B', 23: 'T4_B', 25: 'T4_C', 26: 'T4_B', 27: 'T4_B',
  30: 'T4_B', 31: 'T4_C', 33: 'T4_C', 34: 'T4_B', 35: 'T4_B',
  38: 'T4_B', 39: 'T4_C', 41: 'T4_C', 42: 'T4_B', 43: 'T4_C', 45: 'T4_B',
  28: 'T5_C', 36: 'T5_C', 44: 'T5_C', 49: 'T5_B', 50: 'T5_C',
  52: 'T5_C', 53: 'T5_C', 58: 'T5_C', 59: 'T5_C', 60: 'T5_C'
};

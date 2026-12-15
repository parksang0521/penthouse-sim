// 공통 치수 (단위: m)
// 펜트하우스 슬래브: 실내 24×18m, 남쪽 테라스 24×6m
export const SLAB = { minX: -12, maxX: 12, minZ: -9, maxZ: 15, inMaxZ: 9 };
export const WALL_H = 3.4;          // 층별 천장 높이
export const SLAB_T = 0.3;          // 층간 슬래브 두께
export const FLOOR_H = WALL_H + SLAB_T; // 2층 바닥 높이 (3.7m)
export const LEVELS = 2;

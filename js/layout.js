// 기본 복층 펜트하우스 (층마다 실내 24×18m = 432㎡, 테라스 24×6m)
// level: 0 = 1층, 1 = 2층. voids = 2층 바닥을 뚫어 두 층 높이로 트인 공간
// 좌표: x = 동(+)/서(-), z = 남(+)/북(-). 남쪽이 테라스와 도시 전망.
const W = (x1, z1, x2, z2, type = 'wall') => ({ x1, z1, x2, z2, type });
const I = (type, x, z, rot = 0, color) => ({ type, x, z, rot, ...(color ? { color } : {}) });
const up = (o) => ({ ...o, level: 1 });
const PI = Math.PI;

export const DEFAULT_LAYOUT = {
  floor: 'oak',
  floor2: 'walnut',
  wallColor: '#efebe4',
  time: 'sunset',
  voids: [{ x1: 4, z1: 2, x2: 12, z2: 9 }], // 전망 거실 위 2층 높이 오픈 공간
  walls: [
    // 외벽
    W(-12, -9, 12, -9),
    W(-12, -9, -12, -1, 'glass'),
    W(-12, -1, -12, 4),
    W(-12, 4, -12, 9, 'glass'),
    W(12, -9, 12, 9, 'glass'),
    W(-12, 9, -1.5, 9, 'glass'),
    W(0.5, 9, 12, 9, 'glass'),
    // 안방
    W(-4, -9, -4, -3.5),
    W(-4, -2, -4, -1),
    W(-12, -1, -4, -1),
    // 욕실
    W(-7, -1, -7, 2.5),
    W(-7, 3.7, -7, 4),
    W(-12, 4, -7, 4),
    // 게스트룸
    W(2, -9, 2, -4),
    W(-4, -4, -2, -4),
    W(-0.8, -4, 2, -4),

    /* ───── 2층 ───── */
    up(W(-12, -9, 12, -9)),
    up(W(-12, -9, -12, 9, 'glass')),
    up(W(12, -9, 12, 9, 'glass')),
    up(W(-12, 9, 12, 9, 'glass')),
    // 마스터 스위트
    up(W(-3, -9, -3, -2.5)),
    up(W(-3, -1.3, -3, 0)),
    up(W(-12, 0, -3, 0)),
  ],
  items: [
    // 거실 A (벽난로 라운지)
    I('rug', -1.5, 5.2),
    I('sectional', -1.5, 4.0),
    I('coffeeTable', -2.0, 6.1),
    I('fireplace', -6.7, 1.0, PI / 2),
    I('floorLamp', -3.6, 3.2),
    I('plant', -6.3, 8.3),
    // 거실 B (전망 라운지)
    I('rug', 7, 5.6, 0, '#8f8778'),
    I('sofa', 7, 4.5),
    I('coffeeTable', 7, 6.0, 0, '#1f1f21'),
    I('armchair', 4.8, 6.7, 2.1),
    I('armchair', 9.2, 6.7, -2.1),
    I('plant', 11.3, 8.3),
    I('floorLamp', 11.3, 2.0),
    // 서재 코너
    I('piano', -9.3, 6.8, 0.4),
    I('bookshelf', -9.5, 4.3),
    I('art', 0.6, -3.88),
    // 주방·다이닝
    I('kitchen', 7, -8.6),
    I('fridge', 9.5, -8.575),
    I('island', 7, -5.6),
    I('dining', 7, -1.6),
    I('plant', 11.3, -8.3),
    // 안방
    I('bed', -8, -7.775),
    I('nightstand', -9.45, -8.6),
    I('nightstand', -6.55, -8.6),
    I('wardrobe', -4.385, -5.4, -PI / 2),
    I('armchair', -10.9, -2.2, 2.4),
    // 게스트룸
    I('bed', -1.2, -7.775, 0, '#d7dde3'),
    I('nightstand', 0.3, -8.6),
    I('desk', 1.0, -5.2, PI),
    // 욕실
    I('bathtub', -11.0, 3.5),
    I('vanity', -11.65, 0.6, PI / 2),
    I('toilet', -9.2, -0.575),
    I('shower', -7.75, 0.0),
    // 테라스
    I('pool', 6.5, 12, PI / 2),
    I('lounger', 0.4, 12),
    I('lounger', 1.4, 12),
    I('parasol', -0.6, 13.7),
    I('outdoorSofa', -8, 11.0),
    I('coffeeTable', -8, 12.6, 0, '#5b4532'),
    I('plant', -11.4, 14.4),
    I('plant', 11.4, 14.4),
    // 계단 (1층 → 2층)
    I('stairs', 2.9, -4.15),

    /* ───── 2층 ───── */
    // 마스터 스위트
    up(I('bed', -7.5, -7.775, 0, '#e6e0d6')),
    up(I('nightstand', -8.95, -8.6)),
    up(I('nightstand', -6.05, -8.6)),
    up(I('wardrobe', -3.385, -5.6, -PI / 2)),
    up(I('bathtub', -11.3, -3.2, PI / 2)),
    up(I('armchair', -5.2, -1.4, 2.6)),
    up(I('plant', -11.3, -0.7)),
    // 서재
    up(I('desk', -0.5, -7.9)),
    up(I('bookshelf', -1.9, -8.725)),
    // TV 라운지
    up(I('tv', 8, -8.7)),
    up(I('rug', 8, -6.6, 0, '#6f6a62')),
    up(I('sofa', 8, -5.3, PI, '#3f4652')),
    up(I('art', 5.2, -8.88, 0, '#2f5d7c')),
    // 2층 라운지 · 바 (보이드 쪽 전망)
    up(I('rug', -5, 6, 0, '#cbbfad')),
    up(I('sectional', -5, 5)),
    up(I('coffeeTable', -5.6, 7.1)),
    up(I('floorLamp', -7.2, 3.9)),
    up(I('island', -0.5, 2.0, 0, '#3a2c22')),
    up(I('armchair', 2.8, 4.5, PI / 2)),
    up(I('armchair', 2.8, 6.5, PI / 2)),
    up(I('plant', 1.5, 8.3)),
    up(I('plant', -11.3, 8.3)),
  ],
};

export const EMPTY_LAYOUT = {
  floor: 'concrete',
  floor2: 'concrete',
  wallColor: '#efebe4',
  time: 'day',
  voids: [],
  walls: [
    W(-12, -9, 12, -9),
    W(-12, -9, -12, 9),
    W(12, -9, 12, 9, 'glass'),
    W(-12, 9, -1, 9, 'glass'),
    W(1, 9, 12, 9, 'glass'),
  ],
  items: [],
};

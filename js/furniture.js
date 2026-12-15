// 가구 카탈로그 — 모든 가구는 코드로 만든 로우폴리 모델
// 규칙: 원점 = 바닥 중심, 정면 = +Z 방향. w/d = 바닥 점유 크기(m)
import * as THREE from 'three';
import { FLOOR_H } from './constants.js';

const cache = new Map();
export function mat(color, rough = 0.7, metal = 0, extra = null) {
  const key = `${color}|${rough}|${metal}|${extra ? JSON.stringify(extra) : ''}`;
  if (!cache.has(key)) {
    cache.set(key, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...(extra || {}) }));
  }
  return cache.get(key);
}
function shade(hex, dl) {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, dl);
  return '#' + c.getHexString();
}

// 조명 소재: 시간대에 따라 밝기가 바뀜 (world.js에서 제어)
export const lampMat = new THREE.MeshStandardMaterial({ color: '#fff4e2', emissive: '#ffcf8a', emissiveIntensity: 1, roughness: 0.6 });
const fireMat = new THREE.MeshStandardMaterial({ color: '#ff8a3d', emissive: '#ff6a1a', emissiveIntensity: 3 });
const waterMat = new THREE.MeshStandardMaterial({ color: '#46b9d8', roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.82, emissive: '#0d5a78', emissiveIntensity: 0.35 });
const glassMat = new THREE.MeshPhysicalMaterial({ color: '#d8ecf2', roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
const screenMat = new THREE.MeshStandardMaterial({ color: '#0b0f18', roughness: 0.15, metalness: 0.3 });
const METAL = () => mat('#b9b5ad', 0.3, 0.9);
const BLACK = () => mat('#1b1b1d', 0.5, 0.2);
const WHITE = () => mat('#f4f3f0', 0.25);

function B(g, w, h, d, m, x = 0, y = 0, z = 0, shadow = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y + h / 2, z);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}
function Cy(g, rt, rb, h, m, x = 0, y = 0, z = 0, seg = 20) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
  mesh.position.set(x, y + h / 2, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}
function Sp(g, r, m, x, y, z, sx = 1, sy = 1, sz = 1) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), m);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.castShadow = true;
  g.add(mesh);
  return mesh;
}
function seeded(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

function chair(parent, x, z, rotY, color) {
  const g = new THREE.Group();
  const u = mat(color, 0.9), wood = mat('#3b2a1e', 0.6);
  B(g, 0.46, 0.06, 0.46, u, 0, 0.42, 0);
  B(g, 0.46, 0.46, 0.05, u, 0, 0.48, -0.21);
  for (const [lx, lz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) B(g, 0.03, 0.42, 0.03, wood, lx, 0, lz);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  parent.add(g);
}

export const CATEGORIES = [
  { id: 'living', name: '거실' },
  { id: 'kitchen', name: '주방·다이닝' },
  { id: 'bed', name: '침실' },
  { id: 'bath', name: '욕실' },
  { id: 'outdoor', name: '테라스·소품' },
  { id: 'structure', name: '계단' },
];

export const CATALOG = [
  /* ───── 계단 (1층에 놓으면 2층 바닥에 구멍이 자동으로 뚫림) ───── */
  {
    id: 'stairs', name: '직선 계단', cat: 'structure', icon: '🪜', w: 1.2, d: 5.2, color: '#6b4a32',
    stairs: true, solid: false, groundOnly: true,
    build(g, c) {
      const n = 20, rise = FLOOR_H / n, D = 5.2, run = D / n;
      const tread = mat(c, 0.5), wall = mat('#e9e5de', 0.9);
      for (let i = 0; i < n; i++) {
        const top = (i + 1) * rise, zc = D / 2 - run * (i + 0.5);
        B(g, 1.08, 0.06, run + 0.01, tread, 0.02, top - 0.06, zc);   // 떠 있는 디딤판
        B(g, 0.1, top, run, wall, -0.55, 0, zc);                     // 계단식 옆벽
      }
      const L = Math.hypot(D, FLOOR_H), ang = Math.atan2(FLOOR_H, D);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.9, L), glassMat);
      glass.position.set(0.58, FLOOR_H / 2 + 0.5, 0);
      glass.rotation.x = ang;
      g.add(glass);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, L), METAL());
      rail.position.set(0.58, FLOOR_H / 2 + 0.97, 0);
      rail.rotation.x = ang;
      rail.castShadow = true;
      g.add(rail);
    },
  },

  /* ───── 거실 ───── */
  {
    id: 'sofa', name: '3인 소파', cat: 'living', icon: '🛋️', w: 3.0, d: 1.0, color: '#d8d0c2',
    build(g, c) {
      const f = mat(c, 0.95), f2 = mat(shade(c, -0.05), 0.95), dk = mat('#2b2622', 0.6);
      B(g, 2.9, 0.08, 0.85, dk);
      B(g, 3.0, 0.34, 0.95, f, 0, 0.08, 0);
      B(g, 2.6, 0.13, 0.72, f2, 0, 0.42, 0.1);
      B(g, 3.0, 0.42, 0.24, f, 0, 0.42, -0.355);
      B(g, 0.2, 0.22, 0.95, f, -1.4, 0.42, 0);
      B(g, 0.2, 0.22, 0.95, f, 1.4, 0.42, 0);
      const p = mat('#b08d57', 0.9);
      B(g, 0.45, 0.4, 0.12, p, -0.85, 0.52, -0.17).rotation.x = -0.2;
      B(g, 0.45, 0.4, 0.12, p, 0.85, 0.52, -0.17).rotation.x = -0.2;
    },
  },
  {
    id: 'sectional', name: 'L자 소파', cat: 'living', icon: '🛋️', w: 3.2, d: 2.2, color: '#cfc8bb',
    build(g, c) {
      const f = mat(c, 0.95), f2 = mat(shade(c, -0.05), 0.95), dk = mat('#2b2622', 0.6);
      B(g, 3.1, 0.08, 0.9, dk, 0, 0, -0.6);
      B(g, 0.9, 0.08, 1.1, dk, 1.1, 0, 0.5);
      B(g, 3.2, 0.34, 1.0, f, 0, 0.08, -0.6);
      B(g, 1.0, 0.34, 1.2, f, 1.1, 0.08, 0.5);
      B(g, 2.0, 0.13, 0.75, f2, -0.5, 0.42, -0.48);
      B(g, 0.9, 0.13, 1.85, f2, 1.1, 0.42, 0.13);
      B(g, 3.2, 0.42, 0.24, f, 0, 0.42, -0.98);
      B(g, 0.2, 0.22, 1.0, f, -1.5, 0.42, -0.6);
      const p = mat('#6f7b6a', 0.9);
      B(g, 0.45, 0.4, 0.12, p, -1.05, 0.52, -0.8).rotation.x = -0.2;
      B(g, 0.45, 0.4, 0.12, p, 1.0, 0.52, -0.8).rotation.x = -0.2;
    },
  },
  {
    id: 'armchair', name: '라운지 체어', cat: 'living', icon: '💺', w: 0.9, d: 0.9, color: '#8a5f3f',
    build(g, c) {
      const f = mat(c, 0.55), f2 = mat(shade(c, 0.05), 0.55);
      for (const [x, z] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) Cy(g, 0.02, 0.02, 0.12, METAL(), x, 0, z, 8);
      B(g, 0.85, 0.3, 0.85, f, 0, 0.12, 0);
      B(g, 0.62, 0.1, 0.62, f2, 0, 0.42, 0.07);
      B(g, 0.85, 0.48, 0.18, f, 0, 0.42, -0.335);
      B(g, 0.12, 0.2, 0.85, f, -0.365, 0.42, 0);
      B(g, 0.12, 0.2, 0.85, f, 0.365, 0.42, 0);
    },
  },
  {
    id: 'coffeeTable', name: '커피 테이블', cat: 'living', icon: '🟫', w: 1.3, d: 0.7, color: '#e9e6e0',
    build(g, c) {
      B(g, 0.8, 0.34, 0.36, mat('#2a2522', 0.5));
      B(g, 1.3, 0.04, 0.7, mat(c, 0.2), 0, 0.34, 0);
      B(g, 0.25, 0.06, 0.18, mat('#b08d57', 0.4, 0.6), 0.3, 0.38, 0.05);
    },
  },
  {
    id: 'rug', name: '러그', cat: 'living', icon: '🟨', w: 3.2, d: 2.2, color: '#bdb3a3', solid: false,
    build(g, c) {
      B(g, 3.2, 0.012, 2.2, mat(c, 1), 0, 0, 0, false);
      B(g, 2.9, 0.014, 1.9, mat(shade(c, -0.06), 1), 0, 0, 0, false);
    },
  },
  {
    id: 'tv', name: 'TV·미디어 콘솔', cat: 'living', icon: '📺', w: 2.4, d: 0.45, color: '#4a3626',
    build(g, c) {
      B(g, 2.3, 0.1, 0.4, BLACK());
      B(g, 2.4, 0.4, 0.45, mat(c, 0.5), 0, 0.1, 0);
      B(g, 1.9, 1.08, 0.05, BLACK(), 0, 0.85, -0.12);
      B(g, 1.86, 1.04, 0.01, screenMat, 0, 0.87, -0.09);
    },
  },
  {
    id: 'fireplace', name: '벽난로', cat: 'living', icon: '🔥', w: 2.2, d: 0.5, color: '#3b3a38',
    build(g, c) {
      B(g, 2.2, 1.0, 0.5, mat(c, 0.85));
      B(g, 1.7, 0.5, 0.02, BLACK(), 0, 0.2, 0.25);
      B(g, 1.5, 0.12, 0.02, fireMat, 0, 0.28, 0.262, false);
      B(g, 2.3, 0.05, 0.55, mat('#6b4a32', 0.5), 0, 1.0, 0);
    },
  },
  {
    id: 'piano', name: '그랜드 피아노', cat: 'living', icon: '🎹', w: 1.5, d: 2.0, color: '#111111',
    build(g, c) {
      const m = mat(c, 0.12, 0.2);
      B(g, 1.5, 0.32, 1.6, m, 0, 0.62, -0.2);
      B(g, 1.45, 0.06, 0.25, m, 0, 0.72, 0.72);
      B(g, 1.3, 0.03, 0.16, WHITE(), 0, 0.78, 0.72);
      for (const [x, z] of [[-0.6, 0.45], [0.6, 0.45], [0, -0.85]]) Cy(g, 0.05, 0.04, 0.62, m, x, 0, z, 10);
      const pivot = new THREE.Group();
      pivot.position.set(0.74, 0.95, -0.2);
      const lid = B(pivot, 1.45, 0.02, 1.55, m, -0.725, -0.01, 0);
      lid.position.x = -0.725;
      pivot.rotation.z = -0.5;
      g.add(pivot);
      B(g, 0.8, 0.48, 0.32, m, 0, 0, 0.85);
    },
  },
  {
    id: 'bookshelf', name: '책장', cat: 'living', icon: '📚', w: 2.0, d: 0.4, color: '#2f2a26',
    build(g, c) {
      const m = mat(c, 0.6);
      B(g, 0.04, 2.2, 0.4, m, -0.98, 0, 0);
      B(g, 0.04, 2.2, 0.4, m, 0.98, 0, 0);
      B(g, 2.0, 2.2, 0.02, m, 0, 0, -0.19);
      for (let k = 0; k <= 5; k++) B(g, 2.0, 0.03, 0.4, m, 0, k * 0.434, 0);
      const r = seeded(42);
      const pal = ['#8c3b2e', '#2d4a5c', '#c9b48a', '#3d5a3e', '#e5e0d6', '#1f1f22', '#a6743d'];
      for (let k = 0; k < 5; k++) {
        let x = -0.94;
        while (x < 0.9) {
          if (r() < 0.12) { x += 0.15 + r() * 0.2; continue; }
          const bw = 0.03 + r() * 0.04, bh = 0.24 + r() * 0.1;
          if (x + bw > 0.94) break;
          B(g, bw, bh, 0.28, mat(pal[Math.floor(r() * pal.length)], 0.8), x + bw / 2, k * 0.434 + 0.03, 0.02, false);
          x += bw + 0.004;
        }
      }
    },
  },
  {
    id: 'art', name: '아트 액자', cat: 'living', icon: '🖼️', w: 1.4, d: 0.08, color: '#c46a3c', solid: false,
    build(g, c) {
      B(g, 1.4, 1.0, 0.04, BLACK(), 0, 1.1, 0);
      B(g, 1.3, 0.9, 0.01, mat('#efe9df', 0.9), 0, 1.15, 0.022, false);
      B(g, 0.55, 0.55, 0.012, mat(c, 0.9), -0.18, 1.3, 0.024, false);
      B(g, 0.35, 0.2, 0.012, mat('#26303b', 0.9), 0.3, 1.25, 0.024, false);
    },
  },
  {
    id: 'floorLamp', name: '플로어 램프', cat: 'living', icon: '💡', w: 0.45, d: 0.45, color: '#b9b5ad',
    build(g, c) {
      const m = mat(c, 0.3, 0.9);
      Cy(g, 0.18, 0.2, 0.03, m);
      Cy(g, 0.015, 0.015, 1.4, m, 0, 0.03, 0, 8);
      Cy(g, 0.17, 0.23, 0.3, lampMat, 0, 1.38, 0, 24);
    },
  },
  {
    id: 'plant', name: '올리브 나무', cat: 'living', icon: '🪴', w: 0.7, d: 0.7, color: '#5f7a4a',
    build(g, c) {
      Cy(g, 0.26, 0.2, 0.5, mat('#e8e2d8', 0.9), 0, 0, 0, 20);
      Cy(g, 0.03, 0.045, 1.0, mat('#6b5440', 0.9), 0, 0.45, 0, 8);
      const f = mat(c, 0.9), f2 = mat(shade(c, 0.06), 0.9);
      Sp(g, 0.35, f, 0, 1.55, 0, 1, 0.8, 1);
      Sp(g, 0.28, f2, 0.22, 1.4, 0.1, 1, 0.8, 1);
      Sp(g, 0.26, f2, -0.18, 1.45, -0.12, 1, 0.8, 1);
      Sp(g, 0.24, f, 0.05, 1.82, 0.05, 1, 0.8, 1);
    },
  },

  /* ───── 주방·다이닝 ───── */
  {
    id: 'kitchen', name: '벽면 주방 카운터', cat: 'kitchen', icon: '🍳', w: 3.6, d: 0.65, color: '#e9e6e1',
    build(g, c) {
      const cab = mat(c, 0.45), dk = mat('#1d1d1f', 0.5);
      B(g, 3.55, 0.1, 0.55, dk);
      B(g, 3.6, 0.78, 0.62, cab, 0, 0.1, 0);
      B(g, 3.62, 0.04, 0.65, mat('#d6d2cb', 0.25), 0, 0.88, 0);
      B(g, 0.7, 0.012, 0.42, mat('#8a8a8a', 0.3, 0.8), -0.8, 0.92, 0.02);
      Cy(g, 0.015, 0.015, 0.3, METAL(), -0.8, 0.92, -0.22, 8);
      B(g, 0.75, 0.012, 0.5, mat('#0d0d0d', 0.15), 0.9, 0.92, 0);
      B(g, 3.6, 0.75, 0.35, cab, 0, 1.55, -0.15);
      for (const x of [-1.2, -0.6, 0, 0.6, 1.2]) {
        B(g, 0.008, 0.74, 0.004, dk, x, 0.12, 0.312, false);
        B(g, 0.008, 0.72, 0.004, dk, x, 1.56, 0.027, false);
      }
    },
  },
  {
    id: 'island', name: '아일랜드 + 스툴', cat: 'kitchen', icon: '🍽️', w: 2.8, d: 1.8, color: '#2b2b2d',
    build(g, c) {
      B(g, 2.6, 0.9, 0.9, mat(c, 0.45), 0, 0, -0.45);
      B(g, 2.8, 0.05, 1.1, mat('#ece9e4', 0.18), 0, 0.9, -0.35);
      for (const x of [-0.8, 0, 0.8]) {
        Cy(g, 0.2, 0.2, 0.02, METAL(), x, 0, 0.6);
        Cy(g, 0.025, 0.025, 0.66, METAL(), x, 0.02, 0.6, 8);
        Cy(g, 0.18, 0.18, 0.06, mat('#6b4f3a', 0.55), x, 0.68, 0.6);
      }
    },
  },
  {
    id: 'fridge', name: '빌트인 냉장고', cat: 'kitchen', icon: '🧊', w: 0.9, d: 0.7, color: '#c9ccd0',
    build(g, c) {
      B(g, 0.9, 2.1, 0.7, mat(c, 0.25, 0.7));
      B(g, 0.004, 2.0, 0.01, BLACK(), 0, 0.05, 0.352, false);
      B(g, 0.02, 0.8, 0.03, BLACK(), -0.05, 0.9, 0.36);
      B(g, 0.02, 0.8, 0.03, BLACK(), 0.05, 0.9, 0.36);
    },
  },
  {
    id: 'dining', name: '6인 다이닝 세트', cat: 'kitchen', icon: '🪑', w: 2.4, d: 2.0, color: '#6b4a32',
    build(g, c) {
      const wood = mat(c, 0.45);
      B(g, 2.4, 0.05, 1.0, wood, 0, 0.72, 0);
      B(g, 0.08, 0.72, 0.8, wood, -0.95, 0, 0);
      B(g, 0.08, 0.72, 0.8, wood, 0.95, 0, 0);
      for (const x of [-0.75, 0, 0.75]) {
        chair(g, x, 0.75, Math.PI, '#d9d2c4');
        chair(g, x, -0.75, 0, '#d9d2c4');
      }
      // 리니어 펜던트 조명
      B(g, 1.6, 0.05, 0.1, lampMat, 0, 1.85, 0);
      B(g, 1.62, 0.04, 0.12, BLACK(), 0, 1.9, 0);
      B(g, 0.006, 1.46, 0.006, BLACK(), -0.7, 1.94, 0, false);
      B(g, 0.006, 1.46, 0.006, BLACK(), 0.7, 1.94, 0, false);
    },
  },

  /* ───── 침실 ───── */
  {
    id: 'bed', name: '킹 침대', cat: 'bed', icon: '🛏️', w: 2.1, d: 2.3, color: '#e8e4dc',
    build(g, c) {
      const frame = mat('#6f5a48', 0.6);
      B(g, 2.0, 0.3, 2.1, frame, 0, 0.05, 0.05);
      B(g, 1.9, 0.25, 2.0, WHITE(), 0, 0.35, 0.1);
      B(g, 1.94, 0.06, 1.35, mat(c, 0.95), 0, 0.58, 0.45);
      B(g, 1.96, 0.07, 0.35, mat('#7a6a58', 0.95), 0, 0.585, 0.85);
      B(g, 2.1, 1.15, 0.12, mat('#bfae98', 0.95), 0, 0, -1.09);
      B(g, 0.65, 0.15, 0.4, WHITE(), -0.42, 0.6, -0.72).rotation.x = -0.3;
      B(g, 0.65, 0.15, 0.4, WHITE(), 0.42, 0.6, -0.72).rotation.x = -0.3;
    },
  },
  {
    id: 'nightstand', name: '협탁 + 램프', cat: 'bed', icon: '🕯️', w: 0.5, d: 0.45, color: '#6f5a48',
    build(g, c) {
      B(g, 0.5, 0.5, 0.45, mat(c, 0.6));
      Cy(g, 0.05, 0.07, 0.22, mat('#d8d2c8', 0.5), 0, 0.5, 0, 12);
      Cy(g, 0.11, 0.14, 0.18, lampMat, 0, 0.72, 0, 20);
    },
  },
  {
    id: 'wardrobe', name: '붙박이장', cat: 'bed', icon: '🚪', w: 2.4, d: 0.6, color: '#d9d2c7',
    build(g, c) {
      B(g, 2.4, 2.4, 0.6, mat(c, 0.5));
      for (const x of [-0.6, 0, 0.6]) B(g, 0.008, 2.3, 0.004, BLACK(), x, 0.05, 0.302, false);
      for (const x of [-0.65, -0.55, 0.55, 0.65, -0.05, 0.05]) B(g, 0.015, 0.5, 0.02, mat('#b08d57', 0.35, 0.8), x, 1.0, 0.31);
    },
  },
  {
    id: 'desk', name: '책상 + 의자', cat: 'bed', icon: '🖥️', w: 1.4, d: 1.2, color: '#7a5a40',
    build(g, c) {
      B(g, 1.4, 0.04, 0.7, mat(c, 0.5), 0, 0.73, -0.25);
      B(g, 0.04, 0.73, 0.65, METAL(), -0.66, 0, -0.25);
      B(g, 0.04, 0.73, 0.65, METAL(), 0.66, 0, -0.25);
      B(g, 0.36, 0.015, 0.25, mat('#c9ccd0', 0.3, 0.8), 0, 0.77, -0.3);
      const dk = mat('#222226', 0.7);
      Cy(g, 0.25, 0.25, 0.03, dk, 0, 0, 0.32);
      Cy(g, 0.025, 0.025, 0.42, METAL(), 0, 0.03, 0.32, 8);
      B(g, 0.5, 0.08, 0.48, dk, 0, 0.44, 0.32);
      B(g, 0.48, 0.55, 0.06, dk, 0, 0.55, 0.55);
    },
  },

  /* ───── 욕실 ───── */
  {
    id: 'bathtub', name: '욕조', cat: 'bath', icon: '🛁', w: 1.8, d: 0.85, color: '#f4f3f0',
    build(g, c) {
      const m = mat(c, 0.2);
      B(g, 1.8, 0.1, 0.85, m);
      B(g, 1.8, 0.45, 0.08, m, 0, 0.1, 0.385);
      B(g, 1.8, 0.45, 0.08, m, 0, 0.1, -0.385);
      B(g, 0.08, 0.45, 0.69, m, 0.86, 0.1, 0);
      B(g, 0.08, 0.45, 0.69, m, -0.86, 0.1, 0);
      B(g, 1.64, 0.01, 0.69, waterMat, 0, 0.42, 0, false);
    },
  },
  {
    id: 'vanity', name: '세면대', cat: 'bath', icon: '🚰', w: 1.4, d: 0.55, color: '#5a4636',
    build(g, c) {
      B(g, 1.4, 0.45, 0.5, mat(c, 0.5), 0, 0.4, -0.02);
      B(g, 1.42, 0.04, 0.55, mat('#ece9e4', 0.2), 0, 0.85, 0);
      for (const x of [-0.35, 0.35]) {
        B(g, 0.42, 0.12, 0.34, WHITE(), x, 0.89, 0.04);
        Cy(g, 0.012, 0.012, 0.22, METAL(), x, 0.89, -0.2, 8);
      }
      B(g, 1.3, 0.85, 0.02, mat('#d5dde0', 0.02, 1.0), 0, 1.2, -0.26);
    },
  },
  {
    id: 'toilet', name: '변기', cat: 'bath', icon: '🚽', w: 0.42, d: 0.7, color: '#f4f3f0',
    build(g, c) {
      const m = mat(c, 0.2);
      B(g, 0.36, 0.38, 0.5, m, 0, 0, 0.08);
      B(g, 0.38, 0.04, 0.52, m, 0, 0.38, 0.08);
      B(g, 0.42, 0.75, 0.16, m, 0, 0, -0.27);
    },
  },
  {
    id: 'shower', name: '샤워 부스', cat: 'bath', icon: '🚿', w: 1.2, d: 1.2, color: '#f4f3f0',
    build(g, c) {
      B(g, 1.2, 0.05, 1.2, mat(c, 0.3));
      B(g, 1.2, 2.0, 0.02, glassMat, 0, 0.05, 0.59, false);
      B(g, 0.02, 2.0, 1.2, glassMat, 0.59, 0.05, 0, false);
      B(g, 0.02, 0.4, 0.02, METAL(), 0, 2.0, -0.5, false);
      Cy(g, 0.13, 0.13, 0.015, METAL(), 0, 2.0, -0.35);
    },
  },

  /* ───── 테라스·소품 ───── */
  {
    id: 'pool', name: '인피니티 풀', cat: 'outdoor', icon: '🏊', w: 4.0, d: 8.0, color: '#d8d1c3',
    build(g, c) {
      const s = mat(c, 0.7);
      B(g, 4.0, 0.5, 0.2, s, 0, 0, 3.9);
      B(g, 4.0, 0.5, 0.2, s, 0, 0, -3.9);
      B(g, 0.2, 0.5, 7.6, s, 1.9, 0, 0);
      B(g, 0.2, 0.5, 7.6, s, -1.9, 0, 0);
      B(g, 3.6, 0.04, 7.6, mat('#5fb3cc', 0.4), 0, 0, 0);
      B(g, 3.6, 0.02, 7.6, waterMat, 0, 0.42, 0, false);
    },
  },
  {
    id: 'lounger', name: '선베드', cat: 'outdoor', icon: '🏖️', w: 0.7, d: 2.0, color: '#f2efe8',
    build(g, c) {
      B(g, 0.7, 0.25, 1.4, mat('#7a5b3e', 0.6), 0, 0.03, 0.3);
      B(g, 0.66, 0.07, 1.35, mat(c, 0.95), 0, 0.28, 0.3);
      const pivot = new THREE.Group();
      pivot.position.set(0, 0.3, -0.38);
      const back = B(pivot, 0.66, 0.07, 0.6, mat(c, 0.95), 0, 0, -0.3);
      back.position.y = 0.035;
      pivot.rotation.x = 0.65;
      g.add(pivot);
      B(g, 0.6, 0.03, 0.03, mat('#7a5b3e', 0.6), 0, 0, -0.6);
    },
  },
  {
    id: 'parasol', name: '파라솔', cat: 'outdoor', icon: '⛱️', w: 0.5, d: 0.5, color: '#efe9dc',
    build(g, c) {
      B(g, 0.45, 0.08, 0.45, BLACK());
      Cy(g, 0.025, 0.025, 2.45, METAL(), 0, 0.08, 0, 8);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.3, 0.45, 10, 1, true), mat(c, 0.95, 0, { side: THREE.DoubleSide }));
      cone.position.y = 2.38;
      cone.castShadow = true;
      g.add(cone);
    },
  },
  {
    id: 'outdoorSofa', name: '아웃도어 소파', cat: 'outdoor', icon: '🛋️', w: 2.4, d: 0.95, color: '#9c9a94',
    build(g, c) {
      const fr = mat('#5b4532', 0.6), f = mat(c, 0.95);
      B(g, 2.4, 0.3, 0.95, fr, 0, 0.05, 0);
      B(g, 2.2, 0.14, 0.78, f, 0, 0.35, 0.08);
      B(g, 2.4, 0.45, 0.14, fr, 0, 0.35, -0.405);
      B(g, 2.2, 0.38, 0.12, f, 0, 0.48, -0.28);
      B(g, 0.1, 0.25, 0.95, fr, -1.15, 0.35, 0);
      B(g, 0.1, 0.25, 0.95, fr, 1.15, 0.35, 0);
    },
  },
];

const byId = Object.fromEntries(CATALOG.map((c) => [c.id, c]));
export function getDef(type) { return byId[type]; }

export function buildItem(type, color) {
  const def = byId[type];
  const g = new THREE.Group();
  if (def) def.build(g, color || def.color);
  return g;
}

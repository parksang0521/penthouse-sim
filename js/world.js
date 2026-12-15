// 도시 배경, 하늘, 빌딩, 조명, 바닥재 — 펜트하우스를 둘러싼 "세계"
import * as THREE from 'three';
import { lampMat } from './furniture.js';

import { SLAB, WALL_H, FLOOR_H } from './constants.js';
export { SLAB, WALL_H, FLOOR_H };
const GROUND_Y = -120; // 지상 120m 높이의 펜트하우스

export function rng(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function toTex(c) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/* ───────────── 바닥재 텍스처 ───────────── */
function woodCanvas(hue, sat, light, seed, rows = 8) {
  const [c, g] = canvas(1024, 1024);
  const r = rng(seed);
  const rh = 1024 / rows;
  for (let row = 0; row < rows; row++) {
    let x = -r() * 400;
    while (x < 1024) {
      const len = 380 + r() * 420;
      g.fillStyle = `hsl(${hue + (r() - 0.5) * 6},${sat}%,${light + (r() - 0.5) * 8}%)`;
      g.fillRect(x, row * rh, len, rh);
      for (let k = 0; k < 18; k++) {
        g.strokeStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.03 + r() * 0.05})`;
        g.lineWidth = 1 + r() * 2;
        g.beginPath();
        const y0 = row * rh + 4 + r() * (rh - 8);
        g.moveTo(x, y0);
        for (let s = 1; s <= 8; s++) g.lineTo(x + (len * s) / 8, y0 + Math.sin(s * 0.9 + r() * 2) * 3);
        g.stroke();
      }
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(x, row * rh, 2, rh);
      x += len;
    }
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.fillRect(0, row * rh, 1024, 2);
  }
  return c;
}

function marbleCanvas(base, vein, seed, veinAlpha = 0.45) {
  const [c, g] = canvas(1024, 1024);
  const r = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 400; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.025})`;
    g.beginPath(); g.arc(r() * 1024, r() * 1024, 20 + r() * 120, 0, Math.PI * 2); g.fill();
  }
  g.strokeStyle = vein;
  for (let i = 0; i < 22; i++) {
    g.globalAlpha = 0.12 + r() * veinAlpha;
    g.lineWidth = 0.5 + r() * 2.5;
    g.beginPath();
    let x = r() * 1024, y = r() * 1024;
    g.moveTo(x, y);
    const ang = r() * Math.PI * 2;
    for (let s = 0; s < 60; s++) {
      x += Math.cos(ang + (r() - 0.5) * 1.4) * 14;
      y += Math.sin(ang + (r() - 0.5) * 1.4) * 14;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  g.globalAlpha = 1;
  g.fillStyle = 'rgba(0,0,0,0.2)';
  g.fillRect(511, 0, 2, 1024); g.fillRect(0, 511, 1024, 2);
  g.fillRect(0, 0, 1024, 1); g.fillRect(0, 0, 1, 1024);
  return c;
}

function concreteCanvas(seed) {
  const [c, g] = canvas(1024, 1024);
  const r = rng(seed);
  g.fillStyle = '#a19e98'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '40,38,35' : '255,255,250'},${r() * 0.05})`;
    g.beginPath(); g.arc(r() * 1024, r() * 1024, 10 + r() * 160, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = `rgba(0,0,0,${r() * 0.12})`;
    g.fillRect(r() * 1024, r() * 1024, 1.5, 1.5);
  }
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.fillRect(0, 0, 1024, 2); g.fillRect(0, 0, 2, 1024);
  return c;
}

export const FLOORS = {
  oak: { name: '화이트 오크', size: 2.4, rough: 0.6, make: () => woodCanvas(34, 36, 66, 1) },
  walnut: { name: '월넛', size: 2.4, rough: 0.55, make: () => woodCanvas(22, 34, 27, 2) },
  marble: { name: '화이트 마블', size: 2.4, rough: 0.16, make: () => marbleCanvas('#eeebe6', '#8a857f', 3) },
  nero: { name: '블랙 마블', size: 2.4, rough: 0.14, make: () => marbleCanvas('#1c1c1e', '#d6c194', 4, 0.6) },
  concrete: { name: '콘크리트', size: 3, rough: 0.45, make: () => concreteCanvas(5) },
};

/* ───────────── 빌딩 파사드 ───────────── */
function facade(kind, seed) {
  const r = rng(seed);
  const [c, g] = canvas(256, 256);
  const [e, ge] = canvas(256, 256);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, 256, 256);
  const cfg = {
    concrete: { frame: '#8e8b85', glass: ['#2d3945', '#3a4752'], mx: 16, my: 22 },
    glass: { frame: '#3f4b55', glass: ['#58758b', '#6d8ca2'], mx: 3, my: 6 },
    dark: { frame: '#26282c', glass: ['#1d2833', '#2a3846'], mx: 8, my: 14 },
  }[kind];
  g.fillStyle = cfg.frame; g.fillRect(0, 0, 256, 256);
  const lit = ['#ffd08a', '#ffdcae', '#ffe9c8', '#ffbf78', '#cfdcff'];
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      const x = i * 64 + cfg.mx / 2, y = j * 64 + cfg.my / 2, w = 64 - cfg.mx, h = 64 - cfg.my;
      const grd = g.createLinearGradient(0, y, 0, y + h);
      grd.addColorStop(0, cfg.glass[1]); grd.addColorStop(1, cfg.glass[0]);
      g.fillStyle = grd; g.fillRect(x, y, w, h);
      if (r() < 0.4) {
        ge.fillStyle = lit[Math.floor(r() * lit.length)];
        ge.globalAlpha = 0.55 + r() * 0.45;
        ge.fillRect(x, y, w, h);
        ge.globalAlpha = 1;
      }
    }
  }
  return { map: toTex(c), emissiveMap: toTex(e) };
}

// 빠른 렌더링을 위해 모든 빌딩을 소수의 지오메트리로 합친다
class GeoBuilder {
  constructor() { this.pos = []; this.nor = []; this.uv = []; }
  quad(a, b, c, d, n, uv) {
    const pts = [[a, uv[0]], [b, uv[1]], [c, uv[2]], [a, uv[0]], [c, uv[2]], [d, uv[3]]];
    for (const [p, t] of pts) { this.pos.push(...p); this.nor.push(...n); this.uv.push(...t); }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    return g;
  }
}

function addBox(sides, roof, cx, cz, w, d, y0, h, r) {
  const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, y1 = y0 + h;
  const U = 12, V = 14; // 텍스처 한 장 = 가로 12m × 세로 14m (4×4 창)
  const uo = Math.floor(r() * 4) / 4, vo = Math.floor(r() * 4) / 4;
  const uv = (len) => [[uo, vo], [uo + len / U, vo], [uo + len / U, vo + h / V], [uo, vo + h / V]];
  sides.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], uv(w));
  sides.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], uv(w));
  sides.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], uv(d));
  sides.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], uv(d));
  if (roof) roof.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
}

function groundTextures() {
  // 한 장 = 50m 블록. 가장자리에 도로(폭 10m)
  const [c, g] = canvas(512, 512);
  const [e, ge] = canvas(512, 512);
  const road = 51; // 5m = 51px
  g.fillStyle = '#1f2123'; g.fillRect(0, 0, 512, 512);
  g.fillStyle = '#44464a'; g.fillRect(road, road, 512 - road * 2, 512 - road * 2);
  g.fillStyle = '#3a3c3f'; g.fillRect(road + 10, road + 10, 512 - road * 2 - 20, 512 - road * 2 - 20);
  g.strokeStyle = '#8b887a'; g.setLineDash([18, 18]); g.lineWidth = 2;
  g.beginPath(); g.moveTo(0, 1); g.lineTo(512, 1); g.moveTo(1, 0); g.lineTo(1, 512); g.stroke();
  ge.fillStyle = '#000'; ge.fillRect(0, 0, 512, 512);
  ge.fillStyle = 'rgba(255,150,70,0.28)';
  ge.fillRect(0, 0, 512, road); ge.fillRect(0, 512 - road, 512, road);
  ge.fillRect(0, 0, road, 512); ge.fillRect(512 - road, 0, road, 512);
  ge.fillStyle = '#ffcf8a';
  for (let i = 0; i < 512; i += 40) {
    for (const p of [road - 4, 512 - road + 4]) {
      ge.beginPath(); ge.arc(i, p, 3, 0, 7); ge.fill();
      ge.beginPath(); ge.arc(p, i, 3, 0, 7); ge.fill();
    }
  }
  return { map: toTex(c), emissiveMap: toTex(e) };
}

/* ───────────── 시간대 프리셋 ───────────── */
const PRESETS = {
  day: {
    top: '#2d6cc0', horizon: '#cde0ef', bottom: '#aeb9c2', sun: [0.45, 0.8, 0.4], sunColor: '#fff3e2', sunI: 3.2,
    hemiSky: '#dbeaff', hemiGround: '#857b6d', hemiI: 1.1, env: 0.75, win: 0, lamp: 0, road: 0, interior: 0,
    exposure: 1.0, disc: '#fff6e0', fog: [400, 2400],
  },
  sunset: {
    top: '#26345f', horizon: '#ff9152', bottom: '#4b3b4f', sun: [-0.5, 0.1, 0.86], sunColor: '#ffa766', sunI: 2.6,
    hemiSky: '#ffc49a', hemiGround: '#3b2f3a', hemiI: 0.75, env: 0.45, win: 0.35, lamp: 1.4, road: 0.5, interior: 5,
    exposure: 1.05, disc: '#ffb873', fog: [300, 2000],
  },
  night: {
    top: '#03060f', horizon: '#1a2544', bottom: '#05070c', sun: [0.3, 0.55, -0.6], sunColor: '#9fb3ff', sunI: 0.3,
    hemiSky: '#34416c', hemiGround: '#0b0b10', hemiI: 0.35, env: 0.18, win: 1.15, lamp: 3.2, road: 1.4, interior: 11,
    exposure: 1.15, disc: '#eef2ff', fog: [300, 2400],
  },
};

export function createWorld(scene, renderer) {
  const r = rng(7);

  /* 하늘 */
  const skyU = { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, bottom: { value: new THREE.Color() } };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(4000, 32, 16),
    new THREE.ShaderMaterial({
      uniforms: skyU, side: THREE.BackSide, depthWrite: false,
      vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; varying vec3 vP;
        void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(horizon, top, pow(smoothstep(0.0, 0.55, h), 0.7)) : mix(horizon, bottom, smoothstep(0.0, 0.12, -h));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    })
  );
  sky.renderOrder = -1;
  scene.add(sky);

  const disc = new THREE.Mesh(new THREE.SphereGeometry(60, 24, 12), new THREE.MeshBasicMaterial({ color: '#fff', fog: false }));
  scene.add(disc);

  scene.fog = new THREE.Fog('#cde0ef', 400, 2400);

  /* 조명 */
  const hemi = new THREE.HemisphereLight('#ffffff', '#444444', 1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffffff', 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 220 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.target.position.set(0, 0, 3);
  scene.add(sun, sun.target);

  const interiorLights = [];
  const lightSpots = [
    [-8, -5, 0], [-9.5, 2, 0], [-1, -6.5, 0], [-2, 4.5, 0], [7, -4, 0], [6.5, 5, 0],
    [-7, -4, 1], [-5, 5, 1], [8, -5, 1], [8, 5, 1], [-0.5, 0, 1],
  ];
  for (const [x, z, lv] of lightSpots) {
    const pl = new THREE.PointLight('#ffd7a8', 0, 14, 2);
    pl.position.set(x, lv * FLOOR_H + WALL_H - 0.7, z);
    scene.add(pl);
    interiorLights.push(pl);
  }

  /* 지상 + 도시 */
  const gt = groundTextures();
  gt.map.repeat.set(120, 120); gt.emissiveMap.repeat.set(120, 120);
  gt.map.offset.set(0.5, 0.5); gt.emissiveMap.offset.set(0.5, 0.5);
  const groundMat = new THREE.MeshStandardMaterial({ map: gt.map, emissiveMap: gt.emissiveMap, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.95 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = GROUND_Y;
  scene.add(ground);

  const kinds = ['concrete', 'glass', 'dark'];
  const facadeMats = {};
  const builders = {};
  kinds.forEach((k, i) => {
    const f = facade(k, 11 + i);
    facadeMats[k] = new THREE.MeshStandardMaterial({
      map: f.map, emissiveMap: f.emissiveMap, emissive: '#ffffff', emissiveIntensity: 0,
      roughness: k === 'glass' ? 0.25 : 0.8, metalness: k === 'glass' ? 0.4 : 0.05,
    });
    builders[k] = new GeoBuilder();
  });
  const roofs = new GeoBuilder();

  for (let i = -9; i <= 9; i++) {
    for (let j = -9; j <= 9; j++) {
      if (i === 0 && j === 0) continue;
      const cx = i * 50, cz = j * 50, dist = Math.hypot(cx, cz);
      const roll = r();
      const n = roll < 0.35 ? 1 : roll < 0.65 ? 2 : 4;
      const lots = n === 1 ? [[0, 0, 26 + r() * 12, 26 + r() * 12]]
        : n === 2 ? [[-10, 0, 16, 28 + r() * 8], [10, 0, 16, 28 + r() * 8]]
        : [[-10, -10, 15, 15], [10, -10, 15, 15], [-10, 10, 15, 15], [10, 10, 15, 15]];
      for (const lot of lots) {
        if (n === 4 && r() < 0.2) continue;
        let h = 18 + r() * r() * 115;
        if (dist > 150 && r() < 0.09) h = 140 + r() * 150; // 랜드마크 타워
        if (dist < 110) h = Math.min(h, 60);
        else if (dist < 220) h = Math.min(h, 95);
        const kind = h > 115 ? (r() < 0.7 ? 'glass' : 'dark') : kinds[Math.floor(r() * 3)];
        addBox(builders[kind], roofs, cx + lot[0], cz + lot[1], lot[2], lot[3], GROUND_Y, h, r);
      }
    }
  }
  // 내가 사는 타워 (슬래브 바로 아래)
  addBox(builders.glass, null, 0, 3, 24.6, 24.6, GROUND_Y, -GROUND_Y - 0.4, r);

  for (const k of kinds) {
    const m = new THREE.Mesh(builders[k].build(), facadeMats[k]);
    scene.add(m);
  }
  const roofMat = new THREE.MeshStandardMaterial({ color: '#3b3c40', roughness: 0.9 });
  scene.add(new THREE.Mesh(roofs.build(), roofMat));

  /* 펜트하우스 슬래브 */
  const slabMat = new THREE.MeshStandardMaterial({ color: '#d8d4cc', roughness: 0.8 });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(24.6, 0.4, 24.6), slabMat);
  slab.position.set(0, -0.2, 3);
  slab.receiveShadow = true;
  scene.add(slab);

  // 실내 바닥
  const floorMats = {};
  const floorMats2 = {}; // 2층용: 도형 UV가 미터 단위라 반복값이 다름
  for (const [id, f] of Object.entries(FLOORS)) {
    const tex = toTex(f.make());
    tex.repeat.set(24 / f.size, 18 / f.size);
    floorMats[id] = new THREE.MeshStandardMaterial({ map: tex, roughness: f.rough, metalness: 0 });
    const tex2 = tex.clone();
    tex2.repeat.set(1 / f.size, 1 / f.size);
    tex2.needsUpdate = true;
    floorMats2[id] = new THREE.MeshStandardMaterial({ map: tex2, roughness: f.rough, metalness: 0 });
    f.preview = tex.image.toDataURL('image/jpeg', 0.7);
  }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 18), floorMats.oak);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.006, 0);
  floor.receiveShadow = true;
  scene.add(floor);

  // 테라스 데크
  const deckTex = toTex(woodCanvas(26, 30, 42, 9, 12));
  deckTex.repeat.set(24 / 2, 6 / 2);
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(24, 6), new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.8 }));
  deck.rotation.x = -Math.PI / 2;
  deck.position.set(0, 0.006, 12);
  deck.receiveShadow = true;
  scene.add(deck);

  // 테라스 유리 난간
  const railGlass = new THREE.MeshPhysicalMaterial({ color: '#cfe3ea', roughness: 0.05, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide });
  const railMetal = new THREE.MeshStandardMaterial({ color: '#2b2c2f', roughness: 0.3, metalness: 0.8 });
  const rail = (x1, z1, x2, z2) => {
    const L = Math.hypot(x2 - x1, z2 - z1);
    const g = new THREE.Group();
    g.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
    g.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    const p = new THREE.Mesh(new THREE.BoxGeometry(L, 1.05, 0.02), railGlass); p.position.y = 0.55; g.add(p);
    const h = new THREE.Mesh(new THREE.BoxGeometry(L, 0.05, 0.07), railMetal); h.position.y = 1.1; h.castShadow = true; g.add(h);
    scene.add(g);
  };
  rail(-12.15, 15.15, 12.15, 15.15);
  rail(-12.15, 9, -12.15, 15.15);
  rail(12.15, 9, 12.15, 15.15);

  // 꼭대기 층 천장·지붕 (둘러보기 모드에서만 보임). 1층 천장은 main.js의 2층 슬래브 밑면
  const ROOF_Y = FLOOR_H + WALL_H;
  const ceiling = new THREE.Group();
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(24.3, 18.3), new THREE.MeshStandardMaterial({ color: '#f3f1ec', roughness: 1 }));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(0, ROOF_Y, 0);
  ceil.castShadow = true;
  ceiling.add(ceil);
  const dlGeo = new THREE.CircleGeometry(0.07, 16);
  for (let x = -10.8; x <= 10.8; x += 2.4) {
    for (let z = -7.8; z <= 7.8; z += 2.4) {
      const d = new THREE.Mesh(dlGeo, lampMat);
      d.rotation.x = Math.PI / 2;
      d.position.set(x, ROOF_Y - 0.005, z);
      ceiling.add(d);
    }
  }
  // 외부 지붕 (천장이 보일 때 함께)
  const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(24.4, 0.3, 18.4), slabMat);
  roofSlab.position.set(0, ROOF_Y + 0.15, 0);
  roofSlab.castShadow = true;
  ceiling.add(roofSlab);
  ceiling.visible = false;
  scene.add(ceiling);

  /* API */
  function setTime(name) {
    const p = PRESETS[name] || PRESETS.sunset;
    skyU.top.value.set(p.top); skyU.horizon.value.set(p.horizon); skyU.bottom.value.set(p.bottom);
    scene.fog.color.set(p.horizon);
    scene.fog.near = p.fog[0]; scene.fog.far = p.fog[1];
    const dir = new THREE.Vector3(...p.sun).normalize();
    sun.position.copy(sun.target.position).addScaledVector(dir, 90);
    sun.color.set(p.sunColor); sun.intensity = p.sunI;
    hemi.color.set(p.hemiSky); hemi.groundColor.set(p.hemiGround); hemi.intensity = p.hemiI;
    scene.environmentIntensity = p.env;
    for (const k of kinds) facadeMats[k].emissiveIntensity = p.win;
    groundMat.emissiveIntensity = p.road;
    lampMat.emissiveIntensity = p.lamp;
    for (const l of interiorLights) l.intensity = p.interior;
    renderer.toneMappingExposure = p.exposure;
    disc.material.color.set(p.disc);
    disc.userData.dir = dir;
  }

  function setFloor(id) {
    floor.material = floorMats[id] || floorMats.oak;
  }

  function update(camera) {
    sky.position.copy(camera.position);
    if (disc.userData.dir) disc.position.copy(camera.position).addScaledVector(disc.userData.dir, 3200);
  }

  const floorMat2 = (id) => floorMats2[id] || floorMats2.walnut;

  return { setTime, setFloor, floorMat2, update, ceiling };
}

// SKYLINE · 펜트하우스 스튜디오 — 메인 앱 (복층 지원)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CATALOG, CATEGORIES, getDef, buildItem, lampMat } from './furniture.js';
import { createWorld, FLOORS } from './world.js';
import { SLAB, WALL_H, FLOOR_H, SLAB_T } from './constants.js';
import { DEFAULT_LAYOUT, EMPTY_LAYOUT } from './layout.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const STORAGE_KEY = 'skyline-penthouse-v2';
const GRID = 0.25;
const WALL_T = { wall: 0.15, half: 0.15, glass: 0.06 };
const RAIL_T = 0.05;
const EYE = 1.65;
const PLAYER_R = 0.28;
const IN = { minX: -12, maxX: 12, minZ: -9, maxZ: 9 }; // 2층 슬래브(실내) 범위
const WALL_COLORS = ['#efebe4', '#f7f6f2', '#d9d3c7', '#b9b2a6', '#8a8a86', '#3d3e40', '#4b5a52', '#6b5444'];
const LEVEL_NAMES = ['1층', '2층'];

/* ═════════════ 렌더러 / 씬 ═════════════ */
const stage = $('#stage');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.domElement.classList.add('three');
renderer.domElement.tabIndex = 0;
stage.prepend(renderer.domElement);
const dom = renderer.domElement;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 6000);
camera.position.set(20, 28, 34);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const world = createWorld(scene, renderer);

/* ═════════════ 상태 ═════════════ */
let idSeq = Date.now() % 1e6;
const newId = (p) => p + (idSeq++).toString(36);

function normalize(s) {
  const out = structuredClone(s);
  out.walls = (out.walls || []).map((w) => ({ ...w, id: w.id || newId('w'), type: w.type || 'wall', level: w.level || 0 }));
  out.items = (out.items || []).filter((i) => getDef(i.type))
    .map((i) => ({ ...i, id: i.id || newId('i'), rot: i.rot || 0, level: getDef(i.type).groundOnly ? 0 : i.level || 0 }));
  out.voids = (out.voids || []).map((v) => ({ ...v, id: v.id || newId('v') }));
  out.floor = FLOORS[out.floor] ? out.floor : 'oak';
  out.floor2 = FLOORS[out.floor2] ? out.floor2 : 'walnut';
  out.wallColor = out.wallColor || '#efebe4';
  out.time = out.time || 'sunset';
  return out;
}
function loadState() {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (s && Array.isArray(s.walls)) return normalize(s);
  } catch { /* 무시 */ }
  return normalize(DEFAULT_LAYOUT);
}
let state = loadState();
function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  rebuildUpper();
  updateStats();
}

const undoStack = [];
function snapshot() {
  undoStack.push(JSON.stringify(state));
  if (undoStack.length > 100) undoStack.shift();
}
function undo() {
  if (!undoStack.length) return toast('더 이상 되돌릴 작업이 없어요');
  state = JSON.parse(undoStack.pop());
  applyState();
  toast('되돌렸어요');
}

/* ═════════════ 카메라 컨트롤 ═════════════ */
const controls = new OrbitControls(camera, dom);
controls.target.set(0, 0, 2);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 3;
controls.maxDistance = 140;
controls.maxPolarAngle = Math.PI * 0.49;
controls.update();

const plc = new PointerLockControls(camera, dom);
let dragLook = false; // 포인터 잠금이 안 되는 환경(앱 미리보기 등)에서는 드래그로 시선 이동
const walkActive = () => plc.isLocked || dragLook;
function startWalk() {
  try { plc.lock(); } catch { /* 지원 안 됨 */ }
  setTimeout(() => {
    if (mode === 'walk' && !plc.isLocked) {
      dragLook = true;
      $('#walk-overlay').classList.add('hidden');
      $('#crosshair').classList.remove('hidden');
      toast('마우스를 끌어서 시선을 돌리세요 · ESC 일시정지');
    }
  }, 350);
}

let camAnim = null;
function animateCamera(pos, target, dur = 0.8) {
  camAnim = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: target, t: 0, dur };
}

/* ═════════════ 벽 ═════════════ */
const wallMat = new THREE.MeshStandardMaterial({ color: state.wallColor, roughness: 0.92 });
const capMat = new THREE.MeshStandardMaterial({ color: '#8b6b4a', roughness: 0.5 });
const glassMat = new THREE.MeshPhysicalMaterial({
  color: '#cfe3ea', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16,
  envMapIntensity: 2, depthWrite: false, side: THREE.DoubleSide,
});
const frameMat = new THREE.MeshStandardMaterial({ color: '#2b2c2f', roughness: 0.35, metalness: 0.7 });
const hlMat = new THREE.MeshBasicMaterial({ color: '#ff5a4a', transparent: true, opacity: 0.6, depthWrite: false });
const ghostWallMat = new THREE.MeshBasicMaterial({ color: '#c9a86a', transparent: true, opacity: 0.55, depthWrite: false });

const wallsGroup = new THREE.Group();
scene.add(wallsGroup);
let lowWalls = false;

function makeWallObject(w, override) {
  const dx = w.x2 - w.x1, dz = w.z2 - w.z1, L = Math.hypot(dx, dz);
  const g = new THREE.Group();
  g.position.set((w.x1 + w.x2) / 2, (w.level || 0) * FLOOR_H, (w.z1 + w.z2) / 2);
  g.rotation.y = -Math.atan2(dz, dx);
  g.userData.wallId = w.id;
  g.userData.level = w.level || 0;
  const add = (sx, sy, sz, m, y, x = 0, cast = true) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), override || m);
    mesh.position.set(x, y, 0);
    mesh.castShadow = cast && !override;
    mesh.receiveShadow = !override;
    mesh.userData.wallId = w.id;
    g.add(mesh);
  };
  if (w.type === 'glass') {
    add(L, WALL_H - 0.12, 0.024, glassMat, WALL_H / 2, 0, false);
    add(L, 0.06, 0.09, frameMat, 0.03);
    add(L, 0.06, 0.09, frameMat, WALL_H - 0.03);
    const n = Math.max(1, Math.round(L / 2.2));
    for (let i = 0; i <= n; i++) add(0.05, WALL_H, 0.08, frameMat, WALL_H / 2, -L / 2 + (i * L) / n);
  } else if (w.type === 'half') {
    add(L + 0.15, 1.05, 0.15, wallMat, 0.525);
    add(L + 0.19, 0.04, 0.21, capMat, 1.07);
  } else {
    add(L + 0.15, WALL_H, 0.15, wallMat, WALL_H / 2);
  }
  return g;
}

function disposeChildren(group) {
  for (const c of [...group.children]) {
    c.traverse((o) => o.geometry && o.geometry.dispose());
    group.remove(c);
  }
}

function rebuildWalls() {
  hoverWallId = null;
  disposeChildren(wallsGroup);
  for (const w of state.walls) wallsGroup.add(makeWallObject(w));
  applyWallHeight();
  applyVisibility();
}

function applyWallHeight() {
  const s = lowWalls && mode !== 'walk' ? 0.3 : 1;
  for (const g of wallsGroup.children) g.scale.y = s;
  $('#btn-walls').textContent = `벽 높이: ${lowWalls ? '낮게' : '전체'}`;
}

/* ═════════════ 가구 ═════════════ */
const itemsGroup = new THREE.Group();
scene.add(itemsGroup);
const itemObjs = new Map();

function makeItemObject(it) {
  const g = buildItem(it.type, it.color);
  g.position.set(it.x, (it.level || 0) * FLOOR_H, it.z);
  g.rotation.y = it.rot || 0;
  g.userData.level = it.level || 0;
  g.traverse((o) => { o.userData.itemId = it.id; });
  return g;
}
function rebuildItems() {
  disposeChildren(itemsGroup);
  itemObjs.clear();
  for (const it of state.items) {
    const o = makeItemObject(it);
    itemsGroup.add(o);
    itemObjs.set(it.id, o);
  }
  applyVisibility();
}
function replaceItemObject(id) {
  const it = state.items.find((i) => i.id === id);
  const old = itemObjs.get(id);
  if (old) { old.traverse((o) => o.geometry && o.geometry.dispose()); itemsGroup.remove(old); }
  if (!it) { itemObjs.delete(id); return; }
  const o = makeItemObject(it);
  itemsGroup.add(o);
  itemObjs.set(id, o);
  if (selectedId === id) selBox.setFromObject(o);
}

/* ═════════════ 2층 슬래브 · 보이드 · 난간 ═════════════ */
const upperGroup = new THREE.Group();
scene.add(upperGroup);
const slabMat = new THREE.MeshStandardMaterial({ color: '#f3f1ec', roughness: 0.95 });
const railGlassMat = new THREE.MeshPhysicalMaterial({ color: '#cfe3ea', roughness: 0.05, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide });
const railMetalMat = new THREE.MeshStandardMaterial({ color: '#2b2c2f', roughness: 0.3, metalness: 0.8 });
const downlightGeo = new THREE.CircleGeometry(0.07, 16);
let railSegs = [];  // 2층 난간 충돌 선분
let stairList = []; // 계단 정보 (충돌·높이 계산용)

const stairItems = () => state.items.filter((i) => getDef(i.type)?.stairs);

// 계단의 로컬 좌표(앞 = +z = 아래쪽 입구) → 월드
function stairInfo(it) {
  const def = getDef(it.type);
  const c = Math.cos(it.rot), s = Math.sin(it.rot), hw = def.w / 2, hd = def.d / 2;
  const W = (lx, lz) => [it.x + lx * c + lz * s, it.z - lx * s + lz * c];
  return {
    it, c, s, hw, hd,
    poly: [W(-hw, hd), W(hw, hd), W(hw, -hd), W(-hw, -hd)],
    fl: W(-hw, hd), fr: W(hw, hd), bl: W(-hw, -hd), br: W(hw, -hd),
  };
}
const toLocal = (st, px, pz) => {
  const rx = px - st.it.x, rz = pz - st.it.z;
  return [rx * st.c - rz * st.s, rx * st.s + rz * st.c];
};

function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
const voidPoly = (v) => [[v.x1, v.z1], [v.x2, v.z1], [v.x2, v.z2], [v.x1, v.z2]];
function upperHoles() {
  return [...state.voids.map(voidPoly), ...stairList.map((s) => s.poly)];
}
function upperSlabAt(x, z) {
  if (x < IN.minX || x > IN.maxX || z < IN.minZ || z > IN.maxZ) return false;
  return !upperHoles().some((p) => pointInPoly(x, z, p));
}

function addRail(x1, z1, x2, z2) {
  const L = Math.hypot(x2 - x1, z2 - z1);
  if (L < 0.05) return;
  const g = new THREE.Group();
  g.position.set((x1 + x2) / 2, FLOOR_H, (z1 + z2) / 2);
  g.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
  const p = new THREE.Mesh(new THREE.BoxGeometry(L, 1.0, 0.02), railGlassMat); p.position.y = 0.52; g.add(p);
  const h = new THREE.Mesh(new THREE.BoxGeometry(L, 0.05, 0.06), railMetalMat); h.position.y = 1.05; h.castShadow = true; g.add(h);
  upperGroup.add(g);
  railSegs.push({ x1, z1, x2, z2 });
}
const onBoundary = (x1, z1, x2, z2) =>
  (Math.abs(x1 - x2) < 1e-3 && (Math.abs(x1 - IN.minX) < 1e-3 || Math.abs(x1 - IN.maxX) < 1e-3)) ||
  (Math.abs(z1 - z2) < 1e-3 && (Math.abs(z1 - IN.minZ) < 1e-3 || Math.abs(z1 - IN.maxZ) < 1e-3));

function rebuildUpper() {
  disposeChildren(upperGroup);
  railSegs = [];
  stairList = stairItems().map(stairInfo);

  const shape = new THREE.Shape();
  // 도형 좌표 (x, -z) → x축 -90° 회전하면 월드 (x, z)
  shape.moveTo(IN.minX, -IN.minZ);
  shape.lineTo(IN.maxX, -IN.minZ);
  shape.lineTo(IN.maxX, -IN.maxZ);
  shape.lineTo(IN.minX, -IN.maxZ);
  shape.closePath();
  // 구멍이 외곽선에 딱 붙으면 삼각분할이 깨지므로 2cm 안쪽으로
  const e = 0.02;
  for (const poly of upperHoles()) {
    const path = new THREE.Path();
    poly.forEach(([x, z], i) => {
      const px = clamp(x, IN.minX + e, IN.maxX - e), pz = clamp(z, IN.minZ + e, IN.maxZ - e);
      if (i) path.lineTo(px, -pz); else path.moveTo(px, -pz);
    });
    path.closePath();
    shape.holes.push(path);
  }
  const slab = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: SLAB_T - 0.03, bevelEnabled: false }), slabMat);
  slab.rotation.x = -Math.PI / 2;
  slab.position.y = FLOOR_H - SLAB_T;
  slab.castShadow = slab.receiveShadow = true;
  upperGroup.add(slab);

  const top = new THREE.Mesh(new THREE.ShapeGeometry(shape), world.floorMat2(state.floor2));
  top.rotation.x = -Math.PI / 2;
  top.position.y = FLOOR_H + 0.004;
  top.receiveShadow = true;
  upperGroup.add(top);

  // 1층 천장 매입등
  const holes = upperHoles();
  for (let x = -10.8; x <= 10.8; x += 2.4) {
    for (let z = -7.8; z <= 7.8; z += 2.4) {
      if (holes.some((p) => pointInPoly(x, z, p))) continue;
      const d = new THREE.Mesh(downlightGeo, lampMat);
      d.rotation.x = Math.PI / 2;
      d.position.set(x, WALL_H - 0.005, z);
      upperGroup.add(d);
    }
  }

  // 보이드 난간 (외곽선 위는 생략)
  for (const v of state.voids) {
    const p = voidPoly(v);
    for (let i = 0; i < 4; i++) {
      const [x1, z1] = p[i], [x2, z2] = p[(i + 1) % 4];
      if (!onBoundary(x1, z1, x2, z2)) addRail(x1, z1, x2, z2);
    }
  }
  // 계단 구멍 난간: 양옆 + 아래쪽(앞). 위쪽(뒤)은 2층 출입구
  for (const st of stairList) {
    addRail(...st.fl, ...st.bl);
    addRail(...st.fr, ...st.br);
    addRail(...st.fl, ...st.fr);
  }
  applyVisibility();
}

/* ═════════════ 보조 오브젝트 ═════════════ */
const grid = new THREE.GridHelper(24, 48, 0x6d6352, 0x3a3833);
grid.position.set(0, 0.012, 3);
grid.material.transparent = true;
grid.material.opacity = 0.55;
scene.add(grid);

const marker = new THREE.Mesh(
  new THREE.RingGeometry(0.1, 0.17, 28),
  new THREE.MeshBasicMaterial({ color: '#e2c48e', side: THREE.DoubleSide, depthTest: false, transparent: true })
);
marker.rotation.x = -Math.PI / 2;
marker.renderOrder = 10;
marker.visible = false;
scene.add(marker);

const selBox = new THREE.BoxHelper(undefined, 0xe2c48e);
selBox.visible = false;
selBox.material.depthTest = false;
selBox.renderOrder = 10;
scene.add(selBox);

/* ═════════════ 레이캐스트 ═════════════ */
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function setRay(e) {
  const r = dom.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
}
function floorPoint(e) {
  setRay(e);
  const p = new THREE.Vector3();
  return raycaster.ray.intersectPlane(floorPlane, p) ? p : null;
}
function pickWall(e) {
  setRay(e);
  const objs = wallsGroup.children.filter((g) => g.userData.level === viewLevel);
  for (const h of raycaster.intersectObjects(objs, true)) {
    if (h.object.userData.wallId) return { id: h.object.userData.wallId, point: h.point };
  }
  return null;
}
function pickItem(e) {
  setRay(e);
  const objs = itemsGroup.children.filter((g) => g.userData.level === viewLevel);
  for (const h of raycaster.intersectObjects(objs, true)) {
    if (h.object.userData.itemId) return { id: h.object.userData.itemId, point: h.point };
  }
  return null;
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clampSlab = (x, z) => [clamp(x, SLAB.minX, SLAB.maxX), clamp(z, SLAB.minZ, SLAB.maxZ)];

/* ═════════════ 모드 / 층 / 도구 ═════════════ */
let mode = 'structure';
let viewLevel = 0;
let tool = 'wall';
let drawStart = null;
let previewObj = null;
let hoverWallId = null;
let placing = null; // { type, rot, ghost }
let selectedId = null;
let drag = null;
let savedOrbit = null;
let walkPose = { x: 2, z: 7.5, yaw: Math.PI, foot: 0 };

function applyVisibility() {
  const showUpper = mode === 'walk' || viewLevel === 1;
  upperGroup.visible = showUpper;
  for (const g of wallsGroup.children) g.visible = g.userData.level === 0 || showUpper;
  for (const g of itemsGroup.children) g.visible = g.userData.level === 0 || showUpper;
}

function setViewLevel(l) {
  if (l === viewLevel) return;
  cancelDrawing();
  cancelPlacing();
  deselect();
  setWallHighlight(null);
  const dy = (l - viewLevel) * FLOOR_H;
  viewLevel = l;
  floorPlane.constant = -l * FLOOR_H;
  grid.position.y = l * FLOOR_H + 0.012;
  camAnim = null;
  animateCamera(camera.position.clone().setY(camera.position.y + dy), controls.target.clone().setY(l * FLOOR_H), 0.5);
  applyVisibility();
  syncUI();
  updateHint();
}

function setMode(m) {
  if (m === mode) return;
  cancelDrawing();
  cancelPlacing();
  deselect();
  setWallHighlight(null);
  if (mode === 'walk') {
    const yaw = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ').y;
    walkPose = { x: camera.position.x, z: camera.position.z, yaw, foot: walker.foot };
    if (plc.isLocked) plc.unlock();
    dragLook = false;
    camera.position.copy(savedOrbit.pos);
    controls.target.copy(savedOrbit.target);
    camera.up.set(0, 1, 0);
    controls.update();
  }
  if (m === 'walk') {
    savedOrbit = { pos: camera.position.clone(), target: controls.target.clone() };
    camAnim = null;
    placeWalker(walkPose.x, walkPose.z, walkPose.yaw, walkPose.foot > FLOOR_H / 2 ? 1 : 0);
  }
  mode = m;
  controls.enabled = m !== 'walk';
  grid.visible = m === 'structure';
  world.ceiling.visible = m === 'walk';
  marker.visible = false;
  applyWallHeight();
  applyVisibility();
  $$('.modes button').forEach((b) => b.classList.toggle('active', b.dataset.mode === m));
  $$('.panel').forEach((p) => p.classList.toggle('active', p.id === `panel-${m}`));
  $('#walk-overlay').classList.toggle('hidden', m !== 'walk');
  $('#minimap').classList.toggle('hidden', m !== 'walk');
  $('#crosshair').classList.add('hidden');
  for (const id of ['#btn-walls', '#level-seg']) $(id).classList.toggle('hidden', m === 'walk');
  $('#btn-plan').parentElement.classList.toggle('hidden', m === 'walk');
  updateHint();
}

function setTool(t) {
  cancelDrawing();
  setWallHighlight(null);
  tool = t;
  $$('.tools button').forEach((b) => b.classList.toggle('active', b.dataset.tool === t));
  if (t === 'void' && viewLevel !== 1) {
    setViewLevel(1);
    toast('오픈 보이드는 2층 바닥에 뚫어요 → 2층으로 이동');
  }
  updateHint();
}

function updateHint() {
  let h = '';
  const lv = `[${LEVEL_NAMES[viewLevel]}] `;
  if (mode === 'structure') {
    if (tool === 'erase') h = lv + '지울 벽(또는 2층의 보이드)을 클릭하세요';
    else if (tool === 'door') h = lv + '벽을 클릭하면 문(1m)이, 통유리는 슬라이딩 도어(1.6m)가 뚫려요';
    else if (tool === 'void') h = drawStart
      ? '반대쪽 모서리를 클릭 · 우클릭/ESC 취소'
      : '[2층] 두 모서리를 클릭해 바닥을 뚫으면 1층부터 2층까지 트인 공간이 생겨요';
    else h = lv + (drawStart
      ? '끝점을 클릭 (이어서 그리기) · 우클릭/ESC 종료 · Shift: 자유 각도'
      : '바닥을 클릭해 벽 시작점 지정 · 드래그: 시점 회전 · 휠: 확대 · 우클릭 드래그: 이동');
  } else if (mode === 'interior') {
    h = lv + (placing
      ? '클릭해서 배치 · R 회전 (Shift+R 15°) · Shift+클릭 연속 배치 · ESC 취소'
      : '가구를 끌어서 이동 · 클릭해서 선택 · R 회전 · Del 삭제 · Ctrl+D 복제 · PgUp/PgDn 층 전환');
  } else {
    h = 'WASD 이동 · 마우스로 둘러보기 · Shift 달리기 · 계단으로 걸어가면 2층으로 · ESC 일시정지';
  }
  $('#hint').textContent = h;
}

/* ═════════════ 구조 설계: 벽 그리기 ═════════════ */
function snapPoint(p, from, free) {
  let best = null, bd = 0.4;
  for (const w of state.walls) {
    for (const [ex, ez] of [[w.x1, w.z1], [w.x2, w.z2]]) {
      const d = Math.hypot(p.x - ex, p.z - ez);
      if (d < bd) { bd = d; best = { x: ex, z: ez }; }
    }
  }
  if (best) return best;
  let x = Math.round(p.x / GRID) * GRID, z = Math.round(p.z / GRID) * GRID;
  if (from && !free) {
    const dx = x - from.x, dz = z - from.z, L = Math.hypot(dx, dz);
    if (L > 0) {
      const a = Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) * (Math.PI / 4);
      const Lr = Math.round(L / GRID) * GRID;
      x = from.x + Math.cos(a) * Lr;
      z = from.z + Math.sin(a) * Lr;
    }
  }
  [x, z] = clampSlab(x, z);
  return { x: +x.toFixed(3), z: +z.toFixed(3) };
}

function clearPreview() {
  if (previewObj) {
    previewObj.traverse((o) => o.geometry && o.geometry.dispose());
    scene.remove(previewObj);
    previewObj = null;
  }
  $('#measure').classList.add('hidden');
}
function cancelDrawing() {
  drawStart = null;
  clearPreview();
  updateHint();
}

function setWallHighlight(id) {
  if (hoverWallId === id) return;
  const restore = (wid) => {
    const g = wallsGroup.children.find((c) => c.userData.wallId === wid);
    if (g) g.traverse((o) => { if (o.isMesh && o.userData.orig) { o.material = o.userData.orig; delete o.userData.orig; } });
  };
  if (hoverWallId) restore(hoverWallId);
  hoverWallId = id;
  if (id) {
    const g = wallsGroup.children.find((c) => c.userData.wallId === id);
    if (g) g.traverse((o) => { if (o.isMesh) { o.userData.orig = o.material; o.material = hlMat; } });
  }
}

function showMeasure(text, x, z) {
  const mid = new THREE.Vector3(x, viewLevel * FLOOR_H, z).project(camera);
  const r = dom.getBoundingClientRect();
  const m = $('#measure');
  m.textContent = text;
  m.style.left = `${((mid.x + 1) / 2) * r.width}px`;
  m.style.top = `${((1 - mid.y) / 2) * r.height}px`;
  m.classList.remove('hidden');
}

function voidRect(a, b) {
  return {
    x1: clamp(Math.min(a.x, b.x), IN.minX, IN.maxX), x2: clamp(Math.max(a.x, b.x), IN.minX, IN.maxX),
    z1: clamp(Math.min(a.z, b.z), IN.minZ, IN.maxZ), z2: clamp(Math.max(a.z, b.z), IN.minZ, IN.maxZ),
  };
}

function structureHover(e) {
  if (tool === 'erase' || tool === 'door') {
    marker.visible = false;
    const h = pickWall(e);
    setWallHighlight(h ? h.id : null);
    dom.style.cursor = h ? 'pointer' : '';
    return;
  }
  const p = floorPoint(e);
  if (!p) return;
  const isVoid = tool === 'void';
  const s = snapPoint(p, isVoid ? null : drawStart, e.shiftKey || isVoid);
  marker.position.set(s.x, viewLevel * FLOOR_H + 0.02, s.z);
  marker.visible = true;
  dom.style.cursor = 'crosshair';
  if (!drawStart) return;
  clearPreview();
  if (isVoid) {
    const v = voidRect(drawStart, s);
    const w = v.x2 - v.x1, d = v.z2 - v.z1;
    if (w < 0.05 || d < 0.05) return;
    previewObj = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), ghostWallMat);
    previewObj.position.set((v.x1 + v.x2) / 2, FLOOR_H + 0.03, (v.z1 + v.z2) / 2);
    scene.add(previewObj);
    showMeasure(`${w.toFixed(2)} × ${d.toFixed(2)} m`, (v.x1 + v.x2) / 2, (v.z1 + v.z2) / 2);
    return;
  }
  const L = Math.hypot(s.x - drawStart.x, s.z - drawStart.z);
  if (L > 0.05) {
    previewObj = makeWallObject({ id: '_preview', x1: drawStart.x, z1: drawStart.z, x2: s.x, z2: s.z, type: tool, level: viewLevel }, ghostWallMat);
    previewObj.scale.y = lowWalls ? 0.3 : 1;
    scene.add(previewObj);
    showMeasure(`${L.toFixed(2)} m`, (s.x + drawStart.x) / 2, (s.z + drawStart.z) / 2);
  }
}

function structureClick(e) {
  if (tool === 'erase') {
    const h = pickWall(e);
    if (h) {
      snapshot();
      state.walls = state.walls.filter((w) => w.id !== h.id);
      afterWallChange();
      return;
    }
    const p = viewLevel === 1 && floorPoint(e);
    const v = p && state.voids.find((v) => p.x >= v.x1 && p.x <= v.x2 && p.z >= v.z1 && p.z <= v.z2);
    if (v) {
      snapshot();
      state.voids = state.voids.filter((x) => x !== v);
      persist();
      toast('보이드를 메웠어요');
    }
    return;
  }
  if (tool === 'door') {
    const h = pickWall(e);
    if (h) cutOpening(h.id, h.point);
    return;
  }
  const p = floorPoint(e);
  if (!p) return;
  if (tool === 'void') {
    const s = snapPoint(p, null, true);
    if (!drawStart) { drawStart = s; updateHint(); return; }
    const v = voidRect(drawStart, s);
    if (v.x2 - v.x1 < 1 || v.z2 - v.z1 < 1) return toast('보이드는 최소 1×1m 이상이어야 해요');
    snapshot();
    state.voids.push({ id: newId('v'), ...v });
    persist();
    cancelDrawing();
    toast('2층 높이로 트인 공간을 만들었어요');
    return;
  }
  const s = snapPoint(p, drawStart, e.shiftKey);
  if (!drawStart) {
    drawStart = s;
    updateHint();
    return;
  }
  if (Math.hypot(s.x - drawStart.x, s.z - drawStart.z) < 0.2) return;
  snapshot();
  state.walls.push({ id: newId('w'), x1: drawStart.x, z1: drawStart.z, x2: s.x, z2: s.z, type: tool, level: viewLevel });
  afterWallChange();
  drawStart = s;
  clearPreview();
}

function cutOpening(id, point) {
  const w = state.walls.find((x) => x.id === id);
  if (!w) return;
  const dx = w.x2 - w.x1, dz = w.z2 - w.z1, L = Math.hypot(dx, dz);
  const ux = dx / L, uz = dz / L;
  const s = (point.x - w.x1) * ux + (point.z - w.z1) * uz;
  const width = w.type === 'glass' ? 1.6 : 1.0;
  const a = Math.max(0, s - width / 2), b = Math.min(L, s + width / 2);
  snapshot();
  state.walls = state.walls.filter((x) => x.id !== id);
  const r = (v) => +v.toFixed(3);
  if (a > 0.2) state.walls.push({ ...w, id: newId('w'), x2: r(w.x1 + ux * a), z2: r(w.z1 + uz * a) });
  if (L - b > 0.2) state.walls.push({ ...w, id: newId('w'), x1: r(w.x1 + ux * b), z1: r(w.z1 + uz * b) });
  afterWallChange();
  toast(w.type === 'glass' ? '슬라이딩 도어를 냈어요' : '문을 냈어요');
}

function afterWallChange() {
  rebuildWalls();
  persist();
}

/* ═════════════ 인테리어: 가구 배치 ═════════════ */
function startPlacing(type) {
  cancelPlacing();
  deselect();
  const def = getDef(type);
  if (def.groundOnly && viewLevel !== 0) {
    setViewLevel(0);
    toast('계단은 1층에 놓아요 → 1층으로 이동 (2층 바닥은 자동으로 뚫려요)');
  }
  const ghost = buildItem(type, def.color);
  ghost.traverse((o) => {
    if (o.isMesh) {
      o.material = o.material.clone();
      o.material.transparent = true;
      o.material.opacity = 0.5;
      o.material.depthWrite = false;
      o.castShadow = false;
    }
  });
  ghost.visible = false;
  scene.add(ghost);
  placing = { type, rot: 0, ghost };
  $$('.catalog button').forEach((b) => b.classList.toggle('active', b.dataset.type === type));
  updateHint();
}
function cancelPlacing() {
  if (!placing) return;
  placing.ghost.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  scene.remove(placing.ghost);
  placing = null;
  $$('.catalog button').forEach((b) => b.classList.remove('active'));
  updateHint();
}
const snapItem = (v) => Math.round(v / 0.05) * 0.05;

function interiorHover(e) {
  if (placing) {
    const p = floorPoint(e);
    if (!p) return;
    const [x, z] = clampSlab(snapItem(p.x), snapItem(p.z));
    placing.ghost.position.set(x, viewLevel * FLOOR_H, z);
    placing.ghost.rotation.y = placing.rot;
    placing.ghost.visible = true;
    dom.style.cursor = 'copy';
    return;
  }
  dom.style.cursor = pickItem(e) ? 'grab' : '';
}

function interiorClick(e) {
  if (placing) {
    const g = placing.ghost.position;
    snapshot();
    const def = getDef(placing.type);
    const it = {
      id: newId('i'), type: placing.type, x: +g.x.toFixed(3), z: +g.z.toFixed(3),
      rot: placing.rot, color: def.color, level: def.groundOnly ? 0 : viewLevel,
    };
    state.items.push(it);
    replaceItemObject(it.id);
    persist();
    if (!e.shiftKey) {
      cancelPlacing();
      select(it.id);
    }
    return;
  }
  if (!pickItem(e)) deselect();
}

function select(id) {
  selectedId = id;
  const it = state.items.find((i) => i.id === id);
  const obj = itemObjs.get(id);
  if (!it || !obj) return deselect();
  selBox.setFromObject(obj);
  selBox.visible = true;
  const def = getDef(it.type);
  $('#sel').classList.remove('hidden');
  $('#sel-name').textContent = def.name;
  $('#sel-size').textContent = `${def.w.toFixed(1)} × ${def.d.toFixed(1)} m`;
  $('#sel-color').value = it.color || def.color;
}
function deselect() {
  selectedId = null;
  selBox.visible = false;
  $('#sel').classList.add('hidden');
}
function rotateSelected(step) {
  if (placing) {
    placing.rot = (placing.rot + step) % (Math.PI * 2);
    placing.ghost.rotation.y = placing.rot;
    return;
  }
  const it = state.items.find((i) => i.id === selectedId);
  if (!it) return;
  snapshot();
  it.rot = +((it.rot + step) % (Math.PI * 2)).toFixed(4);
  itemObjs.get(it.id).rotation.y = it.rot;
  selBox.setFromObject(itemObjs.get(it.id));
  persist();
}
function deleteSelected() {
  if (!selectedId) return;
  snapshot();
  const id = selectedId;
  state.items = state.items.filter((i) => i.id !== id);
  deselect();
  replaceItemObject(id);
  persist();
}
function duplicateSelected() {
  const it = state.items.find((i) => i.id === selectedId);
  if (!it) return;
  snapshot();
  const [x, z] = clampSlab(it.x + 0.5, it.z + 0.5);
  const copy = { ...it, id: newId('i'), x, z };
  state.items.push(copy);
  replaceItemObject(copy.id);
  select(copy.id);
  persist();
}

/* ═════════════ 포인터 입력 ═════════════ */
const ptr = { down: false, x: 0, y: 0, moved: false };

dom.addEventListener('pointerdown', (e) => {
  ptr.down = true; ptr.x = e.clientX; ptr.y = e.clientY; ptr.moved = false;
  if (mode === 'interior' && e.button === 0 && !placing) {
    const h = pickItem(e);
    if (h) {
      select(h.id);
      const it = state.items.find((i) => i.id === h.id);
      const p = floorPoint(e) || new THREE.Vector3(it.x, 0, it.z);
      drag = { id: h.id, ox: it.x - p.x, oz: it.z - p.z, snap: JSON.stringify(state), moved: false };
      controls.enabled = false;
      dom.style.cursor = 'grabbing';
    }
  }
});

window.addEventListener('pointermove', (e) => {
  if (ptr.down && Math.hypot(e.clientX - ptr.x, e.clientY - ptr.y) > 5) ptr.moved = true;
  if (mode === 'walk') {
    if (dragLook && ptr.down) {
      const eu = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
      eu.y -= e.movementX * 0.004;
      eu.x = clamp(eu.x - e.movementY * 0.004, -1.4, 1.4);
      camera.quaternion.setFromEuler(eu);
    }
    return;
  }
  if (drag) {
    const p = floorPoint(e);
    if (!p) return;
    const it = state.items.find((i) => i.id === drag.id);
    const [x, z] = clampSlab(snapItem(p.x + drag.ox), snapItem(p.z + drag.oz));
    if (x !== it.x || z !== it.z) {
      drag.moved = true;
      it.x = +x.toFixed(3); it.z = +z.toFixed(3);
      const o = itemObjs.get(it.id);
      o.position.x = it.x; o.position.z = it.z;
      selBox.setFromObject(o);
    }
    return;
  }
  if (e.target !== dom || (ptr.down && ptr.moved)) return;
  if (mode === 'structure') structureHover(e);
  else if (mode === 'interior') interiorHover(e);
});

window.addEventListener('pointerup', (e) => {
  if (drag) {
    if (drag.moved) {
      undoStack.push(drag.snap);
      persist();
    }
    drag = null;
    controls.enabled = true;
    dom.style.cursor = '';
  } else if (ptr.down && !ptr.moved && e.button === 0 && e.target === dom) {
    if (mode === 'structure') structureClick(e);
    else if (mode === 'interior') interiorClick(e);
  }
  ptr.down = false;
});

dom.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (ptr.moved) return;
  if (mode === 'structure') cancelDrawing();
  if (mode === 'interior') cancelPlacing();
});

/* ═════════════ 키보드 ═════════════ */
const keys = {};
window.addEventListener('keydown', (e) => {
  if (e.target.matches?.('input, select, textarea')) return;
  keys[e.code] = true;
  if (mode === 'walk') {
    if (e.code === 'Escape' && dragLook) {
      dragLook = false;
      $('#crosshair').classList.add('hidden');
      $('#walk-overlay').classList.remove('hidden');
    }
    return;
  }
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.code === 'KeyZ') { e.preventDefault(); undo(); return; }
  if (mod && e.code === 'KeyD') { e.preventDefault(); duplicateSelected(); return; }
  if (mod) return;
  switch (e.code) {
    case 'Escape':
      if (mode === 'structure') cancelDrawing();
      if (placing) cancelPlacing(); else deselect();
      break;
    case 'KeyR': rotateSelected(e.shiftKey ? Math.PI / 12 : Math.PI / 2); break;
    case 'Delete':
    case 'Backspace': deleteSelected(); break;
    case 'KeyH': lowWalls = !lowWalls; applyWallHeight(); break;
    case 'PageUp': e.preventDefault(); setViewLevel(1); break;
    case 'PageDown': e.preventDefault(); setViewLevel(0); break;
    case 'Digit1': setMode('structure'); break;
    case 'Digit2': setMode('interior'); break;
    case 'Digit3': setMode('walk'); break;
  }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

/* ═════════════ 둘러보기 (1인칭, 계단 오르내리기) ═════════════ */
const SPOTS = {
  living: { x: 2, z: 7.5, yaw: Math.PI, level: 0 },
  kitchen: { x: 4.5, z: -3.2, yaw: -0.6, level: 0 },
  bedroom: { x: -6, z: -2.4, yaw: 0.5, level: 0 },
  terrace: { x: -1, z: 14, yaw: 0.3, level: 0 },
  upper: { x: 1.4, z: 5.5, yaw: -Math.PI / 2, level: 1 },
  suite: { x: -5.5, z: -3.5, yaw: 0.6, level: 1 },
};
const walker = { foot: 0, vy: 0 };

function placeWalker(x, z, yaw, level = 0) {
  walker.foot = level === 1 && upperSlabAt(x, z) ? FLOOR_H : 0;
  walker.vy = 0;
  const [px, pz] = collide(x, z, walker.foot);
  walker.foot = groundHeight(px, pz, walker.foot);
  camera.position.set(px, walker.foot + EYE, pz);
  camera.rotation.set(0, yaw, 0, 'YXZ');
}

plc.addEventListener('lock', () => {
  $('#walk-overlay').classList.add('hidden');
  $('#crosshair').classList.remove('hidden');
});
plc.addEventListener('unlock', () => {
  $('#crosshair').classList.add('hidden');
  if (mode === 'walk') $('#walk-overlay').classList.remove('hidden');
});

const levelOf = (foot) => (foot > FLOOR_H / 2 ? 1 : 0);

// 지금 서 있는 위치의 바닥 높이
function groundHeight(x, z, foot) {
  for (const st of stairList) {
    const [lx, lz] = toLocal(st, x, z);
    if (Math.abs(lx) <= st.hw && Math.abs(lz) <= st.hd) {
      return clamp((st.hd - lz) / (2 * st.hd), 0, 1) * FLOOR_H; // 앞(아래) → 뒤(위)
    }
  }
  if (levelOf(foot) === 1 && upperSlabAt(x, z)) return FLOOR_H;
  return 0;
}

// 이 높이에서 부딪히는 선분들
function collisionSegments(foot) {
  const lv = levelOf(foot);
  const segs = [];
  for (const w of state.walls) if ((w.level || 0) === lv) segs.push([w.x1, w.z1, w.x2, w.z2, WALL_T[w.type] / 2]);
  if (lv === 1) for (const r of railSegs) segs.push([r.x1, r.z1, r.x2, r.z2, RAIL_T / 2]);
  for (const st of stairList) {
    if (lv === 0) segs.push([...st.fl, ...st.bl, 0.06], [...st.fr, ...st.br, 0.06]); // 계단 옆면
    if (foot < FLOOR_H - 1.0) segs.push([...st.bl, ...st.br, 0.06]);                // 계단 아래 뒷면
  }
  return segs;
}

// 원(플레이어) vs 벽·난간 선분 / 가구 직사각형
function collide(px, pz, foot) {
  const R = PLAYER_R;
  const lv = levelOf(foot);
  const segs = collisionSegments(foot);
  for (let iter = 0; iter < 3; iter++) {
    for (const [x1, z1, x2, z2, t] of segs) {
      const dx = x2 - x1, dz = z2 - z1, L2 = dx * dx + dz * dz;
      if (!L2) continue;
      const u = clamp(((px - x1) * dx + (pz - z1) * dz) / L2, 0, 1);
      const cx = x1 + u * dx, cz = z1 + u * dz;
      let ex = px - cx, ez = pz - cz;
      const d = Math.hypot(ex, ez), min = R + t;
      if (d < min) {
        if (d < 1e-6) { const l = Math.sqrt(L2); ex = -dz / l; ez = dx / l; } else { ex /= d; ez /= d; }
        px = cx + ex * min; pz = cz + ez * min;
      }
    }
    for (const it of state.items) {
      const def = getDef(it.type);
      if (!def || def.solid === false || (it.level || 0) !== lv) continue;
      const c = Math.cos(it.rot), s = Math.sin(it.rot);
      const rx = px - it.x, rz = pz - it.z;
      let lx = rx * c - rz * s, lz = rx * s + rz * c;
      const hw = def.w / 2, hd = def.d / 2;
      const qx = clamp(lx, -hw, hw), qz = clamp(lz, -hd, hd);
      const ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
      if (d >= R) continue;
      if (d < 1e-6) {
        if (hw - Math.abs(lx) < hd - Math.abs(lz)) lx = Math.sign(lx || 1) * (hw + R);
        else lz = Math.sign(lz || 1) * (hd + R);
      } else {
        lx = qx + (ex / d) * R; lz = qz + (ez / d) * R;
      }
      px = it.x + lx * c + lz * s;
      pz = it.z - lx * s + lz * c;
    }
    px = clamp(px, SLAB.minX + R, SLAB.maxX - R);
    pz = clamp(pz, SLAB.minZ + R, SLAB.maxZ - R);
  }
  return [px, pz];
}

const fwd = new THREE.Vector3(), right = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
let bob = 0;
function updateWalk(dt) {
  if (!walkActive()) return;
  dt = Math.min(dt, 0.05);
  const k = keys;
  const f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
  const s = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
  const speed = k.ShiftLeft || k.ShiftRight ? 5.5 : 2.6;
  camera.getWorldDirection(fwd);
  fwd.y = 0; fwd.normalize();
  right.crossVectors(fwd, UP).normalize();
  const mv = fwd.multiplyScalar(f).add(right.multiplyScalar(s));
  const moving = mv.lengthSq() > 0;
  if (moving) {
    mv.normalize().multiplyScalar(speed * dt);
    const [x, z] = collide(camera.position.x + mv.x, camera.position.z + mv.z, walker.foot);
    camera.position.x = x; camera.position.z = z;
    bob += dt * speed * 3;
  }
  // 바닥 높이 따라가기: 오르막은 바로, 내리막·추락은 중력
  const target = groundHeight(camera.position.x, camera.position.z, walker.foot);
  if (target >= walker.foot - 0.3) {
    walker.foot = target;
    walker.vy = 0;
  } else {
    walker.vy += 9.8 * dt;
    walker.foot = Math.max(target, walker.foot - walker.vy * dt);
  }
  camera.position.y = walker.foot + EYE + (moving ? Math.sin(bob) * 0.02 : 0);
}

/* 미니맵 */
const mini = $('#minimap');
function drawMinimap() {
  const dpr = Math.min(devicePixelRatio, 2), S = 190;
  if (mini.width !== S * dpr) { mini.width = mini.height = S * dpr; }
  const g = mini.getContext('2d');
  const lv = levelOf(walker.foot);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, S, S);
  g.fillStyle = 'rgba(14,15,17,0.85)';
  g.fillRect(0, 0, S, S);
  const sc = (S - 20) / 24, ox = 10 - SLAB.minX * sc, oz = 10 - SLAB.minZ * sc;
  const X = (x) => ox + x * sc, Z = (z) => oz + z * sc;
  g.fillStyle = '#2a2620'; g.fillRect(X(-12), Z(-9), 24 * sc, 18 * sc);
  g.fillStyle = '#272a2b'; g.fillRect(X(-12), Z(9), 24 * sc, 6 * sc);
  if (lv === 1) {
    g.fillStyle = '#121315';
    for (const v of state.voids) g.fillRect(X(v.x1), Z(v.z1), (v.x2 - v.x1) * sc, (v.z2 - v.z1) * sc);
  }
  for (const it of state.items) {
    const def = getDef(it.type);
    if ((it.level || 0) !== lv && !def.stairs) continue;
    g.save();
    g.translate(X(it.x), Z(it.z));
    g.rotate(-it.rot);
    g.fillStyle = def.stairs ? '#a8875a' : it.type === 'pool' ? '#3c8fa8' : def.solid === false ? 'rgba(120,110,95,0.35)' : '#5a554d';
    g.fillRect((-def.w / 2) * sc, (-def.d / 2) * sc, def.w * sc, def.d * sc);
    if (def.stairs) {
      g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1;
      for (let i = 1; i < 10; i++) {
        const y = (-def.d / 2 + (def.d * i) / 10) * sc;
        g.beginPath(); g.moveTo((-def.w / 2) * sc, y); g.lineTo((def.w / 2) * sc, y); g.stroke();
      }
    }
    g.restore();
  }
  g.lineCap = 'round';
  for (const w of state.walls) {
    if ((w.level || 0) !== lv) continue;
    g.strokeStyle = w.type === 'glass' ? '#7fc4dc' : w.type === 'half' ? '#b08d57' : '#ebe5d9';
    g.lineWidth = w.type === 'glass' ? 1.5 : 2.5;
    g.beginPath(); g.moveTo(X(w.x1), Z(w.z1)); g.lineTo(X(w.x2), Z(w.z2)); g.stroke();
  }
  if (lv === 1) {
    g.strokeStyle = 'rgba(207,227,234,0.7)'; g.lineWidth = 1;
    for (const r of railSegs) { g.beginPath(); g.moveTo(X(r.x1), Z(r.z1)); g.lineTo(X(r.x2), Z(r.z2)); g.stroke(); }
  }
  camera.getWorldDirection(fwd);
  const a = Math.atan2(fwd.z, fwd.x);
  g.save();
  g.translate(X(camera.position.x), Z(camera.position.z));
  g.rotate(a);
  g.fillStyle = 'rgba(226,196,142,0.25)';
  g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 26, -0.5, 0.5); g.fill();
  g.fillStyle = '#e2c48e';
  g.beginPath(); g.moveTo(7, 0); g.lineTo(-4, 4.5); g.lineTo(-4, -4.5); g.closePath(); g.fill();
  g.restore();
  g.fillStyle = '#e2c48e';
  g.font = '700 12px Pretendard, sans-serif';
  g.fillText(lv ? '2F' : '1F', 8, 16);
}

/* ═════════════ UI ═════════════ */
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.tm);
  toast.tm = setTimeout(() => t.classList.remove('show'), 2000);
}

function polyArea(p) {
  let a = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] + p[i][0]) * (p[j][1] - p[i][1]);
  return Math.abs(a / 2);
}
function updateStats() {
  const py = (m2) => (m2 / 3.3058).toFixed(1);
  const upper = Math.max(0, 432 - upperHoles().reduce((s, p) => s + polyArea(p), 0));
  const lv = state.walls.filter((w) => (w.level || 0) === viewLevel);
  const len = lv.reduce((s, w) => s + Math.hypot(w.x2 - w.x1, w.z2 - w.z1), 0);
  const items = state.items.filter((i) => (i.level || 0) === viewLevel).length;
  $('#stats').innerHTML = `
    <div class="stat"><small>1층 면적</small><b>432<em>㎡ · ${py(432)}평</em></b></div>
    <div class="stat"><small>2층 면적</small><b>${upper.toFixed(0)}<em>㎡ · ${py(upper)}평</em></b></div>
    <div class="stat"><small>테라스</small><b>144<em>㎡ · ${py(144)}평</em></b></div>
    <div class="stat"><small>총 실내</small><b>${(432 + upper).toFixed(0)}<em>㎡ · ${py(432 + upper)}평</em></b></div>
    <div class="stat"><small>${LEVEL_NAMES[viewLevel]} 벽 길이</small><b>${len.toFixed(1)}<em>m · ${lv.length}면</em></b></div>
    <div class="stat"><small>${LEVEL_NAMES[viewLevel]} 가구</small><b>${items}<em>개</em></b></div>`;
}

function buildUI() {
  $$('.modes button').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  $$('.tools button').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));
  $$('#level-seg button').forEach((b) => b.addEventListener('click', () => setViewLevel(+b.dataset.level)));

  // 바닥재 (현재 보고 있는 층에 적용)
  const fl = $('#floor-list');
  for (const [id, f] of Object.entries(FLOORS)) {
    const b = document.createElement('button');
    b.dataset.floor = id;
    b.title = f.name;
    b.style.backgroundImage = `url(${f.preview})`;
    b.innerHTML = `<span>${f.name}</span>`;
    b.addEventListener('click', () => {
      snapshot();
      if (viewLevel === 0) { state.floor = id; world.setFloor(id); } else state.floor2 = id;
      persist();
      syncUI();
    });
    fl.appendChild(b);
  }

  // 벽 색상
  const wc = $('#wall-colors');
  for (const c of WALL_COLORS) {
    const b = document.createElement('button');
    b.dataset.color = c;
    b.style.background = c;
    b.addEventListener('click', () => setWallColor(c, true));
    wc.appendChild(b);
  }
  const custom = document.createElement('input');
  custom.type = 'color';
  custom.title = '직접 고르기';
  custom.addEventListener('input', () => setWallColor(custom.value, false));
  custom.addEventListener('change', () => { snapshot(); persist(); });
  wc.appendChild(custom);

  // 카탈로그
  const tabs = $('#cat-tabs');
  let cat = CATEGORIES[0].id;
  const renderCatalog = () => {
    $$('#cat-tabs button').forEach((b) => b.classList.toggle('active', b.dataset.cat === cat));
    const box = $('#catalog');
    box.innerHTML = '';
    for (const d of CATALOG.filter((c) => c.cat === cat)) {
      const b = document.createElement('button');
      b.dataset.type = d.id;
      b.innerHTML = `<span class="ic">${d.icon}</span><span class="nm">${d.name}<small>${d.w} × ${d.d} m</small></span>`;
      b.addEventListener('click', () => (placing && placing.type === d.id ? cancelPlacing() : startPlacing(d.id)));
      box.appendChild(b);
    }
  };
  for (const c of CATEGORIES) {
    const b = document.createElement('button');
    b.dataset.cat = c.id;
    b.textContent = c.name;
    b.addEventListener('click', () => { cat = c.id; renderCatalog(); });
    tabs.appendChild(b);
  }
  renderCatalog();
  $('#btn-stairs').addEventListener('click', () => {
    setMode('interior');
    startPlacing('stairs');
  });

  // 선택 패널
  $('#sel-rot').addEventListener('click', () => rotateSelected(Math.PI / 2));
  $('#sel-dup').addEventListener('click', duplicateSelected);
  $('#sel-del').addEventListener('click', deleteSelected);
  let colorSnap = null;
  $('#sel-color').addEventListener('input', (e) => {
    const it = state.items.find((i) => i.id === selectedId);
    if (!it) return;
    if (!colorSnap) colorSnap = JSON.stringify(state);
    it.color = e.target.value;
    replaceItemObject(it.id);
  });
  $('#sel-color').addEventListener('change', () => {
    if (colorSnap) undoStack.push(colorSnap);
    colorSnap = null;
    persist();
  });

  // 시간대
  $$('#time-seg button').forEach((b) => b.addEventListener('click', () => {
    state.time = b.dataset.time;
    world.setTime(state.time);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    syncUI();
  }));

  // 시점
  $('#btn-plan').addEventListener('click', () => {
    const y = viewLevel * FLOOR_H;
    animateCamera(new THREE.Vector3(0, y + 42, 3.01), new THREE.Vector3(0, y, 3));
    $('#btn-plan').classList.add('active'); $('#btn-view3d').classList.remove('active');
  });
  $('#btn-view3d').addEventListener('click', () => {
    const y = viewLevel * FLOOR_H;
    animateCamera(new THREE.Vector3(20, y + 28, 34), new THREE.Vector3(0, y, 2));
    $('#btn-view3d').classList.add('active'); $('#btn-plan').classList.remove('active');
  });
  $('#btn-walls').addEventListener('click', () => { lowWalls = !lowWalls; applyWallHeight(); });
  $('#btn-undo').addEventListener('click', undo);

  // 둘러보기
  $('#btn-lock').addEventListener('click', startWalk);
  $('#btn-back').addEventListener('click', () => setMode('structure'));
  $$('.teleports button').forEach((b) => b.addEventListener('click', () => {
    const s = SPOTS[b.dataset.spot];
    placeWalker(s.x, s.z, s.yaw, s.level);
    if (!walkActive()) startWalk();
  }));

  // 파일
  $('#btn-export').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'my-penthouse.json';
    a.click();
    URL.revokeObjectURL(a.href);
  });
  $('#btn-import').addEventListener('click', () => $('#file-input').click());
  $('#file-input').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const data = normalize(JSON.parse(await f.text()));
      snapshot();
      state = data;
      applyState();
      toast('도면을 불러왔어요');
    } catch {
      toast('파일을 읽을 수 없어요');
    }
    e.target.value = '';
  });
  $('#btn-default').addEventListener('click', () => {
    if (!confirm('기본 복층 펜트하우스로 되돌릴까요? (Ctrl+Z로 되돌릴 수 있어요)')) return;
    snapshot();
    state = normalize({ ...DEFAULT_LAYOUT, time: state.time });
    applyState();
  });
  $('#btn-empty').addEventListener('click', () => {
    if (!confirm('외벽만 남은 빈 도면으로 시작할까요? (Ctrl+Z로 되돌릴 수 있어요)')) return;
    snapshot();
    state = normalize({ ...EMPTY_LAYOUT, time: state.time });
    applyState();
    setMode('structure');
  });
}

function setWallColor(c, commit) {
  if (commit) snapshot();
  state.wallColor = c;
  wallMat.color.set(c);
  if (commit) persist();
  syncUI();
}

function syncUI() {
  const fid = viewLevel === 0 ? state.floor : state.floor2;
  $('#floor-title').textContent = `바닥재 · ${LEVEL_NAMES[viewLevel]}`;
  $$('#floor-list button').forEach((b) => b.classList.toggle('active', b.dataset.floor === fid));
  $$('#wall-colors button').forEach((b) => b.classList.toggle('active', b.dataset.color === state.wallColor));
  $$('#time-seg button').forEach((b) => b.classList.toggle('active', b.dataset.time === state.time));
  $$('#level-seg button').forEach((b) => b.classList.toggle('active', +b.dataset.level === viewLevel));
  updateStats();
}

function applyState() {
  cancelDrawing();
  cancelPlacing();
  deselect();
  rebuildWalls();
  rebuildItems();
  world.setFloor(state.floor);
  wallMat.color.set(state.wallColor);
  world.setTime(state.time);
  persist();
  syncUI();
}

/* ═════════════ 리사이즈 / 루프 ═════════════ */
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);

const clock = new THREE.Clock();
function loop() {
  const dt = clock.getDelta();
  if (mode === 'walk') {
    updateWalk(dt);
    drawMinimap();
  } else {
    if (camAnim) {
      camAnim.t = Math.min(1, camAnim.t + dt / camAnim.dur);
      const k = 1 - Math.pow(1 - camAnim.t, 3);
      camera.position.lerpVectors(camAnim.p0, camAnim.p1, k);
      controls.target.lerpVectors(camAnim.t0, camAnim.t1, k);
      if (camAnim.t >= 1) camAnim = null;
    }
    controls.update();
  }
  world.update(camera);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

/* ═════════════ 시작 ═════════════ */
buildUI();
applyState();
mode = '';
setMode('structure');
setTool('wall');
$('#btn-view3d').classList.add('active');
resize();
loop();
toast('복층 펜트하우스 스튜디오에 오신 걸 환영해요 ✦');

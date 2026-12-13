// =====================================================================
//  Blend Chain — p5.js (2D)
//
//  - 첫 화면: 2~3개의 개체가 하나의 blend로 묶인 단순한 구성
//  - 클릭: 클릭한 자리에 물방울 같은 닫힌 도형이 생기고,
//          체인의 마지막 개체와 blend로 이어진다
//  - 드래그: 커서가 지나간 대로 자유 곡선이 그려지고,
//            체인의 마지막 개체와 blend로 이어진다
//  - 만든 것은 화면에 계속 쌓이며, 체인은 처음 구성부터 끊기지 않고 이어진다
//
//  일러스트레이터 blend와 같은 방식: 이웃한 두 개체를 같은 점 개수로
//  리샘플링하고, 그 사이를 지정한 단계 수만큼 보간해 선을 채운다.
//  색은 개체마다 파랑/분홍이 번갈아 지정되고 blend를 따라 섞인다.
// =====================================================================

const CONFIG = {
  seed: null,                    // 숫자를 넣으면 첫 구성이 고정됨

  background: [255, 255, 255],
  blue: [34, 34, 255],
  pink: [206, 166, 168],

  startKeys: [2, 3],             // 첫 화면에서 blend로 묶인 개체 수 (최소, 최대)
  steps: 170,                    // 이웃한 두 개체 사이의 단계(선) 수
  points: 100,                   // 개체 하나를 이루는 점 개수

  // 첫 화면의 랜덤 개체 (S = 화면 짧은 변 기준 비율)
  startOpen: { span: [0.35, 0.8], wave: [0.05, 0.22] },
  startClosed: { radius: [0.06, 0.2], wobble: [0.15, 0.4], aspect: [0.55, 1] },

  // 클릭으로 생기는 물방울 도형
  // 크기는 누르고 있던 시간으로 정해진다: radius[0](짧게 클릭) ~ radius[1](clickTime + holdMax초 이상)
  // clickTime초보다 짧게 누르면 그냥 클릭으로 보고 가장 작게 만든다
  drop: { radius: [0.01, 0.2], clickTime: 0.18, holdMax: 1.5, wobble: [0.15, 0.35], aspect: [0.7, 1] },

  // 드래그 곡선
  dragSmoothing: 4,              // 곡선 다듬기 횟수 (0 = 그린 그대로)
  clickThreshold: 6,             // 이 거리(px)보다 덜 움직이면 클릭으로 처리

  // 일렁임
  closedSpeed: 0.2,              // 닫힌 도형의 형태가 변하는 속도
  openSpeed: 0.15,               // 열린 곡선의 형태가 변하는 속도
  openWobble: 0.02,              // 열린 곡선이 출렁이는 폭 (S 비율)
  ripple: {                      // 도형 둘레/곡선을 따라 흘러가는 잔물결
    closed: 0.05,                //   닫힌 도형: 반지름 대비 폭
    open: 0.008,                 //   열린 곡선: S 대비 폭
    speed: 0.8,                  //   흘러가는 속도
  },
  sway: { amount: 0.015, speed: 0.07 },  // 개체 전체가 제자리에서 흔들리는 폭(S 비율)과 속도

  // 블렌드가 번져나가는 과정
  reveal: {
    spread: 2.4,                 // 새 도형에서 출발한 blend가 기존 도형에 닿기까지 걸리는 시간(초)
    fade: 2.5,                   // 각 선이 옅은 상태에서 원래 색까지 진해지는 시간(초)
    faint: 0.12,                 // 처음 나타날 때의 옅기 (0~1, 원래 색 대비)
    levels: 12,                  // 옅기 단계 수 (렌더링용)
  },

  // 성능: 최근 몇 개 구간만 계속 움직이고, 그보다 오래된 구간은 그 순간 모양으로 고정
  liveSegments: 4,

  lineWidth: 0.7,
  alpha: 0.85,
  colorBins: 24,
};

let keys = [];       // blend 체인을 이루는 개체들 (순서대로)
let baked = 0;       // 고정된 구간 수 (0 .. baked-1)
let layer;           // 고정된 구간을 그려 두는 버퍼
let S;
let press = null;    // 마우스를 누르고 있는 동안의 상태

// ---------------------------------------------------------------------
function setup() {
  createCanvas(windowWidth, windowHeight);
  if (CONFIG.seed !== null) { randomSeed(CONFIG.seed); noiseSeed(CONFIG.seed); }
  S = min(width, height);
  layer = createGraphics(width, height);
  buildStart();
}

function draw() {
  background(...CONFIG.background);
  image(layer, 0, 0, width, height);

  const t = millis() / 1000;

  // 오래된 구간은 고정해서 버퍼에 그린다
  while ((keys.length - 1) - baked > CONFIG.liveSegments && revealDone(keys[baked + 1], t)) {
    keys[baked].frozen = min(keys[baked].frozen, t);
    keys[baked + 1].frozen = min(keys[baked + 1].frozen, t);
    drawSegment(layer.drawingContext, keys, baked, t, false);
    baked++;
  }

  // 드래그 중이면 그리는 중인 곡선을 체인 끝에 임시로 붙인다
  let chain = keys;
  if (press && press.dragging && press.pts.length >= 2) {
    const temp = makeOpenFromPath(press.pts, CONFIG.dragSmoothing, press.seed);
    temp.color = nextColor();
    press.rev = chooseReverse(keys[keys.length - 1], temp, t, press.rev);
    if (press.rev) reverseOpen(temp);
    chain = keys.concat([temp]);
  }

  const ctx = drawingContext;
  for (let i = baked; i < chain.length - 1; i++) {
    drawSegment(ctx, chain, i, t, i === chain.length - 2);
  }
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  S = min(width, height);
  layer.remove();
  layer = createGraphics(width, height);
  for (let i = 0; i < baked; i++) drawSegment(layer.drawingContext, keys, i, Infinity, false);
}

// ---------------------------------------------------------------------
//  마우스 / 터치 (아이패드에서는 손가락 터치가 같은 함수로 들어온다)
// ---------------------------------------------------------------------
function mousePressed() {
  const now = millis() / 1000;
  press = { x: mouseX, y: mouseY, t: now, pts: [{ x: mouseX, y: mouseY, t: now }],
            dragging: false, rev: false, seed: random(1000) };
  return false;   // 터치: 브라우저 기본 동작(스크롤, 메뉴, 중복 클릭) 막기
}

function mouseDragged() {
  if (!press) return false;
  const last = press.pts[press.pts.length - 1];
  if (dist(mouseX, mouseY, last.x, last.y) > 2) press.pts.push({ x: mouseX, y: mouseY, t: millis() / 1000 });
  if (!press.dragging && dist(mouseX, mouseY, press.x, press.y) > CONFIG.clickThreshold) {
    press.dragging = true;
  }
  return false;
}

function mouseReleased() {
  if (!press) return false;
  const t = millis() / 1000;
  const prev = keys[keys.length - 1];

  if (press.dragging && press.pts.length >= 2) {
    const k = makeOpenFromPath(press.pts, CONFIG.dragSmoothing, press.seed);
    k.color = nextColor();
    if (chooseReverse(prev, k, t, press.rev)) reverseOpen(k);
    keys.push(k);
  } else {
    // 누르고 있던 시간만큼 커진다 (짧게 클릭 = 가장 작게, holdMax초 이상 = 가장 크게)
    const d = CONFIG.drop;
    const u = constrain((t - press.t - d.clickTime) / d.holdMax, 0, 1);
    const size = lerp(d.radius[0], d.radius[1], u * (2 - u));
    const k = makeClosed(press.x, press.y,
      size * S, random(...d.wobble), random(...d.aspect));
    k.color = nextColor();
    setBirths(k, new Array(CONFIG.points).fill(t));
    alignClosed(prev, k, t);
    keys.push(k);
  }
  press = null;
  return false;
}

// 아이패드 등 터치: 손가락을 대는 순간부터 마우스와 똑같이 동작하게 연결
// (false를 돌려줘서 길게 누를 때 메뉴/돋보기, 스크롤, 중복 클릭이 생기지 않게 한다)
function touchStarted() { mousePressed(); return false; }
function touchMoved() { mouseDragged(); return false; }
function touchEnded() { mouseReleased(); return false; }

function nextColor() {
  const last = keys[keys.length - 1];
  return last && last.color === CONFIG.blue ? CONFIG.pink : CONFIG.blue;
}

// ---------------------------------------------------------------------
//  첫 화면 구성
// ---------------------------------------------------------------------
function buildStart() {
  const n = floor(random(CONFIG.startKeys[0], CONFIG.startKeys[1] + 1));
  let x = width * random(0.3, 0.7);
  let y = height * random(0.3, 0.7);
  let dir = random(TWO_PI);
  let color = random() < 0.5 ? CONFIG.blue : CONFIG.pink;

  for (let i = 0; i < n; i++) {
    if (i > 0) {
      dir += random(-1.1, 1.1);
      const d = random(0.2, 0.38) * S;
      x = constrain(x + cos(dir) * d, width * 0.15, width * 0.85);
      y = constrain(y + sin(dir) * d, height * 0.15, height * 0.85);
    }
    let k;
    if (random() < 0.5) {
      k = makeRandomOpen(x, y);
    } else {
      const c = CONFIG.startClosed;
      k = makeClosed(x, y, random(...c.radius) * S, random(...c.wobble), random(...c.aspect));
    }
    k.color = color;
    color = color === CONFIG.blue ? CONFIG.pink : CONFIG.blue;
    if (i > 0) {
      const prev = keys[i - 1];
      if (k.kind === 'closed') alignClosed(prev, k, 0);
      else if (chooseReverse(prev, k, 0, false)) reverseOpen(k);
    }
    keys.push(k);
  }
}

// ---------------------------------------------------------------------
//  개체 만들기
// ---------------------------------------------------------------------
function makeClosed(x, y, R, wobble, aspect) {
  return { kind: 'closed', x, y, R, wobble, aspect,
           angle: random(TWO_PI), start: 0, dir: 1,
           seed: random(1000), frozen: Infinity };
}

// 점 목록(절대 좌표) → 열린 곡선 개체
function makeOpenFromPath(raw, smoothing, seed) {
  const n = CONFIG.points;
  let pts = resample(raw, n);
  const births = raw[0].t !== undefined ? pts.map(q => q.t) : null;
  for (let p = 0; p < smoothing; p++) {
    const next = pts.map(q => ({ x: q.x, y: q.y }));
    for (let j = 1; j < n - 1; j++) {
      next[j].x = (pts[j - 1].x + 2 * pts[j].x + pts[j + 1].x) / 4;
      next[j].y = (pts[j - 1].y + 2 * pts[j].y + pts[j + 1].y) / 4;
    }
    pts = next;
  }
  let cx = 0, cy = 0;
  for (const q of pts) { cx += q.x; cy += q.y; }
  cx /= n; cy /= n;
  const base = pts.map(q => ({ x: q.x - cx, y: q.y - cy }));
  const normals = base.map((q, j) => {
    const a = base[max(0, j - 1)], b = base[min(n - 1, j + 1)];
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
    return { x: -dy / L, y: dx / L };
  });
  const k = { kind: 'open', x: cx, y: cy, base, normals,
              amp: CONFIG.openWobble * S, seed, frozen: Infinity };
  if (births) setBirths(k, births);
  return k;
}

// 점마다 생겨난 시각 (blend가 그 점에서부터 번지기 시작하는 시각)
function setBirths(k, births) {
  k.births = births;
  k.maxBirth = Math.max(...births);
}

function revealDone(k, t) {
  return !k.births || t - k.maxBirth > CONFIG.reveal.spread + CONFIG.reveal.fade;
}

// 새 도형 쪽 선: 옅게 나타났다가 원래 색으로 진해진다
function fadeAlpha(x) {
  const r = CONFIG.reveal;
  const u = constrain(x / r.fade, 0, 1);
  return r.faint + (1 - r.faint) * u * u * (3 - 2 * u);
}

function makeRandomOpen(x, y) {
  const o = CONFIG.startOpen;
  const span = random(...o.span) * S;
  const wave = random(...o.wave) * S;
  const angle = random(TWO_PI);
  const ctrl = [];
  const cn = floor(random(4, 7));
  for (let i = 0; i < cn; i++) ctrl.push(random(-1, 1) * wave);
  const raw = [];
  const m = 200;
  for (let j = 0; j < m; j++) {
    const u = j / (m - 1);
    const lx = (u - 0.5) * span;
    const ly = catmull(ctrl, u);
    raw.push({ x: x + lx * cos(angle) - ly * sin(angle),
               y: y + lx * sin(angle) + ly * cos(angle) });
  }
  return makeOpenFromPath(raw, 0, random(1000));
}

function catmull(c, u) {
  const n = c.length;
  const f = u * (n - 1);
  const i = min(floor(f), n - 2);
  const s = f - i;
  const p0 = c[max(i - 1, 0)], p1 = c[i], p2 = c[i + 1], p3 = c[min(i + 2, n - 1)];
  return 0.5 * ((2 * p1) + (-p0 + p2) * s +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * s * s + (-p0 + 3 * p1 - 3 * p2 + p3) * s * s * s);
}

function resample(raw, n) {
  const cum = [0];
  for (let i = 1; i < raw.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y));
  }
  const total = cum[cum.length - 1] || 1;
  const out = [];
  let k = 0;
  for (let j = 0; j < n; j++) {
    const target = (j / (n - 1)) * total;
    while (k < raw.length - 2 && cum[k + 1] < target) k++;
    const seg = (cum[k + 1] - cum[k]) || 1;
    const f = constrain((target - cum[k]) / seg, 0, 1);
    const q = { x: lerp(raw[k].x, raw[k + 1].x, f), y: lerp(raw[k].y, raw[k + 1].y, f) };
    if (raw[k].t !== undefined) q.t = lerp(raw[k].t, raw[k + 1].t, f);
    out.push(q);
  }
  return out;
}

function reverseOpen(k) {
  k.base.reverse();
  k.normals.reverse();
  if (k.births) k.births.reverse();
}

// ---------------------------------------------------------------------
//  개체 모양 (중심 기준 상대 좌표, 점 개수 = CONFIG.points)
// ---------------------------------------------------------------------
// 개체 중심 위치: 제자리에서 천천히 흔들린다
function keyPos(k, t) {
  const tt = min(t, k.frozen) * CONFIG.sway.speed;
  const a = CONFIG.sway.amount * S * 2;
  return { x: k.x + (noise(k.seed + 300, tt) - 0.5) * a,
           y: k.y + (noise(k.seed + 600, tt) - 0.5) * a };
}

function keyRel(k, t) {
  const n = CONFIG.points;
  const tt = min(t, k.frozen);
  const out = new Array(n);
  const rp = CONFIG.ripple;
  const h = fract(k.seed * 0.618);                // 개체마다 다른 잔물결 모양
  const rdir = h < 0.5 ? 1 : -1;
  if (k.kind === 'open') {
    const ts = tt * CONFIG.openSpeed;
    const freq = (2 + h * 2.5) * TWO_PI;         // 곡선 전체에 걸친 물결 수
    const ra = rp.open * S;
    for (let j = 0; j < n; j++) {
      const u = j / (n - 1);
      let w = (noise(k.seed + j * 0.045, ts) - 0.5) * 2 * k.amp;
      w += sin(u * freq - rdir * tt * rp.speed + k.seed) * ra * (0.4 + noise(k.seed + 50 + u * 2, ts));
      out[j] = { x: k.base[j].x + k.normals[j].x * w, y: k.base[j].y + k.normals[j].y * w };
    }
  } else {
    const ts = tt * CONFIG.closedSpeed;
    const ca = cos(k.angle), sa = sin(k.angle);
    const m = 3 + floor(h * 4);                   // 둘레를 따라 도는 물결 수
    for (let j = 0; j < n; j++) {
      const a = k.start + k.dir * (j / (n - 1)) * TWO_PI;
      const r = k.R * (1 + (noise(k.seed + cos(a) * 0.9 + 9, k.seed + sin(a) * 0.9, ts) - 0.5) * 2 * k.wobble
                         + sin(m * a - rdir * tt * rp.speed + k.seed) * rp.closed);
      const lx = cos(a) * r, ly = sin(a) * r * k.aspect;
      out[j] = { x: lx * ca - ly * sa, y: lx * sa + ly * ca };
    }
  }
  return out;
}

// blend가 꼬이지 않도록 점 순서를 앞 개체에 맞춘다
function cost(A, B) {
  let c = 0;
  for (let j = 0; j < A.length; j++) {
    const dx = A[j].x - B[j].x, dy = A[j].y - B[j].y;
    c += dx * dx + dy * dy;
  }
  return c;
}

function alignClosed(prev, k, t) {
  const A = keyRel(prev, t);
  let best = Infinity, bs = 0, bd = 1;
  for (const d of [1, -1]) {
    for (let i = 0; i < 72; i++) {
      k.start = (i / 72) * TWO_PI;
      k.dir = d;
      const c = cost(A, keyRel(k, t));
      if (c < best) { best = c; bs = k.start; bd = d; }
    }
  }
  k.start = bs;
  k.dir = bd;
}

function chooseReverse(prev, k, t, current) {
  const A = keyRel(prev, t);
  const B = keyRel(k, t);
  const Br = B.slice().reverse();
  const cKeep = cost(A, current ? Br : B);
  const cFlip = cost(A, current ? B : Br);
  // 드래그 중 깜빡이지 않도록 확실히 나을 때만 바꾼다
  return cFlip < cKeep * 0.85 ? !current : current;
}

// ---------------------------------------------------------------------
//  구간 그리기 (chain[i] → chain[i+1])
// ---------------------------------------------------------------------
function drawSegment(ctx, chain, i, t, includeEnd) {
  const K0 = chain[i], K1 = chain[i + 1];
  const A = keyRel(K0, t), B = keyRel(K1, t);
  const n = CONFIG.points;
  const steps = CONFIG.steps;
  const bins = CONFIG.colorBins;

  // 스파인: 앞 구간에서 자연스럽게 이어지도록 시작 방향만 휘게 한다
  const Q0 = keyPos(K0, t), Q1 = keyPos(K1, t);
  const p0x = Q0.x, p0y = Q0.y, p1x = Q1.x, p1y = Q1.y;
  const segLen = Math.hypot(p1x - p0x, p1y - p0y);
  let m0x = p1x - p0x, m0y = p1y - p0y;
  if (i > 0) {
    const P = keyPos(chain[i - 1], t);
    const dx = p1x - P.x, dy = p1y - P.y, L = Math.hypot(dx, dy) || 1;
    m0x = dx / L * segLen; m0y = dy / L * segLen;
  }
  const m1x = p1x - p0x, m1y = p1y - p0y;

  // 번지는 중인지: 새 개체(K1) 쪽 진행, 그리고 앞 개체(K0) 자신이 아직 진해지는 중인지
  const R = CONFIG.reveal;
  const animEnd = !revealDone(K1, t);
  const animStart = K0.births && t - K0.maxBirth <= R.fade;
  const anim = animEnd || animStart;
  const AL = anim ? R.levels : 1;

  const paths = new Array(bins * AL).fill(null);
  const getPath = (b, a) => {
    const id = b * AL + a;
    return paths[id] || (paths[id] = new Path2D());
  };

  const xs = new Float32Array(n), ys = new Float32Array(n), as = new Float32Array(n);
  const last = includeEnd ? steps : steps - 1;
  for (let s = 0; s <= last; s++) {
    const k = s / steps;
    const k2 = k * k, k3 = k2 * k;
    const h00 = 2 * k3 - 3 * k2 + 1, h10 = k3 - 2 * k2 + k;
    const h01 = -2 * k3 + 3 * k2, h11 = k3 - k2;
    const sx = h00 * p0x + h10 * m0x + h01 * p1x + h11 * m1x;
    const sy = h00 * p0y + h10 * m0y + h01 * p1y + h11 * m1y;
    const cb = min(bins - 1, floor(k * bins));

    for (let j = 0; j < n; j++) {
      xs[j] = sx + A[j].x + (B[j].x - A[j].x) * k;
      ys[j] = sy + A[j].y + (B[j].y - A[j].y) * k;
    }

    if (!anim) {
      const path = getPath(cb, 0);
      path.moveTo(xs[0], ys[0]);
      for (let j = 1; j < n; j++) path.lineTo(xs[j], ys[j]);
      continue;
    }

    // 점마다 이 선이 보이는지, 얼마나 진한지 (-1 = 아직 안 보임)
    for (let j = 0; j < n; j++) {
      let a = 1;
      if (s === 0 && K0.births) {
        a = fadeAlpha(t - K0.births[j]);                 // 앞 개체 자신
      } else if (animEnd) {
        const age = t - K1.births[j];
        // 새 도형에서만 출발해 기존 도형 쪽으로 번져 간다. 옅게 나타났다가 진해진다
        const p = age / R.spread;
        if (age >= 0 && k >= 1 - p) a = fadeAlpha(age - (1 - k) * R.spread);
        else a = -1;
      }
      as[j] = a;
    }

    let curBin = -1;
    for (let j = 1; j < n; j++) {
      if (as[j - 1] < 0 || as[j] < 0) { curBin = -1; continue; }
      const ab = max(1, round(min(as[j - 1], as[j]) * (AL - 1)));
      const path = getPath(cb, ab);
      if (ab !== curBin) path.moveTo(xs[j - 1], ys[j - 1]);
      path.lineTo(xs[j], ys[j]);
      curBin = ab;
    }
  }

  ctx.save();
  ctx.lineWidth = CONFIG.lineWidth;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (let b = 0; b < bins; b++) {
    const f = (b + 0.5) / bins;
    const c = [0, 1, 2].map(q => round(K0.color[q] + (K1.color[q] - K0.color[q]) * f));
    for (let a = 0; a < AL; a++) {
      const path = paths[b * AL + a];
      if (!path) continue;
      const alpha = anim ? CONFIG.alpha * a / (AL - 1) : CONFIG.alpha;
      ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${alpha.toFixed(3)})`;
      ctx.stroke(path);
    }
  }
  ctx.restore();
}

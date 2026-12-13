// =====================================================================
//  "Is there really only one starting point?" — water-reflection variation
//  p5.js (WEBGL)
//
//  좌표 (작품 개념 기준)
//  ---------------------
//    Z : 전체 진행 방향 (화면 아래쪽)
//    X : 첫 화면에서 좌우로 보이는 축 → 분기가 "보이는" 축
//    Y : 첫 화면에서 깊이 방향      → 분기가 "숨겨진" 축
//
//  구조
//  ----
//  [위쪽 구간]  모든 경로가 X = 0 평면 안에 있지만, 처음부터 서로 다른 Y에서
//               출발한 독립된 선이다. 평면 안에서는 Y·Z로 자유롭게 휜다.
//               첫 화면(Y축을 따라 보는 시점)에서는 X가 모두 0이라 하나의 선으로 보인다.
//  [분기 지점]  모든 경로가 같은 Z(= branchZ)에 도달한다. Y 값은 제각각이다.
//               카메라가 X = 0, Z = branchZ 에 있으므로 이 점들은 하나의 시선 위에 놓여
//               첫 화면에서는 한 점으로 겹친다.
//  [아래 구간]  branchZ부터 X 방향으로 흩어진다 → 첫 화면에서 보이는 분기.
//
//  카메라를 X축 방향으로 돌려 보면, 하나였던 선이 처음부터 Y로 떨어져 있던
//  여러 개의 독립된 경로였다는 게 드러난다.
//
//  p5 좌표 변환: p5.x = X,  p5.y = Z (아래로 +),  p5.z = Y (카메라 쪽으로 +)
// =====================================================================

// ---------------------------------------------------------------------
// 1. CONFIG
// ---------------------------------------------------------------------
const CONFIG = {
  seed: null, // 숫자를 넣으면 같은 구조가 재현됨 (null = 매번 랜덤)

  branchCount: 280, // 분기 시작점(= X로 흩어지는 경로) 개수

  // 진행 방향(Z) 구간
  topZ: -2600, // 위쪽 구간이 시작되는 Z
  branchZ: -300, // X 분기가 시작되는 Z (유일하게 고정된 값)

  // 물 표면의 빛 반사 패턴을 경로 배치에 반영하는 강도
  waterPattern: {
    scale: 1.0,       // 반사 패턴의 크기
    contrast: 0.72,   // 밝은 반사선에 경로가 모이는 정도
    warp: 0.24,       // 경로가 물결처럼 휘는 정도
  },

  // Y 이동 가능 범위 (카메라 Y = cameraDistance 를 넘지 않도록)
  yLimit: [-15000, 3600], // + 쪽은 첫 화면 카메라를 넘지 않게, - 쪽은 카메라에서 멀어지는 방향이라 넓게

  // 위쪽 구간: 처음부터 따로 출발한 선들이 X = 0 평면 안에서 자유롭게 휘며 내려온다
  yRange: [-12000, 2600], // 분기점들의 Y 분포 (첫 화면 카메라에서 멀수록 간격이 넓어짐)
  splitDrop: 3000, // 가장 뒤쪽 선이 X로 갈라지는 높이가 branchZ보다 이만큼 아래
  splitDropPow: 1.3, // 앞→뒤로 갈수록 내려가는 곡선 (1 = 일정하게)
  splitDropJitter: 0.15, // 선마다 약간의 랜덤 (비율)
  yFree: [-14000, 3300], // 위쪽 구간 경유점들의 Y 범위
  topZJitter: 600, // 선마다 출발 Z를 다르게 (topZ ~ topZ + 이 값)
  waypoints: [1, 4], // 출발점과 분기점 사이 경유점 개수
  waypointZJitter: 200, // 경유점 Z 흔들림 (Z로 살짝 거슬러 올라가는 굽이도 허용)
  maxSlope: 1.8, // 경유점 사이 Y 이동 / Z 이동 최대 비율 (너무 눕지 않게)
  tension: [0.4, 1.25], // 곡선의 탄력 (클수록 크게 휘어 돌아감)
  topExtend: 14000, // 출발점 위로 더 이어지는 길이 (줌아웃해도 선의 시작이 안 보이게)
  arriveAngle: 0.38, // 분기점에 들어오는/나가는 방향의 최대 각도 (× PI, Z축 기준, Y쪽으로 기울어짐)

  // 아래 구간: X 방향 분기 (첫 화면에서 보임)
  xSpread: 1700, // xLength 만큼 진행했을 때 X로 벌어지는 최대 거리
  xLength: [1500, 2300], // 곡선 모양의 기준 길이
  xCurvePow: [1.3, 3.0], // 클수록 처음엔 나란히 가다 늦게 벌어짐
  xWobble: 45, // 진행할수록 커지는 X 방향 흔들림
  bendLength: [250, 1200], // 분기점에서의 Y 방향 기울기가 진행 방향으로 돌아오는 거리
  yWander: 0.45, // 아래 구간에서 Y-Z 방향이 제멋대로 꺾이는 정도 (rad)
  lowerLength: 16000, // 아래 구간 전체 길이 (최대로 줌아웃해도 선의 끝이 안 보이게)
  lowerSegments: 420, // 아래 구간 정점 수 (분기점 근처는 촘촘하게, 멀어질수록 성기게)

  segments: 90, // 구간당 정점 수

  // 첫 화면 카메라 (X = 0, Z = branchZ 위치에서 Y축을 따라 바라봄)
  cameraDistance: 5200, // 카메라의 Y 좌표 (yRange보다 충분히 커야 함)
  lookAtY: -2450, // 바라보는 점(= 드래그 회전 중심)의 Y: 선 분포의 가운데
  lookAtZ: 660, // 바라보는 점의 Z (첫 화면 구도 유지: 내려다보는 각도 ≈ 7°)
  fov: Math.PI / 5,

  // 스타일
  background: 6,
  lineColor: [225, 225, 225, 155],
  mainColor: [245, 245, 245, 255],
  lineWeight: 1.1, // 화면 픽셀 기준 두께 (거리와 상관없이 일정)
  mainWeight: 1.5,

  // 흐르는 빛
  pulse: {
    speed: [800, 2000], // 선마다 랜덤한 진행 속도 (단위/초)
    headSoft: 40, // 빛 앞쪽 경계의 부드러움
    tail: 500, // 빛 꼬리 길이
    brightness: 0.75, // 빛 밝기 (0~1+)
    weightScale: 1.8, // 빛이 지나는 부분의 선 두께 배율
    pause: [0.5, 6.0], // 선마다 랜덤: 한 번 흐른 뒤 다음 빛까지 쉬는 시간 (초)
    lowerReach: 9000, // 빛은 선의 원래 출발점부터 분기점 아래 이 거리까지만 흐른다
    fade: 1500, // 그 구간의 양 끝에서 빛이 서서히 나타나고 사라지는 거리
  },

  // 축 기준 시점 자동 맞춤
  snap: {
    x: 10, // X축 기준(첫 화면) 시점: 이 각도(도) 안이면 정확히 맞춘다
    y: 6, // Y축 기준 시점: 수평 방향만 맞추고 위아래 기울기는 그대로 둔다
    z: 10, // Z축 기준 시점 (위/아래에서 내려다보기)
    delay: 0.25, // 마우스를 놓은 / 휠을 멈춘 뒤 이만큼(초) 지나면 맞추기 시작
    speed: 6, // 맞춰지는 속도 (클수록 빠름)
  },

  // 줌: 카메라를 움직이지 않고 화각(fov)으로 줌한다 → 첫 화면 착시가 줌과 상관없이 유지됨
  // 최대 줌아웃은 시점마다 다르다: X축·Y축 기준 시점 근처에서는 넓게, 비스듬한 시점에서는
  // 빈 곳이 드러나지 않도록 시작 화각까지만. 시점 사이에서는 부드럽게 이어진다.
  zoom: {
    minFov: Math.PI / 12, // 최대 줌인 (세로 화각 15°)
    maxFov: Math.PI / 2.4, // 절대 상한 (세로 화각 75°)
    xViewMaxFov: Math.PI / 3, // X축 기준(첫 화면) 근처 최대 줌아웃 (세로 화각 60°)
    coverHalfWidth: 5500, // Y축 기준 근처: 화면 좌우가 회전 중심 ± 이 거리를 넘지 않는 데까지
    nearAngle: [12, 32], // 축 기준 시점에서 이 각도(도) 사이에서 줌아웃 한계가 점점 줄어듦
    wheelSpeed: 0.0012, // 휠 감도
    smooth: 10, // 줌이 따라가는 부드러움 (클수록 빠름)
  },

  // bloom
  bloom: {
    lines: 0.25, // 선 전체에 은은하게 걸리는 번짐 세기
    pulseNear: 0.75, // 흐르는 빛의 가까운 번짐 세기
    pulseWide: 0.5, // 흐르는 빛의 넓은 번짐 세기
    nearSpread: 1.5, // 가까운 번짐 퍼짐 (블러 샘플 간격 배율)
    wideSpread: 2.5, // 넓은 번짐 퍼짐
  },
};

// ---------------------------------------------------------------------
// 2. 상태
// ---------------------------------------------------------------------
let upperPaths = []; // 위쪽 구간의 선들: [[{x,y,z}...], ...]
let lowerPaths = []; // 아래 구간(X 분기)의 선들: { path, isMain }
let lines = []; // 위+아래를 이은 전체 선: { pts, p, len, pulse, isMain }  (p = 출발점부터의 길이)
let baseGeom, mainGeom; // 정적인 선들 (한 번만 만들어 두고 매 프레임 재사용)

let sceneFb; // 장면을 그리는 버퍼 (카메라 + 드래그 회전은 여기에 적용)
let lineA, lineB; // 선 전체 bloom 용 블러 버퍼 (1/2 해상도)
let pulseA, pulseB, pulseC, pulseD; // 흐르는 빛 bloom 용 (A,B: 1/2 해상도, C,D: 1/4 해상도)
let blurShader;

let lastInteraction = 0; // 마지막 마우스/터치 조작 시각 (초)
let fov, fovTarget; // 현재 화각 / 목표 화각 (휠/핀치로 바뀜)
let lastPinchDistance = 0; // 두 손가락 핀치의 직전 간격

// ---------------------------------------------------------------------
// 3. p5 lifecycle
// ---------------------------------------------------------------------
function setup() {
  createCanvas(windowWidth, windowHeight, WEBGL);
  if (CONFIG.seed !== null) {
    randomSeed(CONFIG.seed);
    noiseSeed(CONFIG.seed);
  }

  generateStructure();
  buildLines();
  buildBaseGeometry();

  setupBloom();
  sceneFb.begin();
  setupCamera();
  sceneFb.end();
}

function draw() {
  // 1) 흐르는 빛만 먼저 그리고, 그 상태로 빛 전용 bloom을 만든다
  sceneFb.begin();
  orbitControl(1, 1, 0); // 마우스 드래그로 시점 회전 (거리 줌은 끔: 줌은 화각으로)
  updateZoom(); // 휠 → 화각 줌
  snapToAxisView(); // 축 기준 시점 근처면 정확한 방향으로 맞춤
  background(0);
  drawPulses(millis() / 1000);
  sceneFb.end();
  blurInto(sceneFb, pulseA, pulseB, CONFIG.bloom.nearSpread);
  blurInto(pulseB, pulseC, pulseD, CONFIG.bloom.wideSpread);

  // 2) 같은 버퍼에 기본 선을 더한다 (최댓값 합성이라 빛이 묻히지 않음) → 선 전체 bloom
  sceneFb.begin();
  drawBaseLines();
  sceneFb.end();
  blurInto(sceneFb, lineA, lineB, CONFIG.bloom.nearSpread);

  // 3) 합성
  composite();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  sceneFb.begin();
  applyPerspective();
  sceneFb.end();
}

// ---------------------------------------------------------------------
// 4. 카메라
//    눈의 위치: X = 0, Z = branchZ, Y = cameraDistance
//    → X = 0 평면 전체가 화면의 세로선 하나로 투영되고 (위쪽 구간이 한 선으로 보임)
//    → (0, 아무 Y, branchZ) 점들은 모두 눈과 한 직선 위에 있어 한 점으로 보인다.
// ---------------------------------------------------------------------
function applyPerspective() {
  perspective(fov, width / height, 1, 60000);
  linePerspective(false); // 선 두께에는 원근을 적용하지 않음 (가까운 선도 먼 선도 같은 두께)
}

function setupCamera() {
  const eye = toP5(0, CONFIG.cameraDistance, CONFIG.branchZ);
  const center = toP5(0, CONFIG.lookAtY, CONFIG.lookAtZ);
  fov = fovTarget = CONFIG.fov;
  applyPerspective();
  camera(eye.x, eye.y, eye.z, center.x, center.y, center.z, 0, 1, 0);
}

// ---------------------------------------------------------------------
// 5. 구조 생성
// ---------------------------------------------------------------------
function generateStructure() {
  const pts = generateBranchYs(CONFIG.branchCount);
  const ys = pts.map((q) => q.y);
  const zs = pts.map((q) => splitZOf(q.t));

  // 선마다 분기점을 지나는 방향(Y-Z 평면 안의 각도)을 정한다.
  // 위쪽 구간은 이 방향으로 들어오고, 아래 구간은 이 방향으로 나간다 → 분기점에서 매끄럽게 이어짐.
  // 이 방향이 Y쪽으로 아무리 기울어도 첫 화면에서는 시선 방향이라 한 점으로 보인다.
  const angles = ys.map(() => random(-1, 1) * CONFIG.arriveAngle * PI);

  upperPaths = ys.map((y, i) => generateUpperPath(y, angles[i], zs[i]));
  lowerPaths = generateXBranches(ys, angles, zs);
}

// 5-1. 분기 시작점들의 Y 값: 구간을 나눠 하나씩 뽑아 고르게 흩어지게 한다.
//      첫 화면 카메라로부터의 깊이가 등비로 늘어나게 뽑는다 → 멀수록 간격이 넓다.
//      (원근 때문에 먼 쪽이 촘촘해 보이는 걸 상쇄해서 화면에서 고르게 보이게)
//      반환: { y, t }  t = 0(가장 앞) ~ 1(가장 뒤)
function generateBranchYs(n) {
  const Yc = CONFIG.cameraDistance;
  const [a, b] = CONFIG.yRange;
  const dNear = Yc - b,
    dFar = Yc - a;

  // 1D로 펼친 물 반사광의 밝기장을 만들고, 밝은 띠에 경로가 더 많이 놓이게 한다.
  // 완전한 랜덤 분포 대신 밝고 어두운 간격이 있는 카스틱(caustic) 패턴을 사용.
  const candidates = [];
  const count = n * 18;
  for (let i = 0; i < count; i++) {
    const t = (i + random()) / count;
    const light = waterCaustic(t * CONFIG.waterPattern.scale * 12, 0.37);
    const acceptance = 0.18 + light * CONFIG.waterPattern.contrast;
    if (random() < acceptance) candidates.push(t);
  }
  while (candidates.length < n) candidates.push(random());
  shuffle(candidates, true);
  candidates.length = n;
  candidates.sort((x, y) => x - y);

  return candidates.map((t) => ({
    y: Yc - dNear * pow(dFar / dNear, t),
    t,
  }));
}

// 겹치는 파동의 간섭으로 만든 추상적인 수면 반사광. 값은 0~1.
function waterCaustic(u, v) {
  const a = sin(u * 2.15 + sin(v * 1.7) * 1.4);
  const b = sin(u * 3.35 - v * 2.2 + sin(u * 0.8) * 0.9);
  const c = sin(u * 1.25 + v * 4.1);
  const ridge = abs(a * b + c * 0.34);
  return pow(constrain((ridge - 0.16) / 0.82, 0, 1), 1.35);
}

// 수면 반사광의 굴곡을 위쪽 경로의 Y 좌표에 더한다.
function waterPathWarp(y, z, lane) {
  const W = CONFIG.waterPattern;
  const u = (z - CONFIG.topZ) * 0.00115 * W.scale;
  const v = (y + 6000) * 0.00042 * W.scale + lane * 0.013;
  const ridge = waterCaustic(u, v);
  const wave = sin(u * 2.4 + sin(v * 2.1) * 1.8) * 0.58
             + sin(u * 4.2 - v * 1.3) * 0.28;
  return wave * W.warp * 520 + (ridge - 0.35) * W.warp * 260;
}

// 5-1b. X로 갈라지는 높이: 뒤쪽 선일수록 아래. 첫 화면에서는 앞쪽 선들이 분기점에서 먼저
//       갈라지고, 뒤쪽 선들은 메인 선을 따라 더 내려가서 갈라진다.
function splitZOf(t) {
  const drop = CONFIG.splitDrop * pow(t, CONFIG.splitDropPow);
  return CONFIG.branchZ + drop * (1 + random(-1, 1) * CONFIG.splitDropJitter);
}

// 5-2. 위쪽 구간: 선마다 자기만의 (Y, Z)에서 출발해, 임의의 경유점들을 Hermite 곡선으로
//      자유롭게 휘어 지나 분기점 (0, yb, branchZ)에 도착한다. 모든 점이 X = 0 평면 안에 있다.
//      다른 선과 합쳐지거나 갈라지지 않는다. 출발점 위로는 아주 길게 연장된다.
//      반환: { pts, startIdx }  (startIdx = 원래 출발점의 정점 번호, 빛이 흐르기 시작하는 곳)
function generateUpperPath(yb, angle, zb) {
  const z0 = CONFIG.topZ + random(CONFIG.topZJitter);

  // 출발점 → 경유점들 → 분기점
  // 분기점에서 거꾸로 올라가며 경유점을 만든다: 각 경유점은 아래 점에서
  // (Z 간격 × maxSlope) 범위 안에서 Y를 자유롭게 고른다.
  const k = floor(random(CONFIG.waypoints[0], CONFIG.waypoints[1] + 1));
  const P = [{ y: yb, z: zb }];
  for (let j = k; j >= 0; j--) {
    const zt =
      j === 0
        ? z0
        : min(
            lerp(z0, zb, j / (k + 1)) + random(-1, 1) * CONFIG.waypointZJitter,
            zb - 400,
          );
    const below = P[0];
    const reach = abs(below.z - zt) * CONFIG.maxSlope;
    const rawY = constrain(below.y + random(-reach, reach), ...CONFIG.yFree);
    const waterY = rawY + waterPathWarp(rawY, zt, yb * 0.001);
    P.unshift({
      y: constrain(waterY, ...CONFIG.yFree),
      z: zt,
    });
  }

  // 각 점의 접선
  const n = P.length;
  const T = P.map((p, i) => {
    if (i === 0) {
      // 출발: 대체로 아래로, 약간 기울게
      const a = random(-0.35, 0.35) * PI;
      const m = dist(p.y, p.z, P[1].y, P[1].z) * random(0.6, 1.3);
      return { y: sin(a) * m, z: cos(a) * m };
    }
    if (i === n - 1) {
      // 도착: 정해진 각도로 분기점에 들어온다
      const m = dist(P[i - 1].y, P[i - 1].z, p.y, p.z) * random(0.5, 1.0);
      return { y: sin(angle) * m, z: cos(angle) * m };
    }
    const t = random(...CONFIG.tension) * 0.5; // Catmull-Rom 접선 × 랜덤 탄력
    return {
      y: (P[i + 1].y - P[i - 1].y) * t,
      z: (P[i + 1].z - P[i - 1].z) * t,
    };
  });

  const pts = upperExtension(P[0], T[0]);
  const per = ceil(CONFIG.segments / (n - 1));
  for (let i = 0; i < n - 1; i++) {
    for (let j = 1; j <= per; j++) {
      // 각 구간의 첫 점은 앞 구간의 끝점과 같음
      const q = hermite(P[i], T[i], P[i + 1], T[i + 1], j / per);
      const progress = j / per;
      const imprint = sin(progress * PI); // 출발점과 분기점은 고정, 중간 구간에만 패턴을 새긴다
      pts.push({
        x: 0,
        y: constrain(q.y + waterPathWarp(q.y, q.z, yb * 0.001) * imprint, ...CONFIG.yLimit),
        z: min(q.z, zb), // 분기점보다 아래로 내려가면 첫 화면에서 메인 라인과 겹치므로 막는다
      });
    }
  }
  return { pts, startIdx: 60 };
}

// 출발점 위쪽 연장: 아주 위(Z = 출발점 - topExtend)에서 내려와 출발점에 매끄럽게 이어진다.
// 줌아웃했을 때 선이 갑자기 시작되는 게 보이지 않게 하기 위한 부분. X = 0 평면 안.
function upperExtension(start, startTangent) {
  const ext = CONFIG.topExtend;
  const far = {
    y: constrain(start.y + random(-1, 1) * ext * 0.15, ...CONFIG.yFree),
    z: start.z - ext,
  };
  const tm = createVector(startTangent.y, startTangent.z).setMag(ext * 0.4);
  const n = 60;
  const pts = [];
  for (let j = 0; j <= n; j++) {
    const q = hermite(
      far,
      { y: 0, z: ext * 0.4 },
      start,
      { y: tm.x, z: tm.y },
      j / n,
    );
    pts.push({
      x: 0,
      y: constrain(q.y, ...CONFIG.yLimit),
      z: min(q.z, start.z),
    });
  }
  return pts; // 마지막 점 = 출발점
}

// 5-3. 아래 구간: 분기점에서 X 방향으로 흩어진다.
//      Y-Z 평면 안의 진행 방향은 분기점의 각도에서 시작해 점점 Z(진행 방향)로 돌아오되,
//      noise로 제멋대로 꺾인다. X 목표값은 Y 순서와 무관하게 섞는다.
function generateXBranches(ys, angles, zs) {
  const n = ys.length;
  const xs = [];
  for (let i = 0; i < n; i++)
    xs.push(lerp(-1, 1, (i + random(0.1, 0.9)) / n) * CONFIG.xSpread);
  shuffle(xs, true);

  // X 목표값이 0에 가장 가까운 경로를 메인 라인으로 쓴다
  let mainIdx = 0;
  for (let i = 1; i < n; i++) if (abs(xs[i]) < abs(xs[mainIdx])) mainIdx = i;

  return ys.map((yb, i) => {
    const isMain = i === mainIdx;
    const L = random(...CONFIG.xLength);
    const xEnd = isMain ? random(-60, 60) : xs[i];
    const pw = random(...CONFIG.xCurvePow);
    const xw = isMain ? CONFIG.xWobble * 0.3 : CONFIG.xWobble;
    const Lb = random(...CONFIG.bendLength);
    const a0 = angles[i];
    const nx = random(1000),
      na = random(1000);

    let y = yb,
      z = zs[i];
    const pts = [];
    const N = CONFIG.lowerSegments;
    const distAt = (j) => CONFIG.lowerLength * pow(j / N, 1.5); // 분기점 근처 촘촘, 멀수록 성기게
    for (let j = 0; j <= N; j++) {
      const d = distAt(j); // 분기점부터 지나온 길이
      const step = j < N ? distAt(j + 1) - d : 0;
      const r = d / L;
      const rc = min(r, 2);

      // X: r<=1 에서는 r^pw 로 휘며 벌어지고, 그 뒤로는 같은 기울기로 곧게 뻗는다. 분기점에서 0.
      const spreadR = r <= 1 ? pow(r, pw) : 1 + pw * (r - 1);
      const x = xEnd * spreadR + (noise(nx + r * 0.5) - 0.5) * 2 * xw * rc * rc;

      pts.push({ x, y, z });

      // Y-Z 방향: 분기점 각도 → 0 으로 감쇠 + 제멋대로 꺾임 + Y 범위 밖으로 나가지 않게 보정
      const fade = exp(-d / Lb);
      const wander =
        (noise(na + d * 0.0007) - 0.5) * 2 * CONFIG.yWander * (1 - fade);
      // Y 범위 끝에 가까워질수록 부드럽게 안쪽으로 꺾는다
      const edge = 1500;
      const correction =
        -1.2 *
          easeInOut(constrain((y - (CONFIG.yLimit[1] - edge)) / edge, 0, 1)) +
        1.2 * easeInOut(constrain((CONFIG.yLimit[0] + edge - y) / edge, 0, 1));
      const a = a0 * fade + wander + correction;
      y += sin(a) * step;
      z += abs(cos(a)) * step; // 진행 방향은 항상 유지
    }
    return { path: pts, isMain };
  });
}

// ---------------------------------------------------------------------
// 6. 유틸
// ---------------------------------------------------------------------
function toP5(x, y, z) {
  return { x: x, y: z, z: y };
}

function easeInOut(t) {
  return t * t * (3 - 2 * t);
}

// 3차 Hermite 보간 (p0에서 접선 m0, p1에서 접선 m1)
function hermite(p0, m0, p1, m1, t) {
  const t2 = t * t,
    t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1,
    h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2,
    h11 = t3 - t2;
  return {
    y: h00 * p0.y + h10 * m0.y + h01 * p1.y + h11 * m1.y,
    z: h00 * p0.z + h10 * m0.z + h01 * p1.z + h11 * m1.z,
  };
}

// ---------------------------------------------------------------------
// 7. 흐르는 빛 (선마다 랜덤)
//    각 선은 자기만의 속도, 시작 시점, 쉬는 시간을 가진다.
//    빛은 선의 원래 출발점에서 분기점 아래 일정 거리까지 실제 3D 길이를 따라 흐르고,
//    그 구간 양 끝에서는 서서히 나타나고 사라진다. 끝나면 쉬었다가 다시 출발한다.
// ---------------------------------------------------------------------
function buildLines() {
  const P = CONFIG.pulse;
  lines = upperPaths.map((up, i) => {
    const low = lowerPaths[i];
    const pts = up.pts.concat(low.path.slice(1)); // 아래 구간 첫 점 = 위쪽 마지막 점(분기점)
    const p = [0];
    for (let j = 1; j < pts.length; j++) {
      const a = pts[j - 1],
        b = pts[j];
      p.push(p[j - 1] + dist(a.x, a.y, a.z, b.x, b.y, b.z));
    }
    const len = p[p.length - 1];

    // 빛이 흐르는 구간: 원래 출발점 ~ 분기점 아래 lowerReach (위아래 연장 부분은 제외)
    const branchP = p[up.pts.length - 1];
    const coreStart = p[up.startIdx];
    const coreEnd = min(len, branchP + P.lowerReach);

    return {
      pts,
      p,
      len,
      isMain: low.isMain,
      pulse: makePulse(coreStart, coreEnd),
    };
  });
}

// 선마다 랜덤한 빛 흐름 설정
function makePulse(coreStart, coreEnd) {
  const P = CONFIG.pulse;
  const speed = random(...P.speed);
  const start = coreStart - P.headSoft * 6;
  const travel = coreEnd + P.tail * 5 - start;
  const cycle = travel + random(...P.pause) * speed; // + 쉬는 시간
  return { speed, start, cycle, phase: random(cycle), coreStart, coreEnd };
}

// t초일 때 이 선의 빛 머리 위치 (쉬는 동안에는 선 밖)
function pulseHeadOf(l, t) {
  const q = l.pulse;
  return q.start + ((q.phase + t * q.speed) % q.cycle);
}

// 머리와의 거리에 따른 밝기: 앞쪽은 짧게 부드럽게, 뒤쪽은 꼬리처럼 길게
function pulseIntensity(head, p) {
  const d = head - p;
  if (d < 0) return exp(d / CONFIG.pulse.headSoft);
  return exp(-d / CONFIG.pulse.tail);
}

// 빛이 닿은 부분만 덧그린다 (밝기는 정점마다 다름)
// LIGHTEST(최댓값) 합성: 첫 화면에서 여러 빛이 한 줄로 겹쳐도 하얗게 뭉개지지 않게 한다.
function drawPulses(t) {
  const P = CONFIG.pulse;
  const gl = drawingContext;
  gl.disable(gl.DEPTH_TEST);
  blendMode(LIGHTEST);
  noFill();

  for (const l of lines) {
    const head = pulseHeadOf(l, t);
    const q = l.pulse;
    if (head > q.coreEnd + P.tail * 5) continue; // 쉬는 중
    // 구간 양 끝에서 서서히 나타나고 사라지기
    const env =
      easeInOut(constrain((head - q.coreStart) / P.fade, 0, 1)) *
      easeInOut(constrain((q.coreEnd - head) / P.fade, 0, 1));
    if (env <= 0) continue;
    strokeWeight(
      (l.isMain ? CONFIG.mainWeight : CONFIG.lineWeight) * P.weightScale,
    );
    let open = false;
    for (let j = 0; j < l.pts.length; j++) {
      const k = pulseIntensity(head, l.p[j]) * P.brightness * env;
      if (k > 0.01) {
        if (!open) {
          beginShape();
          open = true;
        }
        const c = min(255, 255 * k);
        stroke(c);
        const v = toP5(l.pts[j].x, l.pts[j].y, l.pts[j].z);
        vertex(v.x, v.y, v.z);
      } else if (open) {
        endShape();
        open = false;
      }
    }
    if (open) endShape();
  }

  blendMode(BLEND);
  gl.enable(gl.DEPTH_TEST);
}

// ---------------------------------------------------------------------
// 8. 정적인 선
//    최댓값(LIGHTEST) 합성으로 그리므로 투명도 대신 미리 곱한 밝기를 쓴다.
// ---------------------------------------------------------------------
function premul(c) {
  return (c[0] * c[3]) / 255;
}

function buildBaseGeometry() {
  baseGeom = buildGeometry(() => {
    noFill();
    stroke(premul(CONFIG.lineColor));
    for (const l of lines) if (!l.isMain) shapeFrom(l.pts);
  });
  mainGeom = buildGeometry(() => {
    noFill();
    stroke(premul(CONFIG.mainColor));
    for (const l of lines) if (l.isMain) shapeFrom(l.pts);
  });
}

function shapeFrom(pts) {
  beginShape();
  for (const p of pts) {
    const q = toP5(p.x, p.y, p.z);
    vertex(q.x, q.y, q.z);
  }
  endShape();
}

function drawBaseLines() {
  const gl = drawingContext;
  gl.disable(gl.DEPTH_TEST);
  blendMode(LIGHTEST);
  noFill();
  stroke(premul(CONFIG.lineColor));
  strokeWeight(CONFIG.lineWeight);
  model(baseGeom);
  stroke(premul(CONFIG.mainColor));
  strokeWeight(CONFIG.mainWeight);
  model(mainGeom);
  blendMode(BLEND);
  gl.enable(gl.DEPTH_TEST);
}

// ---------------------------------------------------------------------
// 9. Bloom
//    - 흐르는 빛: 1/2 해상도 블러(가까운 번짐) + 1/4 해상도 블러(넓은 번짐) → 강하게
//    - 선 전체: 1/2 해상도 블러 → 은은하게
//    → 원본 위에 가산 합성
// ---------------------------------------------------------------------
const BLUR_VERT = `
precision highp float;
attribute vec3 aPosition;
attribute vec2 aTexCoord;
uniform mat4 uModelViewMatrix;
uniform mat4 uProjectionMatrix;
varying vec2 vUV;
void main() {
  vUV = aTexCoord;
  gl_Position = uProjectionMatrix * uModelViewMatrix * vec4(aPosition, 1.0);
}`;

const BLUR_FRAG = `
precision highp float;
varying vec2 vUV;
uniform sampler2D tex;
uniform vec2 dir;   // 한 텍셀 × 퍼짐 배율, 가로 또는 세로
void main() {
  vec4 c = texture2D(tex, vUV) * 0.2270270270;
  c += texture2D(tex, vUV + dir * 1.3846153846) * 0.3162162162;
  c += texture2D(tex, vUV - dir * 1.3846153846) * 0.3162162162;
  c += texture2D(tex, vUV + dir * 3.2307692308) * 0.0702702703;
  c += texture2D(tex, vUV - dir * 3.2307692308) * 0.0702702703;
  gl_FragColor = vec4(c.rgb, 1.0);
}`;

function setupBloom() {
  const d = pixelDensity();
  sceneFb = createFramebuffer();
  lineA = createFramebuffer({ density: d / 2, depth: false });
  lineB = createFramebuffer({ density: d / 2, depth: false });
  pulseA = createFramebuffer({ density: d / 2, depth: false });
  pulseB = createFramebuffer({ density: d / 2, depth: false });
  pulseC = createFramebuffer({ density: d / 4, depth: false });
  pulseD = createFramebuffer({ density: d / 4, depth: false });
  blurShader = createShader(BLUR_VERT, BLUR_FRAG);
}

// src를 dst에 한 방향으로 블러해서 그린다
function blurPass(src, dst, dx, dy, spread) {
  dst.begin();
  clear();
  noStroke();
  shader(blurShader);
  blurShader.setUniform("tex", src);
  blurShader.setUniform("dir", [
    (dx * spread) / (src.width * src.density),
    (dy * spread) / (src.height * src.density),
  ]);
  plane(width, height);
  resetShader();
  dst.end();
}

// 가로 → 세로 두 번 블러 (결과는 out)
function blurInto(src, tmp, out, spread) {
  blurPass(src, tmp, 1, 0, spread);
  blurPass(tmp, out, 0, 1, spread);
}

function composite() {
  const B = CONFIG.bloom;
  const gl = drawingContext;
  background(CONFIG.background);
  gl.disable(gl.DEPTH_TEST);
  blendMode(ADD);
  const layer = (fb, k) => {
    tint(255 * k);
    image(fb, -width / 2, -height / 2, width, height);
  };
  layer(sceneFb, 1);
  layer(lineB, B.lines);
  layer(pulseB, B.pulseNear);
  layer(pulseD, B.pulseWide);
  tint(255);
  blendMode(BLEND);
  gl.enable(gl.DEPTH_TEST);
}

// ---------------------------------------------------------------------
// 10. 축 기준 시점 자동 맞춤
//     마우스를 놓았을 때 시선이 아래 시점들 중 하나에 충분히 가까우면 부드럽게 맞춘다.
//     화각(줌)과 바라보는 점(패닝)은 건드리지 않고 방향만 맞춘다.
//
//     X축 기준 (첫 화면)  : 눈이 X = 0, Z = branchZ 인 직선 위에 오도록 한다.
//                          이 직선 위라면 착시가 정확히 성립한다.
//     Y축 기준            : 시선의 수평 방향만 X축과 나란하게 맞춘다. 위아래 기울기는 자유.
//     Z축 기준            : 위 또는 아래에서 진행 방향을 따라 내려다본다.
//                          화면이 축과 나란하게 보이도록 회전 방향도 90° 단위로 맞춘다.
// ---------------------------------------------------------------------

function snapToAxisView() {
  const S = CONFIG.snap;
  const now = millis() / 1000;
  if (mouseIsPressed || touches.length > 0) lastInteraction = now;
  if (now - lastInteraction < S.delay) return;

  const cam = sceneFb.defaultCamera;
  const c = createVector(cam.centerX, cam.centerY, cam.centerZ);
  const toEye = createVector(cam.eyeX, cam.eyeY, cam.eyeZ).sub(c);
  const d = toEye.mag();
  const cur = toEye.copy().normalize();

  // 가장 가까운 목표 방향 찾기
  let best = null;
  for (const t of axisViewTargets(c, d, cur)) {
    const ang = degrees(acos(constrain(cur.dot(t.dir), -1, 1)));
    if (ang <= t.limit && (!best || ang < best.ang)) best = { dir: t.dir, ang };
  }
  if (!best || best.ang < 1e-6) return;

  // 거의 맞으면 정확한 방향으로 고정, 아니면 지수 감쇠로 접근 (거리는 유지)
  let dir;
  if (best.ang < 0.01) dir = best.dir;
  else {
    const k = 1 - exp((-S.speed * min(deltaTime, 100)) / 1000);
    dir = p5.Vector.lerp(cur, best.dir, k).normalize();
  }
  const eye = p5.Vector.add(c, dir.mult(d));
  cam.camera(eye.x, eye.y, eye.z, c.x, c.y, c.z, cam.upX, cam.upY, cam.upZ);
}

// 현재 바라보는 점 c, 거리 d, 시선 방향 cur 에 대한 목표 방향들 (p5 좌표, 중심 → 눈)
function axisViewTargets(c, d, cur) {
  const S = CONFIG.snap;
  const zb = CONFIG.branchZ;
  const out = [];

  // X축 기준: 눈 = (0, zb, c.z ± sqrt(...)) 이면서 중심과의 거리가 d
  const q = d * d - c.x * c.x - (zb - c.y) * (zb - c.y);
  if (q > 0) {
    for (const sgn of [1, -1]) {
      // 앞쪽 / 뒤쪽
      const eye = createVector(0, zb, c.z + sgn * sqrt(q));
      out.push({ dir: eye.sub(c).normalize(), limit: S.x });
    }
  }

  // Y축 기준: 수평 성분만 ±X 방향으로, 위아래 성분(cur.y)은 그대로
  if (abs(cur.y) < 0.8) {
    const h = sqrt(1 - cur.y * cur.y);
    for (const sgn of [1, -1])
      out.push({ dir: createVector(sgn * h, cur.y, 0), limit: S.y });
  }

  // Z축 기준: 위(-y)/아래(+y). 축과 완전히 평행하면 카메라 계산이 깨지므로 아주 조금 비켜 둔다.
  const eps = 0.001;
  const az = round(atan2(cur.z, cur.x) / HALF_PI) * HALF_PI; // 화면 회전을 90° 단위로 정렬
  for (const sgn of [-1, 1]) {
    out.push({
      dir: createVector(sin(eps) * cos(az), sgn * cos(eps), sin(eps) * sin(az)),
      limit: S.z,
    });
  }
  return out;
}

// ---------------------------------------------------------------------
// 11. 줌 (화각)
//     휠로 화각을 바꾼다. 카메라 위치는 그대로라 첫 화면 착시가 항상 유지된다.
//     최대 줌아웃은 시점마다 다르다 (CONFIG.zoom 참고). 시점을 돌리면 한계에 맞춰 부드럽게 당겨진다.
// ---------------------------------------------------------------------
function mouseWheel(e) {
  lastInteraction = millis() / 1000;
  fovTarget *= exp(e.delta * CONFIG.zoom.wheelSpeed);
  return false; // 페이지 스크롤 막기
}

// iPad/iPhone 터치 조작
// 한 손가락 드래그 회전은 p5 orbitControl이 처리하고,
// 두 손가락 핀치는 기존 화각 줌과 같은 방식으로 처리한다.
function touchStarted() {
  lastInteraction = millis() / 1000;
  lastPinchDistance =
    touches.length >= 2
      ? dist(touches[0].x, touches[0].y, touches[1].x, touches[1].y)
      : 0;
  return false; // Safari의 페이지 제스처/스크롤 방지
}

function touchMoved() {
  lastInteraction = millis() / 1000;

  if (touches.length >= 2) {
    const pinchDistance = dist(
      touches[0].x, touches[0].y,
      touches[1].x, touches[1].y
    );

    if (lastPinchDistance > 0 && pinchDistance > 0) {
      // 손가락 간격이 넓어지면 줌인, 좁아지면 줌아웃
      fovTarget *= lastPinchDistance / pinchDistance;
    }
    lastPinchDistance = pinchDistance;
  }

  return false; // 화면 이동/확대 등 브라우저 기본 동작 방지
}

function touchEnded() {
  lastInteraction = millis() / 1000;
  lastPinchDistance = 0;
  return false;
}

function maxFovNow() {
  const Z = CONFIG.zoom;
  const cam = sceneFb.defaultCamera;
  const c = createVector(cam.centerX, cam.centerY, cam.centerZ);
  const toEye = createVector(cam.eyeX, cam.eyeY, cam.eyeZ).sub(c);
  const d = toEye.mag();
  const cur = toEye.normalize();

  // 각 축 기준 시점과의 각도 → 가까울수록 1
  const near = (dir) =>
    1 -
    easeInOut(
      constrain(
        (degrees(acos(constrain(cur.dot(dir), -1, 1))) - Z.nearAngle[0]) /
          (Z.nearAngle[1] - Z.nearAngle[0]),
        0,
        1,
      ),
    );
  const xDir = toP5(0, CONFIG.cameraDistance, CONFIG.branchZ);
  const wX = near(createVector(xDir.x, xDir.y, xDir.z).sub(c).normalize());
  const h = sqrt(max(0, 1 - cur.y * cur.y));
  const wY = max(
    near(createVector(h, cur.y, 0)),
    near(createVector(-h, cur.y, 0)),
  );

  // Y축 기준: 세로 화각 f 일 때 화면 반폭 = d * tan(f/2) * 가로세로비
  const fY = constrain(
    2 * atan(Z.coverHalfWidth / (d * (width / height))),
    CONFIG.fov,
    Z.maxFov,
  );
  const fX = Z.xViewMaxFov;
  const f = CONFIG.fov + (fX - CONFIG.fov) * wX + (fY - CONFIG.fov) * wY;
  return constrain(f, CONFIG.fov, Z.maxFov); // 시작 화각보다 좁아지지는 않음
}

function updateZoom() {
  const Z = CONFIG.zoom;
  fovTarget = constrain(fovTarget, Z.minFov, maxFovNow());
  const k = 1 - exp((-Z.smooth * min(deltaTime, 100)) / 1000);
  const next = lerp(fov, fovTarget, k);
  if (abs(next - fov) > 1e-5) {
    fov = next;
    applyPerspective();
  }
}

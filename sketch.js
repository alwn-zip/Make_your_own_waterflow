
// =====================================================================
//  "Is there really only one starting point?"  — 물방울 버전
//  p5.js (WEBGL)
//
//  흐름
//  ----
//  1) 첫 화면: 물방울(원) 하나. 클릭하면 떨어진다.
//  2) 떨어지는 동안 원은 블렌드처럼 단계를 남기며 선으로 늘어나고, 카메라는 끝을 따라간다.
//  3) 끝이 표면(분기점)에 닿으면 기존 front 화면이 된다. 하나의 선이 한 점에서 갈라지는 구조.
//  4) 선들은 하나씩이 아니라 "블렌드 묶음(막)"으로 존재한다. 랜덤한 기준 경로 두 개 사이를
//     일러스트레이터 blend처럼 촘촘한 선들로 채운 막. 위쪽은 X = 0 평면 안의 막이라 첫 화면에서는
//     막의 옆면 = 하나의 선으로 겹치고, 분기점 아래에서는 막이 펼쳐지며 휘고 꼬인다.
//     빛이 막을 훑고 지나가면 막 전체가 녹듯이 사라지고, 새 막이 생겨난다.
//  5) top(위에서 보기) 시점에서는 같은 선들이 일렁이는 빛 그물처럼 보인다.
//  6) 파동 간섭: 막마다 여러 파동 성분이 막 위의 2차원 좌표(길이 방향 s, 막 안 가로 위치 q)에서
//     복소수 진폭으로 합성되고, 세기 |Ψ|² 로 선의 밝기가 정해진다. 위상이 맞는 곳은 밝게(보강),
//     어긋나는 곳은 어둡게(상쇄). 양자역학의 경로 중첩에서 영감을 받은 시각적 해석이며,
//     실제 양자 경로적분을 계산하는 물리 시뮬레이션은 아니다.
//  7) 베일 렌더링: 막을 반투명한 면으로도 그리고, 모든 빛을 더해서 쌓는다(가산 합성, HDR).
//     많이 겹친 곳과 막을 비스듬히 보는 곳(옆면)이 밝게 빛나고, 톤 매핑으로 부드럽게 눌러 합성한다.
//
//  좌표 (작품 개념 기준)
//    Z : 진행 방향 (화면 아래쪽),  X : 첫 화면 좌우,  Y : 첫 화면 깊이
//    p5 좌표 변환: p5.x = X,  p5.y = Z (아래로 +),  p5.z = Y (카메라 쪽으로 +)
//
//  착시 원리
//    분기점 위쪽 선들은 모두 X = 0 평면 안에 있고, 카메라도 X = 0, Z = branchZ 에 있다.
//    그래서 첫 화면에서는 위쪽 선들이 하나의 세로선으로, 분기점들이 하나의 점으로 겹친다.
//    분기점 아래 선들은 위에서 보면(X-Y) 사방으로 퍼지며 물결치는데, 첫 화면에서는
//    그중 X 성분만 보여서 부채꼴처럼 보인다.
// =====================================================================


// ---------------------------------------------------------------------
// 1. CONFIG
// ---------------------------------------------------------------------
const CONFIG = {
  seed: null,                   // 숫자를 넣으면 같은 구조가 재현됨 (null = 매번 랜덤)

  // 블렌드 묶음(막)
  sheets: {
    count: 10,                  // 동시에 존재하는 막 개수 (각 막은 자기 구역을 맡음)
    linesPer: 22,               // 막 하나를 채우는 선 개수 (기준 경로 2개 포함)
    tSpread: 0.13,              // 두 기준 경로의 앞뒤(깊이) 차이 (0~1, 클수록 넓은 막)
    edgeAlpha: 1.0,             // 막 가장자리(기준 경로) 밝기
    innerAlpha: 0.5,            // 막 안쪽 선 밝기
    stagger: 0.9,               // 빛이 막을 가로질러 훑는 시간 (초)
    lineJitter: 0.9,            // 같은 막 안에서도 선마다 빛 출발이 이만큼(초)까지 랜덤하게 어긋남
    speedJitter: 0.18,          // 같은 막 안 선마다 빛 속도 차이 (±비율)
    brightJitter: [0.45, 1.15], // 같은 막 안 선마다 빛 밝기 배율
    dirSpan: 0.22,              // 막 하나가 위에서 볼 때 차지하는 방향 폭 (rad)
    slotDepthJitter: 0.07,      // 새 막이 맡은 구역(깊이)에서 벗어나는 정도
    slotDirJitter: 0.12,        // 새 막이 맡은 구역(퍼지는 방향, rad)에서 벗어나는 정도 (작을수록 위에서 볼 때 덜 겹침)
    upperPoints: 180,           // 기준 경로 위쪽 구간을 같은 개수의 점으로 맞춤 (블렌드용)
  },

  // 진행 방향(Z) 구간
  topZ: -2600,                  // 위쪽 구간이 시작되는 Z
  branchZ: -300,                // 분기점(표면)의 Z

  // 위쪽 구간 (X = 0 평면 안, 첫 화면에서는 하나의 선)
  yLimit: [-15000, 3600],       // Y 이동 범위 (+ 쪽은 첫 화면 카메라를 넘지 않게)
  yRange: [-12000, 2600],       // 분기점들의 Y 분포 (카메라에서 멀수록 간격이 넓어짐)
  splitDrop: 2600,              // 가장 뒤쪽 선이 갈라지는 높이가 branchZ보다 이만큼 아래
  splitDropPow: 1.3,
  splitDropJitter: 0.15,
  yFree: [-14000, 3300],        // 위쪽 구간 경유점들의 Y 범위
  topZJitter: 600,
  waypoints: [1, 4],
  waypointZJitter: 200,
  maxSlope: 1.8,
  tension: [0.4, 1.25],
  topExtend: 14000,             // 출발점 위로 더 이어지는 길이
  arriveAngle: 0.38,            // 분기점을 지나는 방향의 최대 각도 (× PI, Y쪽으로 기울어짐)
  segments: 90,                 // 위쪽 구간 정점 수

  // 아래 구간: 위에서 보면 사방으로 퍼지며 물결치는 빛 그물
  lower: {
    length: 16000,              // 아래 구간 전체 길이
    segments: 300,              // 정점 수 (분기점 근처는 촘촘하게)
    spread: 1700,               // spreadLen 만큼 진행했을 때 퍼지는 최대 거리
    spreadLen: [1500, 2300],
    spreadPow: [1.3, 3.0],      // 클수록 처음엔 모여 있다 늦게 퍼짐
    frontLimit: 4300,           // 앞쪽으로 퍼지는 선이 넘지 않는 Y (첫 화면 카메라 Y = 5200)
    frontKnee: 1500,            // 이 거리 전부터 부드럽게 꺾이기 시작
    radialCenter: -2450,        // 둥글게 퍼지는 중심의 Y (이보다 앞은 앞으로, 뒤는 뒤로 퍼짐)
    radialRange: 3500,          // 이 거리만큼 떨어지면 완전히 앞/뒤로 퍼짐 (가까우면 옆으로)
    dirSpread: 0.62,            // 위에서 본 퍼지는 방향 범위 (× PI, 카메라 반대쪽 반원 + 약간)
    waveAmp: [300, 800],        // 위에서 본 물결(고정) 진폭: 크고 느린 곡선이 서로 교차하며 그물 칸을 만든다
    waveLen: [4000, 9000],      // 물결 파장
    bendLength: [250, 1200],    // 분기점에서의 Y 기울기가 사라지는 거리
  },

  // 일렁임 (셰이더에서 매 프레임, 분기점 아래에서만)
  shimmer: {
    amp: 200,                   // 일렁임 진폭
    waveLen: 5500,              // 파장
    speed: 0.35,                // 속도
    ramp: 2000,                 // 분기점에서 이 거리에 걸쳐 0 → amp
  },

  // 첫 화면 카메라
  cameraDistance: 5200,
  lookAtY: -2450,
  lookAtZ: 660,
  fov: Math.PI / 5,

  // 선
  background: 6,
  lineColor: [225, 225, 225],
  lineAlpha: 155 / 255,
  lineWidth: 1.3,               // 기준 두께 (화면 픽셀)
  widthRange: [0.3, 4.0],       // top(위에서 보기) 시점에서의 두께 범위 (기준 두께 배율)
  widthRangeSide: [0.3, 1.5],  // front·side 시점에서의 두께 범위 (보는 각도에 따라 둘 사이를 부드럽게 오감)
  widthNoise: 0.00025,          // 두께 변화의 촘촘함 (클수록 자주 바뀜)
  widthBias: 1.2,               // 클수록 가는 부분이 많고 굵은 부분은 가끔

  // 경로의 생애: 생겨남 → (대기) → 빛이 지나가며 사라짐 → 잠시 뒤 새 경로
  life: {
    firstDeath: [1.5, 12],      // 착지 후 첫 빛이 지나가기까지 (초)
    wait: [5, 12],              // 새로 생긴 막이 빛을 맞기까지 (초)
    // 막이 사라지기 시작하는 순간 같은 구역에 새 막이 생겨나기 시작한다 (화면이 비지 않게)
    fadeIn: 1.8,                // 새 경로가 나타나는 시간 (초)
    fadeLen: 1100,              // 빛이 지나간 뒤 선이 옅어지는 길이
  },

  // 흐르는 빛
  pulse: {
    speed: [1300, 2200],        // 보이는 구간에서의 속도 (단위/초)
    farSpeed: 8,                // 화면 밖 연장 구간에서는 이 배율로 빠르게
    headSoft: 40,
    tail: 500,
    brightness: 0.8,
    widthScale: 1.7,
    lowerReach: 9000,           // 빛이 보이는 구간: 원래 출발점 ~ 분기점 아래 이 거리
    fade: 1500,
  },

  // 파동 간섭 (막 위의 2차원 파동장)
  //   좌표: s = 막의 길이 방향 (막 안 모든 선이 공유하는 기준 길이), q = 막 안 가로 위치 (l.t × qSpan)
  //   Ψ = Σ A_i exp(j(k_i·(s,q) − ω_i·time + φ_i)),  I = |Ψ|² / ΣA_i²  (평균 1)
  interference: {
    enabled: true,              // 간섭 효과 켜기/끄기
    waves: 3,                   // 파동 성분 개수 (최대 6)
    amp: [0.6, 1.0],            // 성분별 진폭
    waveLen: [2500, 6000],      // 성분별 파장 (세계 좌표 단위)
    speed: [0.15, 0.45],        // 성분별 진행 속도 (각주파수, rad/초)
    phaseSpread: 1.0,           // 위상 차이 범위 (× 2π)
    qSpan: 2600,                // 막 안 가로 위치(0~1)를 길이 단위로 바꾸는 배율
    contrast: 1.2,              // 간섭 패턴 대비 (클수록 밝은 곳은 더 밝고 어두운 곳은 더 어두움)
    maxGain: 1.8,               // 보강 간섭에서 밝기가 커질 수 있는 최대 배율
    strength: 0.75,             // 평소 선 밝기에 적용되는 간섭 효과의 강도 (0 = 없음, 1 = 전부)
    pulseStrength: 1.0,         // 빛(pulse)에 적용되는 간섭 강도
    pulseContrast: 2.0,         // 빛이 지나갈 때의 대비 (패턴이 더 선명하게 드러남)
    revealLen: 1600,            // 빛 머리 주변 이 거리 안에서는 선 밝기에도 간섭이 최대로 드러남
  },

  // 베일 렌더링 (빛이 쌓이는 반투명한 막)
  veil: {
    surface: true,              // 막을 면으로도 그리기
    columns: 44,                // 면을 가로(A→B)로 나누는 개수
    rowStep: 2,                 // 길이 방향 점 간격 (클수록 가벼움)
    surfaceAlpha: 0.009,        // 면 한 겹의 밝기 (겹칠수록 쌓임)
    edgeGlow: 18,               // 막을 비스듬히 볼 때 밝아지는 최대 배율
    surfacePulse: 0.18,         // 빛이 지나갈 때 면에 더해지는 밝기
    lineScale: 0.62,            // 선(실) 밝기 배율 (가산 합성이라 낮게)
    pulseScale: 0.9,            // 흐르는 빛 밝기 배율
    exposure: 1.6,              // 톤 매핑 노출 (클수록 전체가 밝아짐)
    bloomNear: 0.9,             // 가까운 번짐
    bloomWide: 0.7,             // 넓은 번짐
    bgCenter: [14, 14, 16],     // 배경 가운데 색
    bgEdge: [3, 3, 4],          // 배경 가장자리 색
  },

  // 물방울 도입부
  intro: {
    radius: 230,                // 물방울 반지름
    startAbove: 2600,           // 물방울 중심이 분기점보다 이만큼 위에서 시작
    depthY: 0,                  // 물방울이 떨어지는 깊이(Y)
    steps: 42,                  // 블렌드 단계 수
    fallTime: 2.6,              // 떨어지는 시간 (초)
    blendFade: 1.4,             // 착지 후 블렌드 단계들이 사라지는 시간
    reveal: 1.8,                // 착지 후 아래 선들이 분기점에서 뻗어 나가는 시간
    color: [235, 235, 235],
  },

  // 축 기준 시점 자동 맞춤
  snap: { x: 10, y: 6, z: 10, delay: 0.25, speed: 6 },

  // 줌 (화각)
  zoom: {
    minFov: Math.PI / 12,
    maxFov: Math.PI / 2.4,
    xViewMaxFov: Math.PI / 3,
    topViewMaxFov: Math.PI / 2.6, // top(위/아래) 시점 근처 최대 줌아웃 (둥글게 퍼진 전체 모양 보기)
    coverHalfWidth: 5500,
    nearAngle: [12, 32],
    wheelSpeed: 0.0012,
    smooth: 10,
  },

  // bloom
  bloom: { lines: 0.25, pulseNear: 0.75, pulseWide: 0.5, nearSpread: 1.5, wideSpread: 2.5 },
};


// ---------------------------------------------------------------------
// 2. 상태
// ---------------------------------------------------------------------
let sheets = [];              // 블렌드 묶음(막)들
let lines = [];               // 모든 막의 선들 (그리기용으로 펼쳐 둔 목록)
let ribbonShader;             // 두께가 변하는 선을 그리는 셰이더
let geomCounter = 0;

let sceneFb;
let lineA, lineB;
let pulseA, pulseB, pulseC, pulseD;
let blurShader;
let surfShader, compShader;

let lastInteraction = 0;
let fov, fovTarget;

const intro = { state: 'idle', t0: 0, tLand: 0 };   // idle → falling → done


// ---------------------------------------------------------------------
// 3. p5 lifecycle
// ---------------------------------------------------------------------
function setup() {
  createCanvas(windowWidth, windowHeight, WEBGL);
  if (CONFIG.seed !== null) { randomSeed(CONFIG.seed); noiseSeed(CONFIG.seed); }

  ribbonShader = createShader(RIBBON_VERT, RIBBON_FRAG);
  surfShader = createShader(SURF_VERT, SURF_FRAG);
  compShader = createShader(BLUR_VERT, COMP_FRAG);
  // 구역: 깊이와 퍼지는 방향을 고르게 나눠 막마다 하나씩 맡긴다
  // 위에서 볼 때 둥글게 고르게 차도록:
  //  - 막들의 분기점 깊이를 둥근 모양의 중심 쪽에 더 많이 둔다 (중앙이 비지 않게)
  //  - 중심 근처 막은 좌우(가운데 선에 수직)로, 중심에서 멀수록 점점 앞/뒤로 퍼진다
  //  - 좌우는 번갈아 나눈다
  const n = CONFIG.sheets.count;
  const Lw = CONFIG.lower;
  const Yc = CONFIG.cameraDistance, [ya, yb] = CONFIG.yRange;
  const dNear = Yc - yb, dFar = Yc - ya;
  for (let i = 0; i < n; i++) {
    const v = lerp(-1, 1, (i + random(0.25, 0.75)) / n);          // -1(뒤) ~ 1(앞), 고르게
    const vc = Math.sign(v) * pow(abs(v), 1.4);                   // 중심 쪽으로 더 촘촘하게
    const y = constrain(Lw.radialCenter + vc * Lw.radialRange * 1.4, ya, yb);
    const t = log((Yc - y) / dNear) / log(dFar / dNear);         // 깊이 → 0~1
    const u = constrain((y - Lw.radialCenter) / Lw.radialRange, -1, 1);
    const side = (i % 2 === 0 ? 1 : -1) * lerp(1, 0.35, abs(u)); // 중심이면 거의 순수하게 좌우
    sheets.push(makeSheet({ t, phi: atan2(u, side) }));
  }
  rebuildLineList();

  setupBloom();
  sceneFb.begin();
  setupCamera();
  sceneFb.end();
  setIntroCamera(0);
}

function draw() {
  const t = millis() / 1000;

  // 1) 장면: 모든 빛을 더해서 쌓는다 (HDR 버퍼)
  sceneFb.begin();
  if (intro.state === 'done') {
    orbitControl(1, 1, 0);
    updateZoom();
    snapToAxisView();
    updateLives(t);
  } else {
    updateIntro(t);
  }
  clear();
  background(0);
  if (intro.state === 'done') {
    drawSurfaces(t);             // 반투명한 막 (면)
    drawLines(t, 'base');        // 막을 이루는 선 (실)
    drawLines(t, 'pulse');       // 흐르는 빛
  }
  drawIntro(t);
  sceneFb.end();

  // 2) bloom: 쌓인 빛을 가까이/넓게 번지게
  blurInto(sceneFb, pulseA, pulseB, CONFIG.bloom.nearSpread);
  blurInto(pulseB, pulseC, pulseD, CONFIG.bloom.wideSpread);

  // 3) 톤 매핑 합성
  composite();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  sceneFb.begin();
  applyPerspective();
  sceneFb.end();
}

function mousePressed() {
  if (intro.state === 'idle') {
    intro.state = 'falling';
    intro.t0 = millis() / 1000;
  }
}


// ---------------------------------------------------------------------
// 4. 카메라
// ---------------------------------------------------------------------
function applyPerspective() {
  perspective(fov, width / height, 1, 60000);
  linePerspective(false);       // 선 두께에는 원근을 적용하지 않음 (가까운 선도 먼 선도 같은 두께)
}

function setupCamera() {
  const eye = toP5(0, CONFIG.cameraDistance, CONFIG.branchZ);
  const center = toP5(0, CONFIG.lookAtY, CONFIG.lookAtZ);
  fov = fovTarget = CONFIG.fov;
  applyPerspective();
  camera(eye.x, eye.y, eye.z, center.x, center.y, center.z, 0, 1, 0);
}




// ---------------------------------------------------------------------
// 5. 경로 하나 만들기
//    위쪽(X = 0 평면, 첫 화면에서 하나의 선) + 아래쪽(위에서 보면 빛 그물)
// ---------------------------------------------------------------------

// 5-1. 분기점의 Y: 카메라로부터의 깊이가 등비 분포가 되게 (멀수록 간격이 넓음)
//      반환: { y, t }  t = 0(가장 앞) ~ 1(가장 뒤)
function randomBranchY() {
  const Yc = CONFIG.cameraDistance;
  const [a, b] = CONFIG.yRange;
  const dNear = Yc - b, dFar = Yc - a;
  const t = random();
  return { y: Yc - dNear * pow(dFar / dNear, t), t };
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
    const zt = j === 0 ? z0
      : min(lerp(z0, zb, j / (k + 1)) + random(-1, 1) * CONFIG.waypointZJitter, zb - 400);
    const below = P[0];
    const reach = abs(below.z - zt) * CONFIG.maxSlope;
    P.unshift({ y: constrain(below.y + random(-reach, reach), ...CONFIG.yFree), z: zt });
  }

  // 각 점의 접선
  const n = P.length;
  const T = P.map((p, i) => {
    if (i === 0) {                                   // 출발: 대체로 아래로, 약간 기울게
      const a = random(-0.35, 0.35) * PI;
      const m = dist(p.y, p.z, P[1].y, P[1].z) * random(0.6, 1.3);
      return { y: sin(a) * m, z: cos(a) * m };
    }
    if (i === n - 1) {                               // 도착: 정해진 각도로 분기점에 들어온다
      const m = dist(P[i - 1].y, P[i - 1].z, p.y, p.z) * random(0.5, 1.0);
      return { y: sin(angle) * m, z: cos(angle) * m };
    }
    const t = random(...CONFIG.tension) * 0.5;       // Catmull-Rom 접선 × 랜덤 탄력
    return { y: (P[i + 1].y - P[i - 1].y) * t, z: (P[i + 1].z - P[i - 1].z) * t };
  });

  const pts = upperExtension(P[0], T[0]);
  const per = ceil(CONFIG.segments / (n - 1));
  for (let i = 0; i < n - 1; i++) {
    for (let j = 1; j <= per; j++) {               // 각 구간의 첫 점은 앞 구간의 끝점과 같음
      const q = hermite(P[i], T[i], P[i + 1], T[i + 1], j / per);
      pts.push({
        x: 0,
        y: constrain(q.y, ...CONFIG.yLimit),
        z: min(q.z, zb),          // 분기점보다 아래로 내려가면 첫 화면에서 메인 라인과 겹치므로 막는다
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
    const q = hermite(far, { y: 0, z: ext * 0.4 }, start, { y: tm.x, z: tm.y }, j / n);
    pts.push({ x: 0, y: constrain(q.y, ...CONFIG.yLimit), z: min(q.z, start.z) });
  }
  return pts;   // 마지막 점 = 출발점
}

// 5-3. 아래 구간: 분기점에서 위에서 본(X-Y) 방향 phi 로 퍼져 나가며 물결친다.
//      퍼지는 거리는 처음엔 작다가 점점 커지고(r^pw), 그 뒤로는 곧게 뻗는다.
//      phi 는 카메라 반대쪽 반원 중심 → Y가 카메라 쪽으로 넘어오지 않는다.
//      첫 화면에서는 X 성분만 보이므로 지금처럼 한 점에서 퍼지는 부채꼴로 보인다.
//      반환: { pts, phi }
function generateLowerPath(yb, angle, zb, phiGiven) {
  const L = CONFIG.lower;
  const N = L.segments;
  const phi = phiGiven !== undefined ? phiGiven
            : -HALF_PI + random(-1, 1) * L.dirSpread * PI;   // -Y 방향 중심
  const R0 = random(0.2, 1) * L.spread;
  const Ls = random(...L.spreadLen), pw = random(...L.spreadPow);
  const wA = random(...L.waveAmp), wL = random(...L.waveLen), wPh = random(TWO_PI);
  const Lb = random(...L.bendLength);
  const cx = cos(phi), cy = sin(phi);

  const pts = [];
  for (let j = 0; j <= N; j++) {
    const d = L.length * pow(j / N, 1.6);              // 분기점부터의 거리
    const r = d / Ls;
    const R = R0 * (r <= 1 ? pow(r, pw) : 1 + pw * (r - 1));
    const ramp = sq(1 - exp(-d / 2000));   // 분기점 근처는 곧게 (front 부채꼴 유지)
    const w = wA * ramp * sin(TWO_PI * d / wL + wPh);   // 진행 방향에 수직인 물결 (위에서 볼 때)
    let y = yb + R * cy + w * cx + sin(angle) * Lb * (1 - exp(-d / Lb));
    y = softLimitY(y);
    pts.push({ x: R * cx - w * cy, y, z: zb + d });
  }
  return { pts, phi };
}

// 앞쪽(+Y, 카메라 쪽)으로 퍼지는 선이 첫 화면 카메라를 넘지 않도록, 한계에 가까워질수록
// 부드럽게 꺾여 한계에 점점 다가가기만 하게 한다 (딱 잘리지 않음)
function softLimitY(y) {
  const lim = CONFIG.lower.frontLimit, knee = CONFIG.lower.frontKnee;
  const start = lim - knee;
  if (y <= start) return y;
  return lim - knee * exp(-(y - start) / knee);
}

// 5-4. 기준 경로 하나 (위 + 아래). 블렌드할 수 있게 위쪽 구간을 같은 개수의 점으로 맞춘다.
function makeKey(tDepth, phi) {
  const Yc = CONFIG.cameraDistance;
  const [ya, yb] = CONFIG.yRange;
  const dNear = Yc - yb, dFar = Yc - ya;
  const y = Yc - dNear * pow(dFar / dNear, tDepth);
  const zb = splitZOf(tDepth);
  const angle = random(-1, 1) * CONFIG.arriveAngle * PI;
  const up = generateUpperPath(y, angle, zb);
  const ext = up.pts.slice(0, up.startIdx);                     // 위쪽 연장 (점 개수 고정)
  const body = resample(up.pts.slice(up.startIdx), CONFIG.sheets.upperPoints);
  const upper = ext.concat(body);
  const low = generateLowerPath(upper[upper.length - 1].y, angle, zb, phi);
  return { upper, lower: low.pts, phi: low.phi, startIdx: up.startIdx };
}

// 점 목록을 길이 기준으로 n 개의 점으로 다시 찍는다
function resample(pts, n) {
  const c = [0];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    c.push(c[i - 1] + dist(a.x, a.y, a.z, b.x, b.y, b.z));
  }
  const L = c[c.length - 1];
  const out = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const target = L * i / (n - 1);
    while (j < c.length - 2 && c[j + 1] < target) j++;
    const f = c[j + 1] > c[j] ? (target - c[j]) / (c[j + 1] - c[j]) : 0;
    const a = pts[j], b = pts[j + 1];
    out.push({ x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f), z: lerp(a.z, b.z, f) });
  }
  return out;
}

// 5-5. 블렌드 묶음(막): 기준 경로 A, B 사이를 linesPer 개의 선으로 채운다.
//      각 선의 모든 점 = A 와 B 의 같은 번호 점을 t 비율로 섞은 것 (일러스트레이터 blend와 같은 방식).
//      위쪽은 A, B 모두 X = 0 이라 섞어도 X = 0 → 첫 화면에서 막 전체가 하나의 선으로 겹친다.
//      slot: 이 막이 맡은 구역 { t: 깊이(0~1), phi: 위에서 본 퍼지는 방향 }
function makeSheet(slot) {
  const S = CONFIG.sheets;
  const tA = constrain(slot.t + random(-1, 1) * S.slotDepthJitter, 0, 1);
  const tB = constrain(tA + random(-1, 1) * S.tSpread, 0, 1);
  const phiA = slot.phi + random(-1, 1) * S.slotDirJitter;
  const phiB = phiA + random(-1, 1) * S.dirSpan;   // 막 하나가 위에서 차지하는 방향 폭
  const A = makeKey(tA, phiA), B = makeKey(tB, phiB);
  const phase = random(TWO_PI);
  const widthSeed = random(1000);                 // 막 전체가 같은 두께 무늬 → 막 위의 빛 띠처럼 보임
  // 간섭용 길이 좌표 s: 막의 가운데 선(A, B 의 중간)을 따라 잰 길이를 막 안 모든 선이 같은 번호에서 공유
  const midPts = A.upper.concat(A.lower.slice(1)).map((a, j) => {
    const b = B.upper.concat(B.lower.slice(1))[j];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
  });
  const sRef = [0];
  for (let j = 1; j < midPts.length; j++) {
    const a = midPts[j - 1], b = midPts[j];
    sRef.push(sRef[j - 1] + dist(a.x, a.y, a.z, b.x, b.y, b.z));
  }
  const interf = makeInterference();               // 이 막의 파동 성분 (막이 사는 동안 고정)
  const speed = random(...CONFIG.pulse.speed);
  const sheetLines = [];
  for (let i = 0; i < S.linesPer; i++) {
    const t = i / (S.linesPer - 1);
    const mix = (P, Q) => P.map((a, j) => ({
      x: lerp(a.x, Q[j].x, t), y: lerp(a.y, Q[j].y, t), z: lerp(a.z, Q[j].z, t),
    }));
    const edge = i === 0 || i === S.linesPer - 1;
    const l = finishLine(mix(A.upper, B.upper), mix(A.lower, B.lower), A.startIdx, {
      phi: lerp(A.phi, B.phi, t), phase, widthSeed, t, sRef,
      speed: speed * (1 + random(-1, 1) * S.speedJitter),   // 같은 막 안에서도 조금씩 다른 빛
      alpha: edge ? S.edgeAlpha : S.innerAlpha,
    });
    l.pulseB = random(...S.brightJitter);
    l.interf = interf;
    l.delay = t * S.stagger + random(S.lineJitter);
    sheetLines.push(l);
  }
  const mid = sheetLines[floor(sheetLines.length / 2)];
  return {
    lines: sheetLines, slot, state: 'alive', tDie: 1e9,
    // 면(베일)
    surface: CONFIG.veil.surface ? buildSurface(A, B, sRef) : null,
    speed, phase, interf, phi: (A.phi + B.phi) / 2,
    coreStart: mid.coreStart, coreEnd: mid.coreEnd,
  };
}

// 위 + 아래를 이어 선 하나를 완성 (길이, 빛 구간, 두께, geometry)
function finishLine(upper, lower, startIdx, o) {
  const pts = upper.concat(lower.slice(1));
  const p = [0];
  for (let j = 1; j < pts.length; j++) {
    const a = pts[j - 1], b = pts[j];
    p.push(p[j - 1] + dist(a.x, a.y, a.z, b.x, b.y, b.z));
  }
  const len = p[p.length - 1];
  const branchP = p[upper.length - 1];
  const coreStart = p[startIdx];
  const coreEnd = min(len, branchP + CONFIG.pulse.lowerReach);
  // 두께 무늬: 막 안의 모든 선이 같은 "점 번호" 기준 무늬를 공유 → 막을 가로지르는 띠처럼 보임
  // (0~1 값만 저장하고, 실제 두께는 셰이더에서 보는 각도에 맞는 범위로 바꾼다)
  const widths = p.map((v, j) => pow(noise(o.widthSeed + j * 0.02), CONFIG.widthBias * 2));
  return {
    pts, p, len, branchP, coreStart, coreEnd,
    phi: o.phi, phase: o.phase, speed: o.speed, t: o.t, alpha: o.alpha,
    geom: buildRibbon(pts, p, widths, o.sRef),
    state: 'alive', tBorn: -1e9, tDie: 1e9,
  };
}

// 막 하나의 파동 성분들: 방향·파장·속도·위상이 모두 랜덤 → 규칙적인 격자나 줄무늬가 아닌 유기적인 패턴.
// 막이 새로 생길 때마다 새 조합, 막이 사는 동안은 고정 (프레임마다 바뀌지 않음).
function makeInterference() {
  const C = CONFIG.interference;
  const n = constrain(C.waves, 1, 6);
  const waves = [], omegas = [];
  let norm = 0;
  const base = random(TWO_PI);
  for (let i = 0; i < 6; i++) {
    if (i >= n) { waves.push([0, 0, 0, 0]); omegas.push(0); continue; }
    const ang = base + i * TWO_PI / n + random(-0.5, 0.5);     // 방향을 고르게 흩되 조금씩 어긋나게
    const k = TWO_PI / random(...C.waveLen);
    const a = random(...C.amp);
    waves.push([cos(ang) * k, sin(ang) * k, a, random(TWO_PI) * C.phaseSpread]);
    omegas.push(random(...C.speed) * (random() < 0.5 ? -1 : 1));
    norm += a * a;
  }
  return { waves: waves.flat(), omegas, norm };
}

function rebuildLineList() {
  lines = [];
  for (const sh of sheets) for (const l of sh.lines) lines.push(l);
}

// 빛 머리 위치: 화면 밖 연장 구간은 빠르게, 보이는 구간은 원래 속도로
function headAt(l, dt) {
  const vf = l.speed * CONFIG.pulse.farSpeed, v = l.speed;
  const cs = l.coreStart, ce = l.coreEnd;
  const tA = cs / vf, tB = (ce - cs) / v;
  if (dt < tA) return dt * vf;
  if (dt < tA + tB) return cs + (dt - tA) * v;
  return ce + (dt - tA - tB) * vf;
}


// 6. 유틸
// ---------------------------------------------------------------------
function toP5(x, y, z) { return { x: x, y: z, z: y }; }

function easeInOut(t) { return t * t * (3 - 2 * t); }

// 3차 Hermite 보간 (p0에서 접선 m0, p1에서 접선 m1)
function hermite(p0, m0, p1, m1, t) {
  const t2 = t * t, t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2,    h11 = t3 - t2;
  return {
    y: h00 * p0.y + h10 * m0.y + h01 * p1.y + h11 * m1.y,
    z: h00 * p0.z + h10 * m0.z + h01 * p1.z + h11 * m1.z,
  };
}



// ---------------------------------------------------------------------
// 7. 두께가 변하는 선 (리본)
//    p5 기본 선은 한 선 안에서 두께를 바꿀 수 없어서, 선을 얇은 띠(삼각형)로 직접 만든다.
//    정점마다: 위치, 진행 방향(aNormal), 좌/우(aTexCoord.x = ±1), 출발점부터의 길이(aTexCoord.y),
//    두께 배율(aVertexColor.r). 셰이더가 화면 픽셀 기준으로 좌우로 벌려 그린다.
//    같은 geometry 로 빛(pulse)과 선(base)을 모두 그린다. 차이는 uniform 으로.
// ---------------------------------------------------------------------
function buildRibbon(pts, p, widths, sRef) {
  const g = new p5.Geometry(1, 1);
  g.gid = 'ribbon-' + (geomCounter++);
  const n = pts.length;
  let tx = 0, ty = 0, tz = 1;
  for (let i = 0; i < n; i++) {
    const a = pts[max(0, i - 1)], b = pts[min(n - 1, i + 1)];
    const A = toP5(a.x, a.y, a.z), B = toP5(b.x, b.y, b.z);
    const dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z;
    const m = sqrt(dx * dx + dy * dy + dz * dz);
    if (m > 1e-6) { tx = dx / m * 10; ty = dy / m * 10; tz = dz / m * 10; }
    const P = toP5(pts[i].x, pts[i].y, pts[i].z);
    for (const side of [-1, 1]) {
      g.vertices.push(createVector(P.x, P.y, P.z));
      g.vertexNormals.push(createVector(tx, ty, tz));
      g.uvs.push(side, p[i]);
      g.vertexColors.push(widths[i], sRef ? sRef[i] : p[i], 0, 1);   // r: 두께, g: 간섭용 길이 좌표 s
    }
  }
  for (let i = 0; i < n - 1; i++) {
    const k = i * 2;
    g.faces.push([k, k + 1, k + 2], [k + 1, k + 3, k + 2]);
  }
  return g;
}

const RIBBON_VERT = `
precision highp float;
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec2 aTexCoord;
attribute vec4 aVertexColor;
uniform mat4 uModelViewMatrix;
uniform mat4 uProjectionMatrix;
uniform vec2 uViewSize;      // 버퍼 크기 (픽셀)
uniform float uWidth;        // 기준 두께 (픽셀)
uniform vec2 uWidthRange;    // 두께 배율 범위 (보는 각도에 따라 바뀜)
uniform float uBranchP;      // 분기점까지의 길이
uniform vec3 uPerp;          // 일렁임 방향 (p5 좌표)
uniform vec4 uShimmer;       // 진폭, 파수, 각속도, 램프 길이
uniform float uTime;
uniform float uPhase;
varying float vP;
varying float vSide;
varying float vHalf;
varying float vThin;
varying float vS;

vec3 shimmer(vec3 pos, float p) {
  float d = p - uBranchP;
  if (d <= 0.0) return pos;                       // 분기점 위쪽은 움직이지 않음 (착시 유지)
  float r = 1.0 - exp(-d / uShimmer.w);
  return pos + uPerp * (uShimmer.x * r * r * sin(uShimmer.y * d - uShimmer.z * uTime + uPhase));
}

void main() {
  float p = aTexCoord.y;
  vec3 P = shimmer(aPosition, p);
  vec3 Q = shimmer(aPosition + aNormal, p + 10.0);
  vec4 a = uProjectionMatrix * uModelViewMatrix * vec4(P, 1.0);
  vec4 b = uProjectionMatrix * uModelViewMatrix * vec4(Q, 1.0);
  vec2 d = (b.xy / b.w - a.xy / a.w) * uViewSize;
  vec2 dir = length(d) > 1e-6 ? normalize(d) : vec2(1.0, 0.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  float w = uWidth * mix(uWidthRange.x, uWidthRange.y, aVertexColor.r);   // 실제 두께 (픽셀)
  float hw = max(w, 1.0) * 0.5 + 1.0;              // 그리는 반폭 (가장자리 부드럽게 1px 여유)
  gl_Position = a + vec4(nrm * aTexCoord.x * hw * 2.0 / uViewSize * a.w, 0.0, 0.0);
  vP = p;
  vSide = aTexCoord.x;
  vHalf = hw;
  vThin = min(w, 1.0);                             // 1px 보다 가는 부분은 그만큼 옅게
  vS = aVertexColor.g;                             // 간섭용 길이 좌표 (막 안에서 공유)
}`;

const RIBBON_FRAG = `
precision highp float;
varying float vP;
varying float vSide;
varying float vHalf;
varying float vThin;
varying float vS;
uniform float uMode;         // 0 = 선, 1 = 빛
uniform vec3 uColor;
uniform float uAlpha;
uniform float uBirth;        // 생겨날 때 0 → 1
uniform float uDying;        // 1 이면 빛이 지나간 뒤로 사라짐
uniform float uHead;         // 빛 머리 위치
uniform float uFadeLen;
uniform float uReveal;       // 이 길이까지만 보임 (착지 직후 아래로 뻗어 나가는 연출)
uniform vec2 uCore;          // 빛이 보이는 구간
uniform float uCoreFade;
uniform float uHeadSoft;
uniform float uTail;
uniform float uPulseB;
// 파동 간섭
uniform float uTime;
uniform float uIOn;
uniform vec4 uIW[6];         // 성분: (k_s, k_q, 진폭, 위상)
uniform float uIOmega[6];    // 성분별 각주파수
uniform float uINorm;        // ΣA²  (세기 평균을 1로 맞춤)
uniform float uQ;            // 이 선의 막 안 가로 위치 (0~1)
uniform float uQSpan;
uniform float uIContrast;
uniform float uIMaxGain;
uniform float uIStrength;
uniform float uIPulseStrength;
uniform float uIPulseContrast;
uniform float uIRevealLen;

// 막 위의 점 (s, q) 에서 파동 성분들을 복소수 진폭으로 합성한 세기 |Ψ|² (평균 1)
float intensity() {
  vec2 r = vec2(vS, uQ * uQSpan);
  vec2 psi = vec2(0.0);
  for (int i = 0; i < 6; i++) {
    vec4 w = uIW[i];
    float ph = dot(w.xy, r) - uIOmega[i] * uTime + w.w;
    psi += w.z * vec2(cos(ph), sin(ph));             // A_i · e^{jφ}
  }
  return dot(psi, psi) / uINorm;                     // |Ψ|²
}

// 세기 → 밝기 배율: 보강(I>1)은 밝게, 상쇄(I≈0)는 어둡게
float gainOf(float I, float contrast) {
  return min(pow(max(I, 0.0), contrast * 0.5), uIMaxGain);
}

void main() {
  if (vP > uReveal) discard;
  float cov = clamp(vHalf - 0.5 - abs(vSide) * vHalf, 0.0, 1.0);
  float I = uIOn > 0.5 ? intensity() : 1.0;
  float k;
  if (uMode < 0.5) {
    float life = uBirth;
    if (uDying > 0.5) life *= 1.0 - smoothstep(0.0, uFadeLen, uHead - vP);
    k = uAlpha * life;
    // 빛 머리 근처일수록 간섭이 더 선명하게 드러남
    float near = exp(-abs(uHead - vP) / uIRevealLen);
    float st = mix(uIStrength, 1.0, near);
    float c = mix(uIContrast, uIPulseContrast, near);
    k *= mix(1.0, gainOf(I, c), st * uIOn);
  } else {
    float d = uHead - vP;
    float inten = d < 0.0 ? exp(d / uHeadSoft) : exp(-d / uTail);
    float e1 = clamp((uHead - uCore.x) / uCoreFade, 0.0, 1.0);
    float e2 = clamp((uCore.y - uHead) / uCoreFade, 0.0, 1.0);
    k = inten * smoothstep(0.0, 1.0, e1) * smoothstep(0.0, 1.0, e2) * uPulseB;
    // 빛이 지나가는 동안 보강·상쇄 패턴이 빛 자체에 드러남
    k *= mix(1.0, gainOf(I, uIPulseContrast), uIPulseStrength * uIOn);
  }
  k *= cov * vThin;
  if (k < 0.002) discard;
  gl_FragColor = vec4(uColor * k, 1.0);
}`;


// ---------------------------------------------------------------------
// 7b. 막을 면으로 그리기 (베일)
//     막 하나를 A→B 방향으로 columns 개, 길이 방향으로 rowStep 간격의 격자로 만든 반투명한 면.
//     겹칠수록 빛이 쌓이고(가산 합성), 막을 비스듬히 볼수록(옆면에 가까울수록) 밝아진다.
//     정점: 위치, 법선(aNormal), (막 안 가로 위치 q, 길이 p)(aTexCoord),
//           (분기점까지 길이, 간섭용 길이 좌표 s)(aVertexColor.rg)
// ---------------------------------------------------------------------
function buildSurface(A, B, sRef) {
  const V = CONFIG.veil;
  const C = V.columns, step = V.rowStep;
  const fullA = A.upper.concat(A.lower.slice(1));
  const fullB = B.upper.concat(B.lower.slice(1));
  const N = fullA.length, upLen = A.upper.length;
  const rows = [];
  for (let j = 0; j < N; j += step) rows.push(j);
  if (rows[rows.length - 1] !== N - 1) rows.push(N - 1);
  if (!rows.includes(upLen - 1)) { rows.push(upLen - 1); rows.sort((a, b) => a - b); }

  // 열(column)마다 섞은 선의 점, 길이, 분기점 길이
  const cols = [];
  for (let c = 0; c < C; c++) {
    const t = c / (C - 1);
    const pts = fullA.map((a, j) => {
      const b = fullB[j];
      return toP5(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));
    });
    const p = [0];
    for (let j = 1; j < N; j++) p.push(p[j - 1] + dist(pts[j - 1].x, pts[j - 1].y, pts[j - 1].z, pts[j].x, pts[j].y, pts[j].z));
    cols.push({ t, pts, p, branchP: p[upLen - 1] });
  }

  const g = new p5.Geometry(1, 1);
  g.gid = 'veil-' + (geomCounter++);
  const R = rows.length;
  for (let c = 0; c < C; c++) {
    const col = cols[c];
    const cl = cols[max(0, c - 1)], cr = cols[min(C - 1, c + 1)];
    for (let r = 0; r < R; r++) {
      const j = rows[r];
      const P = col.pts[j];
      const jp = rows[max(0, r - 1)], jn = rows[min(R - 1, r + 1)];
      const du = createVector(col.pts[jn].x - col.pts[jp].x, col.pts[jn].y - col.pts[jp].y, col.pts[jn].z - col.pts[jp].z);
      const dv = createVector(cr.pts[j].x - cl.pts[j].x, cr.pts[j].y - cl.pts[j].y, cr.pts[j].z - cl.pts[j].z);
      let n = p5.Vector.cross(du, dv);
      if (n.magSq() < 1e-12) n = createVector(1, 0, 0);   // 납작하게 겹친 곳(분기점 위 X=0 평면 등)
      n.normalize();
      g.vertices.push(createVector(P.x, P.y, P.z));
      g.vertexNormals.push(n);
      g.uvs.push(col.t, col.p[j]);
      g.vertexColors.push(col.branchP, sRef[j], 0, 1);
    }
  }
  for (let c = 0; c < C - 1; c++) {
    for (let r = 0; r < R - 1; r++) {
      const a = c * R + r, b = (c + 1) * R + r;
      g.faces.push([a, b, a + 1], [a + 1, b, b + 1]);
    }
  }
  return g;
}

const SURF_VERT = `
precision highp float;
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec2 aTexCoord;
attribute vec4 aVertexColor;
uniform mat4 uModelViewMatrix;
uniform mat4 uProjectionMatrix;
uniform mat3 uNormalMatrix;
uniform vec3 uPerp;
uniform vec4 uShimmer;
uniform float uTime;
uniform float uPhase;
varying float vQ;
varying float vP;
varying float vBranch;
varying float vS;
varying float vFacing;

void main() {
  float p = aTexCoord.y;
  float d = p - aVertexColor.r;
  vec3 pos = aPosition;
  if (d > 0.0) {                                   // 기존 shimmer 와 같은 변형 (분기점 아래만)
    float r = 1.0 - exp(-d / uShimmer.w);
    pos += uPerp * (uShimmer.x * r * r * sin(uShimmer.y * d - uShimmer.z * uTime + uPhase));
  }
  vec4 vp = uModelViewMatrix * vec4(pos, 1.0);
  vec3 n = normalize(uNormalMatrix * aNormal);
  vec3 v = normalize(-vp.xyz);
  vFacing = abs(dot(n, v));                        // 1 = 정면으로 봄, 0 = 옆면(비스듬히)
  gl_Position = uProjectionMatrix * vp;
  vQ = aTexCoord.x;
  vP = p;
  vBranch = aVertexColor.r;
  vS = aVertexColor.g;
}`;

const SURF_FRAG = `
precision highp float;
varying float vQ;
varying float vP;
varying float vBranch;
varying float vS;
varying float vFacing;
uniform vec3 uColor;
uniform float uSurfAlpha;
uniform float uEdgeGlow;
uniform float uSurfPulse;
uniform float uBirth;
uniform float uRevealLen;
// 생애 / 빛 (막 단위: 가로 위치 q 에 따라 조금씩 늦게 출발해 막을 훑음)
uniform float uTime;
uniform float uTDie;
uniform float uStagger;
uniform float uSpeed;
uniform float uFarSpeed;
uniform vec2 uCore;
uniform float uCoreFade;
uniform float uFadeLen;
uniform float uHeadSoft;
uniform float uTail;
uniform float uPulseB;
// 파동 간섭 (선과 같은 계산)
uniform float uIOn;
uniform vec4 uIW[6];
uniform float uIOmega[6];
uniform float uINorm;
uniform float uQSpan;
uniform float uIContrast;
uniform float uIMaxGain;
uniform float uIStrength;
uniform float uIPulseStrength;
uniform float uIPulseContrast;
uniform float uIRevealLen;

float intensity() {
  vec2 r = vec2(vS, vQ * uQSpan);
  vec2 psi = vec2(0.0);
  for (int i = 0; i < 6; i++) {
    vec4 w = uIW[i];
    float ph = dot(w.xy, r) - uIOmega[i] * uTime + w.w;
    psi += w.z * vec2(cos(ph), sin(ph));
  }
  return dot(psi, psi) / uINorm;
}
float gainOf(float I, float contrast) { return min(pow(max(I, 0.0), contrast * 0.5), uIMaxGain); }

float headAt(float dt) {
  float vf = uSpeed * uFarSpeed;
  float tA = uCore.x / vf, tB = (uCore.y - uCore.x) / uSpeed;
  if (dt < tA) return dt * vf;
  if (dt < tA + tB) return uCore.x + (dt - tA) * uSpeed;
  return uCore.y + (dt - tA - tB) * vf;
}

void main() {
  if (vP > vBranch + uRevealLen) discard;
  float dt = uTime - (uTDie + vQ * uStagger);
  bool dying = dt > 0.0;
  float head = dying ? headAt(dt) : -1e9;
  float life = uBirth;
  if (dying) life *= 1.0 - smoothstep(0.0, uFadeLen, head - vP);

  float glow = min(1.0 / (vFacing + 0.03), uEdgeGlow);   // 비스듬히 볼수록 밝게
  float I = uIOn > 0.5 ? intensity() : 1.0;
  float near = exp(-abs(head - vP) / uIRevealLen);
  float st = mix(uIStrength, 1.0, near);
  float c = mix(uIContrast, uIPulseContrast, near);
  float k = uSurfAlpha * life * glow * mix(1.0, gainOf(I, c), st * uIOn);

  if (dying) {
    float d = head - vP;
    float inten = d < 0.0 ? exp(d / uHeadSoft) : exp(-d / (uTail * 2.0));
    float e1 = clamp((head - uCore.x) / uCoreFade, 0.0, 1.0);
    float e2 = clamp((uCore.y - head) / uCoreFade, 0.0, 1.0);
    float pk = inten * smoothstep(0.0, 1.0, e1) * smoothstep(0.0, 1.0, e2) * uPulseB;
    pk *= mix(1.0, gainOf(I, uIPulseContrast), uIPulseStrength * uIOn);
    k += pk * uSurfPulse * glow;
  }
  if (k < 0.0005) discard;
  gl_FragColor = vec4(uColor * k, 1.0);
}`;

function drawSurfaces(t) {
  const V = CONFIG.veil, S = CONFIG.shimmer, P = CONFIG.pulse, L = CONFIG.life, C = CONFIG.interference;
  const gl = drawingContext;
  gl.disable(gl.DEPTH_TEST);
  blendMode(ADD);
  noStroke();
  fill(255);
  shader(surfShader);
  const sh = surfShader;
  sh.setUniform('uColor', CONFIG.lineColor.map(c => c / 255));
  sh.setUniform('uSurfAlpha', V.surfaceAlpha);
  sh.setUniform('uEdgeGlow', V.edgeGlow);
  sh.setUniform('uSurfPulse', V.surfacePulse);
  sh.setUniform('uShimmer', [S.amp, TWO_PI / S.waveLen, S.speed * TWO_PI, S.ramp]);
  sh.setUniform('uTime', t);
  sh.setUniform('uRevealLen', CONFIG.lower.length * easeInOut(constrain((t - intro.tLand) / CONFIG.intro.reveal, 0, 1)));
  sh.setUniform('uStagger', CONFIG.sheets.stagger);
  sh.setUniform('uFarSpeed', P.farSpeed);
  sh.setUniform('uCoreFade', P.fade);
  sh.setUniform('uFadeLen', L.fadeLen);
  sh.setUniform('uHeadSoft', P.headSoft);
  sh.setUniform('uTail', P.tail);
  sh.setUniform('uPulseB', P.brightness);
  sh.setUniform('uIOn', C.enabled ? 1 : 0);
  sh.setUniform('uQSpan', C.qSpan);
  sh.setUniform('uIContrast', C.contrast);
  sh.setUniform('uIMaxGain', C.maxGain);
  sh.setUniform('uIStrength', C.strength);
  sh.setUniform('uIPulseStrength', C.pulseStrength);
  sh.setUniform('uIPulseContrast', C.pulseContrast);
  sh.setUniform('uIRevealLen', C.revealLen);
  for (const s of sheets) {
    if (!s.surface) continue;
    sh.setUniform('uBirth', easeInOut(constrain((t - s.lines[0].tBorn) / L.fadeIn, 0, 1)));
    sh.setUniform('uTDie', s.tDie);
    sh.setUniform('uSpeed', s.speed);
    sh.setUniform('uCore', [s.coreStart, s.coreEnd]);
    sh.setUniform('uPerp', [-sin(s.phi), 0, cos(s.phi)]);
    sh.setUniform('uPhase', s.phase);
    sh.setUniform('uIW', s.interf.waves);
    sh.setUniform('uIOmega', s.interf.omegas);
    sh.setUniform('uINorm', s.interf.norm);
    model(s.surface);
  }
  resetShader();
  blendMode(BLEND);
  gl.enable(gl.DEPTH_TEST);
}

// 톤 매핑 합성: 쌓인 빛(HDR)을 부드럽게 눌러 하얗게 날아가지 않게 + 은은한 배경
const COMP_FRAG = `
precision highp float;
varying vec2 vUV;
uniform sampler2D uScene;
uniform sampler2D uB1;
uniform sampler2D uB2;
uniform float uK1;
uniform float uK2;
uniform float uExposure;
uniform vec3 uBgC;
uniform vec3 uBgE;
uniform float uFlip;
void main() {
  vec2 uv = vec2(vUV.x, uFlip > 0.5 ? 1.0 - vUV.y : vUV.y);
  vec3 c = texture2D(uScene, uv).rgb + uK1 * texture2D(uB1, uv).rgb + uK2 * texture2D(uB2, uv).rgb;
  vec3 m = 1.0 - exp(-c * uExposure);
  float r = clamp(length(vUV - 0.5) * 1.35, 0.0, 1.0);
  vec3 bg = mix(uBgC, uBgE, r);
  gl_FragColor = vec4(bg + m * (1.0 - bg), 1.0);
}`;

let COMP_FLIP = 0;   // 버퍼 텍스처 위아래 방향 보정 (필요하면 1)


// ---------------------------------------------------------------------
// 8. 경로의 생애
//    alive : 보이는 상태 (생겨난 직후엔 fadeIn 동안 서서히 나타남)
//    dying : 빛이 선을 따라 지나가고, 지나간 자리부터 옅어져 사라짐
//    dead  : 잠시 비어 있다가 새 랜덤 경로로 다시 태어남
// ---------------------------------------------------------------------
function setSheetDeath(sh, tDie) {
  sh.tDie = tDie;
  // 빛이 막을 가로질러 훑되, 선마다 출발이 조금씩 랜덤하게 어긋난다
  for (const l of sh.lines) l.tDie = tDie + l.delay;
}

// 착지 직후: 막들이 한꺼번에 사라지지 않도록 사라지는 순서를 고르게 벌려 둔다
function startLives(t) {
  const [f0, f1] = CONFIG.life.firstDeath;
  const n = sheets.length;
  const order = shuffle([...Array(n).keys()]);
  sheets.forEach((sh, i) => {
    sh.state = 'alive';
    for (const l of sh.lines) { l.state = 'alive'; l.tBorn = -1e9; }
    const slotT = f0 + (f1 - f0) * (order[i] + random(0.1, 0.9)) / n;
    setSheetDeath(sh, t + CONFIG.intro.reveal + slotT);
  });
}

// 막이 사라지기 시작하면(빛이 훑기 시작하면) 그 순간 같은 구역에 새 막이 생겨나기 시작한다.
// 사라지는 막은 다 사라지면 목록에서 빠진다. → 화면에 항상 비슷한 양의 막이 고르게 있다.
function updateLives(t) {
  const L = CONFIG.life;
  let changed = false;
  const born = [];
  for (const sh of sheets) {
    for (const l of sh.lines) {
      if (l.state === 'alive' && t >= l.tDie) l.state = 'dying';
      if (l.state === 'dying' && headAt(l, t - l.tDie) > l.len + L.fadeLen) l.state = 'dead';
    }
    if (sh.state === 'alive' && t >= sh.tDie) {
      sh.state = 'dying';
      const n = makeSheet(sh.slot);
      for (const l of n.lines) { l.state = 'alive'; l.tBorn = t; }
      setSheetDeath(n, t + L.fadeIn + random(...L.wait));
      born.push(n);
      changed = true;
    }
  }
  const keep = [];
  for (const sh of sheets) {
    if (sh.state === 'dying' && sh.lines.every(l => l.state === 'dead')) {
      for (const l of sh.lines) if (typeof freeGeometry === 'function') freeGeometry(l.geom);
      if (sh.surface && typeof freeGeometry === 'function') freeGeometry(sh.surface);
      changed = true;
    } else keep.push(sh);
  }
  sheets = keep.concat(born);
  if (changed) rebuildLineList();
}

// mode: 'base' (선) 또는 'pulse' (빛)
function drawLines(t, mode) {
  const gl = drawingContext;
  const S = CONFIG.shimmer, P = CONFIG.pulse, L = CONFIG.life;
  gl.disable(gl.DEPTH_TEST);
  blendMode(ADD);                                    // 빛이 겹칠수록 쌓임
  noStroke();
  fill(255);                                         // 리본은 면으로 그림 (도입부의 noFill 해제)
  shader(ribbonShader);
  const sh = ribbonShader;
  sh.setUniform('uViewSize', [sceneFb.width * sceneFb.density, sceneFb.height * sceneFb.density]);
  sh.setUniform('uShimmer', [S.amp, TWO_PI / S.waveLen, S.speed * TWO_PI, S.ramp]);
  // 보는 각도: 위/아래에서 볼수록(top) 두께 범위가 넓어진다
  const cam = sceneFb.defaultCamera;
  const vdir = createVector(cam.centerX - cam.eyeX, cam.centerY - cam.eyeY, cam.centerZ - cam.eyeZ).normalize();
  const topness = easeInOut(constrain((abs(vdir.y) - 0.5) / 0.45, 0, 1));
  const [a0, a1] = CONFIG.widthRangeSide, [b0, b1] = CONFIG.widthRange;
  sh.setUniform('uWidthRange', [lerp(a0, b0, topness), lerp(a1, b1, topness)]);
  sh.setUniform('uTime', t);
  const C = CONFIG.interference;
  sh.setUniform('uIOn', C.enabled ? 1 : 0);
  sh.setUniform('uQSpan', C.qSpan);
  sh.setUniform('uIContrast', C.contrast);
  sh.setUniform('uIMaxGain', C.maxGain);
  sh.setUniform('uIStrength', C.strength);
  sh.setUniform('uIPulseStrength', C.pulseStrength);
  sh.setUniform('uIPulseContrast', C.pulseContrast);
  sh.setUniform('uIRevealLen', C.revealLen);
  sh.setUniform('uFadeLen', L.fadeLen);
  sh.setUniform('uHeadSoft', P.headSoft);
  sh.setUniform('uTail', P.tail);
  sh.setUniform('uPulseB', P.brightness);
  sh.setUniform('uCoreFade', P.fade);
  sh.setUniform('uMode', mode === 'pulse' ? 1 : 0);
  sh.setUniform('uColor', CONFIG.lineColor.map(c => c / 255));
  sh.setUniform('uAlpha', CONFIG.lineAlpha);
  sh.setUniform('uWidth', CONFIG.lineWidth * (mode === 'pulse' ? P.widthScale : 1));
  const addScale = mode === 'pulse' ? CONFIG.veil.pulseScale : CONFIG.veil.lineScale;

  const revealLen = CONFIG.lower.length * easeInOut(constrain((t - intro.tLand) / CONFIG.intro.reveal, 0, 1));
  for (const l of lines) {
    if (l.state === 'dead') continue;
    if (mode === 'pulse' && l.state !== 'dying') continue;
    const head = l.state === 'dying' ? headAt(l, t - l.tDie) : -1e9;
    // 일렁임 방향: 위에서 본 진행 방향에 수직 (개념 X-Y → p5 x, z)
    sh.setUniform('uAlpha', CONFIG.lineAlpha * l.alpha * addScale);
    sh.setUniform('uIW', l.interf.waves);
    sh.setUniform('uIOmega', l.interf.omegas);
    sh.setUniform('uINorm', l.interf.norm);
    sh.setUniform('uQ', l.t);
    sh.setUniform('uPulseB', P.brightness * (l.pulseB || 1) * addScale);
    sh.setUniform('uPerp', [-sin(l.phi), 0, cos(l.phi)]);
    sh.setUniform('uPhase', l.phase);
    sh.setUniform('uBranchP', l.branchP);
    sh.setUniform('uBirth', easeInOut(constrain((t - l.tBorn) / L.fadeIn, 0, 1)));
    sh.setUniform('uDying', l.state === 'dying' ? 1 : 0);
    sh.setUniform('uHead', head);
    sh.setUniform('uReveal', l.branchP + revealLen);
    sh.setUniform('uCore', [l.coreStart, l.coreEnd]);
    model(l.geom);
  }
  resetShader();
  blendMode(BLEND);
  gl.enable(gl.DEPTH_TEST);
}


// ---------------------------------------------------------------------
// 9. 물방울 도입부
//    원(물방울)과 선(위에서 분기점까지 이어진 세로선) 사이를 블렌드한 단계들.
//    단계 s 의 모양: 위쪽 끝은 원의 꼭대기에 고정, 아래쪽 끝은 원의 바닥 → 분기점으로,
//    가로 반지름은 원의 반지름 → 0. 떨어지는 동안 끝이 지나간 단계들이 차례로 남는다.
//    카메라는 끝(맨 아래)을 따라 내려가고, 끝이 분기점에 닿는 순간 첫 화면 카메라와 같아진다.
// ---------------------------------------------------------------------
function introFall(t) {
  if (intro.state === 'idle') return 0;
  if (intro.state === 'done') return 1;
  const u = constrain((t - intro.t0) / CONFIG.intro.fallTime, 0, 1);
  return u * u;                                       // 중력처럼 점점 빨라짐
}

function introShape(s) {
  const I = CONFIG.intro, zb = CONFIG.branchZ;
  const zc = zb - I.startAbove;
  return {
    top: zc - I.radius,
    bottom: lerp(zc + I.radius, zb, s),
    rx: I.radius * pow(1 - s, 1.3),
  };
}

// 카메라: 첫 화면 카메라를 끝 높이만큼 위로 옮긴 것. 처음엔 물방울을 정면으로 보다가
// 떨어지는 동안 첫 화면의 내려다보는 각도로 바뀐다.
function setIntroCamera(g) {
  const I = CONFIG.intro, zb = CONFIG.branchZ;
  const tip = introShape(g).bottom;
  const dropCenter = zb - I.startAbove;
  const lookZ = lerp(dropCenter, tip + (CONFIG.lookAtZ - zb), easeInOut(g));
  const eye = toP5(0, CONFIG.cameraDistance, tip);
  const c = toP5(0, CONFIG.lookAtY, lookZ);
  sceneFb.defaultCamera.camera(eye.x, eye.y, eye.z, c.x, c.y, c.z, 0, 1, 0);
}

function updateIntro(t) {
  const g = introFall(t);
  setIntroCamera(g);
  if (intro.state === 'falling' && g >= 1) {
    intro.state = 'done';
    intro.tLand = t;
    setupCamera();                                     // 정확히 첫 화면 카메라 (이미 sceneFb 안)
    startLives(t);
  }
}

function drawIntro(t) {
  const I = CONFIG.intro;
  let alpha = 1;
  if (intro.state === 'done') {
    alpha = 1 - constrain((t - intro.tLand) / I.blendFade, 0, 1);
    if (alpha <= 0) return;
  }
  const g = introFall(t);
  const gl = drawingContext;
  gl.disable(gl.DEPTH_TEST);
  blendMode(ADD);
  noFill();
  strokeWeight(1.1);
  const y = I.depthY;
  const shown = [];
  for (let i = 0; i < I.steps; i++) {
    const s = i / (I.steps - 1);
    if (s <= g) shown.push(s);
  }
  shown.push(g);                                       // 지금 떨어지고 있는 모양
  for (let k = 0; k < shown.length; k++) {
    const s = shown[k];
    const sh = introShape(s);
    const last = k === shown.length - 1;
    const b = (last ? 1 : 0.45) * alpha;
    stroke(...I.color.map(c => c * b));
    const cz = (sh.top + sh.bottom) / 2, rz = (sh.bottom - sh.top) / 2;
    beginShape();
    for (let j = 0; j <= 72; j++) {
      const a = j / 72 * TWO_PI;
      const P = toP5(sh.rx * cos(a), y, cz + rz * sin(a));
      vertex(P.x, P.y, P.z);
    }
    endShape();
  }
  blendMode(BLEND);
  gl.enable(gl.DEPTH_TEST);
}


// ---------------------------------------------------------------------
// 10. Bloom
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
  // 빛을 쌓으므로 1을 넘는 밝기도 담을 수 있는 버퍼(HALF_FLOAT)를 쓴다
  const F = { format: HALF_FLOAT };
  sceneFb = createFramebuffer(F);
  pulseA = createFramebuffer({ ...F, density: d / 2, depth: false });
  pulseB = createFramebuffer({ ...F, density: d / 2, depth: false });
  pulseC = createFramebuffer({ ...F, density: d / 4, depth: false });
  pulseD = createFramebuffer({ ...F, density: d / 4, depth: false });
  blurShader = createShader(BLUR_VERT, BLUR_FRAG);
}

// src를 dst에 한 방향으로 블러해서 그린다
function blurPass(src, dst, dx, dy, spread) {
  dst.begin();
  clear();
  noStroke();
  shader(blurShader);
  blurShader.setUniform('tex', src);
  blurShader.setUniform('dir', [dx * spread / (src.width * src.density),
                                dy * spread / (src.height * src.density)]);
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
  const V = CONFIG.veil;
  const gl = drawingContext;
  gl.disable(gl.DEPTH_TEST);
  blendMode(BLEND);
  noStroke();
  shader(compShader);
  compShader.setUniform('uScene', sceneFb);
  compShader.setUniform('uB1', pulseB);
  compShader.setUniform('uB2', pulseD);
  compShader.setUniform('uK1', V.bloomNear);
  compShader.setUniform('uK2', V.bloomWide);
  compShader.setUniform('uExposure', V.exposure);
  compShader.setUniform('uBgC', V.bgCenter.map(c => c / 255));
  compShader.setUniform('uBgE', V.bgEdge.map(c => c / 255));
  compShader.setUniform('uFlip', COMP_FLIP);
  plane(width, height);
  resetShader();
  gl.enable(gl.DEPTH_TEST);
}

// ---------------------------------------------------------------------
// 11. 축 기준 시점 자동 맞춤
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
  if (mouseIsPressed) lastInteraction = now;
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
    const k = 1 - exp(-S.speed * min(deltaTime, 100) / 1000);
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
    for (const sgn of [1, -1]) {                     // 앞쪽 / 뒤쪽
      const eye = createVector(0, zb, c.z + sgn * sqrt(q));
      out.push({ dir: eye.sub(c).normalize(), limit: S.x });
    }
  }

  // Y축 기준: 수평 성분만 ±X 방향으로, 위아래 성분(cur.y)은 그대로
  if (abs(cur.y) < 0.8) {
    const h = sqrt(1 - cur.y * cur.y);
    for (const sgn of [1, -1]) out.push({ dir: createVector(sgn * h, cur.y, 0), limit: S.y });
  }

  // Z축 기준: 위(-y)/아래(+y). 축과 완전히 평행하면 카메라 계산이 깨지므로 아주 조금 비켜 둔다.
  const eps = 0.001;
  const az = round(atan2(cur.z, cur.x) / HALF_PI) * HALF_PI;   // 화면 회전을 90° 단위로 정렬
  for (const sgn of [-1, 1]) {
    out.push({
      dir: createVector(sin(eps) * cos(az), sgn * cos(eps), sin(eps) * sin(az)),
      limit: S.z,
    });
  }
  return out;
}


// ---------------------------------------------------------------------
// 12. 줌 (화각)
//     휠로 화각을 바꾼다. 카메라 위치는 그대로라 첫 화면 착시가 항상 유지된다.
//     최대 줌아웃은 시점마다 다르다 (CONFIG.zoom 참고). 시점을 돌리면 한계에 맞춰 부드럽게 당겨진다.
// ---------------------------------------------------------------------
function mouseWheel(e) {
  if (intro.state !== 'done') return false;
  lastInteraction = millis() / 1000;
  fovTarget *= exp(e.delta * CONFIG.zoom.wheelSpeed);
  return false;                 // 페이지 스크롤 막기
}

function maxFovNow() {
  const Z = CONFIG.zoom;
  const cam = sceneFb.defaultCamera;
  const c = createVector(cam.centerX, cam.centerY, cam.centerZ);
  const toEye = createVector(cam.eyeX, cam.eyeY, cam.eyeZ).sub(c);
  const d = toEye.mag();
  const cur = toEye.normalize();

  // 각 축 기준 시점과의 각도 → 가까울수록 1
  const near = (dir) => 1 - easeInOut(constrain(
    (degrees(acos(constrain(cur.dot(dir), -1, 1))) - Z.nearAngle[0]) / (Z.nearAngle[1] - Z.nearAngle[0]), 0, 1));
  const xDir = toP5(0, CONFIG.cameraDistance, CONFIG.branchZ);
  const wX = near(createVector(xDir.x, xDir.y, xDir.z).sub(c).normalize());
  const h = sqrt(max(0, 1 - cur.y * cur.y));
  const wY = max(near(createVector(h, cur.y, 0)), near(createVector(-h, cur.y, 0)));

  // Y축 기준: 세로 화각 f 일 때 화면 반폭 = d * tan(f/2) * 가로세로비
  const fY = constrain(2 * atan(Z.coverHalfWidth / (d * (width / height))), CONFIG.fov, Z.maxFov);
  const fX = Z.xViewMaxFov;
  const wZ = max(near(createVector(0, -1, 0)), near(createVector(0, 1, 0)));
  const f = CONFIG.fov + (fX - CONFIG.fov) * wX + (fY - CONFIG.fov) * wY + (Z.topViewMaxFov - CONFIG.fov) * wZ;
  return constrain(f, CONFIG.fov, Z.maxFov);   // 시작 화각보다 좁아지지는 않음
}

function updateZoom() {
  const Z = CONFIG.zoom;
  fovTarget = constrain(fovTarget, Z.minFov, maxFovNow());
  const k = 1 - exp(-Z.smooth * min(deltaTime, 100) / 1000);
  const next = lerp(fov, fovTarget, k);
  if (abs(next - fov) > 1e-5) { fov = next; applyPerspective(); }
}


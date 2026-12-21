import * as THREE from 'three';

export type GymStationId = 'speed' | 'stamina' | 'acceleration' | 'drill';

export interface GymStationSpec {
  id: GymStationId;
  label: string;
  shortTag: string;
  accentHex: string;
  accentColor: number;
  runnerPos: THREE.Vector3;
  runnerRotY: number;
  camPos: THREE.Vector3;
  camLook: THREE.Vector3;
  anchorPos: THREE.Vector3; // 3D point where floating label attaches
}

export interface GymRoomBundle {
  group: THREE.Group;
  hitTargets: THREE.Mesh[];
  stations: Record<GymStationId, GymStationSpec>;
  rings: Record<GymStationId, THREE.Mesh>;
  treadmillBeltTex: THREE.CanvasTexture;
  dispose: () => void;
}

function createRubberFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#242938';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle interlocking rubber mat grid
  ctx.strokeStyle = 'rgba(10, 12, 20, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 124, 124);
  ctx.strokeRect(130, 2, 124, 124);
  ctx.strokeRect(2, 130, 124, 124);
  ctx.strokeRect(130, 130, 124, 124);

  // Light rubber speckle for realistic gym tile texture
  for (let i = 0; i < 420; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(148,163,184,0.05)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTreadmillBeltTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#141722';
  ctx.fillRect(0, 0, 128, 256);

  ctx.fillStyle = '#24293a';
  for (let y = 0; y < 256; y += 32) {
    ctx.fillRect(10, y + 6, 108, 6);
  }
  ctx.fillStyle = '#22d3ee';
  ctx.fillRect(10, 0, 6, 256);
  ctx.fillRect(112, 0, 6, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGymPosterTexture(title: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1a2033';
  ctx.fillRect(0, 0, 256, 160);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 240, 144);

  ctx.fillStyle = accent;
  ctx.fillRect(28, 34, 72, 8);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 32px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(title, 28, 88);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('LARI LIAR GYM', 28, 120);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeHitbox(
  stationId: GymStationId,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  mesh.position.set(x, y, z);
  mesh.userData.gymStation = stationId;
  return mesh;
}

/**
 * Interactive 3D corner-angle Gym Room with 4 clickable stations:
 * - Treadmill (Speed)
 * - Weight/Dumbbell Rack (Stamina)
 * - Bench Press / Start Bench (Acceleration)
 * - Pump/Drill Mat (Mini-game for bonus coins)
 */
export function buildGymRoom(): GymRoomBundle {
  const group = new THREE.Group();
  const hitTargets: THREE.Mesh[] = [];

  const floorTex = createRubberFloorTexture();
  const beltTex = createTreadmillBeltTexture();
  const posterSpeed = createGymPosterTexture('GAS!', '#22d3ee');
  const posterPower = createGymPosterTexture('KUAT!', '#f59e0b');

  // Shared stylized low-poly materials
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.9,
    metalness: 0.06,
  });
  const backWallMat = new THREE.MeshStandardMaterial({
    color: 0x2c3248,
    roughness: 0.9,
    metalness: 0.04,
  });
  const rightWallMat = new THREE.MeshStandardMaterial({
    color: 0x252b3f,
    roughness: 0.92,
    metalness: 0.04,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x704b32,
    roughness: 0.78,
    metalness: 0.04,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x1e2436,
    roughness: 0.42,
    metalness: 0.58,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xc8d4e3,
    roughness: 0.25,
    metalness: 0.85,
  });
  const redPadMat = new THREE.MeshStandardMaterial({
    color: 0xd9483b,
    roughness: 0.65,
    metalness: 0.05,
  });
  const darkPadMat = new THREE.MeshStandardMaterial({
    color: 0x191d2b,
    roughness: 0.72,
    metalness: 0.05,
  });
  const greenMatMaterial = new THREE.MeshStandardMaterial({
    color: 0x16a34a,
    roughness: 0.82,
    metalness: 0.04,
  });
  const mirrorMat = new THREE.MeshStandardMaterial({
    color: 0x4b5f82,
    roughness: 0.14,
    metalness: 0.8,
  });
  const warmLightMat = new THREE.MeshBasicMaterial({ color: 0xffd58a });

  // Corner Room Shell (back wall at z = -3.8, right wall at x = 4.9)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 12), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 0.5);
  group.add(floor);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(14, 5.4, 0.28), backWallMat);
  backWall.position.set(0, 2.7, -3.8);
  group.add(backWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, 5.4, 12), rightWallMat);
  rightWall.position.set(4.9, 2.7, 0.5);
  group.add(rightWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, 5.4, 12), rightWallMat);
  leftWall.position.set(-6.2, 2.7, 0.5);
  group.add(leftWall);

  // Dark baseboards along visible walls
  const backBase = new THREE.Mesh(new THREE.BoxGeometry(14, 0.22, 0.34), steelMat);
  backBase.position.set(0, 0.11, -3.76);
  group.add(backBase);
  const rightBase = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 12), steelMat);
  rightBase.position.set(4.86, 0.11, 0.5);
  group.add(rightBase);

  // Warm wood accent band behind the center rack
  for (let i = -3; i <= 3; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.9, 0.08), woodMat);
    slat.position.set(i * 0.32, 1.9, -3.62);
    group.add(slat);
  }

  // Tall framed gym mirror on the back-left wall behind Treadmill
  const mirrorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.1, 0.1), steelMat);
  mirrorFrame.position.set(-2.5, 1.65, -3.62);
  group.add(mirrorFrame);
  const mirrorGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.12, 1.9), mirrorMat);
  mirrorGlass.position.set(-2.5, 1.65, -3.55);
  group.add(mirrorGlass);

  // Wall posters
  const p1 = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.94),
    new THREE.MeshBasicMaterial({ map: posterSpeed })
  );
  p1.position.set(2.55, 2.55, -3.63);
  group.add(p1);

  const p2 = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.94),
    new THREE.MeshBasicMaterial({ map: posterPower })
  );
  p2.rotation.y = -Math.PI / 2;
  p2.position.set(4.74, 2.45, -1.2);
  group.add(p2);

  // Subtle floor accent lane guiding eyes into the gym corner
  const laneStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(8.6, 0.12),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.65 })
  );
  laneStrip.rotation.x = -Math.PI / 2;
  laneStrip.position.set(0.2, 0.012, 1.65);
  group.add(laneStrip);

  // Ceiling warm linear lights
  for (const lz of [-2.1, 0.6]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.07, 0.18), warmLightMat);
    bar.position.set(0.2, 4.15, lz);
    group.add(bar);
  }

  // ===== STATION 1: TREADMILL (Speed) at x = -2.45, z = -1.75 =====
  const treadmill = new THREE.Group();
  treadmill.position.set(-2.45, 0, -1.75);

  const tmDeck = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.22, 2.25), steelMat);
  tmDeck.position.set(0, 0.11, 0);
  treadmill.add(tmDeck);

  const tmBelt = new THREE.Mesh(
    new THREE.PlaneGeometry(0.86, 1.98),
    new THREE.MeshBasicMaterial({ map: beltTex })
  );
  tmBelt.rotation.x = -Math.PI / 2;
  tmBelt.position.set(0, 0.228, 0.04);
  treadmill.add(tmBelt);

  // Side rails
  for (const sx of [-0.49, 0.49]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 2.08), chromeMat);
    rail.position.set(sx, 0.24, 0.02);
    treadmill.add(rail);

    const upright = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.18, 0.12), steelMat);
    upright.position.set(sx, 0.72, -0.82);
    upright.rotation.x = 0.18;
    treadmill.add(upright);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.62), redPadMat);
    handle.position.set(sx, 1.08, -0.46);
    treadmill.add(handle);
  }

  // Angled digital console
  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.34, 0.26), steelMat);
  consoleBox.position.set(0, 1.32, -0.78);
  consoleBox.rotation.x = -0.35;
  treadmill.add(consoleBox);

  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.76, 0.2),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee })
  );
  screen.position.set(0, 1.34, -0.64);
  screen.rotation.x = -0.35;
  treadmill.add(screen);

  group.add(treadmill);

  // ===== STATION 2: WEIGHT / DUMBBELL RACK (Stamina) at x = 0.15, z = -2.5 =====
  const rack = new THREE.Group();
  rack.position.set(0.15, 0, -2.5);

  const rackMatFloor = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.25), darkPadMat);
  rackMatFloor.rotation.x = -Math.PI / 2;
  rackMatFloor.position.set(0, 0.015, 0.05);
  rack.add(rackMatFloor);

  for (const sx of [-1.05, 1.05]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.62), steelMat);
    leg.position.set(sx, 0.575, 0);
    rack.add(leg);
  }
  const shelfLow = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.09, 0.44), steelMat);
  shelfLow.position.set(0, 0.46, 0.06);
  shelfLow.rotation.x = 0.16;
  rack.add(shelfLow);

  const shelfHigh = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.09, 0.4), steelMat);
  shelfHigh.position.set(0, 0.96, -0.06);
  shelfHigh.rotation.x = 0.16;
  rack.add(shelfHigh);

  // Row of graded hex dumbbells across both tiers
  const makeDumbbell = (scale: number, x: number, y: number, z: number, color: number) => {
    const db = new THREE.Group();
    const bar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.34, 8),
      chromeMat
    );
    bar.rotation.z = Math.PI / 2;
    db.add(bar);
    const pMat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.5,
      metalness: 0.25,
    });
    for (const wx of [-0.14, 0.14]) {
      const weight = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09 * scale, 0.09 * scale, 0.09, 6),
        pMat
      );
      weight.rotation.z = Math.PI / 2;
      weight.position.x = wx;
      db.add(weight);
    }
    db.position.set(x, y, z);
    db.rotation.y = Math.PI / 2;
    rack.add(db);
  };

  for (let i = 0; i < 4; i++) {
    const dx = -0.78 + i * 0.52;
    makeDumbbell(1.15 - i * 0.08, dx, 0.58, 0.06, 0x10b981);
    makeDumbbell(0.95 - i * 0.06, dx, 1.07, -0.06, 0x334155);
  }
  group.add(rack);

  // ===== STATION 3: BENCH & BARBELL (Acceleration) at x = 2.85, z = -1.6 =====
  const benchStation = new THREE.Group();
  benchStation.position.set(2.85, 0, -1.6);
  benchStation.rotation.y = -0.35;

  const benchPad = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.12, 1.65), redPadMat);
  benchPad.position.set(0, 0.48, 0.15);
  benchStation.add(benchPad);

  const benchSpine = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 1.3), steelMat);
  benchSpine.position.set(0, 0.21, 0.15);
  benchStation.add(benchSpine);

  for (const sx of [-0.62, 0.62]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.38, 0.14), steelMat);
    post.position.set(sx, 0.69, -0.58);
    benchStation.add(post);
  }

  // Loaded barbell across uprights
  const barbell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 2.05, 10),
    chromeMat
  );
  barbell.rotation.z = Math.PI / 2;
  barbell.position.set(0, 1.18, -0.58);
  benchStation.add(barbell);

  for (const side of [-1, 1] as const) {
    const bigPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.09, 14),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.48, metalness: 0.2 })
    );
    bigPlate.rotation.z = Math.PI / 2;
    bigPlate.position.set(side * 0.84, 1.18, -0.58);
    benchStation.add(bigPlate);

    const outerPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.21, 0.07, 14),
      steelMat
    );
    outerPlate.rotation.z = Math.PI / 2;
    outerPlate.position.set(side * 0.94, 1.18, -0.58);
    benchStation.add(outerPlate);
  }
  group.add(benchStation);

  // ===== STATION 4: PUMP / DRILL MAT (Bonus Coins Mini-Game) at x = 2.05, z = 1.25 =====
  const drillStation = new THREE.Group();
  drillStation.position.set(2.05, 0, 1.25);

  const drillMat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.05, 1.5), greenMatMaterial);
  drillMat.position.set(0, 0.025, 0);
  drillStation.add(drillMat);

  // Plyo box beside the mat
  const plyo = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.52, 0.62), woodMat);
  plyo.position.set(0.62, 0.28, -0.35);
  drillStation.add(plyo);

  const plyoTrim = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.64), darkPadMat);
  plyoTrim.position.set(0.62, 0.52, -0.35);
  drillStation.add(plyoTrim);

  // Kettlebell resting at corner of mat
  const kbBell = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), steelMat);
  kbBell.position.set(-0.62, 0.16, -0.38);
  drillStation.add(kbBell);
  const kbHandle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 8, 16), steelMat);
  kbHandle.position.set(-0.62, 0.31, -0.38);
  drillStation.add(kbHandle);

  group.add(drillStation);

  // Station selection rings & metadata
  const createFloorRing = (x: number, z: number, radius: number, color: number) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.1, radius, 36),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.02, z);
    group.add(ring);
    return ring;
  };

  const rings: Record<GymStationId, THREE.Mesh> = {
    speed: createFloorRing(-2.45, -1.75, 1.48, 0x22d3ee),
    stamina: createFloorRing(0.15, -2.4, 1.55, 0x10b981),
    acceleration: createFloorRing(2.85, -1.55, 1.45, 0xf97316),
    drill: createFloorRing(2.05, 1.25, 1.32, 0x4ade80),
  };

  // Generous invisible touch hitboxes for reliable Android Chrome tap raycasting
  hitTargets.push(
    makeHitbox('speed', 1.8, 2.0, 2.5, -2.45, 1.0, -1.75),
    makeHitbox('stamina', 2.6, 1.9, 1.4, 0.15, 0.95, -2.45),
    makeHitbox('acceleration', 2.3, 2.0, 2.1, 2.85, 1.0, -1.55),
    makeHitbox('drill', 2.2, 1.3, 1.8, 2.05, 0.65, 1.25)
  );
  for (const hb of hitTargets) {
    group.add(hb);
  }

  const stations: Record<GymStationId, GymStationSpec> = {
    speed: {
      id: 'speed',
      label: 'Treadmill',
      shortTag: 'Speed',
      accentHex: '#22d3ee',
      accentColor: 0x22d3ee,
      runnerPos: new THREE.Vector3(-2.45, 0.23, -1.55),
      runnerRotY: Math.PI,
      camPos: new THREE.Vector3(-3.3, 2.35, 1.9),
      camLook: new THREE.Vector3(-1.85, 0.95, -1.65),
      anchorPos: new THREE.Vector3(-2.45, 1.95, -1.75),
    },
    stamina: {
      id: 'stamina',
      label: 'Rak Beban',
      shortTag: 'Stamina',
      accentHex: '#10b981',
      accentColor: 0x10b981,
      runnerPos: new THREE.Vector3(0.15, 0, -1.25),
      runnerRotY: Math.PI,
      camPos: new THREE.Vector3(-0.9, 2.1, 2.05),
      camLook: new THREE.Vector3(0.55, 0.9, -2.15),
      anchorPos: new THREE.Vector3(0.15, 1.75, -2.45),
    },
    acceleration: {
      id: 'acceleration',
      label: 'Bench',
      shortTag: 'Accel',
      accentHex: '#f97316',
      accentColor: 0xf97316,
      runnerPos: new THREE.Vector3(1.85, 0, -0.7),
      runnerRotY: Math.PI + 0.35,
      camPos: new THREE.Vector3(0.65, 2.2, 2.35),
      camLook: new THREE.Vector3(2.65, 0.9, -1.45),
      anchorPos: new THREE.Vector3(2.85, 1.85, -1.55),
    },
    drill: {
      id: 'drill',
      label: 'Matras Pump',
      shortTag: 'Drill Koin',
      accentHex: '#4ade80',
      accentColor: 0x4ade80,
      runnerPos: new THREE.Vector3(1.82, 0.05, 1.32),
      runnerRotY: Math.PI - 0.38,
      camPos: new THREE.Vector3(-0.85, 2.15, 3.85),
      camLook: new THREE.Vector3(2.15, 0.85, 1.15),
      anchorPos: new THREE.Vector3(2.05, 1.35, 1.25),
    },
  };

  return {
    group,
    hitTargets,
    stations,
    rings,
    treadmillBeltTex: beltTex,
    dispose: () => {
      floorTex.dispose();
      beltTex.dispose();
      posterSpeed.dispose();
      posterPower.dispose();
    },
  };
}

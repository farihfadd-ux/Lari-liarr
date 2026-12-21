import * as THREE from 'three';

function createPosterTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, '#1e2548');
  grad.addColorStop(0.55, '#4b365f');
  grad.addColorStop(1, '#e88b4a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Distant dusk sun/horizon glow
  ctx.fillStyle = 'rgba(255, 224, 150, 0.72)';
  ctx.beginPath();
  ctx.arc(178, 114, 24, 0, Math.PI * 2);
  ctx.fill();

  // Minimal city skyline silhouette
  ctx.fillStyle = '#1b1d30';
  const buildings = [
    [0, 96, 32, 64],
    [30, 74, 26, 86],
    [54, 102, 22, 58],
    [74, 62, 30, 98],
    [102, 86, 26, 74],
    [126, 98, 34, 62],
    [158, 80, 22, 80],
    [178, 92, 36, 68],
    [212, 68, 44, 92],
  ];
  for (const [x, y, w, h] of buildings) {
    ctx.fillRect(x, y, w, h);
  }

  // Subtle warm window dots
  ctx.fillStyle = 'rgba(255, 214, 128, 0.65)';
  for (let i = 0; i < 18; i++) {
    const wx = 12 + ((i * 37) % 230);
    const wy = 84 + ((i * 23) % 58);
    ctx.fillRect(wx, wy, 4, 4);
  }

  // Window frame crossbars
  ctx.strokeStyle = '#191d2e';
  ctx.lineWidth = 6;
  ctx.strokeRect(0, 0, canvas.width, canvas.height);
  ctx.beginPath();
  ctx.moveTo(canvas.width / 2, 0);
  ctx.lineTo(canvas.width / 2, canvas.height);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface HubRoomBundle {
  group: THREE.Group;
  podiumRing: THREE.Mesh;
  podiumTopY: number;
  dispose: () => void;
}

/**
 * Builds a clean, lightweight stylized locker-room / training studio hub
 * for the Home screen so the race track is completely hidden in Beranda.
 */
export function buildHubRoom(): HubRoomBundle {
  const group = new THREE.Group();
  const posterTex = createPosterTexture();

  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x202436,
    roughness: 0.9,
    metalness: 0.08,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x282d44,
    roughness: 0.92,
    metalness: 0.04,
  });
  const sideWallMat = new THREE.MeshStandardMaterial({
    color: 0x22263b,
    roughness: 0.94,
    metalness: 0.04,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x6b4730,
    roughness: 0.78,
    metalness: 0.04,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1a1e2e,
    roughness: 0.55,
    metalness: 0.45,
  });
  const lockerMat = new THREE.MeshStandardMaterial({
    color: 0x364462,
    roughness: 0.62,
    metalness: 0.25,
  });
  const podiumMat = new THREE.MeshStandardMaterial({
    color: 0x2b3248,
    roughness: 0.55,
    metalness: 0.22,
  });
  const podiumTrimMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.82,
  });
  const warmLightBarMat = new THREE.MeshBasicMaterial({
    color: 0xffd084,
  });
  const shoeWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xede7d9,
    roughness: 0.65,
  });
  const shoeAccentMat = new THREE.MeshStandardMaterial({
    color: 0xe04236,
    roughness: 0.55,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf5b942,
    roughness: 0.3,
    metalness: 0.75,
  });

  // Studio floor
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 18), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 0);
  group.add(floor);

  // Subtle floor inlaid circle around podium
  const floorRing = new THREE.Mesh(
    new THREE.RingGeometry(1.95, 2.04, 40),
    new THREE.MeshBasicMaterial({
      color: 0x526085,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  floorRing.rotation.x = -Math.PI / 2;
  floorRing.position.set(0, 0.008, 0);
  group.add(floorRing);

  // Center raised runner podium
  const podiumTopY = 0.16;
  const podium = new THREE.Mesh(
    new THREE.CylinderGeometry(1.22, 1.38, podiumTopY, 32),
    podiumMat
  );
  podium.position.set(0, podiumTopY / 2, 0);
  group.add(podium);

  const podiumRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.24, 0.028, 8, 40),
    podiumTrimMat
  );
  podiumRing.rotation.x = Math.PI / 2;
  podiumRing.position.set(0, podiumTopY + 0.005, 0);
  group.add(podiumRing);

  // Back wall + subtle angled wing walls so wide landscape view stays enclosed
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(16, 6.2, 0.3), wallMat);
  backWall.position.set(0, 3.1, -4.4);
  group.add(backWall);

  const baseboard = new THREE.Mesh(new THREE.BoxGeometry(16, 0.24, 0.38), darkMetalMat);
  baseboard.position.set(0, 0.12, -4.34);
  group.add(baseboard);

  for (const side of [-1, 1] as const) {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6.2, 10), sideWallMat);
    sideWall.position.set(side * 7.8, 3.1, 0.4);
    group.add(sideWall);
  }

  // Warm wooden vertical slat feature behind the runner podium
  for (let i = -5; i <= 5; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.6, 0.08), woodMat);
    slat.position.set(i * 0.28, 2.0, -4.2);
    group.add(slat);
  }
  const slatFrameTop = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.08, 0.14),
    warmLightBarMat
  );
  slatFrameTop.position.set(0, 3.84, -4.17);
  group.add(slatFrameTop);

  // Stylized Jakarta dusk city window on the right back wall
  const windowFrame = new THREE.Mesh(
    new THREE.BoxGeometry(2.65, 1.7, 0.12),
    darkMetalMat
  );
  windowFrame.position.set(3.45, 2.45, -4.22);
  group.add(windowFrame);

  const windowGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(2.45, 1.5),
    new THREE.MeshBasicMaterial({ map: posterTex })
  );
  windowGlass.position.set(3.45, 2.45, -4.14);
  group.add(windowGlass);

  // Soft ceiling warm light bar
  const ceilBar = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.07, 0.22),
    warmLightBarMat
  );
  ceilBar.position.set(0, 4.35, -0.6);
  group.add(ceilBar);

  // Left-side athlete locker bank
  for (let i = 0; i < 2; i++) {
    const lx = -3.85 + i * 0.88;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.82, 2.55, 0.65), lockerMat);
    body.position.set(lx, 1.275, -3.9);
    group.add(body);

    const doorTrim = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.06), darkMetalMat);
    doorTrim.position.set(lx + 0.24, 1.38, -3.55);
    group.add(doorTrim);

    for (let v = 0; v < 3; v++) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.03), darkMetalMat);
      vent.position.set(lx, 2.18 - v * 0.1, -3.56);
      group.add(vent);
    }
  }

  // Right-side wooden training bench + dumbbells
  const benchTop = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 0.56), woodMat);
  benchTop.position.set(3.25, 0.48, -2.55);
  group.add(benchTop);
  for (const bx of [-0.72, 0.72]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.46, 0.44), darkMetalMat);
    leg.position.set(3.25 + bx, 0.23, -2.55);
    group.add(leg);
  }

  // Compact dumbbell pair resting beside the bench
  for (let d = 0; d < 2; d++) {
    const db = new THREE.Group();
    const bar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.36, 8),
      darkMetalMat
    );
    bar.rotation.z = Math.PI / 2;
    db.add(bar);
    for (const wx of [-0.14, 0.14]) {
      const plate = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.085, 0.06, 10),
        darkMetalMat
      );
      plate.rotation.z = Math.PI / 2;
      plate.position.x = wx;
      db.add(plate);
    }
    db.position.set(2.35 + d * 0.44, 0.085, -1.95 + d * 0.18);
    db.rotation.y = 0.35 - d * 0.5;
    group.add(db);
  }

  // Left-wall shelf with spare running shoe & small trophy cup
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.07, 0.36), woodMat);
  shelf.position.set(-2.35, 1.55, -4.08);
  group.add(shelf);

  // Stylized miniature sneaker
  const shoeBase = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.14), shoeWhiteMat);
  shoeBase.position.set(-2.65, 1.62, -4.06);
  group.add(shoeBase);
  const shoeTop = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.12), shoeAccentMat);
  shoeTop.position.set(-2.7, 1.7, -4.06);
  group.add(shoeTop);

  // Small gold trophy cup
  const trophyBase = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.16), darkMetalMat);
  trophyBase.position.set(-2.0, 1.62, -4.06);
  group.add(trophyBase);
  const trophyCup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.06, 0.22, 12),
    goldMat
  );
  trophyCup.position.set(-2.0, 1.77, -4.06);
  group.add(trophyCup);

  return {
    group,
    podiumRing,
    podiumTopY,
    dispose: () => {
      posterTex.dispose();
    },
  };
}

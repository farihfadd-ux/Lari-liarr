import * as THREE from 'three';
import { AURA_DEFS, type AuraId } from './progression';

export interface ShopPedestalSpec {
  id: AuraId;
  name: string;
  cost: number;
  hex: string;
  colorNum: number;
  secondaryColorNum: number;
  pedestalPos: THREE.Vector3;
  anchorPos: THREE.Vector3;
  ring: THREE.Mesh;
  halo: THREE.Mesh;
  orb: THREE.Mesh;
  floorGlow: THREE.Mesh;
}

export interface ShopRoomBundle {
  group: THREE.Group;
  hitTargets: THREE.Mesh[];
  pedestals: Record<AuraId, ShopPedestalSpec>;
  displayIds: AuraId[];
  fittingRing: THREE.Mesh;
  fittingPos: THREE.Vector3;
  dispose: () => void;
}

function createShopTileTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#242238';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle boutique terrazzo/tile checkerboard
  ctx.fillStyle = '#2c2944';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillRect(128, 128, 128, 128);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 126, 126);
  ctx.strokeRect(129, 1, 126, 126);
  ctx.strokeRect(1, 129, 126, 126);
  ctx.strokeRect(129, 129, 126, 126);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createShopSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#18192c';
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = '#fbbf24';
  ctx.font = '800 44px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TOKO AURA', 256, 66);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('PILIH & PREVIEW SKIN LARI', 256, 100);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeHitbox(
  auraId: AuraId,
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
  mesh.userData.shopAura = auraId;
  return mesh;
}

/**
 * Builds a stylized 3D Aura Boutique interior with a curved semi-circle of
 * glowing aura pedestals (including Fajar Emas) surrounding the player's
 * center fitting spot for live skin previews.
 */
export function buildShopRoom(): ShopRoomBundle {
  const group = new THREE.Group();
  const hitTargets: THREE.Mesh[] = [];
  const floorTex = createShopTileTexture();
  const signTex = createShopSignTexture();

  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.72,
    metalness: 0.16,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x26243d,
    roughness: 0.88,
    metalness: 0.06,
  });
  const trimWallMat = new THREE.MeshStandardMaterial({
    color: 0x1e1d32,
    roughness: 0.84,
    metalness: 0.12,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x694530,
    roughness: 0.74,
    metalness: 0.05,
  });
  const pedBodyMat = new THREE.MeshStandardMaterial({
    color: 0x31304d,
    roughness: 0.48,
    metalness: 0.32,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1a1a2b,
    roughness: 0.45,
    metalness: 0.55,
  });
  const warmLightMat = new THREE.MeshBasicMaterial({ color: 0xffe09e });

  // Interior Floor
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 12), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 0.2);
  group.add(floor);

  // Back boutique wall + angled side display wings
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(15, 5.4, 0.28), wallMat);
  backWall.position.set(0, 2.7, -4.1);
  group.add(backWall);

  for (const side of [-1, 1] as const) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 5.4, 11), trimWallMat);
    wing.position.set(side * 6.9, 2.7, 0.4);
    group.add(wing);

    // Decorative wooden display shelf on wing walls with miniature shoe boxes
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 3.2), woodMat);
    shelf.position.set(side * 6.55, 1.55, -1.6);
    group.add(shelf);

    for (let b = 0; b < 3; b++) {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.22, 0.42),
        new THREE.MeshStandardMaterial({
          color: b === 0 ? 0xf59e0b : b === 1 ? 0xe04236 : 0x3b82f6,
          roughness: 0.6,
        })
      );
      box.position.set(side * 6.52, 1.7, -2.5 + b * 0.9);
      group.add(box);
    }
  }

  // Baseboard + warm cove strip along back wall
  const baseboard = new THREE.Mesh(new THREE.BoxGeometry(15, 0.22, 0.34), darkMetalMat);
  baseboard.position.set(0, 0.11, -4.05);
  group.add(baseboard);

  const wallStrip = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.07, 0.12), warmLightMat);
  wallStrip.position.set(0, 3.85, -3.9);
  group.add(wallStrip);

  // Back wall wooden vertical slat backdrop behind signage
  for (let i = -8; i <= 8; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.1, 0.08), woodMat);
    slat.position.set(i * 0.48, 2.05, -3.92);
    group.add(slat);
  }

  // Illuminated "TOKO AURA" interior sign
  const signBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 0.9),
    new THREE.MeshBasicMaterial({ map: signTex })
  );
  signBoard.position.set(0, 3.18, -3.82);
  group.add(signBoard);

  // Ceiling warm track lights
  for (const lx of [-2.6, 0, 2.6]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.07, 0.16), warmLightMat);
    bar.position.set(lx, 4.35, -1.5);
    group.add(bar);
  }

  // Center-front player fitting circle where live aura preview shines
  const fittingPos = new THREE.Vector3(0, 0.12, 1.05);
  const fittingBase = new THREE.Mesh(
    new THREE.CylinderGeometry(1.06, 1.2, 0.12, 32),
    pedBodyMat
  );
  fittingBase.position.set(0, 0.06, fittingPos.z);
  group.add(fittingBase);

  const fittingRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.08, 0.032, 8, 36),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
  );
  fittingRing.rotation.x = Math.PI / 2;
  fittingRing.position.set(0, 0.125, fittingPos.z);
  group.add(fittingRing);

  // Display arc of the 5 glowing unlockable Aura pedestals (+ Polos handled cleanly in top toggle)
  const displayIds: AuraId[] = [
    'fajar_emas',
    'neon_cyan',
    'solar_flare',
    'shadow_void',
    'jade_pulse',
  ];

  // Semi-circle coordinates framing the runner on the center fitting pad cleanly in landscape
  const arcPositions: [number, number][] = [
    [-4.1, -1.2], // Fajar Emas (left front-mid)
    [-2.15, -2.35], // Neon Cyan (left back)
    [0, -2.75], // Solar Flare (center back)
    [2.15, -2.35], // Shadow Void (right back)
    [4.1, -1.2], // Jade Pulse (right front-mid)
  ];

  const pedestals = {} as Record<AuraId, ShopPedestalSpec>;

  // Add Polos fallback entry (never hit-tested as pedestal, triggered via top Polos toggle)
  const noneDef = AURA_DEFS[0];
  pedestals.none = {
    id: 'none',
    name: noneDef.name,
    cost: 0,
    hex: noneDef.hex,
    colorNum: noneDef.colorNum,
    secondaryColorNum: noneDef.secondaryColorNum,
    pedestalPos: fittingPos.clone(),
    anchorPos: new THREE.Vector3(0, 2.0, fittingPos.z),
    ring: fittingRing,
    halo: fittingRing,
    orb: fittingBase,
    floorGlow: fittingBase,
  };

  displayIds.forEach((id, idx) => {
    const def = AURA_DEFS.find((a) => a.id === id) ?? AURA_DEFS[0];
    const [px, pz] = arcPositions[idx];
    const isVoid = id === 'shadow_void';
    const blending = isVoid ? THREE.NormalBlending : THREE.AdditiveBlending;

    const pedGroup = new THREE.Group();
    pedGroup.position.set(px, 0, pz);

    // Pedestal cylinder + bevel top cap
    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48, 0.58, 0.88, 20),
      pedBodyMat
    );
    col.position.y = 0.44;
    pedGroup.add(col);

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.52, 0.08, 20),
      darkMetalMat
    );
    cap.position.y = 0.9;
    pedGroup.add(cap);

    // Glowing collar ring around pedestal top
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.032, 8, 28),
      new THREE.MeshBasicMaterial({
        color: def.colorNum,
        transparent: true,
        opacity: 0.9,
      })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.94;
    pedGroup.add(ring);

    // Subtle colored floor spotlight circle beneath pedestal
    const floorGlow = new THREE.Mesh(
      new THREE.RingGeometry(0.58, 0.88, 28),
      new THREE.MeshBasicMaterial({
        color: def.colorNum,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        blending,
        depthWrite: false,
      })
    );
    floorGlow.rotation.x = -Math.PI / 2;
    floorGlow.position.y = 0.018;
    pedGroup.add(floorGlow);

    // Floating Aura Display Crystal / Orb with orbiting skin-colored halo (mannequin display feel!)
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 1),
      new THREE.MeshStandardMaterial({
        color: def.colorNum,
        emissive: def.colorNum,
        emissiveIntensity: isVoid ? 0.45 : 0.72,
        roughness: 0.22,
        metalness: 0.35,
      })
    );
    orb.position.y = 1.48;
    pedGroup.add(orb);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.028, 8, 28),
      new THREE.MeshBasicMaterial({
        color: def.secondaryColorNum,
        transparent: true,
        opacity: 0.86,
        blending,
        depthWrite: false,
      })
    );
    halo.position.y = 1.48;
    halo.rotation.x = isVoid ? 0.9 : Math.PI / 2.2;
    pedGroup.add(halo);

    group.add(pedGroup);

    const hb = makeHitbox(id, 1.45, 2.35, 1.45, px, 1.18, pz);
    hitTargets.push(hb);
    group.add(hb);

    pedestals[id] = {
      id,
      name: def.name,
      cost: def.cost,
      hex: def.hex,
      colorNum: def.colorNum,
      secondaryColorNum: def.secondaryColorNum,
      pedestalPos: new THREE.Vector3(px, 0, pz),
      anchorPos: new THREE.Vector3(px, 2.08, pz),
      ring,
      halo,
      orb,
      floorGlow,
    };
  });

  return {
    group,
    hitTargets,
    pedestals,
    displayIds,
    fittingRing,
    fittingPos,
    dispose: () => {
      floorTex.dispose();
      signTex.dispose();
    },
  };
}

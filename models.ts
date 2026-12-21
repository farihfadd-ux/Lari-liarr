import * as THREE from 'three';
import type { StreetTexturePack } from './textures';
import { ROAD_WIDTH } from './types';

export interface RunnerRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  shadow: THREE.Mesh;
  baton: THREE.Mesh;
  materials: THREE.MeshStandardMaterial[];
}

export function setRunnerJerseyColors(
  rig: RunnerRig,
  jacketHex: number,
  stripeHex: number
): void {
  rig.materials[0]?.color.setHex(jacketHex);
  rig.materials[1]?.color.setHex(stripeHex);
}

export interface RunnerPalette {
  jacket: number;
  stripe: number;
  pants: number;
  shoe: number;
  skin: number;
  hair: number;
  cap?: number;
  headband?: number;
  pack?: number;
}

export function createContactShadowMesh(
  tex: THREE.CanvasTexture,
  width: number,
  depth: number,
  opacity = 0.76
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width, depth);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.025;
  mesh.renderOrder = 2;
  return mesh;
}

export function buildRunnerModel(
  palette: RunnerPalette,
  textures: Pick<StreetTexturePack, 'contactShadow'>
): RunnerRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.92;
  root.add(body);

  const jacketMat = new THREE.MeshStandardMaterial({
    color: palette.jacket,
    roughness: 0.72,
    metalness: 0.04,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: palette.stripe,
    roughness: 0.45,
    metalness: 0.08,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: palette.pants,
    roughness: 0.85,
    metalness: 0.0,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: palette.shoe,
    roughness: 0.52,
    metalness: 0.04,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: palette.skin,
    roughness: 0.68,
    metalness: 0.0,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: palette.hair,
    roughness: 0.88,
    metalness: 0.02,
  });
  const materials = [jacketMat, stripeMat, pantsMat, shoeMat, skinMat, hairMat];

  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.24), pantsMat);
  hips.position.y = 0.04;
  body.add(hips);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.54, 0.28), jacketMat);
  torso.position.y = 0.36;
  body.add(torso);

  const backStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.49, 0.07, 0.295),
    stripeMat
  );
  backStripe.position.y = 0.42;
  body.add(backStripe);

  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.14, 0.08, 8),
    stripeMat
  );
  collar.position.y = 0.64;
  body.add(collar);

  if (palette.pack !== undefined) {
    const packMat = new THREE.MeshStandardMaterial({
      color: palette.pack,
      roughness: 0.82,
      metalness: 0.05,
    });
    materials.push(packMat);
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.14), packMat);
    pack.position.set(0, 0.36, 0.19);
    body.add(pack);
    const packClip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.04), stripeMat);
    packClip.position.set(0, 0.45, 0.265);
    body.add(packClip);
  }

  const head = new THREE.Group();
  head.position.y = 0.72;
  body.add(head);

  const cranium = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.32, 0.3), skinMat);
  cranium.position.y = 0.16;
  head.add(cranium);

  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.14, 0.32), hairMat);
  hair.position.set(0, 0.28, 0.01);
  head.add(hair);

  // Stylized front-facing eyes (visible in the Beranda room hub)
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1a1c26 });
  for (const side of [-1, 1] as const) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.058, 0.02), eyeMat);
    eye.position.set(side * 0.068, 0.155, -0.154);
    head.add(eye);
  }

  if (palette.cap !== undefined) {
    const capMat = new THREE.MeshStandardMaterial({
      color: palette.cap,
      roughness: 0.78,
      metalness: 0.04,
    });
    materials.push(capMat);
    const capCrown = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.13, 0.33), capMat);
    capCrown.position.set(0, 0.31, 0);
    head.add(capCrown);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.04, 0.18), capMat);
    brim.position.set(0, 0.27, 0.22);
    head.add(brim);
  }

  if (palette.headband !== undefined) {
    const bandMat = new THREE.MeshStandardMaterial({
      color: palette.headband,
      roughness: 0.65,
      metalness: 0.02,
    });
    materials.push(bandMat);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.33), bandMat);
    band.position.set(0, 0.25, 0);
    head.add(band);
    const knot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.18), bandMat);
    knot.position.set(0, 0.21, 0.22);
    knot.rotation.x = 0.4;
    head.add(knot);
  }

  const makeArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.31, 0.56, 0);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.14), jacketMat);
    upper.position.y = -0.14;
    pivot.add(upper);
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 0.12), skinMat);
    forearm.position.set(0, -0.34, -0.04);
    forearm.rotation.x = -0.38;
    pivot.add(forearm);
    const wrist = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.05, 0.135), stripeMat);
    wrist.position.set(0, -0.25, 0);
    pivot.add(wrist);
    body.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Relay baton (tongkat estafet) hidden unless Relay mode is active
  const batonMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.45,
    roughness: 0.3,
    metalness: 0.35,
  });
  const baton = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.036, 0.42, 8),
    batonMat
  );
  baton.rotation.x = Math.PI / 2;
  baton.position.set(0, -0.29, -0.14);
  baton.visible = false;
  rightArm.add(baton);

  const makeLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.13, 0.02, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.44, 0.18), pantsMat);
    thigh.position.y = -0.22;
    pivot.add(thigh);
    const calf = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.38, 0.15), pantsMat);
    calf.position.set(0, -0.58, 0.02);
    pivot.add(calf);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.31), shoeMat);
    shoe.position.set(0, -0.82, -0.05);
    pivot.add(shoe);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.04, 0.32), stripeMat);
    sole.position.set(0, -0.87, -0.05);
    pivot.add(sole);
    body.add(pivot);
    return pivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  const shadow = createContactShadowMesh(textures.contactShadow, 1.08, 0.9, 0.8);
  root.add(shadow);

  return {
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    shadow,
    baton,
    materials,
  };
}

export function buildFinishGate(textures: StreetTexturePack): THREE.Group {
  const group = new THREE.Group();

  const trussMat = new THREE.MeshStandardMaterial({
    color: 0x3b4252,
    roughness: 0.48,
    metalness: 0.65,
  });
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0xc83c32,
    roughness: 0.58,
    metalness: 0.1,
  });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xffdf9e,
    emissive: 0xffb340,
    emissiveIntensity: 2.0,
    roughness: 0.18,
  });
  const bannerMat = new THREE.MeshStandardMaterial({
    map: textures.finishBanner,
    roughness: 0.45,
    metalness: 0.05,
  });

  // Left & right gantry pillars positioned just outside the curbs
  const pillarX = ROAD_WIDTH / 2 + 0.72;
  for (const sx of [-pillarX, pillarX]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.6, 0.75), baseMat);
    base.position.set(sx, 0.3, 0);
    group.add(base);

    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.32, 6.2, 0.32), trussMat);
    pole.position.set(sx, 3.4, 0);
    group.add(pole);

    const topLamp = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.46), lampMat);
    topLamp.position.set(sx, 6.55, 0);
    group.add(topLamp);
  }

  // Overhead banner gantry
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(ROAD_WIDTH + 1.15, 2.0, 0.24),
    bannerMat
  );
  board.position.set(0, 5.25, 0);
  group.add(board);

  // Subtle top steel bar
  const topBar = new THREE.Mesh(
    new THREE.BoxGeometry(ROAD_WIDTH + 1.9, 0.22, 0.34),
    trussMat
  );
  topBar.position.set(0, 6.32, 0);
  group.add(topBar);

  // Checkered finish strip painted directly across all 3 lanes
  const whiteMat = new THREE.MeshBasicMaterial({
    color: 0xf6f2e9,
    transparent: true,
    opacity: 0.96,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const darkMat = new THREE.MeshBasicMaterial({
    color: 0x181c28,
    transparent: true,
    opacity: 0.94,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const cols = 16;
  const cellW = (ROAD_WIDTH - 0.5) / cols;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < cols; c++) {
      const sq = new THREE.Mesh(
        new THREE.PlaneGeometry(cellW, 0.65),
        (r + c) % 2 === 0 ? whiteMat : darkMat
      );
      sq.rotation.x = -Math.PI / 2;
      sq.position.set(
        -(ROAD_WIDTH - 0.5) / 2 + cellW * (c + 0.5),
        0.028,
        (r - 0.5) * 0.65
      );
      group.add(sq);
    }
  }

  // Warm golden light spill beneath the finish arch
  const spill = new THREE.Mesh(
    new THREE.PlaneGeometry(ROAD_WIDTH + 1.6, 8.2),
    new THREE.MeshBasicMaterial({
      map: textures.sodiumPool,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    })
  );
  spill.rotation.x = -Math.PI / 2;
  spill.position.set(0, 0.032, 0);
  group.add(spill);

  return group;
}

export function buildDistanceMarkerStrip(tex: THREE.CanvasTexture): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH - 1.0, 2.2), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.024;
  mesh.renderOrder = 1;
  return mesh;
}

export function buildWarungTenda(
  side: -1 | 1,
  variant: number,
  textures: StreetTexturePack
): THREE.Group {
  const group = new THREE.Group();

  const tarpColors = [0xe05d22, 0x2068a8, 0x2c7d55, 0xc94132];
  const tarpMat = new THREE.MeshStandardMaterial({
    color: tarpColors[variant % tarpColors.length],
    roughness: 0.68,
    metalness: 0.04,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x7c5030,
    roughness: 0.88,
  });
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0xb78b56,
    roughness: 0.82,
  });
  const bannerMat = new THREE.MeshStandardMaterial({
    map: textures.warungBanners[variant % textures.warungBanners.length],
    roughness: 0.6,
  });
  const warmGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a1,
    emissive: 0xffb347,
    emissiveIntensity: 1.5,
    roughness: 0.3,
  });
  const stoolMat = new THREE.MeshStandardMaterial({
    color: variant % 2 === 0 ? 0xc63c32 : 0x2b6eb5,
    roughness: 0.52,
  });

  for (const px of [-1.25, 1.25]) {
    for (const pz of [-2.1, 2.1]) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.06, 2.75, 6),
        poleMat
      );
      pole.position.set(px, 1.375, pz);
      group.add(pole);
    }
  }

  const roof = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.14, 4.75), tarpMat);
  roof.position.set(0, 2.86, 0);
  roof.rotation.z = side === -1 ? -0.14 : 0.14;
  group.add(roof);

  const banner = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, 4.35), bannerMat);
  banner.position.set(side === -1 ? 1.26 : -1.26, 1.98, 0);
  group.add(banner);

  const counter = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 3.6), woodMat);
  counter.position.set(side === -1 ? 0.25 : -0.25, 0.425, 0);
  group.add(counter);

  for (const sz of [-1.2, 0, 1.2]) {
    const stool = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.46, 0.4), stoolMat);
    stool.position.set(side === -1 ? 0.96 : -0.96, 0.23, sz);
    group.add(stool);
  }

  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), warmGlowMat);
  bulb.position.set(0, 2.35, 0);
  group.add(bulb);

  const spill = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 6.2),
    new THREE.MeshBasicMaterial({
      map: textures.sodiumPool,
      transparent: true,
      depthWrite: false,
      opacity: 0.48,
    })
  );
  spill.rotation.x = -Math.PI / 2;
  spill.position.set(side === -1 ? 0.8 : -0.8, 0.03, 0);
  group.add(spill);

  return group;
}

export function buildRukoBuilding(
  side: -1 | 1,
  seed: number,
  textures: StreetTexturePack
): THREE.Group {
  const group = new THREE.Group();

  const wallPalette = [0xd8cfc2, 0xc7c2ba, 0xd4bea8, 0xbec6ce, 0xc8ccb8];
  const trimPalette = [0x6e5f52, 0x4f5a68, 0x7b5642, 0x4d6261];
  const wallMat = new THREE.MeshStandardMaterial({
    color: wallPalette[seed % wallPalette.length],
    roughness: 0.88,
    metalness: 0.02,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimPalette[seed % trimPalette.length],
    roughness: 0.8,
  });
  const shutterMat = new THREE.MeshStandardMaterial({
    map: textures.shutterPalette[seed % textures.shutterPalette.length],
    roughness: 0.52,
    metalness: 0.48,
  });
  const winLitMat = new THREE.MeshStandardMaterial({
    color: 0xffd584,
    emissive: 0xffad48,
    emissiveIntensity: 0.68,
    roughness: 0.3,
  });
  const winDarkMat = new THREE.MeshStandardMaterial({
    color: 0x263147,
    roughness: 0.25,
    metalness: 0.5,
  });

  const width = 6.2;
  const depth = 6.4;
  const floors = seed % 3 === 0 ? 3 : 2;
  const height = floors * 3.6 + 0.6;

  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), wallMat);
  body.position.y = height / 2;
  group.add(body);

  const parapet = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.25, 0.38, depth + 0.25),
    trimMat
  );
  parapet.position.y = height + 0.14;
  group.add(parapet);

  const roadFaceX = side === -1 ? width / 2 + 0.04 : -(width / 2 + 0.04);
  const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.75, 4.6), shutterMat);
  shutter.position.set(roadFaceX, 1.38, 0);
  group.add(shutter);

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.26, depth - 0.15), trimMat);
  canopy.position.set(side === -1 ? width / 2 + 0.48 : -(width / 2 + 0.48), 3.15, 0);
  group.add(canopy);

  for (let f = 1; f < floors; f++) {
    const wy = 1.8 + f * 3.45;
    for (const wz of [-1.6, 1.6]) {
      const lit = (seed + f + (wz > 0 ? 1 : 0)) % 3 !== 0;
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 1.35, 1.5),
        lit ? winLitMat : winDarkMat
      );
      win.position.set(roadFaceX, wy, wz);
      group.add(win);
    }
  }

  if (seed % 2 === 0) {
    const tankColor = seed % 4 === 0 ? 0xd96b20 : 0x1e5f9c;
    const tankMat = new THREE.MeshStandardMaterial({
      color: tankColor,
      roughness: 0.45,
      metalness: 0.08,
    });
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.78, 1.35, 10),
      tankMat
    );
    tank.position.set(0, height + 0.92, -1.2);
    group.add(tank);
  }

  return group;
}

export function buildStreetlightPole(
  side: -1 | 1,
  textures: StreetTexturePack
): THREE.Group {
  const group = new THREE.Group();

  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x5c636e,
    roughness: 0.58,
    metalness: 0.55,
  });
  const hoodMat = new THREE.MeshStandardMaterial({
    color: 0x3b4048,
    roughness: 0.5,
    metalness: 0.65,
  });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffdf9e,
    emissive: 0xffab40,
    emissiveIntensity: 2.0,
    roughness: 0.15,
  });

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.24, 0.55, 8),
    poleMat
  );
  base.position.y = 0.275;
  group.add(base);

  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.13, 6.8, 8),
    poleMat
  );
  mast.position.y = 3.4;
  group.add(mast);

  const armDir = side === -1 ? 1 : -1;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.12, 0.12), poleMat);
  arm.position.set(armDir * 1.2, 6.72, 0);
  arm.rotation.z = armDir * 0.14;
  group.add(arm);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.18, 0.38), hoodMat);
  hood.position.set(armDir * 2.42, 6.82, 0);
  group.add(hood);

  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 0.28), bulbMat);
  bulb.position.set(armDir * 2.42, 6.7, 0);
  group.add(bulb);

  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(8.2, 8.8),
    new THREE.MeshBasicMaterial({
      map: textures.sodiumPool,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    })
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(armDir * 2.9, 0.032, 0);
  pool.renderOrder = 1;
  group.add(pool);

  return group;
}

export function buildUtilityPole(): THREE.Group {
  const group = new THREE.Group();

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x6b6d72,
    roughness: 0.9,
    metalness: 0.05,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x3b4048,
    roughness: 0.6,
    metalness: 0.6,
  });
  const insulatorMat = new THREE.MeshStandardMaterial({
    color: 0xd8dce2,
    roughness: 0.25,
    metalness: 0.1,
  });

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.17, 7.6, 8),
    concreteMat
  );
  pole.position.y = 3.8;
  group.add(pole);

  const crossArm = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.11, 0.12), ironMat);
  crossArm.position.set(0, 6.95, 0);
  group.add(crossArm);

  for (const ix of [-0.72, 0, 0.72]) {
    const ins = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.06, 0.16, 6),
      insulatorMat
    );
    ins.position.set(ix, 7.08, 0);
    group.add(ins);
  }

  return group;
}

export function buildRoadsideTree(seed: number): THREE.Group {
  const group = new THREE.Group();

  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x5f4633,
    roughness: 0.92,
  });
  const curbMat = new THREE.MeshStandardMaterial({
    color: 0x848280,
    roughness: 0.88,
  });
  const leafColors = [0x2f5a38, 0x3b693c, 0x284e34, 0x456e3d];
  const leafMat = new THREE.MeshStandardMaterial({
    color: leafColors[seed % leafColors.length],
    roughness: 0.86,
    flatShading: true,
  });
  const leafMatAlt = new THREE.MeshStandardMaterial({
    color: leafColors[(seed + 1) % leafColors.length],
    roughness: 0.84,
    flatShading: true,
  });

  const ring = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.24, 1.25), curbMat);
  ring.position.y = 0.12;
  group.add(ring);

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.26, 2.75, 7),
    trunkMat
  );
  trunk.position.y = 1.45;
  group.add(trunk);

  const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.38, 0), leafMat);
  c1.position.set(0, 3.55, 0);
  c1.scale.set(1.12, 0.86, 1.08);
  group.add(c1);

  const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), leafMatAlt);
  c2.position.set(0.68, 3.15, 0.42);
  group.add(c2);

  const c3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.92, 0), leafMatAlt);
  c3.position.set(-0.62, 3.25, -0.38);
  group.add(c3);

  return group;
}

export function buildRelayHandoverZone(
  earlyDist: number,
  lateDist: number,
  sweetEarlyDist: number,
  sweetLateDist: number
): THREE.Group {
  const group = new THREE.Group();

  // In runner world coords ahead is -Z, behind is +Z.
  // Handover line (100m / 200m) sits at local z = 0.
  const totalLen = earlyDist + lateDist;
  const zoneCenterZ = (earlyDist - lateDist) / 2;

  const zoneMat = new THREE.MeshBasicMaterial({
    color: 0x0ea5e9,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const zonePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(ROAD_WIDTH - 0.5, totalLen),
    zoneMat
  );
  zonePlane.rotation.x = -Math.PI / 2;
  zonePlane.position.set(0, 0.024, zoneCenterZ);
  group.add(zonePlane);

  // Golden sweet-spot strip inside the handover zone (e.g. 94m..100m -> local z = +6..0)
  const sweetLen = sweetEarlyDist + sweetLateDist;
  const sweetCenterZ = (sweetEarlyDist - sweetLateDist) / 2;
  const sweetMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const sweetPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(ROAD_WIDTH - 0.5, sweetLen),
    sweetMat
  );
  sweetPlane.rotation.x = -Math.PI / 2;
  sweetPlane.position.set(0, 0.028, sweetCenterZ);
  group.add(sweetPlane);

  // Crisp boundary lines (start of zone, handover line, end of zone)
  const whiteLineMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const goldLineMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.95,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });

  const lineSpecs: Array<[number, number, THREE.MeshBasicMaterial]> = [
    [earlyDist, 0.24, whiteLineMat],
    [0, 0.42, goldLineMat],
    [-lateDist, 0.24, whiteLineMat],
  ];
  for (const [zPos, depth, mat] of lineSpecs) {
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD_WIDTH - 0.4, depth),
      mat
    );
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0, 0.032, zPos);
    group.add(strip);
  }

  // Side amber pylons marking the exact handover zone edges on both curbs
  const pylonGeo = new THREE.CylinderGeometry(0.11, 0.14, 1.35, 8);
  const pylonMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.55,
    roughness: 0.35,
  });
  const capGeo = new THREE.SphereGeometry(0.17, 10, 8);
  const capMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  for (const side of [-1, 1] as const) {
    for (const zPos of [earlyDist, 0, -lateDist]) {
      const px = side * (ROAD_WIDTH / 2 + 0.36);
      const pylon = new THREE.Mesh(pylonGeo, pylonMat);
      pylon.position.set(px, 0.68, zPos);
      group.add(pylon);
      if (zPos === 0) {
        const cap = new THREE.Mesh(capGeo, capMat);
        cap.position.set(px, 1.44, zPos);
        group.add(cap);
      }
    }
  }

  return group;
}

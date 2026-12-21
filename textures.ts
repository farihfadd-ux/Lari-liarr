import * as THREE from 'three';

export interface StreetTexturePack {
  asphalt: THREE.CanvasTexture;
  kanstin: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  sky: THREE.CanvasTexture;
  finishBanner: THREE.CanvasTexture;
  distanceMarkers: THREE.CanvasTexture[];
  contactShadow: THREE.CanvasTexture;
  sodiumPool: THREE.CanvasTexture;
  shutterPalette: THREE.CanvasTexture[];
  warungBanners: THREE.CanvasTexture[];
  dispose: () => void;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  options?: {
    repeatX?: number;
    repeatY?: number;
    wrap?: THREE.Wrapping;
    srgb?: boolean;
  }
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = options?.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = options?.wrap ?? THREE.RepeatWrapping;
  tex.wrapT = options?.wrap ?? THREE.RepeatWrapping;
  if (options?.repeatX || options?.repeatY) {
    tex.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  }
  tex.anisotropy = Math.min(8, Math.max(1, anisotropy));
  tex.needsUpdate = true;
  return tex;
}

function createAsphaltCanvas(): HTMLCanvasElement {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Rich night asphalt base (warm dark slate, never flat black)
  ctx.fillStyle = '#242731';
  ctx.fillRect(0, 0, w, h);

  // Subtle tire wear tracks along the 3 lanes
  const laneCenters = [w * 0.205, w * 0.5, w * 0.795];
  for (const cx of laneCenters) {
    const grad = ctx.createLinearGradient(cx - 56, 0, cx + 56, 0);
    grad.addColorStop(0, 'rgba(18, 20, 26, 0)');
    grad.addColorStop(0.28, 'rgba(14, 16, 22, 0.34)');
    grad.addColorStop(0.5, 'rgba(42, 46, 56, 0.14)');
    grad.addColorStop(0.72, 'rgba(14, 16, 22, 0.34)');
    grad.addColorStop(1, 'rgba(18, 20, 26, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - 56, 0, 112, h);
  }

  // Edge dust near curbs
  const leftEdge = ctx.createLinearGradient(0, 0, 42, 0);
  leftEdge.addColorStop(0, 'rgba(84, 70, 56, 0.28)');
  leftEdge.addColorStop(1, 'rgba(84, 70, 56, 0)');
  ctx.fillStyle = leftEdge;
  ctx.fillRect(0, 0, 42, h);

  const rightEdge = ctx.createLinearGradient(w - 42, 0, w, 0);
  rightEdge.addColorStop(0, 'rgba(84, 70, 56, 0)');
  rightEdge.addColorStop(1, 'rgba(84, 70, 56, 0.28)');
  ctx.fillStyle = rightEdge;
  ctx.fillRect(w - 42, 0, 42, h);

  // Aggregate mineral grain (deterministic pseudo-random)
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 4200; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const v = rand();
    ctx.fillStyle =
      v > 0.65
        ? 'rgba(215, 210, 198, 0.08)'
        : v > 0.35
          ? 'rgba(120, 128, 142, 0.06)'
          : 'rgba(10, 12, 18, 0.16)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Solid outer shoulder lines (warm off-white)
  ctx.fillStyle = 'rgba(232, 224, 206, 0.72)';
  ctx.fillRect(14, 0, 9, h);
  ctx.fillRect(w - 23, 0, 9, h);

  // Crisp dashed white lane dividers separating the 3 lanes
  const dividers = [w * 0.352, w * 0.648];
  ctx.fillStyle = 'rgba(244, 239, 226, 0.88)';
  const dashCount = 2;
  const segment = h / dashCount;
  for (const dx of dividers) {
    for (let i = 0; i < dashCount; i++) {
      const y = i * segment + 36;
      ctx.fillRect(dx - 6, y, 12, segment - 102);
    }
  }

  return canvas;
}

function createKanstinCanvas(): HTMLCanvasElement {
  const w = 128;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const stripeH = 64;
  for (let y = 0; y < h; y += stripeH) {
    const isRed = (y / stripeH) % 2 === 0;
    ctx.fillStyle = isRed ? '#c83c32' : '#ece7dc';
    ctx.fillRect(0, y, w, stripeH);

    // Subtle concrete bevel & grime seam
    ctx.fillStyle = 'rgba(20, 16, 14, 0.2)';
    ctx.fillRect(0, y, w, 3);
    ctx.fillStyle = 'rgba(255, 250, 240, 0.12)';
    ctx.fillRect(0, y + 3, w, 4);
  }

  // Side curb scuffing
  const scuff = ctx.createLinearGradient(0, 0, 0, h);
  scuff.addColorStop(0, 'rgba(30,24,20,0.06)');
  scuff.addColorStop(0.5, 'rgba(30,24,20,0.12)');
  scuff.addColorStop(1, 'rgba(30,24,20,0.06)');
  ctx.fillStyle = scuff;
  ctx.fillRect(0, 0, w, h);

  return canvas;
}

function createSidewalkCanvas(): HTMLCanvasElement {
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#4e4d50';
  ctx.fillRect(0, 0, s, s);

  // Paving block grid typical of Indonesian trotoar
  const cols = 4;
  const rows = 8;
  const cw = s / cols;
  const ch = s / rows;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : cw * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + offset;
      const y = r * ch;
      const shade = ((r * 7 + c * 13) % 3) * 6;
      ctx.fillStyle = `rgb(${84 + shade}, ${82 + shade}, ${86 + shade})`;
      ctx.fillRect(x + 2, y + 2, cw - 4, ch - 4);
      ctx.strokeStyle = 'rgba(28, 28, 32, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, cw - 2, ch - 2);
    }
  }

  return canvas;
}

function createSkyCanvas(): HTMLCanvasElement {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Deep dusk indigo zenith -> twilight periwinkle -> warm Indonesian dusk amber horizon
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#101530');
  grad.addColorStop(0.24, '#1a234a');
  grad.addColorStop(0.42, '#2e3866');
  grad.addColorStop(0.52, '#654962');
  grad.addColorStop(0.58, '#b56e54');
  grad.addColorStop(0.64, '#d98f55');
  grad.addColorStop(0.72, '#4f3848');
  grad.addColorStop(1.0, '#1e1d30');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle stars in the upper indigo sky
  let seed = 4242;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 85; i++) {
    const x = rand() * w;
    const y = rand() * h * 0.42;
    const alpha = 0.25 + rand() * 0.55;
    const size = rand() > 0.8 ? 2.2 : 1.3;
    ctx.fillStyle = `rgba(255, 246, 224, ${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas;
}

function createFinishBannerCanvas(): HTMLCanvasElement {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#181c28';
  ctx.fillRect(0, 0, w, h);

  // Checkered racing edges on left and right
  const cell = 32;
  for (let side = 0; side < 2; side++) {
    const startX = side === 0 ? 0 : w - cell * 4;
    for (let r = 0; r < h / cell; r++) {
      for (let c = 0; c < 4; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f6f2e9' : '#181c28';
        ctx.fillRect(startX + c * cell, r * cell, cell, cell);
      }
    }
  }

  // Warm amber-gold top and bottom bands
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(cell * 4, 0, w - cell * 8, 18);
  ctx.fillRect(cell * 4, h - 18, w - cell * 8, 18);

  ctx.fillStyle = '#fffdf7';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 96px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('FINIS', w / 2, h * 0.44);

  ctx.fillStyle = '#fbbf24';
  ctx.font = '800 34px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('300M SPRINT', w / 2, h * 0.78);

  return canvas;
}

function createDistanceMarkerCanvas(label: string): HTMLCanvasElement {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  // Crisp painted horizontal white asphalt band
  ctx.fillStyle = 'rgba(244, 239, 226, 0.85)';
  ctx.fillRect(0, 12, w, 12);
  ctx.fillRect(0, h - 24, w, 12);

  // Distance numeral painted right on the road
  ctx.fillStyle = 'rgba(244, 239, 226, 0.92)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 64px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(label, w / 2, h / 2 + 2);

  return canvas;
}

function createWarungBannerCanvas(
  bg: string,
  accent: string,
  title: string,
  subtitle: string
): HTMLCanvasElement {
  const w = 512;
  const h = 160;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Traditional painted border stripe
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, w, 16);
  ctx.fillRect(0, h - 16, w, 16);

  // Side accent blocks
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(14, 24, w - 28, h - 48);

  ctx.fillStyle = '#fffdf7';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 50px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(title, w / 2, h * 0.44);

  ctx.fillStyle = '#ffe59c';
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, w / 2, h * 0.73);

  return canvas;
}

function createShutterCanvas(baseHex: string): HTMLCanvasElement {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

  const slatH = 16;
  for (let y = 0; y < h; y += slatH) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(0, y, w, 3);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fillRect(0, y + slatH - 4, w, 4);
  }

  // Center lock plate
  ctx.fillStyle = 'rgba(24, 28, 36, 0.65)';
  ctx.fillRect(w / 2 - 20, h - 38, 40, 12);

  return canvas;
}

function createRadialGlowCanvas(
  size: number,
  stops: Array<[number, string]>
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.04,
    size / 2,
    size / 2,
    size * 0.5
  );
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

export function createStreetTextures(anisotropy: number): StreetTexturePack {
  const asphalt = finalizeTexture(createAsphaltCanvas(), anisotropy, {
    repeatX: 1,
    repeatY: 16,
  });
  const kanstin = finalizeTexture(createKanstinCanvas(), anisotropy, {
    repeatX: 1,
    repeatY: 28,
  });
  const sidewalk = finalizeTexture(createSidewalkCanvas(), anisotropy, {
    repeatX: 1.5,
    repeatY: 32,
  });
  const sky = finalizeTexture(createSkyCanvas(), anisotropy, {
    wrap: THREE.ClampToEdgeWrapping,
  });
  const finishBanner = finalizeTexture(createFinishBannerCanvas(), anisotropy, {
    wrap: THREE.ClampToEdgeWrapping,
  });
  const distanceMarkers = ['50M', '100M', '150M', '200M', '250M'].map((label) =>
    finalizeTexture(createDistanceMarkerCanvas(label), anisotropy, {
      wrap: THREE.ClampToEdgeWrapping,
    })
  );
  const contactShadow = finalizeTexture(
    createRadialGlowCanvas(128, [
      [0, 'rgba(8, 10, 20, 0.58)'],
      [0.52, 'rgba(8, 10, 20, 0.3)'],
      [1, 'rgba(8, 10, 20, 0)'],
    ]),
    1,
    { wrap: THREE.ClampToEdgeWrapping }
  );
  const sodiumPool = finalizeTexture(
    createRadialGlowCanvas(256, [
      [0, 'rgba(255, 190, 96, 0.34)'],
      [0.35, 'rgba(255, 166, 70, 0.17)'],
      [0.72, 'rgba(255, 146, 54, 0.05)'],
      [1, 'rgba(255, 146, 54, 0)'],
    ]),
    1,
    { wrap: THREE.ClampToEdgeWrapping }
  );

  const shutterPalette = ['#68788a', '#7c6f64', '#506d6e', '#6f6578', '#8a6f59'].map(
    (hex) => finalizeTexture(createShutterCanvas(hex), anisotropy)
  );

  const warungBanners = [
    createWarungBannerCanvas('#c94a1f', '#f4a21e', 'PECEL LELE', 'LAMONGAN · BUKA MALAM'),
    createWarungBannerCanvas('#1f5f99', '#f5b726', 'SOTO AYAM', 'HANGAT & GURIH'),
    createWarungBannerCanvas('#246b4d', '#e88b23', 'WARKOP 24', 'KOPI · MIE · GORENGAN'),
    createWarungBannerCanvas('#b43a2f', '#f3c148', 'NASI GORENG', 'TEK-TEK SPESIAL'),
  ].map((canvas) =>
    finalizeTexture(canvas, anisotropy, { wrap: THREE.ClampToEdgeWrapping })
  );

  return {
    asphalt,
    kanstin,
    sidewalk,
    sky,
    finishBanner,
    distanceMarkers,
    contactShadow,
    sodiumPool,
    shutterPalette,
    warungBanners,
    dispose: () => {
      asphalt.dispose();
      kanstin.dispose();
      sidewalk.dispose();
      sky.dispose();
      finishBanner.dispose();
      distanceMarkers.forEach((t) => t.dispose());
      contactShadow.dispose();
      sodiumPool.dispose();
      shutterPalette.forEach((t) => t.dispose());
      warungBanners.forEach((t) => t.dispose());
    },
  };
}

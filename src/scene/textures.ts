import * as THREE from 'three';

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeatX, repeatY);
  }
  texture.needsUpdate = true;
  return texture;
}

function finalizeDataTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = maxAnisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeatX, repeatY);
  }
  texture.needsUpdate = true;
  return texture;
}

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export function createSkyDomeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#9bd3f8');
  grad.addColorStop(0.32, '#d8eafe');
  grad.addColorStop(0.55, '#fce1ee');
  grad.addColorStop(0.78, '#fde8d7');
  grad.addColorStop(1.0, '#fef3c7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 512);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/** Real multi-channel PBR meadow grass & moss textures (albedo + bump + roughness) */
export function createMeadowMaterialMaps(maxAnisotropy: number): PbrTextureSet {
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  // Rich base moss & sunlit grass tone
  aCtx.fillStyle = '#58c484';
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#d8d8d8';
  rCtx.fillRect(0, 0, size, size);

  // Seamless organic clover & moss variation using wrapped coordinates
  for (let i = 0; i < 220; i++) {
    const x = seededRand(i * 3 + 1) * size;
    const y = seededRand(i * 3 + 2) * size;
    const r = 10 + seededRand(i * 3 + 3) * 16;
    const aFill = i % 2 === 0 ? 'rgba(134, 239, 172, 0.11)' : 'rgba(21, 128, 61, 0.11)';
    const rFill = i % 2 === 0 ? 'rgba(232, 232, 232, 0.18)' : 'rgba(182, 182, 182, 0.18)';

    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (x + ox + r < 0 || x + ox - r > size || y + oy + r < 0 || y + oy - r > size) continue;
        aCtx.fillStyle = aFill;
        aCtx.beginPath();
        aCtx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        aCtx.fill();

        rCtx.fillStyle = rFill;
        rCtx.beginPath();
        rCtx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        rCtx.fill();
      }
    }
  }

  // Crisp grass blade & clover micro-strokes
  for (let i = 0; i < 4800; i++) {
    const x = seededRand(i * 5 + 11) * size;
    const y = seededRand(i * 5 + 12) * size;
    const len = 5 + seededRand(i * 5 + 13) * 8;
    const angle = (seededRand(i * 5 + 14) - 0.5) * 1.4;
    const dx = Math.sin(angle) * len;
    const dy = -Math.cos(angle) * len;

    aCtx.strokeStyle =
      i % 4 === 0
        ? 'rgba(187, 247, 208, 0.34)'
        : i % 4 === 1
          ? 'rgba(21, 128, 61, 0.28)'
          : 'rgba(52, 211, 153, 0.26)';
    aCtx.lineWidth = 1.35;
    aCtx.beginPath();
    aCtx.moveTo(x, y);
    aCtx.lineTo(x + dx, y + dy);
    aCtx.stroke();

    bCtx.strokeStyle = i % 2 === 0 ? 'rgba(238, 238, 238, 0.55)' : 'rgba(65, 65, 65, 0.45)';
    bCtx.lineWidth = 1.25;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + dx, y + dy);
    bCtx.stroke();
  }

  return {
    map: finalizeColorTexture(albedoCanvas, maxAnisotropy, 36, 36),
    bumpMap: finalizeDataTexture(bumpCanvas, maxAnisotropy, 36, 36),
    roughnessMap: finalizeDataTexture(roughCanvas, maxAnisotropy, 36, 36),
  };
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(30, 41, 59, 0.42)');
  grad.addColorStop(0.55, 'rgba(30, 41, 59, 0.16)');
  grad.addColorStop(1, 'rgba(30, 41, 59, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** Luxury crimson damask linen paper PBR texture set for the Gift Box */
export function createGiftWrapMaps(maxAnisotropy: number): PbrTextureSet {
  const size = 256;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const aCtx = albedo.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = size;
  rough.height = size;
  const rCtx = rough.getContext('2d')!;

  const grad = aCtx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#e11d48');
  grad.addColorStop(0.5, '#be123c');
  grad.addColorStop(1, '#d61c4e');
  aCtx.fillStyle = grad;
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#7a7a7a';
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#b8b8b8'; // matte velvet paper base
  rCtx.fillRect(0, 0, size, size);

  // Fine linen cross-weave in albedo + bump
  aCtx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  bCtx.strokeStyle = 'rgba(210, 210, 210, 0.35)';
  aCtx.lineWidth = 1;
  bCtx.lineWidth = 1;
  for (let i = 0; i < size; i += 4) {
    aCtx.beginPath();
    aCtx.moveTo(i, 0);
    aCtx.lineTo(i, size);
    aCtx.stroke();
    aCtx.beginPath();
    aCtx.moveTo(0, i);
    aCtx.lineTo(size, i);
    aCtx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(i, 0);
    bCtx.lineTo(i, size);
    bCtx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(0, i);
    bCtx.lineTo(size, i);
    bCtx.stroke();
  }

  // Embossed satin diamond lattice + delicate gold foil specks
  const step = 32;
  aCtx.strokeStyle = 'rgba(253, 224, 71, 0.18)';
  bCtx.strokeStyle = 'rgba(250, 250, 250, 0.65)';
  rCtx.strokeStyle = '#404040'; // satin glossy lines on matte paper
  aCtx.lineWidth = 1.4;
  bCtx.lineWidth = 2;
  rCtx.lineWidth = 3;

  for (let x = -size; x < size * 2; x += step) {
    for (const ctx of [aCtx, bCtx, rCtx]) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + size, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x + size, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
  }

  // Tiny gold foil dots at diamond intersections
  aCtx.fillStyle = 'rgba(253, 224, 71, 0.45)';
  bCtx.fillStyle = '#ffffff';
  rCtx.fillStyle = '#282828';
  for (let x = 0; x <= size; x += step) {
    for (let y = 0; y <= size; y += step) {
      for (const ctx of [aCtx, bCtx, rCtx]) {
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  return {
    map: finalizeColorTexture(albedo, maxAnisotropy, 1, 1),
    bumpMap: finalizeDataTexture(bump, maxAnisotropy, 1, 1),
    roughnessMap: finalizeDataTexture(rough, maxAnisotropy, 1, 1),
  };
}

/** Tactile knitted plush fabric bump & roughness maps for cute Cubitos */
export function createPlushFabricMaps(maxAnisotropy: number): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 128;
  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = size;
  rough.height = size;
  const rCtx = rough.getContext('2d')!;

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#cecece';
  rCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 8) {
    for (let x = 0; x < size; x += 8) {
      bCtx.fillStyle = '#b4b4b4';
      bCtx.beginPath();
      bCtx.ellipse(x + 4, y + 4, 2.2, 3.2, 0.2, 0, Math.PI * 2);
      bCtx.fill();

      rCtx.fillStyle = '#e5e5e5';
      rCtx.beginPath();
      rCtx.arc(x + 4, y + 4, 2.4, 0, Math.PI * 2);
      rCtx.fill();
    }
  }

  return {
    bumpMap: finalizeDataTexture(bump, maxAnisotropy, 2, 2),
    roughnessMap: finalizeDataTexture(rough, maxAnisotropy, 2, 2),
  };
}

/** Natural stone PBR texture set for garden stepping stones */
export function createCobblestoneMaps(maxAnisotropy: number): PbrTextureSet {
  const size = 256;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const aCtx = albedo.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = size;
  rough.height = size;
  const rCtx = rough.getContext('2d')!;

  const baseGrad = aCtx.createRadialGradient(size * 0.5, size * 0.45, 24, size * 0.5, size * 0.5, size * 0.58);
  baseGrad.addColorStop(0, '#e5d8c8');
  baseGrad.addColorStop(0.75, '#d1c2af');
  baseGrad.addColorStop(1, '#b5a38d');
  aCtx.fillStyle = baseGrad;
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#d4d4d4';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 850; i++) {
    const x = seededRand(i * 4 + 1) * size;
    const y = seededRand(i * 4 + 2) * size;
    const rad = 1 + seededRand(i * 4 + 3) * 3.5;
    aCtx.fillStyle =
      i % 3 === 0
        ? 'rgba(138, 118, 96, 0.28)'
        : i % 3 === 1
          ? 'rgba(248, 240, 229, 0.24)'
          : 'rgba(168, 152, 134, 0.22)';
    aCtx.beginPath();
    aCtx.arc(x, y, rad, 0, Math.PI * 2);
    aCtx.fill();

    bCtx.fillStyle = i % 2 === 0 ? 'rgba(225,225,225,0.48)' : 'rgba(62,62,62,0.42)';
    bCtx.beginPath();
    bCtx.arc(x, y, rad, 0, Math.PI * 2);
    bCtx.fill();
  }

  return {
    map: finalizeColorTexture(albedo, maxAnisotropy, 1, 1),
    bumpMap: finalizeDataTexture(bump, maxAnisotropy, 1, 1),
    roughnessMap: finalizeDataTexture(rough, maxAnisotropy, 1, 1),
  };
}

/** Striped festive party hat texture */
export function createHatStripeTexture(primaryColor: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = primaryColor;
  ctx.fillRect(0, 0, 128, 128);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  for (let i = -128; i < 256; i += 24) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 10, 0);
    ctx.lineTo(i + 138, 128);
    ctx.lineTo(i + 128, 128);
    ctx.closePath();
    ctx.fill();
  }

  // Gold polka dots
  ctx.fillStyle = 'rgba(253, 224, 71, 0.72)';
  for (let y = 16; y < 128; y += 32) {
    for (let x = 16; x < 128; x += 32) {
      ctx.beginPath();
      ctx.arc(x + ((y / 32) % 2) * 16, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createBannerTexture(text: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#fffdf9');
  bg.addColorStop(1, '#fff1f2');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(10, 10, 492, 236, 30);
  ctx.fill();

  ctx.lineWidth = 10;
  ctx.strokeStyle = '#fb7185';
  ctx.stroke();

  ctx.lineWidth = 3;
  ctx.strokeStyle = '#e2b56e';
  ctx.beginPath();
  ctx.roundRect(24, 24, 464, 208, 20);
  ctx.stroke();

  ctx.fillStyle = '#881337';
  ctx.font = '700 48px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const lines = text.split('\n');
  lines.forEach((line, idx) => {
    const y = 128 + (idx - (lines.length - 1) / 2) * 60;
    ctx.fillText(line, 256, y);
  });

  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createEnvelopeCardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#fffbf5';
  ctx.fillRect(0, 0, 512, 384);

  ctx.strokeStyle = '#d4a359';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, 472, 344);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(30, 30, 452, 324);

  ctx.strokeStyle = 'rgba(225, 29, 72, 0.14)';
  ctx.lineWidth = 2;
  for (let y = 150; y <= 310; y += 36) {
    ctx.beginPath();
    ctx.moveTo(64, y);
    ctx.lineTo(448, y);
    ctx.stroke();
  }

  ctx.fillStyle = '#be123c';
  ctx.font = 'italic 600 44px "Cormorant Garamond", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Para Arlet ♥', 256, 98);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

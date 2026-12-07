export type ScenePhase =
  | 'waiting'
  | 'carrying'
  | 'dancing'
  | 'idle'
  | 'opening'
  | 'trumpet'
  | 'envelope'
  | 'letter';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface CameraPreset {
  position: Vec3Tuple;
  target: Vec3Tuple;
}

export const BANNER_MESSAGES: readonly string[] = [
  '¡Feliz Cumple\nArlet! 🎂',
  'Te Amo\nMuchísimo ❤️',
  'Felices 17\nMi Niña ✨',
  'Juntos a la\nDistancia 🌍',
  'Eres Mi\nTodo 🌸',
  'Mi Princesa\nHermosa 👑',
];

export const LETTER_CONTENT = {
  eyebrow: 'Para Mi Niña · 17 Añitos',
  title: '¡Feliz Cumpleaños, Mi Amor!',
  paragraphs: [
    'Feliz cumpleaños mi amor, eres todo lo que algún día soñé. Sé que es tu cumpleaños pero el mejor regalo que me dio la vida fuiste tú.',
    'Hoy cumples 17 añitos, pero sé que tú para mí siempre seguirás siendo la niña más bonita y tierna del mundo.',
    'Siempre serás mi niña pequeña y te cuidaré y te daré tanto amor como el que tú me has dado.',
  ],
  signature: 'Te amo muchísimo, Arlet',
  postscript: 'Siempre juntos a la distancia',
} as const;

export const DEDICATION_INTRO = {
  title: 'Un Regalo Especial',
  subtitle: 'Para Arlet · Felices 17',
  message:
    'Este regalo lo hice con mucho amor; 6 días tomó crearlo para ti porque te mereces lo mejor de toda mi vida. Te amo, espero te guste. Puedes tocar todo tu entorno.',
  ctaLabel: 'Descubrir Sorpresa',
} as const;

export const CAMERA_PRESETS: Record<'overview' | 'arrival' | 'giftClose' | 'envelopeFocus', CameraPreset> = {
  overview: {
    position: { x: 0, y: 9.8, z: 20.5 },
    target: { x: 0, y: 1.6, z: 0 },
  },
  arrival: {
    position: { x: 0, y: 6.4, z: 14.2 },
    target: { x: 0, y: 1.9, z: 0 },
  },
  giftClose: {
    position: { x: 0, y: 5.2, z: 9.4 },
    target: { x: 0, y: 2.4, z: 0 },
  },
  envelopeFocus: {
    position: { x: 0, y: 4.9, z: 8.6 },
    target: { x: 0, y: 4.3, z: 3.4 },
  },
};

export function clamp01(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return t;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function easeOutCubic(t: number): number {
  const u = clamp01(t);
  return 1 - Math.pow(1 - u, 3);
}

export function easeInOutCubic(t: number): number {
  const u = clamp01(t);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

export function easeOutBack(t: number): number {
  const u = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
}

export function easeOutBounce(t: number): number {
  let x = clamp01(t);
  const n1 = 7.5625;
  const d1 = 2.75;
  if (x < 1 / d1) {
    return n1 * x * x;
  } else if (x < 2 / d1) {
    return n1 * (x -= 1.5 / d1) * x + 0.75;
  } else if (x < 2.5 / d1) {
    return n1 * (x -= 2.25 / d1) * x + 0.9375;
  } else {
    return n1 * (x -= 2.625 / d1) * x + 0.984375;
  }
}

export function easeOutElastic(t: number): number {
  const u = clamp01(t);
  if (u === 0 || u === 1) return u;
  const c4 = (2 * Math.PI) / 3;
  return Math.pow(2, -10 * u) * Math.sin((u * 10 - 0.75) * c4) + 1;
}

/** Frame-rate independent exponential damping */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * Math.max(0, dt)));
}

/** Initial formation around the gift box while carrying it in */
export function computeCarryPosition(index: number, originX = -14): Vec3Tuple {
  const side = index < 3 ? -1 : 1;
  const rowOffset = ((index % 3) - 1) * 1.35;
  return {
    x: originX + rowOffset,
    y: 0,
    z: side * 1.72,
  };
}

/** Semicircle formation facing the camera so every cubito banner is clearly readable without gift-box occlusion */
export function computeCubitoDanceTarget(
  index: number,
  total: number,
  radius = 6.2,
): { x: number; z: number; yaw: number } {
  const count = Math.max(1, total);
  const presetAngles = [-1.24, -0.84, -0.45, 0.45, 0.84, 1.24];
  let theta: number;
  if (count === 6 && index >= 0 && index < 6) {
    theta = presetAngles[index];
  } else {
    const ratio = count === 1 ? 0.5 : index / (count - 1);
    theta = (ratio - 0.5) * 2.48;
  }

  const x = Math.sin(theta) * radius;
  const z = -Math.cos(theta) * radius + 1.4;
  const yaw = -x * 0.075;

  return { x, z, yaw };
}

export function canTriggerGiftOpen(phase: ScenePhase): boolean {
  return phase === 'idle' || phase === 'dancing';
}

export function isLetterUnlocked(phase: ScenePhase): boolean {
  return phase === 'letter';
}

export function getPhaseHintText(phase: ScenePhase, letterUnlocked: boolean): string {
  switch (phase) {
    case 'waiting':
      return '';
    case 'carrying':
      return 'Tus mensajeros traen una sorpresa especial…';
    case 'dancing':
      return '¡Celebrando tus 17 añitos!';
    case 'idle':
      return letterUnlocked
        ? 'Toca los globos, los cubitos o vuelve a leer tu carta'
        : 'Toca la caja de regalo para abrir tu sorpresa · Gira o toca los globos';
    case 'opening':
      return 'Desatando el lazo dorado…';
    case 'trumpet':
      return '¡Una serenata especial para ti!';
    case 'envelope':
      return 'Abriendo tu carta con mucho amor…';
    case 'letter':
      return 'Toca el sobre o «Leer Carta» cuando quieras volver a verla';
  }
}

export interface CubitoWalkPose {
  leftLegPitch: number;
  rightLegPitch: number;
  leftArmPitch: number;
  rightArmPitch: number;
  bodyBob: number;
  bodyRoll: number;
  bodyPitch: number;
}

/** Articulated walking gait for cubitos carrying the gift box */
export function computeCubitoWalkPose(elapsed: number, index: number): CubitoWalkPose {
  const strideFreq = 9.5;
  const phase = elapsed * strideFreq + index * 1.05;
  const swing = Math.sin(phase);
  const doubleStep = Math.abs(Math.sin(phase));

  return {
    leftLegPitch: swing * 0.62,
    rightLegPitch: -swing * 0.62,
    leftArmPitch: -0.95 + Math.cos(phase) * 0.14,
    rightArmPitch: -0.95 - Math.cos(phase) * 0.14,
    bodyBob: doubleStep * 0.16,
    bodyRoll: swing * 0.08,
    bodyPitch: 0.12 + doubleStep * 0.04,
  };
}

export interface CubitoDancePose {
  bodyY: number;
  bodyRoll: number;
  bodyYawOffset: number;
  squashY: number;
  squashXZ: number;
  leftArmZ: number;
  rightArmZ: number;
  leftArmX: number;
  rightArmX: number;
  leftLegX: number;
  rightLegX: number;
  hatTiltZ: number;
}

/** Expressive multi-style dance choreography per cubito index */
export function computeCubitoDancePose(elapsed: number, index: number): CubitoDancePose {
  const beat = 4.8;
  const p = elapsed * beat + index * 0.85;
  const bounce = Math.abs(Math.sin(p));
  const sway = Math.sin(p * 0.5);
  const style = index % 3;

  // Subtle squash & stretch synced to beat
  const squashY = 0.94 + bounce * 0.12;
  const squashXZ = 1 / Math.sqrt(squashY);

  if (style === 0) {
    // Cheerful two-arm wave + hop
    return {
      bodyY: bounce * 0.28,
      bodyRoll: sway * 0.11,
      bodyYawOffset: Math.sin(p * 0.5) * 0.18,
      squashY,
      squashXZ,
      leftArmZ: 2.35 + Math.sin(p * 1.5) * 0.45,
      rightArmZ: -2.35 - Math.sin(p * 1.5) * 0.45,
      leftArmX: Math.cos(p) * 0.25,
      rightArmX: -Math.cos(p) * 0.25,
      leftLegX: Math.sin(p) * 0.32,
      rightLegX: -Math.sin(p) * 0.32,
      hatTiltZ: -sway * 0.16,
    };
  }

  if (style === 1) {
    // Alternating clap/shimmy groove
    return {
      bodyY: bounce * 0.22,
      bodyRoll: Math.sin(p) * 0.09,
      bodyYawOffset: Math.sin(p) * 0.24,
      squashY,
      squashXZ,
      leftArmZ: 1.9 + Math.sin(p * 2) * 0.4,
      rightArmZ: -1.9 + Math.sin(p * 2) * 0.4,
      leftArmX: 0.35 + Math.sin(p * 2) * 0.3,
      rightArmX: 0.35 - Math.sin(p * 2) * 0.3,
      leftLegX: Math.max(0, Math.sin(p)) * 0.42,
      rightLegX: Math.max(0, -Math.sin(p)) * 0.42,
      hatTiltZ: Math.cos(p) * 0.18,
    };
  }

  // Side-to-side swing with joyful arms raised
  return {
    bodyY: bounce * 0.25,
    bodyRoll: sway * 0.13,
    bodyYawOffset: sway * 0.2,
    squashY,
    squashXZ,
    leftArmZ: 2.6 + Math.cos(p * 1.2) * 0.28,
    rightArmZ: -2.6 + Math.cos(p * 1.2) * 0.28,
    leftArmX: Math.sin(p) * 0.22,
    rightArmX: Math.sin(p) * 0.22,
    leftLegX: sway * 0.28,
    rightLegX: -sway * 0.28,
    hatTiltZ: sway * 0.14,
  };
}

export interface ButterflyFlightSample {
  x: number;
  y: number;
  z: number;
  yaw: number;
  bank: number;
  wingFlap: number;
}

/** Smooth 3D figure-8 / undulating butterfly flight path with turn banking */
export function computeButterflyFlight(
  elapsed: number,
  baseAngle: number,
  radius: number,
  speed: number,
  yBase: number,
  flapOffset: number,
): ButterflyFlightSample {
  const t = elapsed * speed + baseAngle;
  const rMod = radius + Math.sin(t * 2.1 + flapOffset) * 1.35;
  const x = Math.cos(t) * rMod;
  const z = Math.sin(t) * rMod;
  const y = yBase + Math.sin(t * 2.6 + flapOffset) * 0.48 + Math.cos(t * 1.3) * 0.2;

  // Approximate forward heading tangent for natural yaw + bank angle
  const dt = 0.05;
  const tNext = t + dt;
  const rNext = radius + Math.sin(tNext * 2.1 + flapOffset) * 1.35;
  const dx = Math.cos(tNext) * rNext - x;
  const dz = Math.sin(tNext) * rNext - z;
  const yaw = Math.atan2(dx, dz);
  const bank = Math.sin(t * 2.1 + flapOffset) * 0.28;
  const wingFlap = Math.sin(elapsed * 19 + flapOffset) * 0.92;

  return { x, y, z, yaw, bank, wingFlap };
}


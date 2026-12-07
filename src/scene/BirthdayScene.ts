import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BirthdayAudioEngine } from '../audio/birthdayAudio';
import {
  BANNER_MESSAGES,
  CAMERA_PRESETS,
  ScenePhase,
  canTriggerGiftOpen,
  computeButterflyFlight,
  computeCarryPosition,
  computeCubitoDancePose,
  computeCubitoDanceTarget,
  computeCubitoWalkPose,
  damp,
  easeInOutCubic,
  easeOutBack,
  easeOutBounce,
  easeOutCubic,
  easeOutElastic,
  lerp,
} from './cinematics';
import {
  createBannerTexture,
  createCobblestoneMaps,
  createContactShadowTexture,
  createEnvelopeCardTexture,
  createGiftWrapMaps,
  createHatStripeTexture,
  createMeadowMaterialMaps,
  createPlushFabricMaps,
  createSkyDomeTexture,
} from './textures';

export interface BirthdaySceneCallbacks {
  onPhaseChange?: (phase: ScenePhase) => void;
  onLetterReady?: () => void;
  onBalloonPop?: (remaining: number) => void;
  onWebGLFallback?: () => void;
}

interface CubitoActor {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  hatPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  eyeMeshes: THREE.Mesh[];
  bannerGroup: THREE.Group;
  shadow: THREE.Mesh;
  jumpProgress: number; // -1 when grounded, 0..1 during celebratory spin-jump
  blinkOffset: number;
  baseX: number;
  baseZ: number;
  targetX: number;
  targetZ: number;
  targetYaw: number;
}

interface BalloonActor {
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  baseY: number;
  phase: number;
  color: number;
  active: boolean;
}

interface ButterflyActor {
  group: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  angle: number;
  radius: number;
  speed: number;
  yBase: number;
  flapOffset: number;
}

interface CloudActor {
  group: THREE.Group;
  angle: number;
  dist: number;
  speed: number;
}

interface FlowerActor {
  group: THREE.Group;
  x: number;
  z: number;
  phase: number;
}

interface ConfettiParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotSpeed: THREE.Vector3;
  life: number;
}

interface MusicNoteParticle {
  group: THREE.Group;
  vel: THREE.Vector3;
  life: number;
}

const _vec3A = new THREE.Vector3();
const _mouse = new THREE.Vector2();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/** Creates a rounded-rectangle shape for luxury pillow-beveled cubito torsos */
function createRoundedSquareShape(size: number, radius: number): THREE.Shape {
  const half = size / 2;
  const r = Math.min(radius, half * 0.45);
  const s = new THREE.Shape();
  s.moveTo(-half + r, -half);
  s.lineTo(half - r, -half);
  s.quadraticCurveTo(half, -half, half, -half + r);
  s.lineTo(half, half - r);
  s.quadraticCurveTo(half, half, half - r, half);
  s.lineTo(-half + r, half);
  s.quadraticCurveTo(-half, half, -half, half - r);
  s.lineTo(-half, -half + r);
  s.quadraticCurveTo(-half, -half, -half + r, -half);
  return s;
}

export class BirthdaySceneController {
  private container: HTMLElement;
  private audio: BirthdayAudioEngine;
  private callbacks: BirthdaySceneCallbacks;

  private isSoftwareGl: boolean;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private renderer!: THREE.WebGLRenderer;
  private controls!: OrbitControls;
  private raycaster = new THREE.Raycaster();
  private startPerfMs = performance.now();
  private lastPerfMs = performance.now();

  private phase: ScenePhase = 'waiting';
  private phaseTime = 0;
  private letterUnlocked = false;
  private disposed = false;
  private frameId = 0;

  private cameraAnimating = false;
  private camGoalPos = new THREE.Vector3(
    CAMERA_PRESETS.overview.position.x,
    CAMERA_PRESETS.overview.position.y,
    CAMERA_PRESETS.overview.position.z,
  );
  private camGoalTarget = new THREE.Vector3(
    CAMERA_PRESETS.overview.target.x,
    CAMERA_PRESETS.overview.target.y,
    CAMERA_PRESETS.overview.target.z,
  );

  // Uniform for GPU wind-wave grass blades
  private grassWindUniform = { value: 0 };

  // Actors
  private giftGroup!: THREE.Group;
  private giftShadow!: THREE.Mesh;
  private giftLid!: THREE.Group;
  private bowLoops: THREE.Mesh[] = [];
  private ribbonEnds: THREE.Mesh[] = [];
  private bowKnot!: THREE.Mesh;
  private innerGlow!: THREE.PointLight;

  private heartChar!: THREE.Group;
  private heartLeftArm!: THREE.Group;
  private heartRightArm!: THREE.Group;
  private heartLeftLeg!: THREE.Group;
  private heartRightLeg!: THREE.Group;
  private trumpetGroup!: THREE.Group;
  private heartEyeMeshes: THREE.Mesh[] = [];

  private envelopeGroup!: THREE.Group;
  private envelopeFlap!: THREE.Group;
  private envelopePaper!: THREE.Mesh;
  private envelopeSeal!: THREE.Mesh;

  private cubitos: CubitoActor[] = [];
  private balloons: BalloonActor[] = [];
  private butterflies: ButterflyActor[] = [];
  private clouds: CloudActor[] = [];
  private flowers: FlowerActor[] = [];
  private ambientMotes!: THREE.Points;

  private confettiParticles: ConfettiParticle[] = [];
  private musicNotes: MusicNoteParticle[] = [];
  private interactables: THREE.Object3D[] = [];

  private lastNoteTime = 0;
  private lastHoverCheck = 0;
  private pointerDownPos = { x: 0, y: 0 };

  private disposables: Array<{ dispose: () => void }> = [];
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;

  constructor(
    container: HTMLElement,
    audio: BirthdayAudioEngine,
    callbacks: BirthdaySceneCallbacks,
  ) {
    this.container = container;
    this.audio = audio;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.initRendererAndScene();
    this.bindEvents();
    this.startLoop();
  }

  private track<T extends { dispose: () => void }>(res: T): T {
    this.disposables.push(res);
    return res;
  }

  private initRendererAndScene(): void {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      this.callbacks.onWebGLFallback?.();
      return;
    }

    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xfde8ef, 0.0135);

    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 160);
    this.camera.position.set(
      CAMERA_PRESETS.overview.position.x,
      CAMERA_PRESETS.overview.position.y,
      CAMERA_PRESETS.overview.position.z,
    );

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.06;
    this.controls.minPolarAngle = 0.25;
    this.controls.minDistance = 6.2;
    this.controls.maxDistance = 30;
    this.controls.target.set(
      CAMERA_PRESETS.overview.target.x,
      CAMERA_PRESETS.overview.target.y,
      CAMERA_PRESETS.overview.target.z,
    );

    this.controls.addEventListener('start', () => {
      this.cameraAnimating = false;
    });

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // 3-Point Studio + Garden Lighting
    const hemiLight = new THREE.HemisphereLight(0xfff1f2, 0x6ee7b7, 0.8);
    hemiLight.position.set(0, 28, 0);
    this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5dc, 1.08);
    keyLight.position.set(13, 22, 13);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 52;
    const d = 17;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xfda4af, 0.44);
    rimLight.position.set(-12, 10, -14);
    this.scene.add(rimLight);

    this.buildSkyAndMeadow(maxAniso);
    this.buildGardenProps(maxAniso);
    this.buildInstancedGrassTufts();
    this.buildFlowerField();
    this.buildAmbientMotes();
    this.buildGiftBox(maxAniso);
    this.buildHeartMusician();
    this.buildEnvelope(maxAniso);
    this.buildCubitos(maxAniso);
    this.buildBalloons();
    this.buildButterflies();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private buildSkyAndMeadow(maxAniso: number): void {
    const skyTex = this.track(createSkyDomeTexture(maxAniso));
    const skyGeo = this.track(new THREE.SphereGeometry(85, 24, 24));
    const skyMat = this.track(
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, depthWrite: false, fog: false }),
    );
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    const cloudMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 }));
    const puffGeo = this.track(new THREE.SphereGeometry(1, 12, 12));
    for (let c = 0; c < 10; c++) {
      const cloud = new THREE.Group();
      for (let p = 0; p < 5; p++) {
        const puff = new THREE.Mesh(puffGeo, cloudMat);
        const s = 1.05 + Math.random() * 0.75;
        puff.scale.set(s * 1.2, s * 0.85, s);
        puff.position.set((p - 2) * 1.15, Math.random() * 0.35, (Math.random() - 0.5) * 0.75);
        cloud.add(puff);
      }
      const angle = (c / 10) * Math.PI * 2;
      const dist = 25 + Math.random() * 14;
      cloud.position.set(Math.cos(angle) * dist, 14.5 + Math.random() * 4.5, Math.sin(angle) * dist);
      this.scene.add(cloud);
      this.clouds.push({ group: cloud, angle, dist, speed: 0.014 + Math.random() * 0.018 });
    }

    // Meadow ground with real PBR albedo + bump + roughness maps
    const meadowMaps = createMeadowMaterialMaps(maxAniso);
    this.track(meadowMaps.map);
    this.track(meadowMaps.bumpMap);
    this.track(meadowMaps.roughnessMap);

    const groundGeo = this.track(new THREE.CircleGeometry(115, 64));
    const groundMat = this.track(
      new THREE.MeshStandardMaterial({
        map: meadowMaps.map,
        bumpMap: meadowMaps.bumpMap,
        bumpScale: 0.04,
        roughnessMap: meadowMaps.roughnessMap,
        color: 0xffffff,
        roughness: 0.92,
        metalness: 0.0,
      }),
    );
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  /** Instanced stepping stones, garden perimeter bushes & glowing lanterns */
  private buildGardenProps(maxAniso: number): void {
    // 1. Stepping stone path curving softly toward the gift box
    const stoneMaps = createCobblestoneMaps(maxAniso);
    this.track(stoneMaps.map);
    this.track(stoneMaps.bumpMap);
    this.track(stoneMaps.roughnessMap);

    const stoneGeo = this.track(new THREE.CylinderGeometry(0.62, 0.72, 0.09, 12));
    const stoneMat = this.track(
      new THREE.MeshStandardMaterial({
        map: stoneMaps.map,
        bumpMap: stoneMaps.bumpMap,
        bumpScale: 0.032,
        roughnessMap: stoneMaps.roughnessMap,
        color: 0xffffff,
        roughness: 0.88,
      }),
    );

    const stoneCount = 10;
    const stoneInst = new THREE.InstancedMesh(stoneGeo, stoneMat, stoneCount);
    stoneInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < stoneCount; i++) {
      const z = 3.2 + i * 1.45;
      const x = Math.sin(i * 0.55) * 1.15;
      dummy.position.set(x, 0.018, z);
      dummy.rotation.set(0, i * 0.7, 0);
      dummy.scale.set(0.95 + (i % 3) * 0.12, 1, 0.78 + (i % 2) * 0.14);
      dummy.updateMatrix();
      stoneInst.setMatrixAt(i, dummy.matrix);
    }
    stoneInst.instanceMatrix.needsUpdate = true;
    stoneInst.computeBoundingSphere();
    this.scene.add(stoneInst);

    // 2. Perimeter flowering garden shrubs (InstancedMesh)
    const bushGeo = this.track(new THREE.DodecahedronGeometry(0.95, 1));
    const bushMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }));
    const bushCount = 34;
    const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, bushCount);
    bushInst.castShadow = !this.isSoftwareGl;
    bushInst.receiveShadow = true;

    const bushPalette = [new THREE.Color(0x34d399), new THREE.Color(0x10b981), new THREE.Color(0x6ee7b7)];
    for (let i = 0; i < bushCount; i++) {
      const angle = (i / bushCount) * Math.PI * 2;
      // Keep the front entry open
      const rad = 16.5 + (i % 3) * 2.2;
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      const s = 0.85 + (i % 4) * 0.2;
      dummy.position.set(x, s * 0.45, z);
      dummy.rotation.set(0, angle, 0);
      dummy.scale.set(s * 1.25, s * 0.85, s * 1.1);
      dummy.updateMatrix();
      bushInst.setMatrixAt(i, dummy.matrix);
      bushInst.setColorAt(i, bushPalette[i % bushPalette.length]);
    }
    bushInst.instanceMatrix.needsUpdate = true;
    if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
    bushInst.computeBoundingSphere();
    this.scene.add(bushInst);

    // 3. Enchanted garden lantern posts along the back arc (InstancedMesh)
    const postGeo = this.track(new THREE.CylinderGeometry(0.06, 0.08, 2.1, 8));
    const postMat = this.track(new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.78 }));
    const orbGeo = this.track(new THREE.SphereGeometry(0.22, 12, 12));
    const orbMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xfbbf24,
        emissiveIntensity: 0.85,
        roughness: 0.25,
      }),
    );

    const lanternAngles = [-2.5, -2.0, -1.55, -1.1, -0.6];
    const postInst = new THREE.InstancedMesh(postGeo, postMat, lanternAngles.length);
    const orbInst = new THREE.InstancedMesh(orbGeo, orbMat, lanternAngles.length);
    lanternAngles.forEach((ang, idx) => {
      const r = 11.5;
      const lx = Math.cos(ang) * r;
      const lz = Math.sin(ang) * r;
      dummy.position.set(lx, 1.05, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(lx, 2.22, lz);
      dummy.updateMatrix();
      orbInst.setMatrixAt(idx, dummy.matrix);
    });
    postInst.instanceMatrix.needsUpdate = true;
    orbInst.instanceMatrix.needsUpdate = true;
    postInst.computeBoundingSphere();
    orbInst.computeBoundingSphere();
    this.scene.add(postInst, orbInst);
  }

  /** 1,350 instanced 3-blade grass tufts swaying with a traveling GPU wind shader */
  private buildInstancedGrassTufts(): void {
    // Build a 3-blade fanned tuft into a single merged BufferGeometry (1 draw call for 4,050 blades)
    const positions: number[] = [];
    const normals: number[] = [];
    const bladeAngles = [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3];
    const bladeTilts = [0.16, 0.22, 0.14];

    for (let b = 0; b < 3; b++) {
      const ang = bladeAngles[b];
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const tilt = bladeTilts[b];
      const w = 0.055;
      const h = 0.44 + b * 0.05;

      // Local blade vertices: bottom-left, bottom-right, mid-left, mid-right, tip
      const localPts = [
        [-w, 0, 0],
        [w, 0, 0],
        [-w * 0.55, h * 0.5, tilt * 0.35],
        [w * 0.55, h * 0.5, tilt * 0.35],
        [0, h, tilt],
      ];

      const rotPts = localPts.map(([lx, ly, lz]) => [
        lx * cosA - lz * sinA,
        ly,
        lx * sinA + lz * cosA,
      ]);

      // 3 triangles forming curved tapered blade
      const tris = [
        [0, 1, 2],
        [1, 3, 2],
        [2, 3, 4],
      ];
      for (const [i0, i1, i2] of tris) {
        positions.push(...rotPts[i0], ...rotPts[i1], ...rotPts[i2]);
        normals.push(0, 0.7, 0.7, 0, 0.7, 0.7, 0, 0.7, 0.7);
      }
    }

    const tuftGeo = this.track(new THREE.BufferGeometry());
    tuftGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    tuftGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));

    const bladeMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.72,
        side: THREE.DoubleSide,
      }),
    );

    bladeMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = this.grassWindUniform;
      shader.vertexShader =
        `uniform float uWindTime;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          float tipFactor = clamp(position.y / 0.54, 0.0, 1.0);
          float worldX = instanceMatrix[3][0];
          float worldZ = instanceMatrix[3][2];
          float gust = sin(uWindTime * 2.2 + worldX * 0.42 + worldZ * 0.36);
          transformed.x += gust * 0.14 * tipFactor * tipFactor;
          transformed.z += cos(uWindTime * 1.7 + worldZ * 0.45) * 0.08 * tipFactor * tipFactor;
          `,
        );
    };

    const count = 1350;
    const grassInst = new THREE.InstancedMesh(tuftGeo, bladeMat, count);
    const dummy = new THREE.Object3D();
    const tones = [
      new THREE.Color(0x22c55e),
      new THREE.Color(0x16a34a),
      new THREE.Color(0x34d399),
      new THREE.Color(0x4ade80),
    ];

    let placed = 0;
    for (let i = 0; placed < count && i < count * 2; i++) {
      const angle = ((i * 137.508) % 360) * (Math.PI / 180);
      const rad = 2.4 + Math.sqrt((placed + 0.5) / count) * 16.5;
      const gx = Math.cos(angle) * rad;
      const gz = Math.sin(angle) * rad;
      // Keep the central cobblestone walk lightly clear
      if (gz > 2.6 && Math.abs(gx) < 1.9) continue;

      dummy.position.set(gx, 0, gz);
      dummy.rotation.set(0, (i * 1.73) % (Math.PI * 2), 0);
      const s = 0.82 + (i % 5) * 0.14;
      dummy.scale.set(s, s * (0.85 + (i % 3) * 0.2), s);
      dummy.updateMatrix();
      grassInst.setMatrixAt(placed, dummy.matrix);
      grassInst.setColorAt(placed, tones[placed % tones.length]);
      placed++;
    }
    grassInst.count = placed;
    grassInst.instanceMatrix.needsUpdate = true;
    if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
    grassInst.computeBoundingSphere();
    this.scene.add(grassInst);
  }

  private buildFlowerField(): void {
    const palettes = [
      { outer: 0xff4d6d, inner: 0xff8fa3, center: 0xfbbf24 },
      { outer: 0xf59e0b, inner: 0xfde047, center: 0x92400e },
      { outer: 0xa855f7, inner: 0xd8b4fe, center: 0xfef08a },
      { outer: 0x38bdf8, inner: 0xbae6fd, center: 0xfde047 },
      { outer: 0xf43f5e, inner: 0xfda4af, center: 0xfef08a },
      { outer: 0xffffff, inner: 0xffe4e6, center: 0xf59e0b },
    ];

    const stemMat = this.track(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.7 }));
    const leafMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.6, side: THREE.DoubleSide }),
    );

    const petalShape = new THREE.Shape();
    petalShape.moveTo(0, 0);
    petalShape.bezierCurveTo(0.06, 0.05, 0.09, 0.16, 0, 0.24);
    petalShape.bezierCurveTo(-0.09, 0.16, -0.06, 0.05, 0, 0);
    const petalGeo = this.track(new THREE.ShapeGeometry(petalShape, 7));

    const leafShape = new THREE.Shape();
    leafShape.moveTo(0, 0);
    leafShape.quadraticCurveTo(0.12, 0.08, 0.24, 0);
    leafShape.quadraticCurveTo(0.12, -0.08, 0, 0);
    const leafGeo = this.track(new THREE.ShapeGeometry(leafShape, 5));

    const stemGeo = this.track(new THREE.CylinderGeometry(0.022, 0.032, 1, 6));
    const centerGeo = this.track(new THREE.SphereGeometry(0.075, 10, 10));

    const matPairs = palettes.map((pal) => ({
      outer: this.track(new THREE.MeshStandardMaterial({ color: pal.outer, roughness: 0.42, side: THREE.DoubleSide })),
      inner: this.track(new THREE.MeshStandardMaterial({ color: pal.inner, roughness: 0.38, side: THREE.DoubleSide })),
      center: this.track(new THREE.MeshStandardMaterial({ color: pal.center, roughness: 0.45 })),
    }));

    const flowerCount = 155;
    for (let i = 0; i < flowerCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 3.8 + Math.random() * 22;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;

      const flowerGroup = new THREE.Group();
      flowerGroup.position.set(x, 0, z);

      const height = 0.45 + Math.random() * 0.48;
      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.scale.y = height;
      stem.position.y = height / 2;
      flowerGroup.add(stem);

      const leafL = new THREE.Mesh(leafGeo, leafMat);
      leafL.position.set(0, height * 0.35, 0);
      leafL.rotation.set(0.3, 0, 0.35);
      flowerGroup.add(leafL);

      const leafR = new THREE.Mesh(leafGeo, leafMat);
      leafR.position.set(0, height * 0.55, 0);
      leafR.rotation.set(0.3, Math.PI, 0.35);
      flowerGroup.add(leafR);

      const head = new THREE.Group();
      head.position.y = height;
      head.rotation.x = 0.24;

      const mats = matPairs[i % matPairs.length];
      for (let p = 0; p < 6; p++) {
        const pAngle = (p / 6) * Math.PI * 2;
        const pivot = new THREE.Group();
        pivot.rotation.y = pAngle;
        const petal = new THREE.Mesh(petalGeo, mats.outer);
        petal.rotation.x = -Math.PI / 2 + 0.3;
        pivot.add(petal);
        head.add(pivot);
      }

      for (let p = 0; p < 5; p++) {
        const pAngle = (p / 5) * Math.PI * 2 + 0.3;
        const pivot = new THREE.Group();
        pivot.rotation.y = pAngle;
        const petal = new THREE.Mesh(petalGeo, mats.inner);
        petal.scale.setScalar(0.68);
        petal.rotation.x = -Math.PI / 2 + 0.5;
        pivot.add(petal);
        head.add(pivot);
      }

      const center = new THREE.Mesh(centerGeo, mats.center);
      center.scale.set(1, 0.65, 1);
      center.position.y = 0.032;
      head.add(center);

      flowerGroup.add(head);
      this.scene.add(flowerGroup);
      this.flowers.push({
        group: flowerGroup,
        x,
        z,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private buildAmbientMotes(): void {
    const count = 95;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = 2 + Math.random() * 16;
      positions[i * 3] = Math.cos(angle) * r;
      positions[i * 3 + 1] = 0.8 + Math.random() * 7.5;
      positions[i * 3 + 2] = Math.sin(angle) * r;
    }
    const geo = this.track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = this.track(
      new THREE.PointsMaterial({
        color: 0xfef08a,
        size: 0.14,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    this.ambientMotes = new THREE.Points(geo, mat);
    this.scene.add(this.ambientMotes);
  }

  private buildGiftBox(maxAniso: number): void {
    this.giftGroup = new THREE.Group();
    this.giftGroup.position.set(-14, 1.5, 0);

    const shadowTex = this.track(createContactShadowTexture());
    const shadowMat = this.track(
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.85, depthWrite: false }),
    );
    this.giftShadow = new THREE.Mesh(this.track(new THREE.PlaneGeometry(4.5, 4.5)), shadowMat);
    this.giftShadow.rotation.x = -Math.PI / 2;
    this.giftShadow.position.set(-14, 0.02, 0);
    this.scene.add(this.giftShadow);

    const wrapMaps = createGiftWrapMaps(maxAniso);
    this.track(wrapMaps.map);
    this.track(wrapMaps.bumpMap);
    this.track(wrapMaps.roughnessMap);

    const boxMat = this.track(
      new THREE.MeshStandardMaterial({
        map: wrapMaps.map,
        bumpMap: wrapMaps.bumpMap,
        bumpScale: 0.028,
        roughnessMap: wrapMaps.roughnessMap,
        color: 0xffffff,
        roughness: 0.72,
        metalness: 0.08,
      }),
    );
    const innerMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x4c0519, roughness: 0.85, side: THREE.DoubleSide }),
    );
    const innerFloorMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        roughness: 0.35,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.25,
      }),
    );
    const goldMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.2, metalness: 0.88 }),
    );
    const ribbonMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xfde047,
        roughness: 0.24,
        metalness: 0.32,
        clearcoat: 0.55,
        clearcoatRoughness: 0.18,
      }),
    );

    const size = 2.85;
    const height = 2.3;
    const wallThick = 0.16;

    const bottomPlate = new THREE.Mesh(this.track(new THREE.BoxGeometry(size, 0.16, size)), boxMat);
    bottomPlate.position.y = 0.08;
    bottomPlate.castShadow = true;
    bottomPlate.receiveShadow = true;
    bottomPlate.name = 'giftBox';
    this.giftGroup.add(bottomPlate);

    const innerFloor = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(size - wallThick * 2, size - wallThick * 2)),
      innerFloorMat,
    );
    innerFloor.rotation.x = -Math.PI / 2;
    innerFloor.position.y = 0.175;
    this.giftGroup.add(innerFloor);

    const walls = [
      { w: size, h: height, d: wallThick, x: 0, z: size / 2 - wallThick / 2 },
      { w: size, h: height, d: wallThick, x: 0, z: -size / 2 + wallThick / 2 },
      { w: wallThick, h: height, d: size - wallThick * 2, x: -size / 2 + wallThick / 2, z: 0 },
      { w: wallThick, h: height, d: size - wallThick * 2, x: size / 2 - wallThick / 2, z: 0 },
    ];
    for (const cfg of walls) {
      const wMesh = new THREE.Mesh(this.track(new THREE.BoxGeometry(cfg.w, cfg.h, cfg.d)), boxMat);
      wMesh.position.set(cfg.x, height / 2, cfg.z);
      wMesh.castShadow = true;
      wMesh.receiveShadow = true;
      wMesh.name = 'giftBox';
      this.giftGroup.add(wMesh);
    }

    const innerCavity = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(size - wallThick * 2.04, height - 0.2, size - wallThick * 2.04)),
      innerMat,
    );
    innerCavity.position.y = height / 2 + 0.06;
    this.giftGroup.add(innerCavity);

    const rimParts = [
      { w: size + 0.06, d: wallThick + 0.04, x: 0, z: size / 2 - wallThick / 2 },
      { w: size + 0.06, d: wallThick + 0.04, x: 0, z: -size / 2 + wallThick / 2 },
      { w: wallThick + 0.04, d: size - wallThick * 2, x: -size / 2 + wallThick / 2, z: 0 },
      { w: wallThick + 0.04, d: size - wallThick * 2, x: size / 2 - wallThick / 2, z: 0 },
    ];
    for (const rp of rimParts) {
      const rMesh = new THREE.Mesh(this.track(new THREE.BoxGeometry(rp.w, 0.08, rp.d)), goldMat);
      rMesh.position.set(rp.x, height, rp.z);
      this.giftGroup.add(rMesh);
    }

    const bottomTrim = new THREE.Mesh(this.track(new THREE.BoxGeometry(2.98, 0.16, 2.98)), goldMat);
    bottomTrim.position.y = 0.08;
    bottomTrim.name = 'giftBox';
    this.giftGroup.add(bottomTrim);

    const cornerGeo = this.track(new THREE.BoxGeometry(0.14, height + 0.04, 0.14));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = new THREE.Mesh(cornerGeo, goldMat);
        corner.position.set(sx * (size / 2 - 0.02), height / 2, sz * (size / 2 - 0.02));
        corner.name = 'giftBox';
        this.giftGroup.add(corner);
      }
    }

    const rib1 = new THREE.Mesh(this.track(new THREE.BoxGeometry(size + 0.06, height + 0.02, 0.48)), ribbonMat);
    rib1.position.y = height / 2;
    rib1.name = 'giftBox';
    this.giftGroup.add(rib1);

    const rib2 = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.48, height + 0.02, size + 0.06)), ribbonMat);
    rib2.position.y = height / 2;
    rib2.name = 'giftBox';
    this.giftGroup.add(rib2);

    // Golden Heart Clasp Medallion on front of box
    const claspDisc = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.32, 0.32, 0.07, 24)), goldMat);
    claspDisc.rotation.x = Math.PI / 2;
    claspDisc.position.set(0, 1.32, size / 2 + 0.05);
    claspDisc.name = 'giftBox';
    this.giftGroup.add(claspDisc);

    const claspHeartShape = new THREE.Shape();
    claspHeartShape.moveTo(0, -0.14);
    claspHeartShape.bezierCurveTo(0.18, -0.02, 0.22, 0.16, 0.09, 0.18);
    claspHeartShape.bezierCurveTo(0.03, 0.19, 0, 0.13, 0, 0.1);
    claspHeartShape.bezierCurveTo(0, 0.13, -0.03, 0.19, -0.09, 0.18);
    claspHeartShape.bezierCurveTo(-0.22, 0.16, -0.18, -0.02, 0, -0.14);
    const claspHeartGeo = this.track(
      new THREE.ExtrudeGeometry(claspHeartShape, {
        depth: 0.04,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.012,
        bevelSegments: 2,
      }),
    );
    const claspHeartMat = this.track(
      new THREE.MeshPhysicalMaterial({ color: 0xe11d48, roughness: 0.22, clearcoat: 0.7 }),
    );
    const claspHeart = new THREE.Mesh(claspHeartGeo, claspHeartMat);
    claspHeart.position.set(0, 1.32, size / 2 + 0.085);
    claspHeart.name = 'giftBox';
    this.giftGroup.add(claspHeart);

    // Sculpted lid
    this.giftLid = new THREE.Group();
    this.giftLid.position.set(0, height, 0);

    const lidTop = new THREE.Mesh(this.track(new THREE.BoxGeometry(3.12, 0.15, 3.12)), boxMat);
    lidTop.position.y = 0.48;
    lidTop.castShadow = true;
    lidTop.name = 'giftBox';
    this.giftLid.add(lidTop);

    const lidSkirts = [
      { w: 3.12, d: 0.14, x: 0, z: 1.49 },
      { w: 3.12, d: 0.14, x: 0, z: -1.49 },
      { w: 0.14, d: 2.84, x: -1.49, z: 0 },
      { w: 0.14, d: 2.84, x: 1.49, z: 0 },
    ];
    for (const ls of lidSkirts) {
      const sMesh = new THREE.Mesh(this.track(new THREE.BoxGeometry(ls.w, 0.45, ls.d)), boxMat);
      sMesh.position.set(ls.x, 0.225, ls.z);
      sMesh.name = 'giftBox';
      this.giftLid.add(sMesh);
    }

    const lidGoldEdge = new THREE.Mesh(this.track(new THREE.BoxGeometry(3.18, 0.1, 3.18)), goldMat);
    lidGoldEdge.position.y = 0.05;
    lidGoldEdge.name = 'giftBox';
    this.giftLid.add(lidGoldEdge);

    const lidRib1 = new THREE.Mesh(this.track(new THREE.BoxGeometry(3.16, 0.58, 0.5)), ribbonMat);
    lidRib1.position.y = 0.28;
    lidRib1.name = 'giftBox';
    this.giftLid.add(lidRib1);

    const lidRib2 = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.5, 0.58, 3.16)), ribbonMat);
    lidRib2.position.y = 0.28;
    lidRib2.name = 'giftBox';
    this.giftLid.add(lidRib2);

    const loopGeo = this.track(new THREE.TorusGeometry(0.46, 0.13, 14, 28));
    for (let b = 0; b < 6; b++) {
      const angle = (b / 6) * Math.PI * 2 + Math.PI / 6;
      const loop = new THREE.Mesh(loopGeo, ribbonMat);
      loop.position.set(Math.cos(angle) * 0.44, 0.74, Math.sin(angle) * 0.44);
      loop.rotation.y = -angle;
      loop.rotation.x = 0.48;
      loop.castShadow = true;
      loop.name = 'giftBox';
      loop.userData = { angle };
      this.giftLid.add(loop);
      this.bowLoops.push(loop);
    }

    const tailGeo = this.track(new THREE.BoxGeometry(0.24, 0.04, 0.92));
    for (const dir of [-1, 1]) {
      const tail = new THREE.Mesh(tailGeo, ribbonMat);
      tail.position.set(dir * 0.36, 0.59, 0.58);
      tail.rotation.set(0.32, dir * 0.42, 0);
      tail.name = 'giftBox';
      this.giftLid.add(tail);
      this.ribbonEnds.push(tail);
    }

    this.bowKnot = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.27, 16, 16)), goldMat);
    this.bowKnot.scale.set(1.15, 0.85, 1.15);
    this.bowKnot.position.set(0, 0.67, 0);
    this.bowKnot.name = 'giftBox';
    this.giftLid.add(this.bowKnot);

    this.giftGroup.add(this.giftLid);

    this.innerGlow = new THREE.PointLight(0xfde047, 0, 11);
    this.innerGlow.position.set(0, 1.7, 0);
    this.giftGroup.add(this.innerGlow);

    this.scene.add(this.giftGroup);
    this.interactables.push(this.giftGroup);
  }

  private buildHeartMusician(): void {
    this.heartChar = new THREE.Group();
    this.heartChar.position.set(0, 0.55, 0);
    this.heartChar.scale.setScalar(0.01);

    const heartShape = new THREE.Shape();
    heartShape.moveTo(0.25, 0.25);
    heartShape.bezierCurveTo(0.25, 0.25, 0.2, 0, 0, 0);
    heartShape.bezierCurveTo(-0.3, 0, -0.3, 0.35, -0.3, 0.35);
    heartShape.bezierCurveTo(-0.3, 0.55, -0.1, 0.77, 0.25, 0.95);
    heartShape.bezierCurveTo(0.6, 0.77, 0.8, 0.55, 0.8, 0.35);
    heartShape.bezierCurveTo(0.8, 0.35, 0.8, 0, 0.5, 0);
    heartShape.bezierCurveTo(0.35, 0, 0.25, 0.25, 0.25, 0.25);

    const heartGeo = this.track(
      new THREE.ExtrudeGeometry(heartShape, {
        depth: 0.36,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.06,
        bevelSegments: 4,
        curveSegments: 16,
      }),
    );
    heartGeo.center();

    const heartMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xf43f5e,
        roughness: 0.32,
        metalness: 0.06,
        clearcoat: 0.42,
        clearcoatRoughness: 0.2,
      }),
    );
    const bodyMesh = new THREE.Mesh(heartGeo, heartMat);
    bodyMesh.rotation.z = Math.PI;
    bodyMesh.scale.set(1.4, 1.4, 1.08);
    bodyMesh.position.y = 0.78;
    bodyMesh.castShadow = true;
    this.heartChar.add(bodyMesh);

    // Cute miniature golden crown perched gently on the top lobe
    const crownMat = this.track(new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.2, metalness: 0.9 }));
    const crownBase = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.18, 0.14, 0.11, 12)), crownMat);
    crownBase.position.set(0.18, 1.42, 0.04);
    crownBase.rotation.z = -0.18;
    this.heartChar.add(crownBase);

    const eyeMat = this.track(new THREE.MeshBasicMaterial({ color: 0x0f172a }));
    const whiteMat = this.track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const cheekMat = this.track(new THREE.MeshBasicMaterial({ color: 0xfda4af }));

    const eyeWhiteGeo = this.track(new THREE.SphereGeometry(0.11, 12, 12));
    const pupilGeo = this.track(new THREE.SphereGeometry(0.072, 12, 12));
    const glintGeo = this.track(new THREE.SphereGeometry(0.025, 8, 8));
    const cheekGeo = this.track(new THREE.SphereGeometry(0.085, 10, 10));

    for (const ex of [-0.23, 0.23]) {
      const eyeWhite = new THREE.Mesh(eyeWhiteGeo, whiteMat);
      eyeWhite.scale.set(1, 1.15, 0.4);
      eyeWhite.position.set(ex, 0.9, 0.255);
      this.heartChar.add(eyeWhite);
      this.heartEyeMeshes.push(eyeWhite);

      const pupil = new THREE.Mesh(pupilGeo, eyeMat);
      pupil.scale.set(1, 1.15, 0.4);
      pupil.position.set(ex, 0.9, 0.28);
      this.heartChar.add(pupil);
      this.heartEyeMeshes.push(pupil);

      const glint = new THREE.Mesh(glintGeo, whiteMat);
      glint.position.set(ex + 0.032, 0.935, 0.305);
      this.heartChar.add(glint);

      const cheek = new THREE.Mesh(cheekGeo, cheekMat);
      cheek.scale.set(1.25, 0.65, 0.3);
      cheek.position.set(ex * 1.45, 0.72, 0.25);
      this.heartChar.add(cheek);
    }

    const mouth = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.055, 10, 10)), eyeMat);
    mouth.scale.set(1, 0.85, 0.4);
    mouth.position.set(0, 0.67, 0.275);
    this.heartChar.add(mouth);

    const limbMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffe4e6, roughness: 0.65 }));
    const shoeMat = this.track(new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.26, metalness: 0.78 }));
    const gloveMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 }));

    const legGeo = this.track(new THREE.CapsuleGeometry(0.065, 0.22, 4, 8));
    const shoeGeo = this.track(new THREE.BoxGeometry(0.19, 0.13, 0.28));

    this.heartLeftLeg = new THREE.Group();
    this.heartLeftLeg.position.set(-0.24, 0.25, 0);
    const legL = new THREE.Mesh(legGeo, limbMat);
    legL.position.y = -0.15;
    const shoeL = new THREE.Mesh(shoeGeo, shoeMat);
    shoeL.position.set(0, -0.32, 0.05);
    this.heartLeftLeg.add(legL, shoeL);
    this.heartChar.add(this.heartLeftLeg);

    this.heartRightLeg = new THREE.Group();
    this.heartRightLeg.position.set(0.24, 0.25, 0);
    const legR = new THREE.Mesh(legGeo, limbMat);
    legR.position.y = -0.15;
    const shoeR = new THREE.Mesh(shoeGeo, shoeMat);
    shoeR.position.set(0, -0.32, 0.05);
    this.heartRightLeg.add(legR, shoeR);
    this.heartChar.add(this.heartRightLeg);

    const armGeo = this.track(new THREE.CapsuleGeometry(0.06, 0.34, 4, 8));
    const gloveGeo = this.track(new THREE.SphereGeometry(0.1, 10, 10));

    this.heartLeftArm = new THREE.Group();
    this.heartLeftArm.position.set(-0.56, 0.76, 0.08);
    const armL = new THREE.Mesh(armGeo, limbMat);
    armL.position.set(-0.14, 0, 0.14);
    armL.rotation.set(Math.PI / 3, 0, -0.5);
    const gloveL = new THREE.Mesh(gloveGeo, gloveMat);
    gloveL.position.set(-0.26, 0.08, 0.3);
    this.heartLeftArm.add(armL, gloveL);
    this.heartChar.add(this.heartLeftArm);

    this.heartRightArm = new THREE.Group();
    this.heartRightArm.position.set(0.56, 0.76, 0.08);
    const armR = new THREE.Mesh(armGeo, limbMat);
    armR.position.set(0.14, 0, 0.14);
    armR.rotation.set(Math.PI / 3, 0, 0.5);
    const gloveR = new THREE.Mesh(gloveGeo, gloveMat);
    gloveR.position.set(0.26, 0.08, 0.3);
    this.heartRightArm.add(armR, gloveR);
    this.heartChar.add(this.heartRightArm);

    this.trumpetGroup = new THREE.Group();
    this.trumpetGroup.position.set(0, 0.67, 0.28);
    const brassMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.16, metalness: 0.92 }),
    );

    const mouthpiece = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.04, 0.024, 0.12, 12)), brassMat);
    mouthpiece.rotation.x = Math.PI / 2;
    mouthpiece.position.z = 0.05;
    this.trumpetGroup.add(mouthpiece);

    const mainTube = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.036, 0.046, 0.68, 12)), brassMat);
    mainTube.rotation.x = Math.PI / 2;
    mainTube.position.z = 0.42;
    this.trumpetGroup.add(mainTube);

    const bell = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.19, 0.048, 0.28, 18, 1, true)),
      this.track(
        new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          roughness: 0.16,
          metalness: 0.92,
          side: THREE.DoubleSide,
        }),
      ),
    );
    bell.rotation.x = Math.PI / 2;
    bell.position.z = 0.84;
    this.trumpetGroup.add(bell);

    const valveGeo = this.track(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 8));
    for (let v = 0; v < 3; v++) {
      const valve = new THREE.Mesh(valveGeo, brassMat);
      valve.position.set(0, 0.08, 0.33 + v * 0.085);
      this.trumpetGroup.add(valve);
    }

    this.heartChar.add(this.trumpetGroup);
    this.giftGroup.add(this.heartChar);
  }

  private buildEnvelope(maxAniso: number): void {
    this.envelopeGroup = new THREE.Group();
    this.envelopeGroup.position.set(0, 3.4, 0.7);
    this.envelopeGroup.scale.setScalar(0.001);
    this.envelopeGroup.visible = false;

    const envMat = this.track(new THREE.MeshStandardMaterial({ color: 0xfff8f1, roughness: 0.45 }));
    const envPocketMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffe4e6, roughness: 0.4 }));
    const flapMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xfda4af, roughness: 0.4, side: THREE.DoubleSide }),
    );
    const cardTex = this.track(createEnvelopeCardTexture(maxAniso));
    const cardMat = this.track(new THREE.MeshStandardMaterial({ map: cardTex, color: 0xffffff, roughness: 0.4 }));
    const sealMat = this.track(new THREE.MeshStandardMaterial({ color: 0xbe123c, roughness: 0.28, metalness: 0.28 }));

    const envBody = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.84, 0.54, 0.032)), envMat);
    envBody.name = 'envelope';
    this.envelopeGroup.add(envBody);

    const pocket = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.842, 0.32, 0.036)), envPocketMat);
    pocket.position.set(0, -0.11, 0.004);
    pocket.name = 'envelope';
    this.envelopeGroup.add(pocket);

    this.envelopePaper = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.76, 0.5, 0.015)), cardMat);
    this.envelopePaper.position.set(0, 0.01, 0.016);
    this.envelopePaper.name = 'envelope';
    this.envelopeGroup.add(this.envelopePaper);

    this.envelopeFlap = new THREE.Group();
    this.envelopeFlap.position.set(0, 0.27, 0.025);

    const flapShape = new THREE.Shape();
    flapShape.moveTo(-0.42, 0);
    flapShape.lineTo(0.42, 0);
    flapShape.lineTo(0, -0.27);
    flapShape.closePath();

    const flapMesh = new THREE.Mesh(this.track(new THREE.ShapeGeometry(flapShape)), flapMat);
    flapMesh.name = 'envelope';
    this.envelopeFlap.add(flapMesh);

    this.envelopeSeal = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.068, 0.068, 0.02, 18)), sealMat);
    this.envelopeSeal.rotation.x = Math.PI / 2;
    this.envelopeSeal.position.set(0, -0.23, 0.014);
    this.envelopeSeal.name = 'envelope';
    this.envelopeFlap.add(this.envelopeSeal);

    this.envelopeGroup.add(this.envelopeFlap);
    this.scene.add(this.envelopeGroup);
    this.interactables.push(this.envelopeGroup);
  }

  /** Articulated, plush-textured, beveled multi-part Cubito characters */
  private buildCubitos(maxAniso: number): void {
    const bodyColors = [0xffccd5, 0xfde68a, 0xbfdbfe, 0xddd6fe, 0xbef264, 0xfed7aa];
    const hatHexColors = ['#f43f5e', '#8b5cf6', '#0ea5e9', '#f59e0b', '#ec4899', '#10b981'];
    const hatColors = [0xf43f5e, 0x8b5cf6, 0x0ea5e9, 0xf59e0b, 0xec4899, 0x10b981];

    const plushMaps = createPlushFabricMaps(maxAniso);
    this.track(plushMaps.bumpMap);
    this.track(plushMaps.roughnessMap);

    const shadowTex = this.track(createContactShadowTexture());
    const shadowMat = this.track(
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.72, depthWrite: false }),
    );
    const shadowGeo = this.track(new THREE.PlaneGeometry(1.78, 1.78));

    // Rounded-bevel sculpted cubito torso
    const roundedShape = createRoundedSquareShape(0.96, 0.16);
    const bodyGeo = this.track(
      new THREE.ExtrudeGeometry(roundedShape, {
        depth: 0.88,
        bevelEnabled: true,
        bevelThickness: 0.11,
        bevelSize: 0.09,
        bevelSegments: 3,
      }),
    );
    bodyGeo.center();

    const eyeGeo = this.track(new THREE.SphereGeometry(0.085, 10, 10));
    const shineGeo = this.track(new THREE.SphereGeometry(0.028, 8, 8));
    const cheekGeo = this.track(new THREE.SphereGeometry(0.078, 10, 10));
    const smileGeo = this.track(new THREE.TorusGeometry(0.085, 0.02, 8, 16, Math.PI));

    const coneGeo = this.track(new THREE.ConeGeometry(0.42, 0.84, 14));
    const brimGeo = this.track(new THREE.TorusGeometry(0.41, 0.055, 10, 22));
    const pomGeo = this.track(new THREE.SphereGeometry(0.135, 12, 12));

    const armGeo = this.track(new THREE.CapsuleGeometry(0.082, 0.36, 4, 8));
    armGeo.translate(0, -0.18, 0); // Pivot at shoulder!
    const mittenGeo = this.track(new THREE.SphereGeometry(0.115, 10, 10));

    const legGeo = this.track(new THREE.CapsuleGeometry(0.085, 0.24, 4, 8));
    legGeo.translate(0, -0.12, 0); // Pivot at hip!
    const shoeGeo = this.track(new THREE.BoxGeometry(0.24, 0.16, 0.34));

    const bowWingGeo = this.track(new THREE.ConeGeometry(0.1, 0.16, 8));

    const stickGeo = this.track(new THREE.CylinderGeometry(0.03, 0.03, 1.25));
    const planeGeo = this.track(new THREE.PlaneGeometry(1.98, 0.98));
    const boardGeo = this.track(new THREE.BoxGeometry(2.02, 1.02, 0.03));

    const eyeMat = this.track(new THREE.MeshBasicMaterial({ color: 0x1e293b }));
    const shineMat = this.track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const cheekMat = this.track(new THREE.MeshBasicMaterial({ color: 0xfb7185 }));
    const pomMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }));
    const goldBrimMat = this.track(new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.24, metalness: 0.85 }));
    const stickMat = this.track(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.52 }));
    const boardBorderMat = this.track(new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.45 }));

    for (let i = 0; i < 6; i++) {
      const root = new THREE.Group();
      const bodyGroup = new THREE.Group();
      root.add(bodyGroup);

      const bodyMat = this.track(
        new THREE.MeshStandardMaterial({
          color: bodyColors[i],
          bumpMap: plushMaps.bumpMap,
          bumpScale: 0.015,
          roughnessMap: plushMaps.roughnessMap,
          roughness: 0.78,
          metalness: 0.02,
        }),
      );
      const hatTex = this.track(createHatStripeTexture(hatHexColors[i], maxAniso));
      const hatMat = this.track(
        new THREE.MeshStandardMaterial({
          map: hatTex,
          color: 0xffffff,
          roughness: 0.45,
          metalness: 0.04,
        }),
      );
      const accentMat = this.track(
        new THREE.MeshStandardMaterial({
          color: hatColors[i],
          roughness: 0.35,
          metalness: 0.08,
        }),
      );

      // Sculpted plush torso
      const torso = new THREE.Mesh(bodyGeo, bodyMat);
      torso.position.y = 0.82;
      torso.castShadow = true;
      torso.name = `cubito_${i}`;
      bodyGroup.add(torso);

      // Cute bow-tie accent on chest
      const bowGroup = new THREE.Group();
      bowGroup.position.set(0, 0.44, 0.56);
      const bowL = new THREE.Mesh(bowWingGeo, accentMat);
      bowL.rotation.z = -Math.PI / 2;
      bowL.position.x = -0.07;
      const bowR = new THREE.Mesh(bowWingGeo, accentMat);
      bowR.rotation.z = Math.PI / 2;
      bowR.position.x = 0.07;
      const bowCenter = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.048, 8, 8)), goldBrimMat);
      bowGroup.add(bowL, bowR, bowCenter);
      bodyGroup.add(bowGroup);

      // Expressive face with blinking eyes, catchlights, rosy cheeks & smile
      const eyeMeshes: THREE.Mesh[] = [];
      for (const xPos of [-0.25, 0.25]) {
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.scale.set(0.95, 1.15, 0.45);
        eye.position.set(xPos, 0.9, 0.555);
        bodyGroup.add(eye);
        eyeMeshes.push(eye);

        const shine = new THREE.Mesh(shineGeo, shineMat);
        shine.position.set(xPos + 0.032, 0.935, 0.585);
        bodyGroup.add(shine);

        const cheek = new THREE.Mesh(cheekGeo, cheekMat);
        cheek.scale.set(1.25, 0.65, 0.35);
        cheek.position.set(xPos * 1.4, 0.72, 0.555);
        bodyGroup.add(cheek);
      }

      const smile = new THREE.Mesh(smileGeo, eyeMat);
      smile.rotation.z = Math.PI;
      smile.position.set(0, 0.74, 0.56);
      bodyGroup.add(smile);

      // Striped party hat with gold brim & fluffy pom-pom
      const hatPivot = new THREE.Group();
      hatPivot.position.set(0, 1.38, 0);
      hatPivot.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.12;

      const cone = new THREE.Mesh(coneGeo, hatMat);
      cone.position.y = 0.42;
      cone.castShadow = true;
      hatPivot.add(cone);

      const brim = new THREE.Mesh(brimGeo, goldBrimMat);
      brim.rotation.x = Math.PI / 2;
      brim.position.y = 0.02;
      hatPivot.add(brim);

      const pom = new THREE.Mesh(pomGeo, pomMat);
      pom.position.y = 0.88;
      hatPivot.add(pom);
      bodyGroup.add(hatPivot);

      // Articulated shoulder-pivoted arms with rounded mitten hands
      const leftArmPivot = new THREE.Group();
      leftArmPivot.position.set(-0.62, 0.88, 0.04);
      const armL = new THREE.Mesh(armGeo, bodyMat);
      const mittenL = new THREE.Mesh(mittenGeo, pomMat);
      mittenL.position.y = -0.38;
      leftArmPivot.add(armL, mittenL);
      bodyGroup.add(leftArmPivot);

      const rightArmPivot = new THREE.Group();
      rightArmPivot.position.set(0.62, 0.88, 0.04);
      const armR = new THREE.Mesh(armGeo, bodyMat);
      const mittenR = new THREE.Mesh(mittenGeo, pomMat);
      mittenR.position.y = -0.38;
      rightArmPivot.add(armR, mittenR);
      bodyGroup.add(rightArmPivot);

      // Articulated hip-pivoted legs & shoes
      const leftLegPivot = new THREE.Group();
      leftLegPivot.position.set(-0.26, 0.32, 0);
      const legL = new THREE.Mesh(legGeo, bodyMat);
      const shoeL = new THREE.Mesh(shoeGeo, accentMat);
      shoeL.position.set(0, -0.24, 0.06);
      leftLegPivot.add(legL, shoeL);
      root.add(leftLegPivot);

      const rightLegPivot = new THREE.Group();
      rightLegPivot.position.set(0.26, 0.32, 0);
      const legR = new THREE.Mesh(legGeo, bodyMat);
      const shoeR = new THREE.Mesh(shoeGeo, accentMat);
      shoeR.position.set(0, -0.24, 0.06);
      rightLegPivot.add(legR, shoeR);
      root.add(rightLegPivot);

      // Banner sign attached to bodyGroup so it sways & bounces naturally
      const bannerGroup = new THREE.Group();
      bannerGroup.position.set(0, 2.02, 0.16);
      bannerGroup.scale.setScalar(0.001);

      const stickL = new THREE.Mesh(stickGeo, stickMat);
      stickL.position.set(-0.68, -0.32, 0);
      bannerGroup.add(stickL);

      const stickR = new THREE.Mesh(stickGeo, stickMat);
      stickR.position.set(0.68, -0.32, 0);
      bannerGroup.add(stickR);

      const tex = this.track(createBannerTexture(BANNER_MESSAGES[i], maxAniso));
      const signMat = this.track(new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: 0.45 }));

      const signFront = new THREE.Mesh(planeGeo, signMat);
      signFront.position.set(0, 0.28, 0.02);
      const signBack = new THREE.Mesh(planeGeo, signMat);
      signBack.position.set(0, 0.28, -0.02);
      signBack.rotation.y = Math.PI;
      const signBoard = new THREE.Mesh(boardGeo, boardBorderMat);
      signBoard.position.set(0, 0.28, 0);

      bannerGroup.add(signBoard, signFront, signBack);
      bodyGroup.add(bannerGroup);

      const startPos = computeCarryPosition(i, -14);
      root.position.set(startPos.x, 0, startPos.z);
      root.rotation.y = Math.PI / 2;

      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.set(startPos.x, 0.02, startPos.z);
      this.scene.add(shadow);

      const danceTarget = computeCubitoDanceTarget(i, 6);

      this.scene.add(root);
      this.interactables.push(root);

      this.cubitos.push({
        root,
        bodyGroup,
        hatPivot,
        leftArmPivot,
        rightArmPivot,
        leftLegPivot,
        rightLegPivot,
        eyeMeshes,
        bannerGroup,
        shadow,
        jumpProgress: -1,
        blinkOffset: i * 0.72,
        baseX: computeCarryPosition(i, 0).x,
        baseZ: computeCarryPosition(i, 0).z,
        targetX: danceTarget.x,
        targetZ: danceTarget.z,
        targetYaw: danceTarget.yaw,
      });
    }
  }

  private buildBalloons(): void {
    const colors = [0xf43f5e, 0xfbbf24, 0xa855f7, 0x38bdf8, 0xfb7185, 0x34d399];
    const sphereGeo = this.track(new THREE.SphereGeometry(0.75, 24, 24));
    const knotGeo = this.track(new THREE.ConeGeometry(0.13, 0.2, 12));
    const stringGeo = this.track(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, -0.94, 0),
        new THREE.Vector3(0.06, -1.9, 0.04),
        new THREE.Vector3(0, -2.9, 0),
      ]),
    );
    const stringMat = this.track(
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72 }),
    );

    const balloonMats = colors.map((col) =>
      this.track(
        new THREE.MeshPhysicalMaterial({
          color: col,
          roughness: 0.2,
          metalness: 0.05,
          clearcoat: 0.85,
          clearcoatRoughness: 0.14,
        }),
      ),
    );

    for (let i = 0; i < 16; i++) {
      const bGroup = new THREE.Group();
      const mat = balloonMats[i % balloonMats.length];
      const color = colors[i % colors.length];

      const sphere = new THREE.Mesh(sphereGeo, mat);
      sphere.scale.set(1, 1.22, 1);
      sphere.castShadow = !this.isSoftwareGl;
      sphere.name = 'balloon';
      bGroup.add(sphere);

      const knot = new THREE.Mesh(knotGeo, mat);
      knot.position.y = -0.92;
      bGroup.add(knot);

      const line = new THREE.Line(stringGeo, stringMat);
      bGroup.add(line);

      const arcAngle = -Math.PI * 0.15 - (i / 15) * Math.PI * 1.7 + Math.PI * 0.5;
      const rad = 7.8 + (i % 3) * 2.6 + Math.random() * 1.4;
      const bx = Math.cos(arcAngle) * rad;
      const bz = Math.sin(arcAngle) * rad;
      const safeZ = bz > 3.2 && Math.abs(bx) < 6.4 ? -Math.abs(bz) : bz;
      const baseY = 5.6 + (i % 4) * 1.1 + Math.random() * 0.8;
      bGroup.position.set(bx, baseY, safeZ);

      this.scene.add(bGroup);
      this.interactables.push(bGroup);

      this.balloons.push({
        group: bGroup,
        hitMesh: sphere,
        baseY,
        phase: Math.random() * Math.PI * 2,
        color,
        active: true,
      });
    }
  }

  private buildButterflies(): void {
    const palettes = [
      { main: 0xfde047, trim: 0xf59e0b },
      { main: 0xf472b6, trim: 0xdb2777 },
      { main: 0x38bdf8, trim: 0x0284c7 },
      { main: 0xc084fc, trim: 0x7e22ce },
      { main: 0xfb923c, trim: 0xea580c },
    ];

    const bodyMat = this.track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 }));
    const thoraxGeo = this.track(new THREE.CylinderGeometry(0.024, 0.02, 0.28, 6));
    const antGeo = this.track(new THREE.CylinderGeometry(0.005, 0.005, 0.14, 4));
    const upperGeo = this.track(new THREE.CircleGeometry(0.22, 12));
    const spotGeo = this.track(new THREE.CircleGeometry(0.08, 10));
    const lowerGeo = this.track(new THREE.CircleGeometry(0.15, 10));

    const palMats = palettes.map((pal) => ({
      main: this.track(new THREE.MeshStandardMaterial({ color: pal.main, side: THREE.DoubleSide, roughness: 0.4 })),
      trim: this.track(new THREE.MeshStandardMaterial({ color: pal.trim, side: THREE.DoubleSide, roughness: 0.45 })),
    }));

    for (let i = 0; i < 22; i++) {
      const bf = new THREE.Group();
      const mats = palMats[i % palMats.length];

      const thorax = new THREE.Mesh(thoraxGeo, bodyMat);
      thorax.rotation.x = Math.PI / 2;
      bf.add(thorax);

      for (const side of [-1, 1]) {
        const ant = new THREE.Mesh(antGeo, bodyMat);
        ant.position.set(side * 0.03, 0.06, 0.16);
        ant.rotation.set(0.5, 0, -side * 0.3);
        bf.add(ant);
      }

      const createWing = (mirror: number): THREE.Group => {
        const pivot = new THREE.Group();
        const upper = new THREE.Mesh(upperGeo, mats.main);
        upper.scale.set(1.25, 0.85, 1);
        upper.rotation.x = Math.PI / 2;
        upper.position.set(0.22 * mirror, 0, 0.06);

        const spot = new THREE.Mesh(spotGeo, mats.trim);
        spot.rotation.x = Math.PI / 2;
        spot.position.set(0.24 * mirror, 0.005, 0.06);

        const lower = new THREE.Mesh(lowerGeo, mats.trim);
        lower.scale.set(1.1, 0.9, 1);
        lower.rotation.x = Math.PI / 2;
        lower.position.set(0.15 * mirror, 0, -0.1);

        pivot.add(upper, spot, lower);
        return pivot;
      };

      const leftWing = createWing(1);
      const rightWing = createWing(-1);
      bf.add(leftWing, rightWing);

      const angle = (i / 22) * Math.PI * 2;
      const rad = 5.6 + Math.random() * 9.5;
      const yBase = 1.2 + Math.random() * 2.1;
      bf.position.set(Math.cos(angle) * rad, yBase, Math.sin(angle) * rad);

      this.scene.add(bf);
      this.butterflies.push({
        group: bf,
        leftWing,
        rightWing,
        angle,
        radius: rad,
        speed: 0.28 + Math.random() * 0.35,
        yBase,
        flapOffset: Math.random() * 10,
      });
    }
  }

  private spawnConfetti(origin: THREE.Vector3, count = 45, customColor?: number): void {
    const colors = [0xf43f5e, 0xfbbf24, 0x38bdf8, 0xa855f7, 0x34d399, 0xffffff];
    const geo = this.track(new THREE.PlaneGeometry(0.18, 0.28));

    for (let i = 0; i < count; i++) {
      const color = customColor ?? colors[Math.floor(Math.random() * colors.length)];
      const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.72;
      const speed = 0.08 + Math.random() * 0.17;

      this.scene.add(mesh);
      this.confettiParticles.push({
        mesh,
        vel: new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta) * speed,
          Math.cos(phi) * speed + 0.085,
          Math.sin(phi) * Math.sin(theta) * speed,
        ),
        rotSpeed: new THREE.Vector3(
          (Math.random() - 0.5) * 0.28,
          (Math.random() - 0.5) * 0.28,
          (Math.random() - 0.5) * 0.28,
        ),
        life: 1.0,
      });
    }
  }

  private spawnMusicNote(origin: THREE.Vector3): void {
    const noteColors = [0xfde047, 0xf472b6, 0x38bdf8, 0xc084fc];
    const color = noteColors[Math.floor(Math.random() * noteColors.length)];
    const mat = new THREE.MeshBasicMaterial({ color });
    const noteGroup = new THREE.Group();

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), mat);
    head.scale.set(1.2, 0.9, 0.8);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.32, 6), mat);
    stem.position.set(0.08, 0.15, 0);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.02), mat);
    flag.position.set(0.14, 0.28, 0);
    flag.rotation.z = -0.3;

    noteGroup.add(head, stem, flag);
    noteGroup.position.copy(origin);
    this.scene.add(noteGroup);

    this.musicNotes.push({
      group: noteGroup,
      vel: new THREE.Vector3(
        (Math.random() - 0.5) * 0.045,
        0.038 + Math.random() * 0.028,
        0.03 + Math.random() * 0.03,
      ),
      life: 1.0,
    });
  }

  private setPhase(next: ScenePhase): void {
    if (this.phase === next) return;
    this.phase = next;
    this.phaseTime = 0;
    this.callbacks.onPhaseChange?.(next);
  }

  private setCameraGoal(presetKey: keyof typeof CAMERA_PRESETS): void {
    const preset = CAMERA_PRESETS[presetKey];
    this.camGoalPos.set(preset.position.x, preset.position.y, preset.position.z);
    this.camGoalTarget.set(preset.target.x, preset.target.y, preset.target.z);
    this.cameraAnimating = true;
  }

  public startSequence(): void {
    if (this.phase !== 'waiting') return;
    this.setPhase('carrying');
    this.setCameraGoal('arrival');
    this.audio.startAmbient();
    this.audio.playBirthdayMelody(false);
  }

  public replaySequence(): void {
    this.letterUnlocked = false;
    this.giftGroup.position.set(-14, 1.5, 0);
    this.giftShadow.position.set(-14, 0.02, 0);
    this.giftLid.position.set(0, 2.3, 0);
    this.giftLid.rotation.set(0, 0, 0);
    this.innerGlow.intensity = 0;

    for (const loop of this.bowLoops) {
      const a = loop.userData.angle as number;
      loop.position.set(Math.cos(a) * 0.44, 0.74, Math.sin(a) * 0.44);
      loop.scale.setScalar(1);
    }
    this.ribbonEnds.forEach((tail, idx) => {
      const dir = idx === 0 ? -1 : 1;
      tail.position.set(dir * 0.36, 0.59, 0.58);
      tail.scale.setScalar(1);
    });
    this.bowKnot.scale.setScalar(1);

    this.heartChar.position.set(0, 0.55, 0);
    this.heartChar.scale.setScalar(0.01);
    this.heartChar.rotation.set(0, 0, 0);
    this.trumpetGroup.scale.setScalar(1);

    this.envelopeGroup.visible = false;
    this.envelopeGroup.scale.setScalar(0.001);
    this.envelopeFlap.rotation.set(0, 0, 0);
    this.envelopePaper.position.set(0, 0.01, 0.016);
    this.envelopeSeal.scale.setScalar(1);

    this.cubitos.forEach((c, i) => {
      const carry = computeCarryPosition(i, -14);
      c.root.position.set(carry.x, 0, carry.z);
      c.root.rotation.set(0, Math.PI / 2, 0);
      c.bodyGroup.position.set(0, 0, 0);
      c.bodyGroup.rotation.set(0, 0, 0);
      c.bodyGroup.scale.set(1, 1, 1);
      c.shadow.position.set(carry.x, 0.02, carry.z);
      c.bannerGroup.scale.setScalar(0.001);
    });

    this.setPhase('carrying');
    this.setCameraGoal('arrival');
    this.audio.playBirthdayMelody(false);
  }

  public triggerGiftOpen(): void {
    if (this.letterUnlocked) {
      this.callbacks.onLetterReady?.();
      return;
    }
    if (!canTriggerGiftOpen(this.phase)) return;

    this.setPhase('opening');
    this.setCameraGoal('giftClose');
  }

  public resetCamera(): void {
    this.setCameraGoal('arrival');
  }

  private bindEvents(): void {
    const canvas = this.renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      this.pointerDownPos.x = e.clientX;
      this.pointerDownPos.y = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (dist > 8) return;
      this.handleRaycastClick(e.clientX, e.clientY);
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - this.lastHoverCheck < 55) return;
      this.lastHoverCheck = now;

      const hit = this.pickInteractable(e.clientX, e.clientY);
      canvas.style.cursor = hit ? 'pointer' : 'grab';
    };

    const onResize = () => {
      if (this.disposed) return;
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);
    };

    const onContextRestored = () => {
      this.startLoop();
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);
    window.addEventListener('resize', onResize);

    this.track({
      dispose: () => {
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('webglcontextlost', onContextLost);
        canvas.removeEventListener('webglcontextrestored', onContextRestored);
        window.removeEventListener('resize', onResize);
      },
    });
  }

  private pickInteractable(clientX: number, clientY: number): THREE.Object3D | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(_mouse, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactables, true);
    for (const h of hits) {
      if (!h.object.visible) continue;
      if (h.object.name === 'balloon') {
        const b = this.balloons.find((item) => item.hitMesh === h.object);
        if (b && b.active) return h.object;
        continue;
      }
      if (h.object.name === 'envelope' && !this.envelopeGroup.visible) continue;
      if (h.object.name) return h.object;
    }
    return null;
  }

  private handleRaycastClick(clientX: number, clientY: number): void {
    const hit = this.pickInteractable(clientX, clientY);
    if (!hit) return;

    if (hit.name === 'balloon') {
      const b = this.balloons.find((item) => item.hitMesh === hit);
      if (b && b.active) {
        b.active = false;
        b.group.visible = false;
        this.audio.playBalloonPop();
        this.spawnConfetti(b.group.position, 52, b.color);
        const remaining = this.balloons.filter((item) => item.active).length;
        this.callbacks.onBalloonPop?.(remaining);
      }
      return;
    }

    if (hit.name === 'envelope') {
      if (this.letterUnlocked) {
        this.callbacks.onLetterReady?.();
      }
      return;
    }

    if (hit.name === 'giftBox') {
      this.triggerGiftOpen();
      return;
    }

    if (hit.name.startsWith('cubito_')) {
      const idx = Number.parseInt(hit.name.split('_')[1] ?? '0', 10);
      const actor = this.cubitos[idx];
      if (actor && actor.jumpProgress < 0) {
        actor.jumpProgress = 0;
        this.audio.playCubitoChime(idx);
      }
    }
  }

  private updateTimeline(dt: number, elapsed: number): void {
    this.phaseTime += dt;

    if (this.phase === 'carrying') {
      if (this.phaseTime <= 3.2) {
        const t = easeOutCubic(this.phaseTime / 3.2);
        const gx = lerp(-14, 0, t);
        const gy = lerp(1.5, 1.35, t);
        this.giftGroup.position.set(gx, gy, 0);
        this.giftShadow.position.set(gx, 0.02, 0);

        this.cubitos.forEach((c) => {
          const cx = lerp(c.baseX - 14, c.baseX, t);
          c.root.position.x = cx;
          c.root.position.z = c.baseZ;
          c.shadow.position.set(cx, 0.02, c.baseZ);
        });
      } else if (this.phaseTime <= 3.8) {
        const bt = easeOutBounce((this.phaseTime - 3.2) / 0.6);
        const gy = lerp(1.35, 0, bt);
        this.giftGroup.position.set(0, gy, 0);
        this.giftShadow.position.set(0, 0.02, 0);
      } else {
        this.giftGroup.position.set(0, 0, 0);
        this.spawnConfetti(_vec3A.set(0, 2.5, 0), 75);
        this.setPhase('dancing');
      }
    }

    if (this.phase === 'dancing') {
      const moveT = easeOutBack(Math.min(1, this.phaseTime / 1.25));
      const yawT = easeOutCubic(Math.min(1, this.phaseTime / 1.25));

      this.cubitos.forEach((c) => {
        const cx = lerp(c.baseX, c.targetX, moveT);
        const cz = lerp(c.baseZ, c.targetZ, moveT);
        c.root.position.x = cx;
        c.root.position.z = cz;
        c.root.rotation.y = lerp(Math.PI / 2, c.targetYaw, yawT);
        c.shadow.position.set(cx, 0.02, cz);

        if (this.phaseTime > 0.75) {
          const bScale = Math.max(0.001, easeOutElastic(Math.min(1, (this.phaseTime - 0.75) / 0.75)));
          c.bannerGroup.scale.setScalar(bScale);
        }
      });

      if (this.phaseTime >= 1.95) {
        this.setPhase('idle');
      }
    }

    if (this.phase === 'opening') {
      const bowT = easeOutBack(Math.min(1, this.phaseTime / 0.75));
      const bowScale = Math.max(0.01, lerp(1, 0.01, Math.min(1, this.phaseTime / 0.65)));

      this.bowLoops.forEach((loop) => {
        const a = loop.userData.angle as number;
        loop.position.set(
          lerp(Math.cos(a) * 0.44, Math.cos(a) * 1.45, bowT),
          lerp(0.74, 0.25, bowT),
          lerp(Math.sin(a) * 0.44, Math.sin(a) * 1.45, bowT),
        );
        loop.scale.setScalar(bowScale);
      });
      this.ribbonEnds.forEach((tail, idx) => {
        const dir = idx === 0 ? -1 : 1;
        tail.position.x = lerp(dir * 0.36, dir * 1.55, bowT);
        tail.position.y = lerp(0.59, 0.12, bowT);
        tail.scale.setScalar(bowScale);
      });
      this.bowKnot.scale.setScalar(bowScale);

      if (this.phaseTime >= 0.6) {
        const lidT = easeOutCubic(Math.min(1, (this.phaseTime - 0.6) / 1.0));
        this.giftLid.position.y = lerp(2.3, 4.9, lidT);
        this.giftLid.position.z = lerp(0, -2.25, lidT);
        this.giftLid.rotation.x = lerp(0, -0.82, lidT);
        this.innerGlow.intensity = lerp(0, 3.2, lidT);

        if (this.phaseTime - dt < 0.6) {
          this.spawnConfetti(_vec3A.set(0, 2.3, 0), 115);
        }
      }

      if (this.phaseTime >= 0.85) {
        const hT = Math.min(1, (this.phaseTime - 0.85) / 1.05);
        const scaleVal = Math.max(0.01, lerp(0.01, 1.35, easeOutElastic(hT)));
        this.heartChar.scale.setScalar(scaleVal);
        this.heartChar.position.y = lerp(0.55, 2.68, easeOutBack(hT));
      }

      if (this.phaseTime >= 2.05) {
        this.setPhase('trumpet');
        this.audio.playBirthdayMelody(true);
      }
    }

    if (this.phase === 'trumpet') {
      // Expressive Heart Musician trumpet choreography (body groove + arm valve motion + foot tap)
      this.heartChar.rotation.z = Math.sin(elapsed * 8.2) * 0.14;
      this.heartChar.rotation.y = Math.sin(elapsed * 4.1) * 0.25;
      this.heartLeftLeg.rotation.x = Math.sin(elapsed * 10) * 0.38;
      this.heartRightLeg.rotation.x = -Math.sin(elapsed * 10) * 0.38;
      this.heartLeftArm.rotation.x = Math.sin(elapsed * 14) * 0.08;
      this.heartRightArm.rotation.x = -Math.sin(elapsed * 14) * 0.1;
      this.trumpetGroup.rotation.z = Math.sin(elapsed * 16) * 0.08;

      if (elapsed - this.lastNoteTime > 0.3) {
        this.lastNoteTime = elapsed;
        this.trumpetGroup.getWorldPosition(_vec3A);
        _vec3A.z += 0.85;
        _vec3A.y += 0.2;
        this.spawnMusicNote(_vec3A);
      }

      if (this.phaseTime >= 4.4) {
        this.envelopeGroup.visible = true;
        this.setCameraGoal('envelopeFocus');
        this.setPhase('envelope');
      }
    }

    if (this.phase === 'envelope') {
      const tHideTrumpet = Math.min(1, this.phaseTime / 0.45);
      this.trumpetGroup.scale.setScalar(Math.max(0.001, lerp(1, 0.001, tHideTrumpet)));

      this.heartChar.rotation.z = damp(this.heartChar.rotation.z, 0, 6, dt);
      this.heartChar.rotation.y = damp(this.heartChar.rotation.y, 0, 6, dt);
      this.heartLeftLeg.rotation.x = damp(this.heartLeftLeg.rotation.x, 0, 8, dt);
      this.heartRightLeg.rotation.x = damp(this.heartRightLeg.rotation.x, 0, 8, dt);

      if (this.phaseTime <= 1.1) {
        const envT = easeOutBack(this.phaseTime / 1.1);
        const posT = easeInOutCubic(this.phaseTime / 1.1);
        this.envelopeGroup.scale.setScalar(Math.max(0.01, lerp(0.01, 2.35, envT)));
        this.envelopeGroup.position.set(0, lerp(3.4, 4.65, posT), lerp(0.7, 5.4, posT));
        this.envelopeGroup.rotation.x = lerp(0.18, -0.06, posT);
      } else if (this.phaseTime <= 1.85) {
        const flapT = easeInOutCubic((this.phaseTime - 1.1) / 0.75);
        this.envelopeFlap.rotation.x = lerp(0, -Math.PI * 0.88, flapT);
        this.envelopeSeal.scale.setScalar(Math.max(0.01, lerp(1, 0.01, Math.min(1, flapT * 1.4))));
      } else if (this.phaseTime <= 2.55) {
        const paperT = easeOutBack((this.phaseTime - 1.85) / 0.7);
        this.envelopePaper.position.y = lerp(0.01, 0.44, paperT);
      } else {
        this.letterUnlocked = true;
        this.setCameraGoal('giftClose');
        this.setPhase('letter');
        this.audio.playLetterRevealChime();
        this.callbacks.onLetterReady?.();
      }
    }
  }

  private updateActors(dt: number, elapsed: number): void {
    this.grassWindUniform.value = elapsed;

    // Gift box subtle anticipation breathing
    if (this.phase === 'idle' && !this.letterUnlocked) {
      this.giftGroup.position.y = Math.sin(elapsed * 2.4) * 0.045;
      this.giftGroup.rotation.y = Math.sin(elapsed * 1.2) * 0.04;
    } else if (
      this.phase === 'letter' ||
      this.phase === 'opening' ||
      this.phase === 'trumpet' ||
      this.phase === 'envelope'
    ) {
      this.giftGroup.rotation.y = damp(this.giftGroup.rotation.y, 0, 6, dt);
      if (this.phase === 'letter') {
        // Happy Heart Musician waving warmly beside the floating keepsake envelope
        this.heartChar.rotation.z = Math.sin(elapsed * 2.8) * 0.06;
        this.heartChar.rotation.y = Math.sin(elapsed * 1.9) * 0.12;
        this.heartLeftArm.rotation.z = 0.65 + Math.sin(elapsed * 5.2) * 0.35;
        this.heartRightArm.rotation.z = -0.25 + Math.cos(elapsed * 3.1) * 0.12;

        this.envelopeGroup.position.x = damp(this.envelopeGroup.position.x, 2.15, 4.5, dt);
        this.envelopeGroup.position.y = damp(
          this.envelopeGroup.position.y,
          3.25 + Math.sin(elapsed * 2.1) * 0.12,
          4.5,
          dt,
        );
        this.envelopeGroup.position.z = damp(this.envelopeGroup.position.z, 1.15, 4.5, dt);
        const envS = damp(this.envelopeGroup.scale.x, 1.05, 4.5, dt);
        this.envelopeGroup.scale.setScalar(envS);
      }
    }

    // Natural eye blinks on Heart Musician
    const blinkCycle = elapsed % 4.1;
    const heartBlink = blinkCycle > 3.96 ? 0.14 : 1.0;
    for (const eye of this.heartEyeMeshes) {
      eye.scale.y = heartBlink * 1.15;
    }

    // Exponential camera preset glide
    if (this.cameraAnimating) {
      this.camera.position.x = damp(this.camera.position.x, this.camGoalPos.x, 3.8, dt);
      this.camera.position.y = damp(this.camera.position.y, this.camGoalPos.y, 3.8, dt);
      this.camera.position.z = damp(this.camera.position.z, this.camGoalPos.z, 3.8, dt);

      this.controls.target.x = damp(this.controls.target.x, this.camGoalTarget.x, 4.2, dt);
      this.controls.target.y = damp(this.controls.target.y, this.camGoalTarget.y, 4.2, dt);
      this.controls.target.z = damp(this.controls.target.z, this.camGoalTarget.z, 4.2, dt);

      if (
        this.camera.position.distanceToSquared(this.camGoalPos) < 0.01 &&
        this.controls.target.distanceToSquared(this.camGoalTarget) < 0.01
      ) {
        this.cameraAnimating = false;
      }
    }

    // Clouds & ambient golden motes
    for (const cl of this.clouds) {
      cl.angle += cl.speed * dt * 0.9;
      cl.group.position.x = Math.cos(cl.angle) * cl.dist;
      cl.group.position.z = Math.sin(cl.angle) * cl.dist;
    }
    this.ambientMotes.rotation.y = elapsed * 0.045;
    this.ambientMotes.position.y = Math.sin(elapsed * 0.85) * 0.2;

    // Traveling wind-wave breeze across flowers
    for (const fl of this.flowers) {
      const gust = Math.sin(elapsed * 2.1 + fl.x * 0.35 + fl.z * 0.25 + fl.phase * 0.3);
      fl.group.rotation.z = gust * 0.095;
      fl.group.rotation.x = Math.cos(elapsed * 1.6 + fl.z * 0.3) * 0.065;
    }

    // Articulated Cubitos: walking gait -> expressive 3-style dance + blinking + spin-jumps
    this.cubitos.forEach((c, i) => {
      // Natural blinking per cubito
      const bPhase = (elapsed + c.blinkOffset) % 3.8;
      const bScale = bPhase > 3.68 ? 0.14 : 1.0;
      for (const eye of c.eyeMeshes) {
        eye.scale.y = bScale * 1.15;
      }

      if (c.jumpProgress >= 0) {
        // Celebratory spin-jump on click
        c.jumpProgress += dt * 1.85;
        if (c.jumpProgress >= 1) {
          c.jumpProgress = -1;
          c.root.position.y = 0;
          c.bodyGroup.rotation.y = 0;
        } else {
          const arc = Math.sin(c.jumpProgress * Math.PI);
          c.root.position.y = arc * 1.45;
          c.bodyGroup.rotation.y = c.jumpProgress * Math.PI * 2;
          c.leftArmPivot.rotation.z = 2.85;
          c.rightArmPivot.rotation.z = -2.85;
          c.leftLegPivot.rotation.x = -0.35 * arc;
          c.rightLegPivot.rotation.x = 0.35 * arc;
        }
        return;
      }

      if (this.phase === 'carrying') {
        const walk = computeCubitoWalkPose(elapsed, i);
        c.root.position.y = walk.bodyBob;
        c.bodyGroup.rotation.z = walk.bodyRoll;
        c.bodyGroup.rotation.x = walk.bodyPitch;
        c.bodyGroup.rotation.y = 0;
        c.bodyGroup.scale.set(1, 1, 1);

        c.leftLegPivot.rotation.x = walk.leftLegPitch;
        c.rightLegPivot.rotation.x = walk.rightLegPitch;
        c.leftArmPivot.rotation.x = walk.leftArmPitch;
        c.rightArmPivot.rotation.x = walk.rightArmPitch;
        c.leftArmPivot.rotation.z = -0.15;
        c.rightArmPivot.rotation.z = 0.15;
        c.hatPivot.rotation.z = -walk.bodyRoll * 1.25;
      } else if (this.phase !== 'waiting') {
        const dance = computeCubitoDancePose(elapsed, i);
        c.root.position.y = dance.bodyY;
        c.bodyGroup.rotation.z = dance.bodyRoll;
        c.bodyGroup.rotation.x = 0;
        c.bodyGroup.rotation.y = dance.bodyYawOffset;
        c.bodyGroup.scale.set(dance.squashXZ, dance.squashY, dance.squashXZ);

        c.leftArmPivot.rotation.z = damp(c.leftArmPivot.rotation.z, dance.leftArmZ, 12, dt);
        c.rightArmPivot.rotation.z = damp(c.rightArmPivot.rotation.z, dance.rightArmZ, 12, dt);
        c.leftArmPivot.rotation.x = damp(c.leftArmPivot.rotation.x, dance.leftArmX, 12, dt);
        c.rightArmPivot.rotation.x = damp(c.rightArmPivot.rotation.x, dance.rightArmX, 12, dt);

        c.leftLegPivot.rotation.x = dance.leftLegX;
        c.rightLegPivot.rotation.x = dance.rightLegX;
        c.hatPivot.rotation.z = dance.hatTiltZ;
        c.bannerGroup.rotation.z = Math.sin(elapsed * 3.1 + i) * 0.045;
      }
    });

    // Balloons
    for (const b of this.balloons) {
      if (b.active) {
        b.group.position.y = b.baseY + Math.sin(elapsed * 1.8 + b.phase) * 0.36;
        b.group.rotation.z = Math.sin(elapsed * 1.3 + b.phase) * 0.07;
        b.group.rotation.y = elapsed * 0.25 + b.phase;
      }
    }

    // Butterflies following smooth figure-8 / undulating banked paths
    for (const bf of this.butterflies) {
      const sample = computeButterflyFlight(
        elapsed,
        bf.angle,
        bf.radius,
        bf.speed,
        bf.yBase,
        bf.flapOffset,
      );
      bf.leftWing.rotation.z = sample.wingFlap;
      bf.rightWing.rotation.z = -sample.wingFlap;
      bf.group.position.set(sample.x, sample.y, sample.z);
      bf.group.rotation.set(0, sample.yaw, sample.bank);
    }

    // Music notes
    for (let i = this.musicNotes.length - 1; i >= 0; i--) {
      const n = this.musicNotes[i];
      n.group.position.addScaledVector(n.vel, dt * 60);
      n.group.rotation.y += dt * 3;
      n.life -= dt * 0.85;
      n.group.scale.setScalar(Math.max(0.01, n.life));
      if (n.life <= 0) {
        this.scene.remove(n.group);
        this.musicNotes.splice(i, 1);
      }
    }

    // Confetti
    for (let i = this.confettiParticles.length - 1; i >= 0; i--) {
      const p = this.confettiParticles[i];
      p.mesh.position.addScaledVector(p.vel, dt * 60);
      p.vel.y -= 0.0042 * dt * 60;
      p.mesh.rotation.x += p.rotSpeed.x * dt * 60;
      p.mesh.rotation.y += p.rotSpeed.y * dt * 60;
      p.mesh.rotation.z += p.rotSpeed.z * dt * 60;
      p.life -= dt * 0.48;

      if (p.mesh.position.y <= 0.05 || p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.confettiParticles.splice(i, 1);
      }
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop(): void {
    this.startPerfMs = performance.now();
    this.lastPerfMs = this.startPerfMs;

    const tick = () => {
      if (this.disposed || !this.renderer) return;
      const nowMs = performance.now();
      const rawDt = Math.max(0, (nowMs - this.lastPerfMs) / 1000);
      this.lastPerfMs = nowMs;
      const timelineDt = Math.min(rawDt, 0.35);
      const actorDt = Math.min(rawDt, 0.12);
      const elapsed = (nowMs - this.startPerfMs) / 1000;

      this.updateTimeline(timelineDt, elapsed);
      this.updateActors(actorDt, elapsed);
      this.controls.update();
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 0);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables = [];

    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
      this.envRenderTarget = null;
    }

    if (this.controls) {
      this.controls.dispose();
    }
    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement.parentNode === this.container) {
        this.container.removeChild(this.renderer.domElement);
      }
    }
  }
}

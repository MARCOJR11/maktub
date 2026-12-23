import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  COPY,
  PHOTO_SRC,
  type PhotoPhase,
  type SceneId,
} from '../lib/constants';
import {
  clamp,
  computeHeartMorphState,
  computePhotoTimeline,
  computeSpiralOffset,
  easeOutQuart,
  getParticleCounts,
  heartbeatPulse,
  heartbeatWaveProgress,
  lerp,
  mulberry32,
  sampleHeartPoint,
} from '../lib/heartMath';
import { loadAndSamplePhoto, type SampledPhotoData } from '../lib/photoSampler';
import { sampleTextPositions } from '../lib/textSampler';
import { detectWebGL } from '../lib/webglDetect';

export interface ParticleStageProps {
  activeScene: SceneId;
  opened: boolean;
  celebrating: boolean;
  reducedMotion: boolean;
  photoReplayToken: number;
  photoBoxPx: { width: number; height: number; topOffsetPx: number };
  onPhotoStateChange: (phase: PhotoPhase, overlayAlpha: number) => void;
  onPhotoDimensions: (w: number, h: number) => void;
  onWebGLStatus?: (usingFallback: boolean) => void;
}

const HEART_VERTEX_SHADER = `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  uniform float uPixelRatio;
  uniform float uPointScale;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float dist = max(1.5, -mvPosition.z);
    gl_PointSize = clamp(aSize * uPointScale * uPixelRatio / dist, 1.5, 42.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const HEART_FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;
    float halo = pow(smoothstep(0.5, 0.0, d), 2.3);
    float core = exp(-d * d * 24.0);
    vec3 col = mix(vColor, vec3(1.0, 0.88, 0.92), core * 0.36);
    float alpha = clamp((halo * 0.40 + core * 0.54) * vAlpha, 0.0, 1.0);
    gl_FragColor = vec4(col, alpha);
  }
`;

// Dedicated photo fragment shader: crisp circular discs with NORMAL blending
// so natural skin tones & dress colors NEVER wash out.
const PHOTO_VERTEX_SHADER = `
  attribute float aSize;
  attribute vec3 aColor;
  uniform float uPixelRatio;
  uniform float uPointSize;
  uniform float uOpacity;
  varying vec3 vColor;
  varying float vOpacity;

  void main() {
    vColor = aColor;
    vOpacity = uOpacity;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float dist = max(1.5, -mvPosition.z);
    gl_PointSize = clamp(aSize * uPointSize * uPixelRatio / dist, 1.8, 18.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const PHOTO_FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vOpacity;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;
    float edge = smoothstep(0.5, 0.28, d);
    gl_FragColor = vec4(vColor, edge * vOpacity);
  }
`;

const RING_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RING_FRAGMENT_SHADER = `
  uniform float uProgress;
  uniform float uStrength;
  varying vec2 vUv;

  void main() {
    vec2 centered = vUv - vec2(0.5);
    float r = length(centered) * 2.0;
    float ringPos = mix(0.42, 0.98, uProgress);
    float band = exp(-pow((r - ringPos) / 0.015, 2.0));
    float fade = smoothstep(0.0, 0.14, uProgress) * pow(1.0 - uProgress, 1.25) * uStrength;
    vec3 col = mix(vec3(0.95, 0.30, 0.52), vec3(0.98, 0.82, 0.48), uProgress);
    gl_FragColor = vec4(col, band * fade * 0.34);
  }
`;

export function ParticleStage({
  activeScene,
  opened,
  celebrating,
  reducedMotion,
  photoReplayToken,
  photoBoxPx,
  onPhotoStateChange,
  onPhotoDimensions,
  onWebGLStatus,
}: ParticleStageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fallbackCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [useFallback2D, setUseFallback2D] = useState(false);

  const propsRef = useRef({
    activeScene,
    opened,
    celebrating,
    reducedMotion,
    photoBoxPx,
    onPhotoStateChange,
    onPhotoDimensions,
    onWebGLStatus,
  });

  propsRef.current = {
    activeScene,
    opened,
    celebrating,
    reducedMotion,
    photoBoxPx,
    onPhotoStateChange,
    onPhotoDimensions,
    onWebGLStatus,
  };

  // Timestamps tracked in refs so React updates never tear down WebGL
  const openTimeRef = useRef<number | null>(null);
  const photoEnterTimeRef = useRef<number | null>(null);
  const celebTimeRef = useRef<number | null>(null);
  const explodeTimeRef = useRef<number>(-99);
  const prevSceneRef = useRef<SceneId>(activeScene);
  const prevReplayRef = useRef<number>(photoReplayToken);

  useEffect(() => {
    if (opened && openTimeRef.current === null) {
      openTimeRef.current = performance.now() / 1000;
    }
  }, [opened]);

  useEffect(() => {
    if (celebrating && celebTimeRef.current === null) {
      celebTimeRef.current = performance.now() / 1000;
    }
  }, [celebrating]);

  useEffect(() => {
    if (activeScene === 'photo' && prevSceneRef.current !== 'photo') {
      photoEnterTimeRef.current = performance.now() / 1000;
    }
    prevSceneRef.current = activeScene;
  }, [activeScene]);

  useEffect(() => {
    if (photoReplayToken !== prevReplayRef.current) {
      prevReplayRef.current = photoReplayToken;
      photoEnterTimeRef.current = performance.now() / 1000;
    }
  }, [photoReplayToken]);

  // Global gentle pointer & tap interaction for Scene 2 heart
  const pointerRef = useRef({
    x: 0,
    y: 0,
    ndcX: 0,
    ndcY: 0,
    active: false,
    lastMove: -99,
  });

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      pointerRef.current.x = e.clientX;
      pointerRef.current.y = e.clientY;
      pointerRef.current.ndcX = (e.clientX / w) * 2 - 1;
      pointerRef.current.ndcY = -(e.clientY / h) * 2 + 1;
      pointerRef.current.active = true;
      pointerRef.current.lastMove = performance.now() / 1000;
    };

    const onPointerLeave = () => {
      pointerRef.current.active = false;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
    };
  }, []);

  // Custom event to trigger heart explosion from Scene 2 tap/click
  useEffect(() => {
    const onHeartTap = () => {
      explodeTimeRef.current = performance.now() / 1000;
    };
    window.addEventListener('sevgi:heart-burst', onHeartTap);
    return () => window.removeEventListener('sevgi:heart-burst', onHeartTap);
  }, []);

  // Three.js WebGL Engine
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const caps = detectWebGL();
    if (!caps.available) {
      setUseFallback2D(true);
      propsRef.current.onWebGLStatus?.(true);
      return;
    }

    let width = window.innerWidth;
    let height = window.innerHeight;
    const isMobileInit = width < 768;
    const { heartCount, photoCount } = getParticleCounts(isMobileInit);
    const { isSoftwareGl } = caps;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setUseFallback2D(true);
      propsRef.current.onWebGLStatus?.(true);
      return;
    }

    propsRef.current.onWebGLStatus?.(false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x09060b, 0);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.domElement.setAttribute('aria-hidden', 'true');
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setUseFallback2D(true);
      propsRef.current.onWebGLStatus?.(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 100);
    const updateCameraDistance = () => {
      camera.aspect = width / height;
      // Fit 3D heart comfortably inside narrow mobile (360px) screens
      camera.position.z = width < 520 ? 8.6 : width < 900 ? 7.4 : 6.8;
      camera.updateProjectionMatrix();
    };
    updateCameraDistance();

    const rand = mulberry32(20261223);

    // Build Heart Particle Buffers (3,500 mobile / 12,000 desktop)
    const hPositions = new Float32Array(heartCount * 3);
    const hTargets = new Float32Array(heartCount * 3);
    const hScatter = new Float32Array(heartCount * 3);
    const hName = sampleTextPositions(COPY.heartName, heartCount, width < 520 ? 3.9 : 5.0);
    const hSkyHeart = new Float32Array(heartCount * 3);
    const hFireworkDirs = new Float32Array(heartCount * 3);
    const hColors = new Float32Array(heartCount * 3);
    const hSizes = new Float32Array(heartCount);
    const hAlphas = new Float32Array(heartCount);
    const hRandSeeds = new Float32Array(heartCount * 2);
    const hRepelX = new Float32Array(heartCount);
    const hRepelY = new Float32Array(heartCount);

    const palette = [
      new THREE.Color('#E11D48'), // deep crimson
      new THREE.Color('#FF2E63'), // vivid rose red
      new THREE.Color('#F472B6'), // romantic pink
      new THREE.Color('#FFC0D5'), // soft blush
      new THREE.Color('#F5C563'), // champagne gold
    ];

    for (let i = 0; i < heartCount; i++) {
      const i3 = i * 3;
      const hp = sampleHeartPoint(rand, 1.0);
      hTargets[i3] = hp.x;
      hTargets[i3 + 1] = hp.y;
      hTargets[i3 + 2] = hp.z;

      const sp = sampleHeartPoint(rand, 1.48, 0.85);
      hSkyHeart[i3] = sp.x;
      hSkyHeart[i3 + 1] = sp.y + 0.55;
      hSkyHeart[i3 + 2] = sp.z;

      // Wide screen scatter starting positions
      const scAngle = rand() * Math.PI * 2;
      const scDist = 2.8 + rand() * 5.8;
      hScatter[i3] = Math.cos(scAngle) * scDist * (width < 520 ? 0.65 : 1.15);
      hScatter[i3 + 1] = (rand() - 0.5) * 9.0;
      hScatter[i3 + 2] = (rand() - 0.5) * 6.5;

      hPositions[i3] = hScatter[i3];
      hPositions[i3 + 1] = hScatter[i3 + 1];
      hPositions[i3 + 2] = hScatter[i3 + 2];

      // Firework spherical burst direction
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      const speed = 2.2 + rand() * 4.4;
      hFireworkDirs[i3] = Math.sin(phi) * Math.cos(theta) * speed;
      hFireworkDirs[i3 + 1] = Math.sin(phi) * Math.sin(theta) * speed;
      hFireworkDirs[i3 + 2] = Math.cos(phi) * speed;

      // Curated romantic color mix: crimson core, rose glow, pink halo, gold sparkles
      const cPick = rand();
      const baseCol =
        cPick < 0.36
          ? palette[0]
          : cPick < 0.62
            ? palette[1]
            : cPick < 0.82
              ? palette[2]
              : cPick < 0.91
                ? palette[3]
                : palette[4];

      hColors[i3] = clamp(baseCol.r + (rand() - 0.5) * 0.08, 0, 1);
      hColors[i3 + 1] = clamp(baseCol.g + (rand() - 0.5) * 0.08, 0, 1);
      hColors[i3 + 2] = clamp(baseCol.b + (rand() - 0.5) * 0.08, 0, 1);

      hSizes[i] = cPick >= 0.91 ? 0.30 + rand() * 0.32 : 0.19 + rand() * 0.25;
      hAlphas[i] = 0.72 + rand() * 0.28;
      hRandSeeds[i * 2] = rand() * Math.PI * 2;
      hRandSeeds[i * 2 + 1] = rand();
    }

    const heartGeo = new THREE.BufferGeometry();
    heartGeo.setAttribute('position', new THREE.BufferAttribute(hPositions, 3));
    heartGeo.setAttribute('aColor', new THREE.BufferAttribute(hColors, 3));
    heartGeo.setAttribute('aSize', new THREE.BufferAttribute(hSizes, 1));
    heartGeo.setAttribute('aAlpha', new THREE.BufferAttribute(hAlphas, 1));

    const heartMat = new THREE.ShaderMaterial({
      uniforms: {
        uPixelRatio: { value: renderer.getPixelRatio() },
        uPointScale: { value: width < 520 ? 112.0 : 122.0 },
      },
      vertexShader: HEART_VERTEX_SHADER,
      fragmentShader: HEART_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const heartPoints = new THREE.Points(heartGeo, heartMat);
    heartPoints.frustumCulled = false;
    scene.add(heartPoints);

    // Expanding Heartbeat Light Wave Ring
    const ringGeo = new THREE.PlaneGeometry(5.8, 5.8);
    const ringMat = new THREE.ShaderMaterial({
      uniforms: {
        uProgress: { value: 0 },
        uStrength: { value: 0 },
      },
      vertexShader: RING_VERTEX_SHADER,
      fragmentShader: RING_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.z = -0.3;
    scene.add(ringMesh);

    // Photo Particle Layer (12,000 mobile / 30,000 desktop) — NORMAL blending!
    const pPositions = new Float32Array(photoCount * 3);
    const pTargets = new Float32Array(photoCount * 3);
    const pSpiralOrigin = new Float32Array(photoCount * 3);
    const pColors = new Float32Array(photoCount * 3);
    const pSizes = new Float32Array(photoCount);
    const pRand = new Float32Array(photoCount * 2);

    const photoRand = mulberry32(88421);
    for (let i = 0; i < photoCount; i++) {
      const i3 = i * 3;
      const hp = sampleHeartPoint(photoRand, 1.0);
      pSpiralOrigin[i3] = hp.x;
      pSpiralOrigin[i3 + 1] = hp.y;
      pSpiralOrigin[i3 + 2] = hp.z;
      pPositions[i3] = hp.x;
      pPositions[i3 + 1] = hp.y;
      pPositions[i3 + 2] = hp.z;
      pTargets[i3] = hp.x;
      pTargets[i3 + 1] = hp.y;
      pTargets[i3 + 2] = hp.z;
      pColors[i3] = 0.88;
      pColors[i3 + 1] = 0.25;
      pColors[i3 + 2] = 0.42;
      pSizes[i] = 1.0;
      pRand[i * 2] = photoRand() * Math.PI * 2;
      pRand[i * 2 + 1] = photoRand();
    }

    const photoGeo = new THREE.BufferGeometry();
    photoGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    photoGeo.setAttribute('aColor', new THREE.BufferAttribute(pColors, 3));
    photoGeo.setAttribute('aSize', new THREE.BufferAttribute(pSizes, 1));

    const photoMat = new THREE.ShaderMaterial({
      uniforms: {
        uPixelRatio: { value: renderer.getPixelRatio() },
        uPointSize: { value: width < 520 ? 34.0 : 28.0 },
        uOpacity: { value: 0 },
      },
      vertexShader: PHOTO_VERTEX_SHADER,
      fragmentShader: PHOTO_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending, // Additive blending explicitly OFF!
    });

    const photoPoints = new THREE.Points(photoGeo, photoMat);
    photoPoints.frustumCulled = false;
    photoPoints.visible = false;
    scene.add(photoPoints);

    let sampledPhoto: SampledPhotoData | null = null;
    let disposed = false;

    loadAndSamplePhoto(PHOTO_SRC, photoCount, 4.3)
      .then((data) => {
        if (disposed) return;
        sampledPhoto = data;
        propsRef.current.onPhotoDimensions(data.naturalWidth, data.naturalHeight);
        const colAttr = photoGeo.getAttribute('aColor') as THREE.BufferAttribute;
        const sizeAttr = photoGeo.getAttribute('aSize') as THREE.BufferAttribute;
        (colAttr.array as Float32Array).set(data.colors);
        (sizeAttr.array as Float32Array).set(data.sizes);
        pTargets.set(data.positions);
        colAttr.needsUpdate = true;
        sizeAttr.needsUpdate = true;
      })
      .catch(() => {
        // Photo overlay still loads cleanly if canvas sampling fails
      });

    // Re-sample "MAFTUNA" once Cormorant Garamond finishes loading
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (disposed) return;
        const updated = sampleTextPositions(COPY.heartName, heartCount, width < 520 ? 3.9 : 5.0);
        hName.set(updated);
      });
    }

    const onResize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      updateCameraDistance();
      const pr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(pr);
      renderer.setSize(width, height);
      heartMat.uniforms.uPixelRatio.value = pr;
      heartMat.uniforms.uPointScale.value = width < 520 ? 112.0 : 122.0;
      photoMat.uniforms.uPixelRatio.value = pr;
      photoMat.uniforms.uPointSize.value = width < 520 ? 34.0 : 28.0;
    };
    window.addEventListener('resize', onResize);

    // Pre-allocated scratch helpers (zero GC inside tick)
    let frameId = 0;
    let lastNow = performance.now() / 1000;
    let elapsed = 0;
    let smoothRotY = 0;
    let lastReportedPhase: PhotoPhase = 'idle';
    let lastReportedAlpha = -1;
    const pointerVec = new THREE.Vector3();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    }

    const tick = () => {
      if (disposed) return;

      const now = performance.now() / 1000;
      const dt = clamp(now - lastNow, 0.001, 0.06);
      lastNow = now;
      elapsed += dt;

      const {
        activeScene: curScene,
        opened: isOpened,
        celebrating: isCelebrating,
        reducedMotion: reduced,
        photoBoxPx: boxPx,
      } = propsRef.current;

      const isHeartScene = curScene === 'heart';
      const isPhotoScene = curScene === 'photo';
      const isLetterScene = curScene === 'letter';
      const isFinalScene = curScene === 'final';

      // Heartbeat envelope
      const pulse = reduced ? 0.12 : heartbeatPulse(elapsed);
      const beatScale = 1.0 + pulse * (isHeartScene || isFinalScene ? 0.115 : 0.045);

      // Update wave ring pulse during Heart / Final celebration
      const showRing = (isHeartScene && isOpened) || (isFinalScene && isCelebrating);
      if (showRing && !reduced) {
        const wProg = heartbeatWaveProgress(elapsed);
        ringMat.uniforms.uProgress.value = wProg;
        ringMat.uniforms.uStrength.value = isFinalScene ? 0.85 : 1.0;
        ringMesh.visible = true;
      } else {
        ringMesh.visible = false;
      }

      // Compute Scene 2 morph state
      const secSinceOpen = openTimeRef.current !== null ? now - openTimeRef.current : 0;
      const heartMorph = reduced
        ? { mode: 'settled' as const, scatterFactor: 0, nameFactor: 0 }
        : computeHeartMorphState(secSinceOpen);

      // Click explosion burst factor (decays over 1.7s)
      const sinceBurst = now - explodeTimeRef.current;
      const burstFactor =
        !reduced && sinceBurst >= 0 && sinceBurst < 1.85
          ? Math.sin((sinceBurst / 1.85) * Math.PI) * Math.pow(1 - sinceBurst / 1.85, 0.45)
          : 0;

      // Scene 3 Photo timeline
      const secInPhoto = photoEnterTimeRef.current !== null ? now - photoEnterTimeRef.current : 0;
      const photoTimeline =
        isPhotoScene
          ? reduced
            ? {
                phase: 'revealed' as PhotoPhase,
                spinSpeed: 0,
                spinAngleBoost: 0,
                spiralFactor: 0,
                photoFormFactor: 1,
                photoOverlayAlpha: 1,
              }
            : computePhotoTimeline(secInPhoto)
          : {
              phase: 'idle' as PhotoPhase,
              spinSpeed: 0,
              spinAngleBoost: 0,
              spiralFactor: 0,
              photoFormFactor: 0,
              photoOverlayAlpha: 0,
            };

      if (
        photoTimeline.phase !== lastReportedPhase ||
        Math.abs(photoTimeline.photoOverlayAlpha - lastReportedAlpha) > 0.04
      ) {
        lastReportedPhase = photoTimeline.phase;
        lastReportedAlpha = photoTimeline.photoOverlayAlpha;
        propsRef.current.onPhotoStateChange(photoTimeline.phase, photoTimeline.photoOverlayAlpha);
      }

      // Update world-space photo size so particles align pixel-for-pixel with golden frame
      const halfWorldH = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * camera.position.z;
      const pxToWorld = (halfWorldH * 2) / Math.max(1, height);
      const photoScaleX = sampledPhoto
        ? (boxPx.width * pxToWorld) / Math.max(0.01, sampledPhoto.worldWidth)
        : 1;
      const photoScaleY = sampledPhoto
        ? (boxPx.height * pxToWorld) / Math.max(0.01, sampledPhoto.worldHeight)
        : 1;
      const photoOffsetY = -boxPx.topOffsetPx * pxToWorld;

      // Compute pointer in world z=0 coordinates for repulsion
      const pointerRecent = pointerRef.current.active && now - pointerRef.current.lastMove < 1.2;
      pointerVec.set(pointerRef.current.ndcX, pointerRef.current.ndcY, 0.5).unproject(camera);
      const dirX = pointerVec.x - camera.position.x;
      const dirY = pointerVec.y - camera.position.y;
      const dirZ = pointerVec.z - camera.position.z;
      const tPlane = -camera.position.z / (dirZ || -0.0001);
      const ptrWX = camera.position.x + dirX * tPlane;
      const ptrWY = camera.position.y + dirY * tPlane;

      // Gentle camera sway & Y rotation
      if (isPhotoScene && photoTimeline.phase === 'spinning') {
        smoothRotY += photoTimeline.spinSpeed * dt;
      } else if (isPhotoScene && (photoTimeline.phase === 'spiral' || photoTimeline.phase === 'forming')) {
        smoothRotY = lerp(smoothRotY, Math.round(smoothRotY / (Math.PI * 2)) * Math.PI * 2, dt * 3.0);
      } else if (isHeartScene && heartMorph.nameFactor > 0.2) {
        // Keep "MAFTUNA" nicely facing forward so it is crisp and easy to read!
        smoothRotY = lerp(smoothRotY, Math.sin(elapsed * 0.4) * 0.08, dt * 4.5);
      } else {
        const targetSway = reduced ? 0 : Math.sin(elapsed * 0.48) * 0.22;
        smoothRotY = lerp(smoothRotY, targetSway, dt * 2.2);
      }

      // Compute final fireworks timeline
      const secCeleb = celebTimeRef.current !== null ? now - celebTimeRef.current : 0;
      const fireworkBurst =
        isFinalScene && isCelebrating && !reduced && secCeleb < 2.2
          ? easeOutQuart(Math.sin((secCeleb / 2.2) * Math.PI))
          : 0;
      const skyHeartBlend =
        isFinalScene && isCelebrating
          ? reduced
            ? 1
            : clamp((secCeleb - 0.85) / 1.9, 0, 1)
          : 0;

      // Update Heart Particles
      const posArr = (heartGeo.getAttribute('position') as THREE.BufferAttribute).array as Float32Array;
      const alphaArr = (heartGeo.getAttribute('aAlpha') as THREE.BufferAttribute).array as Float32Array;

      const globalHeartAlpha =
        curScene === 'intro'
          ? 0.14
          : isLetterScene
            ? 0.18
            : isPhotoScene
              ? photoTimeline.phase === 'spinning'
                ? 1.0
                : photoTimeline.phase === 'spiral'
                  ? 1.0 - photoTimeline.spiralFactor * 0.82
                  : 0.0
              : isFinalScene && !isCelebrating
                ? 0.26
                : 1.0;

      heartPoints.visible = globalHeartAlpha > 0.02;

      if (heartPoints.visible) {
        const cosR = Math.cos(smoothRotY);
        const sinR = Math.sin(smoothRotY);
        const heartYShift = isHeartScene
          ? width < 520
            ? 0.16
            : 0.10
          : isFinalScene && isCelebrating
            ? width < 520
              ? 0.92
              : 0.62
            : 0;
        const heartSizeScale = isHeartScene
          ? width < 520
            ? 0.72
            : 1.02
          : isPhotoScene
            ? 0.94
            : isLetterScene
              ? 1.25
              : 1.0;
        const skyHeartScale = width < 520 ? 0.56 : 0.88;

        for (let i = 0; i < heartCount; i++) {
          const i3 = i * 3;
          const seedAngle = hRandSeeds[i * 2];
          const seedRad = hRandSeeds[i * 2 + 1];

          let tx: number;
          let ty: number;
          let tz: number;

          if (isFinalScene && isCelebrating) {
            const bx = hSkyHeart[i3] * beatScale * skyHeartScale;
            const by = (hSkyHeart[i3 + 1] - 0.55) * beatScale * skyHeartScale + heartYShift;
            const bz = hSkyHeart[i3 + 2] * beatScale * skyHeartScale;

            const fx = hFireworkDirs[i3] * fireworkBurst * 1.45;
            const fy = hFireworkDirs[i3 + 1] * fireworkBurst * 1.45 + 0.35;
            const fz = hFireworkDirs[i3 + 2] * fireworkBurst * 1.2;

            tx = lerp(fx, bx, skyHeartBlend);
            ty = lerp(fy, by, skyHeartBlend);
            tz = lerp(fz, bz, skyHeartBlend);
          } else {
            // Blend heart -> "MAFTUNA" -> heart
            const hx = hTargets[i3] * beatScale * heartSizeScale;
            const hy = hTargets[i3 + 1] * beatScale * heartSizeScale;
            const hz = hTargets[i3 + 2] * beatScale * heartSizeScale;

            const nx = hName[i3];
            const ny = hName[i3 + 1];
            const nz = hName[i3 + 2];

            const mx = lerp(hx, nx, heartMorph.nameFactor);
            const my = lerp(hy, ny, heartMorph.nameFactor);
            const mz = lerp(hz, nz, heartMorph.nameFactor);

            // Rotate smoothly around Y axis
            const rx = mx * cosR + mz * sinR;
            const rz = -mx * sinR + mz * cosR;
            const ry = my + heartYShift;

            // Gather from wide scatter on intro -> heart
            tx = lerp(rx, hScatter[i3], heartMorph.scatterFactor);
            ty = lerp(ry, hScatter[i3 + 1], heartMorph.scatterFactor);
            tz = lerp(rz, hScatter[i3 + 2], heartMorph.scatterFactor);

            // Scene 3 spiral shatter
            if (isPhotoScene && photoTimeline.spiralFactor > 0.001) {
              const sp = computeSpiralOffset(
                tx,
                ty,
                tz,
                seedAngle,
                seedRad,
                photoTimeline.spiralFactor,
                elapsed
              );
              tx = sp.x;
              ty = sp.y;
              tz = sp.z;
            }

            // Click explosion burst
            if (burstFactor > 0.001) {
              tx += hFireworkDirs[i3] * burstFactor * 1.15;
              ty += hFireworkDirs[i3 + 1] * burstFactor * 1.15;
              tz += hFireworkDirs[i3 + 2] * burstFactor * 0.9;
            }

            // Subtle organic shimmer drift
            if (!reduced) {
              const driftAmp = isLetterScene ? 0.08 : 0.035;
              tx += Math.sin(elapsed * 1.2 + seedAngle) * driftAmp;
              ty += Math.cos(elapsed * 1.1 + seedAngle * 1.3) * driftAmp;
            }
          }

          // Pointer/touch repulsion in Scene 2
          if (isHeartScene && pointerRecent && !reduced) {
            const dx = tx - ptrWX;
            const dy = ty - ptrWY;
            const dSq = dx * dx + dy * dy;
            if (dSq < 1.25 && dSq > 0.0001) {
              const d = Math.sqrt(dSq);
              const force = (1 - d / 1.12) * 0.95;
              hRepelX[i] = lerp(hRepelX[i], (dx / d) * force, 0.35);
              hRepelY[i] = lerp(hRepelY[i], (dy / d) * force, 0.35);
            } else {
              hRepelX[i] *= 0.88;
              hRepelY[i] *= 0.88;
            }
          } else {
            hRepelX[i] *= 0.85;
            hRepelY[i] *= 0.85;
          }

          const finalX = tx + hRepelX[i];
          const finalY = ty + hRepelY[i];

          const follow = isSoftwareGl ? 0.78 : clamp(1 - Math.exp(-9.0 * dt), 0.12, 0.65);
          posArr[i3] = lerp(posArr[i3], finalX, follow);
          posArr[i3 + 1] = lerp(posArr[i3 + 1], finalY, follow);
          posArr[i3 + 2] = lerp(posArr[i3 + 2], tz, follow);

          const twinkle = reduced ? 1 : 0.78 + 0.22 * Math.sin(elapsed * 2.6 + seedAngle);
          alphaArr[i] = globalHeartAlpha * (0.72 + seedRad * 0.28) * twinkle;
        }

        (heartGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
        (heartGeo.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
      }

      // Update Photo Particle Layer (NormalBlending — faithful natural RGB colors!)
      const showPhotoParticles =
        isPhotoScene &&
        (photoTimeline.phase === 'spiral' ||
          photoTimeline.phase === 'forming' ||
          (photoTimeline.phase === 'revealed' && photoTimeline.photoOverlayAlpha < 0.99));

      photoPoints.visible = showPhotoParticles;
      if (showPhotoParticles) {
        const pPosArr = (photoGeo.getAttribute('position') as THREE.BufferAttribute).array as Float32Array;
        const form = photoTimeline.photoFormFactor;
        const spiral = photoTimeline.spiralFactor;
        const opacity =
          photoTimeline.phase === 'spiral'
            ? clamp(photoTimeline.spiralFactor * 0.95, 0, 0.95)
            : photoTimeline.phase === 'forming'
              ? 0.98
              : clamp(1 - photoTimeline.photoOverlayAlpha, 0, 1);

        photoMat.uniforms.uOpacity.value = opacity;

        for (let i = 0; i < photoCount; i++) {
          const i3 = i * 3;
          const seedAngle = pRand[i * 2];
          const seedRad = pRand[i * 2 + 1];

          const px = pTargets[i3] * photoScaleX;
          const py = pTargets[i3 + 1] * photoScaleY + photoOffsetY;
          const pz = pTargets[i3 + 2];

          const sp = computeSpiralOffset(
            pSpiralOrigin[i3],
            pSpiralOrigin[i3 + 1],
            pSpiralOrigin[i3 + 2],
            seedAngle,
            seedRad,
            spiral,
            elapsed * 0.9
          );

          pPosArr[i3] = lerp(sp.x, px, form);
          pPosArr[i3 + 1] = lerp(sp.y, py, form);
          pPosArr[i3 + 2] = lerp(sp.z, pz, form);
        }

        (photoGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      // Draw first frame promptly, then pace via afterDraw
      frameId = requestAnimationFrame(() => {
        if (!disposed) tick();
      });
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      heartGeo.dispose();
      heartMat.dispose();
      photoGeo.dispose();
      photoMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Graceful 2D Canvas Fallback if WebGL is unavailable or lost
  useEffect(() => {
    if (!useFallback2D) return;
    const canvas = fallbackCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const rand = mulberry32(77723);
    const count = width < 600 ? 1100 : 2200;
    const heartPts = Array.from({ length: count }, () => sampleHeartPoint(rand, 1.0));
    const scatterPts = Array.from({ length: count }, () => ({
      x: (rand() - 0.5) * width,
      y: (rand() - 0.5) * height,
    }));
    const cols = ['#E11D48', '#FF2E63', '#F472B6', '#F5C563', '#FFC0D5'];
    const pColors = Array.from({ length: count }, () => cols[Math.floor(rand() * cols.length)]);

    let rafId = 0;
    const start = performance.now() / 1000;

    const render2D = () => {
      const now = performance.now() / 1000;
      const elapsed = now - start;
      const { activeScene: curScene, celebrating: isCeleb, reducedMotion: reduced } = propsRef.current;

      ctx.clearRect(0, 0, width, height);

      if (curScene === 'photo') {
        propsRef.current.onPhotoStateChange('revealed', 1);
      }

      const cx = width * 0.5;
      const cy = height * 0.48;
      const pulse = reduced ? 0.1 : heartbeatPulse(elapsed);
      const scale = Math.min(width, height) * (curScene === 'final' && isCeleb ? 0.25 : 0.22) * (1 + pulse * 0.1);
      const secOpen = openTimeRef.current !== null ? now - openTimeRef.current : 0;
      const morph = reduced ? { scatterFactor: 0, nameFactor: 0 } : computeHeartMorphState(secOpen);

      const alphaBase = curScene === 'intro' || curScene === 'letter' ? 0.22 : 0.85;
      ctx.globalAlpha = alphaBase;

      for (let i = 0; i < count; i++) {
        const hp = heartPts[i];
        const sp = scatterPts[i];
        const hx = cx + hp.x * scale;
        const hy = cy - hp.y * scale;
        const x = lerp(hx, cx + sp.x, morph.scatterFactor);
        const y = lerp(hy, cy + sp.y, morph.scatterFactor);
        ctx.fillStyle = pColors[i];
        ctx.beginPath();
        ctx.arc(x, y, i % 9 === 0 ? 2.4 : 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(render2D);
    };

    rafId = requestAnimationFrame(render2D);
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [useFallback2D]);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden"
      data-testid="particle-stage"
      data-engine={useFallback2D ? 'canvas2d' : 'webgl'}
    >
      {!useFallback2D ? (
        <div ref={mountRef} className="h-full w-full" />
      ) : (
        <canvas ref={fallbackCanvasRef} className="h-full w-full" aria-hidden="true" />
      )}
    </div>
  );
}

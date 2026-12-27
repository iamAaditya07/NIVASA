import { useEffect, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';

export type ShowcaseMode = 'EXTERIOR' | 'GATE_SCAN' | 'FLOOR_PLAN';

interface PortalCanvasProps {
  heroRef: RefObject<HTMLDivElement | null>;
  showcaseRef: RefObject<HTMLDivElement | null>;
  ctaRef: RefObject<HTMLDivElement | null>;
  showcaseMode: ShowcaseMode;
}

interface PortalSceneEntry {
  anchor: RefObject<HTMLDivElement | null>;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  update: (time: number, dt: number, mouse: { x: number; y: number }, scrollRatio: number) => void;
}

export default function PortalCanvas({
  heroRef,
  showcaseRef,
  ctaRef,
  showcaseMode,
}: PortalCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modeRef = useRef<ShowcaseMode>(showcaseMode);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    modeRef.current = showcaseMode;
  }, [showcaseMode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.setClearColor(0x000000, 0);
    renderer.setScissorTest(true);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    // ==================== SCENE 1: HERO PORTAL MONOLITH ====================
    const heroScene = new THREE.Scene();
    const heroCam = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    heroCam.position.set(0, 0.15, 7.6);

    heroScene.add(new THREE.AmbientLight(0xfff7ea, 1.35));
    const heroKey = new THREE.DirectionalLight(0xfff2dc, 2.2);
    heroKey.position.set(4, 3.8, 5.5);
    heroScene.add(heroKey);

    const heroRim = new THREE.PointLight(0xe7a855, 3.8, 18);
    heroRim.position.set(-4.0, -1.2, 3.5);
    heroScene.add(heroRim);

    const heroCoreLight = new THREE.PointLight(0xe7a855, 3.6, 7);
    heroCoreLight.position.set(0, -0.35, 1.4);
    heroScene.add(heroCoreLight);

    const heroGroup = new THREE.Group();
    heroScene.add(heroGroup);

    // Outer signature circular NIVASA Portal Ring
    const outerRingGeo = track(new THREE.TorusGeometry(2.15, 0.145, 32, 128));
    const outerRingMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x234b5a,
        metalness: 0.72,
        roughness: 0.28,
        emissive: 0x0e232b,
        emissiveIntensity: 0.65,
      })
    );
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    heroGroup.add(outerRing);

    // Fine glowing amber orbital accent ring
    const accentRingGeo = track(new THREE.TorusGeometry(2.58, 0.016, 16, 140));
    const accentRingMat = track(
      new THREE.MeshBasicMaterial({ color: 0xe7a855, transparent: true, opacity: 0.62 })
    );
    const accentRing = new THREE.Mesh(accentRingGeo, accentRingMat);
    accentRing.rotation.x = Math.PI * 0.36;
    accentRing.rotation.y = Math.PI * 0.18;
    heroGroup.add(accentRing);

    // Secondary thin wireframe halo ring
    const haloRingGeo = track(new THREE.TorusGeometry(2.92, 0.011, 12, 120));
    const haloRingMat = track(
      new THREE.MeshBasicMaterial({ color: 0x234b5a, transparent: true, opacity: 0.24 })
    );
    const haloRing = new THREE.Mesh(haloRingGeo, haloRingMat);
    haloRing.rotation.x = -Math.PI * 0.3;
    heroGroup.add(haloRing);

    // Orbiting telemetry node beads
    const nodeGeo = track(new THREE.SphereGeometry(0.068, 16, 16));
    const nodeMat = track(new THREE.MeshBasicMaterial({ color: 0xe7a855 }));
    const nodeA = new THREE.Mesh(nodeGeo, nodeMat);
    nodeA.position.set(2.58, 0, 0);
    accentRing.add(nodeA);

    const nodeB = new THREE.Mesh(nodeGeo, track(new THREE.MeshBasicMaterial({ color: 0x234b5a })));
    nodeB.position.set(-2.58, 0, 0);
    accentRing.add(nodeB);

    // Sculpted 3D Minimalist NIVASA House suspended inside the portal ring
    const houseGroup = new THREE.Group();
    houseGroup.position.set(0, -0.32, 0);
    heroGroup.add(houseGroup);

    const bodyGeo = track(new THREE.BoxGeometry(1.56, 1.18, 1.05));
    const bodyMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x1e4250,
        metalness: 0.55,
        roughness: 0.35,
        emissive: 0x0b1f27,
        emissiveIntensity: 0.55,
      })
    );
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyMesh.position.y = -0.1;
    houseGroup.add(bodyMesh);

    // Crisp architectural wireframe outline hugging the house body
    const bodyEdges = track(new THREE.EdgesGeometry(bodyGeo));
    const edgeMat = track(
      new THREE.LineBasicMaterial({ color: 0xe7a855, transparent: true, opacity: 0.55 })
    );
    const bodyWire = new THREE.LineSegments(bodyEdges, edgeMat);
    bodyWire.position.copy(bodyMesh.position);
    houseGroup.add(bodyWire);

    // Signature twin-beam rounded pitched roof
    const beamGeo = track(new THREE.CylinderGeometry(0.115, 0.115, 1.38, 18));
    const roofMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x2c5f72,
        metalness: 0.65,
        roughness: 0.28,
        emissive: 0x102831,
        emissiveIntensity: 0.5,
      })
    );
    const leftRoof = new THREE.Mesh(beamGeo, roofMat);
    leftRoof.rotation.z = -Math.PI * 0.27;
    leftRoof.position.set(-0.5, 0.88, 0.04);
    houseGroup.add(leftRoof);

    const rightRoof = new THREE.Mesh(beamGeo, roofMat);
    rightRoof.rotation.z = Math.PI * 0.27;
    rightRoof.position.set(0.5, 0.88, 0.04);
    houseGroup.add(rightRoof);

    // Roof glowing underside gable ridge
    const roofBack = new THREE.Mesh(beamGeo, roofMat);
    roofBack.rotation.z = -Math.PI * 0.27;
    roofBack.position.set(-0.5, 0.88, -0.32);
    houseGroup.add(roofBack);

    const roofBackR = new THREE.Mesh(beamGeo, roofMat);
    roofBackR.rotation.z = Math.PI * 0.27;
    roofBackR.position.set(0.5, 0.88, -0.32);
    houseGroup.add(roofBackR);

    // Luminous golden amber arched doorway (exact brand echo!)
    const doorGeo = track(new THREE.CapsuleGeometry(0.21, 0.28, 12, 24));
    const doorMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xe7a855,
        emissive: 0xe7a855,
        emissiveIntensity: 1.45,
        roughness: 0.2,
      })
    );
    const doorMesh = new THREE.Mesh(doorGeo, doorMat);
    doorMesh.position.set(0, -0.36, 0.49);
    houseGroup.add(doorMesh);

    // Ambient floating dust starfield
    const dustCount = 260;
    const dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPositions[i * 3] = (Math.random() - 0.5) * 14;
      dustPositions[i * 3 + 1] = (Math.random() - 0.5) * 10;
      dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 8;
    }
    const dustGeo = track(new THREE.BufferGeometry());
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = track(
      new THREE.PointsMaterial({
        color: 0x8f6b43,
        size: 0.042,
        transparent: true,
        opacity: 0.42,
      })
    );
    const dust = new THREE.Points(dustGeo, dustMat);
    heroScene.add(dust);

    // ==================== SCENE 2: SHOWCASE 3D RESIDENCE TOWER ====================
    const towerScene = new THREE.Scene();
    const towerCam = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    towerCam.position.set(0, 1.2, 8.6);

    towerScene.add(new THREE.AmbientLight(0xfff6e8, 1.3));
    const towerKey = new THREE.DirectionalLight(0xfff0d6, 2.0);
    towerKey.position.set(5, 6, 4);
    towerScene.add(towerKey);
    const towerRim = new THREE.PointLight(0xe7a855, 3.2, 20);
    towerRim.position.set(-4, 0, 4);
    towerScene.add(towerRim);

    const towerGroup = new THREE.Group();
    towerGroup.position.y = -0.15;
    towerScene.add(towerGroup);

    // 6 stacked architectural floor slabs
    const floorCount = 6;
    const floorMeshes: THREE.Group[] = [];
    const slabGeo = track(new THREE.BoxGeometry(2.6, 0.12, 1.8));
    const slabEdgeGeo = track(new THREE.EdgesGeometry(slabGeo));
    const slabMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x234b5a,
        transparent: true,
        opacity: 0.86,
        metalness: 0.35,
        roughness: 0.42,
      })
    );
    const slabLineMat = track(
      new THREE.LineBasicMaterial({ color: 0xc98a35, transparent: true, opacity: 0.55 })
    );

    const winGeo = track(new THREE.BoxGeometry(0.28, 0.28, 0.05));
    const winMats = [
      track(new THREE.MeshBasicMaterial({ color: 0xe7a855 })),
      track(new THREE.MeshBasicMaterial({ color: 0x3c7d94 })),
      track(new THREE.MeshBasicMaterial({ color: 0xe9dfd0 })),
    ];

    for (let f = 0; f < floorCount; f++) {
      const fGroup = new THREE.Group();
      const baseY = (f - (floorCount - 1) / 2) * 0.68;
      fGroup.position.y = baseY;
      fGroup.userData.baseY = baseY;

      const slab = new THREE.Mesh(slabGeo, slabMat);
      fGroup.add(slab);
      fGroup.add(new THREE.LineSegments(slabEdgeGeo, slabLineMat));

      // Glowing room window modules along front & back facades
      for (let w = 0; w < 4; w++) {
        const wx = (w - 1.5) * 0.58;
        const matPick = (f * 3 + w) % 5 === 0 ? winMats[0] : (f + w) % 3 === 0 ? winMats[1] : winMats[2];
        const winF = new THREE.Mesh(winGeo, matPick);
        winF.position.set(wx, 0.28, 0.88);
        fGroup.add(winF);

        const winB = new THREE.Mesh(winGeo, (f + w) % 4 === 0 ? winMats[0] : winMats[2]);
        winB.position.set(wx, 0.28, -0.88);
        fGroup.add(winB);
      }

      towerGroup.add(fGroup);
      floorMeshes.push(fGroup);
    }

    // Corner structural columns
    const colGeo = track(new THREE.CylinderGeometry(0.032, 0.032, 4.15, 8));
    const colMat = track(new THREE.MeshBasicMaterial({ color: 0xe7a855, transparent: true, opacity: 0.45 }));
    for (const cx of [-1.26, 1.26]) {
      for (const cz of [-0.86, 0.86]) {
        const col = new THREE.Mesh(colGeo, colMat);
        col.position.set(cx, 0.14, cz);
        towerGroup.add(col);
      }
    }

    // Ground drafting base ring
    const baseRingGeo = track(new THREE.RingGeometry(2.05, 2.12, 72));
    const baseRingMat = track(
      new THREE.MeshBasicMaterial({ color: 0xe7a855, side: THREE.DoubleSide, transparent: true, opacity: 0.4 })
    );
    const baseRing = new THREE.Mesh(baseRingGeo, baseRingMat);
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = -1.95;
    towerGroup.add(baseRing);

    // Biometric Scan Plane (lit up in GATE_SCAN mode)
    const scanPlaneGeo = track(new THREE.BoxGeometry(3.2, 0.045, 2.4));
    const scanPlaneMat = track(
      new THREE.MeshBasicMaterial({ color: 0xe7a855, transparent: true, opacity: 0 })
    );
    const scanPlane = new THREE.Mesh(scanPlaneGeo, scanPlaneMat);
    towerGroup.add(scanPlane);

    // ==================== SCENE 3: FINAL CTA PORTAL VORTEX ====================
    const ctaScene = new THREE.Scene();
    const ctaCam = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    ctaCam.position.set(0, 0, 7.2);

    ctaScene.add(new THREE.AmbientLight(0xd9e8ee, 0.4));
    const ctaLight = new THREE.PointLight(0xe7a855, 6, 18);
    ctaLight.position.set(0, 0, 3);
    ctaScene.add(ctaLight);

    const ctaGroup = new THREE.Group();
    ctaScene.add(ctaGroup);

    const portalRings: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const r = 1.6 + i * 0.48;
      const tGeo = track(new THREE.TorusGeometry(r, i === 0 ? 0.095 : 0.022, 24, 128));
      const tMat = track(
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0x234b5a : 0xc98a35,
          transparent: true,
          opacity: i === 0 ? 0.34 : 0.22 - i * 0.03,
        })
      );
      const mesh = new THREE.Mesh(tGeo, tMat);
      mesh.position.z = -i * 0.55;
      ctaGroup.add(mesh);
      portalRings.push(mesh);
    }

    const vortexCount = 160;
    const vPos = new Float32Array(vortexCount * 3);
    for (let i = 0; i < vortexCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const rad = 1.4 + Math.random() * 2.8;
      vPos[i * 3] = Math.cos(angle) * rad;
      vPos[i * 3 + 1] = Math.sin(angle) * rad;
      vPos[i * 3 + 2] = (Math.random() - 0.5) * 4;
    }
    const vGeo = track(new THREE.BufferGeometry());
    vGeo.setAttribute('position', new THREE.BufferAttribute(vPos, 3));
    const vMat = track(
      new THREE.PointsMaterial({ color: 0xc98a35, size: 0.052, transparent: true, opacity: 0.45 })
    );
    const vortex = new THREE.Points(vGeo, vMat);
    ctaGroup.add(vortex);

    // Smooth camera lerp state for showcase modes
    let scanOpacity = 0;
    let floorSpread = 0;
    let camTargetY = 1.2;
    let camTargetZ = 8.6;

    const entries: PortalSceneEntry[] = [
      {
        anchor: heroRef,
        scene: heroScene,
        camera: heroCam,
        update: (t, _dt, mouse, scrollRatio) => {
          heroGroup.rotation.y = mouse.x * 0.42 + Math.sin(t * 0.35) * 0.22;
          heroGroup.rotation.x = -mouse.y * 0.26 + scrollRatio * 0.35;
          outerRing.rotation.z = t * 0.14;
          accentRing.rotation.z = -t * 0.32;
          accentRing.rotation.y = Math.PI * 0.18 + Math.sin(t * 0.28) * 0.25;
          haloRing.rotation.z = t * 0.12;
          houseGroup.position.y = -0.32 + Math.sin(t * 1.15) * 0.075;
          houseGroup.rotation.y = Math.sin(t * 0.5) * 0.14;
          heroCoreLight.intensity = 5.2 + Math.sin(t * 2.2) * 0.8;
          dust.rotation.y = t * 0.028 + mouse.x * 0.12;
          dust.rotation.x = mouse.y * 0.08;
        },
      },
      {
        anchor: showcaseRef,
        scene: towerScene,
        camera: towerCam,
        update: (t, _dt, mouse) => {
          const mode = modeRef.current;
          const targetSpread = mode === 'FLOOR_PLAN' ? 0.38 : 0;
          const targetScan = mode === 'GATE_SCAN' ? 0.72 : 0;
          const targetY = mode === 'FLOOR_PLAN' ? 3.2 : mode === 'GATE_SCAN' ? 0.4 : 1.15;
          const targetZ = mode === 'FLOOR_PLAN' ? 9.6 : mode === 'GATE_SCAN' ? 7.6 : 8.6;

          floorSpread += (targetSpread - floorSpread) * 0.07;
          scanOpacity += (targetScan - scanOpacity) * 0.08;
          camTargetY += (targetY - camTargetY) * 0.07;
          camTargetZ += (targetZ - camTargetZ) * 0.07;

          towerCam.position.y = camTargetY;
          towerCam.position.z = camTargetZ;
          towerCam.lookAt(0, 0, 0);

          towerGroup.rotation.y = t * 0.22 + mouse.x * 0.65;
          towerGroup.rotation.x = -mouse.y * 0.14;
          baseRing.rotation.z = -t * 0.25;

          floorMeshes.forEach((fGroup, idx) => {
            const offset = (idx - (floorCount - 1) / 2) * floorSpread;
            fGroup.position.y = (fGroup.userData.baseY as number) + offset;
          });

          scanPlaneMat.opacity = scanOpacity;
          scanPlane.position.y = Math.sin(t * 1.9) * 1.9;
        },
      },
      {
        anchor: ctaRef,
        scene: ctaScene,
        camera: ctaCam,
        update: (t, _dt, mouse) => {
          ctaGroup.rotation.y = mouse.x * 0.38;
          ctaGroup.rotation.x = -mouse.y * 0.24;
          portalRings.forEach((mesh, idx) => {
            mesh.rotation.z = t * (0.2 + idx * 0.08) * (idx % 2 === 0 ? 1 : -1);
            mesh.rotation.x = Math.sin(t * 0.4 + idx) * 0.16;
          });
          vortex.rotation.z = -t * 0.12;
        },
      },
    ];

    // Smooth pointer tracking
    const targetMouse = { x: 0, y: 0 };
    const mouse = { x: 0, y: 0 };
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      targetMouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      targetMouse.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(window.innerWidth, window.innerHeight, false);
    };
    window.addEventListener('resize', onResize, { passive: true });

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (!reducedMotion) elapsed += dt;

      mouse.x += (targetMouse.x - mouse.x) * 0.06;
      mouse.y += (targetMouse.y - mouse.y) * 0.06;

      const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const scrollRatio = window.scrollY / docH;
      const viewW = window.innerWidth;
      const viewH = window.innerHeight;

      renderer.setScissorTest(false);
      renderer.clear();
      renderer.setScissorTest(true);

      for (const entry of entries) {
        const el = entry.anchor.current;
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width < 8 || rect.height < 8) continue;
        if (rect.bottom < -40 || rect.top > viewH + 40) continue;

        const left = rect.left;
        const bottom = viewH - rect.bottom;
        const width = rect.width;
        const height = rect.height;

        entry.camera.aspect = width / height;
        entry.camera.updateProjectionMatrix();
        entry.update(elapsed, dt, mouse, scrollRatio);

        const sLeft = Math.max(0, left);
        const sBottom = Math.max(0, bottom);
        const sRight = Math.min(viewW, left + width);
        const sTop = Math.min(viewH, bottom + height);
        if (sRight <= sLeft || sTop <= sBottom) continue;

        renderer.setViewport(left, bottom, width, height);
        renderer.setScissor(sLeft, sBottom, sRight - sLeft, sTop - sBottom);
        renderer.render(entry.scene, entry.camera);
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, [heroRef, showcaseRef, ctaRef]);

  if (webglFailed) {
    return <div className="pl-canvas-layer pl-webgl-fallback" aria-hidden="true" />;
  }

  return <canvas ref={canvasRef} className="pl-canvas-layer" aria-hidden="true" />;
}

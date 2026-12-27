import { useEffect, useRef } from 'react';
import * as THREE from 'three';

/**
 * Lazy-loadable lightweight Three.js atmospheric backdrop.
 * - variant="app": subtle floating warm rings & dust behind the warm beige app shell
 * - variant="portal": glowing 3D NIVASA circular house portal ring for the Login branding panel
 */
export default function Ambient3D({
  variant = 'app',
  className = '',
}: {
  variant?: 'app' | 'portal';
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    } catch {
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, variant === 'portal' ? 2 : 1.5);
    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 0, variant === 'portal' ? 6.8 : 9);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    const group = new THREE.Group();
    scene.add(group);

    let ringA: THREE.Mesh | null = null;
    let ringB: THREE.Mesh | null = null;
    let houseGroup: THREE.Group | null = null;

    if (variant === 'portal') {
      scene.add(new THREE.AmbientLight(0xfff4e0, 0.9));
      const key = new THREE.DirectionalLight(0xe7a855, 2.2);
      key.position.set(4, 3, 5);
      scene.add(key);
      const core = new THREE.PointLight(0xe7a855, 5.2, 10);
      core.position.set(0, -0.2, 1.8);
      scene.add(core);

      ringA = new THREE.Mesh(
        track(new THREE.TorusGeometry(2.05, 0.115, 24, 110)),
        track(
          new THREE.MeshStandardMaterial({
            color: 0xf5efe6,
            metalness: 0.45,
            roughness: 0.3,
            transparent: true,
            opacity: 0.3,
          })
        )
      );
      group.add(ringA);

      ringB = new THREE.Mesh(
        track(new THREE.TorusGeometry(2.5, 0.02, 12, 110)),
        track(new THREE.MeshBasicMaterial({ color: 0xe7a855, transparent: true, opacity: 0.5 }))
      );
      ringB.rotation.x = Math.PI * 0.34;
      group.add(ringB);

      // Minimalist glowing house silhouette echoing NIVASA mark
      houseGroup = new THREE.Group();
      houseGroup.position.y = -0.25;
      const bodyGeo = track(new THREE.BoxGeometry(1.28, 0.96, 0.72));
      houseGroup.add(
        new THREE.LineSegments(
          track(new THREE.EdgesGeometry(bodyGeo)),
          track(new THREE.LineBasicMaterial({ color: 0xf5efe6, transparent: true, opacity: 0.4 }))
        )
      );

      const roofGeo = track(new THREE.CylinderGeometry(0.088, 0.088, 1.12, 14));
      const roofMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xf5efe6,
          transparent: true,
          opacity: 0.32,
          roughness: 0.35,
        })
      );
      const rL = new THREE.Mesh(roofGeo, roofMat);
      rL.rotation.z = -Math.PI * 0.27;
      rL.position.set(-0.39, 0.79, 0);
      houseGroup.add(rL);
      const rR = new THREE.Mesh(roofGeo, roofMat);
      rR.rotation.z = Math.PI * 0.27;
      rR.position.set(0.39, 0.79, 0);
      houseGroup.add(rR);

      const door = new THREE.Mesh(
        track(new THREE.CapsuleGeometry(0.165, 0.21, 8, 18)),
        track(new THREE.MeshBasicMaterial({ color: 0xe7a855, transparent: true, opacity: 0.82 }))
      );
      door.position.set(0, -0.22, 0.36);
      houseGroup.add(door);

      group.add(houseGroup);
    } else {
      // Subtle ambient rings floating quietly behind the warm beige app canvas
      ringA = new THREE.Mesh(
        track(new THREE.TorusGeometry(3.8, 0.016, 12, 120)),
        track(new THREE.MeshBasicMaterial({ color: 0x234b5a, transparent: true, opacity: 0.085 }))
      );
      ringA.position.set(2.8, 1.4, -2);
      ringA.rotation.x = Math.PI * 0.32;
      group.add(ringA);

      ringB = new THREE.Mesh(
        track(new THREE.TorusGeometry(2.7, 0.014, 12, 100)),
        track(new THREE.MeshBasicMaterial({ color: 0xc98a35, transparent: true, opacity: 0.12 }))
      );
      ringB.position.set(-3.4, -1.9, -1.5);
      ringB.rotation.y = Math.PI * 0.28;
      group.add(ringB);
    }

    const count = variant === 'portal' ? 110 : 75;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * (variant === 'portal' ? 9 : 16);
      pos[i * 3 + 1] = (Math.random() - 0.5) * (variant === 'portal' ? 8 : 11);
      pos[i * 3 + 2] = (Math.random() - 0.5) * 6;
    }
    const pGeo = track(new THREE.BufferGeometry());
    pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pMat = track(
      new THREE.PointsMaterial({
        color: variant === 'portal' ? 0xe7a855 : 0x8f6b43,
        size: variant === 'portal' ? 0.048 : 0.04,
        transparent: true,
        opacity: variant === 'portal' ? 0.55 : 0.22,
      })
    );
    const points = new THREE.Points(pGeo, pMat);
    scene.add(points);

    const resize = () => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const target = { x: 0, y: 0 };
    const mouse = { x: 0, y: 0 };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      target.x = (e.clientX / window.innerWidth) * 2 - 1;
      target.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    let rafId = 0;
    let last = performance.now();
    let t = 0;

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!reduced) t += dt;

      mouse.x += (target.x - mouse.x) * 0.05;
      mouse.y += (target.y - mouse.y) * 0.05;

      if (ringA) ringA.rotation.z = t * (variant === 'portal' ? 0.16 : 0.06);
      if (ringB) {
        ringB.rotation.z = -t * (variant === 'portal' ? 0.24 : 0.08);
        ringB.rotation.x = (variant === 'portal' ? Math.PI * 0.34 : 0.4) + Math.sin(t * 0.3) * 0.12;
      }
      if (houseGroup) {
        houseGroup.position.y = -0.25 + Math.sin(t * 1.1) * 0.08;
        houseGroup.rotation.y = mouse.x * 0.4 + Math.sin(t * 0.45) * 0.14;
      }

      group.rotation.y = mouse.x * (variant === 'portal' ? 0.28 : 0.12);
      group.rotation.x = -mouse.y * (variant === 'portal' ? 0.18 : 0.08);
      points.rotation.y = t * 0.025 + mouse.x * 0.06;

      renderer.render(scene, camera);
      if (!reduced) rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('pointermove', onMove);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [variant]);

  return <div ref={containerRef} className={`pointer-events-none ${className}`} aria-hidden="true" />;
}

import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Zero-dependency 120fps spring-damped 3D tilt & champagne spotlight hook.
 * Updates DOM transform & CSS variables inside requestAnimationFrame
 * so zero React re-renders occur during pointer movement.
 */
export function useTilt3D<T extends HTMLElement>(maxRx = 3.5, maxRy = 4.2, damping = 0.1) {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let rafId = 0;
    let active = false;
    const target = { rx: 0, ry: 0, ty: 0, sx: 50, sy: 50, so: 0 };
    const current = { rx: 0, ry: 0, ty: 0, sx: 50, sy: 50, so: 0 };

    const tick = () => {
      current.rx += (target.rx - current.rx) * damping;
      current.ry += (target.ry - current.ry) * damping;
      current.ty += (target.ty - current.ty) * damping;
      current.sx += (target.sx - current.sx) * (damping * 1.4);
      current.sy += (target.sy - current.sy) * (damping * 1.4);
      current.so += (target.so - current.so) * damping;

      el.style.transform = `perspective(1000px) translate3d(0, ${current.ty.toFixed(2)}px, 0) rotateX(${current.rx.toFixed(3)}deg) rotateY(${current.ry.toFixed(3)}deg)`;
      el.style.setProperty('--spot-x', `${current.sx.toFixed(1)}%`);
      el.style.setProperty('--spot-y', `${current.sy.toFixed(1)}%`);
      el.style.setProperty('--spot-o', current.so.toFixed(3));

      const stillMoving =
        Math.abs(target.rx - current.rx) > 0.01 ||
        Math.abs(target.ry - current.ry) > 0.01 ||
        Math.abs(target.ty - current.ty) > 0.02 ||
        Math.abs(target.so - current.so) > 0.005;

      if (active || stillMoving) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const start = () => {
      if (!rafId) rafId = requestAnimationFrame(tick);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      active = true;
      target.rx = (0.5 - py) * 2 * maxRx;
      target.ry = (px - 0.5) * 2 * maxRy;
      target.ty = -3;
      target.sx = px * 100;
      target.sy = py * 100;
      target.so = 1;
      start();
    };

    const onLeave = () => {
      active = false;
      target.rx = 0;
      target.ry = 0;
      target.ty = 0;
      target.so = 0;
      start();
    };

    el.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerleave', onLeave);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, [maxRx, maxRy, damping]);

  return ref;
}

export function TiltCard({
  children,
  className = '',
  maxRx = 3.5,
  maxRy = 4.2,
}: {
  children: ReactNode;
  className?: string;
  maxRx?: number;
  maxRy?: number;
}) {
  const ref = useTilt3D<HTMLDivElement>(maxRx, maxRy, 0.1);
  return (
    <div ref={ref} className={`nivasa-spotlight will-change-transform ${className}`}>
      {children}
    </div>
  );
}

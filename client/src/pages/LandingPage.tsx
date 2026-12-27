import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Lock,
  Menu,
  Plus,
  ScanFace,
  ShieldCheck,
  X,
} from 'lucide-react';
import '../components/landing/landing.css';
import { LandingLogo } from '../components/landing/LandingLogo';
import { MagneticButton } from '../components/landing/MagneticButton';
import type { ShowcaseMode } from '../components/landing/PortalCanvas';
import {
  FEATURES,
  FLOW_STEPS,
  MARQUEE_TOKENS,
  ROLES,
  TELEMETRY_STATS,
} from '../components/landing/data';

gsap.registerPlugin(ScrollTrigger);

const PortalCanvas = lazy(() => import('../components/landing/PortalCanvas'));

const MANIFESTO_WORDS =
  'Paper registers, scattered messages, and manual receipts belong to the past. NIVASA unifies six hostel roles inside one calm, verified living platform.'.split(
    ' '
  );

const SHOWCASE_MODES: Array<{ id: ShowcaseMode; code: string; label: string; desc: string }> = [
  {
    id: 'EXTERIOR',
    code: '01',
    label: 'Exterior',
    desc: 'Live Block-A architectural envelope with illuminated resident rooms.',
  },
  {
    id: 'GATE_SCAN',
    code: '02',
    label: 'Gate Scan',
    desc: 'Simulated biometric sweep scanning hostel entries & blocking unknown faces.',
  },
  {
    id: 'FLOOR_PLAN',
    code: '03',
    label: 'Floor Plan',
    desc: 'Exploded multi-floor projection illustrating bed allocation & ticket triage.',
  },
];

export default function LandingPage() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const heroAnchorRef = useRef<HTMLDivElement | null>(null);
  const showcaseAnchorRef = useRef<HTMLDivElement | null>(null);
  const ctaAnchorRef = useRef<HTMLDivElement | null>(null);

  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFeature, setOpenFeature] = useState<string>('02');
  const [showcaseMode, setShowcaseMode] = useState<ShowcaseMode>('EXTERIOR');
  const [activeRole, setActiveRole] = useState(ROLES[0]);
  const [progress, setProgress] = useState(0);

  // Scoped Lenis smooth scroll + GSAP ScrollTrigger animations (cleaned up on unmount)
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lenis: Lenis | null = null;
    let tickerFn: ((time: number) => void) | null = null;

    if (!reduced) {
      lenis = new Lenis({
        duration: 1.15,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
      });

      lenis.on('scroll', () => {
        ScrollTrigger.update();
      });

      tickerFn = (time: number) => {
        lenis?.raf(time * 1000);
      };
      gsap.ticker.add(tickerFn);
      gsap.ticker.lagSmoothing(0);
    }

    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 32);
      const total = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      setProgress(Math.min(1, Math.max(0, y / total)));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });

    const ctx = gsap.context(() => {
      if (reduced) return;

      // Hero entrance timeline
      gsap.from('.pl-hero-reveal', {
        y: 38,
        opacity: 0,
        duration: 1.05,
        stagger: 0.1,
        ease: 'power4.out',
        clearProps: 'transform,opacity',
      });

      // Manifesto word-by-word scroll illumination
      gsap.fromTo(
        '.pl-word',
        { opacity: 0.18 },
        {
          opacity: 1,
          stagger: 0.06,
          ease: 'none',
          scrollTrigger: {
            trigger: '.pl-manifesto',
            start: 'top 78%',
            end: 'bottom 45%',
            scrub: true,
          },
        }
      );

      // Generic scroll reveals
      gsap.utils.toArray<HTMLElement>('.pl-reveal').forEach((el) => {
        gsap.from(el, {
          y: 34,
          opacity: 0,
          duration: 0.9,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: el,
            start: 'top 86%',
            once: true,
          },
        });
      });

      // Subtle parallax drift on background glows
      gsap.to('.pl-parallax-slow', {
        y: -70,
        ease: 'none',
        scrollTrigger: {
          trigger: rootRef.current,
          start: 'top top',
          end: 'bottom bottom',
          scrub: true,
        },
      });
    }, rootRef);

    return () => {
      window.removeEventListener('scroll', onScroll);
      ctx.revert();
      if (tickerFn) gsap.ticker.remove(tickerFn);
      lenis?.destroy();
      ScrollTrigger.getAll().forEach((t) => t.kill());
    };
  }, []);

  const currentModeInfo = SHOWCASE_MODES.find((m) => m.id === showcaseMode) ?? SHOWCASE_MODES[0];

  return (
    <div ref={rootRef} className="pl-landing">
      {/* Subtle grain atmosphere */}
      <div className="pl-grain" aria-hidden="true" />

      {/* Top Scroll Progress Rail */}
      <div className="fixed inset-x-0 top-0 z-50 h-[2px] pointer-events-none">
        <div
          className="h-full origin-left bg-gradient-to-r from-[#234b5a] via-[#c98a35] to-[#e7a855]"
          style={{ transform: `scaleX(${progress})` }}
        />
      </div>

      {/* Shared Single WebGL Canvas (PortalGL architecture) */}
      <Suspense fallback={null}>
        <PortalCanvas
          heroRef={heroAnchorRef}
          showcaseRef={showcaseAnchorRef}
          ctaRef={ctaAnchorRef}
          showcaseMode={showcaseMode}
        />
      </Suspense>

      {/* ============ A. NAVIGATION ============ */}
      <header className={`pl-header ${scrolled ? 'pl-scrolled' : ''}`}>
        <div className="mx-auto flex h-18 max-w-7xl items-center justify-between px-5 sm:px-8">
          <Link to="/" className="shrink-0">
            <LandingLogo />
          </Link>

          <nav className="hidden items-center gap-8 pl-mono text-[11px] uppercase tracking-[0.14em] md:flex">
            <a href="#intro" className="pl-nav-link">
              <span className="mr-1.5 text-[#8f6b43]">01</span>Manifesto
            </a>
            <a href="#features" className="pl-nav-link">
              <span className="mr-1.5 text-[#8f6b43]">02</span>Modules
            </a>
            <a href="#showcase" className="pl-nav-link">
              <span className="mr-1.5 text-[#8f6b43]">03</span>Showcase
            </a>
            <a href="#roles" className="pl-nav-link">
              <span className="mr-1.5 text-[#8f6b43]">04</span>Roles
            </a>
          </nav>

          <div className="hidden items-center gap-4 md:flex">
            <Link
              to="/login"
              className="pl-mono text-[11px] uppercase tracking-[0.14em] text-[#564a3e] transition-colors hover:text-[#234b5a]"
            >
              Sign in
            </Link>
            <MagneticButton to="/login" className="pl-btn-primary !py-2.5 !px-5 !text-xs">
              Open Portal <ArrowUpRight className="h-3.5 w-3.5" />
            </MagneticButton>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="rounded-full border border-[#234b5a]/25 p-2 text-[#234b5a] md:hidden cursor-pointer"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Mobile full-screen menu overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-between bg-[#f5efe6]/97 px-6 py-6 backdrop-blur-xl md:hidden">
          <div className="flex items-center justify-between">
            <LandingLogo />
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-full border border-[#234b5a]/25 p-2 text-[#234b5a] cursor-pointer"
              aria-label="Close navigation menu"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="space-y-5">
            {[
              { code: '01', label: 'Manifesto', href: '#intro' },
              { code: '02', label: 'Modules', href: '#features' },
              { code: '03', label: 'Showcase', href: '#showcase' },
              { code: '04', label: 'Roles', href: '#roles' },
            ].map((item) => (
              <a
                key={item.code}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-baseline gap-4 border-b border-[#e1d7c8] pb-4 pl-display text-3xl font-bold text-[#234b5a]"
              >
                <span className="pl-mono text-xs text-[#8f6b43]">{item.code}</span>
                <span>{item.label}</span>
              </a>
            ))}
          </nav>

          <div className="space-y-3">
            <Link
              to="/login"
              onClick={() => setMobileMenuOpen(false)}
              className="pl-btn-primary w-full"
            >
              Open NIVASA Portal <ArrowUpRight className="h-4 w-4" />
            </Link>
            <p className="text-center pl-mono text-[10px] uppercase tracking-[0.16em] text-[#8a7b6b]">
              Aravali Residence · Block A
            </p>
          </div>
        </div>
      )}

      {/* ============ CONTENT LAYER ============ */}
      <div className="pl-content-layer">
        {/* ============ B. FULL-SCREEN IMMERSIVE HERO ============ */}
        <section className="pl-grid relative flex min-h-screen flex-col justify-between overflow-hidden px-5 pb-10 pt-24 sm:px-8">
          {/* Atmospheric glows */}
          <div className="pl-parallax-slow pl-glow-teal pointer-events-none absolute left-1/2 top-1/2 h-[44rem] w-[44rem] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl" />
          <div className="pl-glow-amber pointer-events-none absolute right-[8%] top-[18%] h-80 w-80 rounded-full blur-3xl" />

          {/* Top telemetry strip */}
          <div className="pl-hero-reveal relative z-10 mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 border-y border-[#e1d7c8] py-2.5 pl-mono text-[10px] uppercase tracking-[0.18em] text-[#706253]">
            <span className="inline-flex items-center gap-2 text-[#2e2720]">
              <span className="pl-pulse h-1.5 w-1.5 rounded-full bg-[#e7a855]" />
              ARAVALI RESIDENCE // BLOCK A
            </span>
            <span className="hidden sm:inline">PORTAL.OS — MULTI-HOSTEL ARCHITECTURE</span>
            <span>06 ROLES · LIVE BIOMETRIC GATE</span>
          </div>

          {/* Centerpiece asymmetric hero composition */}
          <div className="relative z-10 mx-auto grid w-full max-w-7xl flex-1 items-center gap-10 py-10 lg:grid-cols-12">
            {/* Left Expressive Editorial Typography */}
            <div className="lg:col-span-6">
              <p className="pl-hero-reveal pl-mono text-[11px] uppercase tracking-[0.22em] text-[#b07625]">
                [ Smart Hostel Living Platform ]
              </p>

              <h1 className="pl-hero-reveal pl-display mt-5 text-5xl font-bold leading-[0.94] text-[#234b5a] sm:text-7xl lg:text-[5.25rem]">
                A smarter
                <br />
                place{' '}
                <span className="bg-gradient-to-r from-[#234b5a] via-[#3c7d94] to-[#b87b29] bg-clip-text text-transparent">
                  to belong.
                </span>
              </h1>

              <p className="pl-hero-reveal mt-6 max-w-lg text-base leading-relaxed text-[#564a3e] sm:text-lg">
                NIVASA unites fees, weekly mess schedules, outpasses, live Face Recognition gate entry, maintenance, and hostel AI inside one engineered dark-grade portal.
              </p>

              <div className="pl-hero-reveal mt-9 flex flex-wrap items-center gap-4">
                <MagneticButton to="/login" className="pl-btn-primary">
                  Launch Portal <ArrowRight className="h-4 w-4" />
                </MagneticButton>
                <MagneticButton href="#showcase" className="pl-btn-ghost">
                  Explore 3D Block
                </MagneticButton>
              </div>
            </div>

            {/* Right DOM-Tracked Three.js Hero Anchor */}
            <div className="pl-hero-reveal relative flex items-center justify-center lg:col-span-6">
              <div
                ref={heroAnchorRef}
                className="pl-frame relative h-[320px] w-full max-w-[560px] rounded-2xl bg-[#fffdf9]/35 sm:h-[420px] lg:h-[500px]"
              >
                <span className="pointer-events-none absolute left-4 top-3 pl-mono text-[9px] uppercase tracking-[0.18em] text-[#8a7b6b]">
                  + SCENE.01 // PORTAL_CORE
                </span>
                <span className="pointer-events-none absolute right-4 top-3 pl-mono text-[9px] uppercase tracking-[0.18em] text-[#8f6b43]">
                  ● WEBGL TRACKED
                </span>
                <span className="pointer-events-none absolute bottom-3 left-4 pl-mono text-[9px] uppercase tracking-[0.18em] text-[#8a7b6b]">
                  MOVE CURSOR TO ORBIT
                </span>
                <span className="pointer-events-none absolute bottom-3 right-4 pl-mono text-[9px] uppercase tracking-[0.18em] text-[#8a7b6b]">
                  [01 / 03]
                </span>
              </div>
            </div>
          </div>

          {/* Scroll cue */}
          <div className="pl-hero-reveal relative z-10 mx-auto flex w-full max-w-7xl items-end justify-between">
            <div className="hidden items-center gap-6 pl-mono text-[10px] uppercase tracking-[0.16em] text-[#706253] sm:flex">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-[#b07625]" /> Backend RBAC
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ScanFace className="h-3.5 w-3.5 text-[#b07625]" /> Face ID Gate
              </span>
            </div>

            <a
              href="#intro"
              className="group ml-auto flex items-center gap-3 pl-mono text-[10px] uppercase tracking-[0.2em] text-[#564a3e] transition-colors hover:text-[#b07625]"
            >
              <span>Scroll</span>
              <span className="relative h-9 w-[1px] overflow-hidden bg-[#234b5a]/20">
                <span className="pl-scroll-indicator absolute inset-x-0 top-0 h-5 bg-[#c98a35]" />
              </span>
              <ArrowDown className="h-3.5 w-3.5" />
            </a>
          </div>
        </section>

        {/* Infinite technical marquee strip */}
        <div className="overflow-hidden border-y border-[#e1d7c8] bg-[#234b5a] py-3.5">
          <div className="pl-marquee items-center gap-12 pl-mono text-[11px] uppercase tracking-[0.22em] text-[#fcfaf6]/90">
            {[...MARQUEE_TOKENS, ...MARQUEE_TOKENS].map((token, i) => (
              <span key={i} className="inline-flex items-center gap-12 whitespace-nowrap">
                <span>{token}</span>
                <span className="h-1.5 w-1.5 rounded-full bg-[#e7a855]" />
              </span>
            ))}
          </div>
        </div>

        {/* ============ C. INTRODUCTION / EDITORIAL MANIFESTO ============ */}
        <section id="intro" className="pl-manifesto relative mx-auto max-w-7xl px-5 py-28 sm:px-8 lg:py-40">
          <div className="grid gap-8 lg:grid-cols-12">
            <div className="lg:col-span-3">
              <p className="pl-mono text-[11px] uppercase tracking-[0.2em] text-[#b07625]">
                [ 01 // Manifesto ]
              </p>
              <p className="mt-4 max-w-[200px] text-xs leading-relaxed text-[#706253]">
                Designed for speed on phones and clarity on desktop command screens.
              </p>
            </div>
            <div className="lg:col-span-9">
              <p className="pl-display text-3xl font-bold leading-[1.16] text-[#234b5a] sm:text-5xl lg:text-[3.6rem]">
                {MANIFESTO_WORDS.map((word, idx) => (
                  <span key={idx} className="pl-word inline-block mr-[0.28em]">
                    {word}
                  </span>
                ))}
              </p>

              <div className="mt-14 grid grid-cols-2 gap-6 border-t border-[#ded0bb] pt-8 sm:grid-cols-4">
                {TELEMETRY_STATS.map((stat) => (
                  <div key={stat.label}>
                    <p className="pl-display text-3xl font-bold text-[#b07625] sm:text-4xl">
                      {stat.value}
                    </p>
                    <p className="mt-1 text-xs font-semibold text-[#234b5a]">{stat.label}</p>
                    <p className="pl-mono mt-0.5 text-[9px] uppercase tracking-[0.14em] text-[#8a7b6b]">
                      {stat.note}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ============ D. FEATURES — EXPERIMENTAL EXPANDABLE INDEX ============ */}
        <section id="features" className="relative border-t border-[#e1d7c8] bg-[#ebe1d2]/45 py-24 lg:py-32">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="pl-reveal flex flex-col justify-between gap-6 pb-12 lg:flex-row lg:items-end">
              <div>
                <p className="pl-mono text-[11px] uppercase tracking-[0.2em] text-[#b07625]">
                  [ 02 // Modules ]
                </p>
                <h2 className="pl-display mt-3 text-4xl font-bold text-[#234b5a] sm:text-6xl">
                  Six core engines.
                </h2>
              </div>
              <p className="max-w-md text-sm leading-relaxed text-[#706253]">
                Click any system row below to inspect its workflow capabilities, metrics, and route scope.
              </p>
            </div>

            <div className="border-t border-[#ded0bb]">
              {FEATURES.map((f) => {
                const isOpen = openFeature === f.index;
                return (
                  <div
                    key={f.index}
                    className={`pl-feature-row ${isOpen ? 'pl-open' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFeature(isOpen ? '' : f.index)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-6 py-7 text-left sm:py-9 px-2 sm:px-4 cursor-pointer"
                    >
                      <div className="flex items-baseline gap-5 sm:gap-10 min-w-0">
                        <span
                          className={`pl-mono text-xs tracking-[0.18em] transition-colors ${
                            isOpen ? 'text-[#b07625]' : 'text-[#938574]'
                          }`}
                        >
                          {f.index}
                        </span>
                        <div className="min-w-0">
                          <span className="pl-mono block text-[10px] uppercase tracking-[0.18em] text-[#234b5a]/75">
                            {f.tag}
                          </span>
                          <span
                            className={`pl-display mt-1 block text-2xl font-bold transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] sm:text-4xl ${
                              isOpen ? 'translate-x-2 text-[#234b5a]' : 'text-[#2e2720]'
                            }`}
                          >
                            {f.title}
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-6">
                        <div className="hidden text-right sm:block">
                          <p className="pl-display text-2xl font-bold text-[#b07625]">{f.metric}</p>
                          <p className="pl-mono text-[9px] uppercase tracking-[0.14em] text-[#706253]">
                            {f.metricLabel}
                          </p>
                        </div>
                        <span
                          className={`flex h-10 w-10 items-center justify-center rounded-full border transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                            isOpen
                              ? 'rotate-45 border-[#234b5a] bg-[#234b5a] text-[#e7a855]'
                              : 'border-[#c8b396] text-[#564a3e]'
                          }`}
                        >
                          <Plus className="h-4 w-4" />
                        </span>
                      </div>
                    </button>

                    <div className={`pl-accordion ${isOpen ? 'pl-open' : ''}`}>
                      <div>
                        <div className="grid gap-8 px-4 pb-9 pt-2 sm:pl-20 lg:grid-cols-12">
                          <p className="text-sm leading-relaxed text-[#564a3e] lg:col-span-5">
                            {f.summary}
                          </p>
                          <ul className="space-y-2.5 lg:col-span-5">
                            {f.details.map((d) => (
                              <li key={d} className="flex items-start gap-2.5 text-sm text-[#2e2720]">
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#b07625]" />
                                <span>{d}</span>
                              </li>
                            ))}
                          </ul>
                          <div className="flex flex-col items-start justify-end gap-2 lg:col-span-2 lg:items-end">
                            <span className="pl-mono text-[10px] uppercase tracking-[0.14em] text-[#8a7b6b]">
                              {f.routeHint}
                            </span>
                            <Link
                              to="/login"
                              className="inline-flex items-center gap-1.5 pl-mono text-[11px] uppercase tracking-[0.14em] text-[#b07625] hover:underline"
                            >
                              Launch <ArrowUpRight className="h-3.5 w-3.5" />
                            </Link>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ============ E. SHOWCASE — LIVE PORTALGL 3D RESIDENCE TOWER ============ */}
        <section id="showcase" className="pl-grid relative border-t border-[#e1d7c8] py-24 lg:py-32">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="pl-reveal grid items-center gap-12 lg:grid-cols-12">
              {/* DOM-tracked Three.js Residence Tower Viewport */}
              <div className="lg:col-span-7">
                <div
                  ref={showcaseAnchorRef}
                  className="pl-frame pl-dots relative h-[380px] w-full rounded-2xl bg-[#fffdf9]/45 sm:h-[480px] lg:h-[540px]"
                >
                  <div className="pointer-events-none flex items-center justify-between px-5 pt-4 pl-mono text-[9px] uppercase tracking-[0.18em]">
                    <span className="text-[#234b5a]/50">+ SCENE.02 // ARAVALI_TOWER</span>
                    <span className="text-[#b07625]">MODE: {showcaseMode}</span>
                  </div>
                  <div className="pointer-events-none absolute inset-x-5 bottom-4 flex items-center justify-between pl-mono text-[9px] uppercase tracking-[0.18em] text-[#8a7b6b]">
                    <span>6 FLOORS · 48 ROOM NODES</span>
                    <span>[02 / 03]</span>
                  </div>
                </div>
              </div>

              {/* Interactive Controls & System Flow */}
              <div className="space-y-8 lg:col-span-5">
                <div>
                  <p className="pl-mono text-[11px] uppercase tracking-[0.2em] text-[#b07625]">
                    [ 03 // 3D Showcase ]
                  </p>
                  <h2 className="pl-display mt-3 text-4xl font-bold text-[#234b5a] sm:text-5xl">
                    Live spatial oversight.
                  </h2>
                  <p className="mt-4 text-sm leading-relaxed text-[#564a3e]">
                    Switch projection modes to inspect how NIVASA coordinates gate scanning, bed allocation, and multi-floor maintenance inside one shared WebGL viewport synced to scroll.
                  </p>
                </div>

                {/* Mode selector */}
                <div className="space-y-2.5">
                  {SHOWCASE_MODES.map((m) => {
                    const active = showcaseMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setShowcaseMode(m.id)}
                        className={`flex w-full items-start justify-between gap-4 rounded-xl border px-5 py-4 text-left transition-all duration-400 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer ${
                          active
                            ? 'border-[#234b5a] bg-[#234b5a] text-[#fcfaf6] shadow-md shadow-[#234b5a]/18'
                            : 'border-[#ded0bb] bg-[#fffdf9]/80 text-[#564a3e] hover:border-[#234b5a]/45'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2.5">
                            <span className={`pl-mono text-[10px] ${active ? 'text-[#e7a855]' : 'text-[#8f6b43]'}`}>{m.code}</span>
                            <span className="pl-display text-base font-semibold">{m.label}</span>
                          </div>
                          <p className={`mt-1 text-xs leading-relaxed ${active ? 'text-[#fcfaf6]/82' : 'text-[#706253]'}`}>{m.desc}</p>
                        </div>
                        <span
                          className={`mt-1 h-2 w-2 shrink-0 rounded-full transition-colors ${
                            active ? 'bg-[#c98a35] pl-pulse' : 'bg-[#234b5a]/20'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>

                <p className="pl-mono text-[10px] uppercase tracking-[0.16em] text-[#234b5a]/75">
                  ACTIVE // {currentModeInfo.desc}
                </p>
              </div>
            </div>

            {/* 3-Step Flow Strip */}
            <div className="pl-reveal mt-20 grid gap-5 border-t border-[#ded0bb] pt-14 md:grid-cols-3">
              {FLOW_STEPS.map((st) => (
                <div
                  key={st.step}
                  className="rounded-2xl border border-[#e1d7c8] bg-[#fffdf9] p-7 transition-colors duration-300 hover:border-[#234b5a]/35"
                >
                  <div className="flex items-center justify-between pl-mono text-[10px] uppercase tracking-[0.18em]">
                    <span className="text-[#b07625]">{st.step} // {st.phase}</span>
                    <ShieldCheck className="h-4 w-4 text-[#234b5a]/75" />
                  </div>
                  <h3 className="pl-display mt-5 text-xl font-bold text-[#234b5a]">{st.title}</h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#564a3e]">{st.desc}</p>
                  <p className="mt-6 border-t border-[#efe9df] pt-4 pl-mono text-[9px] uppercase tracking-[0.16em] text-[#8a7b6b]">
                    {st.spec}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ============ 04 // ROLE ACCESS MATRIX ============ */}
        <section id="roles" className="relative border-t border-[#e1d7c8] bg-[#ebe1d2]/45 py-24 lg:py-32">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="pl-reveal max-w-2xl">
              <p className="pl-mono text-[11px] uppercase tracking-[0.2em] text-[#b07625]">
                [ 04 // Access Matrix ]
              </p>
              <h2 className="pl-display mt-3 text-4xl font-bold text-[#234b5a] sm:text-6xl">
                Six tailored portals.
              </h2>
            </div>

            <div className="pl-reveal mt-12 grid overflow-hidden rounded-2xl border border-[#ded0bb] bg-[#fffdf9] lg:grid-cols-12">
              <div className="border-b border-[#e1d7c8] lg:col-span-4 lg:border-b-0 lg:border-r">
                {ROLES.map((role) => {
                  const selected = activeRole.id === role.id;
                  return (
                    <button
                      key={role.id}
                      type="button"
                      onClick={() => setActiveRole(role)}
                      className={`group flex w-full items-center justify-between border-b border-[#efe9df] px-6 py-4.5 text-left transition-all duration-300 last:border-b-0 cursor-pointer ${
                        selected
                          ? 'bg-[#234b5a] text-[#fcfaf6]'
                          : 'text-[#564a3e] hover:bg-[#ebe1d2]/60 hover:text-[#234b5a]'
                      }`}
                    >
                      <div className="flex items-center gap-3.5">
                        <span className={`pl-mono text-[10px] ${selected ? 'text-[#e7a855]' : 'text-[#8f6b43]'}`}>
                          {role.code}
                        </span>
                        <span className="pl-display text-base font-semibold">{role.label}</span>
                      </div>
                      <ArrowRight
                        className={`h-4 w-4 transition-transform duration-300 ${
                          selected ? 'text-[#e7a855] translate-x-0.5' : 'opacity-40 group-hover:translate-x-1'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              <div key={activeRole.id} className="flex flex-col justify-between p-7 sm:p-10 lg:col-span-8">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pl-mono text-[10px] uppercase tracking-[0.16em]">
                    <span className="rounded-full border border-[#234b5a]/22 bg-[#ebe1d2] px-3 py-1 text-[#b07625]">
                      {activeRole.scope}
                    </span>
                    <span className="text-[#8a7b6b]">SERVER-ENFORCED RBAC</span>
                  </div>
                  <h3 className="pl-display mt-5 text-2xl font-bold text-[#234b5a] sm:text-3xl">
                    {activeRole.headline}
                  </h3>
                  <div className="mt-7 grid gap-3 sm:grid-cols-2">
                    {activeRole.perks.map((perk) => (
                      <div
                        key={perk}
                        className="flex items-start gap-3 rounded-xl border border-[#e1d7c8] bg-[#f5efe6]/85 px-4 py-3.5"
                      >
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#b07625]" />
                        <span className="text-sm text-[#42382f]">{perk}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-9 flex flex-wrap items-center justify-between gap-4 border-t border-[#e1d7c8] pt-6">
                  <span className="pl-mono text-[10px] uppercase tracking-[0.16em] text-[#8a7b6b]">
                    DEMO PASSWORD // PASSWORD123
                  </span>
                  <MagneticButton to="/login" className="pl-btn-primary !py-2.5 !px-5 !text-xs">
                    Try {activeRole.label} Demo <ArrowRight className="h-3.5 w-3.5" />
                  </MagneticButton>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ============ F. FINAL CTA — PORTAL VORTEX SCENE ============ */}
        <section className="relative overflow-hidden border-t border-[#e1d7c8] py-28 lg:py-40">
          {/* DOM-tracked Three.js Portal Vortex positioned behind CTA typography */}
          <div
            ref={ctaAnchorRef}
            className="pointer-events-none mx-auto absolute inset-0 h-full w-full opacity-90"
            aria-hidden="true"
          />

          <div className="pl-reveal relative z-10 mx-auto max-w-4xl px-5 text-center sm:px-8">
            <p className="pl-mono text-[11px] uppercase tracking-[0.22em] text-[#b07625]">
              [ SCENE.03 // READY FOR LAUNCH ]
            </p>
            <h2 className="pl-display mt-5 text-5xl font-bold leading-[0.94] text-[#234b5a] sm:text-7xl lg:text-[5.5rem]">
              Enter the portal.
            </h2>
            <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-[#564a3e]">
              Sign in right now using pre-seeded demo accounts for students, wardens, mess managers, security guards, maintenance staff, and super admins.
            </p>
            <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
              <MagneticButton to="/login" className="pl-btn-primary !px-8 !py-4">
                Sign in to NIVASA <ArrowUpRight className="h-4 w-4" />
              </MagneticButton>
              <MagneticButton href="#features" className="pl-btn-ghost !px-7 !py-4">
                Review Modules
              </MagneticButton>
            </div>
          </div>
        </section>

        {/* ============ G. MINIMAL PREMIUM FOOTER ============ */}
        <footer className="relative overflow-hidden border-t border-[#e1d7c8] bg-[#f5efe6] pt-14 pb-6">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="flex flex-col justify-between gap-8 pb-12 sm:flex-row sm:items-end">
              <div className="space-y-3">
                <LandingLogo showTagline />
                <p className="max-w-xs text-xs leading-relaxed text-[#706253]">
                  Aravali Residence · Block A. Multi-hostel ready platform built with React, TypeScript, Express, and Zod.
                </p>
              </div>
              <div className="flex flex-wrap gap-7 pl-mono text-[11px] uppercase tracking-[0.16em] text-[#564a3e]">
                <a href="#intro" className="transition-colors hover:text-[#234b5a]">Manifesto</a>
                <a href="#features" className="transition-colors hover:text-[#234b5a]">Modules</a>
                <a href="#showcase" className="transition-colors hover:text-[#234b5a]">Showcase</a>
                <a href="#roles" className="transition-colors hover:text-[#234b5a]">Roles</a>
                <Link to="/login" className="text-[#b07625] hover:underline">
                  Portal →
                </Link>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e1d7c8] pt-6 pl-mono text-[10px] uppercase tracking-[0.16em] text-[#8a7b6b]">
              <span>© {new Date().getFullYear()} NIVASA</span>
              <span className="inline-flex items-center gap-2 text-[#564a3e]">
                <span className="pl-pulse h-1.5 w-1.5 rounded-full bg-emerald-600" />
                ALL SYSTEMS OPERATIONAL
              </span>
            </div>
          </div>

          <div
            aria-hidden="true"
            className="pl-display pointer-events-none select-none overflow-hidden text-center text-[22vw] font-bold leading-[0.76] tracking-[0.14em] text-[#234b5a]/[0.055] -mb-2 mt-4"
          >
            NIVASA
          </div>
        </footer>
      </div>
    </div>
  );
}

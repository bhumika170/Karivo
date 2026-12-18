import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useAuth } from '../context/AuthContext';
import styles from './StoryPage.module.css';

gsap.registerPlugin(ScrollTrigger);

/**
 * THE CINEMATIC FOOD DONATION STORY
 * ─────────────────────────────────
 * Six scenes, scroll-controlled via GSAP master timeline + ScrollTrigger.
 * Scrolling down advances, scrolling up reverses. The final scene transitions
 * into the real homepage. Characters are SVG illustrations; camera movement
 * is achieved through GSAP transforms on layered SVG groups/elements.
 *
 * Scene 1: Child waiting outside home
 * Scene 2: Surplus food at a restaurant
 * Scene 3: Volunteer collects donation
 * Scene 4: Delivering the food
 * Scene 5: Child's smile + network ripple
 * Scene 6: Transition into homepage hero
 */
export default function StoryPage() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const ctxRef = useRef<gsap.Context | null>(null);
  const { user, markStorySeen } = useAuth();
  const navigate = useNavigate();
  const [skipped, setSkipped] = useState(false);
  const [scene, setScene] = useState(0);
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const isRestaurantOrCaterer = Boolean(
    user?.organization_type?.toLowerCase().includes('restaurant') ||
    user?.organization_type?.toLowerCase().includes('cater') ||
    user?.full_name?.toLowerCase().includes('restaurant') ||
    user?.full_name?.toLowerCase().includes('cater')
  );

  const cleanupAndGo = () => {
    try {
      if (tlRef.current) {
        tlRef.current.kill();
      }
      if (ctxRef.current) {
        ctxRef.current.revert();
      }
      ScrollTrigger.getAll().forEach((st) => {
        st.kill(true);
      });
      ScrollTrigger.clearMatchMedia();
      ScrollTrigger.refresh();
    } catch {
      // Ignore
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as any });
    document.body.style.overflow = '';
    document.body.style.position = '';
    document.body.style.height = '';
    document.documentElement.style.overflow = '';
    try {
      markStorySeen();
    } catch {
      // Ignore
    }
    const dest = user?.role === 'ngo' ? '/ngo' : user?.role === 'admin' ? '/admin' : '/dashboard';
    navigate(dest, { replace: true });
  };

  const handleSkip = () => {
    setSkipped(true);
    cleanupAndGo();
  };

  useEffect(() => {
    if (prefersReducedMotion) {
      cleanupAndGo();
      return;
    }

    const ctx = gsap.context(() => {
      // ─── Master timeline pinned to the scroll container ───────────────
      const master = gsap.timeline({
        scrollTrigger: {
          trigger: containerRef.current,
          start: 'top top',
          end: '+=500%',
          scrub: 1.2,
          pin: true,
          anticipatePin: 1,
          onUpdate: (self) => {
            const idx = Math.floor(self.progress * 6);
            setScene(Math.min(idx, 5));
          },
          onLeave: () => {
            cleanupAndGo();
          },
        },
      });

      tlRef.current = master;

      // ═══════════════════════════════════════════════════════════════════
      // SCENE 1 — Child waiting outside home
      // ═══════════════════════════════════════════════════════════════════
      master.addLabel('scene1');

      // Sky colour shift: dawn → morning
      master.to('#sky', { fill: '#FDF6EC', duration: 0.15 }, 'scene1');

      // Camera push-in: scale world slightly
      master.to('#world', { scale: 1.08, transformOrigin: '50% 80%', duration: 0.8 }, 'scene1');

      // Background parallax (slower than foreground)
      master.to('#bg-hills', { x: -20, duration: 0.8 }, 'scene1');

      // Child breath-like idle: subtle bob
      master.to('#child-group', { y: -4, repeat: 0, yoyo: false, duration: 0.4 }, 'scene1+=0.1');
      master.to('#child-group', { y: 0, duration: 0.4 }, 'scene1+=0.5');

      // Scene 1 text fade in
      master.fromTo('#text-s1', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.25 }, 'scene1+=0.1');
      master.to('#text-s1', { opacity: 0, duration: 0.2 }, 'scene1+=0.7');

      // ═══════════════════════════════════════════════════════════════════
      // SCENE 2 — Surplus food at restaurant
      // ═══════════════════════════════════════════════════════════════════
      master.addLabel('scene2', 'scene1+=0.9');

      // Transition: pan right, fade in restaurant
      master.to('#home-scene', { opacity: 0, x: -80, duration: 0.3 }, 'scene2');
      master.fromTo('#restaurant-scene', { opacity: 0, x: 80 }, { opacity: 1, x: 0, duration: 0.35 }, 'scene2+=0.05');

      // Warm kitchen tint
      master.to('#sky', { fill: '#FFF3E0', duration: 0.2 }, 'scene2');

      // Worker packing motion: arm moves down to food, back up
      master.to('#worker-arm', { rotation: 25, transformOrigin: '10% 10%', duration: 0.2 }, 'scene2+=0.15');
      master.to('#worker-arm', { rotation: 0, duration: 0.2 }, 'scene2+=0.35');

      // Box appears on counter
      master.fromTo('#donation-box', { opacity: 0, y: 15, scale: 0.8 },
        { opacity: 1, y: 0, scale: 1, duration: 0.25 }, 'scene2+=0.3');

      // Scene 2 text
      master.fromTo('#text-s2', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.25 }, 'scene2+=0.15');
      master.to('#text-s2', { opacity: 0, duration: 0.2 }, 'scene2+=0.75');

      // ═══════════════════════════════════════════════════════════════════
      // SCENE 3 — Volunteer collects the donation
      // ═══════════════════════════════════════════════════════════════════
      master.addLabel('scene3', 'scene2+=0.9');

      // Volunteer enters from left
      master.fromTo('#volunteer-group', { opacity: 0, x: -60 },
        { opacity: 1, x: 0, duration: 0.3 }, 'scene3');

      // Handover: worker hands box → volunteer receives
      master.to('#donation-box', { x: 60, y: -10, duration: 0.25 }, 'scene3+=0.2');
      master.to('#worker-arm', { rotation: -20, transformOrigin: '10% 10%', duration: 0.2 }, 'scene3+=0.2');

      // Volunteer starts walking (walk cycle via subtle x + bob)
      master.to('#volunteer-group', { x: 80, duration: 0.5 }, 'scene3+=0.45');
      master.to('#volunteer-group', { y: -3, duration: 0.1, yoyo: true, repeat: 5 }, 'scene3+=0.45');

      // Route line starts drawing
      master.fromTo('#route-path', { strokeDashoffset: 1000 },
        { strokeDashoffset: 600, duration: 0.5, ease: 'none' }, 'scene3+=0.3');

      // Scene 3 text
      master.fromTo('#text-s3', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.25 }, 'scene3+=0.15');
      master.to('#text-s3', { opacity: 0, duration: 0.2 }, 'scene3+=0.75');

      // Transition out restaurant
      master.to('#restaurant-scene', { opacity: 0, x: -40, duration: 0.3 }, 'scene3+=0.6');

      // ═══════════════════════════════════════════════════════════════════
      // SCENE 4 — Delivering the food
      // ═══════════════════════════════════════════════════════════════════
      master.addLabel('scene4', 'scene3+=0.9');

      // Home scene fades back in
      master.fromTo('#home-scene', { opacity: 0, x: 80 }, { opacity: 1, x: 0, duration: 0.35 }, 'scene4');
      master.to('#sky', { fill: '#FAF7F0', duration: 0.2 }, 'scene4');

      // Volunteer enters home scene carrying box
      master.fromTo('#volunteer-delivery',
        { opacity: 0, x: -80 },
        { opacity: 1, x: 0, duration: 0.4 }, 'scene4+=0.1');

      // Box transfers to child
      master.to('#delivery-box', { x: 80, y: 5, duration: 0.3 }, 'scene4+=0.5');

      // Route line completes
      master.to('#route-path', { strokeDashoffset: 0, duration: 0.4, ease: 'none' }, 'scene4+=0.2');

      // Scene 4 text
      master.fromTo('#text-s4', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.25 }, 'scene4+=0.2');
      master.to('#text-s4', { opacity: 0, duration: 0.2 }, 'scene4+=0.78');

      // ═══════════════════════════════════════════════════════════════════
      // SCENE 5 — Child's smile + ripple effect
      // ═══════════════════════════════════════════════════════════════════
      master.addLabel('scene5', 'scene4+=0.9');

      // Close-up: zoom into child
      master.to('#world', { scale: 1.25, x: 20, transformOrigin: '60% 60%', duration: 0.4 }, 'scene5');

      // Child smile change (swap mouth path)
      master.to('#child-mouth', { attr: { d: 'M218 335 Q228 345 238 335' }, duration: 0.2 }, 'scene5+=0.2');

      // Pull back to reveal network
      master.to('#world', { scale: 0.85, x: 0, y: 0, transformOrigin: '50% 50%', duration: 0.5 }, 'scene5+=0.35');

      // Network dots expand
      master.fromTo('.network-dot', { opacity: 0, scale: 0 },
        { opacity: 1, scale: 1, duration: 0.3, stagger: 0.06, transformOrigin: 'center' }, 'scene5+=0.5');

      // Network route lines expand
      master.fromTo('.network-line', { strokeDashoffset: 400, opacity: 0 },
        { strokeDashoffset: 0, opacity: 0.65, duration: 0.4, stagger: 0.05 }, 'scene5+=0.55');

      // Scene 5 headline
      master.fromTo('#text-s5', { opacity: 0, y: 30, scale: 0.95 },
        { opacity: 1, y: 0, scale: 1, duration: 0.35 }, 'scene5+=0.4');

      // ═══════════════════════════════════════════════════════════════════
      // SCENE 6 — Transition into homepage hero
      // ═══════════════════════════════════════════════════════════════════
      master.addLabel('scene6', 'scene5+=0.9');

      // Fade story canvas out
      master.to(canvasRef.current, { opacity: 0, duration: 0.4 }, 'scene6');

      // Homepage hero fades in
      master.fromTo('#homepage-hero',
        { opacity: 0, y: 30 },
        { opacity: 1, y: 0, duration: 0.5 }, 'scene6+=0.3');

      // Background transitions to warm ivory
      master.to('#story-bg', { backgroundColor: 'var(--color-warm-ivory)', duration: 0.5 }, 'scene6');

      // Route line morphs into decorative accent
      master.to('#route-path', { stroke: 'var(--color-pale-sage)', strokeWidth: 1, opacity: 0.3, duration: 0.4 }, 'scene6+=0.2');

    }, containerRef);
    ctxRef.current = ctx;

    return () => {
      ctx.revert();
      ctxRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sceneLabels = [
    'Somewhere, a meal is still needed.',
    'Good food deserves another chance.',
    'One small act can travel a long way.',
    'From surplus to someone who needs it.',
    'Good Food. Brighter Tomorrows.',
    '',
  ];

  return (
    <div
      id="story-bg"
      ref={containerRef}
      className={styles.storyContainer}
      style={{ height: '100vh', overflow: 'hidden' }}
    >
      {/* Skip Button */}
      {!skipped && (
        <button
          className={styles.skipBtn}
          onClick={handleSkip}
          aria-label="Skip cinematic story"
        >
          Skip Story →
        </button>
      )}

      {/* Scene Indicator */}
      <div className={styles.sceneIndicator} aria-hidden="true">
        {[0,1,2,3,4].map((i) => (
          <div key={i} className={`${styles.sceneDot} ${scene >= i ? styles.sceneDotActive : ''}`} />
        ))}
      </div>

      {/* Scroll instruction */}
      {scene === 0 && (
        <div className={styles.scrollHint}>
          <span>Scroll to explore the story</span>
          <div className={styles.scrollArrow}>↓</div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────
          STORY CANVAS
          All scenes are layered in the same SVG coordinate space.
          The camera is simulated by transforming groups.
      ────────────────────────────────────────────────────────────────── */}
      <div ref={canvasRef} className={styles.storyCanvas}>
        <svg
          viewBox="0 0 900 600"
          className={styles.storySvg}
          aria-hidden="true"
          preserveAspectRatio="xMidYMid meet"
        >
          {/* ── Global Defs ── */}
          <defs>
            <radialGradient id="skyGrad" cx="50%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FDF6EC"/>
              <stop offset="100%" stopColor="#E7EDE3"/>
            </radialGradient>
            <filter id="glow">
              <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
              <feMerge>
                <feMergeNode in="coloredBlur"/>
                <feMergeNode in="SourceGraphic"/>
              </feMerge>
            </filter>
            <filter id="softBlur">
              <feGaussianBlur stdDeviation="1.5"/>
            </filter>
          </defs>

          {/* ── Sky Background ── */}
          <rect id="sky" width="900" height="600" fill="url(#skyGrad)"/>

          {/* ── Sun ── */}
          <circle cx="750" cy="90" r="55" fill="#FAF7F0" opacity="0.7"/>
          <circle cx="750" cy="90" r="38" fill="#F5EFE5" opacity="0.9"/>
          {/* Sun rays */}
          {[0,45,90,135,180,225,270,315].map((a,i) => (
            <line key={i}
              x1={750 + 42 * Math.cos(a*Math.PI/180)}
              y1={90 + 42 * Math.sin(a*Math.PI/180)}
              x2={750 + 62 * Math.cos(a*Math.PI/180)}
              y2={90 + 62 * Math.sin(a*Math.PI/180)}
              stroke="#EDE2D0" strokeWidth="2" strokeLinecap="round" opacity="0.6"/>
          ))}

          {/* ── Background world group (for camera transforms) ── */}
          <g id="world">

            {/* ─────────────────────────────────────────────────
                BACKGROUND HILLS (parallax layer)
            ───────────────────────────────────────────────── */}
            <g id="bg-hills">
              <ellipse cx="150" cy="450" rx="200" ry="100" fill="#C8DAC4" opacity="0.5"/>
              <ellipse cx="500" cy="480" rx="350" ry="130" fill="#D4E0D0" opacity="0.6"/>
              <ellipse cx="820" cy="460" rx="180" ry="90" fill="#C8DAC4" opacity="0.5"/>
              <rect x="0" y="480" width="900" height="120" fill="#D4E0D0"/>
            </g>

            {/* ─────────────────────────────────────────────────
                SCENE 1 & 4: HOME SCENE
            ───────────────────────────────────────────────── */}
            <g id="home-scene">
              {/* House body */}
              <rect x="310" y="310" width="200" height="165" fill="#FAF7F0" rx="4" stroke="#EDE2D0" strokeWidth="1.5"/>
              {/* Roof */}
              <polygon points="290,318 410,230 530,318" fill="#879B83"/>
              <polygon points="290,318 410,230 530,318" fill="#879B83"/>
              {/* Chimney */}
              <rect x="460" y="240" width="25" height="55" fill="#EDE2D0"/>
              {/* Smoke puffs */}
              <circle cx="472" cy="232" r="9" fill="#F5EFE5" opacity="0.5"/>
              <circle cx="478" cy="218" r="7" fill="#F5EFE5" opacity="0.35"/>
              <circle cx="470" cy="206" r="5" fill="#F5EFE5" opacity="0.2"/>
              {/* Door */}
              <rect x="385" y="390" width="50" height="85" fill="#647A60" rx="3"/>
              <circle cx="430" cy="432" r="3" fill="#EDE2D0"/>
              {/* Windows */}
              <rect x="328" y="345" width="45" height="38" fill="#E7EDE3" rx="3" stroke="#EDE2D0" strokeWidth="1"/>
              <line x1="328" y1="364" x2="373" y2="364" stroke="#EDE2D0" strokeWidth="1"/>
              <line x1="350" y1="345" x2="350" y2="383" stroke="#EDE2D0" strokeWidth="1"/>
              <rect x="448" y="345" width="45" height="38" fill="#E7EDE3" rx="3" stroke="#EDE2D0" strokeWidth="1"/>
              <line x1="448" y1="364" x2="493" y2="364" stroke="#EDE2D0" strokeWidth="1"/>
              <line x1="470" y1="345" x2="470" y2="383" stroke="#EDE2D0" strokeWidth="1"/>
              {/* Path to house */}
              <path d="M410 475 L410 520 Q410 525 405 525 L380 525 Q375 525 375 520 L375 475Z"
                fill="#EDE2D0" opacity="0.6"/>

              {/* Garden / Ground */}
              <ellipse cx="410" cy="488" rx="150" ry="25" fill="#C8DAC4" opacity="0.4"/>
              <rect x="340" y="488" width="140" height="12" fill="#D4E0D0" rx="2"/>

              {/* Tree */}
              <rect x="570" y="390" width="12" height="90" fill="#EDE2D0"/>
              <ellipse cx="576" cy="370" rx="35" ry="45" fill="#879B83" opacity="0.8"/>
              <ellipse cx="576" cy="355" rx="25" ry="32" fill="#879B83"/>

              {/* ── Child (Scene 1 & 4) ── */}
              <g id="child-group" transform="translate(550, 420)">
                {/* Body / sitting */}
                <circle cx="0" cy="-38" r="16" fill="#EDE2D0"/>   {/* head */}
                {/* Hair */}
                <path d="M-14,-50 Q0,-62 14,-50" fill="#30251F"/>
                <rect x="-13" y="-50" width="26" height="8" fill="#30251F" rx="2"/>
                {/* Face */}
                <circle cx="-5" cy="-40" r="2" fill="#30251F"/>   {/* left eye */}
                <circle cx="5" cy="-40" r="2" fill="#30251F"/>    {/* right eye */}
                <path id="child-mouth" d="M-5,-33 Q0,-30 5,-33"
                  stroke="#30251F" strokeWidth="1.5" fill="none" strokeLinecap="round"/>
                {/* Shirt */}
                <rect x="-14" y="-22" width="28" height="30" fill="#647A60" rx="4"/>
                {/* Arms */}
                <rect x="-28" y="-20" width="14" height="6" fill="#647A60" rx="3"/>
                <rect x="14" y="-20" width="14" height="6" fill="#647A60" rx="3"/>
                {/* Legs (sitting) */}
                <rect x="-12" y="8" width="10" height="18" fill="#EDE2D0" rx="3"/>
                <rect x="2" y="8" width="10" height="18" fill="#EDE2D0" rx="3"/>
                {/* Shoes */}
                <ellipse cx="-7" cy="28" rx="8" ry="4" fill="#30251F"/>
                <ellipse cx="7" cy="28" rx="8" ry="4" fill="#30251F"/>
              </g>

              {/* ── Volunteer Delivery (Scene 4) ── */}
              <g id="volunteer-delivery" style={{ opacity: 0 }} transform="translate(280, 415)">
                {/* Head */}
                <circle cx="0" cy="-50" r="16" fill="#EDE2D0"/>
                {/* Hair */}
                <path d="M-14,-62 Q0,-74 14,-62 Q14,-50 -14,-50Z" fill="#6D4C41"/>
                {/* Face */}
                <circle cx="-5" cy="-52" r="2" fill="#30251F"/>
                <circle cx="5" cy="-52" r="2" fill="#30251F"/>
                <path d="M-4,-45 Q0,-42 4,-45" stroke="#30251F" strokeWidth="1.5" fill="none"/>
                {/* Vest / body */}
                <rect x="-14" y="-34" width="28" height="38" fill="#879B83" rx="4"/>
                {/* Arms */}
                <rect x="-28" y="-30" width="14" height="7" fill="#879B83" rx="3"/>
                <rect x="14" y="-30" width="14" height="7" fill="#879B83" rx="3"/>
                {/* Legs */}
                <rect x="-10" y="4" width="10" height="28" fill="#EDE2D0" rx="3"/>
                <rect x="2" y="4" width="10" height="28" fill="#EDE2D0" rx="3"/>
                <ellipse cx="-5" cy="34" rx="8" ry="4" fill="#30251F"/>
                <ellipse cx="7" cy="34" rx="8" ry="4" fill="#30251F"/>
                {/* Donation box held */}
                <g id="delivery-box" transform="translate(18, -25)">
                  <rect x="0" y="0" width="28" height="20" fill="#F5EFE5" rx="3" stroke="#EDE2D0" strokeWidth="1.5"/>
                  <rect x="0" y="0" width="28" height="6" fill="#EDE2D0" rx="3"/>
                  <text x="14" y="16" fontSize="9" textAnchor="middle" fill="#879B83" fontWeight="600">🍱</text>
                </g>
              </g>
            </g>

            {/* ─────────────────────────────────────────────────
                SCENE 2: RESTAURANT SCENE
            ───────────────────────────────────────────────── */}
            <g id="restaurant-scene" style={{ opacity: 0 }}>
              {/* Restaurant background */}
              <rect x="100" y="200" width="700" height="350" fill="#FFF8F0" rx="8" opacity="0.95"/>
              {/* Kitchen counter */}
              <rect x="150" y="360" width="600" height="30" fill="#EDE2D0" rx="3"/>
              <rect x="150" y="355" width="600" height="10" fill="#D4C4B0" rx="3"/>
              {/* Tiles on wall */}
              {Array.from({ length: 8 }, (_, r) =>
                Array.from({ length: 12 }, (_, c) => (
                  <rect key={`${r}-${c}`}
                    x={150 + c * 50} y={220 + r * 18} width="48" height="16"
                    fill="none" stroke="#EDE2D0" strokeWidth="0.5" opacity="0.4"/>
                ))
              )}
              {/* Window */}
              <rect x="620" y="240" width="150" height="100" fill="#E7EDE3" rx="4" stroke="#EDE2D0" strokeWidth="2"/>
              <line x1="695" y1="240" x2="695" y2="340" stroke="#EDE2D0" strokeWidth="1.5"/>
              <line x1="620" y1="290" x2="770" y2="290" stroke="#EDE2D0" strokeWidth="1.5"/>
              {/* Pots on stove */}
              <ellipse cx="260" cy="358" rx="35" ry="10" fill="#C8C0B8"/>
              <rect x="225" y="320" width="70" height="38" fill="#D0C8C0" rx="4"/>
              <ellipse cx="260" cy="320" rx="35" ry="10" fill="#E0D8D0"/>
              {/* Steam from pot */}
              <path d="M250 310 Q246 295 252 282" stroke="#EDE2D0" strokeWidth="2.5" fill="none"
                strokeLinecap="round" opacity="0.6"/>
              <path d="M260 308 Q256 292 262 279" stroke="#EDE2D0" strokeWidth="2.5" fill="none"
                strokeLinecap="round" opacity="0.5"/>
              <path d="M270 310 Q274 295 268 282" stroke="#EDE2D0" strokeWidth="2.5" fill="none"
                strokeLinecap="round" opacity="0.4"/>

              {/* ── Restaurant Worker ── */}
              <g id="worker-group" transform="translate(400, 310)">
                {/* Head */}
                <circle cx="0" cy="-48" r="17" fill="#EDE2D0"/>
                {/* Chef hat */}
                <rect x="-14" y="-68" width="28" height="22" fill="#FAF7F0" rx="4"/>
                <ellipse cx="0" cy="-68" rx="18" ry="6" fill="#FAF7F0"/>
                {/* Face */}
                <circle cx="-6" cy="-50" r="2" fill="#30251F"/>
                <circle cx="6" cy="-50" r="2" fill="#30251F"/>
                <path d="M-4,-42 Q0,-39 4,-42" stroke="#30251F" strokeWidth="1.5" fill="none"/>
                {/* Apron / body */}
                <rect x="-16" y="-31" width="32" height="45" fill="#FAF7F0" rx="4"/>
                <rect x="-10" y="-28" width="20" height="38" fill="#E7EDE3" rx="3"/>
                {/* Arm that moves */}
                <g id="worker-arm">
                  <rect x="14" y="-25" width="20" height="8" fill="#EDE2D0" rx="4"/>
                  <rect x="32" y="-20" width="8" height="16" fill="#EDE2D0" rx="4"/>
                </g>
                {/* Static arm */}
                <rect x="-34" y="-25" width="20" height="8" fill="#EDE2D0" rx="4"/>
                {/* Legs */}
                <rect x="-12" y="14" width="10" height="30" fill="#EDE2D0" rx="3"/>
                <rect x="2" y="14" width="10" height="30" fill="#EDE2D0" rx="3"/>
              </g>

              {/* ── Donation Box on counter ── */}
              <g id="donation-box" style={{ opacity: 0 }} transform="translate(470, 330)">
                <rect x="0" y="0" width="60" height="40" fill="#F5EFE5" rx="4"
                  stroke="#EDE2D0" strokeWidth="2"/>
                <rect x="0" y="0" width="60" height="12" fill="#EDE2D0" rx="4"/>
                <rect x="-5" y="0" width="70" height="8" fill="#879B83" rx="3" opacity="0.4"/>
                <text x="30" y="30" fontSize="16" textAnchor="middle" fill="#879B83">🍱</text>
                <text x="30" y="7" fontSize="6" textAnchor="middle" fill="#6D756B" fontWeight="600">DONATION</text>
              </g>

              {/* ── Volunteer in restaurant (Scene 3) ── */}
              <g id="volunteer-group" style={{ opacity: 0 }} transform="translate(550, 320)">
                {/* Head */}
                <circle cx="0" cy="-48" r="16" fill="#EDE2D0"/>
                {/* Cap */}
                <path d="M-16,-55 Q0,-68 16,-55" fill="#647A60"/>
                <rect x="-16" y="-60" width="32" height="8" fill="#647A60" rx="3"/>
                {/* Face */}
                <circle cx="-5" cy="-50" r="2" fill="#30251F"/>
                <circle cx="5" cy="-50" r="2" fill="#30251F"/>
                <path d="M-4,-43 Q0,-40 4,-43" stroke="#30251F" strokeWidth="1.5" fill="none"/>
                {/* Vest */}
                <rect x="-14" y="-32" width="28" height="40" fill="#879B83" rx="4"/>
                <text x="0" y="-12" fontSize="8" textAnchor="middle" fill="#FAF7F0" fontWeight="600">VOL</text>
                {/* Arms */}
                <rect x="-28" y="-28" width="14" height="7" fill="#879B83" rx="3"/>
                <rect x="14" y="-28" width="14" height="7" fill="#879B83" rx="3"/>
                {/* Legs */}
                <rect x="-10" y="8" width="10" height="28" fill="#EDE2D0" rx="3"/>
                <rect x="2" y="8" width="10" height="28" fill="#EDE2D0" rx="3"/>
                <ellipse cx="-5" cy="38" rx="8" ry="4" fill="#30251F"/>
                <ellipse cx="7" cy="38" rx="8" ry="4" fill="#30251F"/>
              </g>
            </g>

            {/* ─────────────────────────────────────────────────
                GLOWING ROUTE LINE
            ───────────────────────────────────────────────── */}
            <path
              id="route-path"
              d="M420 450 Q500 380 600 400 Q700 420 750 390"
              stroke="#879B83"
              strokeWidth="3"
              fill="none"
              strokeLinecap="round"
              strokeDasharray="1000"
              strokeDashoffset="1000"
              filter="url(#glow)"
              opacity="0.85"
            />
            {/* Route dot markers */}
            <circle cx="420" cy="450" r="6" fill="#647A60" opacity="0"/>
            <circle cx="750" cy="390" r="6" fill="#647A60" opacity="0"/>

            {/* ─────────────────────────────────────────────────
                SCENE 5: NETWORK
            ───────────────────────────────────────────────── */}
            {/* Network nodes */}
            {[
              { cx: 150, cy: 200, label: '🍽️' },
              { cx: 350, cy: 150, label: '🍱' },
              { cx: 600, cy: 180, label: '🚗' },
              { cx: 780, cy: 250, label: '🤝' },
              { cx: 680, cy: 380, label: '♥' },
              { cx: 200, cy: 370, label: '🏠' },
            ].map((node, i) => (
              <g key={i} className="network-dot" style={{ opacity: 0 }}>
                <circle cx={node.cx} cy={node.cy} r="24" fill="var(--color-pale-sage)" opacity="0.9"/>
                <circle cx={node.cx} cy={node.cy} r="20" fill="var(--color-cream)"/>
                <text x={node.cx} y={node.cy + 6} fontSize="16" textAnchor="middle">{node.label}</text>
              </g>
            ))}
            {/* Network connection lines */}
            {[
              'M150 200 Q250 175 350 150',
              'M350 150 Q475 165 600 180',
              'M600 180 Q690 215 780 250',
              'M780 250 Q730 315 680 380',
              'M680 380 Q440 380 200 370',
              'M200 370 Q175 285 150 200',
              'M350 150 Q415 260 450 390',
              'M600 180 Q525 280 450 390',
            ].map((d, i) => (
              <path key={i} className="network-line" d={d}
                stroke="#879B83" strokeWidth="1.5" fill="none"
                strokeDasharray="400" strokeDashoffset="400" opacity="0"/>
            ))}

          </g>{/* /world */}
        </svg>

        {/* ─────────────────────────────────────────────────
            NARRATIVE TEXT OVERLAYS (HTML, not SVG)
        ───────────────────────────────────────────────── */}
        <div id="text-s1" className={styles.narrativeText} style={{ opacity: 0 }}>
          <p className={styles.narrativeQuote}>Somewhere, a meal is still needed.</p>
        </div>

        <div id="text-s2" className={styles.narrativeText} style={{ opacity: 0 }}>
          <p className={styles.narrativeQuote}>Good food deserves another chance.</p>
        </div>

        <div id="text-s3" className={styles.narrativeText} style={{ opacity: 0 }}>
          <p className={styles.narrativeQuote}>One small act can travel a long way.</p>
        </div>

        <div id="text-s4" className={styles.narrativeText} style={{ opacity: 0 }}>
          <p className={styles.narrativeQuote}>From surplus to someone who needs it.</p>
        </div>

        <div id="text-s5" className={`${styles.narrativeText} ${styles.narrativeHeadline}`} style={{ opacity: 0 }}>
          <h2 className={styles.headlineText}>Good Food.<br />Brighter Tomorrows.</h2>
          <p className={styles.headlineSubtext}>Every act of sharing creates a ripple of change.</p>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────
          HOMEPAGE HERO (revealed at Scene 6)
      ───────────────────────────────────────────────── */}
      <div
        id="homepage-hero"
        className={styles.homepageHero}
        style={{ opacity: 0 }}
      >
        <h1 className={styles.heroHeadline}>
          Good Food.<br />
          <span style={{ color: 'var(--color-deep-sage)' }}>Brighter Tomorrows.</span>
        </h1>
        <p className={styles.heroSubtext}>
          Every day, good food goes uneaten while people need a meal. Connect surplus food
          with those who need it and turn a simple act of sharing into something meaningful.
        </p>
        <div className={styles.heroCtas}>
          <a href="/dashboard" className="btn btn--primary btn--lg">🍽️ Donate Food</a>
          {!isRestaurantOrCaterer && (
            <a href="/dashboard?mode=items" className="btn btn--secondary btn--lg" style={{ background: '#6366F1', color: '#FFFFFF', border: 'none' }}>
              🎁 Donate Items
            </a>
          )}
          <a href="/donations" className="btn btn--secondary btn--lg">Explore Donations</a>
        </div>
        <button
          className={styles.replayBtn}
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          ↺ Replay Story
        </button>
      </div>

      {/* Spacer to allow scrolling */}
      <div style={{ height: '600vh', pointerEvents: 'none' }} aria-hidden="true" />
    </div>
  );
}


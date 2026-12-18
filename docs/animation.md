# Cinematic Story & GSAP Animation Architecture

## Storytelling Direction
Modeled after the reference motion sequence, the application translates the continuous world feeling into a food donation narrative with coordinated multi-layer parallax, character actions, and route connections.

---

## 1. Interaction Model
- **Scroll Down:** Forward timeline playback with camera push-in, character animations, box handover, and route drawing.
- **Scroll Up:** Smooth timeline reverse restoring character poses, lighting, and camera perspective.
- **Pinning:** Master GSAP `ScrollTrigger` pins the continuous SVG viewport for 500% scroll distance (`end: "+=500%"`).
- **Skip & Replay:** Explicit controls allow instant transition to homepage hero or replaying from the top.
- **Accessibility:** Automatically honors `prefers-reduced-motion` by skipping directly to the homepage.

---

## 2. Six-Scene Breakdown
- **Scene 1: The Child Waiting for Food**
  - Atmospheric dawn sky, background hills parallax, slow camera push-in on child figure outside modest home.
  - Headline: *"Somewhere, a meal is still needed."*
- **Scene 2: Surplus Food at a Restaurant**
  - Smooth camera pan into warm kitchen counter, chef worker prepares and packs surplus food into donation container.
  - Headline: *"Good food deserves another chance."*
- **Scene 3: The Volunteer Collects the Donation**
  - Volunteer enters in vest/cap, worker hands over donation container, volunteer turns and begins walking as the route line begins drawing.
  - Headline: *"One small act can travel a long way."*
- **Scene 4: Delivering the Food**
  - Camera returns to the child's home, volunteer approaches with container, smooth handover to the child.
  - Headline: *"From surplus to someone who needs it."*
- **Scene 5: The Child's Smile and Ripple Effect**
  - Intimate close-up as child's expression shifts to a smile, camera pulls back wide to reveal interconnected food sharing network nodes.
  - Headline: *"Good Food. Brighter Tomorrows."*
- **Scene 6: Transition into Homepage**
  - Story canvas fades smoothly into the actual interactive homepage hero with functional CTA buttons.


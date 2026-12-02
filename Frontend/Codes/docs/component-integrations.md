# SMART-Q component integrations

These components are adapted for SMART-Q, Siliguri Municipal Corporation. The current portals use a neutral charcoal, grey and off-white design system with Inter body text and tracked uppercase Manrope headings; the components are not used as unmodified marketplace demos.

## 1. Welcome Canvas animation

**Placement:** `/` and `/entry`.

The owner-supplied HTML Canvas 2D animation is preserved in `public/smart-q-orbit-animation.html` and hosted full-viewport by `SmartQOrbitScene`. The headline reads **Welcome to Smart-Q**. The source's original `NEW GRAINIENT / COLLECTION ADDED` title and Grainient brand labels were replaced with SMART-Q/SMC copy. The ring geometry, tile artwork, texture generation, Canvas drawing and 15.015-second seamless animation loop remain from the supplied source. The React entry page adds SMC identity, semantic page heading, Login and New Visitor actions over the animation.

The original component source was pasted as an HTML file in the conversation; the adapted page is included in `public/`. No ThreeUI package dependency is required for this implementation.

## 2. Sketch Button

**Placement:** welcome and citizen actions.

The supplied Sketch Button referenced helper modules for rough SVG, animation, theme, seed, spinner, icon handling and sizing, but those helper files were not provided. SMART-Q therefore uses a local lightweight adaptation with an irregular SVG outline, the existing SMC palette, button variants, loading/disabled states, and native keyboard interaction. It does not claim to be the original full helper-backed component.

## 3. Box Loader

**Placement:** route-level lazy-loading fallback and department catalogue loading state.

The supplied TSX gave the cube faces and animation keyframes but omitted full layout/3D styles. SMART-Q completes the styling locally and adds accessible status text and reduced-motion handling.

## 4. Notched Project Card → Notched Service Card

**Placement:** citizen department catalogue.

The source was adapted to `NotchedServiceCard`: `href` becomes React Router `to`, project copy becomes SMC department content, local SVG illustrations replace remote sample images, and focus-visible styles are retained.

## 5. Lanyard Badge

**Placement:** `/admin` operator sign-in.

The supplied Canvas/Verlet badge visual is adapted with SMC/SMART-Q operator-pass copy and the neutral palette. It supports drag/swing interaction; the flip button and drag-instruction text are hidden. It is not a real staff credential. The pasted source did not include a clear license header or author attribution; confirm reuse rights before public or commercial redistribution.

## 6. QueueLine

**Placement:** each active ticket card in My Queues.

The supplied component idea is implemented as a native, data-driven React component. SMART-Q also passes queue position and counter assignment. The component never decides queue order or mutates ticket state.

## 7. Waiting Queue animation

**Placement:** individual ticket page while the status is `WAITING`.

The user-supplied transparent animation is bundled as `public/animations/waiting-queue.webm` and played directly by the browser. It preserves the supplied animation as-is, uses a compact size beside the waiting message, and does not open an external animation page. No external player script or environment variable is needed.

Implementation: `src/components/ui/waiting-queue-animation.tsx`, rendered from `src/features/citizen/pages/CitizenTicket.tsx`.

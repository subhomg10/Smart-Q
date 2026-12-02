# SMART-Q SMC Frontend Design System

## Visual direction

SMART-Q uses a calm civic-service visual language rather than a generic SaaS dashboard. The palette uses soft linen `#E8EBE4`, pale slate `#D2D5DD`, lavender grey `#B8BACF`, muted lavender `#999AC6` and grey olive `#798071`. Cards remain high-contrast, with dark ink and clean borders. The public display has a separate high-contrast treatment for viewing from a distance.

## Source of truth

- `src/styles/tokens.css` contains the colour, typography, radius and shadow tokens.
- `src/index.css` imports the tokens, activates Tailwind's base/components/utilities layers, and defines shared component/page treatments.
- `tailwind.config.js` scans `index.html` and `src/**/*.{js,ts,jsx,tsx}` for utility classes.
- `src/main.tsx` imports `src/index.css`. Do not remove this import.

## Important build requirement

The following directives in `src/index.css` are required:

```css
@tailwind base;
@tailwind components;
@tailwind utilities;
```

Tailwind is configured as a PostCSS plugin. If these directives are removed, the utility classes in the React components will not be generated and pages will appear largely unstyled.

## Palette roles

| Token | Role |
| --- | --- |
| `--brand-950` / `--brand-900` | Deep neutral/lavender ink; strong brand surfaces |
| `--brand-800` / `--brand-700` | Primary lavender actions and navigation accents |
| `--brand-50` / `--brand-100` | Soft lavender supporting surfaces |
| `--paper` / `--paper-deep` | Soft linen and pale slate application backgrounds |
| `--surface` / `--surface-soft` | Cards and form surfaces |
| `--clay` / `--clay-soft` | Grey-olive secondary accent and restrained emphasis |
| `--amber` / `--amber-soft` | Attention and pause states |
| `--red` / `--red-soft` | Destructive actions and errors |
| `--blue` / `--blue-soft` | Operator identity and informational states |

## Typography

The UI uses Plus Jakarta Sans for display headings and DM Sans for body text, with Noto Sans Bengali and Noto Sans Devanagari fallbacks. Google Fonts are requested at runtime; system sans-serif fallbacks remain available. Token numbers use a monospaced stack.

## Interface distinctions

- Citizen pages prioritise readable service descriptions, clear search/filter controls, and simple next actions.
- Operator pages prioritise dense but scannable queue information, stable workstation context, and unmistakable action states.
- The public display uses high contrast, oversized token typography and read-only information.
- Authentication pages use a centred form surface with a role-specific accent. Theme and language controls are shared across the app; English is the default, with Bengali and Hindi available.

## Responsive and accessibility principles

- Layouts should remain usable at 320px width and above.
- Status must be communicated with text as well as colour.
- Controls retain visible keyboard focus.
- Motion is reduced when `prefers-reduced-motion` is enabled.
- Keep touch targets comfortably sized and avoid horizontal overflow.

## Adding new UI

Prefer existing Tailwind utility classes and design tokens. Use a reusable class in `src/index.css` only when multiple pages need the same treatment. Do not add one-off gradients, glass effects or arbitrary colour values to individual pages without a documented reason.

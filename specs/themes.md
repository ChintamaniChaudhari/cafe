# CafeOS: UI/UX Theming & Motion Engine Spec

**Document Version:** 1.0.0-UI  
**Subsystem:** Frontend (React / Tailwind / Framer Motion)  
**Status:** READY FOR IMPLEMENTATION  

---

## 1. The Engineering Philosophy

The objective of the CafeOS frontend is to serve as a **White-Label B2B Platform**, not a novelty consumer app. Theming relies on CSS variables and fluid mathematical animations, not hardcoded assets or gimmick particle effects. 

The software must feel like a native, premium iOS application running inside a mobile browser. 

### Core UI Guardrails
1. **Dynamic CSS Variables:** Tailwind utility classes must map to CSS variables (e.g., `bg-theme-primary`), allowing the entire app to instantly re-skin when a new JSON theme payload is fetched from the backend.
2. **Spring Physics Over Easing:** Static CSS `ease-in-out` transitions are banned for layout shifts. All structural animations (modals, drawers, layout changes) must use spring physics via `framer-motion` to simulate real-world weight and momentum.
3. **Skeleton First:** Loading spinners are banned for primary content fetches. The app must render structural skeleton components that perfectly match the final layout to prevent Cumulative Layout Shift (CLS).

---

## 2. The Dynamic Theme Schema (JSON Payload)

The frontend `ThemeProvider` will ingest this JSON structure to apply the cafe's specific branding.

```json
{
  "theme_id": "artisan_base",
  "name": "Artisan Coffee Roasters",
  "colors": {
    "primary": "#8B5A2B",
    "background": "#FDFBF7",
    "surface": "#FFFFFF",
    "text_main": "#2C2C2C",
    "text_muted": "#7A7A7A"
  },
  "typography": {
    "heading_font": "Montserrat, sans-serif",
    "body_font": "Inter, sans-serif"
  },
  "ui_geometry": {
    "border_radius": "0.5rem",
    "button_style": "solid" // enum: solid, outline, ghost
  },
  "motion_profile": "smooth" // enum: snappy, smooth, elegant, bouncy
}

## 3. The 4 B2B Base Archetypes
If a cafe owner does not want to manually configure colors, they can select from one of four pre-configured, highly polished archetypes.

| Archetype | Target Customer | Visual Profile | Motion Profile (framer-motion) |
| --- | --- | --- | --- |
| The Artisan | Specialty Coffee, Third-Wave | Warm earth tones, high whitespace, geometric fonts. | `smooth` (mass: 1, stiffness: 200, damping: 25) |
| Fast Casual | QSR, High-Volume Burgers/Pizza | High contrast, solid primary colors, thick bold typography. | `snappy` (mass: 0.8, stiffness: 400, damping: 25) |
| Fine Dining | Premium lounges, upscale bars | Deep charcoal/black backgrounds, gold accents, elegant serifs. | `elegant` (mass: 1.2, stiffness: 120, damping: 20) |
| The Quirky | Gen Z, Boba shops, Bakeries | Pastel colors, soft shadows, heavily rounded corners, soft sans-serifs. | `bouncy` (mass: 1, stiffness: 300, damping: 15) |

## 4. Required Micro-Interactions
The UI engineer must implement the following specific framer-motion sequences to achieve the premium B2B feel:

### A. The "Cascading Menu" Reveal
- **Trigger:** When a user clicks a menu category (e.g., "Beverages").
- **Execution:** The list of menu items does not appear instantly. It uses a `staggerChildren` variant.
- **Effect:** Each item slides up 20px and fades in (opacity: 0 -> 1), with a 50ms delay between each item.

### B. The "Drawer Spring"
- **Trigger:** Opening the Shopping Cart or a Filter Menu.
- **Execution:** The drawer must anchor to the bottom of the screen (bottom-0) and animate upward.
- **Effect:** It must use a spring configuration that allows a tiny, almost imperceptible "bounce" at the top of its trajectory to feel like a physical sheet of paper sliding over the screen.

### C. The "Haptic Add-to-Cart" Morph
- **Trigger:** User taps the `[ + Add ]` button on a menu item.
- **Execution:** 
  - The button shrinks slightly (scale: 0.95) on `whileTap`.
  - The text swaps to a checkmark `[ ✓ ]`.
  - The Cart Icon in the top navigation bar subtly scales up and down (scale: 1.2 -> 1.0) to draw the user's eye, confirming the item was captured.

## 5. Developer Implementation Mandate
To the AI or Engineer implementing this specification:
- Initialize a `ThemeContext.tsx` provider that injects the JSON variables into the CSS `:root`.
- Configure `tailwind.config.js` to read from those CSS variables (e.g., `colors: { primary: 'var(--color-primary)' }`).
- Wrap page transitions and structural modals in `<AnimatePresence>` to ensure exit animations render before unmounting.
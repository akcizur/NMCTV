# NMCTV public website — GUI-aligned theme

The static GitHub Pages site uses the same visual language as the NMCTV web workspace. It remains a lightweight, framework-free HTML/CSS/JavaScript site, separate from the Next.js application.

## Visual direction

Graphite minimalism: quiet dark surfaces, precise typography, thin dividers, spacious page layouts and restrained monochrome contrast. The site should read as the public face of the product UI, not as a separate editorial theme.

## Design tokens

| Token | Dark | Light |
| --- | --- | --- |
| Background | `#08090b` | `#f4f5f7` |
| Surface | `#101216` | `#ffffff` |
| Raised surface | `#15181e` | `#eaedf1` |
| Foreground | `#f3f4f6` | `#171b22` |
| Muted text | `#8e929b` | `#68717d` |
| Divider | white at 9% | graphite at 11% |
| Selected control | `#e8eaee` | `#171b22` |

## Typography

- Inter: interface and body typography.
- JetBrains Mono: eyebrow labels, technical metadata and small status details.
- No decorative serif or accent-colour layer; hierarchy comes from scale, spacing and contrast.

## Layout and controls

- Keep page content on the page canvas, not inside a universal card.
- Use editorial columns and thin dividers instead of heavy panel borders.
- Preserve the existing responsive navigation and EN/CZ translations.
- Every button is circular or pill-shaped. The language and appearance controls are circular; primary actions are pill-shaped.
- Light/dark appearance is stored in local storage and restored before stylesheets render.

## Implementation

- `site/assets/site.css` contains the shared layout.
- `site/assets/zen-theme.css` contains the graphite token layer and light-theme overrides.
- `site/assets/site.js` handles bilingual content and the appearance control.
- The Pages site has no runtime framework dependency and does not host the NMCTV application backend.

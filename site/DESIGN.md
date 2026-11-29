# NMCTV public website — design theme

The public website uses `zen-theme` as its visual reference. The reference is translated into a lightweight static-site implementation; its React dashboard and sample business content are not copied.

## Visual direction

Warm editorial minimalism: paper-like surfaces, graphite typography, quiet rules, ample whitespace, precise metadata and a restrained terracotta signal accent. The pages should feel like a considered product publication rather than a dashboard template.

## Design tokens

| Token | Value | Use |
| --- | --- | --- |
| Background | `#e9e5da` | Main page canvas |
| Foreground | `#1f1d1b` | Primary text |
| Card | `#f3efe4` | Light surface / elevated content |
| Primary | `#2b2b2a` | Dark controls and contrast sections |
| Secondary | `#d6d1c4` | Secondary surfaces |
| Accent | `#e5e1d5` | Quiet emphasis |
| Muted | `#d3cdbf` | Dividers and subdued surfaces |
| Muted foreground | `#5e5a50` | Secondary text |
| Chart accent | `#f4694a` | Small active / signal details |
| Radius | `.5rem` | Inputs and non-button surfaces |

## Typography

- Inter: primary interface and body typography.
- Playfair Display: editorial italic emphasis and selected display phrases.
- JetBrains Mono: eyebrow labels, technical metadata and small status details.

## Layout

- Keep page content on the page canvas, not inside a universal card.
- Use editorial columns, bento-like grouping only when the content benefits from it, and thin dividers instead of heavy panel borders.
- Keep generous whitespace and restrained surface contrast.
- Use the existing bilingual EN/CZ content and navigation structure.

## Controls

All buttons must be circular or pill-shaped. Do not introduce rounded-rectangle or square buttons. Inputs, code blocks and content surfaces may use their own restrained radius.

## Implementation

`site/assets/site.css` is the canonical base stylesheet and `site/assets/zen-theme.css` contains the theme layer loaded after it. The static site must remain independent of the Next.js app in `web/`, with no runtime framework dependency.

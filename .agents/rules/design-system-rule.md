---
trigger: always_on
---

# Design System Rules

This project's design tokens are generated from Figma into a CSS custom-properties file (the token file). This file states the rules for *using* those tokens correctly. It does not restate token values — token names and resolved values can change on the next Figma export, and this file must not become a second, stale source of truth. If you need to know a resolved value, read it from the token file at build/edit time, don't hardcode it here or anywhere else.

Violating a **MUST** below means the task failed, even if the UI renders and looks correct today.

## Source of truth

- **MUST**: The token file is generated automatically and is never hand-edited. If a token is missing, wrong, or needs to change, that change happens in Figma and gets re-exported — not patched directly in the CSS file.
- **MUST**: Do not create a second, parallel set of color/spacing/typography constants (e.g., a JS theme object with hardcoded hex codes) that duplicates what the token file already defines. There is exactly one source for these values.

## Color usage

- **MUST**: UI code applies semantic color role variables (`--color-*`, e.g. `--color-primary`, `--color-on-surface`, `--color-surface-container`) to elements. Never apply a primitive palette variable (`--primitive-color-*`) directly to a UI layout.
- **MUST**: An "on-X" color token is only ever used for content (text, icons) sitting on top of its matching "X" token's background. Do not pair `--color-on-primary` with a `--color-surface` background, or any other mismatched combination — this breaks the contrast guarantees the pairing was designed for.
- **MUST**: Error states use the `--color-error` / `--color-on-error` / `--color-error-container` / `--color-on-error-container` group exclusively. Do not reuse the primary or secondary palette to represent an error or destructive action.
- **PREFER**: When a new UI state needs a color and no existing semantic role fits, treat that as a signal to request a new token from the design system rather than improvising with a primitive value or an arbitrary hex code.

## Spacing

- **MUST**: All padding, margin, and gap values use the spacing scale tokens (`--spacing-new-group-*`). Do not write arbitrary pixel values for spacing (e.g. `padding: 13px`) when a token at or near that value exists.
- **MUST**: If a genuinely new spacing value is needed that the scale doesn't cover, flag it rather than silently inventing an off-scale pixel value inline.

## Typography

- **MUST**: Text styling uses the typography tokens or their corresponding utility classes (e.g. `.typography-body-large`, or the underlying `--typography-body-large-*` variables), not hardcoded `font-size`, `line-height`, `letter-spacing`, or `font-weight` values.
- **MUST**: `font-family` is never hardcoded to a literal string in component code. It comes from the typography token's `font-family` value, so a font swap in the design system propagates everywhere automatically.
- **MUST**: Do not mix a typography token's font-size with a different token's line-height or letter-spacing. Each named style (`body-large`, `headline-small`, etc.) is used as a complete, matched set — not cherry-picked properties.

## Elevation and effects

- **MUST**: Box shadows use the effect tokens (`--effect-hard-shadow`, `--effect-medium-shadow`, `--effect-soft-shadow`). Do not write a custom `box-shadow` value inline when one of these three covers the intended elevation.

## Theming and scalability

- **MUST**: Because all UI consumes semantic `--color-*` roles rather than primitives, a future theme change (rebrand, dark mode) must be achievable by changing the token file alone. If a component's styling can't respond to a token-file change without a code edit, that component has violated this file's purpose — even if it currently renders correctly.
- **MUST**: Do not introduce inline styles or CSS-in-JS values that bypass the token variables for any property this file covers (color, spacing, typography, shadows). If the design system doesn't yet have a token for a specific need, flag it — don't route around it with a magic number.
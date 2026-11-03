# Accessibility

The target is **WCAG 2.2 AA** for both apps and every `@wesang/ui` component. These rules hold for new components and for changes to old ones; a review asks about them, and Storybook's a11y panel (axe) fails visibly on a violation (`a11y: { test: 'error' }` in `packages/ui/.storybook/preview.ts`).

## How we get there

- **Behaviour from React Aria.** Interactive components wrap `react-aria-components` (focus, keyboard, roles, `aria-*`, press vs. click, hover only for pointers). Do not rebuild a button, link, menu, dialog or tab from a `div`.
- **Styles from tokens.** Colours come from tokens chosen for contrast: text 4.5:1 against its background (3:1 for large text), focus rings and the edges of controls 3:1. A new colour token is checked before it is used for text.
- **States in attributes** (`data-hovered`, `data-focus-visible`, `data-selected`…), as React Aria sets them: the look follows the real state.

## Rules

**Keyboard and focus**
- Everything a pointer can do, the keyboard can: Tab reaches it, Enter / Space presses it, Escape closes what opened.
- Focus is always visible: `--ws-focus-ring`, 2px, on `data-focus-visible` (not on a mouse click).
- A modal holds focus and gives it back when it closes (`Modal` does); its × closes like Escape (CLAUDE.md, design system rule 7).

**Names and roles**
- Every control has a name a screen reader says: its visible text, or `aria-label` when it has none (`IconButton` requires one). The name says what happens or where it goes, never "here" or "click".
- An action is a `Button`, a navigation a `Link` — never the other way.
- A decorative picture or mark is `aria-hidden`; a meaningful one has text (`alt`, or text beside it).
- Text that is cut (`TruncatedText`) stays whole for screen readers and shows whole on hover.

**Links** (CLAUDE.md, design system rule 11; `Link` of `@wesang/ui`)
- In a sentence `variant="inline"`: underlined always — dotted at rest, solid on hover — since colour alone does not tell a link apart (WCAG 1.4.1).
- A name the layout presents as a link (a list's or a row's title, a heading): the default `standalone`, underlined on hover.
- **Another site opens in a new tab and says so:** `Link` does it by itself for an absolute `http(s)` href — `target="_blank"`, `rel="noreferrer"`, an ↗ after the text, and "opens in a new tab" for screen readers. `externalMark={false}` leaves the ↗ out where the links are plainly other sites (a row of platform names); the spoken cue stays. No raw `<a>` in the apps.

**Colour and motion**
- Never colour alone: a state or a status also has text, an icon or a shape (the Attention bar's lines say what is wrong; a check says ✓ / ✕ and words).
- `prefers-reduced-motion`: an animation becomes a fade or a slow pulse, or stops (`Skeleton`, `Modal`, `Popover`, `Tooltip`, `Toast`, the disco ball's spin).

**Changes on the page**
- Something that appears on its own and stays (a bar, a status) is announced politely (`Banner`: `role="status"`); a passing event is a `Toast`. Errors next to a field are tied to it (`Form` with `validationErrors`); a failure of the whole action is `role="alert"`.
- Content on its way is shown, not left blank (`Skeleton`), with its state told apart (CLAUDE.md, design system rule 10).

**Size and layout**
- A target is at least 24 × 24 px (WCAG 2.5.8), or spaced so that a 24 px circle around it touches nothing else. Links inside a sentence are exempt.
- Text can grow to 200 % and a page works at 320 px wide without scrolling sideways; components adapt to their container (design system rule 8).

**The 3D views** (the disco ball): the canvas is not reachable by a screen reader, so the same songs and links are always available as plain HTML (the list view, the ball's popover with real links).

## A new component: before it is done

1. Built on React Aria where it is interactive; keyboard works without a mouse.
2. Its stories show every state, and the a11y panel shows no violation in any of them.
3. Focus ring visible; name given (text or `aria-label`); nothing told by colour alone.
4. Reduced motion handled if it moves; 24 px targets; works in a narrow container.
5. The props that matter for accessibility are documented in its JSDoc (as `Link`'s `variant` and `external`).

# Feedback and interaction craft

Use during the Craft phase when a control's pending, success or failure feedback
feels unreliable, or when hover, press, tap or tooltip behaviour misfires. Follow
one action from idle through pending to success or failure, then repeat it. Try
the same control with a pointer, a keyboard and a tap. Watch the neighbouring
controls as closely as the one that changes.

## Pending, success and failure

- **Keep neighbours still.** A pending label must not resize its button and pull
  the next control out from under the pointer. Stack both labels in one grid
  cell so the widest one sets the width, show only the current one, and expose
  only the current one to assistive technology. Test the longest translation and
  allow wrapping at narrow widths.

  ```css
  .save { display: inline-grid; place-items: center; }
  .save > span { grid-area: 1 / 1; }
  ```

- **Guard duplicate submits at once.** If fast responses flash a spinner, delay
  only the decoration and cancel it on completion. Never hold a finished action
  open to finish an animation. On failure restore the action and keep the input.
- **Repeatable success feedback.** For Copy and similar actions, keep the button
  and focus in place and swap the glyph in a fixed slot only after the operation
  succeeds. Keep the accessible name stable and announce the result through an
  existing status region. A second press before the reset cancels the old reset
  and ignores results from older attempts. Clear timers on unmount. When the
  operation is denied, the success state never appears.
- **Skeletons match content.** Compare the placeholder with real content at the
  narrowest supported width: aspect ratio, line height and padding. Reserve known
  dimensions instead of inventing a fixed height for variable content. During a
  refresh, keep still-valid results visible and mark them as stale. On first load,
  slow, empty and failed responses each resolve to a distinct state.

## Hover, press and touch

- **Hover never sticks on touch.** Keep the resting state usable without hover
  and limit hover styling to hovering, fine pointers. Secondary row actions are
  visible by default. On a fine pointer they may appear on hover or when anything
  in the row has focus, with their space reserved so the title never moves. Hide
  only optional actions: essential actions stay outside the hidden group and
  always visible. A touchscreen laptop can report a fine primary pointer, so also
  skip the hiding when any coarse pointer is present.

  ```css
  @media (hover: hover) and (pointer: fine) and (not (any-pointer: coarse)) {
    .row:not(:hover):not(:focus-within) .optional-actions {
      opacity: 0;
      pointer-events: none;
    }
  }
  ```

- **Press feedback** follows `animations.md`. Keep a static pressed cue, such as
  a background change, that survives reduced motion. Skip press scale on repeated
  toolbar actions, large rows and controls with their own press treatment.
- **One tap highlight.** Suppress the browser's tap highlight only on a control
  that has its own pressed background. Keep it where scale is the only feedback.
- **Hit areas** follow `states-interaction.md`. Extend a small icon target with
  padding or a positioned pseudo-element instead of enlarging the glyph, and
  click the gap between adjacent controls to confirm the targets do not overlap.
- **Decoration lets clicks through.** Fades, glows and gradients over controls
  use `pointer-events: none` and `aria-hidden="true"`. Dismissible backdrops and
  hit-area extensions stay interactive. Tap the covered edge and confirm the
  control fires once.
- **Tooltip groups.** Use an opening delay so sweeping across a toolbar does not
  flash every tip. Once one is open, let adjacent tips open immediately during a
  short grace period. Keyboard focus shows the tip without the delay.

Source lineage: jakubkrehel/make-interfaces-feel-better (MIT) `feedback.md` and
`interactions.md` at `2a1d3affe5ba207b68e084feef52b3254e9f7485`, adapted into the
unified `design-with-ai` Craft phase.

# Spatial decision context: action, comparison, and device changes

These sources complement the typed decision query. They are analogies, research
results, or platform guidance, not profile coverage or current product audits.
Use the part that answers the open question; do not copy the source surface.

## Object action and visible consequence

- **Research prototype: [MIT metaDESK](https://tangible.media.mit.edu/project/metadesk/) and
  [Tangible Bits, Fig. 4-5](https://courses.media.mit.edu/2014spring/mass62/contents/blogs.dir/16/files/sites/7/2014/02/ishii-chi97-tangible-bits.pdf)
  .** A physical landmark has a corresponding place on the map; moving it translates the map,
  and two landmarks can constrain orientation and scale. The project photographs show the
  physical handles in the same working area as the map. This is a prototype demonstration, not
  a usability comparison or a reason to require hardware. Transfer when the gesture has a
  predictable spatial meaning and the consequence can be seen as it happens. If the task is
  exact entry, search, or an occluded/dense target, a conventional route may work better.
  [Reality-Based Interaction](https://www.cs.tufts.edu/~jacob/papers/chi08.pdf) supplies the
  trade-off lens (e.g. realism vs. efficiency, expressiveness, and accessibility), not a
  product example.
- **Professional practice vs. measured result:
  [Dead Space UI design talk](https://www.youtube.com/watch?v=pXGWJRV1Zoc) and
  [Peacocke et al., Fig. 3 and Sections 5-10](https://www.yorku.ca/mack/ec2018.pdf) .** The cyan
  health indicator is located on the character; inventory is a different representation. The
  separately tested shooter was a research prototype, not Dead Space. A spatial path helped
  navigation in the tested maze, but HUD minimaps came close; for weapon identification a name
  on the object performed worse. The study isolates display tasks with experienced players.
  Transfer the comparison, not the result: test the needed information in the actual work view
  against a legible conventional alternative. Space may still earn its place through
  orientation, readability, atmosphere, or visual identity without carrying a control.

## Linked state, simultaneous comparison, and detail

- **Controlled simulation:
  [FAA Planning Interface, Fig. 1 and Results](https://www.faa.gov/sites/faa.gov/files/data_research/research/med_humanfacs/oamtechreports/0222.pdf#page=9)
  .** A token and its radar target highlight as one identity, while planned order remains
  distinct from actual positions. The figure shows grouped tokens beside radar datablocks. The
  companion [sequencing study](https://rosap.ntl.bts.gov/view/dot/40475) reported easier plan
  formation and reduced tactician workload for that aid; its suggested order still needed
  checking. Transfer linking when people otherwise have to match identities mentally. Do not
  equate proposed and committed states, rely on hover for the only cue, or infer a general
  performance gain. The
  [live Vega-Lite example](https://vega.github.io/vega-lite/examples/brush_table.html) makes
  the same linkage tangible on the web and shows a limit: its deliberately capped row preview
  does not show the full selected set.
- **Research visualization:
  [Rao and Card, Table Lens, Fig. 1-3](https://courses.ischool.berkeley.edu/i247/f05/readings/Rao_TableLens94.pdf#page=2)
  .** Rows and columns remain straight; the focus enlarges a subset, while peripheral cells
  make patterns visible with less detail. Transfer when finding a pattern and inspecting
  selected values is the job. A compressed unreadable cell is not an exact comparison. For
  differences between distant entities, a shared aligned comparison or multiple pinned foci
  may fit better; for a single inspection, separate overview and detail can be clearer, at the
  cost of gaze shifts. These are transfer trade-offs, not measured benefits of a new
  implementation.
- **Adaptive web study:
  [Constraint-Based Breakpoints network demo](https://responsive-vis.github.io/breakpoints/demos/networks)
  .** The same network has matrix, arc and node-link representations; the last is not a
  miniature matrix. This suggests switching when actual labels, data volume or available
  height invalidate an encoding. Do not swap away the only comparison needed for the task.
  [Responsive Multiple-View Visualization](https://content.ieeevis.org/year/2023/paper_v-tvcg-10029921.html)
  retargets the layout and then adapts individual encodings. Its study reports preference/ease
  under its comparison conditions, not state continuity or a universal mobile layout. Use it
  when the question is how to recompose several concurrent views, rather than as another
  record about when to replace one encoding.

## Different devices, recognizable work

- **Professional practice:
  [Shapr3D's illustrated design rationale](https://www.shapr3d.com/content-library/behind-the-shapr3d-user-interface-refresh)
  .** The design team distinguishes stable tool and navigation anchors from actions that
  follow the selection. Preserve what users recognize and return to, not pixel coordinates:
  e.g. keep the selected work object and its consequence visually prominent while moving
  precise commands to a touch-friendly location. Whether the resulting composition has its own
  hierarchy and visual character must be seen, not inferred from shared colors, state or
  brand.
- **Platform guidance:
  [Android list-detail](https://developer.android.com/develop/ui/views/layout/canonical-layouts#list-detail)
  ,
  [Apple Split Views](https://developer.apple.com/design/human-interface-guidelines/split-views)
  and [Apple Layout](https://developer.apple.com/design/human-interface-guidelines/layout) .**
  Android documents the selected detail surviving pane collapse and the selected row returning
  on expansion. Apple illustrates reflow and recommends testing available window size and
  content, not assuming fixed devices. These are guidance, not proof of quality or user
  performance. A sequential narrow layout loses co-visible comparisons even while semantics
  survive; if those comparisons matter, offer a narrow composition that still performs them.

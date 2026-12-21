# Environmental mysteries

Use for an exploration puzzle in a room or scene: an escape room, an
interactive portfolio, a first-person adventure, or any place where physical
clues lead to a deduction and a final input. For the route through a generated
level use [procedural dungeons](procedural-dungeons.md).

Work backward from one deduction the visitor can put into words. Write down
what they should infer, which objects support it and where they act on it. Keep
the solution out of public descriptions, previews and page metadata.

## Lay a trail

- Give the first clue an ordinary reason to be visible, such as a repair log
  that mentions something jammed in a door.
- Let the next object reward that observation physically: a paper edge behind
  the hinge shows only when the door opens, and only from the side where the gap
  is. Different clues use different actions.
- Keep an evidence table while designing: ID, location, prerequisite,
  observable evidence, intended interpretation and persistent reward. Trace the
  prerequisites from a fresh visit.
- Every gated clue has a reachable hint on the accessible side of its gate.
- Signal meaningful actions with shape, sound or text as well as colour.

## Separate discoveries from guesses

- Give every collectible its own ID, even when two scraps carry the same
  printed letter. Collecting adds it once; inspecting it again shows the same
  evidence.
- Store inventory order separately from ownership, so rearranging never changes
  what the player owns. On restore, drop unknown IDs, remove duplicates and add
  owned items missing from an older save.
- A sketch, receipt or repeated phrase can show how evidence combines. After a
  wrong attempt, every necessary clue stays revisitable, and feedback says what
  is missing without making the inference for the player.
- Put optional endings and bonus material after the solution, and load heavy
  rewards only when opened.

## Play both sides of every gate

From an empty save, solve in the intended order, then find the independent
clues in reverse order. Try duplicate pickups, a wrong guess, reloading after
moving an object, and reloading halfway through reordering the inventory. Test
each action on the visible object and through its accessible control. Finish by
reaching the reward on a fresh run using only what a visitor can discover in the
room.

Source lineage: MengTo/skills (MIT) `game-development/design-an-environmental-mystery`
at `b94a46da91b50358f961db38ad27c37ac10beb69`, adapted as methods.

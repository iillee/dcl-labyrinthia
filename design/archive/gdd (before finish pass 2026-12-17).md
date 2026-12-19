# Labyrinthia

*Work in progress · grown from gdd-template.md*
*Harvest draft: loop, controls, daily model and look written from the built scene and Luke's choices; promise, pillars and return reasons are agent drafts; audience, prize, social plans and the week plan are still open.*

**Decentraland Creator Success Program**

| | |
|---|---|
| Public experience title | Labyrinthia — IP & [Content Policy](https://decentraland.org/content/) status: owner declaration: `TBD: not discussed yet`; name screening: not searched; unresolved: `TBD: not discussed yet` |
| Deployment target | World labyrinthia.dcl.eth |
| Studio / team name | `TBD: not discussed yet` |
| Date | 2026-12-17 |
| Contact (Discord + email) | Discord: ile · email: lukeeescobar@gmail.com |

---

## 0. TL;DR

| | |
|---|---|
| **Player promise** | You explore a flooded maze city. You carry and throw glowing orbs into matching bowls to drain the water and reach the finish below. [agent-decided] |
| **Primary player** | `TBD: not discussed yet` |
| **Current status** | Playable core loop in the World labyrinthia.dcl.eth: four stacked layers, three colored orbs and bowls, the finish bowl, and the daily puzzle. Recent changes are built locally and not yet checked in-game. |
| **Requested round** | `TBD: not discussed yet` |
| **Live at end of the round** | `TBD: not discussed yet` |

---

## 1. Player Promise

**One-line promise**

> You explore a flooded maze city. You carry and throw glowing orbs into matching bowls to drain the water and reach the finish below. [agent-decided]

**Why this game**

`TBD: not discussed yet`

---

## 2. First Minutes & How to Play

| Time | Player experience |
|---|---|
| **0–5 seconds after control** | The screen fades in from a dark cover. You stand on Layer 1, atop a tall terracotta maze above calm water. A tall magenta light beam marks the magenta orb. [HYPOTHESIS H2-01] |
| **5–10 seconds** | You walk to the orb. When you reach it, it jumps into your hands above your head with a chime. |
| **10–60 seconds** | You carry the orb toward the magenta bowl, then drop it or hold F to throw it. When it rests in the bowl, the water sinks and shows the next layer. |
| **1–3 minutes** | On the newly dry layer you find the yellow orb and its yellow bowl, and the water drains again. |
| **3–10 minutes** | The green orb and bowl drain the water again. A white light beam shows the finish bowl at the bottom; walking in opens "DAILY PUZZLE COMPLETE!" with your time. |
| **Natural stopping point** | You see your time and can reset today's puzzle. `TBD: not discussed yet` — what makes you want to return tomorrow. |

These timings are estimates from the built flow, not measured. Typical run length: open while level size is tuned — Luke plans to shrink the footprint to tighten pacing as the puzzle evolves.

**Player-facing How to Play**

- Walk over an orb to pick it up.
- Put each orb in its matching bowl.
- Beat other players' times on the daily leaderboard.

---

## 3. Core Loop

| # | Step (verb) | What the player does (Player input → what they see or hear → what changes) | Why do it again? |
|---|---|---|---|
| 1 | Explore | Walk, jump, dash, glide and swim through the stacked walkways; open the overhead view to look around → tall colored light beams show where the orb and bowl are → you find the orb for this layer. | Each drain uncovers a new layer to explore. |
| 2 | Carry | Walk over the orb → it jumps into your hands with a chime and you hold it above your head → you carry it toward its bowl. Starting a glide makes you drop it. | The orb is the key to the next layer. |
| 3 | Drop or throw | Tap F to drop the orb at your feet, or hold F to charge and release to throw → the F slot fills blue, turns gold at the best moment, and red if held too long; a "clogck" plays on release; the orb flies, bounces and rolls → the orb lands where you aimed, or tumbles away if you held too long. | Throwing can reach a bowl across a gap and save walking. [HYPOTHESIS H2-02] |
| 4 | Seat and drain | Get the orb into the bowl of the same color → a grind and a water sound play while the water sinks over about 9 seconds → the next layer is dry, its orb and bowl appear, and after the third drain the white finish bowl appears. | Each drain is a visible reward and opens new space. |
| 5 | Finish | Walk into the white finish bowl → a celebration sound plays and the popup shows "DAILY PUZZLE COMPLETE!", your time and today's best → the run ends and you can reset today's puzzle. | You can try again for a faster time. |

| | |
|---|---|
| **One complete loop takes** | One orb, from finding it to seating it and watching the drain. Length: varies with skill and still being tuned (footprint will likely shrink for faster runs). A full run has three orbs and drains, then the finish. |
| **Decision, challenge, or expression** | Choosing the route through the maze; carrying the orb or throwing it across gaps; timing the throw charge so it does not burn out; using the overhead view to plan. |
| **Shortest satisfying visit / typical session** | One completed daily run / 1–3 runs chasing a faster time (exact minutes TBD as level footprint shrinks to tighten pacing). |
| **Why repetition 10 remains appealing** | Everyone gets a new maze each day (UTC date), so routes, orb spots and bowls change daily. Replaying the same day can be a race against your own best time. [HYPOTHESIS H2-03] |

**Pillars**

1. Cozy, not rushed: the timer is hidden during play. (Luke's choice)
2. The beauty of the water reveal. (Luke's V0 priority, Dec 16) [agent-decided]
3. A shared daily puzzle that each player solves alone. [agent-decided]

---

## 4. Why Players Come Back

### 4.1 The next-day (D1) sentence

> "A player who enjoyed their first session returns the next day (D1) because Hook 1, the new daily maze, gives everyone a fresh puzzle and a new race for the fastest time, which they know or anticipate from finishing today's puzzle and seeing the daily leaderboard." [agent-decided]

### 4.2 The progression chain

| Moment | What persists or has been built? | What becomes possible next? | How can another player tell? |
|---|---|---|---|
| **End of first session** | Today's best time, kept only for the current play session. Nothing is saved between visits yet. | Replay today's puzzle to beat your own best. | Only if a saved, shared leaderboard exists: `TBD: not discussed yet` |
| **End of first week** | `TBD: not discussed yet` | `TBD: not discussed yet` | `TBD: not discussed yet` |
| **Week 3+ — what takes more than two weeks?** | `TBD: not discussed yet` | `TBD: not discussed yet` | `TBD: not discussed yet` |

### 4.3 Two return hooks

| Selected hook | Exact trigger or timing | What the player anticipates | Reminder channel + no-reminder fallback |
|---|---|---|---|
| **1. Fresh daily maze** | A new procedural maze seed for everyone at 00:00 UTC each day. | The layout and optimal route change every day — a different way to play the puzzle each time. | No reminder channel yet. Without reminders, the player remembers that the maze changes each day. [HYPOTHESIS H4-01] |
| **2. Daily top-3 Credits race** | Shared daily leaderboard for that day's seed; top three fastest times win Decentraland Credits. | A daily speedrun contest with a concrete prize — worth returning each day for a fresh shot at the podium, and replaying to shave seconds off your route. | Leaderboard visible in-scene on completion; external reminder/announcement channel still TBD. |
| **3. Cosmetic unlocks** | Milestone-based cosmetic unlocks earned across daily runs (candidate hook, Luke Dec 17; exact unlock criteria and items TBD). | Gives steady multi-day progression even when you don't place in the top three for Credits. | Progress shown on completion screen once persistent player stats are added (TBD). |

Daily prize: Decentraland Credits paid to the top three fastest finishers each day (Luke, Dec 17). Exact Credit amounts and claim/distribution flow: `TBD: not discussed yet`.

---

## 5. Social by Design

| | |
|---|---|
| **The repeatable social loop** | Today players share the same daily maze and race on time, but each plays alone: orbs, water and progress are local to each player. A loop where one player's action changes another's play: `TBD: not discussed yet` |
| **The disappearance test** | If every other player vanished but their traces remained, only the daily leaderboard would lose meaning, once it shows other players. Today it shows only your own session best. Whether solo play is enjoyable is untested. |
| **From strangers to a group** | `TBD: not discussed yet` |
| **Recognition & continuity** | Players would first see other players' names on the daily leaderboard, once it is saved on a server. What persists between players: `TBD: not discussed yet` |
| **Quiet hours & player counts** | With nobody else online, a solo player can still solve the whole daily puzzle. Player counts and how a solo arrival meets others: `TBD: not discussed yet`. Tested count: not tested. |
| **Drop-in / drop-out** | Each player's orbs and water are local, so others arriving or leaving do not change your run. |
| **Visible play (the bystander test)** | Someone watching sees an avatar carry a glowing orb above its head, throw it, and the water sink to reveal a lower layer. [agent-decided] |
| **Shareable play (the memorable moment)** | `TBD: not discussed yet` |
| **Bring-a-friend** | `TBD: not discussed yet` |

---

## 6. Mobile-First

**Every core-loop verb on touch.**

| Core-loop verb | How it works with touch controls |
|---|---|
| Explore | Native joystick and jump button. Dash is a circle button. The eye button opens the overhead view, with zoom and rotate buttons. |
| Carry | Walking over the orb picks it up automatically, so no button is needed. This was fixed for the overhead view today and is not yet checked in-game. |
| Drop or throw | The F circle button: tap to drop, hold to charge and release to throw. The charge fills inside the button. In the overhead view a press drops the orb at your feet instead of charging (may be intentional; not confirmed). |
| Seat and drain | No input: the orb seats when it comes to rest in the matching bowl. |
| Finish | Walk into the white bowl. YES / NO on the popup are touch buttons. |

**UI plan.** Mobile uses round buttons above the native jump button and hides the native action buttons. Popups are centered, and the screen cover is oversized so no edge shows on phones or ultrawide screens. Not yet checked on a phone.

**Performance.** Targets and test device: `TBD: not discussed yet`. Not tested. The scene is large (100 × 100 parcels, about 360 lily pads, tall stacked layers).

**Desktop-only dependencies.** `TBD: not discussed yet`

---

## 7. World, Look & Story

**Story / world**

A layered, submerged ancient city, told as a procedural archaeological adventure. You bring each glowing orb to its bowl; the water drops and the next layer is revealed, until you reach the finish at the bottom. (Luke's direction, Dec 16) [agent-decided]

**Visual direction.**

Tall terracotta masonry walkways with modeled arches, stacked in layers over calm blue water, with bobbing lily pads from 2 to 20 m across. Colored bowls sit flush with the walkways, and tall pulsing light beams in magenta, yellow, green and white mark the orbs, bowls and finish. Signature shot: the water sinking away to reveal the next layer of the city. [agent-decided]

Sound: ocean ambience, water splashes, a grind and water loop when the water drains, a chime on pickup, a charge sound and "clogck" on throws, UI clicks, and a victory sound on the finish popup.

---

## 8. Audience & Comparables

**Primary player + arrival context**

`TBD: not discussed yet`

**How the first group arrives**

`TBD: not discussed yet`

**Deliberately not for**

`TBD: not discussed yet`

### Comparables

| | Comparable A — Decentraland if known; otherwise outside: `TBD: not discussed yet` | Comparable B — outside Decentraland: `TBD: not discussed yet` |
|---|---|---|
| What we observed works | | |
| What does not fit our audience or context—and why | | |
| What we will do differently | | |

---

## 9. 4 Week Plan (v1 scope)

| Week | What is playable / done |
|---|---|
| 1 — Prototype definition | `TBD: not discussed yet` |
| 2 — Core interaction + first-group test | `TBD: not discussed yet` |
| 3 — Core systems refinement | `TBD: not discussed yet` |
| 4 — Playable release, including testing and deployment | `TBD: not discussed yet` |

**What keeps the experience changing after launch**

- Without building a new level, variation comes from the daily seed: a new maze every UTC day. Planned updates or rotation: `TBD: not discussed yet`
- If an update is skipped, the daily seed still creates a new maze.
- `TBD: not discussed yet`
- One player behaviour that would change what we build next: `TBD: not discussed yet`.

**Not building in v1**

`TBD: not discussed yet`. Earlier V0 rule (Dec 16): no combat. Luke wants the design easy to switch to a shared or round mode later.

**Top risk + fallback.**

`TBD: not discussed yet`

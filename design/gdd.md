# Labyrinthia

*Work in progress · grown from gdd-template.md*
*Finish draft: every section now has content. Luke asked the agent to fill the open fields ("Can you just do it?"), so those lines are marked [agent-decided] until he reviews them. Four play claims are still untested hypotheses.*

**Decentraland Creator Success Program**

| | |
|---|---|
| Public experience title | Labyrinthia — IP & [Content Policy](https://decentraland.org/content/) status: owner declaration: original procedural maze world made by Luke Escobar; used assets come from his own scenes (Pixelwars, Flagtag, Cryocene) and from the DUCK UI kit [agent-decided]; name screening: not searched; unresolved: name screening still to run before submission |
| Deployment target | World labyrinthia.dcl.eth |
| Studio / team name | Luke Escobar (ile / iillee) [agent-decided] |
| Date | 2026-12-17 |
| Contact (Discord + email) | Discord: ile · email: lukeeescobar@gmail.com |

---

## 0. TL;DR

| | |
|---|---|
| **Player promise** | You explore a flooded maze city. You carry and throw glowing orbs into matching bowls to drain the water and reach the finish below. [agent-decided] |
| **Primary player** | For players who enjoy daily puzzles and racing for better times, arriving alone through the World link or Decentraland discovery, looking for a calm daily challenge with a prize for the fastest. [agent-decided] |
| **Current status** | Playable core loop in the World labyrinthia.dcl.eth: four stacked layers, three colored orbs and bowls, the finish bowl, and the daily puzzle. The daily leaderboard is session-local for now. Recent changes are built locally and not yet checked in-game. |
| **Requested round** | `TBD: Luke to confirm the round with Creator Success before submitting` (the Dec 16 notes describe V0 as a vertical slice for a funded V1 pitch) [agent-decided] |
| **Live at end of the round** | Players solve the same daily maze alone, see their time, compete on a saved daily leaderboard, and the top three fastest each day win Decentraland Credits. [agent-decided] |

---

## 1. Player Promise

**One-line promise**

> You explore a flooded maze city. You carry and throw glowing orbs into matching bowls to drain the water and reach the finish below. [agent-decided]

**Why this game**

I like building big generated spaces, and Labyrinthia grew out of the Pixelwars maze generator. The moment I care about most is the water dropping and showing the next layer of the city. [agent-decided — Luke's own words would be better here]

---

## 2. First Minutes & How to Play

| Time | Player experience |
|---|---|
| **0–5 seconds after control** | The screen fades in from a dark cover. You stand on Layer 1, atop a tall terracotta maze above calm water. A tall magenta light beam marks the magenta orb. [HYPOTHESIS H2-01] |
| **5–10 seconds** | You walk to the orb. When you reach it, it jumps into your hands above your head with a chime. |
| **10–60 seconds** | You carry the orb toward the magenta bowl, then drop it or hold F to throw it. When it rests in the bowl, the water sinks and shows the next layer. |
| **1–3 minutes** | On the newly dry layer you find the yellow orb and its yellow bowl, and the water drains again. |
| **3–10 minutes** | The green orb and bowl drain the water again. A white light beam shows the finish bowl at the bottom; walking in opens "DAILY PUZZLE COMPLETE!" with your time. |
| **Natural stopping point** | You see your time, today's best, and can open the daily leaderboard or reset today's puzzle. Tomorrow there is a new maze and a new race for the top three. [agent-decided] |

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

> "A player who enjoyed their first session returns the next day (D1) because Hook 1, the new daily maze and its top-three Credits race, gives everyone a fresh layout and a new shot at the podium, which they know or anticipate from finishing today's puzzle and seeing that the maze changes every day at 00:00 UTC." [agent-decided]

### 4.2 The progression chain

| Moment | What persists or has been built? | What becomes possible next? | How can another player tell? |
|---|---|---|---|
| **End of first session** | Today's best time. Today it is kept only for the current play session; a saved leaderboard is planned. | Replay today's puzzle to beat your own best, or come back tomorrow for the new maze. | On the daily leaderboard, once it is saved on a server. |
| **End of first week** | Planned: a saved record of daily finishes and best times, and progress toward in-game items. [agent-decided] | Planned: unlock in-game items (scene-side items, like in Flagtag), and try for the top three on new daily mazes. [agent-decided] | By the in-game items the player uses and by the name on the leaderboard. [agent-decided] |
| **Week 3+ — what takes more than two weeks?** | Planned: a growing set of in-game items earned across many daily runs. Exact items and unlock rules: `TBD: Luke to decide`. [agent-decided] | Planned: unlock more items that change how you play the puzzle. [agent-decided] | By the in-game items the player uses. [agent-decided] |

*End of the first week, as a scene:* You join and today's new maze fades in. You already know the rhythm: find the orb, carry or throw it to its bowl, watch the water drop. You finish faster than last week and check the leaderboard to see if you made the top three. You use an in-game item you unlocked after your first few daily finishes. [agent-decided]

In-game items and saved progress are planned, not built. Nothing is saved between visits yet.

### 4.3 Two return hooks

| Selected hook | Exact trigger or timing | What the player anticipates | Reminder channel + no-reminder fallback |
|---|---|---|---|
| **1. Fresh daily maze + top-3 Credits race** | A new procedural maze seed for everyone at 00:00 UTC each day; the top three fastest times on that day's shared leaderboard win Decentraland Credits. | The layout and best route change every day, and each day is a fresh shot at the podium and its prize. | The leaderboard is visible in the scene; no external reminder planned yet. Without reminders, the player remembers that the maze and the race reset each day. [HYPOTHESIS H4-01] |
| **2. In-game items** | Planned: in-game items earned across daily runs, scene-side items like in Flagtag, not Decentraland wearables (Luke, Dec 17). Exact items and unlock rules: `TBD: Luke to decide`. | Steady progress over many days, even for players who never reach the top three. | Progress shown once saved player stats exist (planned). Without reminders, the unfinished set of items is the reminder. |

Daily prize: Decentraland Credits paid to the top three fastest finishers each day (Luke, Dec 17). Credit amounts per place and how winners claim them: `TBD: Luke to decide`.

---

## 5. Social by Design

| | |
|---|---|
| **The repeatable social loop** | Player A finishes the daily maze and posts a time → Player B sees A's name and time on the daily leaderboard → B replays to beat A → the new ranking is visible to both, which gives them a reason to come back the next day. Other players are visible as avatars in the same maze, but each player's orbs and water are local. A shared or round mode could be added later (Luke wants the design easy to switch). [agent-decided] |
| **The disappearance test** | If every other player vanished but their traces remained, the daily race and leaderboard would lose meaning. The solo puzzle itself would still work. Today the leaderboard shows only your own session best. Whether solo play is enjoyable is untested. |
| **From strangers to a group** | There are no teams or roles. Players share the same maze and compare times on the leaderboard. [agent-decided] |
| **Recognition & continuity** | Players first see other players' names on the daily leaderboard. Planned: names that appear on the podium on several days become familiar rivals. [agent-decided] |
| **Quiet hours & player counts** | With nobody else online, a solo player can still solve the whole daily puzzle, because finding routes and draining each layer is the core of the game. If no earlier-player times exist yet, the player races their own best. Social play works from 2 players on the leaderboard. Ideal group and target player count: `TBD: not decided yet`. Tested count: not tested. [agent-decided] |
| **Drop-in / drop-out** | Each player's orbs and water are local, so others arriving or leaving do not change your run. |
| **Visible play (the bystander test)** | Someone watching sees an avatar carry a glowing orb above its head, throw it, and the water sink to reveal a lower layer. [agent-decided] |
| **Shareable play (the memorable moment)** | The last drain: the water sinks away and the white finish bowl and its light beam appear at the bottom of the city. [agent-decided] |
| **Bring-a-friend** | After a fast finish, a player might want a friend to try the same daily maze and compare times. Once the friend arrives, the two can race on the same layout and talk about routes. [agent-decided] |

---

## 6. Mobile-First

**Every core-loop verb on touch.**

| Core-loop verb | How it works with touch controls |
|---|---|
| Explore | Native joystick and jump button. Dash is a circle button. The eye button opens the overhead view, with zoom and rotate buttons. |
| Carry | Walking over the orb picks it up automatically, so no button is needed. This was fixed for the overhead view and is not yet checked in-game. |
| Drop or throw | The F circle button: tap to drop, hold to charge and release to throw. The charge fills inside the button. In the overhead view a press drops the orb at your feet instead of charging (may be intentional; not confirmed). |
| Seat and drain | No input: the orb seats when it comes to rest in the matching bowl. |
| Finish | Walk into the white bowl. YES / NO on the popup are touch buttons. |

**UI plan.** Mobile uses round buttons above the native jump button and hides the native action buttons. Popups are centered, and the screen cover is oversized so no edge shows on phones or ultrawide screens. Not yet checked on a phone.

**Performance.** Goal: smooth play on desktop Explorer, and playable on the Decentraland mobile client. Planned: the smaller level footprint Luke plans should reduce the number of tiles drawn. Not measured yet: no frame-rate or load-time tests on desktop or mobile so far. The scene is large (100 × 100 parcels, about 360 lily pads, tall stacked layers). [agent-decided]

**Desktop-only dependencies.** None known. The scene uses standard SDK7 features, and mobile touch buttons exist. Not yet checked on a phone. [agent-decided]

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

For players who enjoy daily puzzles and racing for better times, arriving alone through the World link or Decentraland discovery, looking for a calm daily challenge with a prize for the fastest. [agent-decided]

**How the first group arrives**

Through the World link labyrinthia.dcl.eth, Decentraland's Places and Events listings, and players sharing their daily times. Whether enough players overlap on the same day for a lively leaderboard is untested. [agent-decided]

**Deliberately not for**

Players looking for combat or fast action: the game is a calm puzzle with no combat. [agent-decided]

### Comparables

*Proposed by the agent; Luke has not confirmed playing either. The template asks for comparables the team actually played.* [agent-decided]

| | Comparable A — outside Decentraland: Trackmania, Track of the Day | Comparable B — outside Decentraland: Monument Valley |
|---|---|---|
| What we observed works | Not yet checked by Luke. The idea: one shared track per day, a public ranking by time, and players replaying to improve. | Not yet checked by Luke. The idea: calm, beautiful puzzle spaces where changing the space is the reward. |
| What does not fit our audience or context—and why | Trackmania is built around speed and precision driving, while Labyrinthia aims to feel cozy, with the timer hidden during play. | Monument Valley is a set of hand-made levels with no daily race or shared leaderboard. |
| What we will do differently | Hide the timer during play and reveal the time only at the finish, so the race is optional. | Generate a new maze every day and add a daily top-three prize. |

---

## 9. 4 Week Plan (v1 scope)

| Week | What is playable / done |
|---|---|
| 1 — Prototype definition | Design the puzzles. |
| 2 — Core interaction + first-group test | Redo the layout, generation algorithm and sizing to fit how complex the puzzles are. Save daily times on a server so the leaderboard shows all players. |
| 3 — Core systems refinement | Add in-game items earned across daily runs (scene-side items like in Flagtag, not wearables). Wire up the daily top-three Credits prize. Refine the core systems. |
| 4 — Playable release, including testing and deployment | Playtest on desktop and mobile, polish, fix bugs, and launch publicly on labyrinthia.dcl.eth. |

**What keeps the experience changing after launch**

- Without building a new level, variation comes from the daily seed: a new maze every UTC day. Planned updates: new in-game items and more puzzle variety. [agent-decided]
- If an update is skipped, the daily seed still creates a new maze.
- Best times reset every day with the new maze, so a new player can compete from their first run. If in-game items change play, `TBD: Luke to decide` how new players stay able to compete. [agent-decided]
- One player behaviour that would change what we build next: if players finish once and do not replay or return the next day, we would change the pacing or the rewards. [agent-decided]

**Not building in v1**

No combat (V0 rule, Dec 16). No Decentraland wearables; progression uses in-game items instead (Luke, Dec 17). A shared or round multiplayer mode is deferred; Luke wants the design easy to switch to it later.

**Top risk + fallback.**

Risk: the level is very large, so runs may be long, and daily return may not hold without reminders. Fallback: shrink the level footprint and redo the layout and sizing around the puzzles to make runs shorter, and use the top-three Credits prize and in-game items to give players a reason to return. [agent-decided]

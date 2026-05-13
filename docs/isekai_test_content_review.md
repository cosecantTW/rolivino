# isekai_test Content Review

Reviewed against `docs/content_authoring.md`.

`isekai_test` is mechanically playable and currently passes content lint, but it does not yet meet the narrative bar described in the authoring guide. The project demonstrates the engine loop, resources, locations, actions, events, endings, and a small cross-run unlock. It does not yet deliver a satisfying roguelike visual-novel slice because many events present a prompt, apply effects, and then stop before telling the player what actually happened.

The main content problem is not schema correctness. The problem is that the story is skeletal: character hooks exist, but arcs rarely have a beginning, middle, climax, and consequence.

## Summary

### What Works

1. The world premise is usable: a 15-day frontier isekai loop is a strong vertical-slice shape.
2. The daily action loop has readable jobs: training, ledgers, patrol, rumors, herbs, aqueduct exploration.
3. Garran and Liora already have useful character seeds:
   - Garran distrusts heroic behavior because his old party died.
   - Liora failed the academy by one rune stroke and knows official heroic stories are edited.
4. The content has enough state hooks to build routes:
   - Garran trust, Liora trust, aqueduct seal, gate breach, return route.
5. The intended cross-run structure already appears in small form through achievements and unlock items.

### What Fails The New Authoring Standard

1. Key events do not state results.
2. Character arcs are mostly fragments and aphorisms, not complete stories.
3. Actions are mostly stat jobs instead of story entrances or route progress.
4. Endings summarize outcomes too briefly and do not strongly close the route that produced them.
5. Random events add flavor but are not clearly paid off.
6. The true-route hook may be unreachable in the web pre-run flow because `item_cracked_return_charm` is passive while an event requires it to be in loadout.

## Critical Finding: Return Charm Reachability

`ev_liora_return_charm` requires:

```text
item_in_loadout item_cracked_return_charm
```

But `item_cracked_return_charm` is currently configured as a passive item, while the web pre-run loadout selection is designed around loadout items. If passive items cannot be selected into loadout, this event becomes unreachable through normal web play.

Recommended fix:

1. Decide whether the cracked return charm is a true loadout item or a passive global unlock.
2. If it is a loadout item, change its activation to loadout-compatible and give it a small readable run effect or route hint.
3. If it is a passive unlock, change route conditions away from `item_in_loadout` and use a condition that checks unlocked or owned cross-run state.
4. Add a CLI or engine test that proves a player can unlock the charm in one run and trigger the Liora return-route event in a later run.

## Major Narrative Findings

### 1. Milestone Events Apply Effects But Do Not Tell The Player What Happened

The strongest examples are:

- `ev_day1_arrival`
- `ev_day5_guild_audit`
- `ev_day10_gate_breach`
- `ev_day15_last_bell`

These events should be the spine of the vertical slice. Instead, most choices change resources, flags, relationship, or personality, but the player does not get a scene that explains the result of the choice.

For example, the day 10 gate breach lets the player hold the gate, carry water, or chase noise. Each option should produce a distinct consequence:

- Who was saved?
- What was lost?
- Which character noticed?
- What new information was discovered?
- Why would the player remember this choice in the next run?

Current behavior feels like selecting a mechanical buff. VN players need consequence narration.

### 2. Garran Has A Hook But Not A Complete Route

Current Garran material:

- Training scene.
- Shield lesson.
- Old party reveal.
- Gate stand.

The route has good ingredients, but the story does not yet answer:

- What exactly happened to Garran's old party?
- What does Garran want now, beyond training beginners?
- What does the protagonist change in him?
- What does Garran change in the protagonist?
- What is the emotional payoff at the gate breach?

Recommended route shape:

1. **Opening clue:** Garran stops a novice from taking a flashy quest.
2. **First lesson:** He teaches that a shield is a promise to the person behind you.
3. **Past reveal:** The old party died because they chased the heroic target and abandoned the civilians.
4. **Player test:** During the gate breach, the player can repeat the old mistake or prove they learned the lesson.
5. **Route result:** Garran names the player as someone useful, not heroic, and gives a cross-run memory item such as `item_bent_shield_tag`.

### 3. Liora Has A Hook But Not A Complete Route

Current Liora material:

- Ledger scene.
- Failed exam scene.
- Rune warning.
- Return charm scene.

This route has the strongest potential because it can connect bureaucracy, academy cruelty, edited hero stories, and the aqueduct seal. It currently stops at hints.

Recommended route shape:

1. **Opening clue:** Liora notices the guild totals are wrong because missing adventurers were filed as successful departures.
2. **Personal reveal:** She failed the academy by one rune stroke, but that same "mistake" may match the aqueduct seal.
3. **World reveal:** The return spell is not a clean way home; it may be a recruitment or disposal mechanism.
4. **Player test:** The player must decide whether to help Liora expose the ledger fraud, repair the route, or hide the truth to keep people calm.
5. **Route result:** Liora stops treating herself as a failed mage and becomes the only person who can read the return route safely.

### 4. Actions Need More Story Function

Actions currently do useful mechanical work, but most result scenes are too generic:

- `sort_guild_ledgers` hints that totals are wrong, but does not create a named clue chain.
- `patrol_road` mentions claw marks, but they do not clearly return during the breach.
- `help_refugees` helps anonymous families, but no named refugee later matters.
- `ask_rumors` points to work, but does not seed a route-specific rumor strongly enough.
- `explore_aqueduct` sees a seal, but the discovery needs a stronger follow-up and emotional reason.

Recommended rule:

Every repeated action can stay short, but at least some action outcomes should set flags that feed named events. If an action introduces a detail, later content should reuse it.

Examples:

- `patrol_road` sets `saw_claw_marks_on_milepost`; day 10 uses this to identify where the breach starts.
- `help_refugees` introduces a named child or family; day 10 reveals whether they survived.
- `sort_guild_ledgers` reveals three repeated names; Liora route later identifies them as Garran's old party or failed returners.
- `explore_aqueduct` discovers the wrong-stroke rune; Liora can later read it because of her failed exam.

### 5. Random Events Need Payoff Or Removal

The current random events are atmospheric, but the authoring guide now requires Occam's razor and Chekhov's gun.

Recommended decisions:

- `ev_random_blue_slug`: either make the blue slug useful later as a mana ecology clue, a potion ingredient, or a recurring comic relief signal, or remove it.
- `ev_random_mana_rain`: connect it to the aqueduct, return-route leakage, or the world's broken magic cycle.
- `ev_random_noble_carriage`: connect it to the audit, edited hero stories, or the official attempt to hide missing adventurers.

Randomness should make each run feel alive, but it should also point toward routes or change how the player interprets later events.

## Proposed Arc Structure

### Arc A: Garran / The Shield Promise

Purpose:

Show that survival and responsibility matter more than heroic performance.

Player emotion:

Respect, guilt, relief, and earned trust.

Core events:

1. Garran blocks a novice from taking a glamorous death quest.
2. Garran teaches shield positioning and explains "the person behind you."
3. The player learns the old party died when its hero chased glory.
4. During the gate breach, the player can hold position, chase the obvious enemy, or protect civilians.
5. If the player follows Garran's lesson, the gate outcome changes and Garran gives a meaningful cross-run token.

Cross-run payoff:

Completing this arc unlocks a shield-memory item. That item can later help open the true route because the return-route decision must account for the people left behind.

### Arc B: Liora / The Failed Rune

Purpose:

Reveal that failure in one institution may be the exact knowledge needed to save people elsewhere.

Player emotion:

Curiosity, sympathy, anger at the system, and confidence in Liora.

Core events:

1. Liora notices the guild ledger hides missing people.
2. She reveals the academy failed her over one rune stroke.
3. The player finds the same rune shape in the aqueduct.
4. Liora realizes the "wrong" stroke is an older return-route notation.
5. The player chooses whether to expose, repair, or conceal the truth.

Cross-run payoff:

Completing this arc unlocks a rune-memory item or upgrades the return charm. That item can later combine with the Garran route item for the true route.

### Arc C: Return Route / Home Or Alder Gate

Purpose:

Turn the isekai premise into a real decision instead of a genre default.

Player emotion:

Longing, responsibility, uncertainty, and bittersweet agency.

Unlock model:

Use the roguelike structure:

1. Finish Arc A in one run to unlock the shield memory.
2. Finish Arc B in one run to unlock the rune memory or fixed charm.
3. Bring both into a later run, or satisfy both cross-run achievements, to open Arc C.

True-route question:

The player should not merely ask "Can I go home?" The better question is:

> If I can open the route, who pays the price, who gets saved, and what responsibility do I still have here?

Possible endings:

- Return home alone, knowing Alder Gate remains in danger.
- Stay and seal the route.
- Open a controlled route that lets stranded people choose.
- Fail the repair and become another edited guild record.

## Event Rewrite Rules For isekai_test

When rewriting events, use these rules:

1. Every key choice needs a consequence scene.
2. A consequence scene must state what changed in the world, not only what stat changed.
3. Every route should have at least one clue, one reveal, one player test, and one result.
4. Every named oddity should either become a clue/payoff or be cut.
5. Forced milestone events should summarize the run so far and reflect previous flags.
6. Endings should close the emotional question of the route, not only award a title.

The current engine may not support per-choice inline result narration directly. If not, use `branch_to_event_id` to route each major choice into a short follow-up event that narrates the consequence and applies additional effects if needed.

## Concrete Modification Plan

### Phase 0: Fix Route Reachability

1. Fix `item_cracked_return_charm` so it can actually trigger `ev_liora_return_charm`, or change that event's trigger.
2. Add a test or manual CLI play script for:
   - first run reaches day 15,
   - achievement unlocks the charm,
   - next run can access the charm route.

### Phase 1: Write A Small Content Bible

Add a short design note inside `isekai_test` defining:

1. The theme of the slice.
2. Garran's life purpose.
3. Liora's life purpose.
4. The intended A/B/C cross-run route structure.
5. What each ending is supposed to make the player feel.

This can be a markdown file near the content folder. It should guide future LLM generation before JSON edits begin.

### Phase 2: Rewrite Milestone Events

Rewrite:

- `ev_day1_arrival`
- `ev_day5_guild_audit`
- `ev_day10_gate_breach`
- `ev_day15_last_bell`

Each should have clear result narration and should reference earlier action flags when available.

### Phase 3: Expand Garran And Liora Routes

Each route should have 4-6 events with clear progression:

- clue,
- first trust,
- personal reveal,
- world reveal,
- player test,
- result.

Avoid writing only abstract character lines. Each event should include a concrete action: someone hides a ledger, blocks a gate, drops a shield tag, misreads a rune, saves a refugee, or lies to an auditor.

### Phase 4: Turn Actions Into Route Feeders

Keep daily actions repeatable, but add specific one-time flags or variants that feed routes:

- first meaningful ledger clue,
- first aqueduct seal clue,
- first road breach clue,
- first refugee named contact,
- first rumor about edited hero records.

### Phase 5: Add Cross-Run A/B/C Progression

Implement:

- Arc A completion unlock,
- Arc B completion unlock,
- Arc C trigger requiring both.

The route should make narrative sense, not just be a key check. The player should understand why Garran's shield lesson and Liora's rune lesson both matter to the return route.

### Phase 6: Rewrite Endings

Endings should reference route-specific consequences:

- Who survived?
- What did Garran or Liora decide?
- What did the protagonist learn?
- What remains unresolved for the next run?

Short endings are acceptable, but each must feel like the end of a story, not the end of a stat calculation.

## Recommended First Implementation Target

Start with the day 10 gate breach because it exposes most current weaknesses at once.

Suggested branch results:

1. **Hold the gate with Garran**
   - If trained with Garran, the player prevents a crush at the gate and earns `garran_gate_trust`.
   - If not trained, the player survives but sees why training mattered.
2. **Carry water to the temple**
   - A named refugee family survives, and the temple ending becomes more meaningful.
3. **Chase the noise**
   - The player finds a route mark or claw pattern tied to the aqueduct, but someone at the gate pays the price.

This single rewrite would improve consequence narration, route branching, player memory, and future cross-run design.


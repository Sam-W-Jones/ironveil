# Playtest list

Everything built from Phase 2b to Phase 10, in the order you meet it. Tests
show that it works; only you can say whether it feels right. Values in
`this type` are in the debug panel: add `?debug=1` to the address, and use
"Copy changes" to send back what you settled on.

Run it with `npm run dev`, or play the live build once `main` has moved.

## First, on your own machine

- [ ] **Frame rate.** Run `npx playwright test frame-rate`: it needs a
      graphics card, so it has not been run since Phase 2. Then play a boss
      with Quality on High. If frames run late, lower Quality first.
- [ ] **Sound on.** Nobody has heard the music, or any sound made since
      Phase 2. Is anything too loud, or tiring after ten minutes?
      `sound.volume`, `music.volume`, `music.pulseLevel`, `music.highLevel`.
- [ ] **A real controller,** if you have one. The tests make one up. Try the
      aim help, and the bay and the menus with nothing but the controller.
      `pad.pull`, `pad.pullDeg`, `pad.deadZone`.

## The look

- [ ] **The camera's tilt.** Is a wall's top ever mistaken for floor, or a
      mech hidden behind cover? `stage.tiltDeg`.
- [ ] **Bullets against the 3D room.** Can you always find your hitbox, and
      tell enemy bullets from yours and from salvage? `stage.bloom`,
      `floor.baseColor`, `light.shotAlpha`.
- [ ] **How machines move.** Do the legs seem to carry the mech?
      `walk.cadence`, `walk.turnMs`, `walk.kick`.
- [ ] **The refit bay** beside your reference page. `refit.zoomMs`,
      `refit.printMs`.
- [ ] **The third sector.** It is dark, and a mech in Veil-touched parts is
      close to a silhouette there. `light.lampLight`, `light.lampFloor`.

## Fights

- [ ] **Hits.** Does a shot on an enemy read as a hit, and can you still tell
      a hit from a warning that it is about to fire? `hits.flash`,
      `hits.gapMs`, `hits.glowPx`.
- [ ] **A boss's way in.** It stands in view, and holds its fire while its name
      is up. Is that long enough to get your bearings, or a wait?
      `enemies.bossWarmupMs`, `enemies.bossGraceMs`, `enemies.bossNear`.
- [ ] **A boss's end.** Nothing can hurt you while it comes apart, and its
      parts come after. `run.bossFallMs`, `fall.pieces`, `fall.lastSize`.
- [ ] **The elites.** Plated has two rings, overcharged a crackling one, swift
      leaves streaks, and volatile beats like a heart. Can you tell them apart
      in a fight? `telegraph.eliteReach`, `telegraph.eliteWidth`.
- [ ] **The HUD,** which is half as large again as it was. Settings has its
      size. `hud.shade`, `runHud.offlineMs`.
- [ ] **Parts on the floor,** which are drawn larger and hop when they drop.
      `salvage.scale`, `salvage.throwMs`, `salvage.throwHeight`.
- [ ] **Locked doors:** dark from afar, bright when you walk up to one.
      `fixtures.lockedLight`, `fixtures.lockedNearLight`.

## A run

- [ ] **How long it takes.** The aim was 15 to 25 minutes. The bot takes
      about 11 to 13, but never stops to think. `gatekeeper.health`,
      `loom.health`, `paragon.health`.
- [ ] **How hard it is.** The bot's runs ended most often at the Gatekeeper,
      in the Bulwark's line, at the mortar nests and at the Paragon. Do yours?
- [ ] **Whether each death makes sense.** Did you see what hit you coming?
      `telegraph.alpha`, `enemies.warmupMs`, `enemies.bulletSpeed`.
- [ ] **The time between fights:** the doors, the repair after a room, and
      how often you have a reason to refit. `run.doorPushMs`, `run.clearPips`.
- [ ] **A damaged mech against the Loom.** Its Gnats may take too long to
      clear with an arm offline. `offline.armFireRate`.

## Choices

- [ ] **The signs at the doors.** Can you tell the five prizes apart at a
      glance from the middle of a room, without How to play?
      `runHud.signScale`, `runHud.signReach`.
- [ ] **Which door you take.** Do you ever stop to think, or go against your
      first wish? Is any prize one you always or never want? `prizes.arms`,
      `prizes.frame`, `prizes.systems`, `prizes.repair`, `prizes.cache`.
- [ ] **How much salvage there is.** Every fight now pays, so a run gives
      about half as many parts again. Is it too many to care about?
- [ ] **Elite rooms.** Harder than a plain fight, for a choice of two better
      parts. Do you ever turn one down?
- [ ] **How far you go.** About three fights lead to each boss, and the rest
      are yours to take or leave. Is there a reason to do either?
- [ ] **Near misses.** A bullet that passes close by sheds heat. Do you notice
      the spark and the tick, and do you begin to look for them?
      `graze.reachPx`, `graze.heat`, `grazeSpark.alpha`, `sound.grazeGapMs`.
- [ ] **Heat.** Let go of the trigger for half a second and the bar falls
      fast. Does easing off beat holding on, and can you feel why?
      `heat.restMs`, `heat.restCool`.

## Places

- [ ] **Which sector is it?** Fight once in each, and look away from the HUD.
      Do the floor and the cover alone tell you where you are?
- [ ] **What is what.** While dodging, do you ever take a painted lane, a
      lit edge or a mark on the floor for a bullet or a warning?
      `floor.marks`, `floor.sheen`, `cover.glint`.
- [ ] **Crates.** Do you know which blocks will break before you have shot
      one? Do you notice both steps of damage? `crateLook.light`,
      `crates.health`, `crates.pipDamage`.
- [ ] **Hiding behind one.** It gives way to a Husk in about 9 seconds. Does
      that move you on, or does it only annoy?
- [ ] **The rooms.** Do they feel like different rooms within a run, and does a
      second run feel laid out anew? Is any too open or too tight? `run.turnChance`.
- [ ] **Marks.** After a fight, does the room show that one was had in it? Do
      the marks or the broken boards ever get in the way of the bullets?
      `crateLook.litterDark`, and the `scars` values.
- [ ] **The sound of a crate** being hit and breaking. `sound.crateGapMs`.

## Coming back

- [ ] **Threat levels.** Win once, and pick level 1 on the New run screen. Does
      each level change what you do, and not only how much you are hurt? Can you
      tell what one adds before you pick it?
- [ ] **Which boss waits.** Six now, two to a sector. Call each up from the
      debug panel. The Drover: do you see where to stand so that it hits a
      pier? The Turnstile: do you go round with it? The Twain: do you know which
      of the two to watch, and see their change of places coming?
- [ ] **Meeting the Turnstile** from its north or south door. The view goes to
      it and comes back. Do you lose track of your own mech? `camera.bossLookMs`.
- [ ] **Behind the Turnstile.** Is it too safe there in its first two phases?
- [ ] **Elites with two traits,** in the Deep Floor or from level 4. Can you
      tell both?
- [ ] **Parts with a modifier.** Do you read the word before the name? Is a
      Twin or a Seeking gun ever worth swapping a gun you like for?
      `loot.modMilitary`, `loot.modPrototype`.

## Parts

- [ ] **Any part you never want, or always want.** There are 34, and the bay
      shows what each changes.
- [ ] **The two later builds,** Skimmer and Breaker. Beating the first and
      the second boss opens them. Both weigh more than their legs carry.
      `weight.slowPerUnit`.
- [ ] **The Veil-touched parts.** Is what they give worth the phantoms? Can
      you tell a phantom from a real bullet when you look for it, and not
      when you do not? `phantoms.chancePerPoint`,
      `phantoms.hole`.
- [ ] **What the parts' descriptions say.** The story docs were not here, so
      they keep to what each part does. Check them against the story.

## The menus

- [ ] **The first five minutes,** as someone who has never seen it. Do the
      hints come when they are needed, and go when they are not?
      `hints.lingerMs`, `hints.nearBullet`.
- [ ] **Leaving and coming back.** A run is kept as it was at the end of the
      last fight, so leaving during one starts that fight again.
- [ ] **The assist, the other bullet colours, and less shake and flash,** at
      least once each.

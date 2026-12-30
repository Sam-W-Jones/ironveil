# Playtest list

Everything built from Phase 2b to Phase 6, in the order you meet it. Tests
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

## A run

- [ ] **How long it takes.** The aim was 15 to 25 minutes. The bot takes
      about 11 to 13, but never stops to think. `gatekeeper.health`,
      `loom.health`, `paragon.health`.
- [ ] **How hard it is.** The bot's runs ended most often at the Gatekeeper,
      in the Bulwark's line, at the mortar nests and at the Paragon. Do yours?
- [ ] **Whether each death makes sense.** Did you see what hit you coming?
      `telegraph.alpha`, `enemies.warmupMs`, `enemies.bulletSpeed`.
- [ ] **The time between fights:** the doors, the repair after a room, and
      how often you have a reason to refit. `run.doorPushMs`,
      `run.clearPips`, `salvage.dropChance`, `run.pityClears`.
- [ ] **A damaged mech against the Loom.** Its Gnats may take too long to
      clear with an arm offline. `offline.armFireRate`.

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

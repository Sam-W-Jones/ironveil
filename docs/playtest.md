# Playtest list

Everything built from Phase 2b to Phase 11, in the order you meet it. Tests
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

## Arrivals

Open `?debug=1` for the values. `?landing=ID` plays one landing at every
arrival, and Settings has `Cutscenes`. Nobody has heard or seen any of this.

The sounds first, with headphones and then speakers:

- [ ] **The launch's music: which of the three?** `?score=cold`,
      `?score=drive` (in use) or `?score=machine`, or `launchMusic.take`. Is it
      dark enough, does it drive, is anything harsh, and is it still welcome on
      the tenth run? `launchMusic.volume`, `launchMusic.toneDrums`.
- [ ] **The launch's effects.** Is the shot too loud beside a fight? Are the
      rings metal and low, and not a tune? `launchSound.volume`,
      `launchSound.crack`, `launchSound.ride`.
- [ ] **The doors as they lock.** Heavy enough, and is the knock of a locked one
      dull and not a scolding? `lockSound`, `knockSound`.
- [ ] **The words under it.** Are the radio's click and hiss clear, and can
      you read each line before the next? `launch.lineBaseMs`,
      `launch.lineLetterMs`, `launchSound.hush`.
- [ ] **The rush of thrusters.** It never stops while you fly. Is it tiring
      after ten minutes, or too faint to notice? `rushSound.volume`,
      `rushSound.dash`.
- [ ] **Six legs and tracks.** Do the steps and the track clatter sound heavy,
      and not like a different game? `trackSound.volume`, `stepSound`,
      `heavyStepSound`.
- [ ] **The scenes' own sounds:** the fall, jets, thud, crunch, scrape,
      clang, grind, bolts, rubble and servo of the landings, and one for each
      boss. Does any boss's sound fit it badly? Is a scene's end ever too
      quiet or too loud against the fight that follows? The `scene*` values.
- [ ] **Silence.** From the launch into the landing and into play there should
      be one swell of music and no thruster hum until play. Is that so?

The launch:

- [ ] **Does it feel like being fired?** Watch the held breath, the pass and
      the ride as one movement. `launch.beatMs` is the speed of all of it.
- [ ] **Is the ride fast enough** now that its lines are dimmer? It was
      calmed to keep under the rule on flashing pictures. `launchWorld.rideSpeed`,
      `launchWorld.streaks`. A light raised brings the flicker back.
- [ ] **The pose over the planet.** Is it held for the right time, and do the
      wings read as thrusters? `launch.poseBeats`, `launchPose.*`.
- [ ] **From the muzzle to the dive.** Can you follow the mech all the way? It
      should fly one way, on one long flame, and fall as one burning trail.
- [ ] **The words.** Do lines like "Hatch in five..." and "Releasing." read
      right, after a first run, a lost one, one you ended and a won one? Four
      odd sets of words (`odd-voice`, `odd-hand`, `odd-count`, `odd-back`)
      are yours to keep or change in `launches.json`.
- [ ] **Odd launches.** A ring that does not light, a second empty sled,
      doors already open, or no hiss. Are they noticeable and not announced?
      `launch.oddChance`.
- [ ] **A light build, a heavy one, and one with a shield and a drone.**
      With less movement, and with flashes switched off.
- [ ] **One press ends one thing.** Press a key in the launch, then another
      in the landing. Each press should end only that. A key held through one
      should not end the next, or dash or fire. `launch.armMs`.

Doors that lock:

- [ ] **Going into a fight.** Do you see and hear that the doors have locked,
      behind you first? Can you ever slip back out? `fixtures.slamGapMs`,
      `fixtures.barDamping`, `fixtures.slamShake`.
- [ ] **In the fight.** Does a locked door look locked on all four walls, and
      in the Deep Floor's dark? Is it ever taken for a warning, or in the way
      of the bullets? `fixtures.lockedLight`, `fixtures.lockedNearLight`.
- [ ] **On the map.** With no door in view, do the small bars on it say that
      you are locked in? `runHud.lockedBar`.
- [ ] **When it is won,** is it plain at once that they are open?

Landings and bosses:

- [ ] **The lift-off.** At the end of a landing, does it follow on from the
      scene, with no jump?
- [ ] **Each landing** with each kind of legs: `?landing=ID`, then the legs
      in the debug panel (`build.legs`). Do six legs and tracks look heavy
      enough? Do slip legs come down right, with threads and no flame?
- [ ] **Does a landing wear thin?** One plays at each new sector, and the last
      five are kept out of the draw. `scenes.keptOut`, `scenes.landingMs`.
- [ ] **Going back to a sector's first room** should play no second landing.
- [ ] **The six entrances and ends.** About 4.5 s the first time and 2 s
      after, and about 3 s for an end. Too long, too short, or worth a skip?
      `scenes.entranceMs`, `briefMs`, `endMs`.
- [ ] **Meeting a boss while you hold a direction and the trigger.** Both
      should carry on after its entrance, with no new press.
- [ ] **The press that ends a scene** should do nothing in the fight. Try a
      key, a click and a controller button. After a click, the pause menu
      should take Enter at once. `scenes.deafMs`.
- [ ] **Cover in the way.** Meet the Twain and the Drover in a few rooms. Does
      the cut on the way back to the fight bother you? Is anything missing
      or popping in? `scenes.coverShare`, `coverNear`, `homeCut`.
- [ ] **The camera at the end of a boss.** Destroy the Drover close to a
      wall, and any boss from arm's length. Where does the camera go?
- [ ] **A blade in mid-sweep** when a boss is destroyed: does the end of the
      sweep after the scene look wrong?
- [ ] **The HUD and hitbox coming back.** Do they come back at the right
      moment as a scene hands over? `scenes.hudBack`.
- [ ] **The Paragon's turn toward you** after its entrance. Does it read well?
- [ ] **Both of you in the Paragon's shot** is small, because of the distance.
      Is it too small? `scenes.bar`, and `frame` in `scenes.json`.
- [ ] **Skipping.** Any key, click or button skips. Is the hint at the foot of
      the picture enough? Turn `Cutscenes` off, and ask for less movement.

How your mech moves:

- [ ] **Does it look as if it floats?** Set off, turn back sharply, stop,
      and circle an enemy while aiming at it. Does the lean arrive at the right
      time? `flight.leanDeg`, `leanMs`, `trailDeg`, `risePx`, `bobPx`.
- [ ] **Can you tell the legs apart** by flame and dust alone? Biped,
      hover, sprint and slip, from `build.legs`. `jets.*`, `downwash.*`.
- [ ] **The whole body.** Does the lean, sway and swing help you read where it
      goes and what it fires, or is it too much? `body.amount` is the first
      thing to turn. `body.backShare` is how far it leans back while
      retreating from its aim.
- [ ] **It never hides its own guns, or moves where the shots start.** Fire
      while backing away and while turning hard. Do the barrels stay on your
      aim?
- [ ] **A dash for each kind of legs:** a lunge, a spin, a carve, a leap, a
      shove, a lurch. Which do you like? `dashPose.*`. With `Screen shake`
      off, they should lose the spin.
- [ ] **The Breaker on six legs** (`?build=heavy`) is 17% faster than it was.
      Is it still the slow, heavy one? Crawler legs carry 28 and move at
      170 px/s with a dash every 1.4 s: is that a fair price?
- [ ] **Out of a scene, and out of the bay,** into play. Move and fire at
      once as a scene hands over. Does it go from the scene's stand into play
      in one movement? Skip a landing halfway: does it stand ready, facing your
      aim, with no lurch? Fly hard, open the bay and close it: it should be at
      rest. `body.wakeMs`.
- [ ] **Offline legs.** Lose your legs in a fight. Is it plain that the
      thrusters are failing?
- [ ] **No flame, glow or dust taken for a bullet or a warning** in a busy
      fight.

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

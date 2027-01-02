# Playtest list

Everything built from Phase 2b to Phase 12, in the order you meet it. Tests
show that it works; only you can say whether it feels right. Values in
`this type` are in the debug panel: add `?debug=1` to the address, and use
"Copy changes" to send back what you settled on.

Run it with `npm run dev`, or play the live build once `main` has moved.

## The press is the shot (1 Jan 2027)

You said that the charge weapons feel awful, and that nothing should be held and
let go. Nothing of yours is now: every arm fires on the press, goes on at its own
beat while you hold, and letting go only stops it. Fit each from the debug panel
(`?mode=sandbox&debug=1`), or start as the Breaker.

- [ ] **The rail rifle,** in place of the Charge lance. A beam at once, through everything
      in its line, and then its coil comes up again. Is a shot worth the wait? Do you
      know when it is ready without looking? `fireRate` (1.08 a second), `kick` (9) and
      `ready.aheadMs` (110) in `parts.json`; `damage` (8), `bulletRadius` (6), `ray.ms`
      (200) and `ray.fadeMs` (360) of `rail-beam` in `patterns.json`; `beamLook.*`,
      `readyLook.*`, and for the mech thrown back `recoil.spentDeg` (13), `recoil.spentPx` (11).
      What stands behind the first takes `ray.behind` (0.6) of the damage.
- [ ] **The ring where you aim** closes as a slow arm comes ready, and flares. Is that
      what tells you, or is it in the way? `readyLook.aimRingPx` (13, and 0 for none),
      `aimRingWidth` (3), `aimRingAlpha` (0.9), `aimFlareMs` (260). While you are
      overheated it stays open: do you see why nothing fires?
- [ ] **Clicking.** A press in the last 0.6 of an arm's wait is kept and fires when it is
      ready. Earlier, the arm clicks dry. Click at whatever pace you like: does it do what
      you ask, or does an arm seem to go off late? `arms.pressShare` (0.6), `arms.pressMs`
      (160), `drySound`, `recoil.dry` (0.1).
- [ ] **Its two upgrades.** Thunderhead: each beam ends in a ring at the first thing it
      strikes. Quickdraw: dash, and the next beam is there and twice as wide. Is the
      slower beat without a dash a fair price? (`fireRate` 0.82, `dashWide` 2.)
- [ ] **Long edge** (rifle and Arc blade). One trigger works both, so the rifle holds its
      shot for the blade: every other cut throws a wave. Is that better than each firing
      for itself? `edge.times` (1.5), `edge.reach` (1.35) in `couplings.json`.
- [ ] **The capacitor bank** fires by itself after two seconds of fire. Do you use it, or
      does it just happen? You hear it `together.bankWarnMs` (260) before. `fullMs` (2000),
      `share` (0.6), `gain` (2.4), `keepMs` (4000). Overcharge sweeps round you every three.
- [ ] **The Pile driver** strikes at once and is then drawn back, click by click. Is a blow
      hard enough to wait for, and does it reach? `pile.damage` (12), `pile.reach` (100),
      `fireRate` (0.88), `pile.throws` (170).
      With Counterweight, do you see on the arm what the last hit has added?
- [ ] **The Wrecking ball** flies to where you aim each time it comes round at its widest.
      Can you aim it, or does it go when it likes? `upMs` (1100), `thrownDamage` (8),
      `melee.ballAgainTurn` (0.75 of a turn), and for a single press `melee.ballLeastTurn`.
      With hover legs (Pendulum) it now takes you along only by how fast you were going.
- [ ] **Painted** marks what your aim passes and sends each mark a missile every half
      second. Do you still choose targets? `paint.max` (6), `paint.markMs` (170).
- [ ] **The Orrery** keeps ten shots and sends the oldest on with each new one. Until it has
      them, every third shot flies at your aim. Is it clear which will? `orbit.most` (10),
      `orbit.oneIn` (3), `orbit.goMs` (50).
- [ ] **The Slingshot** (Grapple) flies you on the way you steer when a pull ends. Can you
      tell where it will take you? `hook.sling` (190).
- [ ] **The Missile rack** fills once you hold your fire for `restMs` (400), in `reloadMs`
      (2200). Do you see it fill?
- [ ] **The Shock maul** falls within an eighth of a second and is hauled up after.
      `maul.fallMs` (110).
- [ ] **Blows** now throw sparks and chips, a maul scorches the floor, and the shoulders wind
      up behind a ram and a maul. `scars.blowChips` (16), `scars.blowDark` (0.4),
      `recoil.windDeg` (24). The melee arms' motion only fits the new beat here: their weight
      is the next task.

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
      size. `hud.shade`, `hud.rowGap` (19), `hud.labelSize` (13), `words.*`.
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
arrival, and Settings has `Cutscenes` and `Text`. Nobody has heard or seen any of
this. Start with the launch and its landing, in this order, and watch the
whole of it once before you change a number.

The launch, the fall and the first landing (`npm run dev`, New run):

- [ ] **The landing on one knee.** Is it the landing you wanted: the blow, the
      hold, the look up, the rise? The kneel is held longer than it was: is
      that long enough, or does it look like a stopped picture? Do knee, fist and face show? Start a run with tracks, six legs,
      slip legs, two blades and a maul in each hand (the debug panel's Build
      section, or `/dev/launch.html` and `/dev/scenes.html?scene=first-landing`).
      `scenes.landingMs`, and `first-landing` in `scenes.json`.
- [ ] **From the burn to the blow.** Does the cut from the last burn over the
      yard to the lit floor read as one fall, or as a jump to another place? Is
      one beat from the cut to the blow enough to see where you are?
      `launch.brakeAt`, and the cues of `first-landing` in `scenes.json`.
- [ ] **Over the edge.** Is it clear that you look down on a surface, and does
      the mech look as if it is falling and working at it, not posed? Does the
      ground seem to rush up under the cloud, and is the mech easy to see
      against the town? `launch.overBeats`, `launch.airBeats`,
      `launch.underBeats`, `launchFall.*`.
- [ ] **The words: size and time.** Can you read each line before it goes, at
      Normal and at Large? Does a plate ever cover the mech's face? `words.baseMs`,
      `words.letterMs` (80), `words.floorMs`, `words.scale`, `words.launchAcross`.
- [ ] **How long it all takes.** Launch and landing together are about 37 s
      before play (about 30.5 s and 7 s, start build). Is that right the second or third time, or should a launch you have seen
      be shorter? Does any look in a launch, landing or boss scene go by too
      quickly, or now feel too long? `launch.*Beats`, `scenes.briefMs`.
- [ ] **The plates are duller in the breech, the fall and the landing.** Are
      they too dull now, and are the veins of veiled parts still plain in the
      breech and the landing? `scenes.json` (`matte` of first-landing, 0.6),
      `launchRails.shine` (0.4), `launchLower.shine` (0.35), `launchOver.shine` (0).
      Raise one only with a film and a measure of the flashing.
- [ ] **Other builds in the fall and landing.** The light and the heavy one, one
      with a shield and no head, and a long weapon in each hand. Does the fist
      look planted, and does a blade, maul or long gun lie along the floor and
      not through it? With a heavy shield in each hand on six legs the planted
      hand goes about 0.9 of a unit into the floor for a few frames.
- [ ] **Words in a fight.** Pick up scrap: is the line under the map seen in
      time, and does it get in the way? Lose two or three parts at once at
      Normal and Large: do the notes read, and is the prompt still where you
      look for it? With a shield fitted, are the six HUD rows too close
      together at 100% and 150%? `scrap.showMs`, `hud.rowGap`, `words.stackMost`.
- [ ] **Skipping.** Skip the launch, then the landing: does each press end one
      thing, and does the sound fall away cleanly? With reduced motion on, the
      still pictures stay up as long as the moving launch does.
- [ ] **The music through the fall.** Is it still the `cold` you chose, now that
      it goes on through the fall? Does the last stroke sound as if the landing
      strikes it? Is the cloud too empty in sound, and the burning air too
      rough? Does the run's music come in too soon after the landing?
      `launchMusic.volume`, `launchMusic.room`, `launchMusic.waitMs`,
      `launchMusic.comesMs`, `launchSound.wind`, `launchSound.burn`,
      `launchSound.cloud`, `launchSound.brake`.

The sounds, with headphones and then speakers:

- [ ] **The launch's effects.** Is the shot too loud beside a fight? Are the
      rings metal and low, and not a tune? `launchSound.volume`,
      `launchSound.crack`, `launchSound.ride`.
- [ ] **The doors as they lock.** Heavy enough, and is the knock of a locked one
      dull and not a scolding? `lockSound`, `knockSound`.
- [ ] **The words under it.** Are the radio's click and hiss clear, and is the
      pause between lines (`launch.gapMs`, 600) right? `launchSound.hush`.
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
- [ ] **With a polished Veil build, and a wide one** (siege or crawler legs with long
      arms). Is the armour still bright enough, and is the mech large enough in the
      picture all the way down? Does the muzzle's glow, now spent sooner, still read?
      `launchLight.shine` (1), `launchLower.shine` (0.35), `launchRails.shine` (0.4);
      the muzzle, by, over, air, under and brake are 0. Raise them for brighter armour, then
      film and measure the flashing again, the slip build first. `launchFlame.jets` and each
      shot's flames share set the glow of back parts.
- [ ] **From the muzzle to the cut.** Can you follow the mech all the way? It
      should fly one way, on one long flame, and never be held still.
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

## Strange machines

Phase 12: upgrades for every part, scrap, melee arms and guard, parts that go
together, and fourteen rarer Veil-touched parts. Nobody has played any of it or
heard its sounds. Open `?debug=1`: "Give scrap" in the panel gives enough for one
upgrade, and its Build lists take a part as `part^upgrade`, for example
`missile-rack^ripple`. In the bay, Z strips the part shown, R and T make its first
or second upgrade, each with a second press to be sure.

The most important first.

Scrap and upgrades:

- [ ] **Is an upgrade a choice?** Over a whole run, spending scrap as it comes:
      do you ever hold back for a better part, or strip one you liked? Does a part
      you like become something that plays differently, and could you say how
      without a number? `scrap.upgradeCost` (10), `scrap.civil`, `military`,
      `prototype`, `veil` (1, 2, 3, 5) and `scrap.backShare` (0.5).
- [ ] **What is left over.** In the pilot's won runs about 35 scrap was left, from
      1 to 75, after 5 or 6 upgrades, as each worn part takes one. Is there
      anything you want to buy late in a run? Nothing was changed, and what it is for
      is yours to say.
- [ ] **A door that offers scrap.** Is it ever worth taking over a part? 10, 11 and
      12 by sector, in `src/data/sectors.json`.
- [ ] **Stripping.** Is it clear what is stripped and what it gives, and that a
      part on the mech must come off first? Does the second press feel safe or in the
      way? A Prospector's Assay and Grave goods (every tenth kill, and where the scrap
      lies) are the other ways in.
- [ ] **The bay with nothing on the floor.** It opens on the first part that has an
      upgrade to make. Is that found, or missed?

Close fighting:

- [ ] **Guard.** Do you see it come, go and break without looking at the HUD row,
      and does the hint come at a good moment? Is a melee mech too safe, or too
      short-lived, at higher threat? `guard.idleMs` (3000) and `guard.drainMs` (1000)
      decide most; then `guard.hits` (4), `guard.perArm` (2), `guard.most` (4),
      `guard.graceMs` (100) and `stagger.ms` (550).
- [ ] **Each of the six melee arms and the Rush pack,** beside a gun. Is the Wrecking
      ball too hot beside an autocannon (`heatPerShot` 4, `upMs` 1100)? Do the Rip saw,
      Grapple and Rush pack carry you where you meant to go?
- [ ] **Near sight** with a Shock maul, a Wrecking ball and an Opposite number: do you
      know when your arms will strike, and which mech struck?
- [ ] **A Bulwark shield with a Pile driver.** Is it plain that each blow that lands throws
      the shield, and that you are open until it is back? `together.discBack` (1.25).

The upgrades:

- [ ] **The ones the pilot found out of line.** Cross-cut (two Beam cutters) now burns
      1.5 times as hot (`crosses.times` in `src/data/couplings.json`): is moving the point
      still worth it? Cluster and Swarm were made stronger: are they now worth more than
      the plain part? (`src/data/upgrades`.)
- [ ] **Kick-off and Cutting pass.** They win a charge back over part of the usual
      recharge (`backShare` 0.5 and 0.25 in `src/data/upgrades/legs.json`). Along a wall
      and through a boss, is that enough, too little or too much?
- [ ] **Stopping where you mean to.** Weightless, Fold legs, Skate and Leap: can you
      stop where you want, and do you remember where the mark is? Skate costs 55 heat a
      second and Leap lands at most 300 px off (`dash` in each upgrade).
- [ ] **Hunter and Skate at their moment.** They were first seen in a fight only at the
      last join, and Hunter's ring and line only at the bottom left, under the HUD. Are
      they readable where you look?
- [ ] **Updraft and Leap with guard up.** Do the plates rising with the mech read well?
      Let Updraft run out over cover: is it clear why you are carried off?
      `together.carryOff` (600), `gear.leapRise` (80), `together.liftPx` (64).
- [ ] **Cold snap with only blades** shows nothing, as it has nothing to fire. Is that
      plain, or does it look broken?
- [ ] **Any upgrade you would never take, or always take.** The bay's line should say
      how you would play differently. `src/data/upgrades/*.json` has every number.

Parts that go together:

- [ ] **Finding one.** Fit two parts that work together. In the bay at 1280 by 720 and
      at 960 by 540, do you notice its name, the line between the two parts and FOUND? Is
      it too easy to miss, or too much?
- [ ] **Do the offers lean enough?** Do the parts that suit your build show up
      noticeably without feeling given? `together.lean` (2).
- [ ] **A missile rack with a missile pod,** and a laser sight with two beams: is it clear
      when to hold fire for the rack to fill? `together.rackSpread`.
- [ ] **The codex with a controller:** open a part with upgrades and a found coupling, press
      A, and read to the end.

The rarer Veil-touched parts:

- [ ] **How often.** About one run in two that goes into every room should find one, mostly
      from elites, bosses and the Deep Floor's bay. Does it feel rare and welcome, or
      absent? `loot.strangeShare` (0.6) and the Veil columns in `src/data/loot.json`.
- [ ] **What each does, in ten seconds.** Without reading the card: Held breath, Lean core,
      Sinkhole and Intake first. Then Orrery, Homecoming, Afterthought, Weightless and
      Fold legs.
- [ ] **Open frame.** Four different arms on one trigger: can you tell what each is doing?
      Is it too weak, with one pip, or too strong?
- [ ] **Unison frame.** Do you know what Q will do with three back parts, and can you read the
      three bars?
- [ ] **Opposite number and Exchange.** Is the second mech and which of you was hit
      plain at a glance? Does the arrow to it at the screen's edge help?
      `opposite-number` `damageShare` 0.6, `exchange` `cooldownMs` 5000.
- [ ] **Held breath.** With enemies at 5% pace while you stand still, can anything hit you
      while you fire? `held.share` (0.05) and `held.easeMs` (180) in `parts.json`. It was
      left as the part's own rule.
- [ ] **Two of them together,** or one with an upgrade and a modifier. Is there a machine
      too strong, or one that is a bore? The pairs test found none that could not be hurt or
      could not hurt, but only the owner can say.
- [ ] **Borrowed hand and the shots that come back.** Easy enough to see? Is its 7 damage
      at 1.4 a second right?

Seeing and hearing:

- [ ] **Marks.** Is each upgrade's mark readable, in your bullet colour, and never taken for
      an enemy warning? Grinder's is the weakest, a small ring and sparks.
      `gear.markRadius` (50), `guardLook.*`, `meleeLook.*` and `strangeLook.*`.
- [ ] **Burning enemies.** Do the lit seams and flames read as a burn?
      `enemies.burnGapMs` (300), `enemies.burnMost` (8).
- [ ] **The sounds.** None has been heard: `src/config/meleeSounds.ts`,
      `gearSoundTuning.ts` (`salvoSound`, the sound of a rack launching), `strangeSoundTuning.ts`
      and `soundTuning.ts`. Is any too loud, harsh or missing?
- [ ] **In the bay.** Open it in a small window with long arms or shoulder parts, and turn
      the mech right round: do the words stay clear of it, and is the mech whole?
- [ ] **A part your core has no slot for.** Fit an Open frame or a Unison frame with parts
      of other kinds on the floor. Are they listed under their usual slot, with "Your core has
      no slot for it.", and is it plain that they can be stripped?
- [ ] **Hands and drones.** Send a hand or a drone out, then go through a door: does it
      come with you? Kill a boss in the middle of a leap or a dash, and just after being hit:
      is the mech whole and on the floor?

## Parts

- [ ] **Any part you never want, or always want.** There are 63, and the bay
      shows what each changes. Phase 12's are under Strange machines.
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
      `hints.lingerMs`, `hints.waitMs`, `hints.nearBullet`.
- [ ] **Leaving and coming back.** A run is kept as it was at the end of the
      last fight, so leaving during one starts that fight again.
- [ ] **The assist, the other bullet colours, and less shake and flash,** at
      least once each.

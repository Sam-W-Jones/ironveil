# Phase 12 plan: strange machines

Asked for by the human on 30 Dec 2026, and approved under the standing approval in [roadmap-2.md](roadmap-2.md).

**Done when** a part you like can be kept for a whole run and made into something that plays differently; when a rare Veil-touched part can change what kind of machine you are; and when two runs with the same starting build can end as machines that share almost nothing.

## 1. Upgrades

- **Every part that is not Veil-touched has two upgrades, and may have one of them.** Each changes what the part does, not how much of it there is. The rule for writing one: you must be able to say how you would play differently, without a number.
- **They cost scrap.** Any part on the floor can be stripped in the bay for it: 1 for civil, 2 for military, 3 for prototype, 5 for Veil-touched. An upgrade costs 4. An upgraded part keeps its upgrade on the floor, and gives half its cost back when stripped.
- **So a part you do not want is worth something,** and finding the same gun again is good news. A door can also offer scrap as its prize.
- **The bay opens in any quiet room,** with or without a part on the floor, since there may be an upgrade to make.
- An upgraded part is made whole from its plain or modified one, as in Phase 10, so the simulation reads it like any other. A modifier and an upgrade can both be on one part.
- Veil-touched parts cannot be upgraded.

### Cores

| Part        | One                                                                                                   | Or the other                                                                     |
| ----------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Fission     | **Flashpoint.** Overheating bursts: it clears the bullets near you and hurts what is near, then locks | **Slow burn.** Your arms hit harder the hotter you run, but cooling starts later |
| Overclocked | **Redline.** At the limit the arms fire at half rate instead of locking                               | **Dump valve.** A dash throws off heat, as a spray of shots behind you           |
| Cold        | **Cold snap.** Cool right down from over half, and the next volley of each arm is three               | **Still air.** While you run cool, enemy bullets close to you fly slower         |
| Bastion     | **Shed plate.** Losing a pip throws its plate outward, clearing bullets and hurting what it meets     | **Rebuild.** Six kills without being hit put back a pip                          |
| Skirmish    | **Hunter.** A kill gives back every dash                                                              | **Wager.** Each near miss makes your arms hit harder, until something hits you   |

### Legs

| Part    | One                                                                                         | Or the other                                                                            |
| ------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Biped   | **Stomp.** A dash ends in a stamp that clears bullets and shoves enemies back               | **Kick-off.** A dash that meets a wall or cover springs off it, and costs nothing       |
| Hover   | **Wake.** A dash leaves the floor burning behind it                                         | **Skate.** Hold dash and it does not end: it runs on heat instead of charges            |
| Siege   | **Planted.** Stand still and your arms fire much faster, until you move                     | **Breaker.** A dash goes through crates, and hits what it runs into                     |
| Sprint  | **Afterimage.** Each dash leaves a mech of light behind, which enemies shoot at for a while | **Cutting pass.** A dash through an enemy hurts it, and gives its charge back           |
| Quad    | **Leap.** The dash becomes a jump, over cover and bullets, that lands where you point       | **Turntable.** Every volley is fired behind you as well                                 |
| Crawler | **Grinder.** You drive over small enemies, and hurt what is under your tracks               | **Smoke screen.** A dash leaves smoke behind it, and enemies shoot at where you went in |

### Arms

| Part          | One                                                                               | Or the other                                                                |
| ------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Autocannon    | **Flak belt.** Every sixth shot is a shell that bursts into eight                 | **Walking fire.** It fires faster the longer you hold, and you walk slower  |
| Scattergun    | **Slug.** One round that goes through everything, and throws you backwards        | **Flash load.** Its shot eats the enemy bullets it meets                    |
| Beam cutter   | **Mirror cut.** It bounces off walls and cover, twice                             | **Long burn.** It hurts more the longer it stays on one enemy               |
| Charge lance  | **Thunderhead.** A full charge bursts into a ring where it first strikes          | **Quickdraw.** A dash fills the charge at once                              |
| Rotary cannon | **Grindstone.** At full speed, its barrels grind away the bullets in front of you | **Centrifuge.** It fires all round you instead of ahead                     |
| Missile pod   | **Swarm.** Many small missiles that wander before they turn                       | **Painted.** Hold fire to mark up to six targets. Let go, and each gets one |
| Siege mortar  | **Cluster.** Its shell breaks into four, each a little further on                 | **Minelayer.** Its shells lie where they land, and wait                     |
| Arc blade     | **Parry.** Bullets it cuts go back as yours                                       | **Lunge.** Each cut carries you forward, and nothing hits you on the way    |
| Bulwark       | **Mirror face.** What it stops goes back as yours                                 | **Ram.** A dash behind it strikes and shoves whatever is in front           |
| Spotter drone | **Pair.** Two of them, each with its own target                                   | **Sent out.** It flies to where you point, and shoots from there            |

### Heads and backs

| Part            | One                                                                       | Or the other                                                                         |
| --------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Scanner         | **Weak spot.** An enemy about to fire takes double damage while it shows  | **Jammer.** Hurt an enemy enough while it shows, and that volley never comes         |
| Tracker         | **Fixation.** Every bullet turns hard toward the one enemy under your aim | **Return path.** A bullet that has hit nothing turns round once                      |
| Prospector      | **Assay.** The first part you strip in each room is worth double          | **Grave goods.** Every tenth kill leaves scrap where it fell                         |
| Coolant         | **Flash freeze.** A kill stops the enemies near it for a moment           | **Cold blood.** For two seconds after a kill, firing adds no heat                    |
| Pulse           | **Harvest.** The bullets it clears become yours, and fly outward          | **Standing wave.** The ring stays where you made it, and goes on clearing            |
| Vector jets     | **Strafing run.** Your arms fire through a dash, at twice the rate        | **Updraft.** Q lifts you off the floor for a second: nothing reaches you, nor you it |
| Razor fins      | **Fan.** The heat flies out as blades, more of them the hotter you were   | **Backdraft.** It drags everything toward you first                                  |
| Aegis projector | **Riposte.** The hit it takes goes back out, at everything near           | **Dome.** It stays where you raised it. Nothing gets in, and your shots get out      |

## 2. Stranger parts

The six Veil-touched parts so far bend one rule each. These change what you are. They are a rare kind of the Veil tier, `strange` in parts.json: about one run in two that visits every room should find one, and most from elites, bosses and bays.

| Part           | Slot | What it does                                                                                                                          |
| -------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Orrery         | Arm  | Your shots do not leave. They circle you, more and more of them, cutting what they touch. Let go, and all of them fly where you point |
| Homecoming     | Arm  | Your shots start at the far wall and come back to you, through everything on the way                                                  |
| Sinkhole       | Arm  | It throws a point that draws in bullets and enemies, holds them, and lets all of it go at once                                        |
| Held breath    | Core | The room moves when you do. Stand still, and enemies and their bullets all but stop                                                   |
| Hungering core | Core | Your heat never falls by itself. Enemy bullets that pass close to you take it away                                                    |
| Open frame     | Core | The head and back take arms instead. Four guns, all on one trigger, and little armour                                                 |
| Choir frame    | Core | The right arm and the head take back parts instead, and Q uses all three                                                              |
| Fold legs      | Legs | The first dash marks where you stand. The second puts you back there, through anything                                                |
| Weightless     | Legs | Nothing slows you but walls. The faster you go, the harder you hit, with your shots and with yourself                                 |
| Mouth          | Head | Hold your fire, and it swallows the bullets in front of you. Fire, and they come back out                                             |
| Wrong hands    | Head | Your bullets go where you point, all the time they are in the air                                                                     |
| Other self     | Back | A second you, on the far side of the room's middle, does all that you do. It can be hit, and it is still you                          |
| Exchange       | Back | Q puts you where the enemy you point at is, and it where you were                                                                     |

- **The frame decides what a slot takes.** A core may say which kinds each slot takes, as data. Every rule that asks what fits, the bay, the builds, the loot, the mech's body, asks the core. Swapping such a core out puts what no longer fits on the floor.
- Each draws an exposure of 2 to 4, so the strangest machines see the most that is not there.
- **They combine,** with each other, with modifiers and with upgrades, and nothing guards against a strong pair except the balance runs.
- Each is drawn as itself: an arm on the back is an arm on the back.

## 3. What the simulation needs

Upgrades and strange parts share one set of new abilities, each a field a part or a pattern may have, so that both tables above are data as far as they can be:

- **Bullets** that bounce, burst into others, eat enemy bullets, come back, are steered, circle, lie in wait, or begin somewhere other than the barrel.
- **Arms** that kick, fire faster as they go, fire another pattern every so often, mark targets, or fire on a dash.
- **Dashes** that end in a blow, hurt on the way, leave something behind, spring off walls, jump, return, or do not stop.
- **Bullets that change sides,** by blade, shield, pulse, aegis or mouth: one rule for all of them.
- **A pace for the enemy side of the room,** which already exists for bullets, for everything there.
- **More places a gun can sit** than two arms.

## 4. In the bay

The bay shows, for the part picked: what it is, its two upgrades in words, what one costs and the scrap you have. One key strips the part shown, and one makes an upgrade, with a second press to be sure. The mech in the bay shows the change at once. The codex lists both upgrades of every part you have fitted.

## 5. How it is tested

- Unit tests for each new ability alone, and for each upgrade and strange part: what it changes, and that it does.
- **Pairs:** every strange part with every other, with every upgrade, for a minute each, watching for a machine that cannot hurt anything, one that cannot be hurt, a frame that takes too long, and numbers that are not numbers.
- The pilot of Phase 14 plays with each upgrade against its plain part. An upgrade that is worse in every fight, or better in all of them by more than a third, is changed.
- A run is saved and taken up again with each strange part fitted, in the middle of what it does.

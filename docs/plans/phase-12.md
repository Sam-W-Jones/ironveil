# Phase 12 plan: strange machines

Asked for by the human on 30 Dec 2026, and approved under the standing approval in [roadmap-2.md](roadmap-2.md).

**Done when** a part you like can be kept for a whole run and made into something that plays differently; when a rare Veil-touched part can change what kind of machine you are; and when two runs with the same starting build can end as machines that share almost nothing.

## 1. Upgrades

- **Every part that is not Veil-touched has two upgrades, and may have one of them.** Each changes what the part does, not how much of it there is. The rule for writing one: you must be able to say how you would play differently, without a number.
- **They cost scrap.** Any part on the floor can be stripped in the bay for it: 1 for civil, 2 for military, 3 for prototype, 5 for Veil-touched. An upgrade costs 10. An upgraded part keeps its upgrade on the floor, and gives half its cost back when stripped.
- **So a part you do not want is worth something,** and finding the same gun again is good news. A door can also offer scrap as its prize: 10, 11 or 12 by sector.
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

| Part    | One                                                                                         | Or the other                                                                                        |
| ------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Biped   | **Stomp.** A dash ends in a stamp that clears bullets and shoves enemies back               | **Kick-off.** A dash that meets a wall or cover springs off it, and is ready again in half the time |
| Hover   | **Wake.** A dash leaves the floor burning behind it                                         | **Skate.** Hold dash and it does not end: it runs on heat instead of charges                        |
| Siege   | **Planted.** Stand still and your arms fire much faster, until you move                     | **Breaker.** A dash goes through crates, and hits what it runs into                                 |
| Sprint  | **Afterimage.** Each dash leaves a mech of light behind, which enemies shoot at for a while | **Cutting pass.** A dash through an enemy hurts it, and wins part of its charge back                |
| Quad    | **Leap.** The dash becomes a jump, over cover and bullets, that lands where you point       | **Turntable.** Every volley is fired behind you as well                                             |
| Crawler | **Grinder.** You drive over small enemies, and hurt what is under your tracks               | **Smoke screen.** A dash leaves smoke behind it, and enemies shoot at where you went in             |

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

| Part            | Slot | What it does                                                                                                                          |
| --------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Orrery          | Arm  | Your shots do not leave. They circle you, more and more of them, cutting what they touch. Let go, and all of them fly where you point |
| Homecoming      | Arm  | Your shots start at the far wall and come back to you, through everything on the way                                                  |
| Sinkhole        | Arm  | It throws a point that draws in bullets and enemies, holds them, and lets all of it go at once                                        |
| Held breath     | Core | The room moves when you do. Stand still, and enemies and their bullets all but stop                                                   |
| Lean core       | Core | Your heat never falls by itself. Enemy bullets that pass close to you take it away                                                    |
| Open frame      | Core | The head and back take arms instead. Four guns, all on one trigger, and little armour                                                 |
| Unison frame    | Core | The right arm and the head take back parts instead, and Q uses all three                                                              |
| Fold legs       | Legs | The first dash marks where you stand. The second puts you back there, through anything                                                |
| Weightless      | Legs | Nothing slows you but walls. The faster you go, the harder you hit, with your shots and with yourself                                 |
| Intake          | Head | Hold your fire, and it takes in the bullets in front of you. Fire, and they come back out                                             |
| Afterthought    | Head | Your bullets go where you point, all the time they are in the air                                                                     |
| Borrowed hand   | Arm  | A hand that is not attached to you strikes where you point, anywhere in the room. It counts as melee                                  |
| Opposite number | Back | A second mech, on the far side of the room's middle, does what yours does. It can be hit, and its hits come off your armour           |
| Exchange        | Back | Q puts you where the enemy you point at is, and it where you were                                                                     |

- **The frame decides what a slot takes.** A core may say which kinds each slot takes, as data. Every rule that asks what fits, the bay, the builds, the loot, the mech's body, asks the core. Swapping such a core out puts what no longer fits on the floor.
- Each draws an exposure of 2 to 4, so the strangest machines see the most that is not there.
- **They combine,** with each other, with modifiers and with upgrades, and nothing guards against a strong pair except the balance runs.
- Each is drawn as itself: an arm on the back is an arm on the back.

## 3. Fighting up close

Added by the human on 30 Dec 2026: there should be more melee weapons, and they need some armour of their own, or nobody would live long enough to use them. The Arc blade is the only one so far.

### Guard

- **Guard is armour that only melee arms give,** and only to those who use them. It lies over your pips, in segments, and one segment takes one hit whole: no pip lost, no part lost.
- **You begin each fight with one segment for each melee arm fitted,** which is what gets you across the room.
- **Every melee hit that lands gives some back:** four hits to a segment (a saw's bite counts by time), up to two segments for each melee arm. So two melee arms hold four at most.
- **It does not last without them.** Three seconds with nothing hit, and it drains, a segment a second. Standing off with a blade in your hand protects nobody.
- **Small enemies stagger** when a melee hit lands, and lose what they were about to do. Elites and bosses do not.
- It is drawn as plates of light that close round the mech, one for each segment, and as a labelled row over the armour on the HUD, there while a melee arm works. Each has a sound as it comes and as it breaks.
- Whatever goes through an Aegis goes through guard too.

### Melee arms

| Part          | Tier      | What it does                                                                                                                                  |
| ------------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Arc blade     | Civil     | As now: a wide cut in front                                                                                                                   |
| Wrecking ball | Civil     | A weight on a chain. Hold fire and it swings round you, wider and harder the longer it goes. Let go, and it flies where you point and returns |
| Rip saw       | Military  | It cuts for as long as you hold it against something, hurts more the longer it bites, and drags you along with what it is in                  |
| Pile driver   | Military  | Hold to draw back, let go to strike one enemy very hard. It throws what it hits, and a wall or cover behind that hurts it again               |
| Grapple       | Prototype | A hook. It pulls small enemies to you, and pulls you to large ones and to walls. What it pulls together, it strikes                           |
| Shock maul    | Prototype | Slow. It comes down where you point, close by, and the ring it makes clears bullets and staggers                                              |

And a back part to go with them: **Rush pack,** military. Q throws you at the enemy you point at. Nothing hurts you on the way, and your melee arms strike as you arrive.

### Their upgrades

| Part          | One                                                                           | Or the other                                                                       |
| ------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Wrecking ball | **Second weight.** Two of them, on opposite sides                             | **Demolition.** It breaks crates, and bursts on what it is thrown at               |
| Rip saw       | **Kickback.** Its teeth turn away bullets from in front while it bites        | **Feeder.** A kill with it keeps it at full bite for the next enemy                |
| Pile driver   | **Through and through.** The strike goes on through a line of enemies         | **Counterweight.** The wind-up can be held for ever, and a hit you take adds to it |
| Grapple       | **Tether.** What it has caught stays on the line, between you and the bullets | **Slingshot.** Let go in the middle of a pull and you keep its speed               |
| Shock maul    | **Aftershock.** A second ring follows, wider                                  | **Anvil.** Staggered enemies take double from everything                           |
| Rush pack     | **Follow through.** You come out behind it, turned to face it                 | **Chain.** A kill on arrival gives it straight back                                |

One of the stranger parts is a melee arm too: **Borrowed hand.** It is not attached to you. It strikes where you point, anywhere in the room.

## 4. Parts that work together

Asked for by the human on 30 Dec 2026: combinations of parts that make something neither does alone. Two of theirs come first in the tables below, the missile rack and the laser sight.

### Heads and backs for a kind of arm

- **Every arm has a family:** gun, beam, missile, shell, melee, drone or shield. A few heads and backs change how a whole family works, whichever arms of it you have, plain, modified, upgraded or strange.
- **Each does something small by itself,** so finding one first is not a waste, and something plain to see once there is an arm for it.

| Part           | Slot | Tier      | With             | What it does                                                                                      | By itself                                 |
| -------------- | ---- | --------- | ---------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Missile rack   | Back | Military  | Missiles         | They fire three times as fast while its rounds last. It reloads whenever you hold your fire       | One slow missile every few seconds        |
| Capacitor bank | Back | Prototype | Beams            | They store their shots for as long as you hold the trigger, and let them all go as one wide beam  | Your arms cool while you hold your fire   |
| Cross feed     | Back | Military  | Two guns         | Each fires the other's rounds along with its own                                                  | A single gun fires a round behind you too |
| Drone cradle   | Back | Prototype | Drones           | Every drone you have fires what your other arm fires                                              | It carries one small drone of its own     |
| Rush pack      | Back | Military  | Melee            | In section 3                                                                                      | It throws you at what you point at        |
| Laser sight    | Head | Military  | Beams            | They aim themselves at the nearest enemy in reach. You hold the trigger, and steer with your feet | A thin line shows where each arm points   |
| Fire director  | Head | Military  | Missiles, shells | They go for the last thing any other arm of yours has hit, wherever you point                     | The last thing you hit stays marked       |
| Near sight     | Head | Civil     | Melee            | They strike by themselves at whatever comes in reach, so the trigger is free for the other arm    | Enemies close to you show through cover   |
| Pyrometer      | Head | Prototype | Any that heats   | The hotter you run the larger your shots, and near the limit they go through what they hit        | A mark on the heat bar for each step      |

| Part           | One                                                                            | Or the other                                                                              |
| -------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| Missile rack   | **Ripple.** Empty it at once with Q, every round of it in one salvo            | **Decoys.** Every other round goes for enemy bullets, and takes them out of the air       |
| Capacitor bank | **Overcharge.** Past full, the beam sweeps right round you, and you overheat   | **Split.** The beam goes to every enemy in reach, a share to each                         |
| Cross feed     | **Hand over.** While one arm is locked by heat, the other fires for both       | **Sync.** Both fire on the same beat, and a hit by both at once counts for three          |
| Drone cradle   | **Screen.** While you hold your fire, drones fly in front of you and eat shots | **Expendable.** Q sends every drone at what you point at. They burst, and are built again |
| Laser sight    | **Cold read.** It picks out whoever is about to fire                           | **Two minds.** Each beam arm takes a target of its own                                    |
| Fire director  | **Relay.** A kill passes the mark to whatever is nearest                       | **Danger close.** Shells and missiles that burst near you clear bullets                   |
| Near sight     | **Reflex.** They strike at enemy bullets as well                               | **Follow up.** A strike turns your other arm on the same enemy for a moment               |
| Pyrometer      | **White heat.** A kill near the limit gives back a dash                        | **Bloom.** Cooling right down lets the heat out as a ring                                 |

### Couplings

**Certain pairs of parts do something more when both are fitted,** which no part's words mention. They are found by trying. The first time you fit one, its name and a line of what it does come up in the bay, with a line drawn between the two parts. The codex keeps those you have found, and says nothing of how many there are.

| The pair                          | Name             | What it adds                                                                          |
| --------------------------------- | ---------------- | ------------------------------------------------------------------------------------- |
| Charge lance and Arc blade        | **Long edge**    | The charge goes into the blade. A full one leaves it as a wave across the room        |
| Spotter drone and Siege mortar    | **Forward post** | The drone calls the shells. They land on what it shoots at, wherever you are          |
| Bulwark and any other melee arm   | **Discus**       | Strike with the shield raised, and it is thrown, and comes back                       |
| Two Beam cutters                  | **Cross-cut**    | Where the two beams cross, they burn half as hot again, and the point can be moved    |
| Rotary cannon and Razor fins      | **Hot start**    | Venting brings the barrels up to full speed at once                                   |
| Grapple and Scattergun            | **Reel in**      | What you pull in is met by a blast, without a press                                   |
| Echo carbine and Vector jets      | **Roll call**    | Its second volley comes from every place you have dashed from in the last few seconds |
| Cold core and Shock maul          | **Hard frost**   | What the maul staggers is frozen, and the next hit shatters it                        |
| Hover legs and Wrecking ball      | **Pendulum**     | Your own speed goes into the ball, and the ball's into you when you let it go         |
| Slip legs and Pile driver         | **Through-wall** | It strikes through walls and cover, and through what is behind them                   |
| Missile pod and Aegis projector   | **Reprisal**     | The hit the shield takes sends a missile to whoever fired it                          |
| Sinkhole and anything that bursts | **Collapse**     | A burst inside the point is drawn in, and comes out again when it lets go, twice over |
| Intake and Scattergun             | **Blunderbuss**  | All that was taken in goes out in one blast                                           |
| Opposite number and Exchange      | **Relief**       | Q changes you over with the other mech, and it takes the next hit                     |

- Each is data: the two parts or families, a name, a line, and the fields it changes, as an upgrade is.
- **The game helps you find them.** Once you wear a part that works with others, a salvage bay's stands and a choice of prizes lean toward one of those: of three parts on offer, one is twice as likely to go with what you wear.
- **The bay says what goes together** as far as the parts' own words do: "Works with your Missile pod" beside a Missile rack, and a line between them on the mech once both are fitted. Couplings you have not found it keeps to itself.

## 5. What the simulation needs

Upgrades and strange parts share one set of new abilities, each a field a part or a pattern may have, so that both tables above are data as far as they can be:

- **Bullets** that bounce, burst into others, eat enemy bullets, come back, are steered, circle, lie in wait, or begin somewhere other than the barrel.
- **Arms** that kick, fire faster as they go, fire another pattern every so often, mark targets, or fire on a dash.
- **Dashes** that end in a blow, hurt on the way, leave something behind, spring off walls, jump, return, or do not stop.
- **Bullets that change sides,** by blade, shield, pulse, aegis or intake: one rule for all of them.
- **A pace for the enemy side of the room,** which already exists for bullets, for everything there.
- **More places a gun can sit** than two arms.
- **Guard,** stagger, being pulled and being thrown.
- **A family on every arm,** and parts and couplings that change a whole family's guns: how fast, where they aim, what else they fire, what they hold back.

## 6. In the bay

The bay shows, for the part picked: what it is, its two upgrades in words, what one costs and the scrap you have. One key strips the part shown, and two make the first or second upgrade, each with a second press to be sure. The mech in the bay shows the change at once. The codex lists both upgrades of every part you have fitted.

## 7. How it is tested

- Unit tests for each new ability alone, and for each upgrade and strange part: what it changes, and that it does.
- **Pairs:** every strange part with every other, with every upgrade, and with every head, back and coupling of section 4, for a minute each, watching for a machine that cannot hurt anything, one that cannot be hurt, a frame that takes too long, and numbers that are not numbers.
- The pilot of Phase 16 plays with each upgrade against its plain part. An upgrade that is worse in every fight, or better in all of them by more than a third, is changed.
- A run is saved and taken up again with each strange part fitted, in the middle of what it does.

## As built

Built on 30 and 31 Dec 2026, by five helpers on their own branches, and joined with Phase 11 on `wip/p12-join`. How it was made is in [log.md](../log.md), and the choices nobody had planned are in [decisions.md](../decisions.md). Where it differs from the plan:

- **Section 1 is as planned, with these numbers changed.** There are 86 upgrades, two for each of the 43 parts that are not Veil-touched, in `src/data/upgrades`. An upgrade costs **10** scrap (the plan said 4), and a door's scrap prize is 10, 11 or 12 by sector. Stripping gives 1, 2, 3 or 5 by tier, and an upgraded part gives half of 10 more. Z strips and R or T make an upgrade, each with a second press; a controller uses the left trigger and the bumpers. The upgrade's words are the table's, but for: Kick-off (a wall's spring is ready again in half the time, not free), Cutting pass (wins part of its charge back, a quarter of the recharge), Cold snap (cooling right down from over half heat, without letting go of the trigger), Stomp (its dash recharges in 1250 ms) and Cross-cut (half as hot again, not three times).
- **Section 2 is as planned.** The fourteen are `strange: true` in `parts.json`, which only a Veil-touched part may be. A core says what each slot takes as data (`takes`). The rate was measured with a bot that visits every room: 52.2% of 1,000 seeds found at least one, with `loot.strangeShare` 0.6 and higher Veil odds from elites, bosses and the Deep Floor's bay. A test holds it between 35% and 65% over 120 seeds.
- **Section 3 is as planned, with guard made quicker.** It drains after 3 s, not 4, at a segment a second, not every two, and a segment takes four hits, not about three, as with the plan's times the pilot's melee builds won nearly every run. Guard has its own HUD row. There are five new melee arms and the Rush pack, each with two upgrades; the Borrowed hand counts as melee. A small enemy staggers for 550 ms (`stagger.ms`).
- **Section 4 is as planned.** Eight heads and backs (`serves` and `alone` in their data) and 14 couplings (`src/data/couplings.json`) are in, each with a mark and a line. The lean is `together.lean`, 2. A shell a drone calls down lands on what it shoots at, wherever that is. Discus throws the shield only when a strike hits with the shield up.
- **Section 5 is as planned.** A gun has four places: left, right, neck and rack. Every arm has a `family`, every shot, blow, blast and beam is multiplied by one `hitScale`, and one column, `seeks`, says how a bullet finds a target.
- **Section 6 is as planned,** with the bay listing a part that no slot of your core takes under its usual slot, so that it can be stripped. The codex lists both upgrades on the page of each part, and the couplings you have found on the pages of their two parts, saying nothing of how many there are. A page too long for the window is read by keys or a controller.
- **Section 7.** Unit tests are there for each new ability, upgrade and strange part. The pairs table was run once in full (1,525 pairs and 400 machines drawn at random, about a minute of play each): it found one fault, guided bullets that never ended, and it is mended. A sample of it, chosen by a seed, stays in the unit suite. A run is saved and taken up again with each strange part fitted, and eight mechs made of every builder's parts are replayed and saved in the middle of a fight. The balance pilot strips, upgrades and strikes; it was not made to play each upgrade against its plain part, and the upgrades that were compared (Cross-cut, Kick-off, Cutting pass, Long edge) were by reviewers' trials.
- **Not done:** how any of it feels or sounds, the frame rate, and a run on a quiet machine of the stress spec. What scrap is for late in a run is open. What is left is in [log.md](../log.md) and in `docs/dev-handover.md`, under known issues.

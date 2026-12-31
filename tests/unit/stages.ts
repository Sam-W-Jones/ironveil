import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { STEPS_PER_SECOND } from '../../src/sim/time';
import { statsOf, step, type World } from '../../src/sim/world';
import { ArmMarks } from '../../src/stage/armMarks';
import { DashMarks } from '../../src/stage/dashMarks';
import { EnemyActors } from '../../src/stage/enemyActor';
import { FamilyMarks } from '../../src/stage/familyMarks';
import { FieldMarks } from '../../src/stage/fieldMarks';
import { FightMarks } from '../../src/stage/fightMarks';
import { spaceOf } from '../../src/stage/fightStage';
import { FrameMarks } from '../../src/stage/frameMarks';
import { GearFlares } from '../../src/stage/gearFlares';
import { GearMarks } from '../../src/stage/gearMarks';
import { GuardMarks } from '../../src/stage/guardMarks';
import type { MarkLook } from '../../src/stage/marks';
import { MechActor } from '../../src/stage/mechActor';
import { MeleeActors } from '../../src/stage/meleeActors';
import { MeleeMarks } from '../../src/stage/meleeMarks';
import type { Moment } from '../../src/stage/moment';
import { SalvageActors } from '../../src/stage/salvageActors';
import { ShellActors } from '../../src/stage/shellActors';
import { StrangeShow } from '../../src/stage/strangeShow';

/** None of this needs a graphics card: only the renderer does, and it is not here. */

/** Steps a world and shows it to the actors, one frame to a step, as the stage does. */
export function show(world: World) {
  const space = spaceOf(world.tuning.stage);
  const marks = new FightMarks(space);
  const mech = new MechActor();
  const enemies = new EnemyActors();
  const dash = new DashMarks();
  const gear = new GearMarks();
  const arms = new ArmMarks();
  const strange = new StrangeShow();
  const family = new FamilyMarks();
  const field = new FieldMarks();
  const flares = new GearFlares();
  const frame = new FrameMarks();
  const melee = new MeleeActors();
  const blows = new MeleeMarks();
  const guard = new GuardMarks();
  const shells = new ShellActors(enemies.telegraphs);
  const salvage = new SalvageActors();
  /** Shows the world as it is now, or another in its place. */
  const draw = (alpha = 1, shown = world, shadow = false): void => {
    const moment: Moment = {
      world: shown,
      stats: statsOf(shown),
      tuning: shown.tuning,
      space,
      marks,
      alpha,
      time: shown.tick / STEPS_PER_SECOND,
      dt: 1 / STEPS_PER_SECOND,
      mesh: { shadow, decals: false },
    };
    marks.begin(moment.dt, shown.tuning.sparks);
    mech.draw(moment);
    dash.draw(moment);
    frame.draw(moment);
    gear.draw(mech.x, mech.y, moment);
    arms.draw(moment, mech.x, mech.y);
    melee.draw(mech.model, moment);
    blows.draw(mech.x, mech.y, moment);
    guard.draw(mech.x, mech.y, mech.height, moment);
    strange.draw(mech, moment);
    family.draw(mech.worn, mech.x, mech.y, moment);
    field.draw(mech.x, mech.y, moment);
    flares.draw(mech.x, mech.y, moment);
    enemies.draw(moment);
    shells.draw(moment);
    salvage.draw(moment);
    marks.end();
  };
  /** Plays on, drawing each step `frames` times, as a screen faster than 60 Hz does. */
  const play = (steps: number, input: Partial<PlayerInput> = {}, frames = 1): void => {
    for (let i = 0; i < steps; i++) {
      step(world, { ...NO_INPUT, ...input });
      for (let f = 1; f <= frames; f++) draw(f / frames);
    }
  };
  return { mech, enemies, shells, salvage, strange, marks, draw, play };
}

/** A mark laid at the bullets' height, by what the fight would measure. */
export interface Laid {
  readonly kind: 'circle' | 'arc' | 'band';
  readonly x: number;
  readonly y: number;
  /** A circle's or an arc's radius, or a band's length. */
  readonly reach: number;
  /** An arc's half angle, or a band's width. */
  readonly spread: number;
  readonly angle: number;
  readonly colour: string;
}

/** Notes every such mark from now on. Empty the list before the frame to look at. */
export function noteMarks(marks: FightMarks): Laid[] {
  const laid: Laid[] = [];
  const hex = ({ colour }: MarkLook): string => {
    const most = Math.max(colour.r, colour.g, colour.b);
    return colour
      .clone()
      .multiplyScalar(1 / most)
      .getHexString();
  };
  const { onPlane, arc, band } = marks;
  marks.onPlane = (x, y, radius, look, share) => {
    laid.push({ kind: 'circle', x, y, reach: radius, spread: 0, angle: 0, colour: hex(look) });
    onPlane.call(marks, x, y, radius, look, share);
  };
  marks.arc = (x, y, angle, half, radius, look, share) => {
    laid.push({ kind: 'arc', x, y, reach: radius, spread: half, angle, colour: hex(look) });
    arc.call(marks, x, y, angle, half, radius, look, share);
  };
  marks.band = (x, y, angle, length, width, look, share) => {
    laid.push({ kind: 'band', x, y, reach: length, spread: width, angle, colour: hex(look) });
    band.call(marks, x, y, angle, length, width, look, share);
  };
  return laid;
}

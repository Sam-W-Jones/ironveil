import { FOV, type Studio } from '../bay/studio';
import type { Tuning } from '../config/tuning';
import type { MechChoice } from '../models/mech';
import { poseBay } from './bayPose';
import { LaunchBay } from './bayScene';
import type { Plan } from './draw';
import { shotAt, shotOf, type ShotName } from './shots';
import { beatsAt } from './timeline';

/** Where the launch is, for one frame. */
export interface Moment {
  /** Seconds since the picture came up. */
  readonly seconds: number;
  /** Milliseconds since the last line was read: negative while words are still to come. */
  readonly beatsMs: number;
  /** Seconds since the last frame. */
  readonly dt: number;
  /** Whether nothing should move by itself. */
  readonly still: boolean;
}

/** What a still picture shows of each shot: before the beats, with the clamps open, and with the mech gone. */
const stillBeats = (shot: ShotName, time: Tuning['launch']): number =>
  shot === 'hang'
    ? -1
    : shot === 'clamps'
      ? time.clampRightMs + time.clampOpenMs + 200
      : time.beatsMs;

/** The bay, drawn in the refit bay's studio from three shots. It builds the bay when first drawn, and keeps it until `clear`. */
export class LaunchStage {
  private bay: LaunchBay | null = null;
  private shot: ShotName = 'hang';
  /** When the shot began, in seconds since the picture came up. */
  private since = 0;
  /** What was drawn last, for the browser tests. */
  report: { readonly shot: ShotName; readonly seconds: number; readonly beats: number } = {
    shot: 'hang',
    seconds: 0,
    beats: 0,
  };

  constructor(
    private readonly choice: MechChoice,
    private readonly plan: Plan,
  ) {}

  draw(studio: Studio, width: number, height: number, tuning: Tuning, moment: Moment): void {
    const time = tuning.launch;
    const bay = (this.bay ??= new LaunchBay(this.choice, this.plan.look, this.plan.quirk, {
      shadow: false,
      decals: true,
    }));
    const { seconds, still } = moment;
    const shot = shotAt(moment.beatsMs, time);
    if (shot !== this.shot) {
      this.shot = shot;
      this.since = seconds;
    }
    const beatsMs = still ? stillBeats(shot, time) : moment.beatsMs;
    const beats = beatsAt(beatsMs, time, this.plan.quirk === 'hatch-open');
    poseBay(bay, beats, seconds, time, still);
    this.report = { shot, seconds, beats: beatsMs };
    studio.dim(time.studio, time.environment);
    studio.stand(bay.root);
    const { camera } = studio;
    const look = shotOf(
      shot,
      this.plan.look.side,
      bay.hung,
      still ? 0 : seconds - this.since,
      still ? 0 : time.drift,
    );
    // A clamp's thump reaches the camera a moment after it is seen.
    const shake = still ? 0 : beats.shake;
    camera.fov = time.fov;
    camera.aspect = width / height;
    camera.clearViewOffset();
    camera.position.set(
      look.at[0] + Math.sin(seconds * 53) * shake,
      look.at[1] + Math.cos(seconds * 67) * shake * 0.7,
      look.at[2],
    );
    camera.lookAt(...look.to);
    camera.updateMatrixWorld();
    studio.draw(tuning, moment.dt);
  }

  /** Takes the bay away and gives the studio back as it was. */
  clear(studio: Studio): void {
    this.bay?.dispose();
    this.bay = null;
    studio.dim(1, 1);
    studio.camera.fov = FOV;
    studio.camera.updateProjectionMatrix();
  }
}

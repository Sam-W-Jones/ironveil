import { Group } from 'three';
import { coast, type Turn } from '../bay/bayDrag';
import type { Box } from '../bay/bayView';
import type { Studio } from '../bay/studio';
import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import { closed } from '../stage/footwork';
import { exhibitOf, type Exhibit, type Subject } from './exhibits';

/** How far the camera looks down, in radians, before you drag it. */
const TILT = 0.08;

/** What the page shows now. */
export interface CodexShot {
  readonly subject: Subject;
  /** Where the model goes on the page. */
  readonly box: Box;
  readonly turn: Turn;
  /** Whether nothing should move by itself. */
  readonly still: boolean;
}

/** The model of the codex's page, turning in the refit bay's studio. It builds one only when it is drawn, and keeps one at a time. */
export class CodexStage {
  private readonly root = new Group();
  private shown: { key: string; exhibit: Exhibit | null } | null = null;
  /** How far it has turned by itself, in radians. */
  private spin = 0;
  private tilt = TILT;
  /** Seconds it has been on show, for everything on it that moves. */
  private time = 0;

  /** The way the model faces now, in radians, for the browser tests. */
  yaw = 0;

  draw(
    studio: Studio,
    { subject, box, turn, still }: CodexShot,
    width: number,
    height: number,
    content: Content,
    tuning: Tuning,
    dt: number,
  ): void {
    const exhibit = this.put(subject, content, studio.shadow, tuning);
    const passed = still ? 0 : dt;
    this.time += passed;
    if (!turn.dragging) this.spin += ((tuning.codex.turnDeg * Math.PI) / 180) * passed;
    coast(turn, dt);
    this.yaw = this.spin + turn.yaw;
    this.tilt += (TILT + turn.pitch - this.tilt) * closed(dt, 0.12);
    exhibit?.pose(this.yaw, this.time, passed);
    studio.stand(this.root);
    studio.aim(box, width, height, this.tilt, exhibit?.middle);
    studio.draw(tuning, dt);
  }

  /** The model for `subject`, built if it is not the one on show. */
  private put(subject: Subject, content: Content, shadow: boolean, tuning: Tuning): Exhibit | null {
    const key = `${subject.kind}/${subject.id}/${subject.known}`;
    if (this.shown?.key === key) return this.shown.exhibit;
    this.clear();
    const exhibit = exhibitOf(subject, content, shadow, tuning);
    if (exhibit) this.root.add(exhibit.root);
    this.shown = { key, exhibit };
    this.spin = 0;
    return exhibit;
  }

  /** Puts the model away. */
  clear(): void {
    this.shown?.exhibit?.dispose();
    this.shown = null;
  }
}

import { Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import { ModelRandom } from '../models/random';
import { markColour, type MarkLook, type Marks } from './marks';

/** How a burst of sparks flies. Lengths are in room pixels, times in seconds. */
export interface SparkBurst {
  readonly count: number;
  /** The way most of them go, and how far they spread from it: 0 is a line, 1 every way. */
  readonly along: Vector3;
  readonly spread: number;
  readonly speed: number;
  readonly life: number;
  readonly width: number;
  /** As #rrggbb, and how many times as bright. */
  readonly colour: string;
  readonly strength: number;
  /** 1, unless given, for a glow that adds light; 0 for a speck that only covers what is under it, like a chip of stone. */
  readonly light?: number;
}

/** How sparks move, whatever threw them: see tuning's `sparks`. */
export type SparkFlight = Pick<Tuning['sparks'], 'gravity' | 'drag' | 'bounce' | 'streakMs'>;

const across = new Vector3();
const along = new Vector3();
const away = new Vector3();

interface Spark {
  readonly at: Vector3;
  readonly velocity: Vector3;
  left: number;
  life: number;
  width: number;
  look: MarkLook;
}

/**
 * Hot specks thrown off by hits and deaths. They fall, bounce once or twice
 * and go out. They count the fight's time, so they hang still behind the refit
 * bay, and none of them touches the simulation.
 */
export class Sparks {
  private readonly pool: Spark[] = [];
  private count = 0;
  private readonly most: number;
  private readonly random = new ModelRandom(4099);
  private readonly looks = new Map<string, MarkLook>();

  constructor(most: number) {
    this.most = most;
  }

  /** The look of a burst, made once for each colour: a hit makes no garbage. */
  private lookOf({ colour, strength, light = 1 }: SparkBurst): MarkLook {
    const key = `${colour} ${strength} ${light}`;
    let look = this.looks.get(key);
    if (!look) {
      look = { colour: markColour(colour, strength), alpha: 1, soft: 0.9, light };
      // A tuning slider can make a new colour at every step: this keeps the few that were last.
      if (this.looks.size >= 16) this.looks.clear();
      this.looks.set(key, look);
    }
    return look;
  }

  /** Throws a burst from `at`. When too many are flying, the burst is cut short. */
  throw(at: Vector3, burst: SparkBurst): void {
    const look = this.lookOf(burst);
    for (let i = 0; i < burst.count && this.count < this.most; i++) {
      const spark = (this.pool[this.count] ??= {
        at: new Vector3(),
        velocity: new Vector3(),
        left: 0,
        life: 1,
        width: 1,
        look,
      });
      this.count += 1;
      const { random } = this;
      away
        .set(random.next() - 0.5, random.next() - 0.5, random.next() - 0.5)
        .normalize()
        .multiplyScalar(burst.spread * 1.6);
      spark.at.copy(at);
      spark.velocity
        .copy(burst.along)
        .add(away)
        .normalize()
        .multiplyScalar(burst.speed * (0.35 + 0.65 * random.next()));
      spark.life = spark.left = burst.life * (0.45 + 0.55 * random.next());
      spark.width = burst.width * (0.7 + 0.6 * random.next());
      spark.look = look;
    }
  }

  /** Moves every spark on by `dt` seconds, and puts out those whose time is up. */
  step(dt: number, { gravity, drag, bounce }: SparkFlight): void {
    if (dt <= 0) return;
    const keep = Math.pow(drag, dt);
    for (let i = this.count - 1; i >= 0; i--) {
      const spark = this.pool[i];
      spark.left -= dt;
      if (spark.left <= 0) {
        this.count -= 1;
        this.pool[i] = this.pool[this.count];
        this.pool[this.count] = spark;
        continue;
      }
      const { at, velocity } = spark;
      velocity.multiplyScalar(keep);
      velocity.y -= gravity * dt;
      at.addScaledVector(velocity, dt);
      if (at.y < 0.5 && velocity.y < 0) {
        at.y = 0.5;
        velocity.y *= -bounce;
        velocity.x *= 0.6;
        velocity.z *= 0.6;
      }
    }
  }

  /** Adds a streak for each spark to `marks`, facing a camera that looks along `view`. */
  draw(marks: Marks, view: Vector3, { streakMs }: SparkFlight): void {
    for (let i = 0; i < this.count; i++) {
      const spark = this.pool[i];
      const share = spark.left / spark.life;
      along.copy(spark.velocity).multiplyScalar(streakMs / 2000);
      const least = spark.width * 0.5;
      if (along.lengthSq() < least * least) along.setLength(least);
      across.crossVectors(along, view);
      if (across.lengthSq() < 1e-6) across.set(1, 0, 0);
      across.setLength(spark.width * 0.5 * (0.4 + 0.6 * share));
      marks.add(spark.at, across, along, spark.look, Math.min(1, share * 2));
    }
  }

  /** Puts every spark out. */
  clear(): void {
    this.count = 0;
  }
}

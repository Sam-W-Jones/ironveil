/** How far a body rocks for each model unit a second it changes its speed by, in radians, and how long it takes to come level. */
const PER_SPEED = 0.0046;
const TIME = 0.2;
const MOST = 0.16;

/**
 * The rock of a heavy body on what carries it. What is under it sets off and
 * stops at once, since the simulation says so, and the tonnes on top do not:
 * they tip back as it sets off, and forward as it stops.
 */
export class Rock {
  /** Tips the body: forward, and toward its left. */
  forward = 0;
  side = 0;
  private lateX = 0;
  private lateZ = 0;

  /** Moves on by `dt` seconds under a body that faces `yaw` and goes (vx, vz) model units a second. */
  step(yaw: number, vx: number, vz: number, dt: number): void {
    const share = 1 - Math.exp(-dt / TIME);
    this.lateX += (vx - this.lateX) * share;
    this.lateZ += (vz - this.lateZ) * share;
    const [offX, offZ] = [(this.lateX - vx) * PER_SPEED, (this.lateZ - vz) * PER_SPEED];
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    const held = (lean: number): number => Math.max(-MOST, Math.min(MOST, lean));
    this.forward = held(offX * sin + offZ * cos);
    this.side = held(offX * cos - offZ * sin);
  }

  /** Has it level, at rest. */
  still(): void {
    this.forward = this.side = this.lateX = this.lateZ = 0;
  }
}

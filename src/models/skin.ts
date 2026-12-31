import { MeshStandardMaterial, type ColorRepresentation, type Vector3 } from 'three';
import { letteringTexture } from './lettering';
import { createSkinUniforms, EVERYWHERE, wearSkin } from './skinShader';

/**
 * How one game slot's pieces look right now. A mech has a skin for its core,
 * one for its legs and one for its head, and each part fitted to it has its
 * own, so any slot can light up, take a hit or go dark alone. Changing one
 * only changes numbers sent to the shader: it never compiles anything.
 *
 * Heights are in world units, and every width and grain follows the model's
 * own size, so an effect looks the same on a mech drawn small in combat as
 * on one filling the refit bay.
 */
export class Skin {
  /** Draws every piece without lettering. */
  readonly material: MeshStandardMaterial;
  private readonly uniforms = createSkinUniforms();
  private readonly lettering = new Map<string, MeshStandardMaterial>();
  private glowing = 0;
  /** The least and the most its glow is lit. */
  private least = 0;
  private most = Infinity;

  /**
   * Given another skin, it follows everything that one does, but for a hit's
   * light and the glow, which are its own. One that is `loose` has come off:
   * it also goes dark, thins out and burns away by itself.
   */
  constructor(follow?: Skin, loose = false) {
    if (follow) {
      const { uFlash, uFlashColour, uStruck, uStruckFrom, uGlow, uHeat } = this.uniforms;
      const { uOffline, uOpacity, uCut, uDir } = this.uniforms;
      const own = {
        ...{ uFlash, uFlashColour, uStruck, uStruckFrom, uGlow, uHeat },
        ...(loose ? { uOffline, uOpacity, uCut, uDir } : {}),
      };
      // The numbers are shared, not copied, so that a later change reaches both.
      Object.assign(this.uniforms, follow.uniforms, own);
    }
    this.material = new MeshStandardMaterial();
    wearSkin(this.material, this.uniforms);
  }

  /** 0 to 1: from idle graphite to selected, with its orange panels and its glow lit. */
  get selected(): number {
    return this.uniforms.uSelected.value;
  }
  set selected(share: number) {
    this.uniforms.uSelected.value = share;
  }

  /** 0 to 1: lights the glow alone, leaving the panels as they are: a thruster firing, a gun charging. */
  get glow(): number {
    return this.glowing;
  }
  set glow(share: number) {
    this.glowing = share;
    this.uniforms.uGlow.value = this.shownGlow;
  }

  /** How much its glow is lit now, within its bounds. */
  get shownGlow(): number {
    return Math.min(this.most, Math.max(this.least, this.glowing));
  }

  /** Bounds the glow, whatever it is set to: a lamp that stays on, or one that is switched off. */
  boundGlow(least: number, most: number): void {
    this.least = least;
    this.most = most;
    this.uniforms.uGlow.value = this.shownGlow;
  }

  /** How bright the lit glow is: 1 as usual, 2 or more for white heat. */
  get heat(): number {
    return this.uniforms.uHeat.value;
  }
  set heat(times: number) {
    this.uniforms.uHeat.value = times;
  }

  /** 0 to 1: a warm light along the outline, for the part the mouse is over. */
  get lift(): number {
    return this.uniforms.uLift.value;
  }
  set lift(share: number) {
    this.uniforms.uLift.value = share;
  }

  /** 0 to 1: dark and dead, with no glow and no eye. */
  get offline(): number {
    return this.uniforms.uOffline.value;
  }
  set offline(share: number) {
    this.uniforms.uOffline.value = share;
  }

  /**
   * 0 to 1, by leaving pixels out in an even pattern. The piece still draws
   * as a solid one, so it needs no sorting and never shows its own insides.
   * Its shadow stays whole: stop it casting one if it is to vanish.
   */
  get opacity(): number {
    return this.uniforms.uOpacity.value;
  }
  set opacity(share: number) {
    this.uniforms.uOpacity.value = share;
  }

  /** 0 to 1 toward the flash colour, over everything else: a hit. */
  get flash(): number {
    return this.uniforms.uFlash.value;
  }
  set flash(share: number) {
    this.uniforms.uFlash.value = share;
  }

  /** The flash's colour, white unless set, `strength` times as bright: above 1 it can bloom. */
  setFlashColour(colour: ColorRepresentation, strength = 1): void {
    this.uniforms.uFlashColour.value.set(colour).multiplyScalar(strength);
  }

  /**
   * 0 to 1: a blow, which lights the edges and the plates that face where it
   * came from, and leaves the shading alone. In the flash's colour.
   */
  get struck(): number {
    return this.uniforms.uStruck.value;
  }
  set struck(share: number) {
    this.uniforms.uStruck.value = share;
  }

  /** The way, in the world, to where the blow came from. */
  setStruckFrom(way: Vector3): void {
    this.uniforms.uStruckFrom.value.copy(way);
  }

  /** 0 to 1: how much light breaks out of its seams and through cracks, as in one coming apart. Hot orange unless set. */
  get seams(): number {
    return this.uniforms.uSeams.value;
  }
  set seams(share: number) {
    this.uniforms.uSeams.value = share;
  }

  /** 1 to 0: how much is left of every light it has of its own, as in one that is dying. */
  get lights(): number {
    return this.uniforms.uLights.value;
  }
  set lights(share: number) {
    this.uniforms.uLights.value = share;
  }

  /** Lights its lamps only from height `from` up to `to`, in the world. With neither, all of them. */
  litBetween(from = -EVERYWHERE, to = EVERYWHERE): void {
    this.uniforms.uLit.value.set(from, to);
  }

  /** The colour of the seams' light, `strength` times as bright. */
  setSeamColour(colour: ColorRepresentation, strength = 1): void {
    this.uniforms.uSeamColour.value.set(colour).multiplyScalar(strength);
  }

  /**
   * Gives it a light of its own in place of the orange: in its eyes and its
   * glow, and `strength` times as bright on its panels and its edges.
   */
  setOwnLight(colour: ColorRepresentation, strength: number): void {
    this.uniforms.uOwn.value = strength;
    this.uniforms.uOwnColour.value.set(colour);
  }

  /** 0 to 1: how polished its armour is. */
  setGloss(share: number): void {
    this.uniforms.uGloss.value = share;
  }

  /** 0 to 1: nearly black, its glow pale, with fine veins of light that creep over it (plan, Phase 5). */
  get veil(): number {
    return this.uniforms.uVeil.value;
  }
  set veil(share: number) {
    this.uniforms.uVeil.value = share;
  }

  /** Multiplies the idle colours of the armour, to paint a mech another colour. White leaves it graphite. */
  setTint(colour: ColorRepresentation): void {
    this.uniforms.uTint.value.set(colour);
  }

  /**
   * Bends whatever sticks out further than `from` of its joint toward (x, y, z),
   * in the piece's own directions: by that much one unit further out, and by
   * the square of the way there. For aerials and fins, which are drawn as one with the rest.
   */
  bendTips(x: number, y: number, z: number, from: number): void {
    this.uniforms.uLimp.value.set(x, y, z, from);
  }

  /**
   * Burns the piece away at height `y`, with a ragged glowing edge. `keep`
   * says which side is left: 'below' to print a part from the ground up as
   * `y` rises, 'above' to burn one away from the ground up.
   */
  cut(y: number, keep: 'below' | 'above'): void {
    this.uniforms.uCut.value = y;
    this.uniforms.uDir.value = keep === 'below' ? 1 : -1;
  }

  /** Ends a cut: the piece is whole again. */
  uncut(): void {
    this.uniforms.uDir.value = 0;
  }

  /** Lays a band of light across the piece at height `y`, at `strength` from 0 to 1. */
  scan(y: number, strength: number): void {
    this.uniforms.uScan.value = y;
    this.uniforms.uScanA.value = strength;
  }

  /** The material for one decal's words. It follows everything the skin does. Needs a DOM. */
  letteringMaterial(text: string): MeshStandardMaterial {
    let material = this.lettering.get(text);
    if (!material) {
      material = new MeshStandardMaterial({
        map: letteringTexture(text),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      wearSkin(material, this.uniforms);
      this.lettering.set(text, material);
    }
    return material;
  }

  /** Frees the materials. The compiled program goes with the last skin that uses it. */
  dispose(): void {
    this.material.dispose();
    for (const material of this.lettering.values()) material.dispose();
    this.lettering.clear();
  }
}

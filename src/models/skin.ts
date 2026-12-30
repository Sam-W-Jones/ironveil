import { MeshStandardMaterial, type ColorRepresentation } from 'three';
import { letteringTexture } from './lettering';
import { createSkinUniforms, wearSkin } from './skinShader';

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

  /**
   * Given another skin, it follows everything that one does, but for the hit
   * flash and the glow, which are its own.
   */
  constructor(follow?: Skin) {
    if (follow) {
      const { uFlash, uFlashColour, uGlow, uHeat } = this.uniforms;
      // The numbers are shared, not copied, so that a later change reaches both.
      Object.assign(this.uniforms, follow.uniforms, { uFlash, uFlashColour, uGlow, uHeat });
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
    return this.uniforms.uGlow.value;
  }
  set glow(share: number) {
    this.uniforms.uGlow.value = share;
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

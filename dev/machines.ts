import {
  Box3,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  OrthographicCamera,
  PlaneGeometry,
  PointLight,
  RingGeometry,
  Scene,
  Vector3,
} from 'three';
import { tuning } from '../src/config/tuning';
import { MACHINE_IDS, type MachineId } from '../src/data/modelIds';
import type { SectorLight } from '../src/data/schemas';
import sectors from '../src/data/sectors.json';
import { Machine, type MachineModel } from '../src/models/machine';
import { MACHINES } from '../src/models/machines';
import { Mech } from '../src/models/mech';
import { FRAMES, type UnderId } from '../src/models/frame';
import { UNDERS } from '../src/models/under';
import { FightLights } from '../src/stage/fightLights';
import { spaceOf } from '../src/stage/fightStage';
import { Picture } from '../src/stage/picture';
import { PLAIN_LIGHT } from '../src/stage/sectorLight';
import { place, yawOf } from '../src/stage/space';
import { aimStageCamera } from '../src/stage/stageCamera';

/**
 * A contact sheet of the enemies, seen as the fight's camera sees them.
 *
 * ?id=ram shows one: standing at eight turns, then walking right, then down
 * the screen. ?id=ram,mortar shows a column for each beside your own mech, at
 * three turns, and ?id=all every one. ?id=quad, six and tracks are what your
 * mech can stand on in place of two legs, under a Kestrel's core.
 *
 * ?zoom= is how large (1 is the game's own size), ?cell= the size of a picture
 * in pixels, ?cols= pictures in a row and ?turns= how many ways one stands.
 * ?speed= is a walk's, in room pixels a second, ?from= and ?every= the moments
 * of it shown, and ?walk=0 leaves it out. ?ring=1 draws each hit circle, ?lit=1
 * lights the orange panels as an elite's are, ?glow=1 the glow alone, ?grey=1
 * leaves the tint off and ?turn= holds the turning pieces, in radians.
 *
 * ?tilt= leans the camera, in degrees: 42 is the game's, 80 looks from the
 * side and 5 from above. ?light= is a sector's id, for its light, with the
 * lamp you carry beside each. ?stance= is how a boss holds its arms, ?second=1
 * the second of a pair, ?crouch= sinks it, and ?words=1 paints its lettering.
 */
const query = new URLSearchParams(location.search);
const number = (name: string, usual: number): number => Number(query.get(name) ?? usual);

type Shown = MachineId | UnderId;

const isUnder = (id: Shown): id is UnderId => id in UNDERS;

function modelOf(id: Shown): MachineModel {
  if (isUnder(id)) return UNDERS[id];
  const model = MACHINES[id];
  return (query.get('second') && model.second) || model;
}

/** What each is painted, and its hit circle's radius in pixels: suggestions until the content has them. */
const LOOKS: Readonly<Partial<Record<Shown, readonly [tint: string, radius: number]>>> = {
  husk: ['#d8a27c', 14],
  gnat: ['#c3cc84', 9],
  ram: ['#c49486', 18],
  sentry: ['#cfc6b2', 16],
  lancer: ['#a3a3cc', 13],
  mortar: ['#d9c48e', 17],
  bulwark: ['#b3bfd4', 18],
  minelayer: ['#a2c0a0', 15],
  warden: ['#aab4c6', 16],
  gatekeeper: ['#bfa88c', 46],
  loom: ['#a8a6c0', 44],
  drover: ['#bfa67f', 40],
  turnstile: ['#a5a78c', 48],
  twain: ['#b4aea6', 22],
};

const choice = query.get('id') ?? 'all';
const everyId: readonly Shown[] = [...MACHINE_IDS, ...(Object.keys(UNDERS) as UnderId[])];
const ids =
  choice === 'all' ? [...MACHINE_IDS] : everyId.filter((id) => choice.split(',').includes(id));
const lineUp = ids.length > 1;
const zoom = number('zoom', 3);
const cell = number('cell', 200);
const speed = number('speed', 90);
const cols = number('cols', lineUp ? ids.length + 1 : 8);
const unit = tuning.stage.modelScale;
const space = spaceOf({ ...tuning.stage, tiltDeg: number('tilt', tuning.stage.tiltDeg) });
const sector = sectors.find(({ id }) => id === query.get('light'));
const light: SectorLight = sector?.light ?? PLAIN_LIGHT;
const RADIANS = Math.PI / 180;

const picture = new Picture(document.body, 'high');
picture.fit({ left: 0, top: 0, width: innerWidth, height: innerHeight });
const scene = new Scene();
scene.environment = picture.environment;
scene.environmentIntensity = tuning.stage.reflections * light.reflections;
scene.background = new Color('#000000');
const lights = new FightLights();
lights.set(tuning.stage, light, 4096);
const floor = new Mesh(
  new PlaneGeometry(8000, 8000),
  // About as dark as the room's floor comes out.
  new MeshStandardMaterial({ color: '#0a0a0c', roughness: 0.9 }),
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(lights.root, floor);

let shown = 0;
/** Puts something in the next picture of the sheet, its hit circle in the middle. */
function add(what: Object3D, name: string, radius: number): void {
  const col = shown % cols;
  const row = Math.floor(shown / cols);
  shown += 1;
  const spot = new Group();
  const x = ((col + 0.5) * cell) / zoom;
  const y = ((row + 0.5) * cell) / zoom;
  place(spot.position, space, x, y, 0);
  spot.add(what);
  scene.add(spot);
  if (light.lamp > 0) {
    // Where it hangs when you stand two mechs' lengths below what you aim at.
    const { lampColor, lampLight, lampRadius } = tuning.light;
    const lamp = new PointLight(lampColor, lampLight * light.lamp, lampRadius, 0);
    lamp.position.set(0, space.plane + 30, 90);
    spot.add(lamp);
  }
  if (query.get('ring') && radius > 0) {
    const ring = new Mesh(
      new RingGeometry(radius - 0.5, radius + 0.5, 48),
      new MeshBasicMaterial({ color: '#66ff88' }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.scale.y = 1 / Math.cos(space.tilt);
    ring.position.y = space.plane;
    spot.add(ring);
  }
  const label = document.createElement('p');
  label.textContent = name;
  label.style.left = `${col * cell}px`;
  label.style.top = `${row * cell}px`;
  document.body.append(label);
}

/** How far into its walk the picture `i` of a row is. */
const moment = (i: number): number => number('from', 1) + i * number('every', 0.05);

/** One machine `seconds` into a walk along `course`, facing `aim`. Both are the screen's degrees, clockwise from right. */
function show(id: Shown, aim: number, course: number, seconds: number): void {
  const machine = new Machine(modelOf(id), { decals: query.has('words') });
  const [tint, radius] = LOOKS[id] ?? ['#ffffff', 14];
  const { motion, skin, root, drive } = machine;
  motion.stance = number('stance', 0);
  motion.crouch = number('crouch', 0);
  const lit = query.get('own');
  if (lit) skin.setOwnLight(`#${lit}`, number('strength', 1));
  if (!query.get('grey')) skin.setTint(tint);
  if (query.get('lit')) skin.selected = 1;
  if (query.get('glow')) for (const each of [skin, ...machine.armSkins]) each.glow = 1;
  if (query.has('turn')) drive.turn = number('turn', 0);
  motion.yaw = yawOf(space, aim * RADIANS);
  machine.land();
  const { shedsAt = Infinity } = machine.model;
  if (motion.stance >= shedsAt) machine.body.moving.shield?.node.removeFromParent();
  const pace = seconds > 0 ? speed / unit : 0;
  motion.vx = Math.cos(course * RADIANS) * pace;
  motion.vz = (Math.sin(course * RADIANS) * pace) / Math.cos(space.tilt);
  for (let t = 0; t < seconds; t += 1 / 60) {
    motion.x += motion.vx / 60;
    motion.z += motion.vz / 60;
    machine.pose(t, 1 / 60);
  }
  machine.pose(seconds, 0);
  if (isUnder(id)) {
    const top = rider();
    // It sits on this one's hips, not the Kestrel's own.
    top.position.y = machine.body.root.position.y - FRAMES.kestrel.legs.pelvis;
    root.add(top);
  }
  // It walked away from its picture, so it is carried back.
  const back = new Group();
  back.scale.setScalar(unit);
  back.position.set(-motion.x * unit, 0, -motion.z * unit);
  back.add(root);
  add(back, seconds > 0 ? `${id} ${seconds.toFixed(2)} s` : `${id} ${aim}°`, radius);
}

const makeMech = (): Mech => {
  const mech = new Mech(
    {
      body: { core: 'kestrel', legs: 'kestrel', head: 'kestrel' },
      left: { form: 'needle-carbine', mount: 'hand' },
      right: { form: 'plasma-caster', mount: 'hand' },
      back: 'vector-jets',
    },
    { decals: false },
  );
  for (const arm of Object.values(mech.rig.motion.arms)) arm.aim = 1;
  mech.rig.pose(0, true);
  return mech;
};

/** A Kestrel with its own hips and legs hidden. */
function rider(): Object3D {
  const { nodes, root } = makeMech().rig;
  for (const [name, node] of Object.entries(nodes)) {
    if (!/pelvis|Thigh|Shin|Foot/.test(name)) continue;
    for (const child of node.children) if (child instanceof Mesh) child.visible = false;
  }
  return root;
}

function showMech(aim: number): void {
  const mech = makeMech();
  mech.rig.root.scale.setScalar(unit);
  mech.rig.root.rotation.y = yawOf(space, aim * RADIANS);
  add(mech.rig.root, `you ${aim}°`, 0);
}

/** Logs what a machine measures. */
function measure(id: Shown): void {
  const machine = new Machine(modelOf(id), { decals: false });
  machine.land();
  let triangles = 0;
  let meshes = 0;
  machine.root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    triangles += node.geometry.getAttribute('position').count / 3;
    meshes += 1;
  });
  const box = new Box3().setFromObject(machine.root);
  const [w, h, d] = box
    .getSize(new Vector3())
    .toArray()
    .map((n) => n.toFixed(1));
  const { moving, nozzles } = machine.body;
  console.log(
    `${id}: ${triangles} triangles in ${meshes} meshes, ${w} wide ${h} high ${d} deep, y ${box.min.y.toFixed(2)} to ` +
      `${box.max.y.toFixed(2)}, moves ${Object.keys(moving).join(' ') || 'nothing'}, ` +
      `${machine.muzzles.length} muzzles, ${nozzles.length} nozzles`,
  );
}

const began = performance.now();
if (lineUp) {
  for (const aim of [65, 0, 250]) {
    showMech(aim);
    for (const id of ids) show(id, aim, aim, 0);
  }
} else {
  for (const id of ids) {
    const turns = number('turns', 8);
    for (let i = 0; i < turns; i++) show(id, 90 + (i * 360) / turns, 0, 0);
    if (query.get('walk') !== '0') {
      for (let i = 0; i < cols; i++) show(id, 0, 0, moment(i));
      for (let i = 0; i < cols; i++) show(id, 90, 90, moment(i));
    }
  }
}
ids.forEach(measure);
const camera = new OrthographicCamera();
const view = {
  x: innerWidth / 2 / zoom,
  y: innerHeight / 2 / zoom,
  width: innerWidth,
  height: innerHeight,
  zoom,
};
aimStageCamera(camera, space, view);
lights.follow(space, view);
for (let i = 0; i < 2; i++) {
  picture.draw({ scene, camera }, tuning.stage, 0);
}
console.log(`drawn in ${Math.round(performance.now() - began)} ms`);
document.body.dataset.ready = '1';

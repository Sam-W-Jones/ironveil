import {
  Box3,
  Group,
  MathUtils,
  OrthographicCamera,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import {
  createSoftboxEnvironment,
  createStudioLights,
  FRAME_FAMILIES,
  MechRig,
  BODY_SLOTS,
  animateParts,
  Part,
  PART_FORMS,
  PART_IDS,
  setStudioTone,
  STUDIO_ENVIRONMENT_INTENSITY,
  StudioComposer,
  StudioFloor,
  studioBackground,
  walkPhase,
  type FrameFamily,
  type Mount,
  type PartId,
  type Skin,
} from '../src/models';
import '../src/ui/fonts.css';

/**
 * Looks at models on their own, in the studio they were designed in, and
 * takes screenshots of them. Open /dev/viewer.html with any of:
 *   core= legs= head=      swift, kestrel or condor (kestrel if left out)
 *   back= left= right= shoulderl= shoulderr=
 *                          part ids from src/models/partForms.ts
 *   set=0|1|2              the reference page's Scout, Assault or Siege: all of it unless named above
 *   part=<id>              that part alone, turned as a close-up shows it
 *   pose=idle|aim|walk|fly phase= is where a walk is, in cycles, and fly hangs it in the air, without flames
 *   still=1                stops time: no sway, and a walk that stays put
 *   yaw= tilt= zoom=       turns the mech and the camera, in degrees
 *   select=<slots> offline=<slots> core, legs, head, back, left, right... with commas between, or all
 *   veil=<slots>           the same names: those parts have the Veil's finish
 *   flash=0..1             a white flash over the whole mech
 *   view=studio|field      field is the combat camera: 124 px tall in 480 x 270, shown at 2x
 * It sets document.body.dataset.ready once the first frame is drawn.
 */

const query = new URLSearchParams(location.search);
const text = (name: string): string | null => query.get(name) || null;
const number = (name: string, usual: number): number => {
  const value = Number(query.get(name));
  return query.has(name) && Number.isFinite(value) ? value : usual;
};
const radians = (name: string, usual: number): number => MathUtils.degToRad(number(name, usual));

const field = text('view') === 'field';
const still = text('still') === '1';
const FIELD_SIZE = { width: 480, height: 270 };
/** How tall a mech is drawn in the field view, in canvas pixels. */
const FIELD_MECH_PIXELS = 124;
/** Pixels to a model unit before the fit, only so that the frustum has a size. */
const FIELD_UNIT_PIXELS = 20;
/** The height the reference's camera looks at, and the height of the space it fits on screen. */
const LOOK_AT = 5.75;
const VISIBLE = 12.7;
const FOV = 24;

const set = query.has('set') ? number('set', 0) : null;
const familyOf = (name: string): FrameFamily => {
  const given = text(name);
  const found = FRAME_FAMILIES.find((family) => family === given);
  if (given && !found) console.error(`${name}=${given} is not a family`);
  return found ?? (set === null ? 'kestrel' : SET_FAMILIES[set]);
};

/** What each of the reference's set-ups wears, by tier: every part of its own tier. */
const SET_FAMILIES: readonly FrameFamily[] = ['swift', 'kestrel', 'condor'];

/** The query's names for the mounts. */
const MOUNT_NAMES = {
  back: 'back',
  left: 'leftGrip',
  right: 'rightGrip',
  shoulderl: 'leftShoulder',
  shoulderr: 'rightShoulder',
} as const satisfies Record<string, Mount>;

const renderer = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
setStudioTone(renderer);
document.body.append(renderer.domElement);
if (field) document.body.classList.add('field');

const scene = new Scene();
const background = studioBackground();
scene.background = background;
scene.environment = createSoftboxEnvironment(renderer);
scene.environmentIntensity = STUDIO_ENVIRONMENT_INTENSITY;
const lights = createStudioLights();
const floor = new StudioFloor(background);
const table = new Group();
scene.add(lights.group, floor.group, table);

const aspect = (): number =>
  field ? FIELD_SIZE.width / FIELD_SIZE.height : innerWidth / innerHeight;
const tilt = query.has('tilt') || field ? radians('tilt', 45) : 0.055;
const camera = field
  ? new OrthographicCamera(-1, 1, 1, -1, 0.5, 120)
  : new PerspectiveCamera(FOV, aspect(), 0.5, 120);

function placeCamera(centre: Vector3, distance: number): void {
  camera.position.set(
    0,
    centre.y + Math.sin(tilt) * distance,
    centre.z + Math.cos(tilt) * distance,
  );
  camera.lookAt(centre);
  camera.updateMatrixWorld();
}

/** The part asked for by `name`: the one given, or else the set's. */
function partFor(name: string, mount: Mount | null): PartId | null {
  const given = text(name);
  const found = PART_IDS.find((id) =>
    given === null
      ? set !== null && PART_FORMS[id].mount === mount && PART_FORMS[id].tier === set
      : id === given,
  );
  if (given && !found) console.error(`no part "${given}" (known: ${PART_IDS.join(', ')})`);
  return found ?? null;
}

/** Fits a part as the game does: its place on the mount, and the arm bent to suit it. */
function fit(rig: MechRig, id: PartId, mount: Mount): Part {
  const { model, fitted, carry } = PART_FORMS[id];
  const part = new Part(model);
  part.root.position.set(...fitted);
  rig.mounts[mount].add(part.root);
  if (carry) {
    const arm = rig.motion.arms[mount === 'leftGrip' ? 'left' : 'right'];
    arm.carry = rig.carryAngle(carry.reach);
    arm.droop = carry.droop;
    arm.roll = carry.roll;
  }
  return part;
}

/** A part alone, in the middle of the view, turned as its close-up is. */
function showAlone(id: PartId): Part {
  const { model, display } = PART_FORMS[id];
  const part = new Part(model);
  part.root.rotation.x = display.turn;
  part.root.position.sub(new Box3().setFromObject(part.root, true).getCenter(new Vector3()));
  const inner = new Group();
  inner.rotation.y = display.yaw;
  const stand = new Group();
  stand.rotation.set(display.tilt, 0, display.roll);
  stand.position.y = LOOK_AT;
  stand.add(inner.add(part.root));
  table.add(stand);
  return part;
}

async function main(): Promise<void> {
  await document.fonts.load('600 40px "Barlow Condensed"');
  const alone = partFor('part', null);
  // Alone, the part's own close-up pose turns it.
  table.rotation.y = radians('yaw', alone ? 0 : 29);
  let rig: MechRig | null = null;
  const parts: Part[] = [];
  const skins = new Map<string, Skin>();

  if (alone !== null) {
    const part = showAlone(alone);
    parts.push(part);
    skins.set('part', part.skin);
  } else {
    rig = new MechRig({ core: familyOf('core'), legs: familyOf('legs'), head: familyOf('head') });
    table.add(rig.root);
    for (const slot of BODY_SLOTS) skins.set(slot, rig.skins[slot]);
    for (const [name, mount] of Object.entries(MOUNT_NAMES)) {
      const id = partFor(name, mount);
      if (id === null) continue;
      const part = fit(rig, id, mount);
      parts.push(part);
      skins.set(name, part.skin);
    }
    const style = text('pose') ?? 'idle';
    if (style === 'aim') {
      rig.motion.arms.left.aim = 1;
      rig.motion.arms.right.aim = 1;
    } else if (style === 'walk') {
      rig.motion.walk.stride = rig.longestStride(0) * 0.85;
    } else if (style === 'fly') {
      rig.motion.flight.air = 1;
      rig.motion.flight.rise = 1.5;
    }
  }
  const chosen = (name: string, slot: string): boolean => {
    const slots = text(name)?.split(',') ?? [];
    return slots.includes(slot) || slots.includes('all');
  };
  for (const [slot, skin] of skins) {
    skin.selected = chosen('select', slot) ? 1 : 0;
    skin.offline = chosen('offline', slot) ? 1 : 0;
    skin.veil = chosen('veil', slot) ? 1 : 0;
    skin.flash = number('flash', 0);
  }

  const size = field ? FIELD_SIZE : { width: innerWidth, height: innerHeight };
  renderer.setPixelRatio(field ? 1 : Math.min(devicePixelRatio, 2));
  renderer.setSize(size.width, size.height, !field);
  const composer = new StudioComposer(renderer, scene, camera);
  composer.setSize(size.width, size.height, renderer.getPixelRatio());

  const zoom = number('zoom', 1);
  const centre = new Vector3(0, LOOK_AT, 0);
  const frame = (): void => {
    if (camera instanceof PerspectiveCamera) {
      const distance = VISIBLE / 2 / Math.tan(MathUtils.degToRad(FOV) / 2);
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
      placeCamera(centre, distance);
      return;
    }
    // Fit the mech's height to the pixels it has in the game, whatever its shape.
    const box = new Box3().setFromObject(rig?.root ?? table, true);
    box.getCenter(centre);
    placeCamera(centre, 40);
    const half = FIELD_SIZE.height / 2 / FIELD_UNIT_PIXELS;
    Object.assign(camera, {
      left: -half * aspect(),
      right: half * aspect(),
      top: half,
      bottom: -half,
      zoom: 1,
    });
    camera.updateProjectionMatrix();
    // The height it covers on screen, depth included, as the tilted camera sees it.
    const heights = [box.min.y, box.max.y].flatMap((y) =>
      [box.min.z, box.max.z].map((z) => new Vector3(0, y, z).project(camera).y),
    );
    const span = (Math.max(...heights) - Math.min(...heights)) * (FIELD_SIZE.height / 2);
    camera.zoom = (FIELD_MECH_PIXELS / span) * zoom;
    camera.updateProjectionMatrix();
  };

  let before = 0;
  const pose = (seconds: number): void => {
    for (const part of parts) animateParts(part, seconds, seconds - before, 1, { still });
    before = seconds;
    if (!rig) return;
    if (text('pose') === 'walk') {
      const given = query.has('phase');
      rig.motion.walk.phase = given
        ? number('phase', 0) * Math.PI * 2
        : walkPhase(seconds * 4, rig.motion.walk.stride);
    }
    rig.pose(seconds, still);
  };

  pose(0);
  table.updateMatrixWorld(true);
  frame();
  const draw = (seconds: number): void => {
    pose(seconds);
    composer.render(0);
  };
  draw(0);
  document.body.dataset.ready = '1';
  if (still) return;
  const start = performance.now();
  const loop = (): void => {
    draw((performance.now() - start) / 1000);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

void main();

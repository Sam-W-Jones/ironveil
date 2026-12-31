import { Studio } from '../src/bay/studio';
import { tuning } from '../src/config/tuning';
import { loadBuiltInContent } from '../src/data/content';
import { drawLaunch, QUIRKS, type Quirk } from '../src/launch/draw';
import { LaunchStage } from '../src/launch/launchStage';
import { hear } from './launchHear';
import { loadBuiltInLaunches } from '../src/launch/loadLaunches';
import { noMemory } from '../src/launch/memory';
import { schedule } from '../src/launch/schedule';
import { cuesOf } from '../src/launch/timeline';
import { SLOT_NAMES, type Build, type SlotName } from '../src/sim/build';
import { Picture } from '../src/stage/picture';
import { qualityFromQuery } from '../src/stage/quality';
import { wearOf } from '../src/stage/wear';

/**
 * The launch at any moment of it. ?ms= is when, or ?shot=pose&share=0.5 how
 * far into a shot; ?build= one of the starting builds, and ?rightArm=arc-blade
 * and so on for any slot; ?seed=, ?quirk=, ?still=1 and ?flashes=0. The page keeps
 * `window.launch.draw(ms)`, for scripts that want many pictures.
 */
const query = new URLSearchParams(location.search);
const picture = new Picture(document.body, qualityFromQuery(query.get('quality')) ?? 'high');
const fit = (): void => picture.fit({ left: 0, top: 0, width: innerWidth, height: innerHeight });
fit();
const studio = new Studio(picture);
if (query.get('flashes') === '0') tuning.launchLight.flash = 0;
const content = loadBuiltInContent();
const start = content.builds.get(query.get('build') ?? 'start');
if (!start) throw new Error('no such build');
const build: Build = { ...start.slots };
const isSlot = (name: string): name is SlotName => (SLOT_NAMES as readonly string[]).includes(name);
for (const [name, id] of query) if (isSlot(name)) Object.assign(build, { [name]: id || null });
const facts = { ending: 'first', place: null, enemy: null, exposure: 0 } as const;
const memory = noMemory();
const { plan } = drawLaunch(
  loadBuiltInLaunches(),
  facts,
  memory,
  tuning.launch,
  Number(query.get('seed') ?? 1),
);
const quirk = QUIRKS.find((name) => name === query.get('quirk')) ?? null;
const { slots, end } = schedule(plan.lines, tuning.launch);
const cues = cuesOf(end, tuning.launch);
const stage = new LaunchStage(
  wearOf(build, content),
  { ...plan, quirk: quirk as Quirk | null },
  cues,
);
const still = query.get('still') === '1';
let last = 0;
const draw = (ms: number): void => {
  const dt = Math.min(0.1, Math.max(0, (ms - last) / 1000));
  last = ms;
  stage.draw(studio, innerWidth, innerHeight, tuning, { ms, dt, still });
};
const shot = query.get('shot') as keyof typeof cues.shots | null;
const span = shot && cues.shots[shot];
draw(
  span
    ? span.from + (span.to - span.from) * Number(query.get('share') ?? 0.5)
    : Number(query.get('ms') ?? 0),
);
Object.assign(window, {
  launch: {
    ...{ cues, draw, tuning, cost: () => picture.cost(), canvas: picture.renderer.domElement },
    hear: (only: Parameters<typeof hear>[0]) =>
      hear(only, { plan: { ...plan, quirk }, cues, slots, tuning }),
  },
});
document.body.dataset.ready = '1';

import { Studio } from '../src/bay/studio';
import { tuning } from '../src/config/tuning';
import { LaunchStage } from '../src/launch/launchStage';
import { Picture } from '../src/stage/picture';
import { qualityFromQuery } from '../src/stage/quality';
import { wearOf } from '../src/stage/wear';
import { hear } from './launchHear';
import { planOf } from './launchPlan';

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
const { plan, cues, slots, build, content } = planOf(query);
const stage = new LaunchStage(wearOf(build, content), plan, cues);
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
    hear: (only: Parameters<typeof hear>[0]) => hear(only, { plan, cues, slots, tuning }),
  },
});
document.body.dataset.ready = '1';

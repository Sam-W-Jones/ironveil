import { Studio } from '../src/bay/studio';
import { tuning } from '../src/config/tuning';
import { LaunchStage } from '../src/launch/launchStage';
import { Words } from '../src/launch/words';
import { Picture } from '../src/stage/picture';
import { qualityFromQuery } from '../src/stage/quality';
import { wearOf } from '../src/stage/wear';
import { planOf } from './launchPlan';

/**
 * The launch's words over the picture, as the player has them. ?ms= is the moment of the picture,
 * ?line= which line (0 to 2) and ?age= how long it has been up; ?words.scale=1.33 for Large and
 * ?words.launchAcross=0 for the left (0.5 is the middle). ?skip=1 shows the reminder as well.
 */
const query = new URLSearchParams(location.search);
const picture = new Picture(document.body, qualityFromQuery(query.get('quality')) ?? 'high');
picture.fit({ left: 0, top: 0, width: innerWidth, height: innerHeight });
const studio = new Studio(picture);
const { plan, cues, slots, build, content } = planOf(query);
const stage = new LaunchStage(wearOf(build, content), plan, cues);
stage.draw(studio, innerWidth, innerHeight, tuning, {
  ms: Number(query.get('ms') ?? 0),
  dt: 0.016,
  still: true,
});
const words = new Words(document.body, query.get('skip') === '1', tuning.words);
const at = Number(query.get('line') ?? 0);
words.show(plan.lines, at);
const slot = slots[at];
if (slot) words.level(Number(query.get('age') ?? 1500), slot.to - slot.from);
document.body.dataset.ready = '1';

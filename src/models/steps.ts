/**
 * Building shapes takes up to a quarter of a second each, which nobody
 * minds behind a loading screen and everybody would see in a fight. So each
 * builder is written as a generator that stops every millisecond or so:
 * whoever needs the shape now runs it to its end, and the stage does a
 * little of it a frame.
 */
export type InSteps<T> = Generator<void, T, void>;

/** Does all of the work now. */
export function finish<T>(work: InSteps<T>): T {
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
}

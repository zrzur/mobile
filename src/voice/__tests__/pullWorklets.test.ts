import { nextCallPull, pullMinimises, pullOffset } from "../viewLogic";

/**
 * The call screen's drag down to minimise calls these from its gesture on
 * the UI thread: a plain JS function there stops the app ("Tried to
 * synchronously call a non-worklet function"). The worklets Babel plugin
 * marks a worklet with a hash; this keeps the "worklet" directive in place.
 */
describe("call pull maths runs on the UI thread", () => {
  it.each([
    ["pullOffset", pullOffset],
    ["pullMinimises", pullMinimises],
    ["nextCallPull", nextCallPull],
  ])("%s is a worklet", (_name, fn) => {
    expect((fn as unknown as { __workletHash?: number }).__workletHash).toBeDefined();
  });
});

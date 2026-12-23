/** Cancels the UI effect of a superseded completion without claiming to undo its I/O. */
export function createLatestOperationGate() {
  let revision = 0;
  return {
    begin() {
      const expected = ++revision;
      return () => revision === expected;
    },
    invalidate() {
      revision++;
    },
  };
}

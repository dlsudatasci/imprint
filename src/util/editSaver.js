/**
 * Saves edits once they have stopped for `delayMs`, since a drag makes many a second.
 * flush() saves a waiting edit at once, for when the page is left. cancel() drops it.
 */
export function createEditSaver(save, delayMs = 400) {
  let timer = null;

  const run = () => {
    timer = null;
    save();
  };

  return {
    schedule() {
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(run, delayMs);
    },
    flush() {
      if (timer === null) return;
      clearTimeout(timer);
      run();
    },
    cancel() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    },
    pending() {
      return timer !== null;
    },
  };
}

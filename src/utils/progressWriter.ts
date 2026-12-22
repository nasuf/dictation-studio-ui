// The server replaces the complete answer map and adds the duration on every write.
// Serialize snapshots, and share one write if an autosave and an exit target the same revision.
export function createProgressWriter() {
  let saved = 0;
  let last: { revision: number; task: Promise<void> } | undefined;
  let clock = { seconds: 0 };
  return {
    isDirty: (revision: number) => revision > saved,
    saving: () => !!last,
    resetClock: () => { clock = { seconds: 0 }; },
    save(revision: number, seconds: number, send: (duration: number) => Promise<unknown>) {
      if (revision <= saved) return Promise.resolve();
      if (last && revision <= last.revision) return last.task;
      const period = clock;
      const write = async () => {
        await send(Math.max(0, seconds - period.seconds));
        period.seconds = seconds;
        saved = revision;
      };
      const task = (last ? last.task.then(write, write) : write()).finally(() => {
        if (last?.task === task) last = undefined;
      });
      last = { revision, task };
      return task;
    },
  };
}

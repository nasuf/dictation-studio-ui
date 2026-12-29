// What happens after a typed answer that isn't fully right. Sentences play on unless the learner chose otherwise.
export const AFTER_MISTAKE = ["next", "stop", "listen"] as const;
export type AfterMistake = typeof AFTER_MISTAKE[number];

// Listening again before the text was a button on the page, kept on the device; stopping was a switch of its own
const LISTEN_KEY = "dictationSecondListen";
export const hadListenOn = () => localStorage.getItem(LISTEN_KEY) === "1";

export function afterMistake(config: { after_mistake?: string; stop_on_mistake?: boolean } | undefined, _listenOn: boolean): AfterMistake {
  void _listenOn;
  const chosen = AFTER_MISTAKE.find((option) => option === config?.after_mistake);
  // The old second-listen toggle is no longer the default for new settings. An explicit
  // after_mistake choice still wins, while an unset choice continues to the next sentence.
  return chosen ?? (config?.stop_on_mistake ? "stop" : "next");
}

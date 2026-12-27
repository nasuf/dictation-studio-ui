import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { keyCodeToDisplayName } from "@/utils/shortcutKeys";
import { around, beside, joined, outside, type Box } from "@/utils/spotlight";

export type GuideStep = 1 | 2 | 3 | 4;

const Key = ({ code }: { code: string }) => (
  <kbd className="mx-1 inline-block rounded-md border border-b-2 border-indigo-300 bg-indigo-50 px-2 py-0.5 font-sans text-sm font-semibold text-indigo-800 dark:border-indigo-500 dark:bg-indigo-950 dark:text-indigo-100">
    {keyCodeToDisplayName(code)}
  </kbd>
);

// One area stays lit, the rest goes dark, and a card beside it says what it is for. While the learner has to
// do something there the lit area can be used; otherwise a click in it does nothing (`locked`).
export default function DictationGuide({ id, target, locked, label, at, total, head, icon, text, keyCode, legend, next, back, skip }: {
  // Changes with every step
  id: string;
  target: () => Element[];
  locked: boolean;
  label: string;
  at: number;
  total: number;
  head: string;
  // What to look for, when it may not be on the page yet
  icon?: ReactNode;
  // The key stands at [key], where the sentence of each language needs it
  text: string;
  keyCode?: string;
  // What the colours of a checked sentence mean
  legend?: boolean;
  next?: { label: string; onClick: () => void };
  back?: () => void;
  skip?: { label: string; onClick: () => void };
}) {
  const { t } = useTranslation();
  const card = useRef<HTMLDivElement>(null);
  const targetRef = useRef(target);
  targetRef.current = target;
  const [area, setArea] = useState<Box>();
  const [place, setPlace] = useState<{ left: number; top: number }>();

  // The page moves under the guide: the list scrolls, the window changes, a button appears late
  useEffect(() => {
    let frame = 0;
    let last = "";
    const follow = () => {
      frame = requestAnimationFrame(follow);
      const box = joined(targetRef.current().map((element) => element.getBoundingClientRect()));
      if (!box) return;
      const found = around(box, { width: window.innerWidth, height: window.innerHeight });
      const key = Object.values(found).map(Math.round).join();
      if (key === last) return;
      last = key;
      setArea(found);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [id]);

  useLayoutEffect(() => {
    if (!area || !card.current) return;
    const { offsetWidth: width, offsetHeight: height } = card.current;
    setPlace(beside(area, { width, height }, { width: window.innerWidth, height: window.innerHeight }));
  }, [area, id, text]);

  if (!area) return null;
  const [before, after = ""] = text.split("[key]");
  const quiet = "text-sm text-slate-500 hover:text-slate-800 hover:underline dark:text-slate-300 dark:hover:text-white";
  return createPortal(
    <>
      <div aria-hidden className="fixed inset-0 z-[900] bg-slate-950/65" style={{ clipPath: outside(area) }} />
      {locked && <div aria-hidden className="fixed z-[900]" style={area} />}
      <div aria-hidden className="pointer-events-none fixed z-[901] rounded-lg ring-4 ring-indigo-400 transition-all duration-200 motion-reduce:transition-none" style={area} />
      <div ref={card} role="dialog" aria-live="polite" aria-label={label}
        className="fixed z-[902] w-80 rounded-2xl bg-white p-5 text-slate-900 shadow-2xl dark:bg-slate-800 dark:text-white"
        style={{ ...(place ?? { left: 0, top: 0 }), visibility: place ? "visible" : "hidden" }}>
        <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-300">{label} · {at}/{total}</p>
        <h2 className="mt-1 flex items-center gap-2 text-base font-semibold">
          {icon && <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-full border border-purple-200 bg-white text-xs text-purple-600 dark:border-purple-700 dark:bg-gray-900 dark:text-purple-300">{icon}</span>}
          {head}
        </h2>
        <p className="mt-1.5 text-sm leading-7 text-slate-600 dark:text-slate-200">
          {before}{keyCode && text.includes("[key]") && <Key code={keyCode} />}{after}
        </p>
        {legend && (
          <ul className="mt-2 flex flex-wrap gap-1.5 text-xs font-medium text-gray-800 dark:text-white">
            <li className="rounded bg-green-200 px-2 py-1 dark:bg-green-700">{t("guideRight")}</li>
            <li className="rounded bg-yellow-200 px-2 py-1 dark:bg-yellow-600">{t("guideNear")}</li>
            <li className="rounded bg-red-200 px-2 py-1 dark:bg-red-700">{t("guideMissing")}</li>
          </ul>
        )}
        <div aria-hidden className="mt-4 h-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-600">
          <div className="h-full rounded-full bg-indigo-500 transition-[width] motion-reduce:transition-none" style={{ width: `${(100 * at) / total}%` }} />
        </div>
        <div className="mt-3 flex items-center justify-between gap-3">
          {skip ? <button type="button" onClick={skip.onClick} className={quiet}>{skip.label}</button> : <span />}
          <span className="flex items-center gap-3">
            {back && <button type="button" onClick={back} className={quiet}>{t("guideBack")}</button>}
            {next && <button type="button" onClick={next.onClick} className="glass-btn glass-btn-accent !px-4 !py-1.5 !text-sm">{next.label}</button>}
          </span>
        </div>
      </div>
    </>,
    document.body
  );
}

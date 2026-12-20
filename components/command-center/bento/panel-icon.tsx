"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { DatasetKey } from "../engine-store";

/** Fallback line icons, 18px, currentColor; replaced by Part B's /theme/icons/<key>.svg when the set is present. */
const GLYPH: Record<DatasetKey, ReactNode> = {
  alerts: <path d="M9 3 15.5 14.5h-13zM9 7.5v3M9 12.5h.01" />,
  plan: (
    <>
      <circle cx="9" cy="9" r="6.5" />
      <path d="M9 2.5v3M9 9l3-2" />
    </>
  ),
  revenue: <path d="M3 14.5h12M5 12V8.5M9 12V5.5M13 12V3.5" />,
  today: (
    <>
      <rect x="3" y="3.5" width="12" height="11" rx="2" />
      <path d="m6.5 9.2 1.8 1.8 3.4-3.6" />
    </>
  ),
  pipeline: <path d="M3 4h12l-4.5 5.2V14l-3-1.5V9.2z" />,
  outreach: (
    <>
      <path d="M5 15V3.5h8V15M3 15h12" />
      <path d="M10.5 9.5h.01" />
    </>
  ),
  builds: <path d="M9 2.8 15 6 9 9.2 3 6zM3 9l6 3.2L15 9M3 12l6 3.2 6-3.2" />,
  health: <path d="M2.5 9.5h3l1.5-4 3 8 1.5-4h4" />,
  activity: <path d="M3 5h12M3 9h8M3 13h10" />,
};

let iconSet: Promise<boolean> | null = null;
/** Probes the Part B icon set once per page (one file stands for the set). */
function hasIconSet() {
  iconSet ??= new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = "/theme/icons/plan.svg";
  });
  return iconSet;
}

export function PanelIcon({ dataset }: { dataset: DatasetKey }) {
  const [art, setArt] = useState(false);
  useEffect(() => {
    let live = true;
    void hasIconSet().then((ok) => live && setArt(ok));
    return () => {
      live = false;
    };
  }, []);
  if (art) {
    const url = `url(/theme/icons/${dataset}.svg)`;
    return (
      <span
        aria-hidden
        className="panel-icon inline-block size-[18px] shrink-0 bg-current text-ink-dim"
        style={{
          maskImage: url,
          WebkitMaskImage: url,
          maskSize: "contain",
          maskRepeat: "no-repeat",
        }}
      />
    );
  }
  return (
    <svg
      aria-hidden
      viewBox="0 0 18 18"
      className="panel-icon size-[18px] shrink-0 text-ink-dim"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.4}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {GLYPH[dataset]}
    </svg>
  );
}

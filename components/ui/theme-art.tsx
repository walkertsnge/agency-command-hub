"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

/**
 * An optional theme image from public/theme (Part B assets). It stays out of the layout until it has
 * loaded, so a missing file costs nothing: the words around it carry the meaning.
 */
export function ThemeArt({ src, className }: { src: string; className?: string }) {
  const ref = useRef<HTMLImageElement>(null);
  const [ok, setOk] = useState(false);
  // The file may finish loading before hydration, when React is not yet listening for onLoad.
  useEffect(() => {
    const img = ref.current;
    if (img?.complete && img.naturalWidth > 0) setOk(true);
  }, []);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static decorative file, nothing to optimise
    <img ref={ref} src={src} alt="" aria-hidden onLoad={() => setOk(true)} onError={() => setOk(false)} className={cn(ok ? "block" : "hidden", className)} />
  );
}

"use client";

import { useEffect, useState } from "react";
import * as THREE from "three";

/**
 * Part B files in public/theme are all optional (A12): every one has a procedural or CSS fallback. A HEAD
 * request per file, once per page, says whether it is there, so nothing heavy is fetched for a missing file.
 */
const probes = new Map<string, Promise<boolean>>();
export function probeTheme(url: string) {
  let p = probes.get(url);
  if (!p) {
    p = fetch(url, { method: "HEAD" })
      .then((r) => r.ok)
      .catch(() => false);
    probes.set(url, p);
  }
  return p;
}

/** True once the file is known to exist. */
export function useThemeAsset(url: string) {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let live = true;
    void probeTheme(url).then((v) => live && setOk(v));
    return () => {
      live = false;
    };
  }, [url]);
  return ok;
}

/** Loads an optional texture; resolves null when the file is missing. */
export function loadThemeTexture(url: string) {
  return probeTheme(url).then(
    (ok) =>
      ok
        ? new Promise<THREE.Texture | null>((resolve) =>
            new THREE.TextureLoader().load(
              url,
              (t) => {
                t.colorSpace = THREE.SRGBColorSpace;
                resolve(t);
              },
              undefined,
              () => resolve(null),
            ),
          )
        : null,
  );
}

/** A matcap for perf tier low, when Part B's file exists (else the lit material stays). */
export function useMatcap(url: string) {
  const [tex, setTex] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    let live = true;
    let got: THREE.Texture | null = null;
    void loadThemeTexture(url).then((t) => {
      got = t;
      if (live) setTex(t);
      else t?.dispose();
    });
    return () => {
      live = false;
      got?.dispose();
    };
  }, [url]);
  return tex;
}

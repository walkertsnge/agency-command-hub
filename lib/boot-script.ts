/**
 * Inline script in the root layout. Runs before first paint and decides whether this load
 * plays the boot sequence: first load of the browser session and no reduced-motion preference.
 * Result: html[data-boot="play" | "skip"]. Kept tiny because it is inlined into every page.
 */
export const BOOT_DECIDER_SCRIPT = `try{var d=document.documentElement,r=matchMedia('(prefers-reduced-motion: reduce)').matches,b=sessionStorage.getItem('hub.booted');d.dataset.boot=(!r&&!b)?'play':'skip'}catch(e){}`;

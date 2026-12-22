"use client";

import { EASE } from "@/lib/motion";
import { motion } from "motion/react";

// Re-mounts on every navigation: panels slide 8px and fade. MotionConfig honours reduced motion.
export default function HubTemplate({ children }: { children: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, ease: EASE }}>
      {children}
    </motion.div>
  );
}

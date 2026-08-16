"use client";

import dynamic from "next/dynamic";

export const ConfettiCelebration = dynamic(
  () => import("./confetti-animation").then((m) => m.ConfettiAnimation),
  { ssr: false }
);

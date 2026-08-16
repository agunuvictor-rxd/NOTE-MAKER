"use client";

import { useState } from "react";
import Lottie from "lottie-react";
import confettiData from "./confetti.json";

const CELEBRATION_FLAG = "ns:celebrate";

export function ConfettiAnimation() {
  const [show, setShow] = useState(() => {
    try {
      if (window.sessionStorage.getItem(CELEBRATION_FLAG) === "1") {
        window.sessionStorage.removeItem(CELEBRATION_FLAG);
        return true;
      }
    } catch {
      return false;
    }
    return false;
  });

  if (!show) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-50">
      <Lottie
        animationData={confettiData}
        loop={false}
        autoplay
        onComplete={() => setShow(false)}
        rendererSettings={{ preserveAspectRatio: "xMidYMid slice" }}
        style={{ width: "100%", height: "100%" }}
      />
    </div>
  );
}

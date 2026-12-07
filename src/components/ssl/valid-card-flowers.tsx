"use client";

import {
  AnimatePresence,
  domAnimation,
  LazyMotion,
  m,
  useReducedMotion,
} from "framer-motion";

type FlowerKind = "daisy" | "blossom" | "forget-me-not" | "tulip";

interface Flower {
  left: number;
  top: number;
  x: number;
  y: number;
  size: number;
  rotation: number;
  kind: FlowerKind;
  color: string;
}

// Fixed positions keep the flowers stable as certificate counts update.
const FLOWERS: readonly Flower[] = [
  { left: 8, top: 0, x: -6, y: -13, size: 34, rotation: -22, kind: "blossom", color: "#ed8fb9" },
  { left: 24, top: 0, x: -3, y: -17, size: 28, rotation: 12, kind: "daisy", color: "#eccb8e" },
  { left: 40, top: 0, x: -2, y: -12, size: 38, rotation: 25, kind: "forget-me-not", color: "#b59add" },
  { left: 56, top: 0, x: 2, y: -18, size: 30, rotation: -15, kind: "tulip", color: "#e8a1b3" },
  { left: 72, top: 0, x: 4, y: -13, size: 36, rotation: 18, kind: "blossom", color: "#ecb3c9" },
  { left: 88, top: 0, x: 6, y: -16, size: 28, rotation: -28, kind: "daisy", color: "#c5a6de" },
  { left: 100, top: 10, x: 12, y: -6, size: 30, rotation: 38, kind: "tulip", color: "#e8a1b3" },
  { left: 100, top: 26, x: 16, y: -3, size: 28, rotation: 15, kind: "daisy", color: "#eccb8e" },
  { left: 100, top: 42, x: 12, y: -1, size: 34, rotation: -12, kind: "blossom", color: "#c5a6de" },
  { left: 100, top: 58, x: 17, y: 2, size: 26, rotation: 28, kind: "forget-me-not", color: "#ed8fb9" },
  { left: 100, top: 74, x: 13, y: 4, size: 32, rotation: 55, kind: "tulip", color: "#ecb3c9" },
  { left: 100, top: 90, x: 15, y: 6, size: 30, rotation: -20, kind: "daisy", color: "#eccb8e" },
  { left: 90, top: 100, x: 6, y: 13, size: 34, rotation: -18, kind: "blossom", color: "#c5a6de" },
  { left: 74, top: 100, x: 3, y: 17, size: 28, rotation: 24, kind: "daisy", color: "#eccb8e" },
  { left: 58, top: 100, x: 1, y: 13, size: 40, rotation: 18, kind: "blossom", color: "#ed8fb9" },
  { left: 42, top: 100, x: -2, y: 18, size: 30, rotation: -25, kind: "tulip", color: "#b59add" },
  { left: 26, top: 100, x: -4, y: 13, size: 34, rotation: 15, kind: "forget-me-not", color: "#ecb3c9" },
  { left: 10, top: 100, x: -6, y: 16, size: 28, rotation: -30, kind: "daisy", color: "#eccb8e" },
  { left: 0, top: 90, x: -13, y: 6, size: 30, rotation: 10, kind: "blossom", color: "#ecb3c9" },
  { left: 0, top: 74, x: -17, y: 3, size: 26, rotation: -16, kind: "daisy", color: "#c5a6de" },
  { left: 0, top: 58, x: -12, y: 1, size: 34, rotation: -45, kind: "tulip", color: "#eccb8e" },
  { left: 0, top: 42, x: -16, y: -2, size: 28, rotation: 22, kind: "forget-me-not", color: "#ed8fb9" },
  { left: 0, top: 26, x: -13, y: -4, size: 32, rotation: -20, kind: "blossom", color: "#b59add" },
  { left: 0, top: 10, x: -16, y: -6, size: 28, rotation: -35, kind: "tulip", color: "#e8a1b3" },
  { left: 16, top: 0, x: -4, y: -25, size: 30, rotation: 32, kind: "forget-me-not", color: "#c5a6de" },
  { left: 48, top: 0, x: 0, y: -28, size: 34, rotation: -18, kind: "daisy", color: "#eccb8e" },
  { left: 80, top: 0, x: 5, y: -24, size: 28, rotation: 25, kind: "tulip", color: "#ed8fb9" },
  { left: 100, top: 18, x: 25, y: -4, size: 30, rotation: -24, kind: "blossom", color: "#ecb3c9" },
  { left: 100, top: 50, x: 28, y: 0, size: 34, rotation: 20, kind: "daisy", color: "#b59add" },
  { left: 100, top: 82, x: 24, y: 5, size: 28, rotation: 42, kind: "forget-me-not", color: "#eccb8e" },
  { left: 84, top: 100, x: 4, y: 25, size: 30, rotation: -30, kind: "tulip", color: "#ed8fb9" },
  { left: 52, top: 100, x: 0, y: 28, size: 34, rotation: 12, kind: "daisy", color: "#c5a6de" },
  { left: 20, top: 100, x: -5, y: 24, size: 28, rotation: 35, kind: "blossom", color: "#eccb8e" },
  { left: 0, top: 82, x: -25, y: 4, size: 30, rotation: -22, kind: "forget-me-not", color: "#b59add" },
  { left: 0, top: 50, x: -28, y: 0, size: 34, rotation: -40, kind: "tulip", color: "#ecb3c9" },
  { left: 0, top: 18, x: -24, y: -5, size: 28, rotation: 18, kind: "daisy", color: "#eccb8e" },
];

function FlowerIllustration({ kind }: { kind: FlowerKind }) {
  if (kind === "tulip") {
    return (
      <svg viewBox="0 0 32 32" className="size-full" fill="none">
        <path d="M16 17v12m0-4c-5 0-7-3-7-6 4 0 7 2 7 6Z" stroke="#80a68d" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M7 6c3 0 5 2 6 4l3-6 3 6c1-2 3-4 6-4v7c0 6-4 9-9 9s-9-3-9-9Z" fill="currentColor" />
        <path d="M16 11v7" stroke="#fff8ed" strokeOpacity=".6" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    );
  }

  const petals = kind === "daisy" ? 8 : 5;
  const petalWidth = kind === "daisy" ? 3.2 : kind === "blossom" ? 5 : 4.3;

  return (
    <svg viewBox="0 0 32 32" className="size-full" fill="currentColor">
      {Array.from({ length: petals }, (_, index) => (
        <ellipse
          key={index}
          cx="16"
          cy="8.5"
          rx={petalWidth}
          ry={kind === "forget-me-not" ? 4.5 : 6}
          transform={`rotate(${(360 / petals) * index} 16 16)`}
        />
      ))}
      <circle cx="16" cy="16" r={kind === "daisy" ? 4 : 3.5} fill="#fff1b8" />
      <circle cx="15" cy="15" r="1.1" fill="#d5a255" fillOpacity=".6" />
    </svg>
  );
}

export function ValidCardFlowers({ active }: { active: boolean }) {
  const reduceMotion = useReducedMotion();

  return (
    <span
      aria-hidden="true"
      data-slot="valid-card-flowers"
      className="pointer-events-none absolute inset-0 z-30"
    >
      <LazyMotion features={domAnimation} strict>
        <AnimatePresence>
          {active && FLOWERS.map((flower, index) => (
            <m.span
              key={index}
              data-flower={flower.kind}
              className="absolute block -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_2px_3px_#7d365b26]"
              style={{
                left: `${flower.left}%`,
                top: `${flower.top}%`,
                width: Math.round(flower.size * 1.15),
                height: Math.round(flower.size * 1.15),
                color: flower.color,
              }}
              initial={reduceMotion ? false : {
                opacity: 0,
                scale: 0.3,
                x: -flower.x * 0.7,
                y: -flower.y * 0.7,
                rotate: flower.rotation - 35,
              }}
              animate={{
                opacity: 1,
                scale: 1,
                x: flower.x,
                y: flower.y,
                rotate: flower.rotation,
              }}
              exit={reduceMotion ? { opacity: 0 } : {
                opacity: 0,
                scale: 0.3,
                x: -flower.x * 0.7,
                y: -flower.y * 0.7,
                transition: { duration: 0.18, ease: "easeIn" },
              }}
              transition={reduceMotion ? { duration: 0 } : {
                type: "spring",
                stiffness: 260,
                damping: 18,
                mass: 0.65,
                delay: (index % 4) * 0.04,
              }}
            >
              <FlowerIllustration kind={flower.kind} />
            </m.span>
          ))}
        </AnimatePresence>
      </LazyMotion>
    </span>
  );
}

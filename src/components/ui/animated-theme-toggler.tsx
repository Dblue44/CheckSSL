"use client";

import { Moon, SunMedium } from "lucide-react";
import { useTheme } from "next-themes";
import { useRef } from "react";
import { flushSync } from "react-dom";
import { cn } from "@/lib/utils";

export function AnimatedThemeToggler({ className }: { className?: string }) {
  const { setTheme } = useTheme();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const isAnimating = useRef(false);

  const changeTheme = async () => {
    if (!buttonRef.current || isAnimating.current) return;

    const root = document.documentElement;
    const nextTheme = root.classList.contains("dark") ? "light" : "dark";
    const applyTheme = () => {
      root.classList.toggle("dark", nextTheme === "dark");
      setTheme(nextTheme);
    };

    if (
      typeof document.startViewTransition !== "function" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      applyTheme();
      return;
    }

    const { top, left, width, height } = buttonRef.current.getBoundingClientRect();
    const x = left + width / 2;
    const y = top + height / 2;
    const radius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    isAnimating.current = true;
    root.dataset.themeTransition = "";

    try {
      // Capture the new theme synchronously, then reveal it from the button.
      const transition = document.startViewTransition(() => flushSync(applyTheme));
      await transition.ready;

      await root.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${radius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 700,
          easing: "ease-in-out",
          pseudoElement: "::view-transition-new(root)",
        }
      ).finished;

      await transition.finished;
    } catch {
      // A skipped transition must still leave the requested theme applied.
      applyTheme();
    } finally {
      delete root.dataset.themeTransition;
      isAnimating.current = false;
    }
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={changeTheme}
      aria-label="Сменить тему"
      title="Сменить тему"
      className={cn(
        "inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-primary shadow-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        className
      )}
    >
      <SunMedium aria-hidden="true" className="size-5 dark:hidden" />
      <Moon aria-hidden="true" className="hidden size-5 dark:block" />
    </button>
  );
}

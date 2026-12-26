"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { FiMoon, FiSun } from "react-icons/fi";

export default function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <button
        disabled
        aria-label="Loading theme"
        className="grid size-9 place-items-center rounded-xl border border-line bg-surface text-muted"
      >
        <span className="size-4 animate-pulse rounded-full bg-line" />
      </button>
    );
  }

  const isDark = resolvedTheme === "dark";

  return (
    <button
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      title={isDark ? "Switch to light theme" : "Switch to dark theme"}
      className="group relative grid size-9 place-items-center overflow-hidden rounded-xl border border-line bg-surface text-muted transition-all duration-200 hover:border-accent hover:bg-accent/10 hover:text-accent active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <span
        key={isDark ? "sun" : "moon"}
        className="animate-in spin-in-90 fade-in duration-300"
      >
        {isDark ? <FiSun size={17} /> : <FiMoon size={17} />}
      </span>
    </button>
  );
}

"use client";

import React, { useSyncExternalStore } from "react";
import { Moon, Sun, Eye } from "lucide-react";

type Theme = "dark" | "light" | "contrast";

function getTheme(): Theme {
  if (typeof window === "undefined") return "dark";
  const saved = localStorage.getItem("english-lab-theme");
  return saved === "light" || saved === "contrast" ? saved : "dark";
}

function applyTheme(t: Theme) {
    document.documentElement.setAttribute("data-theme", t);
    document.documentElement.classList.remove("dark", "light", "contrast");
    document.documentElement.classList.add(t === "contrast" ? "dark" : t);
}

function subscribe(callback: () => void) {
  const update = () => { applyTheme(getTheme()); callback(); };
  window.addEventListener("storage", update);
  window.addEventListener("english-lab-theme-changed", update);
  return () => {
    window.removeEventListener("storage", update);
    window.removeEventListener("english-lab-theme-changed", update);
  };
}

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, getTheme, () => "dark" as const);

  const toggleTheme = () => {
    const cycle: Record<"dark" | "light" | "contrast", "dark" | "light" | "contrast"> = {
      dark: "light",
      light: "contrast",
      contrast: "dark",
    };
    const nextTheme = cycle[theme] || "dark";
    localStorage.setItem("english-lab-theme", nextTheme);
    applyTheme(nextTheme);
    window.dispatchEvent(new Event("english-lab-theme-changed"));
  };

  return (
    <button
      onClick={toggleTheme}
      type="button"
      className="w-8 h-8 rounded-xl bg-[#121218] border border-white/10 hover:border-amber-400/40 text-amber-400 hover:text-amber-300 transition-all flex items-center justify-center cursor-pointer shadow-sm shrink-0 active:scale-90"
      title={`Tema atual: ${theme === "dark" ? "Escuro" : theme === "light" ? "Claro" : "Alto Contraste"} (Clique para alternar)`}
    >
      {theme === "dark" ? (
        <Sun className="w-4 h-4 text-amber-400" />
      ) : theme === "light" ? (
        <Moon className="w-4 h-4 text-indigo-400" />
      ) : (
        <Eye className="w-4 h-4 text-emerald-400" />
      )}
    </button>
  );
}

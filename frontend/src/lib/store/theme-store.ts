import { create } from "zustand";

type Theme = "light" | "dark" | "system";

interface ThemeState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  initTheme: () => void;
}

function applyTheme(theme: Theme) {
  if (typeof window === "undefined") return;

  const root = document.documentElement;
  let resolved: "light" | "dark";

  if (theme === "system") {
    resolved = window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  } else {
    resolved = theme;
  }

  root.setAttribute("data-theme", resolved);
}

export const useThemeStore = create<ThemeState>((set) => ({
  theme: "dark",

  setTheme: (theme: Theme) => {
    if (typeof window !== "undefined") {
      localStorage.setItem("agentraxis-theme", theme);
    }
    applyTheme(theme);
    set({ theme });
  },

  initTheme: () => {
    if (typeof window === "undefined") return;

    const stored = localStorage.getItem("agentraxis-theme") as Theme | null;
    const theme: Theme = stored ?? "system";

    applyTheme(theme);
    set({ theme });

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    mediaQuery.addEventListener("change", () => {
      const current = useThemeStore.getState().theme;
      if (current === "system") {
        applyTheme("system");
      }
    });
  },
}));


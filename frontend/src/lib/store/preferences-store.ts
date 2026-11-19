import { create } from 'zustand';
import type { PresetId, RunMode } from '@/lib/types';

type PlaybackSpeed = 1 | 2;

interface PreferencesState {
  /** Posture preselected when launching a run. */
  defaultPreset: PresetId;
  /** Run mode for guided scenarios. */
  defaultRunMode: RunMode;
  /** Wall-clock pacing multiplier for the live timeline. */
  playbackSpeed: PlaybackSpeed;
  setDefaultPreset: (preset: PresetId) => void;
  setDefaultRunMode: (mode: RunMode) => void;
  setPlaybackSpeed: (speed: PlaybackSpeed) => void;
  init: () => void;
}

const STORAGE_KEY = 'agentraxis-preferences';

function persist(state: { defaultPreset: PresetId; defaultRunMode: RunMode; playbackSpeed: PlaybackSpeed }) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export const usePreferencesStore = create<PreferencesState>((set, get) => ({
  defaultPreset: 'hardened',
  defaultRunMode: 'protected',
  playbackSpeed: 1,

  setDefaultPreset: (defaultPreset) => {
    set({ defaultPreset });
    persist({ defaultPreset, defaultRunMode: get().defaultRunMode, playbackSpeed: get().playbackSpeed });
  },

  setDefaultRunMode: (defaultRunMode) => {
    set({ defaultRunMode });
    persist({ defaultPreset: get().defaultPreset, defaultRunMode, playbackSpeed: get().playbackSpeed });
  },

  setPlaybackSpeed: (playbackSpeed) => {
    set({ playbackSpeed });
    persist({ defaultPreset: get().defaultPreset, defaultRunMode: get().defaultRunMode, playbackSpeed });
  },

  init: () => {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        set({
          defaultPreset: parsed.defaultPreset ?? 'hardened',
          defaultRunMode: parsed.defaultRunMode ?? 'protected',
          playbackSpeed: parsed.playbackSpeed ?? 1,
        });
      }
    } catch {
      // ignore malformed local storage
    }
  },
}));

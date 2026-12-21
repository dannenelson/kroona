// Öppnar profilpanelen (brief 135). Panelen ritas en gång, ovanför alla skärmar
// (components/profile/ProfilePanel.tsx). Läget ligger utanför React, så att
// även ark som ritas ovanför panelen (t.ex. Gör profilen publik) kan öppna den.
import { useSyncExternalStore } from 'react';
import type { HostInstance } from 'react-native';
import type { PanelPageName } from '../components/profile/panelContext';

export type ProfilePanelRequest = {
  id: number;
  /** Sidor ovanpå Profil när panelen öppnas, t.ex. Inställningar › Profil (brief 142). Tillbakapilen går genom dem. */
  pages: PanelPageName[];
  /** Elementet som öppnade panelen; får skärmläsarens fokus när den stängs. */
  opener: HostInstance | null;
};

let current: ProfilePanelRequest | null = null;
let nextId = 1;
const listeners = new Set<() => void>();

function set(next: ProfilePanelRequest | null) {
  current = next;
  listeners.forEach((l) => l());
}

/** Inställningar › Profil (brief 142): Redigera profil och Ändra i Inställningar. */
export const PROFILE_SETTINGS_PATH: PanelPageName[] = ['settings', 'profileSettings'];

export function openProfilePanel({ pages = [], opener = null }: { pages?: PanelPageName[]; opener?: HostInstance | null } = {}) {
  if (!current) set({ id: nextId++, pages, opener });
}

/** Tar bort panelen direkt. Anropas av panelen när stängningen har spelats klart. */
export function removeProfilePanel() {
  set(null);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function useProfilePanelRequest(): ProfilePanelRequest | null {
  return useSyncExternalStore(subscribe, () => current);
}

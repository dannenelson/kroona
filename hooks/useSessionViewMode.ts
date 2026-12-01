// Vyvalet masonry / en kolumn (brief 59, delat i brief 77): hålls under
// sessionen (inte lagrat) och delas mellan Följer och produktlistorna, så att
// samma val gäller överallt och överlever att en skärm monteras om.
import { useEffect, useState } from 'react';
import type { IconName } from '../components/Icon';

export type ViewMode = 'masonry' | 'single';

export const VIEW_MODES: { value: ViewMode; icon: IconName; label: string }[] = [
  { value: 'masonry', icon: 'masonry', label: 'Masonry' },
  { value: 'single', icon: 'one-column-grid', label: 'En kolumn' },
];

let sessionViewMode: ViewMode = 'masonry';
const listeners = new Set<(mode: ViewMode) => void>();

export function useSessionViewMode(): [ViewMode, (mode: ViewMode) => void] {
  const [mode, setMode] = useState<ViewMode>(sessionViewMode);
  useEffect(() => {
    listeners.add(setMode);
    setMode(sessionViewMode);
    return () => {
      listeners.delete(setMode);
    };
  }, []);
  const set = (next: ViewMode) => {
    sessionViewMode = next;
    listeners.forEach((l) => l(next));
  };
  return [mode, set];
}

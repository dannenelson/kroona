// Navigeringen inne i profilpanelen (brief 135).
import { createContext, useContext } from 'react';

export type PanelPageName =
  | 'home'
  | 'settings'
  | 'notifications'
  | 'profileSettings'
  | 'bio'
  | 'social'
  | 'appearance'
  | 'account'
  | 'name'
  | 'handle'
  | 'publicProfile'
  | 'followRequests'
  | 'followers'
  | 'blocked'
  | 'deleteAccount'
  | 'help';

export type PanelApi = {
  /** Öppnar en undersida från höger inne i panelen. */
  push: (page: PanelPageName) => void;
  /** Ett steg tillbaka; på första sidan stängs panelen. */
  pop: () => void;
  /** Stänger hela panelen. */
  close: () => void;
  /** Stänger panelen och går sedan vidare ut i appen. */
  leave: (then: () => void) => void;
};

export const PanelContext = createContext<PanelApi | null>(null);

/** Är sidan överst, och är den panelens första sida (kryss i stället för tillbakapil)? */
export const PanelPageContext = createContext({ active: true, root: true });

export function usePanel(): PanelApi {
  const api = useContext(PanelContext);
  if (!api) throw new Error('usePanel används utanför ProfilePanel');
  return api;
}

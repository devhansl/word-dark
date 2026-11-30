/** App-weiter Zustand für Ribbon-Bereiche: Meldungen, ausgewähltes Bild, Navigationsbereich. */
import { createContext, useCallback, useContext } from 'react';
import { useSuperDocHost } from 'superdoc/ui/react';
import type { Engine } from '../engine/engine';

/** Ausgewähltes Bild: Darstellungs-ID (stabil) und zuletzt bekannte API-ID. */
export interface SelectedImage { imageId: string; domId: string; }

export interface AppCtx {
  notify: (text: string, error?: boolean) => void;
  image: SelectedImage | null;
  setImage: (i: SelectedImage | null) => void;
  navOpen: boolean;
  setNavOpen: (v: boolean) => void;
  insertImage: () => void;
  spellcheck: boolean;
  setSpellcheck: (on: boolean) => void;
  thesaurusOpen: boolean;
  setThesaurusOpen: (v: boolean) => void;
  commentsOpen: boolean;
  setCommentsOpen: (v: boolean) => void;
  rulers: boolean;
  setRulers: (v: boolean) => void;
  setFocusMode: (v: boolean) => void;
  readMode: boolean;
  setReadMode: (v: boolean) => void;
  compareDocs: () => void;
}

export const AppContext = createContext<AppCtx>(null as unknown as AppCtx);
export const useApp = () => useContext(AppContext);

/** Führt eine Dokumentoperation aus und meldet Fehler verständlich. */
export function useOp() {
  const host = useSuperDocHost() as unknown as Engine | null;
  const { notify } = useApp();
  return useCallback(async (fn: (e: Engine) => Promise<unknown> | unknown, done?: string) => {
    if (!host) return;
    try {
      await fn(host);
      if (done) notify(done);
    } catch (err) {
      console.warn(err);
      notify(`Nicht möglich: ${(err as Error).message}`, true);
    }
  }, [host, notify]);
}

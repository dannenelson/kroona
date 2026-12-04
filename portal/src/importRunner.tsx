// Inläsning från webbläsaren (brief 102): samma stegloop som
// scripts/feed-import.ts (start → scan → select → load → finish → images),
// med den inloggade adminens JWT. Stängs fliken står körningen kvar i sin fas
// och kan fortsättas från "En inläsning".
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { importStep } from './api';

export type RunnerState = { runId?: string; phase: string; cursor: number; error?: string; running: boolean; done: boolean };

type Runner = {
  states: Record<string, RunnerState>;
  /** Startar en ny körning (utan runId) eller fortsätter en befintlig. */
  run: (source: string, runId?: string) => Promise<void>;
};

const Ctx = createContext<Runner | null>(null);
const EMPTY: RunnerState = { phase: 'start', cursor: 0, running: false, done: false };

export function ImportRunnerProvider({ children }: { children: ReactNode }) {
  const [states, setStates] = useState<Record<string, RunnerState>>({});
  const active = useRef(new Set<string>());
  const qc = useQueryClient();

  const set = useCallback((source: string, patch: Partial<RunnerState>) => {
    setStates((s) => ({ ...s, [source]: { ...EMPTY, ...s[source], ...patch } }));
  }, []);

  const run = useCallback(
    async (source: string, runId?: string) => {
      if (active.current.has(source)) return; // bara en körning per källa
      active.current.add(source);
      set(source, { runId, running: true, done: false, error: undefined, phase: runId ? 'continue' : 'start', cursor: 0 });
      let id = runId;
      try {
        let state = await importStep(source, id);
        id = state.run_id;
        set(source, { runId: id, phase: state.phase, cursor: state.cursor });
        qc.invalidateQueries({ queryKey: ['sources'] });
        qc.invalidateQueries({ queryKey: ['runs'] });
        while (!state.done) {
          // Tillfälliga fel försöks igen två gånger; steget fortsätter där det slutade.
          for (let attempt = 1; ; attempt++) {
            try {
              state = await importStep(source, id);
              break;
            } catch (e) {
              if (attempt >= 3) throw e;
            }
          }
          set(source, { phase: state.phase, cursor: state.cursor });
        }
        set(source, { running: false, done: true, phase: 'done' });
      } catch (e) {
        set(source, { running: false, error: e instanceof Error ? e.message : 'Okänt fel', runId: id });
      } finally {
        active.current.delete(source);
        qc.invalidateQueries();
      }
    },
    [qc, set],
  );

  return <Ctx.Provider value={{ states, run }}>{children}</Ctx.Provider>;
}

export function useImportRunner() {
  const r = useContext(Ctx);
  if (!r) throw new Error('ImportRunnerProvider saknas');
  return r;
}

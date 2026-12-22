import { useEffect } from 'preact/hooks';
import { persist } from '../db';
import { load, setState, useStore } from '../store';
import { Ask } from './ask';
import { trackViewport } from './device';
import { Finish } from './finish';
import { Home } from './home';
import { ExerciseEditor, Exercises, TemplateEditor, Templates } from './manage';
import { Settings } from './settings';
import { WorkoutScreen } from './workout';

export function App() {
  const s = useStore();
  useEffect(() => {
    trackViewport();
    load().catch((e: unknown) => setState({ ready: true, problem: `This phone wouldn't open the app's storage: ${e instanceof Error ? e.message : String(e)}` }));
    void persist();
  }, []);
  // Each screen starts at its top.
  useEffect(() => void document.querySelector('.page')?.scrollTo(0, 0), [s.screen]);
  if (!s.ready) return null;
  const sc = s.screen;
  return (
    <>
      {s.problem && (
        <button type="button" class="err" style="margin:6px 8px;text-align:left" onClick={() => setState({ problem: undefined })}>
          {s.problem} <u>OK</u>
        </button>
      )}
      {sc.name === 'workout' ? <WorkoutScreen />
        : sc.name === 'finish' ? <Finish />
        : sc.name === 'templates' ? <Templates />
        : sc.name === 'template' ? <TemplateEditor tid={sc.id} />
        : sc.name === 'exercises' ? <Exercises />
        : sc.name === 'exercise' ? <ExerciseEditor xid={sc.id} />
        : sc.name === 'settings' ? <Settings />
        : <Home />}
      <Ask />
    </>
  );
}

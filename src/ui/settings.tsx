// Settings: Obsidian, rest, sound, backups, importing V1, and installing.
import { useEffect, useState } from 'preact/hooks';
import { readBackup, type ReadResult } from '../core/backup';
import { fromV1, type V1Report } from '../core/importV1';
import type { Data } from '../core/types';
import { merge, restore, setSettings, useStore } from '../store';
import { persist } from '../db';
import { backUp, Page } from './common';
import { beep, installed, unlockSound } from './device';
import { clk, day, plural } from './format';
import { Stepper } from './num';

type Pending = { kind: 'v1'; data: Data; report: V1Report } | { kind: 'v2'; data: Data; exported: number };

export function Settings() {
  const s = useStore();
  const st = s.data.settings;
  const [sound, setSound] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [pending, setPending] = useState<Pending | null>(null);
  const [kept, setKept] = useState<boolean | undefined>(undefined);
  useEffect(() => void persist().then(setKept), []);

  const read = async (f: File | undefined) => {
    setErr('');
    setMsg('');
    if (!f) return;
    const r: ReadResult = readBackup(await f.text());
    if (r.kind === 'error') return setErr(r.error);
    if (r.kind === 'v1') {
      const { data, report } = fromV1(r.backup, s.data);
      setPending({ kind: 'v1', data, report });
    } else setPending({ kind: 'v2', data: r.backup.data, exported: r.backup.exportedAt });
  };
  const apply = async () => {
    if (!pending) return;
    try {
      if (pending.kind === 'v1') {
        await merge(pending.data);
        setMsg(`Brought in ${plural(pending.report.exercises, 'exercise')}, ${plural(pending.report.templates, 'template')} and ${plural(pending.report.workouts, 'workout')}.`);
      } else {
        await restore(pending.data);
        setMsg('Backup restored.');
      }
    } catch (e) {
      setErr(`Nothing was changed: ${e instanceof Error ? e.message : String(e)}`);
    }
    setPending(null);
  };

  return (
    <Page title="Settings" back={{ name: 'home' }}>
      {err && <div class="err">{err}</div>}
      {msg && <div class="unit ok-msg"><div class="pad"><p>{msg}</p></div></div>}
      {pending && (
        <div class="unit gold">
          <div class="pad">
            {pending.kind === 'v1' ? (
              <>
                <p><b>A Workout Pacer V1 backup.</b></p>
                <p>{plural(pending.report.exercises, 'exercise')}, {plural(pending.report.templates, 'template')}{pending.report.rotation ? ', the rotation' : ''}, and {plural(pending.report.workouts, 'finished workout')} ({plural(pending.report.sets, 'set')}) for “last time”.</p>
                {pending.report.notes.map((n) => <p key={n}>{n}</p>)}
                <p>What's already in V2 stays. Importing again replaces, never duplicates. V1 isn't changed.</p>
              </>
            ) : (
              <>
                <p><b>Restore this backup{pending.exported ? ` from ${day(pending.exported)}` : ''}?</b></p>
                <p>It replaces everything in the app now: {plural(pending.data.exercises.length, 'exercise')}, {plural(pending.data.templates.length, 'template')}, {plural(pending.data.workouts.length, 'workout')}.</p>
              </>
            )}
            <div class="tg" style="justify-content:flex-start;margin-top:6px">
              <button type="button" class="btn solid" onClick={() => void apply()}>{pending.kind === 'v1' ? 'Bring it in' : 'Replace'}</button>
              <button type="button" class="btn" onClick={() => setPending(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
      <h2>Backups</h2>
      <div class="unit">
        <div class="pad">
          <p>Your workouts live only in this phone's browser. {st.lastBackupAt ? `Last backup: ${day(st.lastBackupAt)}.` : 'No backup yet.'}</p>
          <p class="sm">{kept === true ? 'This phone has agreed to keep the app’s data.' : kept === false ? 'This phone may clear the app’s data if space runs low, so back up often. Installing to the home screen helps.' : ''}</p>
          <div class="tg" style="justify-content:flex-start;margin-top:4px">
            <button type="button" class="btn solid" onClick={() => void backUp().then((r) => r !== 'cancelled' && setMsg(r === 'shared' ? 'Backup shared.' : 'Backup saved to Downloads.'))}>Back up now</button>
            <label class="btn" style="display:inline-grid;place-content:center">
              Restore or import V1
              <input type="file" accept="application/json,.json" style="display:none" onChange={(e) => { void read(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} />
            </label>
          </div>
        </div>
      </div>
      <h2>Obsidian</h2>
      <div class="unit">
        <div class="field"><span class="full">Vault</span><input class="full" type="text" value={st.vault} onChange={(e) => setSettings({ vault: e.currentTarget.value.trim() || 'Main' })} /></div>
        <div class="field"><span class="full">Folder</span><input class="full" type="text" value={st.folder} onChange={(e) => setSettings({ folder: e.currentTarget.value.trim() })} /></div>
      </div>
      <h2>Workouts</h2>
      <div class="unit">
        <div class="field"><span>Rest for new exercises</span><Stepper value={st.restSec} step={15} max={600} label="rest" show={(n) => clk(n)} onChange={(n) => setSettings({ restSec: n })} /></div>
        <div class="field">
          <span>Beep when rest ends</span>
          <span class="tg"><button type="button" aria-pressed={st.sound} onClick={() => setSettings({ sound: !st.sound })}>{st.sound ? 'On' : 'Off'}</button></span>
          <span class="full sm">Plays over your music. The silent switch mutes it, so the screen also flashes.</span>
          <span class="full"><button type="button" class="lk" onClick={() => { unlockSound(); setTimeout(() => void beep('end').then((ok) => setSound(ok ? 'It played. Did you hear it?' : 'This phone wouldn’t play it.')), 150); }}>Test the beep</button> <span class="sm">{sound}</span></span>
        </div>
      </div>
      {!installed() && (
        <>
          <h2>Install</h2>
          <div class="unit"><div class="pad">
            <p>In Safari, tap Share, then Add to Home Screen. Open it from there: it then works offline, full screen, and keeps its data better.</p>
          </div></div>
        </>
      )}
      <p class="sm" style="margin:10px 8px">Workout Pacer V2 · {__VERSION__}</p>
    </Page>
  );
}

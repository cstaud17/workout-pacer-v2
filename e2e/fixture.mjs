// An invented V1 backup with a 14-exercise template and one finished session, for end-to-end checks.
// Nothing here comes from the owner's data.
const day = 864e5;
export function fixture(now = Date.now()) {
  const ex = (id, name, trackingType, o = {}) => ({ id, name, muscleGroups: [], trackingType, cues: '', alternativeIds: [], defaultRestSec: 60, archived: false, ...o });
  const exercises = [
    ex('bike', 'Bike', 'time', { warmup: true, defaultRestSec: 0, cues: 'Easy spin.' }),
    ex('band', 'Band walk', 'reps', { warmup: true, defaultRestSec: 0 }),
    ex('sq', 'Back squat', 'weight_reps', { defaultRestSec: 120, cues: 'Brace, then sit between the heels.' }),
    ex('row', 'One-arm row', 'weight_reps', { cues: 'Pull the elbow to the hip.' }),
    ex('ip', 'Incline press', 'weight_reps', { defaultRestSec: 90, cues: 'Elbows at 45 degrees. Shoulder blades back and down.' }),
    ex('fp', 'Face pull', 'weight_reps', { cues: 'Pull to the forehead.' }),
    ex('pl', 'Plank', 'time', { defaultRestSec: 45, cues: 'Elbows under shoulders, ribs down.' }),
    ex('sc', 'Suitcase carry', 'distance_time', { cues: 'Stand tall. Don’t lean away from the weight.' }),
    ex('cr', 'Calf raise', 'weight_reps', { defaultRestSec: 45 }),
    ex('hc', 'Hammer curl', 'weight_reps', { alternativeIds: ['cc'], cues: 'No swinging.' }),
    ex('cc', 'Cable curl', 'weight_reps'),
    ex('pp', 'Pallof press', 'weight_reps', { defaultRestSec: 45, cues: 'Hold one second at full reach.' }),
    ex('rdl', 'Romanian deadlift', 'weight_reps', { defaultRestSec: 120 }),
    ex('lp', 'Lat pulldown', 'weight_reps', { defaultRestSec: 90 }),
    ex('db', 'Dead bug', 'reps', { defaultRestSec: 45 }),
  ];
  const it = (id, exerciseId, sets, o = {}) => ({ id, exerciseId, sets, restSec: 60, priority: 'core', ...o });
  const items = [
    it('i0', 'bike', 1, { warmup: true, restSec: 0 }), it('i1', 'band', 1, { warmup: true, restSec: 0, perSide: true }),
    it('i2', 'sq', 3, { restSec: 120 }), it('i3', 'row', 3, { perSide: true }), it('i4', 'ip', 3, { restSec: 90, workSec: 40 }),
    it('i5', 'fp', 3), it('i6', 'pl', 3, { restSec: 45 }), it('i7', 'sc', 2, { perSide: true }), it('i8', 'cr', 2, { restSec: 45, workSec: 30, autoStart: true }),
    it('i9', 'hc', 2), it('i10', 'pp', 2, { perSide: true, restSec: 45 }), it('i11', 'rdl', 3, { restSec: 120 }), it('i12', 'lp', 3, { restSec: 90 }), it('i13', 'db', 2, { restSec: 45, perSide: true }),
  ];
  const t0 = now - 3 * day;
  let k = 0;
  const logs = [];
  const log = (exerciseId, itemId, sets, o = {}) => sets.forEach((v, i) => logs.push({ id: `l${k++}`, sessionId: 's1', exerciseId, itemId, setIndex: i, type: o.warmup ? 'warmup' : 'working', completedAt: t0 + k * 60e3, weightUnit: 'lb', ...v, ...(i === sets.length - 1 && o.next ? { nextTime: o.next } : {}) }));
  log('bike', 'i0', [{ durationSec: 300 }], { warmup: true });
  log('band', 'i1', [{ reps: 15 }], { warmup: true });
  log('sq', 'i2', [{ weight: 185, reps: 5 }, { weight: 185, reps: 5 }, { weight: 185, reps: 4 }]);
  log('row', 'i3', [{ weight: 55, reps: 10 }, { weight: 55, reps: 10 }, { weight: 55, reps: 9 }]);
  log('ip', 'i4', [{ weight: 45, reps: 10 }, { weight: 45, reps: 10 }, { weight: 45, reps: 8 }], { next: 'up' });
  log('fp', 'i5', [{ weight: 35, reps: 15 }, { weight: 35, reps: 15 }, { weight: 35, reps: 15 }]);
  log('pl', 'i6', [{ durationSec: 45 }, { durationSec: 45 }, { durationSec: 40 }]);
  log('sc', 'i7', [{ weight: 50, distance: 36.576, durationSec: 40 }, { weight: 50, distance: 36.576, durationSec: 42 }], { next: 'up' });
  log('cr', 'i8', [{ weight: 90, reps: 12 }, { weight: 90, reps: 12 }]);
  log('hc', 'i9', [{ weight: 25, reps: 12 }, { weight: 25, reps: 10 }], { next: 'down' });
  log('pp', 'i10', [{ weight: 20, reps: 10 }, { weight: 20, reps: 10 }]);
  log('rdl', 'i11', [{ weight: 135, reps: 8 }, { weight: 135, reps: 8 }, { weight: 135, reps: 8 }]);
  log('lp', 'i12', [{ weight: 100, reps: 10 }, { weight: 100, reps: 10 }, { weight: 100, reps: 9 }]);
  log('db', 'i13', [{ reps: 10 }, { reps: 10 }]);
  return {
    app: 'workout-pacer', format: 1, exportedAt: now,
    data: {
      exercises,
      splits: [{ id: 'sp', name: 'Full body', templateIds: ['tb', 'tc'], nextIndex: 0, active: true, archived: false }],
      templates: [
        { id: 'tb', name: 'Session B', archived: false, items },
        { id: 'tc', name: 'Session C', archived: false, items: items.slice(0, 13).map((i) => ({ ...i, id: `c${i.id}` })) },
      ],
      sessions: [{ id: 's1', templateId: 'tb', title: 'Session B', startedAt: t0, endedAt: t0 + 3600e3, plannedItems: items, status: 'completed' }],
      setLogs: logs,
      settings: [{ id: 'settings', units: 'lb', weightStep: 5, timersEnabled: true, sound: true, vibrate: true, defaultRestSec: 60, defaultWorkSec: 45 }],
    },
  };
}

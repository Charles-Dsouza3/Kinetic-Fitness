export const exercises = [
  { id: 'biceps_curl', name: 'Biceps curl', area: 'Arms', equipment: 'Dumbbells', view: 'Side or three-quarter view', tip: 'Keep your upper arms steady as you curl.', countFromTop: false, high: 142, low: 102, fullBody: false },
  { id: 'shoulder_press', name: 'Shoulder press', area: 'Shoulders', equipment: 'Dumbbells', view: 'Front or three-quarter view', tip: 'Keep both arms in view through the press.', countFromTop: false, high: 150, low: 100, fullBody: false },
  { id: 'pushup', name: 'Push-up', area: 'Chest', equipment: 'Bodyweight', view: 'Side view · hands, toes and floor in frame', tip: 'Keep your hands and toes planted as your chest and hips move together.', countFromTop: true, high: 150, low: 100, fullBody: true },
  { id: 'pullup', name: 'Pull-up', area: 'Back', equipment: 'Pull-up bar', view: 'Front view · bar to feet in frame', tip: 'Keep your grip fixed. Pull up, then lower to a hang.', countFromTop: false, high: 145, low: 85, fullBody: false },
  { id: 'chest_press', name: 'Chest press', area: 'Chest', equipment: 'Bench and dumbbells', view: 'Three-quarter bench view', tip: 'Frame your shoulders and both wrists.', countFromTop: true, high: 150, low: 100, fullBody: false },
]

export function readStore(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback }
  catch { return fallback }
}

export function exportJournal(records) {
  const csv = ['Date,Exercise,Reps,Load (kg),Source,Seconds,Meters', ...records.map(r => [r.at, r.exercise, r.unit ? '' : r.reps, r.kg ?? '', r.source, r.unit==='s'?r.reps:'', r.unit==='m'?r.reps:''].join(','))].join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  const link = Object.assign(document.createElement('a'), { href: url, download: 'kinetic-training-log.csv' })
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export const skeleton = [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[27,31],[28,32]]

export function createRepTracker(exercise) {
  const startHigh = exercise.id === 'biceps_curl' || exercise.id === 'pullup' || exercise.countFromTop
  const first = startHigh ? 'high' : 'low'
  let state = 0, reps = 0, candidate = '', seen = 0, lastValid = -Infinity, min = Infinity, max = -Infinity, lastRange = null
  return (angle, now) => {
    if (angle == null) {
      if (now - lastValid > 450) { state = 0; seen = 0; candidate = ''; min = Infinity; max = -Infinity }
      return { reps, range: lastRange, phase: 'Tracking paused' }
    }
    if (now - lastValid > 450) { state = 0; seen = 0; candidate = ''; min = Infinity; max = -Infinity }
    lastValid = now
    min = Math.min(min, angle); max = Math.max(max, angle)
    const zone = angle >= exercise.high ? 'high' : angle <= exercise.low ? 'low' : ''
    seen = candidate === zone ? seen + 1 : 1
    candidate = zone
    if (zone && seen === 2) {
      if (state === 0 && zone === first) { state = 1; min = angle; max = angle }
      else if (state === 1 && zone !== first) state = 2
      else if (state === 2 && zone === first) { reps += 1; state = 1; lastRange = Math.round(max - min); min = angle; max = angle }
    }
    const outgoing = exercise.countFromTop ? 'Lowering' : 'Lifting'
    const returning = exercise.countFromTop ? 'Lifting' : 'Lowering'
    return { reps, range: lastRange, phase: !state ? 'Find the start position' : zone ? 'At endpoint' : state === 1 ? outgoing : returning }
  }
}

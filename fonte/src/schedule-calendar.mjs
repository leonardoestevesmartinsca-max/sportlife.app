/** @param {unknown} value @returns {value is string} */
export function isScheduleDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      value < '1900-01-01' || value > '2100-12-31') return false;
  const date = new Date(value + 'T12:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** @param {string} day */
export function calendarDate(day) {
  return new Date(day + 'T12:00:00Z');
}

/** @param {string} month @param {number} delta */
export function shiftScheduleMonth(month, delta) {
  const date = calendarDate(month + '-01');
  date.setUTCMonth(date.getUTCMonth() + delta);
  return date.toISOString().slice(0, 7);
}

/** @param {string} month @returns {(string|null)[]} */
export function scheduleMonthCells(month) {
  const start = calendarDate(month + '-01');
  const next = calendarDate(shiftScheduleMonth(month, 1) + '-01');
  const days = Math.round((next.getTime() - start.getTime()) / 86400000);
  const blanks = start.getUTCDay();
  const total = Math.ceil((blanks + days) / 7) * 7;
  return Array.from({length: total}, (_, index) => {
    const day = index - blanks + 1;
    return day < 1 || day > days ? null : month + '-' + String(day).padStart(2, '0');
  });
}

/** @param {{id: string, title: string, sport: string, time: string, minutes: number, done?: boolean, workoutId?: string|null, planId?: string|null}} item */
export function isPersonalSession(item) {
  if (item.done || item.workoutId || item.planId) return true;
  return !(item.id === 's1' && item.title === 'Corrida regenerativa' && item.sport === 'Corrida' && item.time === '07:00' && item.minutes === 30) &&
    !(item.id === 's2' && item.title === 'Pedal leve' && item.sport === 'Ciclismo' && item.time === '08:30' && item.minutes === 45);
}

/** @param {string} day @param {string} id */
export function rememberScheduleReminder(day, id) {
  if (!isScheduleDay(day) || !/^[A-Za-z0-9_-]{1,96}$/.test(id)) return;
  try { sessionStorage.setItem('sportlife.reminder.return', JSON.stringify({day, id})); } catch {}
}

export function takeScheduleReminder() {
  try {
    const saved = sessionStorage.getItem('sportlife.reminder.return');
    sessionStorage.removeItem('sportlife.reminder.return');
    if (!saved) return null;
    const {day,id} = JSON.parse(saved);
    if (isScheduleDay(day) && typeof id==='string' && /^[A-Za-z0-9_-]{1,96}$/.test(id)) {
      return '/schedule?' + new URLSearchParams({day,activity:id,reminder:'1'});
    }
  } catch {}
  return null;
}

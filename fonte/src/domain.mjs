export const sports = /** @type {const} */ ([
  'Corrida', 'Caminhada', 'Ciclismo', 'Natação', 'Trilha', 'Musculação',
  'Yoga', 'Pilates', 'Futebol', 'Tênis', 'Dança', 'Treino funcional',
]);
export const profileWeightLimits = {min: 20, max: 350};

/** @param {unknown} weight @returns {weight is number} */
export function isProfileWeight(weight) {
  return typeof weight === 'number' && weight >= profileWeightLimits.min && weight <= profileWeightLimits.max;
}

const GPS_SPEED_LIMIT = {Corrida: 10, Caminhada: 4, Ciclismo: 29, Trilha: 6};

/** @param {string} sport */
export function sportSupportsGps(sport) {
  return Object.hasOwn(GPS_SPEED_LIMIT, sport);
}

/** @param {string} sport */
export function sportTracksDistance(sport) {
  return sportSupportsGps(sport) || sport === 'Natação';
}
const EARTH_RADIUS = 6371000;

export function distanceBetween(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.atan2(Math.sqrt(Math.min(1, h)), Math.sqrt(Math.max(0, 1 - h)));
}

export function validFix(point) {
  return Number.isFinite(point.accuracy) && point.accuracy >= 0 && point.accuracy <= 40 &&
    Number.isFinite(point.lat) && Math.abs(point.lat) <= 90 && Number.isFinite(point.lon) && Math.abs(point.lon) <= 180;
}

export function measure(sport, points) {
  let distance = 0;
  let ascent = null;
  let last = null;
  let lastSpeed = null;
  let rejected = 0;
  let suspicious = 0;
  const sections = [];
  const splits = [];
  let next = 1000;
  let splitStart = 0;
  let previousTs = -Infinity;
  for (const point of points) {
    if (!Number.isFinite(point.ts) || point.ts <= previousTs || !Number.isFinite(point.active) || point.active < 0 || (last && point.active < last.active)) {
      rejected++;
      suspicious++;
      continue;
    }
    previousTs = point.ts;
    if (!validFix(point)) {
      last = null;
      lastSpeed = null;
      rejected++;
      continue;
    }
    const seconds = last ? (point.ts - last.ts) / 1000 : 0;
    const step = last ? distanceBetween(last, point) : 0;
    if (!last || point.segment !== last.segment || seconds > 35) {
      sections.push([{distance: 0, time: point.active, lat: point.lat, lon: point.lon}]);
      lastSpeed = null;
    } else if (step / seconds > 1e-8 + (GPS_SPEED_LIMIT[sport] ?? (sport === 'Natação' ? 4 : 10))) {
      rejected++;
      suspicious++;
      last = null;
      lastSpeed = null;
      continue;
    } else {
      const section = sections[sections.length - 1];
      const previous = section[section.length - 1];
      section.push({distance: previous.distance + step, time: point.active, lat: point.lat, lon: point.lon});
      lastSpeed = step / seconds * 3.6;
      if (Number.isFinite(last.alt) && Number.isFinite(point.alt)) {
        ascent = (ascent ?? 0) + Math.max(0, point.alt - last.alt >= 3 ? point.alt - last.alt : 0);
      }
      while (step > 0 && distance + step + 1e-7 >= next) {
        const time = last.active + (point.active - last.active) * (next - distance) / step;
        splits.push({ metres: 1000, seconds: Math.round(time - splitStart) });
        splitStart = time;
        next += 1000;
      }
      distance += step;
    }
    last = point;
  }
  const remainder = distance - (next - 1000);
  if (remainder > 1e-7 && last) splits.push({ metres: remainder, seconds: Math.round(last.active - splitStart) });
  return { distance, ascent, splits, rejected, suspicious, sections, lastSpeed };
}

/** @param {{lat: number, lon: number}[][]} sections */
export function routeCoordinates(sections) {
  let previousLongitude;
  return sections.map(section => section.map(({lat, lon}) => {
    // Keep a course crossing the antimeridian within the same copy of the map.
    if (previousLongitude !== undefined) lon += 360 * Math.round((previousLongitude - lon) / 360);
    previousLongitude = lon;
    return /** @type {[number, number]} */ ([lat, lon]);
  }));
}

// Rounded speed bands for level ground, based on the Adult Compendium of Physical Activities.
const ACTIVITY_INTENSITY = {
  Caminhada: [[3.2, 2.3], [4, 2.8], [4.5, 3], [5.6, 3.8], [6.4, 4.8], [7.2, 5.5], [8, 7], [Infinity, 8.5]],
  Corrida: [[4.2, 2.8], [6.4, 3.3], [6.9, 6.5], [8, 7.8], [9.7, 8.5], [10.8, 9.3], [12.1, 11], [14.5, 12], [16.1, 13], [17.7, 14.8], [Infinity, 16.8]],
  Ciclismo: [[16, 4], [19, 6.8], [22.5, 8], [25.5, 10], [32.2, 12], [Infinity, 16.8]],
};

/** @param {string} sport */
export function sportEstimatesCalories(sport) {
  return Object.hasOwn(ACTIVITY_INTENSITY, sport);
}

/**
 * @param {string} sport
 * @param {{distance: number, time: number}[][]} sections
 * @param {number} weightKg
 */
export function activeCalories(sport, sections, weightKg) {
  const intensities = ACTIVITY_INTENSITY[sport];
  if (!intensities || !Number.isFinite(weightKg) || weightKg <= 0) return 0;
  let metMinutes = 0;
  for (const section of sections) {
    for (let index = 1; index < section.length; index++) {
      const current = section[index];
      const previous = section[index - 1];
      const seconds = current.time - previous.time;
      if (seconds <= 0) continue;
      const speed = (current.distance - previous.distance) / seconds * 3.6;
      if (!Number.isFinite(speed) || speed < 1.6) continue;
      const met = intensities.find(([limit]) => speed < limit)[1];
      metMinutes += (met - 1) * seconds / 60;
    }
  }
  return Math.round(metMinutes * 3.5 * weightKg / 200);
}

export function bestContinuous(sections, target) {
  let result = Infinity;
  for (const section of sections) {
    for (let left = 0, right = 1; left < section.length - 1; left++) {
      const start = section[left];
      const finish = start.distance + target;
      while (right < section.length && section[right].distance < finish) right++;
      if (right === section.length) break;
      const previous = section[right - 1];
      const end = section[right];
      const ratio = (finish - previous.distance) / (end.distance - previous.distance);
      result = Math.min(result, previous.time + ratio * (end.time - previous.time) - start.time);
    }
  }
  return Number.isFinite(result) ? Math.round(result) : null;
}

export function pace(seconds, metres) {
  if (metres <= 0) return '—';
  const paceSeconds = Math.round(seconds * 1000 / metres);
  return `${Math.floor(paceSeconds / 60)}:${String(paceSeconds % 60).padStart(2, '0')}`;
}

/** @param {Date|string|number} [value] */
export function localDay(value = new Date(), timeZone = 'America/Sao_Paulo') {
  return new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone }).format(new Date(value));
}

export function offsetDay(day, offset) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function yearsOld(birth, today) {
  const [year, month, day] = birth.split('-').map(Number);
  const [currentYear, currentMonth, currentDay] = today.split('-').map(Number);
  return currentYear - year - Number(currentMonth < month || (currentMonth === month && currentDay < day));
}

export function totalNutrients(items) {
  return ['kcal', 'protein', 'carbs', 'fat'].reduce((totals, nutrient) => {
    totals[nutrient] = items.some(item => item.food[nutrient] == null)
      ? null
      : items.reduce((sum, item) => sum + item.grams * item.food[nutrient] / 100, 0);
    return totals;
  }, /** @type {Record<string, number | null>} */ ({}));
}

export function streakFor(workouts, zone, today = localDay(new Date(), zone)) {
  const days = new Set(workouts.map(workout => localDay(workout.savedAt||workout.date, zone)));
  let cursor = days.has(today) ? today : offsetDay(today, -1);
  let count = 0;
  while (days.has(cursor)) {
    count++;
    cursor = offsetDay(cursor, -1);
  }
  return count;
}

export function weeklyCount(workouts, zone, today) {
  const first = offsetDay(today, -((new Date(today+'T12:00:00Z').getUTCDay()+6)%7))
  return new Set(workouts.filter(w=>{
    const day=localDay(new Date(w.savedAt || w.date),zone)
    return day>=first && day<=today
  }).map(w=>w.id)).size
}

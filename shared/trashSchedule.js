const TRASH_ICONS = {
  rest: '🗑️',
  papier: '📦',
  bio: '🍎',
  gelb: '🟡'
};

export function groupTrashEventsByDate(events) {
  const groups = new Map();
  for (const item of Array.isArray(events) ? events : []) {
    const date = String(item?.date || '').slice(0, 10);
    if (!date) continue;
    if (!groups.has(date)) groups.set(date, []);
    groups.get(date).push(item);
  }
  return [...groups.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, items]) => ({
      date,
      items: [...items].sort((left, right) =>
        String(left?.type || '').localeCompare(String(right?.type || '')) ||
        String(left?.title || '').localeCompare(String(right?.title || ''))
      )
    }));
}

export function trashGroupIcons(group) {
  const icons = (group?.items || []).map(item =>
    TRASH_ICONS[item?.type] || TRASH_ICONS.rest
  );
  return [...new Set(icons)];
}

export function trashGroupTitle(group, titleForItem = item => item?.title || '') {
  const labels = (group?.items || [])
    .map(item => String(titleForItem(item) || '').trim())
    .filter(Boolean);
  return [...new Set(labels)].join(' · ');
}

// Longest repeating schedule that can be created at once. Weekly pickups stay
// well below the 500-record limit of the bulk endpoint.
export const TRASH_REPEAT_MAX_DAYS = 730;
export const TRASH_REPEAT_WEEKS = [1, 2, 4];

export function addTrashDays(date, days) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || ''));
  if (!match) return '';
  const [year, month, day] = match.slice(1).map(Number);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}

export function trashPickupDates({ date, repeatWeeks = 0, until = '' } = {}) {
  const start = addTrashDays(date, 0);
  if (!start) return [];
  const weeks = Number(repeatWeeks);
  if (!TRASH_REPEAT_WEEKS.includes(weeks)) return [start];
  const limit = addTrashDays(start, TRASH_REPEAT_MAX_DAYS);
  const requestedEnd = addTrashDays(until, 0) || start;
  const end = requestedEnd < limit ? requestedEnd : limit;
  const dates = [];
  for (let next = start; next <= end; next = addTrashDays(next, weeks * 7)) {
    dates.push(next);
  }
  return dates;
}

// Review dates, formatted exactly like moment's `dddd, MMMM D, YYYY`, `fromNow()` and `diff(..., 'days')`.

const DAY = 864e5;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** Parses `YYYY-MM-DD` as local midnight. */
export function parseDay(value) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function formatDay(date) {
  return `${WEEKDAYS[date.getDay()]}, ${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

/** Whole days between two dates, ignoring daylight-saving shifts. */
export function daysBetween(from, to) {
  const zoneDelta = (to.getTimezoneOffset() - from.getTimezoneOffset()) * 6e4;
  return Math.trunc((to - from - zoneDelta) / DAY) || 0;
}

function addMonths(date, count) {
  const result = new Date(date);
  result.setDate(1);
  result.setMonth(result.getMonth() + count);
  const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(date.getDate(), lastDay));
  return result;
}

function humanize(from, to) {
  let months = to.getMonth() - from.getMonth() + (to.getFullYear() - from.getFullYear()) * 12;
  if (addMonths(from, months) > to) months -= 1;
  const rest = to - addMonths(from, months);
  // 146097 days is one 400-year Gregorian cycle of 4800 months.
  const totalDays = Math.round((months * 146097) / 4800) + rest / DAY;
  const totalMonths = months + ((rest / DAY) * 4800) / 146097;

  if (Math.round(totalDays * 86400) <= 44) return 'a few seconds';
  const minutes = Math.round(totalDays * 1440);
  if (minutes <= 1) return 'a minute';
  if (minutes < 45) return `${minutes} minutes`;
  const hours = Math.round(totalDays * 24);
  if (hours <= 1) return 'an hour';
  if (hours < 22) return `${hours} hours`;
  const days = Math.round(totalDays);
  if (days <= 1) return 'a day';
  if (days < 26) return `${days} days`;
  const roundedMonths = Math.round(totalMonths);
  if (roundedMonths <= 1) return 'a month';
  if (roundedMonths < 11) return `${roundedMonths} months`;
  const years = Math.round(totalMonths / 12);
  return years <= 1 ? 'a year' : `${years} years`;
}

export function timeAgo(date, now) {
  return date > now ? `in ${humanize(now, date)}` : `${humanize(date, now)} ago`;
}

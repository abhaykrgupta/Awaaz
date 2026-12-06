export function formatSeconds(ms) {
  return `${(ms / 1000).toFixed(2)} s`;
}

export function formatPercent(fraction) {
  return `${Math.round((fraction ?? 0) * 100)}%`;
}

export function formatAge(dateStr) {
  const ms = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(ms / 60000);
  if (mins < 60) return `${Math.max(mins, 0)}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

export function capitalize(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

// "dryer_fault" -> "Dryer fault"
export function humanizeCategory(s) {
  if (!s) return s;
  const words = s.replace(/_/g, ' ');
  return capitalize(words);
}

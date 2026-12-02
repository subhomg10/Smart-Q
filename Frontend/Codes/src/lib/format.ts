/* SMART-Q formatting helpers — pure, side-effect free.
   Dates/times are rendered for display only; never used as backend logic. */

export function formatTimeOnly(isoUtc: string | null): string {
  if (!isoUtc) return '—';
  try {
    return new Date(isoUtc).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return '—';
  }
}

export function formatDateShort(isoUtc: string | null): string {
  if (!isoUtc) return '—';
  try {
    return new Date(isoUtc).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export function formatDateTimeShort(isoUtc: string | null): string {
  if (!isoUtc) return '—';
  try {
    return new Date(isoUtc).toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return '—';
  }
}

export function minutesAgo(isoUtc: string | null): string | null {
  if (!isoUtc) return null;
  try {
    const ms = Date.now() - new Date(isoUtc).getTime();
    const mins = Math.floor(ms / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins} min ago`;
    const hrs = Math.floor(mins / 60);
    return `${hrs} hr${hrs > 1 ? 's' : ''} ago`;
  } catch {
    return null;
  }
}


/** Format the duration between two ISO timestamps. If end is omitted, use now. */
export function durationBetween(startIso: string | null, endIso: string | null = null, nowMs = Date.now()): string | null {
  if (!startIso) return null;
  const start = Date.parse(startIso);
  const end = endIso ? Date.parse(endIso) : nowMs;
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  const totalMinutes = Math.max(0, Math.floor((end - start) / 60000));
  if (totalMinutes < 1) return '<1 min';
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${totalMinutes} min`;
  if (minutes === 0) return `${hours} hr${hours === 1 ? '' : 's'}`;
  return `${hours} hr ${minutes} min`;
}

/** Format a live elapsed duration with seconds so the citizen can see the timer moving. */
export function durationBetweenPrecise(
  startIso: string | null,
  endIso: string | null = null,
  nowMs = Date.now(),
): string | null {
  if (!startIso) return null;
  const start = Date.parse(startIso);
  const end = endIso ? Date.parse(endIso) : nowMs;
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;

  const totalSeconds = Math.max(0, Math.floor((end - start) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} hr${hours === 1 ? '' : 's'}`);
  if (minutes > 0 || hours > 0) parts.push(`${minutes} min`);
  parts.push(`${seconds} sec`);
  return parts.join(' ');
}

export function formatMinutes(minutes: number | null): string {
  if (minutes === null || minutes === undefined) return '—';
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}

export function relativeQueueStatus(status: string): string {
  const map: Record<string, string> = {
    WAITING: 'Waiting',
    CALLED: 'Called',
    SERVING: 'Serving',
    COMPLETED: 'Completed',
    SKIPPED: 'Skipped',
    CANCELLED: 'Cancelled',
  };
  return map[status] ?? status;
}

export function capitalize(s: string): string {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

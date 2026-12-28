const TILE_WIDTH = 256;

/**
 * Formats a non-negative tile index per C2SP tlog-tiles path encoding:
 * groups of 3 decimal digits separated by '/', with all leading groups prefixed by 'x'.
 * Examples: 0 -> "000", 42 -> "042", 1234 -> "x001/234".
 */
export function formatTileIndexPath(tileIndex: number): string {
  const safe = Math.max(0, Math.floor(tileIndex));
  const groups: string[] = [];
  let remaining = safe;

  do {
    const chunk = String(remaining % 1000).padStart(3, '0');
    groups.unshift(chunk);
    remaining = Math.floor(remaining / 1000);
  } while (remaining > 0);

  return groups
    .map((chunk, idx) => (idx < groups.length - 1 ? `x${chunk}` : chunk))
    .join('/');
}

/**
 * Computes the C2SP tlog-tiles data tile URL containing a given leaf index.
 */
export function getDataTileUrl(logUrl: string, leafIndex: number): string {
  const base = logUrl.replace(/\/+$/, '');
  const tileIndex = Math.floor(Math.max(0, leafIndex) / TILE_WIDTH);
  return `${base}/tile/data/${formatTileIndexPath(tileIndex)}`;
}

export function getCheckpointUrl(logUrl: string): string {
  return `${logUrl.replace(/\/+$/, '')}/checkpoint`;
}

export function truncateMiddle(value: string, head = 16, tail = 10): string {
  if (value.length <= head + tail + 3) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}

export function formatTimestamp(iso?: string | null): string {
  if (!iso) return 'Not yet checked';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });
}

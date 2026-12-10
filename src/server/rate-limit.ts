const MAX = 5;
const WINDOW_MS = 15 * 60_000;

// ponytail: em memória, por instância; em serverless/multi-instância migrar para tabela no banco ou Redis.
const fails = new Map<string, number[]>();

function recent(key: string, now: number): number[] {
  const l = (fails.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (l.length) fails.set(key, l);
  else fails.delete(key);
  return l;
}

/** true = pode tentar; false = bloqueado (5 falhas em 15 min). */
export function checkLimit(key: string, now = Date.now()): boolean {
  return recent(key, now).length < MAX;
}

export function recordFailure(key: string, now = Date.now()): void {
  fails.set(key, [...recent(key, now), now]);
}

export function clearLimit(key: string): void {
  fails.delete(key);
}

export function createRateLimiter({ max, windowMs, now = Date.now }) {
  const hits = new Map();
  return {
    take(key) {
      const t = now();
      const recent = (hits.get(key) || []).filter((x) => t - x < windowMs);
      if (recent.length >= max) {
        hits.set(key, recent);
        return Math.max(1, windowMs - (t - recent[0]));
      }
      recent.push(t);
      hits.set(key, recent);
      return 0;
    },
    sweep() {
      const t = now();
      for (const [k, v] of hits) {
        if (!v.some((x) => t - x < windowMs)) hits.delete(k);
      }
    },
  };
}

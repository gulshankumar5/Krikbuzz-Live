const dayOf = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(t);

export function createLlm({ apiUrl, apiKey, model, fetchImpl = fetch } = {}) {
  return {
    enabled: Boolean(apiKey),
    async generate({ system, prompt, json = false, timeoutMs = 4500, temperature = 0.2, maxTokens = 200 }) {
      if (!apiKey) throw new Error('LLM not configured');
      const messages = [];
      if (system) messages.push({ role: 'system', content: system });
      messages.push({ role: 'user', content: prompt });

      const body = {
        model,
        temperature,
        max_tokens: maxTokens,
        messages,
        ...(json ? { response_format: { type: 'json_object' } } : {}),
      };

      const res = await fetchImpl(apiUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content?.trim();
      if (!text) throw new Error('LLM returned empty text');
      return text;
    },
  };
}

export function withBudget(llm, { perDay = 500, perMinute = 12, cooldownMs = 15 * 60_000, now = Date.now } = {}) {
  let day = dayOf(now());
  let used = 0;
  let blockedUntil = 0;
  const recent = [];

  const roll = () => {
    const today = dayOf(now());
    if (today !== day) { day = today; used = 0; blockedUntil = 0; }
    while (recent.length && recent[0] <= now() - 60_000) recent.shift();
  };

  const canSpend = () => {
    roll();
    return Boolean(llm?.enabled) && now() >= blockedUntil && used < perDay && recent.length < perMinute;
  };

  return {
    get enabled() { return canSpend(); },
    usage: () => { roll(); return { day, used, perDay, lastMinute: recent.length, perMinute, coolingDown: now() < blockedUntil }; },
    async generate(options) {
      if (!canSpend()) throw new Error('LLM budget reached');
      used += 1;
      recent.push(now());
      try {
        return await llm.generate(options);
      } catch (err) {
        if (/HTTP 429/.test(err.message)) blockedUntil = now() + cooldownMs;
        throw err;
      }
    },
  };
}

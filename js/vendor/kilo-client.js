/**
 * kilo-client.js — one small layer for the free Kilo AI Gateway (no API key, no signup).
 *
 * Used by: the brief tool page, Pixexls, and Hermes. Plain ES module, no dependencies,
 * works in the browser (fetch) and in Node 18+ (global fetch).
 *
 * WHAT IT HANDLES
 *   - request + retry with backoff (network errors, 5xx)
 *   - 429: clear message, and failover to the next free model instead of hammering
 *   - model failover: a chain of free models, first one that answers wins
 *   - streaming (async iterator of text deltas)
 *   - a small in-memory response cache, so repeated briefs cost nothing
 *
 * LIMITS AND THE ONE RULE
 *   200 requests/hour per IP on the anonymous free tier. Free models are shared with
 *   everyone, so 429s happen; the chain + cache below is what keeps work moving.
 *
 *   ⚠️ NO SENSITIVE DATA. Kilo's Auto Free may route requests to providers that log
 *   prompts and outputs and use them to improve their products (their docs name NVIDIA).
 *   Code and design briefs are fine. Never send personal data, secrets, API keys,
 *   passwords, customer details or anything confidential through this client.
 */

export const KILO_BASE_URL = 'https://ai-gateway.kilo.ai/api/v1';

/** Free ($0) models that support tool calling, in the order we try them. */
export const KILO_FREE_MODELS = [
    // Fast, non-reasoning first: reasoning models can spend a whole small budget thinking and
    // answer with empty content, which looks like a hang in a UI.
    'upstage/solar-mini-4-5-free',
    'recursive/flint-v1.1:free',
    'kilo-auto/free',
    'scaledown/toolcall:free',
];

export class KiloError extends Error {
    constructor(message, { status = 0, code = '', retryAfterMs = 0, model = '', tried = [] } = {}) {
        super(message);
        this.name = 'KiloError';
        this.status = status;
        this.code = code;
        this.retryAfterMs = retryAfterMs;
        this.model = model;
        this.tried = tried;
    }
}

const sleep = (ms, signal) => new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new KiloError('أُلغي الطلب', { code: 'ABORTED' }));
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener?.('abort', () => { clearTimeout(timer); reject(new KiloError('أُلغي الطلب', { code: 'ABORTED' })); }, { once: true });
});

function retryDelayMs(response, body) {
    const headers = response?.headers;
    const ms = Number(headers?.get?.('retry-after-ms'));
    if (Number.isFinite(ms) && ms > 0) return Math.min(ms, 10 * 60 * 1000);
    const seconds = Number(headers?.get?.('retry-after'));
    if (Number.isFinite(seconds) && seconds > 0) return Math.min(seconds * 1000, 10 * 60 * 1000);
    const fromBody = Number(body?.error?.retry_after ?? body?.metadata?.retry_after);
    if (Number.isFinite(fromBody) && fromBody > 0) return Math.min(fromBody * 1000, 10 * 60 * 1000);
    return 0;
}

/** The message a person actually needs when the free pool says no. */
function limitMessage(ms) {
    const minutes = Math.max(1, Math.ceil(ms / 60000));
    const wait = ms ? `جرّب تاني بعد حوالي ${minutes} دقيقة، أو بدّل الموديل من القائمة.` : 'جرّب تاني بعد شوية، أو بدّل الموديل من القائمة.';
    return `الحصة المجانية على Kilo خلصت من الشبكة دي (٢٠٠ طلب في الساعة لكل IP). ${wait} الشغل اللي خلص قبل كده محفوظ في الكاش.`;
}

function parseJSONText(text) {
    if (typeof text !== 'string') return null;
    const cleaned = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    try { return JSON.parse(cleaned); } catch { /* fall through */ }
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) { try { return JSON.parse(cleaned.slice(start, end + 1)); } catch { /* give up */ } }
    return null;
}

export function createKilo(options = {}) {
    const baseURL = (options.baseURL ?? KILO_BASE_URL).replace(/\/$/, '');
    const defaultModels = options.models ?? KILO_FREE_MODELS;
    const fetchImpl = options.fetch ?? globalThis.fetch;
    const cacheTtlMs = options.cacheTtlMs ?? 10 * 60 * 1000;
    const cacheMax = options.cacheMax ?? 60;
    const retries = options.retries ?? 2;
    const attemptTimeoutMs = options.attemptTimeoutMs ?? 45000;
    const totalTimeoutMs = options.totalTimeoutMs ?? 110000;
    const onEvent = options.onEvent ?? (() => {});
    const cache = new Map();
    const stats = { hits: 0, misses: 0, requests: 0, limits: 0 };

    const cacheGet = (key) => {
        const hit = cache.get(key);
        if (!hit) return null;
        if (hit.expires < Date.now()) { cache.delete(key); return null; }
        cache.delete(key); cache.set(key, hit);
        return hit.value;
    };
    const cacheSet = (key, value) => {
        cache.set(key, { value, expires: Date.now() + cacheTtlMs });
        while (cache.size > cacheMax) cache.delete(cache.keys().next().value);
    };

    async function post(body, { signal, stream = false, timeoutMs = attemptTimeoutMs } = {}) {
        stats.requests += 1;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(new KiloError('الطلب أخد وقت أطول من المسموح.', { code: 'TIMEOUT', model: body.model })), timeoutMs);
        const onAbort = () => controller.abort(signal?.reason);
        signal?.addEventListener?.('abort', onAbort, { once: true });
        let response;
        try {
            response = await fetchImpl(`${baseURL}/chat/completions`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: stream ? 'text/event-stream' : 'application/json' },
                body: JSON.stringify(body),
                signal: controller.signal,
            });
        } catch (error) {
            if (controller.signal.aborted) throw new KiloError('الطلب أخد وقت أطول من المسموح، أو اتلغى.', { code: 'TIMEOUT', model: body.model });
            throw error;
        } finally {
            clearTimeout(timer);
            signal?.removeEventListener?.('abort', onAbort);
        }
        if (!response.ok) {
            let parsed = null;
            try { parsed = await response.json(); } catch { /* not JSON */ }
            const code = parsed?.error?.code || parsed?.error?.type || '';
            const shouldRetry = response.headers?.get?.('x-should-retry');
            throw new KiloError(
                parsed?.error?.message || `Kilo أعاد HTTP ${response.status}`,
                { status: response.status, code, retryAfterMs: retryDelayMs(response, parsed), model: body.model, shouldRetry: shouldRetry !== 'false' },
            );
        }
        return response;
    }

    /**
     * One chat completion, with retry + model failover + cache.
     * @returns {Promise<{text: string, model: string, cached: boolean, ms: number, usage: any, raw: any}>}
     */
    async function chat({ messages, model, models, temperature = 0.2, max_tokens = 900, json = false, cacheKey, signal } = {}) {
        if (!Array.isArray(messages) || messages.length === 0) throw new KiloError('messages مطلوبة', { code: 'BAD_INPUT' });
        const chain = model ? [model, ...(models ?? defaultModels).filter((m) => m !== model)] : (models ?? defaultModels);
        const key = cacheKey ?? JSON.stringify({ chain: chain[0], messages, temperature, max_tokens, json });
        const cached = cacheGet(key);
        if (cached) { stats.hits += 1; onEvent({ type: 'cache-hit' }); return { ...cached, cached: true }; }
        stats.misses += 1;

        const started = Date.now();
        const tried = [];
        const skipped = [];
        let soonestRetryMs = 0;
        let sawLimit = false;

        for (const candidate of chain) {
            let budget = max_tokens;
            let bumped = false;
            for (let attempt = 0; attempt <= retries; attempt += 1) {
                if (Date.now() - started > totalTimeoutMs) {
                    throw new KiloError('الشبكة المجانية بطيئة دلوقتي: الطلب أخد أكتر من دقيقة ونص. جرّب تاني أو اختار موديل تاني.', { code: 'DEADLINE', tried });
                }
                try {
                    const body = { model: candidate, messages, temperature, max_tokens: budget };
                    if (json) body.response_format = { type: 'json_object' };
                    const response = await post(body, { signal });
                    const data = await response.json();
                    const choice = data?.choices?.[0]?.message ?? {};
                    const text = (choice.content ?? '').trim();
                    const reasoning = (choice.reasoning ?? '').trim();

                    // Reasoning models on the free pool can spend the whole budget thinking and send
                    // empty content. Give the same model more room once, then move on.
                    if (!text && reasoning) {
                        if (!bumped && budget < 4000) { bumped = true; budget = Math.min(budget * 3, 4000); continue; }
                        skipped.push({ model: candidate, reason: 'reasoning-only' });
                        break;
                    }

                    const result = { text, reasoning, model: data?.model || candidate, ms: Date.now() - started, usage: data?.usage ?? null, raw: data };
                    cacheSet(key, result);
                    onEvent({ type: 'ok', model: candidate, ms: result.ms });
                    return { ...result, cached: false };
                } catch (error) {
                    if (error?.code === 'ABORTED') throw error;
                    if (!(error instanceof KiloError)) {
                        tried.push({ model: candidate, status: 0, code: 'NETWORK' });
                        if (attempt === retries) { skipped.push({ model: candidate, reason: 'network' }); break; }
                        await sleep(600 * 2 ** attempt, signal);
                        continue;
                    }
                    tried.push({ model: candidate, status: error.status, code: error.code });
                    if (error.status === 429 || error.status === 402) {
                        stats.limits += 1;
                        sawLimit = true;
                        if (error.retryAfterMs) soonestRetryMs = soonestRetryMs ? Math.min(soonestRetryMs, error.retryAfterMs) : error.retryAfterMs;
                        onEvent({ type: 'limit', model: candidate, retryAfterMs: error.retryAfterMs });
                        skipped.push({ model: candidate, reason: 'limit' });
                        break; // this model is out for now: next one
                    }
                    // A paid or unknown model answers 401 PAID_MODEL_AUTH_REQUIRED on the anonymous
                    // tier. That is a model-level refusal, not a broken key: skip it, keep the chain.
                    if (error.status === 401 || error.status === 403) {
                        const paidOrModel = /PAID_MODEL|MODEL_ACCESS|sign in|paid/i.test(`${error.code} ${error.message}`);
                        if (!paidOrModel) {
                            throw new KiloError('Kilo رفض الطلب. الإعداد المجهول مالوش مفتاح، فشيل أي Authorization غلط.', { status: error.status, code: 'AUTH', tried });
                        }
                        skipped.push({ model: candidate, reason: 'paid-or-unknown' });
                        break;
                    }
                    if (error.status === 404) { skipped.push({ model: candidate, reason: 'retired' }); break; }
                    if (error.shouldRetry === false || attempt === retries) { skipped.push({ model: candidate, reason: `http-${error.status}` }); break; }
                    await sleep(600 * 2 ** attempt, signal);
                }
            }
        }

        if (sawLimit || soonestRetryMs) {
            throw new KiloError(limitMessage(soonestRetryMs), { status: 429, code: 'ALL_LIMITED', retryAfterMs: soonestRetryMs, tried });
        }
        const reasons = [...new Set(skipped.map((entry) => entry.reason))];
        if (reasons.length === 1 && reasons[0] === 'reasoning-only') {
            throw new KiloError('الموديلات المجانية ردّت تفكير من غير إجابة (خلصت التوكنز في التفكير). زوّد max_tokens أو بدّل الموديل.', { code: 'REASONING_ONLY', tried });
        }
        throw new KiloError(
            `مفيش موديل ردّ من القائمة (${skipped.map((entry) => `${entry.model}: ${entry.reason}`).join('، ')}). استخدم موديل من قائمة الـ$0 زي kilo-auto/free.`,
            { code: 'MODEL_UNAVAILABLE', tried },
        );
    }

    /**
     * Streaming completion. Yields text deltas; failover happens only before the first token.
     * @returns {AsyncGenerator<string>}
     */
    async function* chatStream({ messages, model, models, temperature = 0.2, max_tokens = 900, onReasoning, signal } = {}) {
        const chain = model ? [model, ...(models ?? defaultModels).filter((m) => m !== model)] : (models ?? defaultModels);
        let lastError = null;
        for (const candidate of chain) {
            let response;
            try {
                response = await post({ model: candidate, messages, temperature, max_tokens, stream: true }, { signal, stream: true });
            } catch (error) {
                lastError = error;
                if (error?.status === 429 || error?.status === 402 || error?.status === 404 || error?.status === 401) continue;
                throw error;
            }
            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop() ?? '';
                for (const line of lines) {
                    const trimmed = line.trim();
                    if (!trimmed.startsWith('data:')) continue;
                    const payload = trimmed.slice(5).trim();
                    if (!payload || payload === '[DONE]') continue;
                    try {
                        const delta = JSON.parse(payload)?.choices?.[0]?.delta ?? {};
                        if (delta.reasoning && onReasoning) onReasoning(delta.reasoning);
                        if (delta.content) yield delta.content;
                    } catch { /* keep-alive or partial frame */ }
                }
            }
            return;
        }
        throw lastError ?? new KiloError(limitMessage(0), { status: 429, code: 'ALL_LIMITED' });
    }

    /** Ask for JSON and get a parsed object, or throw a clear error. */
    async function askJSON({ system, user, model, models, temperature = 0.1, max_tokens = 900, signal } = {}) {
        const messages = [];
        if (system) messages.push({ role: 'system', content: system });
        messages.push({ role: 'user', content: user });
        let result = await chat({ messages, model, models, temperature, max_tokens, json: true, signal });
        let parsed = parseJSONText(result.text);
        if (!parsed) {
            // One more try with room to think, on the next model in the chain.
            const rest = (models ?? defaultModels).filter((m) => m !== result.model);
            result = await chat({ messages, models: rest, temperature, max_tokens: max_tokens * 2, json: true, signal });
            parsed = parseJSONText(result.text);
        }
        if (!parsed) throw new KiloError('الرد مش JSON صالح. جرّب تاني أو بدّل الموديل.', { code: 'BAD_JSON', model: result.model });
        return { data: parsed, meta: result };
    }

    return { chat, chatStream, askJSON, parseJSONText, stats, clearCache: () => cache.clear() };
}

/** Design-brief → specs. Shared by the brief tool and any project that needs it. */
export const BRIEF_SYSTEM_PROMPT = [
    'أنت محلّل بريفات تصميم. تقرأ بريف مكتوب بالمصري أو بالعربي أو بالإنجليزي وترجعه مواصفات جاهزة للتنفيذ.',
    'ردّ بـ JSON فقط، من غير أي شرح أو علامات markdown، بالمفاتيح دي بالظبط:',
    '{"platform": string, "width_px": number, "height_px": number, "format": string, "headline": string, "subhead": string, "palette": string[], "fonts": {"arabic": string, "latin": string}, "arabic_rtl": boolean, "deliverables": [{"name": string, "width_px": number, "height_px": number}]}',
    'قواعد: البوست المربع ١٠٨٠×١٠٨٠، الستوري ١٠٨٠×١٩٢٠، بوست فيسبوك ١٢٠٠×٦٣٠. الألوان تتحول لـ hex. النص العربي معناه arabic_rtl = true.',
    'لو حاجة مش موجودة في البريف سيبها فاضية، ومتخترعش معلومة.',
].join('\n');

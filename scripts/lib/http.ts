import { setTimeout as sleep } from 'node:timers/promises';
import { ALLOW_ALL, isAllowed, parseRobots, type RobotsPolicy } from './robots.ts';

export const USER_AGENT_TOKEN = 'GetAGrepOnWheaton';

export function defaultUserAgent(): string {
  const site = process.env.SITE_URL ? `; +${process.env.SITE_URL}` : '';
  return `Mozilla/5.0 (compatible; ${USER_AGENT_TOKEN}/1.0; community events aggregator${site})`;
}

export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    readonly url: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export class RobotsDisallowedError extends Error {
  constructor(readonly url: string) {
    super(`robots.txt disallows ${url}`);
    this.name = 'RobotsDisallowedError';
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: string | URLSearchParams;
  headers?: Record<string, string>;
}

export interface HttpClient {
  getText(url: string, options?: RequestOptions): Promise<string>;
  getJson<T = unknown>(url: string, options?: RequestOptions): Promise<T>;
  /** Number of network requests made so far (including robots.txt). */
  readonly requestCount: number;
}

export interface HttpClientOptions {
  userAgent?: string;
  /** Minimum gap between two requests to the same host. */
  defaultIntervalMs?: number;
  /** Per-host override of the minimum gap. robots.txt Crawl-delay wins if larger. */
  hostIntervalMs?: Record<string, number>;
  timeoutMs?: number;
  retries?: number;
  respectRobots?: boolean;
  fetchImpl?: typeof fetch;
}

/**
 * A polite HTTP client:
 * - requests to the same host are serialized and spaced out
 * - robots.txt is fetched once per host and enforced (including Crawl-delay)
 * - timeouts, plus retries with backoff on network errors, 429 and 5xx
 */
export function createHttpClient(options: HttpClientOptions = {}): HttpClient {
  const userAgent = options.userAgent ?? defaultUserAgent();
  const defaultIntervalMs = options.defaultIntervalMs ?? 1000;
  const timeoutMs = options.timeoutMs ?? 30_000;
  const retries = options.retries ?? 2;
  const respectRobots = options.respectRobots ?? true;
  const doFetch = options.fetchImpl ?? fetch;

  const hostChains = new Map<string, Promise<unknown>>();
  const lastRequestAt = new Map<string, number>();
  const robotsByHost = new Map<string, Promise<RobotsPolicy>>();
  let requestCount = 0;

  function intervalFor(host: string, policy: RobotsPolicy): number {
    const configured = options.hostIntervalMs?.[host] ?? defaultIntervalMs;
    const crawlDelay = (policy.crawlDelaySeconds ?? 0) * 1000;
    return Math.max(configured, crawlDelay);
  }

  /** Run `task` after every earlier request to `host` and after the polite gap. */
  function schedule<T>(host: string, gapMs: number, task: () => Promise<T>): Promise<T> {
    const previous = hostChains.get(host) ?? Promise.resolve();
    const run = previous
      .catch(() => undefined)
      .then(async () => {
        const wait = (lastRequestAt.get(host) ?? 0) + gapMs - Date.now();
        if (wait > 0) await sleep(wait);
        lastRequestAt.set(host, Date.now());
        return task();
      });
    hostChains.set(host, run);
    return run;
  }

  async function rawFetch(url: string, init: RequestInit): Promise<Response> {
    requestCount += 1;
    return doFetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  }

  function robotsFor(origin: URL): Promise<RobotsPolicy> {
    if (!respectRobots) return Promise.resolve(ALLOW_ALL);
    const host = origin.host;
    let pending = robotsByHost.get(host);
    if (!pending) {
      pending = schedule(host, defaultIntervalMs, async () => {
        try {
          const res = await rawFetch(`${origin.protocol}//${host}/robots.txt`, {
            headers: { 'User-Agent': userAgent },
          });
          if (!res.ok) return ALLOW_ALL; // no robots.txt (or unreadable) means no rules
          return parseRobots(await res.text(), USER_AGENT_TOKEN);
        } catch {
          return ALLOW_ALL;
        }
      });
      robotsByHost.set(host, pending);
    }
    return pending;
  }

  async function request(url: string, accept: string, opts: RequestOptions = {}): Promise<Response> {
    const parsed = new URL(url);
    const policy = await robotsFor(parsed);
    if (!isAllowed(policy, parsed.pathname + parsed.search)) {
      throw new RobotsDisallowedError(url);
    }
    const gap = intervalFor(parsed.host, policy);
    const headers: Record<string, string> = {
      'User-Agent': userAgent,
      Accept: accept,
      ...opts.headers,
    };
    let body: string | undefined;
    if (opts.body instanceof URLSearchParams) {
      body = opts.body.toString();
      headers['Content-Type'] ??= 'application/x-www-form-urlencoded; charset=UTF-8';
    } else {
      body = opts.body;
    }

    let attempt = 0;
    for (;;) {
      try {
        const res = await schedule(parsed.host, gap, () =>
          rawFetch(url, { method: opts.method ?? 'GET', headers, body, redirect: 'follow' }),
        );
        if (res.ok) return res;
        const retryable = res.status === 429 || res.status >= 500;
        if (!retryable || attempt >= retries) {
          throw new HttpError(`HTTP ${res.status} for ${url}`, res.status, url);
        }
      } catch (err) {
        if (err instanceof HttpError || err instanceof RobotsDisallowedError) throw err;
        if (attempt >= retries) {
          const reason = err instanceof Error ? err.message : String(err);
          throw new HttpError(`Request failed for ${url}: ${reason}`, null, url);
        }
      }
      attempt += 1;
      await sleep(attempt * 2000);
    }
  }

  return {
    async getText(url, opts) {
      const res = await request(url, 'text/html,application/xhtml+xml,*/*;q=0.8', opts);
      return res.text();
    },
    async getJson<T>(url: string, opts?: RequestOptions) {
      const res = await request(url, 'application/json,*/*;q=0.8', opts);
      const text = await res.text();
      try {
        return JSON.parse(text) as T;
      } catch {
        throw new HttpError(`Invalid JSON from ${url}`, res.status, url);
      }
    },
    get requestCount() {
      return requestCount;
    },
  };
}

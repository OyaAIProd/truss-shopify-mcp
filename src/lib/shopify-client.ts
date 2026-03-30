/**
 * Shopify Admin REST API client with rate limiting.
 *
 * Shopify uses a leaky bucket algorithm: 40 requests/minute max, with a
 * 2 req/s leak rate. The X-Shopify-Shop-Api-Call-Limit header tells us
 * current bucket state (e.g., "32/40"). On 429, we respect Retry-After.
 */

import type { RateLimitState } from '../types.js';
import { getConfig } from './config.js';

const API_VERSION = '2024-01';

const rateLimitState: RateLimitState = {
  available: 40,
  maximum: 40,
  lastUpdated: Date.now(),
};

/**
 * Parse the X-Shopify-Shop-Api-Call-Limit header.
 * Format: "used/maximum" (e.g., "32/40")
 */
function parseCallLimit(header: string | null): { used: number; maximum: number } | null {
  if (!header) return null;
  const parts = header.split('/');
  if (parts.length !== 2) return null;
  const used = parseInt(parts[0], 10);
  const maximum = parseInt(parts[1], 10);
  if (isNaN(used) || isNaN(maximum)) return null;
  return { used, maximum };
}

/**
 * Update local rate limit state from response headers.
 */
function updateRateLimit(response: Response): void {
  const limitHeader = response.headers.get('x-shopify-shop-api-call-limit');
  const parsed = parseCallLimit(limitHeader);
  if (parsed) {
    rateLimitState.available = parsed.maximum - parsed.used;
    rateLimitState.maximum = parsed.maximum;
    rateLimitState.lastUpdated = Date.now();
  }
}

/**
 * Wait if we're close to the rate limit.
 * Shopify leaks 2 requests/second, so waiting 500ms frees 1 slot.
 */
async function waitForCapacity(): Promise<void> {
  // Estimate current available based on time elapsed since last update
  const elapsed = Date.now() - rateLimitState.lastUpdated;
  const leaked = Math.floor(elapsed / 500); // 2 req/s = 1 per 500ms
  const estimated = Math.min(rateLimitState.maximum, rateLimitState.available + leaked);

  if (estimated <= 2) {
    // Wait for slots to free up — 1 second should give us ~2 slots
    const waitMs = Math.max(1000, (3 - estimated) * 500);
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
}

function getBaseUrl(): string {
  const config = getConfig();
  return `https://${config.shopifyStore}.myshopify.com/admin/api/${API_VERSION}`;
}

function getHeaders(): Record<string, string> {
  const config = getConfig();
  return {
    'X-Shopify-Access-Token': config.shopifyAccessToken,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
}

export interface ShopifyRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  params?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
}

/**
 * Make a request to the Shopify Admin REST API with automatic rate limiting
 * and 429 retry handling.
 */
export async function shopifyRequest<T>(
  endpoint: string,
  options: ShopifyRequestOptions = {}
): Promise<T> {
  const { method = 'GET', params, body } = options;

  // Pre-flight rate limit check
  await waitForCapacity();

  // Build URL
  let url = `${getBaseUrl()}/${endpoint}.json`;
  if (params) {
    const searchParams = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) {
        searchParams.set(key, String(value));
      }
    }
    const qs = searchParams.toString();
    if (qs) {
      url += `?${qs}`;
    }
  }

  const headers = getHeaders();
  const fetchOptions: RequestInit = {
    method,
    headers,
    signal: AbortSignal.timeout(30000),
  };

  if (body && (method === 'POST' || method === 'PUT')) {
    fetchOptions.body = JSON.stringify(body);
  }

  // Retry loop for 429s
  const maxRetries = 3;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await fetch(url, fetchOptions);

    // Always update rate limit state from headers
    updateRateLimit(response);

    if (response.status === 429) {
      if (attempt >= maxRetries) {
        throw new Error('Shopify rate limit exceeded after maximum retries. Try again later.');
      }

      // Respect Retry-After header, default to 2 seconds
      const retryAfter = response.headers.get('retry-after');
      const waitMs = retryAfter ? parseFloat(retryAfter) * 1000 : 2000;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      continue;
    }

    if (!response.ok) {
      const errorBody = await response.text().catch(() => 'Unknown error');
      throw new Error(`Shopify API error ${response.status}: ${errorBody}`);
    }

    // DELETE often returns empty body
    if (response.status === 204 || response.headers.get('content-length') === '0') {
      return {} as T;
    }

    const data = (await response.json()) as T;
    return data;
  }

  // Should never reach here, but satisfy TypeScript
  throw new Error('Shopify request failed after retries');
}

/**
 * Get current rate limit state for diagnostics.
 */
export function getRateLimitState(): RateLimitState {
  return { ...rateLimitState };
}

/**
 * Validate that Shopify credentials are configured.
 */
export function validateShopifyConfig(): { valid: boolean; error?: string } {
  const config = getConfig();

  if (!config.shopifyStore) {
    return {
      valid: false,
      error: 'SHOPIFY_STORE environment variable is not set. Set it to your store subdomain (e.g., "my-store" from my-store.myshopify.com).',
    };
  }

  if (!config.shopifyAccessToken) {
    return {
      valid: false,
      error: 'SHOPIFY_ACCESS_TOKEN environment variable is not set. Create a custom app in your Shopify admin to get an access token.',
    };
  }

  return { valid: true };
}

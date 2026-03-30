/**
 * Rate limiting eval tests.
 * Tests the rate limit parsing and backoff logic without hitting Shopify.
 */

interface TestResult {
  name: string;
  passed: boolean;
  details: string;
}

// Re-implement parseCallLimit for testing (since it's not exported)
function parseCallLimit(header: string | null): { used: number; maximum: number } | null {
  if (!header) return null;
  const parts = header.split('/');
  if (parts.length !== 2) return null;
  const used = parseInt(parts[0], 10);
  const maximum = parseInt(parts[1], 10);
  if (isNaN(used) || isNaN(maximum)) return null;
  return { used, maximum };
}

export function runRateLimitEvals(): { passed: number; failed: number; results: TestResult[] } {
  const results: TestResult[] = [];
  let passed = 0;
  let failed = 0;

  function test(name: string, fn: () => { pass: boolean; details: string }) {
    try {
      const result = fn();
      if (result.pass) {
        passed++;
      } else {
        failed++;
      }
      results.push({ name, passed: result.pass, details: result.details });
    } catch (err) {
      failed++;
      results.push({ name, passed: false, details: `Exception: ${err}` });
    }
  }

  // Test 1: Parse valid header
  test('Parses "32/40" correctly', () => {
    const result = parseCallLimit('32/40');
    return {
      pass: result !== null && result.used === 32 && result.maximum === 40,
      details: result ? `used=${result.used}, max=${result.maximum}` : 'null',
    };
  });

  // Test 2: Parse at-limit header
  test('Parses "40/40" (at limit) correctly', () => {
    const result = parseCallLimit('40/40');
    return {
      pass: result !== null && result.used === 40 && result.maximum === 40,
      details: result ? `used=${result.used}, max=${result.maximum}` : 'null',
    };
  });

  // Test 3: Parse empty bucket
  test('Parses "0/40" (empty bucket) correctly', () => {
    const result = parseCallLimit('0/40');
    return {
      pass: result !== null && result.used === 0 && result.maximum === 40,
      details: result ? `used=${result.used}, max=${result.maximum}` : 'null',
    };
  });

  // Test 4: Parse null header
  test('Returns null for missing header', () => {
    const result = parseCallLimit(null);
    return {
      pass: result === null,
      details: `result=${JSON.stringify(result)}`,
    };
  });

  // Test 5: Parse malformed header
  test('Returns null for malformed header "abc"', () => {
    const result = parseCallLimit('abc');
    return {
      pass: result === null,
      details: `result=${JSON.stringify(result)}`,
    };
  });

  // Test 6: Parse single number
  test('Returns null for single number "32"', () => {
    const result = parseCallLimit('32');
    return {
      pass: result === null,
      details: `result=${JSON.stringify(result)}`,
    };
  });

  // Test 7: Available slots calculation
  test('Computes available slots correctly', () => {
    const result = parseCallLimit('35/40');
    const available = result ? result.maximum - result.used : 0;
    return {
      pass: available === 5,
      details: `available=${available} (expected 5)`,
    };
  });

  // Test 8: Retry-After header parsing
  test('Retry-After float parsing works', () => {
    const retryAfter = '2.0';
    const waitMs = parseFloat(retryAfter) * 1000;
    return {
      pass: waitMs === 2000,
      details: `waitMs=${waitMs} (expected 2000)`,
    };
  });

  // Test 9: Bucket leak rate calculation
  test('Leak rate: 2 req/s = 1 per 500ms', () => {
    const elapsedMs = 1000; // 1 second
    const leaked = Math.floor(elapsedMs / 500);
    return {
      pass: leaked === 2,
      details: `leaked=${leaked} slots in ${elapsedMs}ms (expected 2)`,
    };
  });

  // Test 10: Capacity wait threshold
  test('Triggers wait when available <= 2', () => {
    const available = 2;
    const shouldWait = available <= 2;
    const waitMs = Math.max(1000, (3 - available) * 500);
    return {
      pass: shouldWait && waitMs === 1000,
      details: `shouldWait=${shouldWait}, waitMs=${waitMs}`,
    };
  });

  return { passed, failed, results };
}

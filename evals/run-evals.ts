import { runProductEvals } from './eval-products.js';
import { runAnalyticsEvals } from './eval-analytics.js';
import { runRateLimitEvals } from './eval-rate-limit.js';

console.log('========================================');
console.log('  Shopify MCP — Evaluation Suite');
console.log('========================================\n');

// ── Product Evals ───────────────────────────────────────────────────

console.log('--- Product / Order Mock Evals ---\n');

const productResults = runProductEvals();

for (const r of productResults.results) {
  const icon = r.passed ? 'PASS' : 'FAIL';
  console.log(`  [${icon}] ${r.name}`);
  console.log(`         ${r.details}`);
}

console.log(`\n  Products: ${productResults.passed}/${productResults.passed + productResults.failed} passed\n`);

// ── Analytics Evals ─────────────────────────────────────────────────

console.log('--- Analytics Evals ---\n');

const analyticsResults = runAnalyticsEvals();

for (const r of analyticsResults.results) {
  const icon = r.passed ? 'PASS' : 'FAIL';
  console.log(`  [${icon}] ${r.name}`);
  console.log(`         ${r.details}`);
}

console.log(`\n  Analytics: ${analyticsResults.passed}/${analyticsResults.passed + analyticsResults.failed} passed\n`);

// ── Rate Limit Evals ────────────────────────────────────────────────

console.log('--- Rate Limit Evals ---\n');

const rateLimitResults = runRateLimitEvals();

for (const r of rateLimitResults.results) {
  const icon = r.passed ? 'PASS' : 'FAIL';
  console.log(`  [${icon}] ${r.name}`);
  console.log(`         ${r.details}`);
}

console.log(`\n  Rate Limit: ${rateLimitResults.passed}/${rateLimitResults.passed + rateLimitResults.failed} passed\n`);

// ── Summary ─────────────────────────────────────────────────────────

const totalPassed = productResults.passed + analyticsResults.passed + rateLimitResults.passed;
const totalFailed = productResults.failed + analyticsResults.failed + rateLimitResults.failed;
const total = totalPassed + totalFailed;

console.log('========================================');
console.log(`  TOTAL: ${totalPassed}/${total} passed`);

if (totalFailed > 0) {
  console.log(`  ${totalFailed} failure(s)`);
}

console.log('========================================');

process.exit(totalFailed > 0 ? 1 : 0);

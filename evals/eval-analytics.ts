/**
 * Analytics computation eval tests.
 * Validates store metrics and sales report calculations.
 */

import { computeStoreMetrics, computeSalesReport } from '../src/lib/analytics.js';
import type { ShopifyOrder } from '../src/types.js';
import { makeMockOrder } from './eval-products.js';

interface TestResult {
  name: string;
  passed: boolean;
  details: string;
}

function makeOrdersForPeriod(count: number, daysAgo: number = 0): ShopifyOrder[] {
  const orders: ShopifyOrder[] = [];
  for (let i = 0; i < count; i++) {
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    date.setHours(date.getHours() - i); // spread across hours

    orders.push(
      makeMockOrder({
        id: 6001 + i,
        name: `#${1001 + i}`,
        created_at: date.toISOString(),
        total_price: ((i + 1) * 25).toFixed(2),
        line_items: [
          {
            id: 8001 + i,
            variant_id: 2001,
            title: i % 2 === 0 ? 'Widget A' : 'Widget B',
            quantity: i + 1,
            sku: `WDG-${String(i).padStart(3, '0')}`,
            variant_title: null,
            vendor: 'Test Vendor',
            fulfillment_service: 'manual',
            product_id: 1001,
            requires_shipping: true,
            taxable: true,
            gift_card: false,
            name: i % 2 === 0 ? 'Widget A' : 'Widget B',
            price: '25.00',
            total_discount: '0.00',
          },
        ],
      })
    );
  }
  return orders;
}

export function runAnalyticsEvals(): { passed: number; failed: number; results: TestResult[] } {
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

  // Test 1: Store metrics with today's orders
  test('Store metrics counts today orders', () => {
    const orders = makeOrdersForPeriod(5, 0);
    const metrics = computeStoreMetrics(orders, 'today');
    return {
      pass: metrics.total_orders === 5,
      details: `total_orders=${metrics.total_orders} (expected 5)`,
    };
  });

  // Test 2: Revenue calculation
  test('Store metrics revenue sums correctly', () => {
    const orders = makeOrdersForPeriod(4, 0);
    const metrics = computeStoreMetrics(orders, 'today');
    // Orders have prices: 25, 50, 75, 100 = 250
    const expectedRevenue = 25 + 50 + 75 + 100;
    return {
      pass: metrics.total_revenue === expectedRevenue,
      details: `revenue=$${metrics.total_revenue} (expected $${expectedRevenue})`,
    };
  });

  // Test 3: Average order value
  test('Average order value computed correctly', () => {
    const orders = makeOrdersForPeriod(4, 0);
    const metrics = computeStoreMetrics(orders, 'today');
    const expected = (25 + 50 + 75 + 100) / 4;
    return {
      pass: metrics.average_order_value === expected,
      details: `aov=$${metrics.average_order_value} (expected $${expected})`,
    };
  });

  // Test 4: Top products extraction
  test('Top products ranked by revenue', () => {
    const orders = makeOrdersForPeriod(6, 0);
    const metrics = computeStoreMetrics(orders, 'today');
    return {
      pass: metrics.top_products.length > 0 && metrics.top_products.length <= 10,
      details: `top products: ${metrics.top_products.map((p) => `${p.title}($${p.revenue})`).join(', ')}`,
    };
  });

  // Test 5: Week period includes past 7 days
  test('Week period filters correctly', () => {
    const recentOrders = makeOrdersForPeriod(3, 2); // 2 days ago
    const oldOrders = makeOrdersForPeriod(2, 15); // 15 days ago
    const allOrders = [...recentOrders, ...oldOrders];
    const metrics = computeStoreMetrics(allOrders, 'week');
    return {
      pass: metrics.total_orders === 3,
      details: `week orders=${metrics.total_orders} (expected 3, excluded ${oldOrders.length} older)`,
    };
  });

  // Test 6: Empty orders
  test('Handles zero orders gracefully', () => {
    const metrics = computeStoreMetrics([], 'month');
    return {
      pass: metrics.total_orders === 0 && metrics.total_revenue === 0 && metrics.average_order_value === 0,
      details: `orders=${metrics.total_orders}, revenue=$${metrics.total_revenue}, aov=$${metrics.average_order_value}`,
    };
  });

  // Test 7: Sales report with day grouping
  test('Sales report groups by day', () => {
    const orders = makeOrdersForPeriod(5, 0);
    const report = computeSalesReport(orders, 'week', 'day');
    return {
      pass: report.grouped_data.length > 0 && report.group_by === 'day',
      details: `groups=${report.grouped_data.length}, group_by=${report.group_by}`,
    };
  });

  // Test 8: Sales report with product grouping
  test('Sales report groups by product', () => {
    const orders = makeOrdersForPeriod(6, 0);
    const report = computeSalesReport(orders, 'week', 'product');
    const productNames = report.grouped_data.map((g) => g.group_key);
    return {
      pass: productNames.includes('Widget A') && productNames.includes('Widget B'),
      details: `products: [${productNames.join(', ')}]`,
    };
  });

  // Test 9: Sales report comparison
  test('Sales report includes comparison data', () => {
    const orders = [
      ...makeOrdersForPeriod(3, 0),
      ...makeOrdersForPeriod(2, 10),
    ];
    const report = computeSalesReport(orders, 'week', 'day', 'previous_period');
    return {
      pass: report.comparison !== undefined && report.comparison.period === 'Previous period',
      details: report.comparison
        ? `comparison: revenue=$${report.comparison.total_revenue}, change=${report.comparison.revenue_change_pct}%`
        : 'comparison missing',
    };
  });

  // Test 10: Orders by status
  test('Orders grouped by financial status', () => {
    const orders = [
      ...makeOrdersForPeriod(3, 0),
      makeMockOrder({ id: 9999, created_at: new Date().toISOString(), financial_status: 'refunded', total_price: '10.00' }),
    ];
    const metrics = computeStoreMetrics(orders, 'today');
    return {
      pass: metrics.orders_by_status['paid'] !== undefined && metrics.orders_by_status['refunded'] === 1,
      details: `statuses: ${JSON.stringify(metrics.orders_by_status)}`,
    };
  });

  return { passed, failed, results };
}

/**
 * Analytics aggregation for Shopify store data.
 * Computes metrics from orders and products fetched via the API.
 */

import type {
  ShopifyOrder,
  StoreMetrics,
  SalesReportData,
  AnalyticsPeriod,
  GroupBy,
  CompareTo,
} from '../types.js';

function getPeriodDates(period: AnalyticsPeriod): { start: Date; end: Date; label: string } {
  const now = new Date();
  const end = new Date(now);

  switch (period) {
    case 'today': {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      return { start, end, label: 'Today' };
    }
    case 'week': {
      const start = new Date(now);
      start.setDate(now.getDate() - 7);
      return { start, end, label: 'Last 7 days' };
    }
    case 'month': {
      const start = new Date(now);
      start.setDate(now.getDate() - 30);
      return { start, end, label: 'Last 30 days' };
    }
    case 'quarter': {
      const start = new Date(now);
      start.setDate(now.getDate() - 90);
      return { start, end, label: 'Last 90 days' };
    }
  }
}

function getComparisonDates(
  period: AnalyticsPeriod,
  compareTo: CompareTo
): { start: Date; end: Date; label: string } {
  const current = getPeriodDates(period);
  const durationMs = current.end.getTime() - current.start.getTime();

  if (compareTo === 'previous_period') {
    const end = new Date(current.start);
    const start = new Date(end.getTime() - durationMs);
    return { start, end, label: 'Previous period' };
  }

  // last_year
  const start = new Date(current.start);
  start.setFullYear(start.getFullYear() - 1);
  const end = new Date(current.end);
  end.setFullYear(end.getFullYear() - 1);
  return { start, end, label: 'Same period last year' };
}

function filterOrdersByDateRange(orders: ShopifyOrder[], start: Date, end: Date): ShopifyOrder[] {
  return orders.filter((o) => {
    const d = new Date(o.created_at);
    return d >= start && d <= end;
  });
}

export function computeStoreMetrics(
  orders: ShopifyOrder[],
  period: AnalyticsPeriod
): StoreMetrics {
  const dates = getPeriodDates(period);
  const filtered = filterOrdersByDateRange(orders, dates.start, dates.end);

  const totalRevenue = filtered.reduce((sum, o) => sum + parseFloat(o.total_price), 0);
  const averageOrderValue = filtered.length > 0 ? totalRevenue / filtered.length : 0;

  // Top products by quantity sold
  const productMap = new Map<string, { quantity: number; revenue: number }>();
  for (const order of filtered) {
    for (const item of order.line_items) {
      const key = item.title;
      const existing = productMap.get(key) || { quantity: 0, revenue: 0 };
      existing.quantity += item.quantity;
      existing.revenue += parseFloat(item.price) * item.quantity;
      productMap.set(key, existing);
    }
  }

  const topProducts = Array.from(productMap.entries())
    .map(([title, data]) => ({
      title,
      quantity_sold: data.quantity,
      revenue: Math.round(data.revenue * 100) / 100,
    }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 10);

  // Orders by status
  const ordersByStatus: Record<string, number> = {};
  for (const order of filtered) {
    const status = order.financial_status || 'unknown';
    ordersByStatus[status] = (ordersByStatus[status] || 0) + 1;
  }

  return {
    period: dates.label,
    total_orders: filtered.length,
    total_revenue: Math.round(totalRevenue * 100) / 100,
    average_order_value: Math.round(averageOrderValue * 100) / 100,
    top_products: topProducts,
    orders_by_status: ordersByStatus,
  };
}

function getGroupKey(date: Date, groupBy: GroupBy, productTitle?: string): string {
  if (groupBy === 'product') return productTitle || 'Unknown';
  if (groupBy === 'day') return date.toISOString().split('T')[0];
  // week: use ISO week start (Monday)
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  return `week_of_${d.toISOString().split('T')[0]}`;
}

export function computeSalesReport(
  orders: ShopifyOrder[],
  period: AnalyticsPeriod,
  groupBy: GroupBy = 'day',
  compareTo?: CompareTo
): SalesReportData {
  const dates = getPeriodDates(period);
  const filtered = filterOrdersByDateRange(orders, dates.start, dates.end);

  const totalRevenue = filtered.reduce((sum, o) => sum + parseFloat(o.total_price), 0);
  const avgOrderValue = filtered.length > 0 ? totalRevenue / filtered.length : 0;

  // Grouped data
  const groupMap = new Map<string, { revenue: number; orders: number }>();
  for (const order of filtered) {
    const orderDate = new Date(order.created_at);

    if (groupBy === 'product') {
      // Group by product
      for (const item of order.line_items) {
        const key = getGroupKey(orderDate, groupBy, item.title);
        const existing = groupMap.get(key) || { revenue: 0, orders: 0 };
        existing.revenue += parseFloat(item.price) * item.quantity;
        existing.orders += 1;
        groupMap.set(key, existing);
      }
    } else {
      // Group by time period
      const key = getGroupKey(orderDate, groupBy);
      const existing = groupMap.get(key) || { revenue: 0, orders: 0 };
      existing.revenue += parseFloat(order.total_price);
      existing.orders += 1;
      groupMap.set(key, existing);
    }
  }

  const groupedData = Array.from(groupMap.entries())
    .map(([group_key, data]) => ({
      group_key,
      revenue: Math.round(data.revenue * 100) / 100,
      orders: data.orders,
      average_order_value: data.orders > 0 ? Math.round((data.revenue / data.orders) * 100) / 100 : 0,
    }))
    .sort((a, b) => (groupBy === 'product' ? b.revenue - a.revenue : a.group_key.localeCompare(b.group_key)));

  // Top products
  const productMap = new Map<string, { quantity: number; revenue: number }>();
  for (const order of filtered) {
    for (const item of order.line_items) {
      const existing = productMap.get(item.title) || { quantity: 0, revenue: 0 };
      existing.quantity += item.quantity;
      existing.revenue += parseFloat(item.price) * item.quantity;
      productMap.set(item.title, existing);
    }
  }

  const topProducts = Array.from(productMap.entries())
    .map(([title, data]) => ({
      title,
      quantity_sold: data.quantity,
      revenue: Math.round(data.revenue * 100) / 100,
    }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 10);

  // Comparison data
  let comparison: SalesReportData['comparison'];
  if (compareTo) {
    const compDates = getComparisonDates(period, compareTo);
    const compOrders = filterOrdersByDateRange(orders, compDates.start, compDates.end);
    const compRevenue = compOrders.reduce((sum, o) => sum + parseFloat(o.total_price), 0);

    comparison = {
      period: compDates.label,
      total_revenue: Math.round(compRevenue * 100) / 100,
      total_orders: compOrders.length,
      revenue_change_pct:
        compRevenue > 0
          ? Math.round(((totalRevenue - compRevenue) / compRevenue) * 10000) / 100
          : totalRevenue > 0
            ? 100
            : 0,
      orders_change_pct:
        compOrders.length > 0
          ? Math.round(((filtered.length - compOrders.length) / compOrders.length) * 10000) / 100
          : filtered.length > 0
            ? 100
            : 0,
    };
  }

  return {
    period: dates.label,
    compare_to: compareTo,
    group_by: groupBy,
    total_revenue: Math.round(totalRevenue * 100) / 100,
    total_orders: filtered.length,
    average_order_value: Math.round(avgOrderValue * 100) / 100,
    grouped_data: groupedData,
    comparison,
    top_products: topProducts,
  };
}

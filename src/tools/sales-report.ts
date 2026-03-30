import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { shopifyRequest, validateShopifyConfig } from '../lib/shopify-client.js';
import { computeSalesReport } from '../lib/analytics.js';
import { requirePro } from '../lib/license.js';
import { recordToolUsage } from '../lib/usage.js';
import type { ShopifyOrder, AnalyticsPeriod, GroupBy, CompareTo } from '../types.js';

export function registerSalesReport(server: McpServer): void {
  server.tool(
    'sales_report',
    'Detailed sales analytics with grouping, period comparison, and top products breakdown. Pro feature ($25/mo).',
    {
      period: z
        .enum(['today', 'week', 'month', 'quarter'])
        .describe('Time period for the report'),
      compare_to: z
        .enum(['previous_period', 'last_year'])
        .optional()
        .describe('Compare against previous period or same period last year'),
      group_by: z
        .enum(['day', 'week', 'product'])
        .optional()
        .describe('Group results by day, week, or product (default: day)'),
    },
    async ({ period, compare_to, group_by }) => {
      const configCheck = validateShopifyConfig();
      if (!configCheck.valid) {
        return {
          content: [{ type: 'text' as const, text: JSON.stringify({ error: configCheck.error }) }],
        };
      }

      await requirePro();

      // Determine how far back we need to fetch orders
      // If comparing, we need orders from the comparison period too
      const sinceDate = new Date();
      const daysByPeriod: Record<AnalyticsPeriod, number> = {
        today: 1,
        week: 7,
        month: 30,
        quarter: 90,
      };
      let daysBack = daysByPeriod[period];

      if (compare_to === 'previous_period') {
        daysBack *= 2; // Need double the range for previous period
      } else if (compare_to === 'last_year') {
        daysBack = 365 + daysByPeriod[period]; // Need last year's data
      }

      sinceDate.setDate(sinceDate.getDate() - daysBack);

      // Fetch all orders in range (may need pagination for large stores)
      const data = await shopifyRequest<{ orders: ShopifyOrder[] }>('orders', {
        params: {
          limit: 250,
          status: 'any',
          created_at_min: sinceDate.toISOString(),
        },
      });

      recordToolUsage('sales_report');

      const selectedGroupBy: GroupBy = group_by || 'day';
      const selectedCompareTo: CompareTo | undefined = compare_to;

      const report = computeSalesReport(data.orders, period, selectedGroupBy, selectedCompareTo);

      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({ report }, null, 2),
          },
        ],
      };
    }
  );
}

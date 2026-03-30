import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { shopifyRequest, validateShopifyConfig } from '../lib/shopify-client.js';
import { computeStoreMetrics } from '../lib/analytics.js';
import { recordToolUsage, checkUsageQuota } from '../lib/usage.js';
import type { ShopifyOrder, AnalyticsPeriod } from '../types.js';

export function registerStoreAnalytics(server: McpServer): void {
  server.tool(
    'store_analytics',
    'Basic store metrics: total orders, revenue, average order value, top products, orders by status. Free tier: 10 operations/day.',
    {
      period: z
        .enum(['today', 'week', 'month', 'quarter'])
        .optional()
        .describe('Time period for analytics (default: month)'),
    },
    async ({ period }) => {
      const configCheck = validateShopifyConfig();
      if (!configCheck.valid) {
        return {
          content: [{ type: 'text' as const, text: JSON.stringify({ error: configCheck.error }) }],
        };
      }

      const quota = await checkUsageQuota();
      if (!quota.allowed) {
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({
                error: `Free tier daily limit reached (${quota.limit} operations/day). Upgrade to Pro for unlimited.`,
                upgrade_url: 'https://buy.stripe.com/truss-shopify-pro',
                remaining: 0,
                resets_at: 'midnight UTC',
              }),
            },
          ],
        };
      }

      const selectedPeriod: AnalyticsPeriod = period || 'month';

      // Fetch orders for the period (fetch up to 250 for analytics)
      const sinceDate = new Date();
      switch (selectedPeriod) {
        case 'today':
          sinceDate.setHours(0, 0, 0, 0);
          break;
        case 'week':
          sinceDate.setDate(sinceDate.getDate() - 7);
          break;
        case 'month':
          sinceDate.setDate(sinceDate.getDate() - 30);
          break;
        case 'quarter':
          sinceDate.setDate(sinceDate.getDate() - 90);
          break;
      }

      const data = await shopifyRequest<{ orders: ShopifyOrder[] }>('orders', {
        params: {
          limit: 250,
          status: 'any',
          created_at_min: sinceDate.toISOString(),
        },
      });

      recordToolUsage('store_analytics');

      const metrics = computeStoreMetrics(data.orders, selectedPeriod);

      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(
              {
                metrics,
                quota: { remaining: quota.remaining - 1, limit: quota.limit, tier: quota.tier },
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );
}

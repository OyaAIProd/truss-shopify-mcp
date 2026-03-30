import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { shopifyRequest, validateShopifyConfig } from '../lib/shopify-client.js';
import { recordToolUsage, checkUsageQuota } from '../lib/usage.js';
import type { ShopifyOrder } from '../types.js';

export function registerListOrders(server: McpServer): void {
  server.tool(
    'list_orders',
    'List recent Shopify orders with filters by status and date range. Free tier: 10 operations/day.',
    {
      status: z
        .enum(['open', 'closed', 'cancelled', 'any'])
        .optional()
        .describe('Order status filter (default: any)'),
      since: z
        .string()
        .optional()
        .describe('Only orders created after this ISO date (e.g., "2024-01-01")'),
      limit: z.number().min(1).max(250).optional().describe('Number of orders to return (max 250, default 50)'),
    },
    async ({ status, since, limit }) => {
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

      const params: Record<string, string | number | boolean | undefined> = {
        limit: limit || 50,
        status: status || 'any',
        fields:
          'id,name,email,created_at,financial_status,fulfillment_status,total_price,currency,line_items,customer,tags',
      };

      if (since) {
        params.created_at_min = since;
      }

      const data = await shopifyRequest<{ orders: ShopifyOrder[] }>('orders', { params });
      recordToolUsage('list_orders');

      const orders = data.orders.map((o) => ({
        id: o.id,
        name: o.name,
        email: o.email,
        created_at: o.created_at,
        financial_status: o.financial_status,
        fulfillment_status: o.fulfillment_status,
        total_price: o.total_price,
        currency: o.currency,
        item_count: o.line_items.reduce((sum, li) => sum + li.quantity, 0),
        line_items: o.line_items.map((li) => ({
          title: li.title,
          quantity: li.quantity,
          price: li.price,
          sku: li.sku,
        })),
        customer_name: o.customer
          ? `${o.customer.first_name || ''} ${o.customer.last_name || ''}`.trim()
          : null,
        tags: o.tags,
      }));

      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(
              {
                orders,
                count: orders.length,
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

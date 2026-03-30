import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { shopifyRequest, validateShopifyConfig } from '../lib/shopify-client.js';
import { recordToolUsage, checkUsageQuota } from '../lib/usage.js';
import type { ShopifyOrder } from '../types.js';

export function registerGetOrder(server: McpServer): void {
  server.tool(
    'get_order',
    'Get full order details including line items, customer info, fulfillment status, and shipping. Free tier: 10 operations/day.',
    {
      order_id: z.string().describe('Shopify order ID'),
    },
    async ({ order_id }) => {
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

      const data = await shopifyRequest<{ order: ShopifyOrder }>(`orders/${order_id}`);
      recordToolUsage('get_order');

      const order = data.order;

      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(
              {
                order: {
                  id: order.id,
                  name: order.name,
                  email: order.email,
                  created_at: order.created_at,
                  updated_at: order.updated_at,
                  closed_at: order.closed_at,
                  cancelled_at: order.cancelled_at,
                  financial_status: order.financial_status,
                  fulfillment_status: order.fulfillment_status,
                  total_price: order.total_price,
                  subtotal_price: order.subtotal_price,
                  total_tax: order.total_tax,
                  total_discounts: order.total_discounts,
                  currency: order.currency,
                  note: order.note,
                  tags: order.tags,
                  customer: order.customer
                    ? {
                        id: order.customer.id,
                        email: order.customer.email,
                        name: `${order.customer.first_name || ''} ${order.customer.last_name || ''}`.trim(),
                        orders_count: order.customer.orders_count,
                        total_spent: order.customer.total_spent,
                      }
                    : null,
                  line_items: order.line_items.map((li) => ({
                    id: li.id,
                    title: li.title,
                    variant_title: li.variant_title,
                    quantity: li.quantity,
                    price: li.price,
                    sku: li.sku,
                    total_discount: li.total_discount,
                    vendor: li.vendor,
                    requires_shipping: li.requires_shipping,
                  })),
                  fulfillments: order.fulfillments.map((f) => ({
                    id: f.id,
                    status: f.status,
                    tracking_company: f.tracking_company,
                    tracking_number: f.tracking_number,
                    tracking_url: f.tracking_url,
                    created_at: f.created_at,
                    item_count: f.line_items.length,
                  })),
                  shipping_address: order.shipping_address,
                  billing_address: order.billing_address,
                },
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

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { shopifyRequest, validateShopifyConfig } from '../lib/shopify-client.js';
import { requirePro } from '../lib/license.js';
import { recordToolUsage } from '../lib/usage.js';
import type { ShopifyOrder, ShopifyFulfillment, InventoryLocation } from '../types.js';

export function registerFulfillOrder(server: McpServer): void {
  server.tool(
    'fulfill_order',
    'Create a fulfillment for an order with tracking information. Pro feature ($25/mo).',
    {
      order_id: z.string().describe('Shopify order ID to fulfill'),
      tracking_number: z.string().describe('Shipping tracking number'),
      tracking_company: z
        .string()
        .describe('Shipping carrier (e.g., "USPS", "UPS", "FedEx", "DHL")'),
      line_items: z
        .array(
          z.object({
            id: z.number().describe('Line item ID'),
            quantity: z.number().optional().describe('Quantity to fulfill (defaults to full quantity)'),
          })
        )
        .optional()
        .describe('Specific line items to fulfill (fulfills all if omitted)'),
    },
    async ({ order_id, tracking_number, tracking_company, line_items }) => {
      const configCheck = validateShopifyConfig();
      if (!configCheck.valid) {
        return {
          content: [{ type: 'text' as const, text: JSON.stringify({ error: configCheck.error }) }],
        };
      }

      await requirePro();

      // Get the order to find unfulfilled items and location
      const orderData = await shopifyRequest<{ order: ShopifyOrder }>(`orders/${order_id}`);
      const order = orderData.order;

      // Get primary location for fulfillment
      const locData = await shopifyRequest<{ locations: InventoryLocation[] }>('locations');
      const primaryLocation = locData.locations.find((l) => l.active);

      if (!primaryLocation) {
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({ error: 'No active inventory location found' }),
            },
          ],
        };
      }

      // Build fulfillment payload
      const fulfillmentLineItems = line_items
        ? line_items.map((li) => ({ id: li.id, quantity: li.quantity }))
        : order.line_items.map((li) => ({ id: li.id }));

      const fulfillmentPayload = {
        fulfillment: {
          location_id: primaryLocation.id,
          tracking_number,
          tracking_company,
          line_items: fulfillmentLineItems,
          notify_customer: true,
        },
      };

      const data = await shopifyRequest<{ fulfillment: ShopifyFulfillment }>(
        `orders/${order_id}/fulfillments`,
        {
          method: 'POST',
          body: fulfillmentPayload,
        }
      );

      recordToolUsage('fulfill_order');

      const fulfillment = data.fulfillment;

      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(
              {
                success: true,
                fulfillment: {
                  id: fulfillment.id,
                  order_id: fulfillment.order_id,
                  status: fulfillment.status,
                  tracking_company: fulfillment.tracking_company,
                  tracking_number: fulfillment.tracking_number,
                  tracking_url: fulfillment.tracking_url,
                  items_fulfilled: fulfillment.line_items.length,
                  created_at: fulfillment.created_at,
                },
                order: {
                  id: order.id,
                  name: order.name,
                  fulfillment_status: 'fulfilled',
                },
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

#!/usr/bin/env node

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

// Tool registrations — Free Tier
import { registerListProducts } from './tools/list-products.js';
import { registerGetProduct } from './tools/get-product.js';
import { registerListOrders } from './tools/list-orders.js';
import { registerGetOrder } from './tools/get-order.js';
import { registerStoreAnalytics } from './tools/store-analytics.js';

// Tool registrations — Pro Tier
import { registerCreateProduct } from './tools/create-product.js';
import { registerUpdateInventory } from './tools/update-inventory.js';
import { registerFulfillOrder } from './tools/fulfill-order.js';
import { registerGenerateDescription } from './tools/generate-description.js';
import { registerSalesReport } from './tools/sales-report.js';

// Lib
import { getLicenseStatus } from './lib/license.js';
import { validateShopifyConfig } from './lib/shopify-client.js';
import { closeDb } from './lib/usage.js';

const server = new McpServer({
  name: '@truss-dev/shopify-mcp',
  version: '1.0.0',
});

// ── Status Tool ─────────────────────────────────────────────────────

server.tool(
  'shopify_status',
  'Check Shopify connection status, store config, and license tier.',
  {},
  async () => {
    const configCheck = validateShopifyConfig();
    const license = await getLicenseStatus();

    return {
      content: [
        {
          type: 'text' as const,
          text: JSON.stringify(
            {
              shopify: {
                configured: configCheck.valid,
                ...(configCheck.valid
                  ? { store: process.env.SHOPIFY_STORE }
                  : { error: configCheck.error }),
                setup_instructions: !configCheck.valid
                  ? {
                      step_1: 'Go to your Shopify admin > Settings > Apps and sales channels > Develop apps',
                      step_2: 'Create a custom app with Admin API access',
                      step_3: 'Grant scopes: read_products, write_products, read_orders, write_orders, read_inventory, write_inventory, read_locations, read_fulfillments, write_fulfillments',
                      step_4: 'Install the app and copy the Admin API access token',
                      step_5: 'Set env vars: SHOPIFY_STORE=your-store-subdomain SHOPIFY_ACCESS_TOKEN=shpat_...',
                    }
                  : undefined,
              },
              license: {
                tier: license.tier,
                valid: license.valid,
                expires_at: license.expiresAt,
              },
              ...(license.tier === 'free'
                ? {
                    upgrade_info: {
                      url: 'https://buy.stripe.com/truss-shopify-pro',
                      price: '$25/mo',
                      free_tier: '10 read-only operations/day',
                      pro_features: [
                        'Unlimited operations',
                        'Create products',
                        'Update inventory',
                        'Fulfill orders',
                        'AI product descriptions',
                        'Detailed sales reports with comparisons',
                      ],
                    },
                  }
                : {}),
            },
            null,
            2
          ),
        },
      ],
    };
  }
);

// ── Register Free Tier Tools ────────────────────────────────────────

registerListProducts(server);
registerGetProduct(server);
registerListOrders(server);
registerGetOrder(server);
registerStoreAnalytics(server);

// ── Register Pro Tier Tools ─────────────────────────────────────────

registerCreateProduct(server);
registerUpdateInventory(server);
registerFulfillOrder(server);
registerGenerateDescription(server);
registerSalesReport(server);

// ── Start Server ────────────────────────────────────────────────────

async function main(): Promise<void> {
  const transport = new StdioServerTransport();

  // Clean shutdown
  process.on('SIGINT', () => {
    closeDb();
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    closeDb();
    process.exit(0);
  });

  await server.connect(transport);
}

main().catch((err) => {
  console.error('Fatal error starting MCP server:', err);
  closeDb();
  process.exit(1);
});

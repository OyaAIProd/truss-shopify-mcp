import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { shopifyRequest, validateShopifyConfig } from '../lib/shopify-client.js';
import { recordToolUsage, checkUsageQuota } from '../lib/usage.js';
import type { ShopifyProduct } from '../types.js';

export function registerListProducts(server: McpServer): void {
  server.tool(
    'list_products',
    'List Shopify products with filters. Returns title, status, vendor, variants, and prices. Free tier: 10 operations/day.',
    {
      limit: z.number().min(1).max(250).optional().describe('Number of products to return (max 250, default 50)'),
      status: z.enum(['active', 'archived', 'draft']).optional().describe('Filter by product status'),
      collection_id: z.string().optional().describe('Filter by collection ID'),
    },
    async ({ limit, status, collection_id }) => {
      // Validate config
      const configCheck = validateShopifyConfig();
      if (!configCheck.valid) {
        return {
          content: [{ type: 'text' as const, text: JSON.stringify({ error: configCheck.error }) }],
        };
      }

      // Check quota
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
        status,
        fields: 'id,title,status,vendor,product_type,tags,handle,variants,images,created_at,updated_at',
      };

      if (collection_id) {
        params.collection_id = collection_id;
      }

      const data = await shopifyRequest<{ products: ShopifyProduct[] }>('products', { params });
      recordToolUsage('list_products');

      const products = data.products.map((p) => ({
        id: p.id,
        title: p.title,
        status: p.status,
        vendor: p.vendor,
        product_type: p.product_type,
        tags: p.tags,
        handle: p.handle,
        variant_count: p.variants.length,
        price_range: {
          min: Math.min(...p.variants.map((v) => parseFloat(v.price))),
          max: Math.max(...p.variants.map((v) => parseFloat(v.price))),
        },
        total_inventory: p.variants.reduce((sum, v) => sum + v.inventory_quantity, 0),
        image_count: p.images.length,
        created_at: p.created_at,
        updated_at: p.updated_at,
      }));

      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(
              {
                products,
                count: products.length,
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

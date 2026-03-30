import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { shopifyRequest, validateShopifyConfig } from '../lib/shopify-client.js';
import { recordToolUsage, checkUsageQuota } from '../lib/usage.js';
import type { ShopifyProduct } from '../types.js';

export function registerGetProduct(server: McpServer): void {
  server.tool(
    'get_product',
    'Get full product details including all variants, images, and metafields. Free tier: 10 operations/day.',
    {
      product_id: z.string().describe('Shopify product ID'),
    },
    async ({ product_id }) => {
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

      const data = await shopifyRequest<{ product: ShopifyProduct }>(`products/${product_id}`);
      recordToolUsage('get_product');

      const product = data.product;

      // Also fetch metafields
      let metafields: Array<{ key: string; value: string; namespace: string; type: string }> = [];
      try {
        const metaData = await shopifyRequest<{
          metafields: Array<{ key: string; value: string; namespace: string; type: string }>;
        }>(`products/${product_id}/metafields`);
        metafields = metaData.metafields;
      } catch {
        // Non-fatal -- some stores may not have metafield access
      }

      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(
              {
                product: {
                  id: product.id,
                  title: product.title,
                  body_html: product.body_html,
                  vendor: product.vendor,
                  product_type: product.product_type,
                  status: product.status,
                  tags: product.tags,
                  handle: product.handle,
                  options: product.options,
                  variants: product.variants.map((v) => ({
                    id: v.id,
                    title: v.title,
                    price: v.price,
                    compare_at_price: v.compare_at_price,
                    sku: v.sku,
                    inventory_quantity: v.inventory_quantity,
                    weight: v.weight,
                    weight_unit: v.weight_unit,
                    option1: v.option1,
                    option2: v.option2,
                    option3: v.option3,
                    requires_shipping: v.requires_shipping,
                    taxable: v.taxable,
                  })),
                  images: product.images.map((img) => ({
                    id: img.id,
                    src: img.src,
                    alt: img.alt,
                    width: img.width,
                    height: img.height,
                    position: img.position,
                  })),
                  metafields,
                  created_at: product.created_at,
                  updated_at: product.updated_at,
                  published_at: product.published_at,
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

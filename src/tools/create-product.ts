import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { shopifyRequest, validateShopifyConfig } from '../lib/shopify-client.js';
import { requirePro } from '../lib/license.js';
import { recordToolUsage } from '../lib/usage.js';
import type { ShopifyProduct } from '../types.js';

export function registerCreateProduct(server: McpServer): void {
  server.tool(
    'create_product',
    'Create a new Shopify product with variants and images. Pro feature ($25/mo).',
    {
      title: z.string().describe('Product title'),
      description: z.string().optional().describe('Product description (HTML supported)'),
      vendor: z.string().optional().describe('Product vendor/brand'),
      product_type: z.string().optional().describe('Product type/category'),
      tags: z.array(z.string()).optional().describe('Product tags'),
      variants: z
        .array(
          z.object({
            title: z.string().optional().describe('Variant title (e.g., "Small", "Red")'),
            price: z.string().describe('Variant price (e.g., "29.99")'),
            sku: z.string().optional().describe('SKU'),
            inventory_quantity: z.number().optional().describe('Initial inventory quantity'),
            option1: z.string().optional().describe('Option 1 value (e.g., size)'),
            option2: z.string().optional().describe('Option 2 value (e.g., color)'),
            option3: z.string().optional().describe('Option 3 value'),
            compare_at_price: z.string().optional().describe('Compare-at price for sale display'),
            weight: z.number().optional().describe('Weight in weight_unit'),
            weight_unit: z.string().optional().describe('Weight unit: g, kg, lb, oz'),
            requires_shipping: z.boolean().optional().describe('Requires shipping (default true)'),
            taxable: z.boolean().optional().describe('Is taxable (default true)'),
          })
        )
        .min(1)
        .describe('Product variants (at least one required)'),
      images: z
        .array(
          z.object({
            src: z.string().describe('Image URL'),
            alt: z.string().optional().describe('Alt text for image'),
            position: z.number().optional().describe('Image position (1-based)'),
          })
        )
        .optional()
        .describe('Product images'),
    },
    async ({ title, description, vendor, product_type, tags, variants, images }) => {
      const configCheck = validateShopifyConfig();
      if (!configCheck.valid) {
        return {
          content: [{ type: 'text' as const, text: JSON.stringify({ error: configCheck.error }) }],
        };
      }

      await requirePro();

      const productPayload: Record<string, unknown> = {
        title,
        body_html: description || '',
        vendor: vendor || '',
        product_type: product_type || '',
        tags: tags?.join(', ') || '',
        variants: variants.map((v) => ({
          title: v.title,
          price: v.price,
          sku: v.sku,
          inventory_quantity: v.inventory_quantity,
          option1: v.option1,
          option2: v.option2,
          option3: v.option3,
          compare_at_price: v.compare_at_price,
          weight: v.weight,
          weight_unit: v.weight_unit,
          requires_shipping: v.requires_shipping ?? true,
          taxable: v.taxable ?? true,
        })),
      };

      if (images?.length) {
        productPayload.images = images.map((img) => ({
          src: img.src,
          alt: img.alt,
          position: img.position,
        }));
      }

      const data = await shopifyRequest<{ product: ShopifyProduct }>('products', {
        method: 'POST',
        body: { product: productPayload },
      });

      recordToolUsage('create_product');

      const product = data.product;

      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(
              {
                success: true,
                product: {
                  id: product.id,
                  title: product.title,
                  handle: product.handle,
                  status: product.status,
                  variant_count: product.variants.length,
                  variants: product.variants.map((v) => ({
                    id: v.id,
                    title: v.title,
                    price: v.price,
                    sku: v.sku,
                    inventory_quantity: v.inventory_quantity,
                  })),
                  admin_url: `https://${process.env.SHOPIFY_STORE}.myshopify.com/admin/products/${product.id}`,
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

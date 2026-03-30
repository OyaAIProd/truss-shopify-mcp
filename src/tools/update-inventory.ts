import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { shopifyRequest, validateShopifyConfig } from '../lib/shopify-client.js';
import { requirePro } from '../lib/license.js';
import { recordToolUsage } from '../lib/usage.js';
import type { ShopifyVariant, InventoryLevel, InventoryLocation } from '../types.js';

export function registerUpdateInventory(server: McpServer): void {
  server.tool(
    'update_inventory',
    'Bulk update inventory levels for product variants. Pro feature ($25/mo).',
    {
      updates: z
        .array(
          z.object({
            variant_id: z.number().describe('Variant ID to update inventory for'),
            quantity: z.number().describe('New inventory quantity (absolute, not delta)'),
            location_id: z.number().optional().describe('Inventory location ID (uses primary location if omitted)'),
          })
        )
        .min(1)
        .describe('List of inventory updates'),
    },
    async ({ updates }) => {
      const configCheck = validateShopifyConfig();
      if (!configCheck.valid) {
        return {
          content: [{ type: 'text' as const, text: JSON.stringify({ error: configCheck.error }) }],
        };
      }

      await requirePro();

      // Get locations if we need the primary one
      let primaryLocationId: number | null = null;
      const needsLocation = updates.some((u) => !u.location_id);

      if (needsLocation) {
        const locData = await shopifyRequest<{ locations: InventoryLocation[] }>('locations');
        const active = locData.locations.find((l) => l.active);
        if (active) {
          primaryLocationId = active.id;
        }
      }

      const results: Array<{
        variant_id: number;
        success: boolean;
        previous_quantity?: number;
        new_quantity?: number;
        error?: string;
      }> = [];

      for (const update of updates) {
        try {
          const locationId = update.location_id || primaryLocationId;
          if (!locationId) {
            results.push({
              variant_id: update.variant_id,
              success: false,
              error: 'No location ID provided and could not determine primary location',
            });
            continue;
          }

          // Get the variant to find inventory_item_id
          // We need to find which product this variant belongs to -- use the variant endpoint
          const variantData = await shopifyRequest<{ variant: ShopifyVariant }>(
            `variants/${update.variant_id}`
          );
          const inventoryItemId = variantData.variant.inventory_item_id;
          const previousQuantity = variantData.variant.inventory_quantity;

          // Get current inventory level
          const levelData = await shopifyRequest<{ inventory_levels: InventoryLevel[] }>(
            'inventory_levels',
            {
              params: {
                inventory_item_ids: inventoryItemId,
                location_ids: locationId,
              },
            }
          );

          const currentLevel = levelData.inventory_levels[0];
          const currentAvailable = currentLevel?.available ?? 0;
          const adjustment = update.quantity - currentAvailable;

          // Adjust inventory
          await shopifyRequest<{ inventory_level: InventoryLevel }>('inventory_levels/adjust', {
            method: 'POST',
            body: {
              location_id: locationId,
              inventory_item_id: inventoryItemId,
              available_adjustment: adjustment,
            },
          });

          results.push({
            variant_id: update.variant_id,
            success: true,
            previous_quantity: previousQuantity,
            new_quantity: update.quantity,
          });
        } catch (err) {
          results.push({
            variant_id: update.variant_id,
            success: false,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }

      recordToolUsage('update_inventory');

      const successCount = results.filter((r) => r.success).length;

      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(
              {
                summary: {
                  total: updates.length,
                  successful: successCount,
                  failed: updates.length - successCount,
                },
                results,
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

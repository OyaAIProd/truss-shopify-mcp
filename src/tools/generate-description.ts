import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { requirePro } from '../lib/license.js';
import { generateProductDescription } from '../lib/ai-content.js';
import { recordToolUsage } from '../lib/usage.js';

export function registerGenerateDescription(server: McpServer): void {
  server.tool(
    'generate_description',
    'AI-powered product description generation. Creates optimized title, HTML description, and SEO meta. Uses your Anthropic or OpenAI API key. Pro feature ($25/mo).',
    {
      product_title: z.string().describe('Product title to generate description for'),
      features: z
        .array(z.string())
        .min(1)
        .describe('Key product features (e.g., ["100% organic cotton", "Machine washable"])'),
      tone: z
        .string()
        .optional()
        .describe('Writing tone: professional, casual, luxury, playful, technical (default: professional)'),
      keywords: z
        .array(z.string())
        .optional()
        .describe('SEO target keywords to include'),
    },
    async ({ product_title, features, tone, keywords }) => {
      await requirePro();

      const result = await generateProductDescription({
        product_title,
        features,
        tone,
        keywords,
      });

      recordToolUsage('generate_description');

      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(
              {
                generated: {
                  title: result.title,
                  description: result.description,
                  meta_description: result.meta_description,
                  tone: result.tone,
                },
                usage_note:
                  'This description was generated using your AI API key. Review and edit before publishing.',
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

/**
 * AI-powered product description generation.
 * Uses customer's Anthropic or OpenAI API key.
 */

import { getConfig } from './config.js';
import type { DescriptionInput, GeneratedDescription } from '../types.js';

const DEFAULT_TONE = 'professional';

function buildPrompt(input: DescriptionInput): string {
  const tone = input.tone || DEFAULT_TONE;
  const features = input.features.map((f) => `- ${f}`).join('\n');
  const keywords = input.keywords?.length ? `\nTarget keywords: ${input.keywords.join(', ')}` : '';

  return `Write a compelling product description for an e-commerce product.

Product title: ${input.product_title}

Key features:
${features}
${keywords}

Tone: ${tone}

Return a JSON object with these fields:
- "title": An optimized product title (may differ slightly from input)
- "description": HTML-formatted product description (2-4 paragraphs, use <p>, <ul>, <li> tags)
- "meta_description": SEO meta description (under 160 characters)

Return ONLY the JSON object, no other text.`;
}

async function generateWithAnthropic(prompt: string, apiKey: string): Promise<GeneratedDescription> {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 1024,
      messages: [{ role: 'user', content: prompt }],
    }),
    signal: AbortSignal.timeout(30000),
  });

  if (!response.ok) {
    const err = await response.text().catch(() => 'Unknown error');
    throw new Error(`Anthropic API error ${response.status}: ${err}`);
  }

  const body = (await response.json()) as {
    content: Array<{ type: string; text: string }>;
  };

  const text = body.content.find((c) => c.type === 'text')?.text;
  if (!text) throw new Error('Empty response from Anthropic API');

  return parseGeneratedDescription(text);
}

async function generateWithOpenAI(prompt: string, apiKey: string): Promise<GeneratedDescription> {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 1024,
      temperature: 0.7,
    }),
    signal: AbortSignal.timeout(30000),
  });

  if (!response.ok) {
    const err = await response.text().catch(() => 'Unknown error');
    throw new Error(`OpenAI API error ${response.status}: ${err}`);
  }

  const body = (await response.json()) as {
    choices: Array<{ message: { content: string } }>;
  };

  const text = body.choices[0]?.message?.content;
  if (!text) throw new Error('Empty response from OpenAI API');

  return parseGeneratedDescription(text);
}

function parseGeneratedDescription(text: string): GeneratedDescription {
  // Try to extract JSON from the response
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('AI response did not contain valid JSON');
  }

  const parsed = JSON.parse(jsonMatch[0]) as {
    title?: string;
    description?: string;
    meta_description?: string;
  };

  if (!parsed.description) {
    throw new Error('AI response missing required "description" field');
  }

  return {
    title: parsed.title || '',
    description: parsed.description,
    meta_description: parsed.meta_description || '',
    tone: DEFAULT_TONE,
  };
}

export async function generateProductDescription(
  input: DescriptionInput
): Promise<GeneratedDescription> {
  const config = getConfig();
  const prompt = buildPrompt(input);

  // Prefer Anthropic, fall back to OpenAI
  if (config.anthropicApiKey) {
    const result = await generateWithAnthropic(prompt, config.anthropicApiKey);
    result.tone = input.tone || DEFAULT_TONE;
    return result;
  }

  if (config.openaiApiKey) {
    const result = await generateWithOpenAI(prompt, config.openaiApiKey);
    result.tone = input.tone || DEFAULT_TONE;
    return result;
  }

  throw new Error(
    'No AI API key configured. Set ANTHROPIC_API_KEY or OPENAI_API_KEY to use AI-powered description generation.'
  );
}

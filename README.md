# TRUSS Shopify Operations Hub

[![SafeSkill 80/100](https://img.shields.io/badge/SafeSkill-80%2F100_Passes%20with%20Notes-yellow)](https://safeskill.dev/scan/claw-factory-truss-shopify-mcp)

MCP server for managing Shopify stores from Claude Code. List products, track orders, update inventory, fulfill shipments, generate AI descriptions, and analyze sales — all from your AI coding assistant.

## Quick Start

### 1. Create a Shopify Custom App

1. Go to **Shopify Admin > Settings > Apps and sales channels > Develop apps**
2. Click **Create an app**
3. Under **Configuration > Admin API integration**, enable these scopes:
   - `read_products`, `write_products`
   - `read_orders`, `write_orders`
   - `read_inventory`, `write_inventory`
   - `read_locations`
   - `read_fulfillments`, `write_fulfillments`
4. Click **Install app** and copy the **Admin API access token**

### 2. Configure Claude Code

Add to your Claude Code MCP settings (`~/.claude/settings.json` or project-level):

```json
{
  "mcpServers": {
    "shopify": {
      "command": "node",
      "args": ["/path/to/shopify-mcp/dist/index.js"],
      "env": {
        "SHOPIFY_STORE": "your-store-subdomain",
        "SHOPIFY_ACCESS_TOKEN": "shpat_..."
      }
    }
  }
}
```

### 3. Build

```bash
npm install
npm run build
```

## Tools

### Free Tier (10 operations/day)

| Tool | Description |
|------|-------------|
| `shopify_status` | Check connection status and license tier |
| `list_products` | List products with status/collection/vendor filters |
| `get_product` | Full product details with variants, images, metafields |
| `list_orders` | Recent orders with status and date filters |
| `get_order` | Full order details with line items, customer, fulfillment |
| `store_analytics` | Revenue, order count, top products, AOV |

### Pro Tier ($25/mo)

| Tool | Description |
|------|-------------|
| `create_product` | Create products with variants and images |
| `update_inventory` | Bulk update inventory levels |
| `fulfill_order` | Create fulfillments with tracking |
| `generate_description` | AI-powered product descriptions |
| `sales_report` | Detailed analytics with period comparisons |

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `SHOPIFY_STORE` | Yes | Store subdomain (e.g., `my-store` from `my-store.myshopify.com`) |
| `SHOPIFY_ACCESS_TOKEN` | Yes | Admin API access token from your custom app |
| `TRUSS_LICENSE_KEY` | No | Pro license key for write operations |
| `ANTHROPIC_API_KEY` | No | For AI description generation (preferred) |
| `OPENAI_API_KEY` | No | For AI description generation (fallback) |

## Rate Limiting

The Shopify Admin API uses a leaky bucket algorithm (40 requests/minute). This server handles rate limiting automatically:

- Tracks bucket state from `X-Shopify-Shop-Api-Call-Limit` headers
- Pre-flight checks to avoid hitting limits
- Automatic retry on 429 responses with `Retry-After` header respect
- Maximum 3 retries before failing

## License

MIT


---

## A2A Discovery

This server publishes a [Google A2A Protocol](https://a2a-protocol.org) Agent Card, making it discoverable by any A2A-compatible agent framework (LangGraph, CrewAI, Google ADK, AutoGen, and others).

**Agent Card:** [`agent-card.json`](./agent-card.json)

The agent card describes this server's skills, capabilities, input/output modalities, and authentication requirements in a machine-readable format. A2A clients can use it to discover and invoke tools automatically without manual configuration.

```bash
# Fetch the agent card
curl https://raw.githubusercontent.com/claw-factory/truss-shopify-mcp/main/agent-card.json
```

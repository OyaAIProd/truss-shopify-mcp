// ── Shopify Product Types ───────────────────────────────────────────

export interface ShopifyProduct {
  id: number;
  title: string;
  body_html: string | null;
  vendor: string;
  product_type: string;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  status: 'active' | 'archived' | 'draft';
  tags: string;
  handle: string;
  variants: ShopifyVariant[];
  images: ShopifyImage[];
  options: ShopifyOption[];
}

export interface ShopifyVariant {
  id: number;
  product_id: number;
  title: string;
  price: string;
  sku: string | null;
  position: number;
  inventory_policy: 'deny' | 'continue';
  compare_at_price: string | null;
  fulfillment_service: string;
  inventory_management: string | null;
  option1: string | null;
  option2: string | null;
  option3: string | null;
  taxable: boolean;
  barcode: string | null;
  grams: number;
  weight: number;
  weight_unit: string;
  inventory_item_id: number;
  inventory_quantity: number;
  old_inventory_quantity: number;
  requires_shipping: boolean;
}

export interface ShopifyImage {
  id: number;
  product_id: number;
  position: number;
  created_at: string;
  updated_at: string;
  alt: string | null;
  width: number;
  height: number;
  src: string;
  variant_ids: number[];
}

export interface ShopifyOption {
  id: number;
  product_id: number;
  name: string;
  position: number;
  values: string[];
}

// ── Shopify Order Types ─────────────────────────────────────────────

export interface ShopifyOrder {
  id: number;
  name: string;
  email: string | null;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  cancelled_at: string | null;
  financial_status: string;
  fulfillment_status: string | null;
  total_price: string;
  subtotal_price: string;
  total_tax: string;
  total_discounts: string;
  total_line_items_price: string;
  currency: string;
  confirmed: boolean;
  note: string | null;
  tags: string;
  customer: ShopifyCustomer | null;
  line_items: ShopifyLineItem[];
  fulfillments: ShopifyFulfillment[];
  shipping_address: ShopifyAddress | null;
  billing_address: ShopifyAddress | null;
}

export interface ShopifyCustomer {
  id: number;
  email: string | null;
  first_name: string | null;
  last_name: string | null;
  orders_count: number;
  total_spent: string;
  created_at: string;
}

export interface ShopifyLineItem {
  id: number;
  variant_id: number | null;
  title: string;
  quantity: number;
  sku: string | null;
  variant_title: string | null;
  vendor: string | null;
  fulfillment_service: string;
  product_id: number | null;
  requires_shipping: boolean;
  taxable: boolean;
  gift_card: boolean;
  name: string;
  price: string;
  total_discount: string;
}

export interface ShopifyFulfillment {
  id: number;
  order_id: number;
  status: string;
  created_at: string;
  updated_at: string;
  tracking_company: string | null;
  tracking_number: string | null;
  tracking_numbers: string[];
  tracking_url: string | null;
  tracking_urls: string[];
  line_items: ShopifyLineItem[];
}

export interface ShopifyAddress {
  first_name: string | null;
  last_name: string | null;
  address1: string | null;
  address2: string | null;
  city: string | null;
  province: string | null;
  country: string | null;
  zip: string | null;
  phone: string | null;
  company: string | null;
}

// ── Inventory Types ─────────────────────────────────────────────────

export interface InventoryLevel {
  inventory_item_id: number;
  location_id: number;
  available: number | null;
  updated_at: string;
}

export interface InventoryLocation {
  id: number;
  name: string;
  active: boolean;
}

// ── Create/Update Types ─────────────────────────────────────────────

export interface CreateProductInput {
  title: string;
  description?: string;
  vendor?: string;
  product_type?: string;
  tags?: string[];
  variants: CreateVariantInput[];
  images?: CreateImageInput[];
}

export interface CreateVariantInput {
  title?: string;
  price: string;
  sku?: string;
  inventory_quantity?: number;
  option1?: string;
  option2?: string;
  option3?: string;
  weight?: number;
  weight_unit?: string;
  compare_at_price?: string;
  requires_shipping?: boolean;
  taxable?: boolean;
}

export interface CreateImageInput {
  src: string;
  alt?: string;
  position?: number;
}

export interface InventoryUpdateInput {
  variant_id: number;
  quantity: number;
  location_id?: number;
}

export interface FulfillmentInput {
  order_id: number;
  tracking_number: string;
  tracking_company: string;
  line_items?: Array<{ id: number; quantity?: number }>;
}

// ── Analytics Types ─────────────────────────────────────────────────

export type AnalyticsPeriod = 'today' | 'week' | 'month' | 'quarter';
export type GroupBy = 'day' | 'week' | 'product';
export type CompareTo = 'previous_period' | 'last_year';

export interface StoreMetrics {
  period: string;
  total_orders: number;
  total_revenue: number;
  average_order_value: number;
  top_products: Array<{ title: string; quantity_sold: number; revenue: number }>;
  orders_by_status: Record<string, number>;
}

export interface SalesReportData {
  period: string;
  compare_to?: string;
  group_by: string;
  total_revenue: number;
  total_orders: number;
  average_order_value: number;
  grouped_data: Array<{
    group_key: string;
    revenue: number;
    orders: number;
    average_order_value: number;
  }>;
  comparison?: {
    period: string;
    total_revenue: number;
    total_orders: number;
    revenue_change_pct: number;
    orders_change_pct: number;
  };
  top_products: Array<{ title: string; quantity_sold: number; revenue: number }>;
}

// ── AI Content Types ────────────────────────────────────────────────

export interface DescriptionInput {
  product_title: string;
  features: string[];
  tone?: string;
  keywords?: string[];
}

export interface GeneratedDescription {
  title: string;
  description: string;
  meta_description: string;
  tone: string;
}

// ── License Types ───────────────────────────────────────────────────

export type LicenseTier = 'free' | 'pro';

export interface LicenseStatus {
  tier: LicenseTier;
  valid: boolean;
  expiresAt: string | null;
}

// ── Config Types ────────────────────────────────────────────────────

export interface ShopifyConfig {
  shopifyStore: string;
  shopifyAccessToken: string;
  licenseKey?: string;
  anthropicApiKey?: string;
  openaiApiKey?: string;
  trussApiBaseUrl: string;
  dataDir: string;
}

// ── API Response Wrappers ───────────────────────────────────────────

export interface ShopifyListResponse<T> {
  [key: string]: T[];
}

export interface ShopifySingleResponse<T> {
  [key: string]: T;
}

// ── Rate Limit Types ────────────────────────────────────────────────

export interface RateLimitState {
  available: number;
  maximum: number;
  lastUpdated: number;
}

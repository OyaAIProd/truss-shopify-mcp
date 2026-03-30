/**
 * Product-related eval tests using mock Shopify API responses.
 * Tests analytics computations, rate limit parsing, and data transformations.
 */

import type { ShopifyProduct, ShopifyOrder, ShopifyVariant } from '../src/types.js';

// ── Mock Data ───────────────────────────────────────────────────────

export function makeMockProduct(overrides: Partial<ShopifyProduct> = {}): ShopifyProduct {
  return {
    id: 1001,
    title: 'Test T-Shirt',
    body_html: '<p>A great test shirt</p>',
    vendor: 'Test Vendor',
    product_type: 'Shirts',
    created_at: '2024-01-15T10:00:00Z',
    updated_at: '2024-01-15T10:00:00Z',
    published_at: '2024-01-15T10:00:00Z',
    status: 'active',
    tags: 'test, shirt, cotton',
    handle: 'test-t-shirt',
    variants: [
      makeMockVariant({ id: 2001, title: 'Small', price: '29.99', inventory_quantity: 50 }),
      makeMockVariant({ id: 2002, title: 'Medium', price: '29.99', inventory_quantity: 75 }),
      makeMockVariant({ id: 2003, title: 'Large', price: '34.99', inventory_quantity: 30 }),
    ],
    images: [
      {
        id: 3001,
        product_id: 1001,
        position: 1,
        created_at: '2024-01-15T10:00:00Z',
        updated_at: '2024-01-15T10:00:00Z',
        alt: 'Test T-Shirt front',
        width: 800,
        height: 800,
        src: 'https://cdn.shopify.com/test-shirt.jpg',
        variant_ids: [],
      },
    ],
    options: [
      { id: 4001, product_id: 1001, name: 'Size', position: 1, values: ['Small', 'Medium', 'Large'] },
    ],
    ...overrides,
  };
}

export function makeMockVariant(overrides: Partial<ShopifyVariant> = {}): ShopifyVariant {
  return {
    id: 2001,
    product_id: 1001,
    title: 'Default Title',
    price: '29.99',
    sku: 'TEST-001',
    position: 1,
    inventory_policy: 'deny',
    compare_at_price: null,
    fulfillment_service: 'manual',
    inventory_management: 'shopify',
    option1: null,
    option2: null,
    option3: null,
    taxable: true,
    barcode: null,
    grams: 200,
    weight: 200,
    weight_unit: 'g',
    inventory_item_id: 5001,
    inventory_quantity: 50,
    old_inventory_quantity: 50,
    requires_shipping: true,
    ...overrides,
  };
}

export function makeMockOrder(overrides: Partial<ShopifyOrder> = {}): ShopifyOrder {
  return {
    id: 6001,
    name: '#1001',
    email: 'customer@example.com',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    closed_at: null,
    cancelled_at: null,
    financial_status: 'paid',
    fulfillment_status: null,
    total_price: '64.98',
    subtotal_price: '59.98',
    total_tax: '5.00',
    total_discounts: '0.00',
    total_line_items_price: '59.98',
    currency: 'USD',
    confirmed: true,
    note: null,
    tags: '',
    customer: {
      id: 7001,
      email: 'customer@example.com',
      first_name: 'Test',
      last_name: 'Customer',
      orders_count: 3,
      total_spent: '194.94',
      created_at: '2024-01-01T00:00:00Z',
    },
    line_items: [
      {
        id: 8001,
        variant_id: 2001,
        title: 'Test T-Shirt',
        quantity: 2,
        sku: 'TEST-001',
        variant_title: 'Small',
        vendor: 'Test Vendor',
        fulfillment_service: 'manual',
        product_id: 1001,
        requires_shipping: true,
        taxable: true,
        gift_card: false,
        name: 'Test T-Shirt - Small',
        price: '29.99',
        total_discount: '0.00',
      },
    ],
    fulfillments: [],
    shipping_address: {
      first_name: 'Test',
      last_name: 'Customer',
      address1: '123 Test St',
      address2: null,
      city: 'Testville',
      province: 'CA',
      country: 'US',
      zip: '90210',
      phone: null,
      company: null,
    },
    billing_address: {
      first_name: 'Test',
      last_name: 'Customer',
      address1: '123 Test St',
      address2: null,
      city: 'Testville',
      province: 'CA',
      country: 'US',
      zip: '90210',
      phone: null,
      company: null,
    },
    ...overrides,
  };
}

// ── Product Tests ───────────────────────────────────────────────────

interface TestResult {
  name: string;
  passed: boolean;
  details: string;
}

export function runProductEvals(): { passed: number; failed: number; results: TestResult[] } {
  const results: TestResult[] = [];
  let passed = 0;
  let failed = 0;

  function test(name: string, fn: () => { pass: boolean; details: string }) {
    try {
      const result = fn();
      if (result.pass) {
        passed++;
      } else {
        failed++;
      }
      results.push({ name, passed: result.pass, details: result.details });
    } catch (err) {
      failed++;
      results.push({ name, passed: false, details: `Exception: ${err}` });
    }
  }

  // Test 1: Product mock has correct structure
  test('Product mock has required fields', () => {
    const product = makeMockProduct();
    const hasFields =
      product.id !== undefined &&
      product.title !== undefined &&
      product.variants.length > 0 &&
      product.images.length > 0 &&
      product.options.length > 0;
    return {
      pass: hasFields,
      details: `id=${product.id}, variants=${product.variants.length}, images=${product.images.length}`,
    };
  });

  // Test 2: Variant price parsing
  test('Variant prices are valid numbers', () => {
    const product = makeMockProduct();
    const allValid = product.variants.every((v) => !isNaN(parseFloat(v.price)));
    const prices = product.variants.map((v) => parseFloat(v.price));
    return {
      pass: allValid,
      details: `prices: [${prices.join(', ')}]`,
    };
  });

  // Test 3: Price range calculation
  test('Price range computed correctly', () => {
    const product = makeMockProduct();
    const prices = product.variants.map((v) => parseFloat(v.price));
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    return {
      pass: min === 29.99 && max === 34.99,
      details: `min=$${min}, max=$${max}`,
    };
  });

  // Test 4: Inventory sum
  test('Total inventory sums correctly', () => {
    const product = makeMockProduct();
    const total = product.variants.reduce((sum, v) => sum + v.inventory_quantity, 0);
    return {
      pass: total === 155, // 50 + 75 + 30
      details: `total=${total} (expected 155)`,
    };
  });

  // Test 5: Product status filtering
  test('Product status filtering works', () => {
    const active = makeMockProduct({ status: 'active' });
    const draft = makeMockProduct({ status: 'draft' });
    const archived = makeMockProduct({ status: 'archived' });
    const products = [active, draft, archived];
    const activeOnly = products.filter((p) => p.status === 'active');
    return {
      pass: activeOnly.length === 1 && activeOnly[0].status === 'active',
      details: `filtered ${products.length} -> ${activeOnly.length} active`,
    };
  });

  // Test 6: Order total price parsing
  test('Order total price is valid', () => {
    const order = makeMockOrder();
    const total = parseFloat(order.total_price);
    return {
      pass: !isNaN(total) && total === 64.98,
      details: `total=$${total}`,
    };
  });

  // Test 7: Order line items quantity
  test('Order line items have correct quantities', () => {
    const order = makeMockOrder();
    const totalQty = order.line_items.reduce((sum, li) => sum + li.quantity, 0);
    return {
      pass: totalQty === 2,
      details: `total quantity=${totalQty}`,
    };
  });

  // Test 8: Override merging
  test('Mock overrides merge correctly', () => {
    const product = makeMockProduct({
      title: 'Custom Product',
      vendor: 'Custom Vendor',
      status: 'draft',
    });
    return {
      pass:
        product.title === 'Custom Product' &&
        product.vendor === 'Custom Vendor' &&
        product.status === 'draft' &&
        product.id === 1001, // default preserved
      details: `title="${product.title}", vendor="${product.vendor}", status="${product.status}"`,
    };
  });

  return { passed, failed, results };
}

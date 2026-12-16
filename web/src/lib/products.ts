// Storage decision: this project has no Prisma/ORM and no product table in Supabase.
// MongoDB URI is not configured for products. Existing message/channel state is also
// kept in memory, so products use the same in-memory store for consistency.
// Seed runs on module load so the live recognition flow always has a product.

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  stock: number;
  imageUrls: string[];
  createdAt: string;
  updatedAt: string;
}

export interface StoredImage {
  data: Buffer;
  mimeType: string;
}

const products = new Map<string, Product>();
const productImages = new Map<string, StoredImage>();

function now(): string {
  return new Date().toISOString();
}

function newId(): string {
  return `prod-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function storeProductImage(id: string, data: Buffer, mimeType: string): void {
  productImages.set(id, { data, mimeType: mimeType || "image/jpeg" });
}

export function getProductImage(id: string): StoredImage | undefined {
  return productImages.get(id);
}

export function getProducts(): Product[] {
  return Array.from(products.values());
}

export function getProduct(id: string): Product | undefined {
  return products.get(id);
}

export interface ProductInput {
  name: string;
  description?: string;
  price: number;
  stock?: number;
  imageUrls?: string[];
}

export function createProduct(input: ProductInput): Product {
  const id = newId();
  const product: Product = {
    id,
    name: input.name,
    description: input.description || "",
    price: Number(input.price),
    stock: Number(input.stock ?? 0),
    imageUrls: input.imageUrls || [],
    createdAt: now(),
    updatedAt: now(),
  };
  products.set(id, product);
  return product;
}

export function updateProduct(id: string, patch: Partial<ProductInput>): Product | undefined {
  const existing = products.get(id);
  if (!existing) return undefined;
  const updated: Product = {
    ...existing,
    name: patch.name !== undefined ? patch.name : existing.name,
    description: patch.description !== undefined ? patch.description : existing.description,
    price: patch.price !== undefined ? Number(patch.price) : existing.price,
    stock: patch.stock !== undefined ? Number(patch.stock) : existing.stock,
    imageUrls: patch.imageUrls !== undefined ? patch.imageUrls : existing.imageUrls,
    updatedAt: now(),
  };
  products.set(id, updated);
  return updated;
}

export function deleteProduct(id: string): boolean {
  return products.delete(id);
}

export function toAbsoluteUrl(url: string): string {
  if (!url) return url;
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:")) return url;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "";
  if (url.startsWith("/")) return `${appUrl}${url}`;
  return url;
}

export async function findProductByImageUrl(imageUrl: string): Promise<Product | undefined> {
  const abs = toAbsoluteUrl(imageUrl);
  // Exact URL match
  for (const product of products.values()) {
    if (product.imageUrls.some((u) => toAbsoluteUrl(u) === abs)) return product;
  }
  // Buffer equality match
  try {
    const res = await fetch(abs);
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      for (const product of products.values()) {
        for (const imgUrl of product.imageUrls) {
          try {
            const r2 = await fetch(toAbsoluteUrl(imgUrl));
            if (!r2.ok) continue;
            const buf2 = Buffer.from(await r2.arrayBuffer());
            if (buf.equals(buf2)) return product;
          } catch {
            // ignore
          }
        }
      }
    }
  } catch {
    // ignore network errors
  }
  return undefined;
}

// Seed at least one sample product with a public image
if (products.size === 0) {
  createProduct({
    name: "Red Runner Shoes",
    description: "Lightweight red running shoes with breathable mesh upper and rubber sole.",
    price: 49.99,
    stock: 12,
    imageUrls: ["https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=800"],
  });
}
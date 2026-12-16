import { getProduct } from "@/lib/products";

export const instant = false;

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const product = getProduct(id);

  if (!product) {
    return (
      <main style={{ padding: 24, fontFamily: "sans-serif" }}>
        <h1>Product not found</h1>
      </main>
    );
  }

  return (
    <main style={{ padding: 24, fontFamily: "sans-serif", maxWidth: 640 }}>
      <h1>{product.name}</h1>
      <p>{product.description}</p>
      <p>Price: ${product.price}</p>
      <p>Stock: {product.stock}</p>
      {product.imageUrls[0] ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={product.imageUrls[0]} alt={product.name} style={{ maxWidth: "100%", height: "auto" }} />
      ) : null}
      <button style={{ marginTop: 16, padding: "8px 16px" }}>Order now</button>
    </main>
  );
}
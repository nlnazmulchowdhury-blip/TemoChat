const BASE = process.env.TEST_BASE_URL || "http://127.0.0.1:3001";

let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (cond) {
    passed++;
    console.log(`PASS: ${msg}`);
  } else {
    failed++;
    console.error(`FAIL: ${msg}`);
  }
}

async function main() {
  // 1. List products contains seeded product
  const listRes = await fetch(`${BASE}/api/products`);
  const listData = await listRes.json();
  assert(listRes.ok && Array.isArray(listData.products) && listData.products.length > 0, "GET /api/products returns seeded products");
  const seeded = listData.products.find((p) => p.name === "Red Runner Shoes");
  assert(!!seeded && typeof seeded.price === "number" && typeof seeded.stock === "number", "Seeded product has price and stock");

  // 2. Create product
  const createRes = await fetch(`${BASE}/api/products`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Test Product", description: "desc", price: 9.99, stock: 5, imageUrls: [] }),
  });
  const createData = await createRes.json();
  assert(createRes.status === 201 && createData.product?.id, "POST /api/products creates product");
  const createdId = createData.product.id;

  // 3. Update product
  const patchRes = await fetch(`${BASE}/api/products`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: createdId, stock: 7 }),
  });
  const patchData = await patchRes.json();
  assert(patchRes.ok && patchData.product?.stock === 7, "PATCH /api/products updates stock");

  // 4. Image recognition returns seeded product
  const aiRes = await fetch(`${BASE}/api/ai-reply`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      conversationId: "test-recognition",
      message: "",
      imageUrl: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=800",
      senderName: "Tester",
    }),
  });
  const aiData = await aiRes.json();
  const reply = aiData.reply || "";
  assert(aiRes.ok && reply.includes("Red Runner Shoes") && reply.includes("49.99") && reply.includes("12"), "Image recognition returns seeded product details");

  // 5. Upload image
  const pngBuffer = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7ZxioAAAAASUVORK5CYII=", "base64");
  const form = new FormData();
  form.append("file", new Blob([pngBuffer], { type: "image/png" }), "test.png");
  const uploadRes = await fetch(`${BASE}/api/products/upload`, { method: "POST", body: form });
  const uploadData = await uploadRes.json();
  assert(uploadRes.ok && typeof uploadData.url === "string" && uploadData.url.length > 0, "POST /api/products/upload stores an image");

  // 6. Webhook verification
  const whRes = await fetch(`${BASE}/api/webhooks/facebook?hub.mode=subscribe&hub.verify_token=temochat_verify_token&hub.challenge=123`);
  assert(whRes.status === 200, "Facebook webhook verification returns 200");

  // 7. Delete product
  const delRes = await fetch(`${BASE}/api/products?id=${encodeURIComponent(createdId)}`, { method: "DELETE" });
  assert(delRes.ok, "DELETE /api/products removes product");

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error("Test error:", e);
  process.exit(1);
});

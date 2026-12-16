import { NextRequest, NextResponse } from "next/server";
import { storeProductImage } from "@/lib/products";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!file || typeof file === "string") {
      return NextResponse.json({ error: "Missing file" }, { status: 400 });
    }
    const blob = file as File;
    const buffer = Buffer.from(await blob.arrayBuffer());
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    storeProductImage(id, buffer, blob.type || "image/jpeg");
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "";
    const url = `${appUrl}/api/product-image?id=${id}`;
    return NextResponse.json({ url, id });
  } catch (error) {
    console.error("Product image upload error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
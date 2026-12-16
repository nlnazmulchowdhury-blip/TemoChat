import { NextRequest, NextResponse } from "next/server";
import { getProductImage } from "@/lib/products";

export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }
  const image = getProductImage(id);
  if (!image) {
    return NextResponse.json({ error: "Image not found" }, { status: 404 });
  }
  return new NextResponse(new Uint8Array(image.data), {
    status: 200,
    headers: { "Content-Type": image.mimeType },
  });
}
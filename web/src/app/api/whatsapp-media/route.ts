import { NextRequest, NextResponse } from "next/server";

const WHATSAPP_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN || "";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const mediaId = searchParams.get("mediaId");

  if (!mediaId) {
    return NextResponse.json({ error: "Missing mediaId" }, { status: 400 });
  }

  if (!WHATSAPP_TOKEN) {
    return NextResponse.json({ error: "WhatsApp not configured" }, { status: 503 });
  }

  try {
    // Step 1: Get media URL
    const metaRes = await fetch(`https://graph.facebook.com/v18.0/${mediaId}`, {
      headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}` },
    });
    const metaData = await metaRes.json();

    if (!metaData.url) {
      return NextResponse.json({ error: "Media not found" }, { status: 404 });
    }

    // Step 2: Download media
    const mediaRes = await fetch(metaData.url, {
      headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}` },
    });

    if (!mediaRes.ok) {
      return NextResponse.json({ error: "Failed to download media" }, { status: 502 });
    }

    const buffer = await mediaRes.arrayBuffer();
    const contentType = metaData.mime_type || mediaRes.headers.get("content-type") || "application/octet-stream";

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": buffer.byteLength.toString(),
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (error) {
    console.error("WhatsApp media proxy error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
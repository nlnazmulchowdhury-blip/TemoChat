import { NextRequest, NextResponse } from "next/server";
import { generateAiReply } from "@/lib/gemini";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { conversationId, message, channel, senderId, senderName, imageUrl, attachments } = body;

    let resolvedImageUrl = imageUrl;
    if (!resolvedImageUrl && Array.isArray(attachments)) {
      const img = attachments.find((a: any) => a.type === "image" && a.url);
      if (img) resolvedImageUrl = img.url;
    }

    if (!message && !resolvedImageUrl) {
      return NextResponse.json({ error: "Missing message or imageUrl" }, { status: 400 });
    }
    if (!conversationId) {
      return NextResponse.json({ error: "Missing conversationId" }, { status: 400 });
    }

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({ error: "Gemini API key not configured" }, { status: 503 });
    }

    const aiReply = await generateAiReply({
      conversationId,
      message: message || "Customer sent an image",
      senderName,
      channel: channel || "messaging",
      imageUrl: resolvedImageUrl,
    });

    return NextResponse.json({
      reply: aiReply,
      agentId: `gemini-${conversationId}`,
    });
  } catch (error) {
    console.error("AI reply API error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
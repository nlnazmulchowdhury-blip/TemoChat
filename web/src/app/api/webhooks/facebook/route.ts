import { NextRequest, NextResponse } from "next/server";
import { verifyHmacSignature } from "@/lib/crypto";
import { addMessage, getOrCreateConversation } from "@/lib/store";

const VERIFY_TOKEN = process.env.FACEBOOK_VERIFY_TOKEN || "temochat_verify_token";
const APP_SECRET = process.env.FACEBOOK_APP_SECRET || "";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    return new NextResponse(challenge, { status: 200 });
  }

  return NextResponse.json({ error: "Verification failed" }, { status: 403 });
}

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get("x-hub-signature-256");

    // Verify HMAC signature
    if (APP_SECRET) {
      const isValid = verifyHmacSignature(rawBody, signature, APP_SECRET);
      if (!isValid) {
        return NextResponse.json({ error: "Invalid signature" }, { status: 403 });
      }
    }

    const body = JSON.parse(rawBody);

    if (body.object === "page") {
      for (const entry of body.entry || []) {
        const webhookEvent = entry.messaging?.[0];
        if (webhookEvent) {
          const senderId = webhookEvent.sender?.id;
          const messageText = webhookEvent.message?.text;
          const senderName = webhookEvent.sender?.name;

          if (messageText && senderId) {
            const conv = getOrCreateConversation("facebook", senderId, senderName);
            addMessage({
              channel: "facebook",
              senderId,
              senderName,
              text: messageText,
              direction: "incoming",
              timestamp: new Date().toISOString(),
              conversationId: conv.id,
            });
          }
        }
      }
    }

    return NextResponse.json({ status: "ok" }, { status: 200 });
  } catch (error) {
    console.error("Facebook webhook error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

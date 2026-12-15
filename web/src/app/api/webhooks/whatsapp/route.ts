import { NextRequest, NextResponse } from "next/server";
import { verifyHmacSignature } from "@/lib/crypto";
import { addMessage, getOrCreateConversation } from "@/lib/store";

const VERIFY_TOKEN = process.env.WHATSAPP_VERIFY_TOKEN || "temochat_verify_token";
const APP_SECRET = process.env.WHATSAPP_APP_SECRET || process.env.FACEBOOK_APP_SECRET || "";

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

    if (APP_SECRET) {
      const isValid = verifyHmacSignature(rawBody, signature, APP_SECRET);
      if (!isValid) {
        return NextResponse.json({ error: "Invalid signature" }, { status: 403 });
      }
    }

    const body = JSON.parse(rawBody);

    if (body.object === "whatsapp_business_account") {
      for (const entry of body.entry || []) {
        for (const change of entry.changes || []) {
          const value = change.value;
          const messages = value?.messages;
          if (messages) {
            for (const msg of messages) {
              const from = msg.from;
              const text = msg.text?.body;
              const contactName = value?.contacts?.[0]?.profile?.name;

              if (text && from) {
                const conv = getOrCreateConversation("whatsapp", from, contactName);
                addMessage({
                  channel: "whatsapp",
                  senderId: from,
                  senderName: contactName,
                  text,
                  direction: "incoming",
                  timestamp: new Date().toISOString(),
                  conversationId: conv.id,
                });
              }
            }
          }
        }
      }
    }

    return NextResponse.json({ status: "ok" }, { status: 200 });
  } catch (error) {
    console.error("WhatsApp webhook error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

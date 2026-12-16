import { NextRequest, NextResponse } from "next/server";
import { verifyHmacSignature } from "@/lib/crypto";
import { addMessage, getOrCreateConversation, getChannelState, getMessages, hasAiReplied, markAiReplied } from "@/lib/store";
import { generateAiReply } from "@/lib/gemini";

const VERIFY_TOKEN = process.env.WHATSAPP_VERIFY_TOKEN || "temochat_verify_token";
const APP_SECRET = process.env.WHATSAPP_APP_SECRET || process.env.FACEBOOK_APP_SECRET || "";

async function sendWhatsAppMessage(phoneNumberId: string, accessToken: string, to: string, text: string): Promise<boolean> {
  try {
    const res = await fetch(`https://graph.facebook.com/v18.0/${phoneNumberId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
        text: { body: text },
      }),
    });
    const data = await res.json();
    if (data.error) { console.error("WhatsApp send error:", data.error); return false; }
    return true;
  } catch (error) {
    console.error("Failed to send WhatsApp message:", error);
    return false;
  }
}
const WHATSAPP_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN || "";

async function getWhatsAppMediaUrl(mediaId: string): Promise<string | undefined> {
  if (!WHATSAPP_TOKEN) return undefined;
  try {
    const res = await fetch(`https://graph.facebook.com/v18.0/${mediaId}`, {
      headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}` },
    });
    const data = await res.json();
    return data.url;
  } catch {
    return undefined;
  }
}

function parseWhatsAppMessage(msg: any, contactName?: string): {
  text?: string;
  type: string;
  attachments?: any[];
  metadata?: Record<string, any>;
} {
  const msgType = msg.type;

  switch (msgType) {
    case "text":
      return {
        text: msg.text?.body || "",
        type: "text",
        metadata: { messageId: msg.id, context: msg.context },
      };

    case "audio":
    case "voice": {
      return {
        text: "🎤 Voice message",
        type: "audio",
        attachments: [
          {
            type: "audio",
            url: undefined, // Will be resolved via media ID
            mimeType: msg.audio?.mime_type || msg.voice?.mime_type,
            payload: { mediaId: msg.audio?.id || msg.voice?.id },
          },
        ],
        metadata: { messageId: msg.id, mediaId: msg.audio?.id || msg.voice?.id },
      };
    }

    case "image":
      return {
        text: msg.image?.caption || "",
        type: "image",
        attachments: [
          {
            type: "image",
            url: undefined,
            mimeType: msg.image?.mime_type,
            payload: { mediaId: msg.image?.id },
          },
        ],
        metadata: { messageId: msg.id, mediaId: msg.image?.id, caption: msg.image?.caption },
      };

    case "video":
      return {
        text: msg.video?.caption || "",
        type: "video",
        attachments: [
          {
            type: "video",
            url: undefined,
            mimeType: msg.video?.mime_type,
            payload: { mediaId: msg.video?.id },
          },
        ],
        metadata: { messageId: msg.id, mediaId: msg.video?.id, caption: msg.video?.caption },
      };

    case "document":
      return {
        text: msg.document?.caption || msg.document?.filename || "Document",
        type: "file",
        attachments: [
          {
            type: "file",
            url: undefined,
            mimeType: msg.document?.mime_type,
            fileName: msg.document?.filename,
            payload: { mediaId: msg.document?.id },
          },
        ],
        metadata: { messageId: msg.id, mediaId: msg.document?.id, filename: msg.document?.filename },
      };

    case "sticker":
      return {
        text: "",
        type: "sticker",
        attachments: [
          {
            type: "sticker",
            url: undefined,
            mimeType: msg.sticker?.mime_type,
            payload: { mediaId: msg.sticker?.id },
          },
        ],
        metadata: { messageId: msg.id, mediaId: msg.sticker?.id },
      };

    case "location":
      return {
        text: msg.location?.name || msg.location?.address || "Location shared",
        type: "location",
        attachments: [
          {
            type: "location",
            latitude: msg.location?.latitude,
            longitude: msg.location?.longitude,
            payload: msg.location,
          },
        ],
        metadata: { messageId: msg.id, location: msg.location },
      };

    case "contacts":
      return {
        text: msg.contacts?.[0]?.name?.formatted_name || "Contact shared",
        type: "text",
        metadata: { messageId: msg.id, contacts: msg.contacts },
      };

    case "interactive":
      if (msg.interactive?.type === "button_reply") {
        return {
          text: msg.interactive.button_reply?.title || "Button tapped",
          type: "postback",
          metadata: {
            messageId: msg.id,
            buttonId: msg.interactive.button_reply?.id,
            buttonTitle: msg.interactive.button_reply?.title,
          },
        };
      }
      if (msg.interactive?.type === "list_reply") {
        return {
          text: msg.interactive.list_reply?.title || "List item selected",
          type: "postback",
          metadata: {
            messageId: msg.id,
            listId: msg.interactive.list_reply?.id,
            listTitle: msg.interactive.list_reply?.title,
            listDescription: msg.interactive.list_reply?.description,
          },
        };
      }
      return {
        text: "Interactive message",
        type: "text",
        metadata: { messageId: msg.id, interactive: msg.interactive },
      };

    case "reaction":
      return {
        text: `${msg.reaction?.emoji || "👍"} reacted`,
        type: "reaction",
        metadata: {
          messageId: msg.id,
          emoji: msg.reaction?.emoji,
          reactedMessageId: msg.reaction?.message_id,
        },
      };

    case "order":
      return {
        text: "Order message",
        type: "text",
        metadata: { messageId: msg.id, order: msg.order },
      };

    case "system":
      return {
        text: msg.system?.body || "System message",
        type: "text",
        metadata: { messageId: msg.id, system: msg.system },
      };

    default:
      return {
        text: msg[msgType]?.body || `[${msgType} message]`,
        type: "text",
        metadata: { messageId: msg.id, rawType: msgType, raw: msg },
      };
  }
}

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

          // Handle incoming messages
          const incomingMessages = value?.messages;
          if (incomingMessages) {
            for (const msg of incomingMessages) {
              const from = msg.from;
              const contactName = value?.contacts?.[0]?.profile?.name;
              if (!from) continue;

              const conv = getOrCreateConversation("whatsapp", from, contactName);
              const parsed = parseWhatsAppMessage(msg, contactName);

              // Set media URLs to proxy endpoint (WhatsApp media requires auth)
              if (parsed.attachments) {
                for (const att of parsed.attachments) {
                  if (att.payload?.mediaId && !att.url) {
                    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "";
                    att.url = `${appUrl}/api/whatsapp-media?mediaId=${att.payload.mediaId}`;
                  }
                }
              }

              if (parsed.text || (parsed.attachments && parsed.attachments.length > 0)) {
                addMessage({
                  channel: "whatsapp",
                  senderId: from,
                  senderName: contactName,
                  text: parsed.text,
                  type: parsed.type as any,
                  attachments: parsed.attachments,
                  metadata: parsed.metadata,
                  direction: "incoming",
                  timestamp: new Date(parseInt(msg.timestamp || "0") * 1000).toISOString() || new Date().toISOString(),
                  conversationId: conv.id,
                });

                // Auto-reply with AI
                const userMessage = parsed.text || (parsed.type === "audio" ? "Voice message" : "");
                let imageUrl: string | undefined;
                if (parsed.attachments && parsed.attachments.length > 0) {
                  const img = parsed.attachments.find((a: any) => a.type === "image");
                  if (img?.url) imageUrl = img.url;
                }
                if (userMessage || imageUrl) {
                  (async () => {
                    try {
                      const recentOutgoing = getMessages("whatsapp").some(
                        (m) => m.conversationId === conv.id && m.direction === "outgoing" && Date.now() - new Date(m.timestamp).getTime() < 30000
                      );
                      if (recentOutgoing) return;
                      const msgMid = msg.id;
                      if (msgMid && hasAiReplied(msgMid)) return;
                      if (msgMid) markAiReplied(msgMid);
                      const aiReply = await generateAiReply({
                        conversationId: conv.id,
                        message: userMessage || "Customer sent a message",
                        senderName: contactName,
                        channel: "whatsapp",
                        imageUrl,
                      });
                      if (aiReply) {
                        const state = getChannelState("whatsapp");
                        if (state.connected && state.pageAccessToken) {
                          await sendWhatsAppMessage(state.pageId || "", state.pageAccessToken, from, aiReply);
                        }
                        addMessage({
                          channel: "whatsapp",
                          senderId: from,
                          senderName: contactName,
                          text: aiReply,
                          type: "text",
                          direction: "outgoing",
                          timestamp: new Date().toISOString(),
                          conversationId: conv.id,
                        });
                      }
                    } catch (err) {
                      console.error("Auto-reply failed:", err);
                    }
                  })();
                }
              }
            }
          }

          // Handle status updates (delivered, read, failed)
          const statuses = value?.statuses;
          if (statuses) {
            for (const status of statuses) {
              // Could update message status in store
              console.log(`WhatsApp status update: ${status.id} -> ${status.status}`);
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
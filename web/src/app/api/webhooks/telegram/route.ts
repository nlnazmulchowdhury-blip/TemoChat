import { NextRequest, NextResponse } from "next/server";
import { addMessage, getOrCreateConversation, getChannelState, getMessages, hasAiReplied, markAiReplied } from "@/lib/store";
import { generateAiReply } from "@/lib/gemini";

async function sendTelegramMessage(token: string, chatId: string, text: string): Promise<boolean> {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text }),
    });
    const data = await res.json();
    if (!data.ok) {
      console.error("Telegram send error:", data.description);
      return false;
    }
    return true;
  } catch (error) {
    console.error("Failed to send Telegram message:", error);
    return false;
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
    if (secret) {
      const header = request.headers.get("x-telegram-bot-api-secret-token");
      if (header !== secret) {
        return NextResponse.json({ error: "Invalid secret" }, { status: 403 });
      }
    }

    const updates = Array.isArray(body) ? body : [body];
    for (const update of updates) {
      const msg = update?.message || update?.edited_message;
      if (!msg) continue;
      const chatId = msg.chat?.id;
      if (!chatId) continue;
      const senderId = String(chatId);
      const from = msg.from || {};
      const senderName = from.username || from.first_name || String(from.id || chatId);

      const conv = getOrCreateConversation("telegram", senderId, senderName);

      const text = msg.text || msg.caption || "";
      const attachments: any[] = [];
      if (msg.photo && msg.photo.length) {
        attachments.push({ type: "image" });
      }
      if (msg.document) attachments.push({ type: "file", fileName: msg.document.file_name });
      if (msg.voice || msg.audio) attachments.push({ type: "audio" });
      if (msg.video) attachments.push({ type: "video" });
      if (msg.location) attachments.push({ type: "location", latitude: msg.location.latitude, longitude: msg.location.longitude });

      if (text || attachments.length) {
        addMessage({
          channel: "telegram",
          senderId,
          senderName,
          text: text || "",
          type: attachments[0]?.type || "text",
          attachments: attachments.length ? attachments : undefined,
          metadata: { mid: String(msg.message_id) },
          direction: "incoming",
          timestamp: new Date((msg.date || Date.now() / 1000) * 1000).toISOString(),
          conversationId: conv.id,
        });

        if (text) {
          (async () => {
            try {
              const recentOutgoing = getMessages("telegram").some(
                (m) => m.conversationId === conv.id && m.direction === "outgoing" && Date.now() - new Date(m.timestamp).getTime() < 30000
              );
              if (recentOutgoing) return;
              const msgMid = String(msg.message_id);
              if (hasAiReplied(msgMid)) return;
              markAiReplied(msgMid);
              const aiReply = await generateAiReply({
                conversationId: conv.id,
                message: text,
                senderName,
                channel: "telegram",
              });
              if (aiReply) {
                const state = getChannelState("telegram");
                if (state.connected && state.pageAccessToken) {
                  await sendTelegramMessage(state.pageAccessToken, senderId, aiReply);
                }
                addMessage({
                  channel: "telegram",
                  senderId,
                  senderName,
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

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Telegram webhook error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({ ok: true });
}
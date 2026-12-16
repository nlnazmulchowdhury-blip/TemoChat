import { NextRequest, NextResponse } from "next/server";
import { getMessages, getConversations, addMessage, getChannelState, storeAudioFile, getAudioFile } from "@/lib/store";
import { sendMessage as sendTgPersonal, sendMedia as sendTgPersonalMedia } from "@/lib/telegram-personal";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const channel = searchParams.get("channel") || undefined;
  const conversationId = searchParams.get("conversationId") || undefined;

  const messages = getMessages(channel, conversationId);
  const conversations = getConversations(channel);

  return NextResponse.json({ messages, conversations });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { channel, senderId, senderName, text, conversationId, type, attachments, audioBase64, audioMimeType, metadata, replyToMid } = body;

    if (!channel || !senderId) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const convId = conversationId || `${channel}:${senderId}`;

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "";
    const toPublic = (u?: string) => (u && u.startsWith("/") ? `${appUrl}${u}` : (u || ""));

    // Handle audio upload if base64 audio provided
    let audioUrl: string | undefined;
    if (audioBase64) {
      const audioId = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      const buffer = Buffer.from(audioBase64, "base64");
      storeAudioFile(audioId, buffer, audioMimeType || "audio/webm");
      audioUrl = `/api/audio?id=${audioId}`;
    }

    // Determine message type
    const msgType = type || (audioUrl ? "audio" : text ? "text" : "text");
    let platformMid: string | undefined;
    let sendError: string | undefined;

    // Build attachments array
    const msgAttachments = attachments || [];
    if (audioUrl) {
      msgAttachments.push({
        type: "audio",
        url: audioUrl,
        mimeType: audioMimeType || "audio/webm",
      });
    }

    // If Facebook channel, send message via Graph API
    if (channel === "facebook") {
      const state = getChannelState("facebook");
      if (state.connected && state.pageAccessToken) {
        try {
          let messagePayload: any = {};

          if (msgType === "audio" && audioUrl) {
            messagePayload = {
              attachment: {
                type: "audio",
                payload: { url: toPublic(audioUrl), is_reusable: true },
              },
            };
          } else if (msgType === "image" && msgAttachments.length > 0 && msgAttachments[0].url) {
            messagePayload = {
              attachment: {
                type: "image",
                payload: { url: toPublic(msgAttachments[0].url), is_reusable: true },
              },
            };
          } else if (msgType === "video" && msgAttachments.length > 0 && msgAttachments[0].url) {
            messagePayload = {
              attachment: {
                type: "video",
                payload: { url: toPublic(msgAttachments[0].url), is_reusable: true },
              },
            };
          } else if (msgType === "file" && msgAttachments.length > 0 && msgAttachments[0].url) {
            messagePayload = {
              attachment: {
                type: "file",
                payload: { url: toPublic(msgAttachments[0].url), is_reusable: true },
              },
            };
          } else {
            messagePayload = { text: text || "" };
          }

          const sendRes = await fetch(
            `https://graph.facebook.com/v18.0/me/messages?access_token=${state.pageAccessToken}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                recipient: { id: senderId },
                message: messagePayload,
                messaging_type: "RESPONSE",
              }),
            }
          );
          const sendData = await sendRes.json();
          if (sendData.error) {
            console.error("Facebook send error:", sendData.error);
            sendError = sendData.error.message;
          } else if (sendData.message_id) {
            platformMid = sendData.message_id;
          }
        } catch (err) {
          console.error("Failed to send Facebook message:", err);
        }
      }
    }

    // If Instagram channel, send via same Graph API (page token)
    if (channel === "instagram") {
      const state = getChannelState("instagram");
      if (state.connected && state.pageAccessToken) {
        try {
          let messagePayload: any = {};

          if (msgType === "audio" && audioUrl) {
            messagePayload = {
              attachment: {
                type: "audio",
                payload: { url: toPublic(audioUrl), is_reusable: true },
              },
            };
          } else if (msgType === "image" && msgAttachments.length > 0 && msgAttachments[0].url) {
            messagePayload = {
              attachment: {
                type: "image",
                payload: { url: toPublic(msgAttachments[0].url), is_reusable: true },
              },
            };
          } else {
            messagePayload = { text: text || "" };
          }

          if (replyToMid) messagePayload.reply_to = { mid: replyToMid };
          const sendRes = await fetch(
            `https://graph.facebook.com/v18.0/me/messages?access_token=${state.pageAccessToken}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                recipient: { id: senderId },
                message: messagePayload,
                messaging_type: "RESPONSE",
              }),
            }
          );
          const sendData = await sendRes.json();
          if (sendData.error) {
            console.error("Instagram send error:", sendData.error);
            sendError = sendData.error.message;
          } else if (sendData.message_id) {
            platformMid = sendData.message_id;
          }
        } catch (err) {
          console.error("Failed to send Instagram message:", err);
        }
      }
    }

    // If WhatsApp channel, send via WhatsApp Cloud API
    if (channel === "whatsapp") {
      const state = getChannelState("whatsapp");
      if (state.connected && state.pageAccessToken) {
        try {
          const phoneNumberId = state.pageId;
          let messageBody: any = {};

          if (msgType === "audio" && audioUrl) {
            messageBody = {
              messaging_product: "whatsapp",
              recipient_type: "individual",
              to: senderId,
              type: "audio",
              audio: { link: toPublic(audioUrl) },
            };
          } else if (msgType === "image" && msgAttachments.length > 0 && msgAttachments[0].url) {
            messageBody = {
              messaging_product: "whatsapp",
              recipient_type: "individual",
              to: senderId,
              type: "image",
              image: { link: toPublic(msgAttachments[0].url), caption: text || undefined },
            };
          } else if (msgType === "video" && msgAttachments.length > 0 && msgAttachments[0].url) {
            messageBody = {
              messaging_product: "whatsapp",
              recipient_type: "individual",
              to: senderId,
              type: "video",
              video: { link: toPublic(msgAttachments[0].url), caption: text || undefined },
            };
          } else if (msgType === "file" && msgAttachments.length > 0 && msgAttachments[0].url) {
            messageBody = {
              messaging_product: "whatsapp",
              recipient_type: "individual",
              to: senderId,
              type: "document",
              document: { link: toPublic(msgAttachments[0].url), caption: text || undefined, filename: msgAttachments[0].fileName },
            };
          } else {
            messageBody = {
              messaging_product: "whatsapp",
              recipient_type: "individual",
              to: senderId,
              type: "text",
              text: { body: text || "" },
            };
          }

          await fetch(
            `https://graph.facebook.com/v18.0/${phoneNumberId}/messages`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${state.pageAccessToken}`,
              },
              body: JSON.stringify(messageBody),
            }
          );
        } catch (err) {
          console.error("Failed to send WhatsApp message:", err);
        }
      }
    }

    // If Telegram channel, send via Telegram Bot API
    if (channel === "telegram") {
      const state = getChannelState("telegram");
      if (state.connected && state.pageAccessToken) {
        try {
          const token = state.pageAccessToken;
          const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: senderId, text: text || "" }),
          });
          const data = await res.json();
          if (!data.ok) {
            console.error("Telegram send error:", data.description);
            sendError = data.description || "send failed";
          } else if (data.result?.message_id) {
            platformMid = String(data.result.message_id);
          }
        } catch (err) {
          console.error("Failed to send Telegram message:", err);
        }
      }
    }

    // If Telegram personal account channel, send via MTProto
    if (channel === "telegram-personal") {
      const state = getChannelState("telegram-personal");
      if (state.connected) {
        try {
          if (audioBase64 && msgType === "audio") {
            const res = await sendTgPersonalMedia(senderId, audioBase64, audioMimeType || "audio/webm", undefined, text || "", "audio");
            if (res?.error) sendError = res.error;
            else if (res?.id) platformMid = res.id;
          } else if (msgAttachments.length > 0 && (msgType === "image" || msgType === "video" || msgType === "file")) {
            const att = msgAttachments[0];
            let b64 = att.url;
            if (b64 && b64.startsWith("data:")) b64 = b64.split(",")[1];
            else if (b64 && b64.startsWith("/api/audio?id=")) {
              const id = b64.split("id=")[1];
              const f = getAudioFile(id);
              if (f) b64 = f.data.toString("base64");
            }
            const res = await sendTgPersonalMedia(senderId, b64 || "", att.mimeType, att.fileName, text || "", msgType);
            if (res?.error) sendError = res.error;
            else if (res?.id) platformMid = res.id;
          } else {
            const res = await sendTgPersonal(senderId, text || "", replyToMid);
            if (res?.error) sendError = res.error;
            else if (res?.id) platformMid = res.id;
          }
        } catch (err) {
          console.error("Failed to send telegram-personal message:", err);
        }
      }
    }

    const msg = addMessage({
      channel,
      senderId,
      senderName,
      text: text || (msgType === "audio" ? "🎤 Voice message" : ""),
      type: msgType as any,
      attachments: msgAttachments.length > 0 ? msgAttachments : undefined,
      metadata: { ...(metadata || {}), ...(platformMid ? { mid: platformMid } : {}) },
      direction: "outgoing",
      timestamp: new Date().toISOString(),
      conversationId: convId,
    });

    return NextResponse.json({ message: msg, warning: sendError });
  } catch (error) {
    console.error("Message API error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
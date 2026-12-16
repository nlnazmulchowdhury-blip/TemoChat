import { NextRequest, NextResponse } from "next/server";
import { verifyHmacSignature } from "@/lib/crypto";
import { addMessage, getOrCreateConversation, getChannelState, getMessages, updateMessage, hasAiReplied, markAiReplied } from "@/lib/store";
import { fetchSocialProfile } from "@/lib/profile";
import { generateAiReply } from "@/lib/gemini";

const VERIFY_TOKEN = process.env.FACEBOOK_VERIFY_TOKEN || "temochat_verify_token";
const APP_SECRET = process.env.FACEBOOK_APP_SECRET || "";

function parseFacebookMessage(webhookEvent: any): {
  text?: string;
  type: string;
  attachments?: any[];
  metadata?: Record<string, any>;
} {
  const msg = webhookEvent.message || {};
  const postback = webhookEvent.postback;
  const reaction = webhookEvent.reaction;

  if (postback) {
    return {
      text: postback.title || "Button tapped",
      type: "postback",
      metadata: { title: postback.title, payload: postback.payload, referral: postback.referral },
    };
  }

  if (reaction) {
    return {
      text: `${reaction.emoji || "👍"} ${reaction.action || "reacted"}`,
      type: "reaction",
      metadata: { emoji: reaction.emoji, action: reaction.action, messageId: reaction.mid },
    };
  }

  if (webhookEvent.referral) {
    const ref = webhookEvent.referral;
    return {
      text: ref.source ? `Referred from ${ref.source}` : "New referral",
      type: "text",
      metadata: { source: ref.source, type: ref.type, ref: ref.ref, adId: ref.ad_id },
    };
  }

  if (msg.attachments && msg.attachments.length > 0) {
    const attachments = msg.attachments.map((att: any) => {
      const type = att.type;
      const payload = att.payload || {};
      return {
        type: type === "fallback" ? "file" : type,
        url: payload.url,
        mimeType: payload.sticker_id ? "image/gif" : undefined,
        latitude: payload.coordinates?.lat,
        longitude: payload.coordinates?.long,
        payload,
      };
    });

    let primaryType = "file";
    const firstType = attachments[0]?.type;
    if (firstType === "image" || firstType === "sticker") primaryType = "image";
    else if (firstType === "audio") primaryType = "audio";
    else if (firstType === "video") primaryType = "video";
    else if (firstType === "location") primaryType = "location";
    else if (firstType === "template") primaryType = "text";

    if (msg.sticker_id) primaryType = "sticker";

    const text = msg.text || (msg.quick_reply ? msg.quick_reply.payload : undefined);

    return {
      text: text || "",
      type: primaryType,
      attachments,
      metadata: {
        stickerId: msg.sticker_id,
        quickReply: msg.quick_reply?.payload,
        mid: msg.mid,
      },
    };
  }

  if (msg.quick_reply) {
    return {
      text: msg.text || msg.quick_reply.payload || "",
      type: "quick_reply",
      metadata: { payload: msg.quick_reply.payload, mid: msg.mid },
    };
  }

  if (msg.text) {
    return {
      text: msg.text,
      type: "text",
      metadata: { mid: msg.mid },
    };
  }

  return {
    text: "",
    type: "text",
    metadata: { mid: msg.mid },
  };
}

async function sendMessengerMessage(pageAccessToken: string, recipientId: string, text: string): Promise<boolean> {
  try {
    const res = await fetch(
      `https://graph.facebook.com/v18.0/me/messages?access_token=${pageAccessToken}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipient: { id: recipientId },
          message: { text },
          messaging_type: "RESPONSE",
        }),
      }
    );
    const data = await res.json();
    if (data.error) {
      console.error("Messenger send error:", data.error);
      return false;
    }
    return true;
  } catch (error) {
    console.error("Failed to send Messenger message:", error);
    return false;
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

    if (body.object === "page") {
      for (const entry of body.entry || []) {
        for (const webhookEvent of entry.messaging || []) {
          const senderId = webhookEvent.sender?.id;
          if (!senderId) continue;
          if (webhookEvent.message?.is_echo) continue;

          const token = getChannelState("facebook").pageAccessToken;
          const profile = token ? await fetchSocialProfile(senderId, token) : {};
          const senderName = webhookEvent.sender?.name || profile.name;
          const conv = getOrCreateConversation("facebook", senderId, senderName, profile.profilePic);

          const parsed = parseFacebookMessage(webhookEvent);

          // Reactions: attach to the target message instead of adding a separate bubble
          if (parsed.type === "reaction") {
            if (parsed.metadata?.messageId) {
              const target = getMessages("facebook").find(
                (m) => m.metadata?.mid === parsed.metadata!.messageId
              );
              if (target) {
                const md = { ...(target.metadata || {}) };
                if (parsed.metadata.action === "unreact") delete md.reaction;
                else md.reaction = parsed.metadata.emoji || "❤️";
                updateMessage(target.id, { metadata: md });
              }
            }
            continue;
          }

          // Store incoming message
          if (parsed.text || (parsed.attachments && parsed.attachments.length > 0)) {
            addMessage({
              channel: "facebook",
              senderId,
              senderName,
              text: parsed.text,
              type: parsed.type as any,
              attachments: parsed.attachments,
              metadata: parsed.metadata,
              direction: "incoming",
              timestamp: new Date().toISOString(),
              conversationId: conv.id,
            });

            // Auto-reply with AI (page always online)
            const userMessage = parsed.text || (parsed.type === "audio" ? "Voice message" : "");
            let imageUrl: string | undefined;
            if (parsed.attachments && parsed.attachments.length > 0) {
              const img = parsed.attachments.find((a: any) => a.type === "image");
              if (img?.url) imageUrl = img.url;
            }
            if (userMessage || imageUrl) {
              (async () => {
                try {
                  // Avoid duplicate reply if sync (or a prior webhook) already replied
                  const recentOutgoing = getMessages("facebook").some(
                    (m) => m.conversationId === conv.id && m.direction === "outgoing" && Date.now() - new Date(m.timestamp).getTime() < 30000
                  );
                  if (recentOutgoing) return;
                  const msgMid = parsed.metadata?.mid;
                  if (msgMid && hasAiReplied(msgMid)) return;
                  if (msgMid) markAiReplied(msgMid);
                  const aiReply = await generateAiReply({
                    conversationId: conv.id,
                    message: userMessage || "Customer sent a message",
                    senderName,
                    channel: "facebook",
                    imageUrl,
                  });
                  if (aiReply) {
                    // Get page access token
                    const state = getChannelState("facebook");
                    if (state.connected && state.pageAccessToken) {
                      // Send reply via Messenger
                      await sendMessengerMessage(state.pageAccessToken, senderId, aiReply);
                    }
                    // Store outgoing message
                    addMessage({
                      channel: "facebook",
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
      }
    }

    return NextResponse.json({ status: "ok" }, { status: 200 });
  } catch (error) {
    console.error("Facebook webhook error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
import { NextRequest, NextResponse } from "next/server";
import { getMessageById, updateMessage, getChannelState } from "@/lib/store";

// Instagram Send API expects named reactions; Messenger accepts raw emoji.
const IG_REACTIONS: Record<string, string> = {
  "❤️": "love",
  "❤": "love",
  "😆": "haha",
  "😮": "wow",
  "😢": "sad",
  "😡": "angry",
  "👍": "like",
};

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, messageId, emoji } = body;

    if (!messageId) {
      return NextResponse.json({ error: "Missing messageId" }, { status: 400 });
    }

    const msg = getMessageById(messageId);
    if (!msg) {
      return NextResponse.json({ error: "Message not found" }, { status: 404 });
    }

    if (action === "react" || action === "unreact") {
      const metadata = { ...(msg.metadata || {}) };
      if (action === "react") {
        metadata.reaction = emoji || "❤️";
      } else {
        delete metadata.reaction;
      }

      // Send the reaction to the platform using Messenger Send API (sender_action).
      // Facebook: { recipient, sender_action: "react"|"unreact", payload: { message_id, reaction } }
      if (
        msg.metadata?.mid &&
        (msg.channel === "facebook" || msg.channel === "instagram")
      ) {
        const state = getChannelState(msg.channel);
        if (state.connected && state.pageAccessToken) {
          try {
            const payload: Record<string, any> = { message_id: msg.metadata.mid };
            if (action === "react") {
              payload.reaction =
                msg.channel === "instagram"
                  ? IG_REACTIONS[emoji] || "love"
                  : emoji || "❤️";
            }
            const res = await fetch(
              `https://graph.facebook.com/v25.0/me/messages?access_token=${state.pageAccessToken}`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  recipient: { id: msg.senderId },
                  sender_action: action === "react" ? "react" : "unreact",
                  payload,
                }),
              }
            );
            const data = await res.json();
            if (data.error) {
              console.error("Platform reaction error:", data.error);
              return NextResponse.json(
                { error: data.error.message || "Platform rejected the reaction" },
                { status: 502 }
              );
            }
          } catch (err) {
            console.error("Platform reaction failed:", err);
            return NextResponse.json(
              { error: "Could not reach the platform" },
              { status: 502 }
            );
          }
        }
      }

      const updated = updateMessage(msg.id, { metadata });
      return NextResponse.json({ message: updated });
    }

    if (action === "report") {
      const updated = updateMessage(msg.id, {
        metadata: { ...(msg.metadata || {}), reported: true },
      });
      return NextResponse.json({ message: updated });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    console.error("Message action error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

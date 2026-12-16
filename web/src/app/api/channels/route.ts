import { NextRequest, NextResponse } from "next/server";
import {
  getAllChannelStates,
  connectChannel,
  disconnectChannel,
} from "@/lib/store";
import { disconnectPersonal } from "@/lib/telegram-personal";

const FACEBOOK_APP_ID = process.env.FACEBOOK_APP_ID || "";
const FACEBOOK_APP_SECRET = process.env.FACEBOOK_APP_SECRET || "";

export async function GET() {
  const states = getAllChannelStates();
  // Don't expose tokens in the response
  const safe: Record<string, { connected: boolean; account?: string; connectedAt?: string }> = {};
  for (const [key, val] of Object.entries(states)) {
    safe[key] = {
      connected: val.connected,
      account: val.account,
      connectedAt: val.connectedAt,
    };
  }
  return NextResponse.json({ channels: safe });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { channel, action, account, pageId, pageAccessToken, token } = body;

    if (!channel || !["facebook", "instagram", "whatsapp", "telegram", "telegram-personal"].includes(channel)) {
      return NextResponse.json({ error: "Invalid channel" }, { status: 400 });
    }

    if (action === "connect") {
      // Token-based Facebook connection
      if (channel === "facebook" && token) {
        // Verify the token using debug_token
        const appAccessToken = `${FACEBOOK_APP_ID}|${FACEBOOK_APP_SECRET}`;
        const debugRes = await fetch(
          `https://graph.facebook.com/v18.0/debug_token?input_token=${encodeURIComponent(token)}&access_token=${encodeURIComponent(appAccessToken)}`
        );
        const debugData = await debugRes.json();

        if (!debugData.data?.is_valid) {
          return NextResponse.json(
            { error: debugData.data?.error?.message || "Invalid or expired token" },
            { status: 400 }
          );
        }

        const scopes = debugData.data.scopes || [];
        if (!scopes.includes("pages_messaging")) {
          return NextResponse.json(
            { error: "Token missing pages_messaging permission" },
            { status: 400 }
          );
        }

        const verifiedPageId = debugData.data.profile_id || pageId;
        if (!verifiedPageId) {
          return NextResponse.json(
            { error: "Could not determine Page ID from token" },
            { status: 400 }
          );
        }

        // Store connection with verified token
        connectChannel("facebook", verifiedPageId, verifiedPageId, token);

        // Also connect Instagram (linked to same page)
        connectChannel("instagram", verifiedPageId, verifiedPageId, token);

        const states = getAllChannelStates();
        return NextResponse.json({
          channel: {
            connected: true,
            account: verifiedPageId,
            connectedAt: states.facebook.connectedAt,
          },
          message: "Facebook Page connected successfully",
        });
      }

      // WhatsApp token-based connection
      if (channel === "whatsapp" && token && pageId) {
        connectChannel("whatsapp", pageId, pageId, token);
        const states = getAllChannelStates();
        return NextResponse.json({
          channel: {
            connected: true,
            account: pageId,
            connectedAt: states.whatsapp.connectedAt,
          },
          message: "WhatsApp connected successfully",
        });
      }

      // Telegram bot token connection
      if (channel === "telegram" && token) {
        try {
          const meRes = await fetch(`https://api.telegram.org/bot${token}/getMe`);
          const meData = await meRes.json();
          if (!meData.ok) {
            return NextResponse.json({ error: meData.description || "Invalid bot token" }, { status: 400 });
          }
          const botUsername = meData.result?.username || "bot";
          connectChannel("telegram", botUsername, String(meData.result.id), token);
          // Auto-register webhook
          try {
            const appUrl = process.env.NEXT_PUBLIC_APP_URL || "";
            if (appUrl) {
              await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ url: `${appUrl}/api/webhooks/telegram` }),
              });
            }
          } catch (e) {
            console.error("Telegram setWebhook failed:", e);
          }
          const states = getAllChannelStates();
          return NextResponse.json({
            channel: { connected: true, account: botUsername, connectedAt: states.telegram.connectedAt },
            message: `Telegram bot @${botUsername} connected successfully`,
          });
        } catch (e) {
          return NextResponse.json({ error: "Failed to verify bot token" }, { status: 400 });
        }
      }

      // Generic connect (for Instagram without token, etc.)
      connectChannel(channel, account || `${channel}_account`, pageId, pageAccessToken);
    } else if (action === "disconnect") {
      if (channel === "telegram-personal") {
        await disconnectPersonal();
      } else {
        disconnectChannel(channel);
      }
    } else if (action === "verify_token") {
      // Verify a token without connecting
      const appAccessToken = `${FACEBOOK_APP_ID}|${FACEBOOK_APP_SECRET}`;
      const debugRes = await fetch(
        `https://graph.facebook.com/v18.0/debug_token?input_token=${encodeURIComponent(token)}&access_token=${encodeURIComponent(appAccessToken)}`
      );
      const debugData = await debugRes.json();
      return NextResponse.json({ debug: debugData });
    } else {
      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }

    const states = getAllChannelStates();
    const safe = {
      connected: states[channel].connected,
      account: states[channel].account,
      connectedAt: states[channel].connectedAt,
    };

    return NextResponse.json({ channel: safe });
  } catch (error) {
    console.error("Channel API error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
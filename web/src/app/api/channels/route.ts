import { NextRequest, NextResponse } from "next/server";
import {
  getAllChannelStates,
  connectChannel,
  disconnectChannel,
} from "@/lib/store";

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
    const { channel, action, account, pageId, pageAccessToken } = body;

    if (!channel || !["facebook", "instagram", "whatsapp"].includes(channel)) {
      return NextResponse.json({ error: "Invalid channel" }, { status: 400 });
    }

    if (action === "connect") {
      connectChannel(channel, account || `${channel}_account`, pageId, pageAccessToken);
    } else if (action === "disconnect") {
      // Revoke/clear stored tokens
      disconnectChannel(channel);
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

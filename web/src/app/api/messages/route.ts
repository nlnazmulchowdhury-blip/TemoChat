import { NextRequest, NextResponse } from "next/server";
import { getMessages, getConversations, addMessage } from "@/lib/store";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const channel = searchParams.get("channel") || undefined;
  const conversationId = searchParams.get("conversationId") || undefined;

  const messages = getMessages(channel, conversationId);
  const conversations = getConversations();

  return NextResponse.json({ messages, conversations });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { channel, senderId, senderName, text, conversationId } = body;

    if (!channel || !senderId || !text) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const msg = addMessage({
      channel,
      senderId,
      senderName,
      text,
      direction: "outgoing",
      timestamp: new Date().toISOString(),
      conversationId: conversationId || `${channel}:${senderId}`,
    });

    return NextResponse.json({ message: msg });
  } catch (error) {
    console.error("Message API error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

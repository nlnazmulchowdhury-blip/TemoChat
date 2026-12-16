import { NextRequest, NextResponse } from "next/server";
import { updateConversation, getConversations } from "@/lib/store";

export async function GET() {
  return NextResponse.json({ conversations: getConversations() });
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { conversationId, status, assignedTo } = body;
    if (!conversationId) {
      return NextResponse.json({ error: "Missing conversationId" }, { status: 400 });
    }
    const conv = updateConversation(conversationId, { status, assignedTo });
    if (!conv) {
      return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    }
    return NextResponse.json({ conversation: conv });
  } catch (error) {
    console.error("Conversation update error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
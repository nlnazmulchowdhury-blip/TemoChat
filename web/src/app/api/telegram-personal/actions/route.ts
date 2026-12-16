import { NextRequest, NextResponse } from "next/server";
import {
  editMessage,
  deleteMessages,
  forwardMessages,
  pinMessage,
  markAsRead,
} from "@/lib/telegram-personal";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const action = body?.action;

    if (action === "edit") {
      const res = await editMessage(String(body.chatId), String(body.messageId), String(body.text || ""));
      return NextResponse.json(res);
    }
    if (action === "delete") {
      const ids = Array.isArray(body.messageIds) ? body.messageIds.map(String) : [String(body.messageId)];
      const res = await deleteMessages(String(body.chatId), ids, body.revoke !== false);
      return NextResponse.json(res);
    }
    if (action === "forward") {
      const ids = Array.isArray(body.messageIds) ? body.messageIds.map(String) : [String(body.messageId)];
      const res = await forwardMessages(String(body.toChatId), String(body.fromChatId), ids);
      return NextResponse.json(res);
    }
    if (action === "pin" || action === "unpin") {
      const res = await pinMessage(String(body.chatId), String(body.messageId), action === "unpin");
      return NextResponse.json(res);
    }
    if (action === "markRead") {
      const res = await markAsRead(String(body.chatId));
      return NextResponse.json(res);
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error: any) {
    console.error("tg-personal actions error:", error);
    return NextResponse.json({ error: error?.message || "Internal error" }, { status: 500 });
  }
}
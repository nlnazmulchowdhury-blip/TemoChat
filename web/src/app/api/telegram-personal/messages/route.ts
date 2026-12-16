import { NextRequest, NextResponse } from "next/server";
import { getMessagesPage } from "@/lib/telegram-personal";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const chatId = searchParams.get("chatId");
    if (!chatId) return NextResponse.json({ error: "chatId required" }, { status: 400 });
    const limit = Number(searchParams.get("limit") || 50);
    const offsetId = searchParams.get("offsetId") || undefined;
    const res = await getMessagesPage(chatId, limit, offsetId ? Number(offsetId) : undefined);
    return NextResponse.json(res);
  } catch (error: any) {
    console.error("tg-personal messages error:", error);
    return NextResponse.json({ error: error?.message || "Internal error" }, { status: 500 });
  }
}
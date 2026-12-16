import { NextRequest, NextResponse } from "next/server";
import { searchMessages } from "@/lib/telegram-personal";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q") || "";
    if (!query.trim()) return NextResponse.json({ messages: [] });
    const chatId = searchParams.get("chatId") || undefined;
    const limit = Number(searchParams.get("limit") || 50);
    const res = await searchMessages(chatId, query, limit);
    return NextResponse.json(res);
  } catch (error: any) {
    console.error("tg-personal search error:", error);
    return NextResponse.json({ error: error?.message || "Internal error" }, { status: 500 });
  }
}
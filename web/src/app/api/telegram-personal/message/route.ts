import { NextRequest, NextResponse } from "next/server";
import { getMessage } from "@/lib/telegram-personal";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const chatId = searchParams.get("chatId");
    const id = searchParams.get("id");
    if (!chatId || !id) return NextResponse.json({ error: "chatId and id required" }, { status: 400 });
    const res = await getMessage(chatId, id);
    return NextResponse.json(res);
  } catch (error: any) {
    console.error("tg-personal message error:", error);
    return NextResponse.json({ error: error?.message || "Internal error" }, { status: 500 });
  }
}
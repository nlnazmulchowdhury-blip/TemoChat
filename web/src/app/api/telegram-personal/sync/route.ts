import { NextResponse } from "next/server";
import { syncToStore } from "@/lib/telegram-personal";


export async function POST() {
  try {
    const res = await syncToStore();
    return NextResponse.json({ ok: true, ...res });
  } catch (error: any) {
    console.error("tg-personal sync error:", error);
    return NextResponse.json({ error: error?.message || "Internal error" }, { status: 500 });
  }
}
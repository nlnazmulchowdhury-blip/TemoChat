import { NextResponse } from "next/server";
import { getStatus } from "@/lib/telegram-personal";


export async function GET() {
  try {
    return NextResponse.json(getStatus());
  } catch (error) {
    console.error("tg-personal status error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
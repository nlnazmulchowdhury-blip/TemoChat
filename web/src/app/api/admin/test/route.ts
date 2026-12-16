import { NextRequest, NextResponse } from "next/server";
import { generateAiReply } from "@/lib/gemini";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const service = body?.service || "gemini";
    if (service === "gemini") {
      const reply = await generateAiReply({
        conversationId: "admin-test",
        message: "Say hello in one short sentence.",
        senderName: "Admin",
        channel: "admin",
      });
      if (reply) {
        return NextResponse.json({ ok: true, service, reply });
      }
      return NextResponse.json({ ok: false, service, error: "No reply (check API key / model)" }, { status: 502 });
    }
    return NextResponse.json({ ok: false, error: "Unknown service" }, { status: 400 });
  } catch (error) {
    console.error("Admin test error:", error);
    return NextResponse.json({ ok: false, error: "Test failed" }, { status: 500 });
  }
}

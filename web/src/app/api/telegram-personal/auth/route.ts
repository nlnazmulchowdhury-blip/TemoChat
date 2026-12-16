import { NextRequest, NextResponse } from "next/server";
import {
  startPhoneAuth,
  submitCode,
  submitPassword,
  startQrAuth,
  disconnectPersonal,
  getStatus,
} from "@/lib/telegram-personal";


export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const action = body?.action;

    if (action === "phone_start") {
      const phone = String(body?.phone || "").trim();
      if (!phone) return NextResponse.json({ error: "Phone number required" }, { status: 400 });
      const res = await startPhoneAuth(phone);
      return NextResponse.json({ ok: true, ...res });
    }

    if (action === "phone_code") {
      const code = String(body?.code || "").trim();
      if (!code) return NextResponse.json({ error: "Code required" }, { status: 400 });
      const res = await submitCode(code);
      return NextResponse.json({ ok: true, ...res });
    }

    if (action === "password") {
      const password = String(body?.password || "");
      if (!password) return NextResponse.json({ error: "Password required" }, { status: 400 });
      const res = await submitPassword(password);
      return NextResponse.json({ ok: true, ...res });
    }

    if (action === "qr_start") {
      const res = await startQrAuth();
      return NextResponse.json({ ok: true, ...res });
    }

    if (action === "disconnect") {
      await disconnectPersonal();
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error: any) {
    console.error("tg-personal auth error:", error);
    return NextResponse.json({ error: error?.message || "Internal error" }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json(getStatus());
}
import { NextRequest, NextResponse } from "next/server";
import { storeAudioFile } from "@/lib/store";

const CAMELRUN_API_KEY = process.env.CAMELRUN_API_KEY || "";
const CAMELRUN_BASE_URL = "https://run.camelai.com";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { text, voice, model, format } = body;

    if (!text) {
      return NextResponse.json({ error: "Missing text" }, { status: 400 });
    }

    if (!CAMELRUN_API_KEY) {
      return NextResponse.json({ error: "CamelAI API key not configured" }, { status: 503 });
    }

    const res = await fetch(`${CAMELRUN_BASE_URL}/v2/speech`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${CAMELRUN_API_KEY}`,
      },
      body: JSON.stringify({
        input: text,
        voice: voice || "coral",
        model: model || "gpt-4o-mini-tts",
        format: format || "mp3",
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error("CamelAI speech error:", res.status, errText);
      return NextResponse.json(
        { error: `Speech synthesis failed: ${res.status}` },
        { status: res.status }
      );
    }

    const audioBuffer = await res.arrayBuffer();
    const mimeType = res.headers.get("content-type") || "audio/mpeg";
    const mediaId = res.headers.get("x-media-id");

    // Store audio for playback
    const audioId = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    storeAudioFile(audioId, Buffer.from(audioBuffer), mimeType);

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "";
    const audioUrl = `${appUrl}/api/audio?id=${audioId}`;

    return NextResponse.json({
      audioUrl,
      audioId,
      mediaId,
      mimeType,
    });
  } catch (error) {
    console.error("Speech API error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
import { NextRequest, NextResponse } from "next/server";

const CAMELRUN_API_KEY = process.env.CAMELRUN_API_KEY || "";
const CAMELRUN_BASE_URL = "https://run.camelai.com";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { audioBase64, filename, model, prompt } = body;

    if (!audioBase64) {
      return NextResponse.json({ error: "Missing audio data" }, { status: 400 });
    }

    if (!CAMELRUN_API_KEY) {
      return NextResponse.json({ error: "CamelAI API key not configured" }, { status: 503 });
    }

    const res = await fetch(`${CAMELRUN_BASE_URL}/v2/transcriptions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${CAMELRUN_API_KEY}`,
      },
      body: JSON.stringify({
        audioBase64,
        filename: filename || "audio.webm",
        model: model || "whisper-1",
        prompt,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error("CamelAI transcription error:", res.status, errText);
      return NextResponse.json(
        { error: `Transcription failed: ${res.status}` },
        { status: res.status }
      );
    }

    const data = await res.json();
    return NextResponse.json({
      text: data.text || "",
      model: data.model,
      costUsd: data.costUsd,
      id: data.id,
    });
  } catch (error) {
    console.error("Transcription API error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
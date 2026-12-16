import { NextRequest, NextResponse } from "next/server";
import { getAudioFile, storeAudioFile } from "@/lib/store";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const id = searchParams.get("id");

  if (!id) {
    return NextResponse.json({ error: "Missing audio id" }, { status: 400 });
  }

  const audio = getAudioFile(id);
  if (!audio) {
    return NextResponse.json({ error: "Audio not found" }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(audio.data), {
    status: 200,
    headers: {
      "Content-Type": audio.mimeType,
      "Content-Length": audio.data.length.toString(),
      "Cache-Control": "public, max-age=3600",
      "Accept-Ranges": "bytes",
    },
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { audioBase64, mimeType } = body;

    if (!audioBase64) {
      return NextResponse.json({ error: "Missing audio data" }, { status: 400 });
    }

    const audioId = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const buffer = Buffer.from(audioBase64, "base64");
    storeAudioFile(audioId, buffer, mimeType || "audio/webm");

    const audioUrl = `/api/audio?id=${audioId}`;

    return NextResponse.json({ id: audioId, url: audioUrl });
  } catch (error) {
    console.error("Audio upload error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
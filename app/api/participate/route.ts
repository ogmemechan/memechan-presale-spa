import { addParticipant } from "@/lib/validationSchema";
import { NextRequest, NextResponse } from "next/server";
import { kv } from "@vercel/kv";
import { z } from "zod";

import { Ratelimit } from "@upstash/ratelimit";

const ratelimit = new Ratelimit({
  redis: kv,
  limiter: Ratelimit.slidingWindow(5, "10 s"),
});

export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for") ?? "127.0.0.1";
  console.log("ip:", ip);
  if (typeof ip !== "string") {
    return NextResponse.json(400);
  }

  const { success, pending, limit, reset, remaining } = await ratelimit.limit(
    ip
  );

  if (!success) {
    console.log("Rate limit exceeded for IP:", ip);
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }
  try {
    const body = await request.json();

    console.log(body);

    addParticipant.parse(body);

    const existingParticipant = await kv.get(body.signature);
    if (existingParticipant) {
      return NextResponse.json(
        { message: "Signature already exists" },
        { status: 400 }
      );
    }

    await kv.set(body.signature, body);

    return NextResponse.json(
      { message: "Participant added successfully" },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ errors: error.errors }, { status: 400 });
    }

    return NextResponse.json({ message: "error" }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for") ?? "127.0.0.1";
  console.log("ip:", ip);
  if (typeof ip !== "string") {
    return NextResponse.json(400);
  }

  const { success, pending, limit, reset, remaining } = await ratelimit.limit(
    ip
  );

  if (!success) {
    console.log("Rate limit exceeded for IP:", ip);
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }
  try {
    const { searchParams } = new URL(request.url);
    const signature = searchParams.get("signature");

    if (!signature) {
      return NextResponse.json(
        { error: "Signature is required" },
        { status: 400 }
      );
    }

    const participant = await kv.get(signature);

    if (!participant) {
      return NextResponse.json(
        { error: "Participant not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(participant, { status: 200 });
  } catch (error) {
    console.error("Error fetching participant:", error);
    return NextResponse.json(
      { message: "Internal Server Error" },
      { status: 500 }
    );
  }
}

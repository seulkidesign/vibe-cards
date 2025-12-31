import { NextResponse } from "next/server";

type Mood = "gentle" | "focus" | "brave" | "calm";

// ✅ 서버 메모리 기반 중복 방지 (dev 재시작하면 초기화됨)
const recent = new Set<string>();
const MAX_RECENT = 20;

function remember(en: string) {
  recent.add(en);

  if (recent.size > MAX_RECENT) {
    const first = recent.values().next().value;
    if (typeof first === "string") {
      recent.delete(first);
    }
  }
}

function safeJsonParse(text: string) {
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1));
      } catch {}
    }
    return null;
  }
}

function fallbackQuote(mood: Mood) {
  const samples = {
    gentle: { en: "Your pace is allowed to be human.", ko: "너의 속도는 인간적인 그대로여도 괜찮아." },
    focus: { en: "Protect your attention like it’s money.", ko: "집중력은 돈처럼 아껴 써야 해." },
    brave: { en: "Do the next honest thing.", ko: "다음으로 가장 정직한 일을 해." },
    calm: { en: "Let it be simple for now.", ko: "지금은 단순해도 괜찮아." },
  } as const;
  return samples[mood];
}

async function generateWithOpenAI(mood: Mood, seed: string) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    const fb = fallbackQuote(mood);
    remember(fb.en);
    return { ...fb, mood, _fallback: true, _reason: "Missing OPENAI_API_KEY" };
  }

  const system = `
You write short, original, uplifting micro-quotes.
Return ONLY valid JSON with keys: en, ko.
- en: natural English, 8–16 words.
- ko: natural Korean translation, not literal, 1–2 lines.
No emojis. No extra keys. No surrounding commentary.
`;

  const user = `
Generate a NEW micro-quote for mood="${mood}".
Avoid clichés and DO NOT repeat phrasing.
Make it clearly different from common affirmations.
Seed: ${seed}
`;

  const r = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-5.2",
      input: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      max_output_tokens: 160,
    }),
  });

  if (!r.ok) {
    const fb = fallbackQuote(mood);
    remember(fb.en);
    return { ...fb, mood, _fallback: true, _reason: "OpenAI request failed" };
  }

  const data = await r.json();
  const text =
    data?.output_text ??
    data?.output?.[0]?.content?.[0]?.text ??
    "";

  const parsed = safeJsonParse(String(text)) as { en?: string; ko?: string } | null;
  const en = parsed?.en?.trim();
  const ko = parsed?.ko?.trim();

  if (!en || !ko) {
    const fb = fallbackQuote(mood);
    remember(fb.en);
    return { ...fb, mood, _fallback: true, _reason: "JSON parse failed" };
  }

  // ✅ 서버 중복 방지
  if (recent.has(en)) {
    const fb = fallbackQuote(mood);
    remember(fb.en);
    return { ...fb, mood, _deduped: true };
  }

  remember(en);
  return { en, ko, mood };
}

/** ✅ GET: 브라우저에서 열어도 바로 테스트 가능 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const moodParam = (url.searchParams.get("mood") || "calm") as Mood;
  const mood: Mood = ["gentle", "focus", "brave", "calm"].includes(moodParam)
    ? moodParam
    : "calm";

  const seed = `get-${Date.now()}-${Math.random().toString(16).slice(2)}`;

  try {
    const result = await generateWithOpenAI(mood, seed);
    return NextResponse.json({ ...result, _method: "GET" }, { status: 200 });
  } catch {
    const fb = fallbackQuote(mood);
    remember(fb.en);
    return NextResponse.json({ ...fb, mood, _fallback: true, _method: "GET" }, { status: 200 });
  }
}

/** ✅ POST: 앱에서 사용 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { mood?: Mood; seed?: string } | null;
  const mood: Mood = body?.mood ?? "calm";
  const seed = body?.seed ?? `post-${Date.now()}-${Math.random().toString(16).slice(2)}`;

  try {
    const result = await generateWithOpenAI(mood, seed);
    return NextResponse.json({ ...result, _method: "POST" }, { status: 200 });
  } catch {
    const fb = fallbackQuote(mood);
    remember(fb.en);
    return NextResponse.json({ ...fb, mood, _fallback: true, _method: "POST" }, { status: 200 });
  }
}

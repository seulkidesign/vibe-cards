"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Heart, Share2, Bookmark, ChevronDown } from "lucide-react";

type Mood = "gentle" | "focus" | "brave" | "calm";

type Quote = {
  en: string;
  ko: string;
  mood: Mood;
};

type Card = {
  id: string;
  quote: Quote;
  imageUrl: string;
  createdAt: number;
};

const SAVE_KEY = "vibe_cards_saved_v5";
const LIKE_KEY = "vibe_cards_liked_v1";

function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function moodLabel(mood: Mood) {
  return mood.charAt(0).toUpperCase() + mood.slice(1);
}

function imageByMood(mood: Mood) {
  const seed = `${mood}-${Math.floor(Math.random() * 100000)}`;
  return `https://picsum.photos/seed/${encodeURIComponent(seed)}/1080/1920`;
}

function randomMood(): Mood {
  const moods: Mood[] = ["gentle", "focus", "brave", "calm"];
  return moods[Math.floor(Math.random() * moods.length)];
}

function normalizeStoredCard(raw: any): Card | null {
  if (!raw || typeof raw !== "object") return null;

  if (raw.quote && typeof raw.quote === "object") {
    const en = String(raw.quote.en ?? "").trim();
    const ko = String(raw.quote.ko ?? "").trim();
    const mood = (raw.quote.mood as Mood) ?? (raw.mood as Mood) ?? "calm";
    if (!en) return null;

    return {
      id: String(raw.id ?? uid()),
      quote: { en, ko, mood },
      imageUrl: String(raw.imageUrl ?? imageByMood(mood)),
      createdAt: Number(raw.createdAt ?? Date.now()),
    };
  }

  const en = String(raw.text ?? "").trim();
  const mood = (raw.mood as Mood) ?? "calm";
  if (!en) return null;

  return {
    id: String(raw.id ?? uid()),
    quote: { en, ko: "", mood },
    imageUrl: String(raw.imageUrl ?? imageByMood(mood)),
    createdAt: Number(raw.createdAt ?? Date.now()),
  };
}

function loadCards(key: string): Card[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.map(normalizeStoredCard).filter((x): x is Card => Boolean(x));
  } catch {
    return [];
  }
}

function saveCards(key: string, data: Card[]) {
  localStorage.setItem(key, JSON.stringify(data));
}

async function fetchQuote(mood: Mood, seed: string): Promise<Quote> {
  const r = await fetch("/api/quote", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mood, seed }),
    cache: "no-store",
  });

  const data = await r.json().catch(() => ({} as any));
  const en = String(data.en ?? "").trim();
  const ko = String(data.ko ?? "").trim();
  const m = (data.mood as Mood) ?? mood;

  return {
    en: en || "Let it be simple for now.",
    ko: ko || "지금은 단순해도 괜찮아.",
    mood: m,
  };
}

export default function Home() {
  const [card, setCard] = useState<Card | null>(null);
  const [saved, setSaved] = useState<Card[]>([]);
  const [liked, setLiked] = useState<Card[]>([]);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [saveFlash, setSaveFlash] = useState(false);
  const [loadingQuote, setLoadingQuote] = useState(false);

  const lockRef = useRef(false);
  const touchStartY = useRef<number | null>(null);
  const recentEnsRef = useRef<string[]>([]); // ✅ 중복 방지

  useEffect(() => {
    const s = loadCards(SAVE_KEY);
    const l = loadCards(LIKE_KEY);

    setSaved(s);
    setLiked(l);

    // 마이그레이션(레거시 구조를 최신으로 저장)
    saveCards(SAVE_KEY, s);
    saveCards(LIKE_KEY, l);

    nextCard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function nextCard() {
    // ✅ debounce만 걸고 API와 분리(멈춤 방지)
    if (lockRef.current) return;
    lockRef.current = true;
    setTimeout(() => (lockRef.current = false), 400);

    setLoadingQuote(true);
    setImgLoaded(false);

    const mood = randomMood();

    try {
      const seed1 = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      let q = await fetchQuote(mood, seed1);

      // ✅ 최근 10개와 동일하면 한 번 더 재요청
      const recent = recentEnsRef.current;
      const isDup = recent.includes(q.en);

      if (isDup) {
        const seed2 = `${Date.now()}-${Math.random().toString(16).slice(2)}-retry`;
        q = await fetchQuote(mood, seed2);
      }

      recentEnsRef.current = [q.en, ...recent].slice(0, 10);

      setCard({
        id: uid(),
        quote: q,
        imageUrl: imageByMood(q.mood),
        createdAt: Date.now(),
      });
    } catch {
      setCard({
        id: uid(),
        quote: {
          en: "Let it be simple for now.",
          ko: "지금은 단순해도 괜찮아.",
          mood,
        },
        imageUrl: imageByMood(mood),
        createdAt: Date.now(),
      });
    } finally {
      setLoadingQuote(false);
    }
  }

  function onWheel(e: React.WheelEvent) {
    if (Math.abs(e.deltaY) > 40) nextCard();
  }

  function onTouchStart(e: React.TouchEvent) {
    touchStartY.current = e.touches[0].clientY;
  }

  function onTouchEnd(e: React.TouchEvent) {
    if (touchStartY.current === null) return;
    const delta = touchStartY.current - e.changedTouches[0].clientY;
    if (Math.abs(delta) > 50) nextCard();
    touchStartY.current = null;
  }

  function toggleLike() {
    if (!card) return;
    const key = card.quote.en;

    const exists = liked.some((c) => c.quote?.en === key);
    const next = exists ? liked.filter((c) => c.quote?.en !== key) : [card, ...liked];

    setLiked(next);
    saveCards(LIKE_KEY, next);
  }

  function toggleSave() {
    if (!card) return;
    const key = card.quote.en;

    const exists = saved.some((c) => c.quote?.en === key);
    const next = exists ? saved.filter((c) => c.quote?.en !== key) : [card, ...saved];

    setSaved(next);
    saveCards(SAVE_KEY, next);

    if (!exists) {
      setSaveFlash(true);
      setTimeout(() => setSaveFlash(false), 850);
    }
  }

  async function onShare() {
    if (!card) return;
    const text = `${card.quote.en}\n${card.quote.ko}\n— Vibe Cards`;

    try {
      if (navigator.share) await navigator.share({ text });
      else await navigator.clipboard.writeText(text);
    } catch {}
  }

  const isLiked = useMemo(
    () => !!card && liked.some((c) => c.quote?.en === card.quote.en),
    [liked, card]
  );

  const isSaved = useMemo(
    () => !!card && saved.some((c) => c.quote?.en === card.quote.en),
    [saved, card]
  );

  return (
    <main className="min-h-[100svh] bg-neutral-950 flex items-center justify-center px-4">
      <div
        className="w-full max-w-[420px]"
        onWheel={onWheel}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <div className="relative rounded-3xl overflow-hidden shadow-2xl border border-white/10">
          {/* Saved 카운트 + 이동 */}
          <Link
            href="/saved"
            className="absolute top-3 right-3 z-20 inline-flex items-center gap-2 text-xs bg-black/40 px-3 py-1 rounded-full text-white/85 backdrop-blur border border-white/10"
          >
            Saved {saved.length}
            <ChevronDown size={14} />
          </Link>

          {/* 이미지 */}
          {card && (
            <img
              src={card.imageUrl}
              alt=""
              onLoad={() => setImgLoaded(true)}
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
                imgLoaded ? "opacity-100" : "opacity-0"
              }`}
            />
          )}

          {/* 가독성 오버레이 */}
          <div className="absolute inset-0 bg-black/45" />

          {/* 내용 */}
          <div className="relative min-h-[70svh] p-6 flex flex-col justify-end">
            <span className="mb-4 text-xs bg-black/40 px-3 py-1 rounded-full w-fit text-white/80 border border-white/10 backdrop-blur">
              {card ? moodLabel(card.quote.mood) : "…"}
            </span>

            {/* 문구(Next와 겹치지 않게 mb-16) */}
            <div className="mb-16 bg-black/40 p-4 rounded-2xl border border-white/10 backdrop-blur max-w-[92%]">
              <p className="text-[clamp(18px,5.2vw,28px)] font-medium leading-snug text-white">
                {loadingQuote ? "Generating…" : card?.quote.en ?? ""}
              </p>
              <p className="mt-2 text-sm text-white/70 leading-relaxed">
                {loadingQuote ? "문구를 만들고 있어요…" : card?.quote.ko ?? ""}
              </p>
            </div>
          </div>

          {/* 우측 아이콘 */}
          <div className="absolute right-4 bottom-32 z-20 flex flex-col gap-4 items-center">
            <button
              onClick={toggleLike}
              aria-label="Like"
              className="p-2 rounded-2xl bg-black/30 border border-white/10 backdrop-blur transition active:scale-95"
            >
              <Heart size={26} className={isLiked ? "fill-red-500 text-red-500" : "text-white"} />
            </button>

            <button
              onClick={onShare}
              aria-label="Share"
              className="p-2 rounded-2xl bg-black/30 border border-white/10 backdrop-blur transition active:scale-95"
            >
              <Share2 size={24} className="text-white" />
            </button>

            <button
              onClick={toggleSave}
              aria-label="Save"
              className="p-2 rounded-2xl bg-black/30 border border-white/10 backdrop-blur transition active:scale-95"
            >
              <Bookmark size={24} className={isSaved ? "fill-white text-white" : "text-white"} />
            </button>
          </div>

          {/* Next 버튼 */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20">
            <button
              onClick={nextCard}
              disabled={loadingQuote}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white text-black font-semibold shadow-md active:scale-[0.98] disabled:opacity-60"
              aria-label="Next"
            >
              Next
            </button>
          </div>

          {/* 저장 피드백 */}
          {saveFlash && (
            <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none">
              <div className="bg-black/60 px-4 py-2 rounded-full text-sm text-white border border-white/10 backdrop-blur">
                Saved ✓
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

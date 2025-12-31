"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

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

function normalizeStoredCard(raw: any): Card | null {
  if (!raw || typeof raw !== "object") return null;

  if (raw.quote && typeof raw.quote === "object") {
    const en = String(raw.quote.en ?? "").trim();
    const ko = String(raw.quote.ko ?? "").trim();
    const mood = (raw.quote.mood as Mood) ?? "calm";
    if (!en) return null;

    return {
      id: String(raw.id ?? Math.random()),
      quote: { en, ko, mood },
      imageUrl: String(raw.imageUrl ?? ""),
      createdAt: Number(raw.createdAt ?? Date.now()),
    };
  }

  const en = String(raw.text ?? "").trim();
  const mood = (raw.mood as Mood) ?? "calm";
  if (!en) return null;

  return {
    id: String(raw.id ?? Math.random()),
    quote: { en, ko: "", mood },
    imageUrl: String(raw.imageUrl ?? ""),
    createdAt: Number(raw.createdAt ?? Date.now()),
  };
}

export default function SavedPage() {
  const [cards, setCards] = useState<Card[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) {
        setCards([]);
        return;
      }

      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        setCards([]);
        return;
      }

      const normalized = parsed
        .map(normalizeStoredCard)
        .filter((x): x is Card => Boolean(x));

      setCards(normalized);
    } catch {
      setCards([]);
    }
  }, []);

  return (
    <main className="min-h-[100svh] bg-neutral-950 text-white px-4 py-6">
      <div className="max-w-[420px] mx-auto">
        <header className="flex items-center justify-between mb-6">
          <h1 className="text-lg font-semibold">Saved</h1>
          <Link
            href="/"
            className="text-sm underline underline-offset-4 text-white/70 hover:text-white"
          >
            Back
          </Link>
        </header>

        {cards.length === 0 ? (
          <p className="text-sm text-white/60 text-center mt-20">
            No saved cards yet.
          </p>
        ) : (
          <ul className="space-y-4">
            {cards.map((card) => (
              <li
                key={card.id}
                className="rounded-2xl overflow-hidden border border-white/10 bg-black/40"
              >
                <div className="relative h-40">
                  {card.imageUrl ? (
                    <img
                      src={card.imageUrl}
                      alt=""
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : (
                    <div className="absolute inset-0 bg-white/5" />
                  )}
                  <div className="absolute inset-0 bg-black/45" />
                </div>

                <div className="p-4">
                  <p className="text-base font-medium leading-snug">{card.quote.en}</p>
                  {card.quote.ko ? (
                    <p className="mt-2 text-sm text-white/70">{card.quote.ko}</p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}

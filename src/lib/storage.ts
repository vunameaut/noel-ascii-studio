import { randomBytes } from "crypto";
import { mkdir, readFile, writeFile } from "fs/promises";
import os from "os";
import path from "path";
import type { CardPayload } from "./ascii/types";

const CARDS_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "noel-cards")
  : path.join(process.cwd(), "data", "cards");
const VALID_ID_RE = /^[A-Za-z0-9_-]{6,16}$/;

export interface CardStore {
  saveCard(payload: CardPayload): Promise<string>;
  getCard(id: string): Promise<CardPayload | null>;
}

export function isValidCardId(id: string): boolean {
  return VALID_ID_RE.test(id);
}

function getCardFilePath(id: string): string {
  if (!isValidCardId(id)) {
    throw new Error("Invalid card id");
  }
  return path.join(CARDS_DIR, `${id}.json`);
}

function getSupabaseEnv(): { url: string; key: string } | null {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ""
  ).trim();

  if (!url || !key) return null;
  return { url, key };
}

function buildSupabaseHeaders(key: string): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: key,
    "Content-Type": "application/json",
  };
  if (key.startsWith("eyJ")) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

class SupabaseCardStore implements CardStore {
  constructor(
    private readonly url: string,
    private readonly key: string
  ) {}

  async saveCard(payload: CardPayload): Promise<string> {
    const id = randomBytes(6).toString("base64url");
    const res = await fetch(`${this.url}/rest/v1/noel_cards`, {
      method: "POST",
      headers: {
        ...buildSupabaseHeaders(this.key),
        Prefer: "return=minimal",
      },
      body: JSON.stringify({ id, payload }),
      cache: "no-store",
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Supabase insert failed (${res.status}): ${errText}`);
    }
    return id;
  }

  async getCard(id: string): Promise<CardPayload | null> {
    if (!isValidCardId(id)) {
      return null;
    }

    const endpoint = `${this.url}/rest/v1/noel_cards?id=eq.${encodeURIComponent(id)}&select=payload&limit=1`;
    const res = await fetch(endpoint, {
      method: "GET",
      headers: buildSupabaseHeaders(this.key),
      cache: "no-store",
    });

    if (!res.ok) {
      return null;
    }

    const rows = (await res.json()) as Array<{ payload?: CardPayload }>;
    const parsed = rows?.[0]?.payload;
    if (!parsed || parsed.version !== 1 || typeof parsed.imageDataUrl !== "string") {
      return null;
    }
    return parsed;
  }
}

class LocalJsonCardStore implements CardStore {
  async saveCard(payload: CardPayload): Promise<string> {
    await mkdir(CARDS_DIR, { recursive: true });
    const id = randomBytes(6).toString("base64url");
    const filePath = getCardFilePath(id);
    await writeFile(filePath, JSON.stringify(payload), "utf-8");
    return id;
  }

  async getCard(id: string): Promise<CardPayload | null> {
    if (!isValidCardId(id)) {
      return null;
    }
    try {
      const raw = await readFile(getCardFilePath(id), "utf-8");
      const parsed = JSON.parse(raw) as CardPayload;
      if (!parsed || parsed.version !== 1 || typeof parsed.imageDataUrl !== "string") {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }
}

const localFallbackStore = new LocalJsonCardStore();

function getActiveStore(): CardStore {
  const env = getSupabaseEnv();
  if (env) {
    return new SupabaseCardStore(env.url, env.key);
  }
  return localFallbackStore;
}

export const cardStore: CardStore = {
  saveCard(payload: CardPayload) {
    return getActiveStore().saveCard(payload);
  },
  getCard(id: string) {
    return getActiveStore().getCard(id);
  },
};

export async function saveCard(payload: CardPayload): Promise<string> {
  return cardStore.saveCard(payload);
}

export async function getCard(id: string): Promise<CardPayload | null> {
  return cardStore.getCard(id);
}

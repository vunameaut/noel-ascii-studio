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

class LocalJsonCardStore implements CardStore {
  async saveCard(payload: CardPayload): Promise<string> {
    await mkdir(CARDS_DIR, { recursive: true });
    // 6 random bytes -> 8 URL-safe base64url chars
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

export const cardStore: CardStore = new LocalJsonCardStore();

export async function saveCard(payload: CardPayload): Promise<string> {
  return cardStore.saveCard(payload);
}

export async function getCard(id: string): Promise<CardPayload | null> {
  return cardStore.getCard(id);
}

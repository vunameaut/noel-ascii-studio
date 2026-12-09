import { NextResponse } from "next/server";
import type { CardConfig, CardPayload } from "@/lib/ascii/types";
import { saveCard } from "@/lib/storage";

const MAX_BODY_BYTES = 2 * 1024 * 1024; // 2MB
const VALID_SCENE_MODES = new Set(["catlights", "photo"]);
const VALID_POSITIONS = new Set(["top", "center", "bottom"]);
const VALID_TEXT_STYLES = new Set(["ascii-glow", "serif-glow"]);
const VALID_THEMES = new Set(["noel", "sparkle", "cyber", "minimal"]);
const VALID_DENSITIES = new Set(["low", "medium", "high"]);

function sanitizeConfig(raw: unknown): CardConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;

  const sceneMode =
    typeof c.sceneMode === "string" && VALID_SCENE_MODES.has(c.sceneMode)
      ? (c.sceneMode as CardConfig["sceneMode"])
      : "catlights";
  const useNoelBackdrop =
    typeof c.useNoelBackdrop === "boolean" ? c.useNoelBackdrop : false;
  const title = typeof c.title === "string" ? c.title.slice(0, 80) : "";
  const subtitle = typeof c.subtitle === "string" ? c.subtitle.slice(0, 140) : "";
  const textPosition =
    typeof c.textPosition === "string" && VALID_POSITIONS.has(c.textPosition)
      ? (c.textPosition as CardConfig["textPosition"])
      : "top";
  const textColor =
    typeof c.textColor === "string" && /^#[0-9a-fA-F]{6}$/.test(c.textColor)
      ? c.textColor
      : "#ffd86b";
  const textStyle =
    typeof c.textStyle === "string" && VALID_TEXT_STYLES.has(c.textStyle)
      ? (c.textStyle as CardConfig["textStyle"])
      : "ascii-glow";
  const theme =
    typeof c.theme === "string" && VALID_THEMES.has(c.theme)
      ? (c.theme as CardConfig["theme"])
      : "noel";
  const showCodeFrame = typeof c.showCodeFrame === "boolean" ? c.showCodeFrame : true;
  const authorHandle =
    typeof c.authorHandle === "string" ? c.authorHandle.slice(0, 40) : "@noel.ascii";
  const density =
    typeof c.density === "string" && VALID_DENSITIES.has(c.density)
      ? (c.density as CardConfig["density"])
      : "medium";
  const durationRaw = typeof c.duration === "number" ? c.duration : 12;
  const duration = Math.min(15, Math.max(6, Number.isFinite(durationRaw) ? durationRaw : 12));

  return {
    sceneMode,
    useNoelBackdrop,
    title,
    subtitle,
    textPosition,
    textColor,
    textStyle,
    theme,
    showCodeFrame,
    authorHandle,
    density,
    duration,
  };
}

export async function POST(req: Request) {
  try {
    const rawText = await req.text();
    if (Buffer.byteLength(rawText, "utf-8") > MAX_BODY_BYTES) {
      return NextResponse.json(
        { error: "Dữ liệu quá lớn (tối đa 2MB)." },
        { status: 413 }
      );
    }

    const body = JSON.parse(rawText) as Record<string, unknown>;
    const config = sanitizeConfig(body?.config);
    if (!config) {
      return NextResponse.json(
        { error: "Cấu hình thiệp không hợp lệ." },
        { status: 400 }
      );
    }

    const rawImage = typeof body?.imageDataUrl === "string" ? body.imageDataUrl : "";
    if (config.sceneMode === "photo" && !rawImage.startsWith("data:image/")) {
      return NextResponse.json(
        { error: "Ảnh không hợp lệ." },
        { status: 400 }
      );
    }
    if (
      config.sceneMode === "catlights" &&
      rawImage !== "" &&
      !rawImage.startsWith("data:image/")
    ) {
      return NextResponse.json(
        { error: "Dữ liệu ảnh không hợp lệ." },
        { status: 400 }
      );
    }

    const payload: CardPayload = {
      version: 1,
      imageDataUrl: config.sceneMode === "catlights" ? "" : rawImage,
      config,
      createdAt: new Date().toISOString(),
    };

    const id = await saveCard(payload);
    return NextResponse.json({ id, url: `/v/${id}` }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Không thể lưu thiệp. Vui lòng thử lại." },
      { status: 400 }
    );
  }
}

export type DensityLevel = "low" | "medium" | "high";
export type ThemeType = "noel" | "sparkle" | "cyber" | "minimal";
export type TextPosition = "top" | "center" | "bottom";
export type TextStyleType = "ascii-glow" | "serif-glow";
export type SceneMode = "catlights" | "photo";

export interface AsciiCell {
  col: number;
  row: number;
  char: string;
  r: number;
  g: number;
  b: number;
  lum: number;
  isEdge: boolean;
  revealTime: number;
}

export interface AsciiGrid {
  cols: number;
  rows: number;
  cells: AsciiCell[];
  edgePath: number[];
}

export interface CardConfig {
  sceneMode: SceneMode;
  useNoelBackdrop: boolean;
  title: string;
  subtitle: string;
  textPosition: TextPosition;
  textColor: string;
  textStyle: TextStyleType;
  theme: ThemeType;
  showCodeFrame: boolean;
  authorHandle: string;
  density: DensityLevel;
  duration: number;
}

export interface CardPayload {
  version: 1;
  imageDataUrl: string;
  config: CardConfig;
  createdAt: string;
}

export const DEFAULT_CARD_CONFIG: CardConfig = {
  sceneMode: "catlights",
  useNoelBackdrop: false,
  title: "Merry Christmas",
  subtitle: "",
  textPosition: "top",
  textColor: "#ffd86b",
  textStyle: "ascii-glow",
  theme: "noel",
  showCodeFrame: true,
  authorHandle: "@noel.ascii",
  density: "medium",
  duration: 12,
};

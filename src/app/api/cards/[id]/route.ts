import { NextResponse } from "next/server";
import { getCard } from "@/lib/storage";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const card = await getCard(id);
  if (!card) {
    return NextResponse.json({ error: "Không tìm thấy thiệp." }, { status: 404 });
  }
  return NextResponse.json(card, { status: 200 });
}

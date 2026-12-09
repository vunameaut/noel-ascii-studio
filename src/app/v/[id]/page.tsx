import { notFound } from "next/navigation";
import type { Metadata } from "next";
import CardViewerClient from "@/components/CardViewerClient";
import { getCard } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const card = await getCard(id);
  if (!card) {
    return { title: "Không tìm thấy thiệp — Noel ASCII Studio" };
  }
  const title = card.config.title?.trim() || "Thiệp ASCII phát sáng";
  return {
    title: `${title} — Noel ASCII Studio`,
    description: card.config.subtitle || "Thiệp động ASCII nghệ thuật",
  };
}

export default async function CardViewerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const card = await getCard(id);

  if (!card) {
    notFound();
  }

  return <CardViewerClient payload={card} cardId={id} />;
}

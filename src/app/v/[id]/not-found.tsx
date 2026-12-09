import Link from "next/link";
import { Sparkles } from "lucide-react";

export default function CardNotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#030408] px-4 text-center">
      <div className="max-w-md rounded-2xl border border-white/10 bg-white/[0.03] p-8">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300">
          <Sparkles className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-white">Không tìm thấy thiệp này</h1>
        <p className="mt-2 text-sm text-slate-400">
          Link thiệp không tồn tại hoặc đã bị xóa khỏi máy chủ local.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center justify-center rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-300"
        >
          Về trang tạo thiệp mới
        </Link>
      </div>
    </main>
  );
}

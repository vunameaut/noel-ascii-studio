# Noel ASCII Studio

Ứng dụng web tạo thiệp động nghệ thuật **ASCII phát sáng** (lấy cảm hứng từ `catlights.py` / `@heidi.ascii`), hỗ trợ:

- **Cảnh Mèo Noel mặc định**: Cửa sổ gỗ ấm áp với thành phố về đêm, cây thông Noel nhiều tán lấp lánh ánh đèn, hộp quà, và chú mèo mũm mĩm lắc lư, chớp mắt, vẫy đuôi cùng quả châu đung đưa.
- **Chuyển ảnh bất kỳ thành ASCII độ chi tiết cao**: Tải ảnh chân dung/thú cưng/phong cảnh để vẽ lại toàn bộ ảnh bằng ký tự ASCII với tia sao chổi vẽ nét và ánh sáng bloom.
- **Tự chỉnh chữ & lời chúc**: Sửa tiêu đề, lời nhắn phụ, vị trí, màu sắc, kiểu chữ (`ASCII sáng` / `Chữ cổ điển`), chủ đề hạt hiệu ứng, nhạc hộp Noel và bật/tắt khung Code Terminal.
- **Xuất GIF / Video WebM & Link hiển thị riêng (`/v/[id]`)**: Xuất trực tiếp trên trình duyệt hoặc tạo link chia sẻ riêng tối ưu cho cả Web Desktop lẫn Mobile.

## Chạy ở Local

```bash
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`.

## Deploy lên Vercel

1. Kết nối repository này trên [Vercel](https://vercel.com/new) (Framework Preset: **Next.js**).
2. Nhấn **Deploy** (không cần biến môi trường bắt buộc để chạy Studio & xuất GIF/WebM).

> **Lưu ý về lưu trữ Link chia sẻ (`/v/[id]`):** Hiện tại `src/lib/storage.ts` sử dụng filesystem cục bộ (`data/cards` ở local hoặc `/tmp/noel-cards` trên Vercel). Trên môi trường serverless như Vercel, `/tmp` chỉ mang tính tạm thời theo từng instance — để link `/v/[id]` lưu vĩnh viễn trên production, bạn có thể thay phần triển khai `CardStore` trong `src/lib/storage.ts` bằng **Supabase**, **Upstash Redis**, hoặc **Vercel KV**.

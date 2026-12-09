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

## Lưu trữ Link chia sẻ (`/v/[id]`) với Supabase (Wasmer / Vercel)

Khi deploy lên nền tảng serverless/edge như **Wasmer** hoặc **Vercel**, thêm 2 biến môi trường sau để link `/v/[id]` được lưu vĩnh viễn vào bảng `public.noel_cards` trên Supabase:

- `SUPABASE_URL`: URL project Supabase của bạn (ví dụ `https://<project-ref>.supabase.co`)
- `SUPABASE_KEY`: Publishable key (`sb_publishable_...`) hoặc Anon/Service Role key

Nếu không cấu hình 2 biến trên, ứng dụng sẽ tự fallback về lưu file cục bộ (`data/cards` ở local hoặc thư mục tạm trên server).

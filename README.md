# Hồ Quốc Diệu · Danh mục ứng dụng

Trang chủ và quản trị chạy trên Cloudflare Workers. Năm chính sách cũ vẫn được phục vụ trực tiếp từ `public/`. Thông tin các thẻ được lưu trong Durable Object `AppDirectory` có SQLite và được dùng lại qua các lần triển khai. Dữ liệu trong `src/catalog.js` chỉ là giá trị ban đầu.

## Quản lý trên trình duyệt

- Vào `/admin/`. Khi chưa có tài khoản, nhập email quản trị, mã kích hoạt được chuyển riêng và đặt mật khẩu. Mã chỉ dùng để tạo tài khoản đầu tiên. Lần sau, đăng nhập bằng email và mật khẩu. Đổi mật khẩu sẽ đăng xuất các thiết bị khác.
- Chọn **Thêm ứng dụng** hoặc **Sửa**. Chọn hình minh họa hoặc tải ảnh JPG, PNG hay WebP. Ảnh sẽ được cắt giữa theo khung bìa và nén trong trình duyệt.
- Bấm tên ứng dụng để xem Privacy. CH Play, App Store và Web dùng liên kết HTTPS riêng cho từng ứng dụng. Bỏ trống để tắt từng nút.
- Có thể dán đường dẫn Privacy hoặc soạn chính sách bằng văn bản. Khi soạn trên trang, bạn có thể nhập tên đường dẫn riêng, ví dụ `do-vui` cho trang `/do-vui/`. Bỏ trống để dùng đường dẫn tự động dưới `/policies/`. Sau khi đổi đường dẫn, các địa chỉ cũ vẫn trỏ đến cùng chính sách và không thể cấp cho ứng dụng khác. Dùng liên kết Privacy trong danh sách để sao chép URL này. Nếu đổi từ liên kết cũ sang trang mới, hãy cập nhật URL trên cửa hàng. Đổi tên ứng dụng không đổi URL đã cấp.
- Để sắp xếp, kéo tay nắm sáu chấm bằng chuột hoặc ngón tay. Trên máy tính có thể chọn một hàng rồi dùng phím ↑ ↓. Nhấn Esc để hủy khi đang kéo. Thứ tự được lưu tự động.
- Nút **Ẩn** và **Xóa** chỉ tác động đến thẻ trong danh mục. Trang chính sách đã công bố vẫn truy cập được qua URL. Hãy dùng **Ẩn** nếu muốn hiện lại thẻ sau này. Không viết thông tin bí mật vào chính sách.

## Chạy thử cục bộ

Dùng Node.js 24 và Wrangler 4. Từ thư mục gốc của repo, chạy `node --test`. Để chạy Worker, tạo mã riêng cho máy thử và truyền giá trị SHA-256 của mã vào Wrangler. Ví dụ cho Bash trên Linux:

```sh
read -rsp 'Mã thử riêng: ' code
echo
npx wrangler@4 dev --local --var "BOOTSTRAP_SHA256:$(printf '%s' "$code" | sha256sum | cut -d' ' -f1)"
```

Không dùng mã kích hoạt thật trên máy thử. Trong cấu hình sản xuất, `BOOTSTRAP_SHA256` là giá trị băm của mã ngẫu nhiên dài 32 byte. Mật khẩu được lưu dưới dạng kết quả PBKDF2 kèm salt riêng. Cookie phiên có thời hạn 12 giờ. Không đưa mã kích hoạt, mật khẩu, bản sao bộ nhớ cục bộ hoặc khóa Cloudflare vào Git.

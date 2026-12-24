# Hồ Quốc Diệu · Danh mục ứng dụng

Trang chủ, ảnh bìa và các trang Privacy đều được xuất thành tệp tĩnh trong `dist/`. Cloudflare Workers Static Assets phục vụ trực tiếp các tệp này. Năm trang ban đầu lấy từ `public/`. Chỉ các đường dẫn `/api/*` được cấu hình chạy Worker trước. Trang quản trị lưu dữ liệu trong Durable Object `AppDirectory` (SQLite).

## Xuất bản tự động

1. Lưu thay đổi trong `/admin/`. **Chờ xuất bản** nghĩa là thay đổi đã được lưu và khách vẫn thấy bản tĩnh trước đó. Khi trạng thái chuyển thành **Đã xuất bản**, có thể mở đường dẫn mới trên trang công khai.
2. GitHub Actions kiểm tra số phiên bản mỗi 15 phút. Lịch có thể chạy trễ. Khi có thay đổi, tác vụ chỉ cập nhật số phiên bản và số lần thử trong `publication.json` trên nhánh `main`. Nhiều lần sửa liên tiếp được gộp vào một lần xuất bản.
3. Workers Builds chạy `npx wrangler deploy`. Wrangler gọi `node scripts/build.mjs` để tải nội dung công khai từ Worker đang chạy rồi tạo HTML và ảnh tĩnh. Nếu thiếu ảnh, sai đường dẫn hoặc dữ liệu thay đổi trong lúc dựng, lệnh dừng và bản đã triển khai vẫn được giữ. Nội dung trong trang quản trị không được ghi vào lịch sử Git.
4. Có thể chạy sớm hoặc thử lại từ [Publish static directory](https://github.com/hoangdieu606/privacy-policies/actions/workflows/publish.yml) → **Run workflow** trên `main`. Sau ba lần yêu cầu cùng một phiên bản chưa thành công, hãy kiểm tra nhật ký trong Workers Builds trước khi chạy lại. Nếu GitHub tạm dừng lịch sau 60 ngày repo công khai không hoạt động, chọn **Enable workflow** rồi chạy thủ công một lần.

Tùy chọn để yêu cầu dựng ngay sau mỗi lần lưu, kể cả khi lịch GitHub bị tạm dừng, là tạo [Deploy Hook](https://developers.cloudflare.com/workers/ci-cd/builds/deploy-hooks/) cho nhánh `main` của Worker `privacy`. Trong Cloudflare, thêm URL này vào **Settings → Variables and Secrets** của Worker dưới dạng **Secret** tên `PUBLISH_HOOK`. Giữ kín URL. Lịch trên GitHub vẫn kiểm tra các thay đổi chưa được xuất bản.

Bản xuất công khai ở `/api/publication/snapshot` chỉ chứa các trường hiển thị của thẻ đang hiện và những chính sách đã công bố cùng đường dẫn cũ. Khi ẩn hoặc xóa thẻ, chính sách của ứng dụng vẫn công khai để giữ liên kết trên các cửa hàng. Tệp `published.json` tĩnh ghi số phiên bản đang phục vụ. Không dùng trang soạn chính sách để lưu bản nháp riêng tư.

## Quản lý trên trình duyệt

- Vào `/admin/`. Khi chưa có tài khoản, nhập email quản trị, mã kích hoạt được chuyển riêng và đặt mật khẩu. Mã chỉ dùng để tạo tài khoản đầu tiên. Lần sau, đăng nhập bằng email và mật khẩu. Đổi mật khẩu sẽ đăng xuất các thiết bị khác.
- Chọn **Thêm ứng dụng** hoặc **Sửa**. Chọn hình minh họa hoặc tải ảnh JPG, PNG hay WebP. Ảnh sẽ được cắt giữa theo khung bìa và nén trong trình duyệt.
- Bỏ trống CH Play để dùng trang nhà phát triển. Bỏ trống App Store để vô hiệu hóa nút.
- Có thể dán đường dẫn Privacy hoặc soạn chính sách bằng văn bản. Khi soạn trên trang, bạn có thể nhập tên đường dẫn riêng, ví dụ `do-vui` cho trang `/do-vui/`. Bỏ trống để dùng đường dẫn tự động dưới `/policies/`. Sau khi đổi đường dẫn, các địa chỉ cũ vẫn trỏ đến cùng chính sách và không thể cấp cho ứng dụng khác. Dùng liên kết Privacy trong danh sách để sao chép URL này. Nếu đổi từ liên kết cũ sang trang mới, hãy cập nhật URL trên cửa hàng. Đổi tên ứng dụng không đổi URL đã cấp.
- Để sắp xếp, kéo tay nắm sáu chấm bằng chuột hoặc ngón tay. Trên máy tính có thể chọn một hàng rồi dùng phím ↑ ↓. Nhấn Esc để hủy khi đang kéo. Thứ tự được lưu tự động.
- Nút **Ẩn** và **Xóa** chỉ tác động đến thẻ trong danh mục. Trang chính sách đã công bố vẫn truy cập được qua URL. Hãy dùng **Ẩn** nếu muốn hiện lại thẻ sau này. Không viết thông tin bí mật vào chính sách.

## Chạy thử cục bộ

Dùng Node.js 24 và Wrangler 4. Chạy `npm run build` để tạo bản tĩnh từ nội dung công khai hiện tại. Lệnh này thay thế thư mục đầu ra `dist/`. Mặc định `wrangler dev` dùng năm ứng dụng mẫu và cơ sở dữ liệu thử riêng. Để kiểm tra bản xuất từ dữ liệu thử, chạy một bản sao dự án ở cổng khác với `LOCAL_PUBLICATION_ORIGIN=http://127.0.0.1:8787` trỏ về Worker thử rồi khởi động lại bản sao mỗi lần cần xuất bản. Từ thư mục gốc của repo, chạy `node --test`. Để chạy Worker, tạo mã riêng cho máy thử và truyền giá trị SHA-256 của mã vào Wrangler. Ví dụ cho Bash trên Linux:

```sh
read -rsp 'Mã thử riêng: ' code
echo
npx wrangler@4 dev --local --var "BOOTSTRAP_SHA256:$(printf '%s' "$code" | sha256sum | cut -d' ' -f1)"
```

Không dùng mã kích hoạt thật trên máy thử. Trong cấu hình sản xuất, `BOOTSTRAP_SHA256` là giá trị băm của mã ngẫu nhiên dài 32 byte. Mật khẩu được lưu dưới dạng kết quả PBKDF2 kèm salt riêng. Cookie phiên có thời hạn 12 giờ. Không đưa mã kích hoạt, mật khẩu, bản sao bộ nhớ cục bộ hoặc khóa Cloudflare vào Git.

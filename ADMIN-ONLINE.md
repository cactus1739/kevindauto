# Quản trị sản phẩm online

Truy cập `https://kevindauto.com/admin` từ máy tính hoặc điện thoại. Lần đầu, chủ shop dùng mã thiết lập được bàn giao riêng để tự tạo tên đăng nhập và mật khẩu. Mã có hiệu lực 24 giờ, chỉ dùng trước khi tài khoản được tạo. Các lần sau đăng nhập bằng tài khoản đó.

Trang quản trị sửa tên, danh mục, tag, giá và trạng thái ẩn/hiện. Nút Hiển thị trên website chỉ có hiệu lực khi bấm Lưu thay đổi; sản phẩm ẩn vẫn còn trong admin. Nút **Lưu thay đổi** trên bản online cập nhật dữ liệu hosting; khách nhận nội dung mới khi tải lại trang. Nếu có người sửa cùng sản phẩm ở máy khác, hệ thống yêu cầu chọn lại sản phẩm thay vì ghi đè một phiên bản cũ.

## Dữ liệu và bản sao lưu

- Dữ liệu đang chạy, mật khẩu đã băm và lịch sử nằm ngoài thư mục web tại `/domains/kevindauto.com/.kevindauto-admin/`.
- `overrides.json` lưu thay đổi online, giữ 200 thay đổi gần nhất và một phiên bản file trước đó.
- `catalog-base.json` là dữ liệu gốc của lần deploy; các thay đổi online luôn được áp dụng sau dữ liệu gốc.
- Bản deploy không ghi đè tài khoản hoặc thay đổi online đã lưu. HTML và API cũ được sao lưu trong `deployment-backups/` trước khi phát hành.
- Source local vẫn ghi vào `src/data/adminOverrides.ts`. Bản local và online không tự đồng bộ hai chiều; trước lần deploy tiếp theo phải gộp các thay đổi online về source nếu muốn chúng thành dữ liệu gốc.

## Kiểm tra và triển khai

```sh
npm ci
node --test scripts/admin-api.test.mjs   # cần PHP CLI
npm run build
node scripts/export-admin-catalog.mjs
```

Dùng workflow **Build & Deploy to Hostinger**, bật input `online_admin`; `setup_hash` nhận SHA-256 của mã thiết lập ngẫu nhiên, không nhập mã gốc. Workflow dùng FTP secrets đã có, kiểm tra API và các assets trước khi thay HTML. Không đưa mã thiết lập, mật khẩu hoặc dữ liệu tài khoản vào Git.

Thiết lập và kiểm thử tài khoản phải thực hiện trên giao diện HTTPS. Không dùng `scripts/deploy-ftp.mjs` để thay đổi cấu hình tài khoản quản trị.

## Thêm từng sản phẩm

Bấm Thêm sản phẩm, nhập mã mới (1–99999), tên, giá, danh mục, tag, mô tả tùy chọn và chọn ảnh JPG/PNG/WebP tối đa 6 MB, 12 megapixel. Ảnh được chuyển sang WebP, cạnh dài tối đa 2000 px. Chọn trạng thái Hiện hoặc Ẩn rồi bấm Tạo sản phẩm. Mã trùng sẽ bị từ chối.

Sản phẩm online lưu trong custom-products.json ngoài public_html; ảnh trong public_html/products/uploads. Deploy giữ nguyên cả hai. Khi chạy local, dữ liệu mới nằm trong src/data/customProducts.json và ảnh trong public/products/uploads.

## Bộ ảnh và ảnh đại diện

Trong form tạo hoặc sửa sản phẩm, bấm Tải thêm ảnh và chọn nhiều file cùng lúc. Mỗi sản phẩm tối đa 12 ảnh; JPG/PNG/WebP, tối đa 6 MB mỗi ảnh. Bấm Chọn đại diện dưới ảnh mong muốn. Kéo biểu tượng cạnh số thứ tự để sắp xếp ảnh; có thể dùng nút mũi tên hoặc phím mũi tên khi chọn tay nắm. Thứ tự bộ ảnh được lưu độc lập với ảnh đại diện. Có thể gỡ ảnh hoặc hủy thay đổi bộ ảnh trước khi lưu.

Bấm Lưu thay đổi (hoặc Tạo sản phẩm) để áp dụng. Ảnh đại diện dùng ở danh mục, đầu trang chi tiết và báo giá. Ảnh còn lại vẫn xem được trong cửa sổ chi tiết. Gỡ ảnh chỉ loại khỏi bộ ảnh, không xóa file gốc trên hosting.

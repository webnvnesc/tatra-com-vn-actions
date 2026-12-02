# Tatra — Public Build & Preview Hub

Repo này **public**, chỉ chứa workflow điều phối/build và hướng dẫn; **không lưu source code Astro**.

- Source: [tatra-com-vn-astro](https://github.com/webnvnesc/tatra-com-vn-astro) (**private**).
- WordPress/PHP: [tatra-com-vn-php](https://github.com/webnvnesc/tatra-com-vn-php) (**private**).
- Build: **GitHub-hosted standard runner `ubuntu-latest` của repo public này**.
- Kết quả: chỉ `dist/` của Astro được đưa vào GitHub Pages; không xuất mã source, .env hoặc token.

## Thiết lập một lần

1. Tạo **fine-grained Personal Access Token** ở GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens.
   - Resource owner: `webnvnesc`.
   - Repository access: **Only select repositories** → chỉ `tatra-com-vn-astro`.
   - Repository permissions: **Contents: Read-only**, **Metadata: Read**.
   - Không cấp `Actions`, `Administration` hay `Contents: Write`.
   - Chọn thời hạn token ngắn, xoay vòng khi hết hạn.
2. Thêm secret vào **repo public `tatra-com-vn-actions`** → Settings → Secrets and variables → Actions → New repository secret:
   - **Name:** `TATRA_ASTRO_READ_TOKEN`
   - **Value:** token vừa tạo.
   - Không điền token vào file, commit, issue, workflow log hoặc chat.
3. Repo Public → Settings → Pages → Build and deployment → Source: **GitHub Actions**.
4. Actions → workflow **Build Astro Private on Public Runner** → **Run workflow**, mặc định ref `main`.

> Workflow dùng `workflow_dispatch` nên **không tự build mỗi khi chỉnh source** và **không sử dụng GitHub-hosted runner của repo private**. Khi cần cập nhật demo, chạy workflow public.

## Quy trình

1. `tatra-com-vn-actions` chạy trên `ubuntu-latest` theo `workflow_dispatch`.
2. Checkout `tatra-com-vn-astro` bằng token chỉ đọc, không ghi lại credentials trong git config sau checkout.
3. Build Astro với `GITHUB_PAGES=true`, `GITHUB_PAGES_BASE=/tatra-com-vn-actions/`.
4. Kiểm tra có trang chủ/danh mục/liên hệ và không có nội dung bán hàng.
5. Chỉ copy thư mục `dist/` sang `site-output/`; xóa source khỏi workspace trước bước upload.
6. Deploy `site-output/` lên Pages qua OIDC.

**Link dự kiến sau khi deploy PASS:** https://webnvnesc.github.io/tatra-com-vn-actions/

Không chia sẻ link này cho khách trước khi xác minh Pages đã hoạt động.

## Giới hạn bảo mật

- Artifact website (HTML/CSS/JS/ảnh) luôn **công khai** trên Pages. Không đưa dữ liệu nội bộ hoặc bí mật vào code client.
- GitHub Actions logs trên repo public cũng có thể được xem công khai. Tránh in ENV, token, nội dung source; khi build lỗi phải xem xét log trước khi chia sẻ.
- Token PAT chỉ cấp đọc repo Astro và dùng riêng cho workflow. Không chạy source từ pull request không tin cậy với token này.
- Workflow **không tự động publish mỗi khi Astro Private có commit**; đây là lựa chọn có chủ đích để tiết kiệm build và tránh cấu hình webhook làm lộ token.
- Với repository public, standard GitHub-hosted runners thường không tính vào hạn mức Actions minutes cho private repos; các runner cao cấp hoặc dịch vụ khác có chính sách riêng.

## Checkpoint

2026-12-02: khởi tạo Public Build Hub, thay thế hai workflow `demo-qa.yml` / `preview-pages.yml` trước đây ở repo Astro Private. **Chưa có bản deploy PASS** cho đến khi thêm token và bật Pages.

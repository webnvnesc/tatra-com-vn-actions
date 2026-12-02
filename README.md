# Tatra — Build Hub & Demo Pages (Public)

Repository **Public** chỉ dùng để thực thi GitHub Actions và xuất bản **static build** cho website demo Tatra. Toàn bộ source Astro và tài liệu nội bộ nằm trong repository **Private** `webnvnesc/tatra-com-vn-astro`.

## Mục tiêu

- Build Astro trên GitHub-hosted `ubuntu-latest` của repository Public; không tiêu hao private-repository Actions included-minute quota cho lượt build demo này.
- Không sao chép hoặc commit mã nguồn Private, `.env`, PAT, source map, `node_modules` hoặc log nhạy cảm vào repo Public.
- Chỉ xuất bản nội dung website **đã được duyệt để công khai** qua GitHub Pages; lưu ý rằng `dist/`/HTML/JS/CSS và mọi artifact được upload sẽ truy cập được công khai.
- Demo độc lập với production `tatra.com.vn`.

## Cài đặt 1 lần

1. Tạo fine-grained PAT có quyền **Contents: Read-only** chỉ cho repository `webnvnesc/tatra-com-vn-astro` (không dùng PAT toàn bộ repo; account dùng để tạo phải có quyền đọc repo).
2. Vào **Settings → Secrets and variables → Actions** của repo này, tạo **Repository secret** `TATRA_ASTRO_READ_TOKEN` và dán PAT. **Không dán token vào code/chat/log**.
3. Bật **Settings → Pages → Build and deployment → Source: GitHub Actions**. Bước này cần làm bằng tài khoản GitHub đủ quyền; workflow token có thể không có quyền tự tạo Pages.
4. Vào tab **Actions → Build Tatra demo on public runner → Run workflow**, chọn `source_ref=main` (mặc định). Build và kiểm tra kết quả trước khi gửi khách.

## Output

- Website dự kiến: `https://webnvnesc.github.io/tatra-com-vn-actions/` (chỉ dùng sau khi deployment thành công).
- Artifact website `tatra-demo-dist` và ảnh `tatra-demo-qa` của workflow.
- Workflow có kiểm tra source commit SHA, kiểm thử build, menu mobile, filter và đường dẫn asset dưới thư mục Pages.
- Không cấp workflow quyền ghi ngược trở lại repository Astro Private.

## Bảo mật

GitHub-hosted runners trên repo Public có thể xuất log public. Workflow không in token hoặc `.env`, tránh chạy code từ pull request không đáng tin; chỉ build thủ công theo `workflow_dispatch`. Mã nguồn trong repo Private được checkout bằng `persist-credentials: false`. Source dù không được commit sang Public vẫn được xử lý trên runner và các nội dung được đưa vào bản build tĩnh sẽ **công khai**.

## Hạn mức

Runner tiêu chuẩn GitHub-hosted trên **Public** repo được miễn phí tính giờ compute theo chính sách Actions; storage/artifact, các runner loại đặc biệt và các dịch vụ khác có chính sách riêng. Repo Private giữ source nhưng không chạy build demo.

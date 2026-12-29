---
title: Permissions, deep links và component exposure
sidebar_position: 2
---

# Permissions và input từ bên ngoài ứng dụng

Một link mở được Activity không chứng minh người gọi được quyền thực hiện hành động trong Activity đó. Senior cần phân biệt **routing**, **permission** và **business authorization** ở từng ranh giới.

## 1. Runtime permission là quyết định của người dùng {#permissions}

Chỉ xin quyền khi user thực hiện chức năng cần nó; ưu tiên API hệ thống như **Photo Picker** để không phải xin quyền đọc bộ nhớ/ảnh. Luôn kiểm tra quyền tại thời điểm thực thi thay vì cache cờ `hasPermission = true`, vì từ Android 11+ người dùng có thể chọn **one-time permission** ("Only this time") và hệ thống tự động thu hồi quyền (*auto-reset*) nếu app lâu không mở.

Các thay đổi quyền đáng chú ý từ Android 13 - 14+:
- **Android 13 (API 33+):** Bắt buộc xin runtime permission `POST_NOTIFICATIONS` mới hiển thị được thông báo; tách `READ_EXTERNAL_STORAGE` thành `READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO`, `READ_MEDIA_AUDIO`.
- **Android 14 (API 34+):** Hỗ trợ cấp quyền chọn ảnh bán phần (`READ_MEDIA_VISUAL_USER_SELECTED` - "Select photos and videos"), nên app không được mặc định cấp quyền là đọc được cả thư viện.

```text
User chọn chức năng
  → Có quyền? Thực hiện nếu điều kiện khác cũng hợp lệ
  → Chưa có quyền? Hiển thị rationale khi phù hợp
  → Request qua Activity Result contract
  → Granted: thử thực hiện và vẫn xử lý lỗi resource
  → Denied: fallback, không request lặp vô hạn
```

`shouldShowRequestPermissionRationale()` trả false không đủ để khẳng định user đã từ chối vĩnh viễn: lần đầu xin quyền cũng có thể false. UX cần biết ngữ cảnh, không tự động đẩy user vào Settings hoặc hỏi lại mỗi lần recompose. Chỉ hướng dẫn Settings khi thích hợp và user chủ động muốn tiếp tục chức năng.

Nguồn: [Request runtime permissions](https://developer.android.com/training/permissions/requesting).

## 2. Exported component và dữ liệu Intent {#components}

Không export component nếu không có use case bên ngoài. Với component cần export, validate action, scheme/host/path, kiểu dữ liệu, kích thước input và điều kiện đăng nhập/authorization. Không tin extras chỉ vì chúng có tên do app định nghĩa.

Ví dụ deep link `/document/123`: parser lấy document ID hợp lệ, repository/backend kiểm tra account có quyền đọc 123, UI xử lý not-found/forbidden. Không nhận một extra `isAdmin=true` rồi mở quyền quản trị.

Ba lỗi component phổ biến hay bị chặn khi review bảo mật hoặc Play Store scan:
- **Intent Redirection:** Component `exported="true"` lấy một `Intent` lồng bên trong extra rồi gọi thẳng `startActivity(nestedIntent)`. App độc hại có thể mượn quyền app bạn để mở component `exported="false"` hoặc đọc file nội bộ.
- **Dynamic BroadcastReceiver (Android 14 / API 34+):** Khi gọi `registerReceiver()` trong code, bắt buộc truyền `Context.RECEIVER_NOT_EXPORTED` cho broadcast nội bộ (chỉ dùng `RECEIVER_EXPORTED` nếu thực sự nhận broadcast từ app ngoài).
- **Path Traversal khi đọc file từ URI/tham số ngoài:** Khi chia sẻ file, dùng `FileProvider` cấp quyền URI tối thiểu; khi mở file từ tên file/path nhận qua Intent, luôn kiểm tra `file.canonicalPath` nằm gọn trong thư mục cho phép.

## 3. App Links không thay authorization {#app-links}

Verified App Links (`android:autoVerify="true"` kết hợp file `https://domain/.well-known/assetlinks.json` chứa package name và SHA-256 signing certificate) xác minh chủ sở hữu domain để mở thẳng app mà không hiện hộp chọn app. Ngược lại, custom scheme (`myapp://...`) có thể bị bất kỳ app nào khác đăng ký trùng để chặn link. Dù dùng loại nào, nội dung link vẫn là external input: validate và kiểm tra quyền tại nơi lấy hoặc thay đổi dữ liệu.

Nếu link chứa URL để mở WebView, dùng allowlist host/scheme theo nhu cầu. Đừng chuyển thẳng query parameter vào `loadUrl` hoặc mở JavaScript bridge cho nội dung không tin cậy. Với OAuth/login trên mobile, dùng **Chrome Custom Tabs + PKCE + kiểm tra `state`** thay vì nhúng trang đăng nhập vào WebView hoặc tự chế callback token.

Nguồn: [Android App Links](https://developer.android.com/training/app-links), [security best practices](https://developer.android.com/privacy-and-security/security-best-practices).

## 4. Ma trận kiểm chứng

| Tình huống | Kết quả cần chứng minh |
| --- | --- |
| Camera bị từ chối | Chức năng không cần camera vẫn dùng được |
| Quyền bị thu hồi sau khi cấp | Không crash vì giả định “đã granted một lần” |
| Link ID sai định dạng/rất dài | Từ chối có kiểm soát |
| Link tới dữ liệu account khác | Authorization chặn, không chỉ giấu UI |
| Component không dành cho bên ngoài | Không export ngoài ý muốn trong release manifest |
| URL WebView ngoài allowlist | Không mở bridge/content với quyền của app |

**Bài tập:** thử mở cùng link khi logged-out, account A và account B; xoay màn hình lúc permission dialog đang mở; kiểm tra callback vẫn gắn đúng lifecycle và không lặp thao tác đặc quyền.

Đọc tiếp: [state recovery](../android-core/state-recovery.md), [security model](./security-model.md), [navigation](../ui/navigation.md).

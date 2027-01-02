---
title: Permissions, deep links và component exposure
sidebar_position: 2
---

# Permissions và input từ bên ngoài ứng dụng

Một link mở được Activity không chứng minh người gọi được quyền thực hiện hành động trong Activity đó. Senior cần phân biệt **routing**, **permission** và **business authorization** ở từng ranh giới.

## 1. Runtime permission là quyết định của người dùng {#permissions}

Chỉ xin quyền đúng lúc người dùng kích hoạt chức năng cần nó; ưu tiên API hệ thống không cần quyền rộng như **Android Photo Picker** thay cho việc xin quyền đọc toàn bộ thư viện ảnh. Luôn kiểm tra quyền tại thời điểm thực thi thay vì cache cờ `hasPermission = true`, vì từ Android 11+ người dùng có thể cấp **one-time permission** ("Only this time") và hệ thống tự động thu hồi (*auto-reset*) nếu app lâu không mở.

Các thay đổi quyền quan trọng từ Android 13 – 14+:
- **Android 13 (API 33+):** Bắt buộc xin runtime permission `POST_NOTIFICATIONS` để hiển thị thông báo; tách `READ_EXTERNAL_STORAGE` thành `READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO`, `READ_MEDIA_AUDIO`.
- **Android 14 (API 34+):** Hỗ trợ chọn ảnh bán phần (`READ_MEDIA_VISUAL_USER_SELECTED` — "Select photos and videos"), nên app không được giả định cứ được cấp quyền là đọc được cả thư viện.

### Ưu tiên Photo Picker (không cần xin quyền storage)

```kotlin
// Đăng ký ở field hoặc trong onCreate() — không cần xin READ_MEDIA_IMAGES
private val pickMedia = registerForActivityResult(
    ActivityResultContracts.PickVisualMedia()
) { uri ->
    if (uri != null) uploadSelectedPhoto(uri)
}

fun onSelectAvatarClick() {
    pickMedia.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
}
```

> **Lưu ý `shouldShowRequestPermissionRationale()`:** Trả `false` không đủ để kết luận người dùng đã chọn "Don't ask again" — lần đầu tiên xin quyền nó cũng trả `false`. Đừng tự động đẩy người dùng sang Settings ngay khi bị từ chối lần đầu hoặc hỏi lại vô hạn mỗi lần recompose.

Nguồn: [Request runtime permissions](https://developer.android.com/training/permissions/requesting), [Photo Picker](https://developer.android.com/training/data-storage/shared/photopicker).

## 2. Exported component và dữ liệu Intent {#components}

Không đặt `android:exported="true"` nếu không có use case gọi từ ngoài app. Với component bắt buộc phải export, luôn validate action, scheme/host/path, kiểu dữ liệu, kích thước input và quyền truy cập nghiệp vụ của account hiện tại. Không tin bất kỳ extra nào chỉ vì tên key do app tự đặt (vd: tuyệt đối không nhận `isAdmin=true` từ Intent).

Ba lỗ hổng component hay bị chặn nhất khi audit bảo mật hoặc duyệt Play Store:

1. **Intent Redirection:** Component `exported="true"` lấy một `Intent` lồng trong extra rồi gọi thẳng `startActivity(nestedIntent)`. App độc hại có thể mượn quyền của app bạn để mở component `exported="false"` hoặc đọc file nội bộ qua `FLAG_GRANT_READ_URI_PERMISSION`.
2. **Dynamic `BroadcastReceiver` (Android 14 / API 34+):** Khi gọi `registerReceiver()` trong code, bắt buộc chỉ định rõ **`ContextCompat.RECEIVER_NOT_EXPORTED`** cho broadcast nội bộ (chỉ dùng `RECEIVER_EXPORTED` nếu thực sự cần nhận từ app ngoài):

```kotlin
ContextCompat.registerReceiver(
    context,
    syncReceiver,
    IntentFilter(ACTION_SYNC_DONE),
    ContextCompat.RECEIVER_NOT_EXPORTED,
)
```

3. **Path Traversal khi đọc file từ tham số/URI bên ngoài:** Khi chia sẻ file, dùng `FileProvider` cấp quyền URI tối thiểu; khi tạo đường dẫn từ tên file nhận qua Intent, luôn xác minh `canonicalPath` nằm gọn trong thư mục cho phép:

```kotlin
fun resolveSafeFile(baseDir: File, untrustedName: String): File {
    val target = File(baseDir, untrustedName).canonicalFile
    require(target.path.startsWith(baseDir.canonicalPath + File.separator)) {
        "Blocked path traversal attempt"
    }
    return target
}
```

## 3. App Links không thay thế Authorization {#app-links}

- **Verified Android App Links** (`android:autoVerify="true"` kèm file `https://domain/.well-known/assetlinks.json` chứa package name và SHA-256 signing certificate) xác minh chủ sở hữu domain để mở thẳng app không cần hộp chọn.
- **Custom Scheme** (`myapp://...`) dễ bị bất kỳ app nào khác khai báo trùng để chặn link (link hijacking).
- Dù dùng App Links, nội dung link vẫn là **untrusted external input**: luôn validate ID và kiểm tra authorization của tài khoản hiện tại ở repository/backend.
- Nếu mở link trong **WebView**, luôn dùng allowlist host/scheme và không mở JavaScript bridge cho trang không tin cậy. Với OAuth/Login, dùng **Chrome Custom Tabs + PKCE + kiểm tra `state`** thay vì nhúng trang đăng nhập vào WebView.

```xml
<activity
    android:name=".DeepLinkActivity"
    android:exported="true">
    <intent-filter android:autoVerify="true">
        <action android:name="android.intent.action.VIEW" />
        <category android:name="android.intent.category.DEFAULT" />
        <category android:name="android.intent.category.BROWSABLE" />
        <data android:scheme="https" android:host="app.example.com" android:pathPrefix="/document" />
    </intent-filter>
</activity>
```

Nguồn: [Android App Links](https://developer.android.com/training/app-links), [Security best practices](https://developer.android.com/privacy-and-security/security-best-practices).

## 4. Ma trận kiểm chứng

| Tình huống | Kết quả cần chứng minh |
| --- | --- |
| Camera bị từ chối | Chức năng không cần camera vẫn hoạt động bình thường |
| Quyền bị thu hồi sau khi cấp (one-time / Settings) | Không crash vì giả định "đã granted một lần" |
| Link ID sai định dạng hoặc cực dài | Bị từ chối an toàn, không crash |
| Link trỏ tới tài nguyên của account khác | Authorization chặn, không chỉ ẩn nút trên UI |
| Component nội bộ trong release manifest | Không bị lộ `exported="true"` ngoài ý muốn |
| URL WebView ngoài allowlist | Không mở JS bridge hoặc đính kèm token của app |

**Bài tập:** thử mở cùng một deep link ở 3 trạng thái: chưa đăng nhập, account A và account B; xoay màn hình lúc hộp thoại xin quyền đang hiện; kiểm tra `ActivityResultLauncher` vẫn nhận đúng kết quả sau recreate.

Đọc tiếp: [State recovery](../android-core/state-recovery.md) · [Security model](./security-model.md) · [Navigation](../ui/navigation.md).

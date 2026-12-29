---
title: Launch Mode, Task và Back Stack
sidebar_position: 3
---

# Launch Mode, Task và Back Stack

Khi người dùng mở ứng dụng, Android tạo một **Task** để chứa các Activity phục vụ một luồng công việc, sắp xếp trong **Back Stack** theo thứ tự LIFO (Last In, First Out). Mỗi Task thường hiển thị thành một thẻ trên màn hình Recent Apps.

**Task không đồng nhất với App:** Một app có thể mở nhiều Task khác nhau, và một Task có thể chứa Activity đến từ nhiều app khác nhau (ví dụ app A mở màn hình gửi mail của Gmail qua Implicit Intent, Activity của Gmail nằm chung trong Task của app A).

## 1. Năm chế độ Launch Mode

| Launch Mode | Vị trí Task | Tái sử dụng instance? | Các Activity khác có nằm chung Task được không? |
|-------------|-------------|-----------------------|-------------------------------------------------|
| `standard` (mặc định) | Task hiện tại | Không (luôn tạo mới) | Có |
| `singleTop` | Task hiện tại | Có nếu đang ở **đỉnh** stack (`onNewIntent`) | Có |
| `singleTask` | Task có cùng `taskAffinity` (tạo mới nếu chưa có) | Có (xóa sạch Activity nằm phía trên, gọi `onNewIntent`) | Có |
| `singleInstance` | Luôn là root của một Task riêng | Có (`onNewIntent`) | **Không** (đứng một mình trong Task) |
| `singleInstancePerTask` (API 31+) | Luôn là root của một Task riêng | Có (xóa phía trên, gọi `onNewIntent`), trừ khi đi kèm `MULTIPLE_TASK`/`NEW_DOCUMENT` | **Có** |

Chi tiết từng chế độ:

- **`standard`:** Mỗi lần `startActivity` đều tạo một instance mới chồng lên đỉnh stack, kể cả khi Activity đó đang mở.
- **`singleTop`:** Nếu Activity đích đang nằm ngay trên đỉnh Back Stack, hệ thống tái sử dụng nó và gọi `onNewIntent(intent)` thay vì tạo mới (hợp với màn hình nhận notification hoặc search mở lại chính nó). Nếu nó đang nằm ở dưới stack thì vẫn tạo mới bình thường.
- **`singleTask`:** Đảm bảo chỉ có 1 instance trong hệ thống. Nếu đã tồn tại, hệ thống đưa Task chứa nó lên foreground, **hủy toàn bộ các Activity nằm phía trên nó** (`clear top`), rồi gọi `onNewIntent(intent)`. Hay dùng cho màn hình Home / MainActivity.
- **`singleInstance`:** Luôn nằm làm root của một Task riêng và **không cho bất kỳ Activity nào khác nằm chung Task với nó**. Nếu từ đây bạn mở Activity B, Activity B sẽ bị đẩy sang một Task khác.
- **`singleInstancePerTask` (Android 12 / API 31+):** Luôn nằm ở vị trí **root** của Task (nhưng khác `singleInstance` ở chỗ các Activity khác vẫn mở chồng lên trong cùng Task đó được). Khi dùng kèm `FLAG_ACTIVITY_MULTIPLE_TASK` hoặc `FLAG_ACTIVITY_NEW_DOCUMENT`, hệ thống cho phép tạo nhiều Task khác nhau, mỗi Task có 1 instance root riêng (phù hợp app chỉnh sửa nhiều tài liệu song song). Nếu không có 2 flag đó và instance đã tồn tại, hệ thống đưa Task cũ lên, xóa các Activity phía trên và gọi `onNewIntent()`.

## 2. Bẫy `onNewIntent()` và `getIntent()`

Khi một Activity được tái sử dụng (`singleTop`, `singleTask`, `singleInstance`), Android gọi `onNewIntent(intent)` nhưng **không tự cập nhật property `this.intent`**. Nếu sau đó code khác gọi `intent.getStringExtra(...)`, nó vẫn đọc ra dữ liệu của lần mở đầu tiên!

```kotlin
override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent) // Cập nhật this.intent sang Intent mới nhất
    handleDeepLink(intent)
}
```

## 3. `taskAffinity` và sự nhầm lẫn hay gặp với `singleTask`

Mặc định, mọi Activity trong cùng app đều dùng chung `taskAffinity` bằng **Application ID** (package name).

- Với **`singleInstance`** và **`singleInstancePerTask`**, Android **luôn** tách chúng sang Task riêng bất kể `taskAffinity`.
- Ngược lại, với **`singleTask`** (hoặc `FLAG_ACTIVITY_NEW_TASK`), hệ thống tìm Task khớp với `taskAffinity` của Activity đích. Vì mặc định `taskAffinity` trùng với Task hiện tại của app, **`singleTask` sẽ vẫn nằm chung Task hiện tại** chứ không mở ra một card mới trên Recent Apps trừ khi bạn khai báo `android:taskAffinity` khác biệt trong Manifest.

*Lưu ý bảo mật:* Khai báo `taskAffinity` trùng tên app khác hoặc bật `allowTaskReparenting="true"` trên Activity `exported="true"` từng là nguyên nhân của lỗ hổng **Task Hijacking (StrandHogg)**, cho phép app độc hại chen màn hình giả vào Task của app thật. Với các màn hình nhạy cảm, nhiều đội ngũ đặt `android:taskAffinity=""` để ngăn bị gộp Task ngoài ý muốn.

## 4. Intent Flags ghi đè Manifest

Khi cả Manifest (`launchMode`) và `Intent` (flags) cùng cấu hình, **Intent Flags được ưu tiên**. Các tổ hợp thực chiến hay dùng nhất:

- **`FLAG_ACTIVITY_NEW_TASK or FLAG_ACTIVITY_CLEAR_TASK`:** Xóa sạch toàn bộ Activity trong Task và đặt Activity mới làm root. Hay dùng lúc Logout quay về Login, hoặc sau khi Login xong vào Home để bấm Back không quay lại màn Login.
- **`FLAG_ACTIVITY_CLEAR_TOP` + `FLAG_ACTIVITY_SINGLE_TOP`:** Một bẫy phỏng vấn rất kinh điển là nếu dùng **`FLAG_ACTIVITY_CLEAR_TOP` một mình** trên Activity `standard`, Android sẽ xóa hết Activity phía trên **và hủy luôn Activity đích rồi tạo mới lại** (gọi `onCreate()`, không gọi `onNewIntent()`). Muốn giữ nguyên instance cũ và gọi `onNewIntent()`, phải ghép thêm `FLAG_ACTIVITY_SINGLE_TOP`!
- **`FLAG_ACTIVITY_NEW_TASK`:** Bắt buộc phải có khi gọi `startActivity()` từ một `Context` không phải Activity (như `ApplicationContext`, `Service`, `BroadcastReceiver`), nếu không sẽ ném `AndroidRuntimeException`.

## 5. `allowTaskReparenting`

Khi Activity của app A được mở từ trong Task của app B (ví dụ bấm link trong Gmail mở màn hình xem sản phẩm của app mua sắm), ban đầu Activity đó nằm nhờ trong Task của Gmail. Nếu Activity đó đặt `android:allowTaskReparenting="true"`, ngay khi người dùng mở app mua sắm từ Launcher, hệ thống sẽ chuyển Activity đó từ Task của Gmail quay về đỉnh Task của app mua sắm.

Tham khảo: [Tasks and the back stack](https://developer.android.com/guide/components/activities/tasks-and-back-stack).

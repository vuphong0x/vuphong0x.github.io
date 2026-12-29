---
title: Intents & PendingIntent
sidebar_position: 4
---

# Intents và PendingIntent

`Intent` là đối tượng thông điệp dùng để yêu cầu một component khác (Activity, Service, BroadcastReceiver) thực hiện hành động, trong cùng app hoặc sang app khác.

## 1. Explicit Intent và Implicit Intent

**Explicit Intent** chỉ đích danh class cần mở, thường dùng điều hướng nội bộ trong app:

```kotlin
val intent = Intent(this, DetailActivity::class.java).apply {
    putExtra("ITEM_ID", 123L)
}
startActivity(intent)
```

**Implicit Intent** chỉ mô tả hành động (`action`, `data`, `type`) để hệ thống tự tìm app phù hợp (chia sẻ text, mở link, chụp ảnh).

```kotlin
val sendIntent = Intent(Intent.ACTION_SEND).apply {
    type = "text/plain"
    putExtra(Intent.EXTRA_TEXT, "Check out this app!")
}
try {
    startActivity(Intent.createChooser(sendIntent, "Share via"))
} catch (_: ActivityNotFoundException) {
    // Không có app nào hỗ trợ action này
}
```

**Package Visibility (Android 11 / API 30+):** Nếu trước khi gọi `startActivity()` bạn kiểm tra bằng `intent.resolveActivity(packageManager)`, từ Android 11 trở đi hàm này có thể trả về `null` kể cả khi máy có cài app nhận, trừ khi bạn khai báo trước trong thẻ `<queries>` của `AndroidManifest.xml`. Với nhiều trường hợp mở app ngoài, gọi `startActivity()` bọc trong `try / catch (ActivityNotFoundException)` sẽ gọn và không cần xin quyền truy vấn danh sách app.

## 2. Intent Filter, `android:exported` và Bảo mật

Muốn component của app nhận được Implicit Intent từ app khác (hoặc Deep Link), ta khai báo `<intent-filter>` trong `AndroidManifest.xml`:

```xml
<activity
    android:name=".ShareActivity"
    android:exported="true">
    <intent-filter>
        <action android:name="android.intent.action.SEND" />
        <category android:name="android.intent.category.DEFAULT" />
        <data android:mimeType="text/plain" />
    </intent-filter>
</activity>
```

- Từ **Android 12 (API 31+)**, mọi component có `<intent-filter>` bắt buộc phải khai báo tường minh `android:exported="true"` hoặc `"false"`, nếu không sẽ lỗi ngay lúc cài đặt/build.
- Mọi component đặt `exported="true"` đều là bề mặt tấn công vì **bất kỳ app nào trên máy cũng gửi Intent vào được**. Luôn kiểm tra tính hợp lệ của `intent.data` và `extras`, tuyệt đối không lấy một `Intent` lồng bên trong extra rồi gọi thẳng `startActivity()` (lỗi **Intent Redirection**, xem thêm [Permissions và Components](../security/permissions-components.md)).
- Với link web `https://`, Deep Link thường dễ bị app khác khai báo trùng để chiếm quyền mở; nên dùng **Android App Links** (`android:autoVerify="true"` kèm file `assetlinks.json` trên domain).

## 3. Truyền dữ liệu qua Intent và giới hạn Binder

Dữ liệu nhét vào `Intent` được đóng gói thành `Bundle` và gửi qua **Binder IPC**. Bộ đệm Binder transaction có giới hạn khoảng **1MB dùng chung cho toàn bộ process** (không phải riêng một Intent). Truyền danh sách lớn hay `Bitmap` qua `Intent` rất dễ gây `TransactionTooLargeException`. Cách làm đúng là chỉ truyền ID/URI nhỏ rồi nạp lại dữ liệu từ Repository/Room.

Về kiểu đóng gói: ưu tiên **`Parcelable`** (có `@Parcelize` của Kotlin) thay vì `Serializable` của Java (dùng reflection chậm và tạo nhiều object rác). Từ **Android 13 (API 33+)**, `intent.getParcelableExtra(key)` bị deprecated vì dễ lỗi kiểu; nên dùng `IntentCompat.getParcelableExtra(intent, key, User::class.java)` để chạy an toàn trên mọi API level.

## 4. Activity Result API (Thay `startActivityForResult`)

`startActivityForResult()` và `onActivityResult()` đã bị deprecated. Cách dùng hiện tại là `registerForActivityResult`:

```kotlin
class ProfileActivity : AppCompatActivity() {
    // Phải đăng ký trước khi Activity đạt trạng thái STARTED (khai báo ở field hoặc trong onCreate)
    private val pickImage = registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) renderAvatar(uri)
    }

    fun onAvatarClick() {
        pickImage.launch("image/*")
    }
}
```

**Tại sao phải đăng ký trước `STARTED` (không đăng ký trong `onClick`)?** Vì trong lúc app đang mở màn hình chọn ảnh ở app khác, process của app bạn có thể bị hệ thống kill do thiếu RAM. Khi app kia trả kết quả về, Android tạo lại Activity mới; nếu `registerForActivityResult` nằm ở field hoặc `onCreate()`, launcher sẽ được đăng ký lại kịp thời để nhận kết quả trả về.

## 5. `PendingIntent` và các thay đổi từ Android 12 - 14+

`PendingIntent` là lớp bọc quanh `Intent`, cho phép một tiến trình ngoài (như `NotificationManager`, `AlarmManager`, App Widget) thực thi Intent đó sau này với **quyền hạn và danh tính của chính app bạn**.

```kotlin
val intent = Intent(context, DetailActivity::class.java).apply {
    putExtra("ORDER_ID", orderId)
}
val pendingIntent = PendingIntent.getActivity(
    context,
    orderId.hashCode(), // requestCode phân biệt giữa các PendingIntent
    intent,
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
)
```

Ba điểm hay dính lỗi với `PendingIntent`:
- **Bắt buộc chỉ định tính bất biến (Android 12 / API 31+):** Phải truyền `FLAG_IMMUTABLE` hoặc `FLAG_MUTABLE`, thiếu sẽ crash `IllegalArgumentException`. Mặc định hãy chọn **`FLAG_IMMUTABLE`**; chỉ dùng `FLAG_MUTABLE` khi hệ thống thực sự cần điền thêm dữ liệu vào Intent (như Inline Reply trên Notification hoặc Bubbles).
- **Cấm `FLAG_MUTABLE` cho Implicit `PendingIntent` (Android 14 / API 34+):** Tạo `PendingIntent` vừa implicit vừa `FLAG_MUTABLE` sẽ ném `IllegalArgumentException`, vì app độc hại có thể chặn và sửa đường đi của Intent.
- **Nhầm `requestCode` và flag cập nhật:** Android coi hai `PendingIntent` là giống nhau nếu trùng `action`, `data`, `component`, `requestCode` (chứ **không so sánh `extras`**). Nếu bắn 2 notification khác `ORDER_ID` nhưng cùng `requestCode = 0`, hãy truyền `requestCode` riêng hoặc dùng `FLAG_UPDATE_CURRENT` (cập nhật extra mới) / `FLAG_CANCEL_CURRENT` (hủy cái cũ tạo cái mới).

Tham khảo: [Intents and intent filters](https://developer.android.com/guide/components/intents-filters), [Activity Result API](https://developer.android.com/training/basics/intents/result).

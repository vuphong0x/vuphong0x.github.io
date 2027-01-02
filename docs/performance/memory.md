---
title: Quản lý bộ nhớ và ART GC
---

# Quản lý bộ nhớ trên Android (ART, Bitmap và LMK)

Hiểu cách ART quản lý Heap, cách `Bitmap` chiếm Native Memory và cách hệ điều hành chấm dứt tiến trình giúp xử lý đúng gốc rễ các lỗi **OOM**, **jank do GC churn** và **memory leak**. Xem thêm quy trình điều tra retention path và listener cleanup tại [Context, ownership và memory leak](../android-core/context-memory.md).

## 1. ART Garbage Collector hoạt động thế nào?

Từ Android 8+ ART dùng **Concurrent Copying (CC) GC**, và từ Android 10+ là **Generational Concurrent Copying GC** (từ Android 13/14+ bổ sung **Concurrent Mark-Compact — CMC GC** giúp giảm phân mảnh bộ nhớ và tiết kiệm RAM hơn nữa):

- Phần lớn công việc quét và nén vùng nhớ chạy **đồng thời (*concurrent*)** với app, thời gian tạm dừng (*stop-the-world pause*) rất ngắn.
- Dù pause ngắn, việc cấp phát hàng trăm object tạm trong các hàm chạy ở tần suất 60–120Hz như `onDraw()` hoặc `onBindViewHolder()` (**Allocation Churn / GC Churn**) vẫn khiến GC chạy liên tục, tranh chấp CPU với Main Thread/RenderThread và làm rớt khung hình (*jank*).

Một object chỉ được thu hồi khi không còn đường tham chiếu mạnh (*strong reference*) nào nối từ các **GC Root** (biến cục bộ trên stack, trường `static`, Singleton, thread đang chạy, JNI global reference).

## 2. Các nguyên nhân Memory Leak phổ biến nhất trong Kotlin/Android

- **Singleton / Repository giữ `Activity Context` hoặc UI callback:** Kể cả khi đã đổi sang `Application Context`, một lambda đăng ký vào Singleton vẫn có thể capture `binding` hoặc `this@Activity` nếu quên hủy đăng ký.
- **Fragment không xóa `ViewBinding` hoặc `RecyclerView.Adapter` trong `onDestroyView()`:** Fragment trong Back Stack vẫn giữ instance trên Heap nên kéo theo cả cây View cũ (xem hoạt ảnh tia GC tại [Activity & Fragment · Mục 5](../android-core/activity-fragment.md)).
- **`inner class` / Anonymous `object` / `Handler.postDelayed`:** Trong **Kotlin**, class lồng nhau (`class Nested`) mặc định là **`static`** (không giữ tham chiếu outer class như Java). Chỉ khi bạn viết tường minh **`inner class`**, dùng anonymous `object : ...`, hoặc tạo Runnable/lambda capture `this` (như `handler.postDelayed({ ... }, 60_000)` mà không gọi `removeCallbacksAndMessages(null)` trong `onDestroy`) thì mới giữ tham chiếu tới Activity.
- **Observer sai vòng đời:** Gọi `liveData.observe(this)` thay vì `viewLifecycleOwner` trong `Fragment.onViewCreated()`, hoặc chạy coroutine bằng `GlobalScope` giữ tham chiếu View.

## 3. Bitmap và Native Heap (Thay đổi từ Android 8.0+)

Một ảnh 12MP (`4000 × 3000`) giải mã mặc định ở `ARGB_8888` (4 bytes/pixel) ngốn khoảng **48 MB RAM** (dù file JPEG trên đĩa chỉ nặng 2–3 MB).

- **Android 8.0 (API 26+) trở đi:** Pixel buffer của `Bitmap` được cấp phát trên **Native Heap** (không còn nằm trong giới hạn Java Heap nhỏ như trước) và theo dõi giải phóng qua `NativeAllocationRegistry`. Do đó nếu chỉ nhìn biểu đồ Java Heap mà bỏ qua Native Memory, bạn sẽ không thấy app đang ăn hàng trăm MB ảnh trước khi bị OS kill.
- **Cách kiểm soát bộ nhớ ảnh:**
  - Dùng thư viện tải ảnh hiện đại (Coil, Glide) để tự động **downsample** đúng kích thước View hiển thị, giới hạn memory/disk cache, và tận dụng **`Bitmap.Config.HARDWARE`** (lưu texture trực tiếp trên GPU memory, tránh bản sao thừa trên RAM khi không cần chỉnh sửa pixel).
  - Tránh ép `Size.ORIGINAL` khi tải ảnh vào danh sách cuộn. Nếu phải tự giải mã bằng `BitmapFactory`, luôn đọc kích thước trước với `inJustDecodeBounds = true` rồi tính `inSampleSize`:

```kotlin
fun decodeSampledBitmap(path: String, reqWidth: Int, reqHeight: Int): Bitmap? {
    val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(path, options) // Chỉ đọc header kích thước, không cấp phát pixel

    var inSampleSize = 1
    while (options.outHeight / inSampleSize > reqHeight &&
        options.outWidth / inSampleSize > reqWidth
    ) {
        inSampleSize *= 2
    }

    return BitmapFactory.decodeFile(
        path,
        BitmapFactory.Options().apply { this.inSampleSize = inSampleSize },
    )
}
```

## 4. Công cụ chẩn đoán, LMK và `onTrimMemory`

- **LeakCanary:** Tự động theo dõi các Activity, Fragment, View và ViewModel đã hủy. Khi ở foreground, LeakCanary đợi đạt ngưỡng **5 retained objects** (hoặc khi app vào background) mới dump heap để giảm gián đoạn khi dev; có thể tích hợp vào instrumentation test trên CI để chặn leak trước khi merge.
- **Heap Dump (`.hprof`):** Tạm dừng các thread của app để chụp toàn bộ đồ thị object trong RAM và truy dấu chuỗi tham chiếu tới GC Root. File `.hprof` chứa toàn bộ dữ liệu trên RAM (có thể lộ token/PII), không chia sẻ từ bản production.
- **Theo dõi tổng thể bằng `dumpsys meminfo`:** Chạy `adb shell dumpsys meminfo <package>` để tách rõ **PSS / Private Dirty** theo từng vùng: Java Heap, Native Heap, Graphics và Code.
- **Phát hiện LMK Kill trên Production (Android 11 / API 30+):** Khi tổng RAM thiết bị cạn, **LMK (Low Memory Killer)** chấm dứt tiến trình từ ưu tiên thấp đến cao mà **không ném `OutOfMemoryError` trong Java**. Dùng `ActivityManager.getHistoricalProcessExitReasons()` để ghi nhận đúng `REASON_LOW_MEMORY`:

```kotlin
if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
    val am = context.getSystemService(ActivityManager::class.java)
    val lastExit = am.getHistoricalProcessExitReasons(context.packageName, 0, 1).firstOrNull()
    if (lastExit?.reason == ApplicationExitInfo.REASON_LOW_MEMORY) {
        analytics.logLowMemoryKill(pssKb = lastExit.pss, rssKb = lastExit.rss)
    }
}
```

- **Phản ứng với `onTrimMemory(level)` (Android 14 / API 34+):** Nhiều hằng số cũ (`TRIM_MEMORY_RUNNING_*`, `MODERATE`, `COMPLETE`) đã bị deprecated từ API 34; app hiện chủ yếu xả cache không thiết yếu khi nhận **`TRIM_MEMORY_UI_HIDDEN`** (vừa ẩn khỏi màn hình) và **`TRIM_MEMORY_BACKGROUND`**.

Tham khảo: [Overview of memory management](https://developer.android.com/topic/performance/memory-overview), [LeakCanary](https://square.github.io/leakcanary/).

## Đọc sâu và thực hành

[Context, listener ownership và điều tra memory leak](../android-core/context-memory.md) · [Profiling và Benchmarking](./profiling.md) · [Startup & Frame Budget](./startup.md).

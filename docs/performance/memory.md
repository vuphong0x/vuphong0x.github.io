---
title: Quản lý bộ nhớ và ART GC
---

# Quản lý bộ nhớ trên Android (ART, Bitmap và LMK)

Hiểu cách ART quản lý Heap, cách Bitmap chiếm Native Memory và cách hệ điều hành thu hồi tiến trình giúp xử lý đúng gốc rễ các lỗi OOM, jank do GC và memory leak. Xem thêm quy trình điều tra retention path và listener cleanup tại [Context, ownership và memory leak](../android-core/context-memory.md).

## 1. ART Garbage Collector hoạt động thế nào?

Khác với Dalvik ngày xưa hay mô hình stop-the-world kéo dài trên JVM cũ, từ Android 8+ ART sử dụng **Concurrent Copying (CC) GC** và từ Android 10+ là **Generational Concurrent Copying GC**:
- Phần lớn công việc quét và dọn rác chạy **đồng thời (concurrent)** với app, thời gian tạm dừng (pause) rất ngắn.
- Dù pause ngắn, việc cấp phát hàng trăm object tạm trong các hàm chạy liên tục như `onDraw()` hoặc `onBindViewHolder()` (**Allocation Churn / GC Churn**) vẫn khiến GC chạy liên tục, tranh chấp CPU với Main Thread/RenderThread và gây rớt khung hình (jank).

Một object chỉ được thu hồi khi không còn đường tham chiếu mạnh (strong reference) nào nối từ các **GC Root** (biến cục bộ trên stack, trường `static`, Singleton, thread đang chạy, JNI global reference).

## 2. Các nguyên nhân Memory Leak phổ biến nhất trong Kotlin/Android

- **Singleton / Repository giữ `Activity Context` hoặc UI callback:** Phổ biến nhất; kể cả khi đã đổi sang `Application Context`, một lambda đăng ký vào Singleton vẫn có thể capture `binding` hoặc `this@Activity` nếu quên hủy đăng ký.
- **Fragment không xóa `ViewBinding` hoặc `RecyclerView.Adapter` trong `onDestroyView()`:** Fragment nằm trong Back Stack vẫn giữ instance nên kéo theo cả cây View cũ.
- **Anonymous `object` / `inner class` / `Handler.postDelayed`:** Trong **Kotlin**, một class lồng nhau (`class Nested`) mặc định là **`static`** (không giữ tham chiếu outer class như Java). Chỉ khi bạn viết tường minh **`inner class`**, dùng anonymous `object : ...`, hoặc tạo lambda/Runnable capture `this` (ví dụ `handler.postDelayed({ ... }, 60_000)` mà không gọi `removeCallbacksAndMessages(null)` trong `onDestroy`) thì mới giữ tham chiếu tới Activity.
- **Observer sai vòng đời:** Gọi `liveData.observe(this)` thay vì `viewLifecycleOwner` trong `Fragment.onViewCreated()`, hoặc dùng `GlobalScope` giữ tham chiếu View.

## 3. Bitmap và Native Heap (Thay đổi từ Android 8.0+)

Một ảnh 12MP (`4000 x 3000`) giải mã ở cấu hình mặc định `ARGB_8888` (4 bytes/pixel) tốn khoảng **48 MB** RAM (dù file JPEG trên ổ đĩa chỉ nặng 2-3 MB).

- **Android 8.0 (API 26+) trở đi:** Pixel buffer của `Bitmap` được cấp phát trên **Native Heap** (không còn nằm trong giới hạn Java Heap nhỏ như trước) và theo dõi giải phóng qua `NativeAllocationRegistry`. Do đó nếu chỉ nhìn biểu đồ Java Heap mà bỏ qua Native Memory, bạn sẽ không thấy app đang ăn hàng trăm MB ảnh trước khi bị OS kill.
- **Cách kiểm soát bộ nhớ ảnh:**
  - Dùng thư viện tải ảnh hiện đại (Coil, Glide) để tự động **downsample** đúng kích thước View hiển thị, quản lý giới hạn memory/disk cache, và tận dụng **`Bitmap.Config.HARDWARE`** (lưu texture trực tiếp trên GPU/graphic memory, tránh giữ thêm bản copy RAM khi không cần sửa pixel).
  - Tránh ép `Size.ORIGINAL` khi tải ảnh lớn vào danh sách cuộn. Nếu tự giải mã bằng `BitmapFactory`, đọc kích thước trước với `inJustDecodeBounds = true` rồi tính `inSampleSize`.

## 4. Công cụ chẩn đoán, LMK và `onTrimMemory`

- **LeakCanary:** Tự động theo dõi các Activity, Fragment, View và ViewModel đã hủy. Mặc định khi ở foreground, LeakCanary đợi đạt ngưỡng **5 retained objects** (hoặc khi app xuống background) mới dump heap để đỡ gián đoạn quá trình dev; có thể tích hợp cả vào instrumentation test trên CI để chặn leak sớm.
- **Heap Dump (`.hprof`):** Tạm dừng toàn bộ các thread của app để chụp toàn bộ đồ thị object trong RAM, giúp tìm chính xác chuỗi tham chiếu tới GC Root. Lưu ý file `.hprof` chứa toàn bộ dữ liệu trong RAM (có thể gồm token/PII), không chia sẻ bừa bãi từ bản production.
- **Theo dõi tổng thể hệ thống:**
  - Dùng `adb shell dumpsys meminfo <package>` để tách rõ **PSS / Private Dirty** theo từng vùng: Java Heap, Native Heap, Graphics, Code.
  - Khi tổng RAM hệ thống cạn, **LMK (Low Memory Killer)** sẽ chấm dứt tiến trình từ ưu tiên thấp đến cao mà không ném `OutOfMemoryError` trong Java. Trên Android 11+ (API 30+), đọc **`ActivityManager.getHistoricalProcessExitReasons()`** để kiểm tra `REASON_LOW_MEMORY` (LMK kill) thay vì chỉ nhìn crash report.
  - Override **`onTrimMemory(level)`** để xả cache không thiết yếu khi hệ thống báo thiếu bộ nhớ. Lưu ý từ **Android 14 (API 34+)**, nhiều mức cũ (`TRIM_MEMORY_RUNNING_*`, `MODERATE`, `COMPLETE`) đã bị deprecated; app chủ yếu còn phản ứng với **`TRIM_MEMORY_UI_HIDDEN`** (app vừa ẩn khỏi màn hình) và **`TRIM_MEMORY_BACKGROUND`**.

Tham khảo: [Overview of memory management](https://developer.android.com/topic/performance/memory-overview), [LeakCanary](https://square.github.io/leakcanary/).

## Đọc sâu và thực hành

[Context, listener ownership và điều tra memory leak](../android-core/context-memory.md) · [Profiling và Benchmarking](./profiling.md).

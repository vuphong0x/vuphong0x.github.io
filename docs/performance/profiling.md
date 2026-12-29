---
title: Profiling và Benchmarking
---

# Profiling và Benchmarking

Tối ưu hiệu năng bằng cảm giác rất dễ sửa nhầm chỗ. Quy tắc cốt lõi là đo trước trên kịch bản cụ thể, tìm đúng điểm nghẽn qua trace, sửa rồi đo lại trên cùng điều kiện.

## 1. Bộ công cụ đo trong Android Studio và Perfetto

Android Studio hiện đại tổ chức công cụ đo theo tác vụ (**Task-Based Profiler**):

- **CPU / System Trace (Perfetto):**
  - **System Trace (Perfetto)** có overhead thấp, hiển thị đầy đủ Main Thread, RenderThread, GPU, CPU scheduling và **FrameTimeline** (Android 12+) để tách rõ frame trễ do app hay do SurfaceFlinger/GPU. *(Systrace cũ đã bị deprecated, thay bằng Perfetto / `ui.perfetto.dev`.)*
  - **Callstack Sample** lấy mẫu stack định kỳ để tìm hàm tốn CPU; **Instrumented Method Trace** ghi lại mọi lời gọi hàm nhưng có overhead rất lớn, dễ làm sai lệch thời gian thật.
  - **Phân biệt Call Chart vs Flame Chart:** **Call Chart** hiển thị thứ tự gọi hàm theo trục thời gian (timeline từ trái sang phải). **Flame Chart** **gộp (aggregate)** các nhánh gọi giống nhau lại bất kể thời điểm chạy, giúp nhìn nhanh hàm nào ngốn tổng thời gian nhiều nhất.
- **Memory Profiler:** Theo dõi Java Heap, Native Heap, Graphics theo thời gian; hỗ trợ chụp **Heap Dump** (tìm leak) và **Allocation Recording** (tìm vòng lặp sinh nhiều object tạm gây GC Churn).
- **Network Inspector (App Inspection):** Từ Android Studio Chipmunk trở đi, Network Profiler đã được chuyển sang tab **App Inspection -> Network Inspector** để kiểm tra request trùng, kích thước payload và hành vi cache ảnh/HTTP.

## 2. UI Jank, Frame Budget và `StrictMode`

Màn hình 60Hz có ngân sách **~16,67ms/frame**, màn hình 120Hz chỉ có **~8,33ms/frame**. Khi app không hoàn tất dựng frame kịp deadline (Slow Rendering > 16ms, Frozen Frame > 700ms), người dùng thấy khựng (**Jank**).

Để phát hiện sớm thao tác chặn Main Thread lúc phát triển, bật **`StrictMode`** (chỉ trong `if (BuildConfig.DEBUG)` tại `Application.onCreate()`):
- `ThreadPolicy`: cảnh báo hoặc crash nếu đọc/ghi disk, gọi mạng, đọc SQLite trên Main Thread.
- `VmPolicy`: phát hiện Activity leak, quên đóng `Closeable` (`Cursor`, stream), hoặc `Intent` không an toàn (Android 12+).

## 3. Jetpack Macrobenchmark và Microbenchmark

- **Macrobenchmark** đo trải nghiệm người dùng đầu-cuối (Cold Startup, Scrolling Jank bằng `StartupTimingMetric` và `FrameTimingMetric`) trên tiến trình tách biệt.
- **Microbenchmark** đo thời gian thực thi của một đoạn code/thuật toán nhỏ ở mức micro-giây/nano-giây.

**Điều kiện đo bắt buộc cho Macrobenchmark:** Luôn chạy trên **thiết bị thật** với bản build gần release (`isDebuggable = false`, bật R8) và khai báo **`<profileable android:shell="true" />`** trong Manifest (Android 10+) để đo được trace mà không mang overhead của debuggable build. Chỉ định rõ `compilationMode` (như `CompilationMode.Partial()` vs `CompilationMode.None()`) khi kiểm chứng hiệu quả của Baseline Profile.

```kotlin
@RunWith(AndroidJUnit4::class)
class StartupBenchmark {
    @get:Rule
    val benchmarkRule = MacrobenchmarkRule()

    @Test
    fun startup() = benchmarkRule.measureRepeated(
        packageName = "com.myapp.pkg",
        metrics = listOf(StartupTimingMetric()),
        compilationMode = CompilationMode.Partial(),
        iterations = 5,
        startupMode = StartupMode.COLD,
    ) {
        pressHome()
        startActivityAndWait()
    }
}
```

## 4. Hiệu năng Recomposition trong Compose

Dùng Layout Inspector và Compose compiler metrics để đặt giả thuyết, rồi kiểm chứng bằng frame timing / System Trace. Số lần recomposition tăng một mình chưa chứng minh frame bị jank. Với Strong Skipping (mặc định từ Kotlin 2.0.20), tham số unstable không tự động ngăn skip; `@Stable`/`@Immutable` là cam kết tính đúng đắn, không phải cách gắn bừa để tối ưu. Xem [Compose stability](../ui/jetpack-compose.md#strong-skipping).

## 5. Wall Clock Time khác Thread (CPU) Time thế nào?

- **Thread (CPU) Time:** Tổng thời gian CPU thực sự chạy lệnh của thread đó.
- **Wall Clock Time:** Tổng thời gian thực tế trôi qua từ lúc hàm bắt đầu đến lúc hàm kết thúc.

Nếu một hàm trên thread có Wall Clock = 10s nhưng Thread Time = 0,5s, nghĩa là thread đó đã bị **block/park hoặc bị OS scheduler tạm nhường CPU** mất 9,5s (do blocking I/O, chờ lock `synchronized`/mutex, gọi `Thread.sleep`/`runBlocking`, hoặc hệ thống quá tải CPU). Lưu ý: **Coroutine `suspend` không park OS thread**; khi gặp điểm suspend, hàm trả về `COROUTINE_SUSPENDED` và giải phóng thread ngay lập tức cho tác vụ khác.

## Senior: đo trước và sau tối ưu {#senior-measurement}

Chọn một user journey cụ thể: cold startup tới nội dung có thể tương tác, hoặc cuộn feed có ảnh. Đặt metric và điều kiện so sánh trước khi sửa code.

- Dùng build gần release, cùng thiết bị/dữ liệu/kịch bản; lặp nhiều lần và ghi nhận biến động, nhiệt độ, tác vụ nền.
- Với Baseline Profile, so sánh compilation mode có/không profile. Đo hành vi thực tế thay vì hứa mức tăng tốc cố định.
- 120Hz có chu kỳ khoảng 8,33ms, 60Hz khoảng 16,67ms. Trace main thread, RenderThread, GPU và scheduling để tìm deadline bị lỡ.
- Memory tăng cần phân biệt cache, allocation churn và leak. Với leak, tìm retention path tới đối tượng hết vòng đời và kiểm tra lại sau cleanup.

**Bài tập:** sửa allocation trong `onDraw` hoặc ảnh decode quá lớn, rồi đo lại cùng journey. Lưu trace và bảng metric trước/sau để reviewer kiểm tra được.

Nguồn: [Macrobenchmark](https://developer.android.com/topic/performance/benchmarking/macrobenchmark-overview), [Baseline Profiles](https://developer.android.com/topic/performance/baselineprofiles/create-baselineprofile), [Perfetto System Tracing](https://developer.android.com/topic/performance/tracing).

---
title: Startup, App Startup và Baseline Profiles
mdx:
  format: mdx
---

import { StartupAndFrameBudgetDemo } from '@site/src/components/performance/PerformanceVisuals';

# Tối ưu startup bằng user journey và phép đo

Startup nhanh là khi user đến được nội dung có ích theo yêu cầu sản phẩm, không chỉ nhìn thấy splash sớm. Phân biệt hai chỉ số lõi:

- **TTID (Time to Initial Display):** Thời điểm hệ thống vẽ khung hình đầu tiên của ứng dụng.
- **TTFD (Time to Full Display):** Thời điểm nội dung thực sự sẵn sàng tương tác — app chủ động báo cho hệ thống qua `Activity.reportFullyDrawn()` (View) hoặc `ReportDrawnWhen { ... }` (Compose) để Macrobenchmark và Play Vitals đo chính xác `timeToFullDisplayMs`.

<StartupAndFrameBudgetDemo />

## 1. Cold, Warm và Hot Start

- **Cold Start (tốn kém nhất):** Process chưa tồn tại — hệ thống phải fork tiến trình mới từ Zygote, nạp DEX, chạy toàn bộ `<provider>` (ContentProvider) tuần tự trên Main Thread, chạy `Application.onCreate()`, tạo Activity và vẽ frame đầu.
- **Warm Start:** Process và `Application` đã nằm sẵn trong RAM (ví dụ user nhấn Back thoát Activity rồi mở lại nhanh); hệ thống chỉ chạy lại `Activity.onCreate()` và dựng lại cây View.
- **Hot Start:** Cả Process lẫn Activity còn sống trong bộ nhớ; hệ thống chỉ đưa Activity từ background lên foreground (`onRestart` → `onStart` → `onResume`).

> Ngưỡng Android Vitals (như Cold start ≥ 5s là excessive) chỉ là mức báo động của hệ điều hành, không phải mục tiêu UX. Hãy đặt ngân sách cụ thể theo phân khúc thiết bị và hành trình chính của người dùng.

Nguồn: [App startup time](https://developer.android.com/topic/performance/issues/launch-time).

## 2. Lập Initialization Graph và dùng App Startup

Liệt kê toàn bộ công việc chạy trước frame đầu: đọc session, dựng root UI, SDK analytics/crash, mở database. Tách rạch ròi việc **bắt buộc cho màn đầu** khỏi việc **có thể khởi tạo lười (lazy/deferred)**.

| Công việc | Câu hỏi review |
| --- | --- |
| SDK trong `Application` / `ContentProvider` | Có thực sự cần trước frame đầu? Có dependency ẩn không? |
| Disk / Network trên Main Thread | Có thể chuyển sang API bất đồng bộ (`DataStore` / Coroutines) hoặc hiện cache trước? |
| Mở Database / Migration | Chi phí và đường lỗi đã được đo thực tế trên thiết bị tầm thấp chưa? |
| Splash giữ lâu | `installSplashScreen()` + `setKeepOnScreenCondition` có rơi vào trạng thái giữ mãi khi mạng lỗi không? |

Mọi `<provider>` trong Manifest chạy **tuần tự trên Main Thread trước `Application.onCreate()`**. Thư viện **Jetpack App Startup** gom chúng vào một `InitializationProvider` duy nhất, khai báo rõ thứ tự phụ thuộc qua `Initializer<T>`:

```kotlin
class AnalyticsInitializer : Initializer<AnalyticsClient> {
    override fun create(context: Context): AnalyticsClient =
        AnalyticsClient.init(context.applicationContext)

    // Khai báo dependency tường minh thay vì dựa vào thứ tự may rủi
    override fun dependencies(): List<Class<out Initializer<*>>> =
        listOf(WorkManagerInitializer::class.java)
}
```

*(Khi tự cung cấp cấu hình `WorkManager` custom, nhớ gỡ default initializer trong `AndroidManifest.xml` bằng `tools:node="remove"` theo tài liệu chính thức.)*

### Báo mốc TTFD chính xác với `ReportDrawnWhen`

```kotlin
@Composable
fun HomeScreen(uiState: HomeUiState) {
    // Báo hệ thống khi danh sách nội dung thực sự đã sẵn sàng hiển thị
    ReportDrawnWhen { uiState is HomeUiState.Content }
    // ...
}
```

Nguồn: [App Startup](https://developer.android.com/topic/libraries/app-startup).

## 3. Đo trước/sau, không tối ưu bằng cảm giác {#measurement}

Chọn cùng thiết bị, bản build **release / benchmarkable** (tắt `debuggable = true`), cùng dữ liệu/cache và compilation mode. Lặp nhiều lần, ghi nhận phân vị (`P50`, `P90`, `P95`) và lưu trace Perfetto để biết thời gian đang kẹt ở Main Thread, Binder IPC, disk I/O hay class loading.

Không mặc định chuyển từ XML sang Compose sẽ tự động nhanh hơn — cả hai đều có chi phí khởi tạo và đo vẽ cần kiểm chứng bằng benchmark.

## 4. Baseline Profiles, Startup Profiles và R8

- **R8:** Shrink, tối ưu bytecode và loại bỏ mã thừa ở build pipeline (`minifyEnabled = true`, `shrinkResources = true`).
- **Baseline Profiles:** Tập danh sách class/method nóng đi kèm APK/AAB để ART biên dịch trước (**AOT**) ngay khi cài đặt, tránh giật lag do JIT biên dịch trong lúc user vừa mở app hoặc cuộn lần đầu.
- **Startup Profiles (AGP 8.2+):** Hướng dẫn R8/D8 tối ưu **bố cục file DEX** (gom toàn bộ class cần cho khởi động vào `classes.dex` đầu tiên để giảm số lần đọc đĩa/page fault).

Luôn đo đối chứng bằng Macrobenchmark (`CompilationMode.None()` vs `CompilationMode.Partial()`), thay vì tin vào con số ước lượng cố định. Baseline Profile giúp giảm chi phí JIT/class loading, nhưng không thể cứu một lệnh đọc đĩa đồng bộ hay gọi mạng chặn Main Thread.

Nguồn: [Baseline Profiles](https://developer.android.com/topic/performance/baselineprofiles/overview).

## 5. Bài thực hành

Đo cold start tới feed có thể tương tác trên thiết bị thật (bản release). Vẽ initialization graph, defer một SDK không cần cho frame đầu, thêm `ReportDrawnWhen`, rồi so sánh `timeToInitialDisplayMs` và `timeToFullDisplayMs` trước/sau khi gắn Baseline Profile.

Đọc tiếp: [Profiling/Macrobenchmark](./profiling.md#senior-measurement), [Memory & ART GC](./memory.md), [Test strategy](../testing/test-strategy.md).

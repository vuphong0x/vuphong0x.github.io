---
title: Refactor và bảo trì Legacy Code
---

# Refactor và bảo trì Legacy Code Android

Trong dự án thực tế, phần lớn thời gian làm việc là bảo trì và nâng cấp codebase cũ đang có hàng trăm nghìn người dùng, không phải viết mới từ đầu. Quy tắc sống còn là **đổi từng lát cắt có thể rollback**, không "đập đi xây lại" (Big Bang Rewrite) trong khi sản phẩm vẫn phải release đều đặn.

## 1. Characterization Tests và tạo Seam trước khi sửa

Trước khi đụng vào một `God Activity` hay class nghiệp vụ cũ 2.000 dòng, phải khóa lại hành vi hiện tại bằng **Characterization Tests** (test mô tả code hiện tại đang chạy thế nào, kể cả các edge case kỳ lạ mà người dùng đang phụ thuộc):
- **Tạo Seam (điểm cắt phụ thuộc):** Tách các lời gọi hardcode (`System.currentTimeMillis()`, `Singleton.getInstance()`, `SharedPreferences`, network) ra sau một interface nhỏ truyền qua constructor có giá trị mặc định, giúp viết được JVM unit test mà không phải sửa toàn bộ nơi gọi cũ.
- Với class cũ dính chặt Android framework (`Context`, `Bundle`, `Uri`) chưa thể tách ngay, dùng **Robolectric** để viết characterization test trên JVM nhanh hơn instrumented test.

## 2. Strangler Fig Pattern (Thay thế từng phần)

Thay vì viết lại cả màn hình hoặc cả app, bọc tính năng mới song song với code cũ và chuyển luồng dần từng phần (thường gắn sau Feature Flag để có thể tắt ngay khi có sự cố):
1. Chọn một luồng rõ ranh giới (ví dụ thay `AsyncTask` đã deprecated từ Android 11 bằng `Repository` + Coroutines, hoặc tách 1 mục con trong màn hình cũ).
2. Định nghĩa interface dữ liệu, tách logic tải dữ liệu ra khỏi `Activity` sang `Repository`/`ViewModel`.
3. Chuyển UI sang gọi luồng mới, kiểm chứng bằng test và metric production rồi mới xóa code cũ.

## 3. Những điểm dễ gãy khi migrate Legacy Android

### a. Java <-> Kotlin Interop
- **Platform Types (`T!`):** Code Java không có `@Nullable`/`@NonNull` khi gọi từ Kotlin rất dễ gây `NullPointerException` lúc runtime. Nên bổ sung annotation nullability vào các interface Java lõi trước khi chuyển caller sang Kotlin.
- Khi gọi code Kotlin ngược từ Java legacy: nhớ dùng `@JvmOverloads` (cho hàm có default args), `@JvmStatic` / `@JvmField` (cho `companion object`), và `@Throws(IOException::class)` nếu code Java cần bắt checked exception.

### b. Bridge RxJava <-> Coroutines và DI tăng dần
- Khi codebase đang dùng RxJava (`Single`, `Observable`) và chuyển dần sang Coroutines/Flow: dùng thư viện chính thức **`kotlinx-coroutines-rx3`** (`single.await()`, `observable.asFlow()`, `rxSingle { ... }`) ở ranh giới tầng data thay vì viết lại cả tầng mạng một lúc.
- Nếu app cũ đang dùng Service Locator / Singleton tĩnh và muốn chuyển sang **Hilt**: chuyển từng màn hình một bằng `@AndroidEntryPoint` và dùng `@EntryPoint` (`EntryPointAccessors`) làm cầu nối cho các class cũ chưa thể constructor-inject.

### c. Nhúng Jetpack Compose dần vào màn XML cũ
Không cần đổi cả màn hình sang Compose một lúc; có thể đặt `ComposeView` vào từng khu vực trong layout XML. Khi đặt `ComposeView` bên trong **Fragment**, bắt buộc set **`ViewCompositionStrategy.DisposeOnViewTreeLifecycleDestroyed`** để Composition tự hủy đúng lúc `onDestroyView()` (tránh memory leak):

```kotlin
binding.composeContainer.apply {
    setViewCompositionStrategy(ViewCompositionStrategy.DisposeOnViewTreeLifecycleDestroyed)
    setContent {
        AppTheme {
            OrderSummaryCard(state)
        }
    }
}
```

## 4. Đưa Static Analysis (`detekt` / `ktlint` / Android Lint) vào repo cũ

Nếu bật `detekt` hoặc Android Lint strict ngay trên một repo 5 năm tuổi, CI sẽ nổ hàng nghìn lỗi và chặn toàn bộ PR của cả team. Cách làm đúng:
- Tạo **baseline file** (`detektBaseline`, `lint { baseline = file("lint-baseline.xml") }`) để đóng băng các cảnh báo cũ.
- Bắt buộc mọi **code mới hoặc file vừa sửa** trên PR không được phát sinh cảnh báo mới, và giảm dần file baseline theo từng sprint.

## Đọc sâu và thực hành

[Modularization theo từng bước](../architecture/modularization.md) · [System design refactor legacy](../interview/system-design.md#legacy) · [Test strategy](../testing/test-strategy.md).

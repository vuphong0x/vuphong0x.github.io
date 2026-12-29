---
title: Android Lifecycle
sidebar_position: 2
---

# Android Lifecycle

Nắm chắc vòng đời của Activity, Fragment và ViewModel giúp tránh ba lỗi kinh điển trên Android: leak bộ nhớ, crash khi truy cập View đã hủy và mất dữ liệu khi xoay màn hình hay bị hệ thống kill process. Xem thêm cơ chế nội bộ ở [Activity & Fragment](./activity-fragment.md) và chi tiết khôi phục trạng thái ở [State recovery](./state-recovery.md).

## 1. Activity Lifecycle

```text
onCreate() -> onStart() -> onResume() -> [Running]
                                            |
onDestroy() <- onStop() <- onPause() <------+
                 |
                 +--> onRestart() -> onStart() -> onResume()
```

- **`onCreate()`:** Chạy 1 lần khi tạo instance Activity. Khởi tạo UI (`setContentView`), lấy `ViewModel`, đăng ký `registerForActivityResult`, khôi phục dữ liệu từ `savedInstanceState`.
- **`onStart()`:** Activity bắt đầu hiển thị với người dùng nhưng chưa tương tác được.
- **`onResume()`:** Activity ở foreground và nhận tương tác. Bật các tài nguyên chỉ cần khi đang nhìn thấy và tương tác (camera preview, sensor tần suất cao).
- **`onPause()`:** Mất focus nhưng có thể vẫn còn hiển thị một phần (ví dụ mở một Activity dạng Dialog/Translucent hoặc chế độ chia đôi màn hình Multi-Window). Dừng animation, camera; **không** chạy việc nặng (DB, file) ở đây vì sẽ làm chậm quá trình mở màn hình tiếp theo.
- **`onStop()`:** Không còn hiển thị trên màn hình. Giải phóng tài nguyên nặng, lưu bản nháp nếu cần.
- **`onRestart()`:** Chạy khi Activity quay lại từ trạng thái `Stopped` trước khi gọi lại `onStart()`.
- **`onDestroy()`:** Chạy trước khi Activity bị hủy (do `finish()` hoặc Configuration Change). Tuy nhiên **không dựa vào `onDestroy()` để lưu dữ liệu quan trọng**, vì hệ thống có thể kill process lúc ở background mà không bao giờ gọi `onDestroy()`.

**Hai chi tiết hay bị nhầm ở Activity Lifecycle:**
- **Dialog `AlertDialog` vs Dialog-themed Activity:** Mở một `AlertDialog` thuộc chính Activity A **không** kích hoạt `onPause()` của A (vì nó vẫn nằm trong cùng Activity A). Chỉ khi mở một **Activity khác** có theme trong suốt/Dialog đè lên thì A mới gọi `onPause()` (và không gọi `onStop()`).
- **Multi-Window (Split-screen):** Từ Android 7 (API 24+), khi chia đôi màn hình, cả hai Activity đều `STARTED` nhưng chỉ 1 bên có focus là `RESUMED`; từ Android 10 (API 29+) trở đi, cả hai Activity hiển thị đồng thời có thể cùng ở trạng thái `RESUMED` (*multi-resume*).

## 2. Thứ tự chuyển màn hình Activity A -> Activity B

Trong luồng mở Activity B toàn màn hình từ A đang `RESUMED`:

```text
A.onPause() -> B.onCreate() -> B.onStart() -> B.onResume() -> A.onStop()
```

A phải `onPause()` trước để nhường tài nguyên/tương tác, nhưng chỉ `onStop()` sau khi B đã `onResume()` để tránh chớp màn hình đen. Dù vậy, không nên xem thứ tự callback này là cam kết tuyệt đối về thời điểm frame đầu tiên vẽ lên màn hình. Nếu B là Activity dạng Dialog/Translucent, `A.onStop()` sẽ không được gọi.

## 3. Fragment Lifecycle (Hai vòng đời tách biệt)

Fragment có hai vòng đời riêng: **Fragment Instance Lifecycle** (`onAttach` -> `onDetach`) và **Fragment View Lifecycle** (`onCreateView` -> `onDestroyView`).

```text
Instance: onAttach -> onCreate -------------------------------------------------> onDestroy -> onDetach
                          |                                                           ^
View:                     +-> onCreateView -> onViewCreated -> onViewStateRestored    |
                              -> onStart -> onResume -> onPause -> onStop             |
                              -> onDestroyView ---------------------------------------+
                                     | (khi pop từ Back Stack)
                                     +---> quay lại onCreateView
```

- Khi Fragment bị `replace()` kèm `addToBackStack()`, cây View bị hủy (`onDestroyView()`) để trả RAM, nhưng instance Fragment vẫn sống. Lúc user nhấn Back quay lại, Fragment đi thẳng từ `onCreateView()` mà không chạy lại `onAttach()` hay `onCreate()`.
- Vì View có thể bị hủy và tạo lại nhiều lần trong cùng một Fragment instance:
  - Luôn set `_binding = null` trong `onDestroyView()` để không giữ cây View cũ gây memory leak.
  - Luôn gắn Observer (`LiveData`, `repeatOnLifecycle`) với **`viewLifecycleOwner`** trong `onViewCreated()`, không gắn với `this` (Fragment instance) để tránh nhân đôi observer mỗi lần pop back stack.
- Khi lồng Fragment bên trong một Fragment khác (như `ViewPager2` hoặc tab con), dùng **`childFragmentManager`** cho các Fragment con, và dùng **`parentFragmentManager`** (hoặc `supportFragmentManager` ở Activity) cho Fragment ngang cấp.

## 4. `onSaveInstanceState()` chạy khi nào?

- Trước Android 9 (API 28): chạy trước `onStop()` (có thể trước hoặc sau `onPause()`).
- Từ **Android 9 (API 28+) trở đi**: luôn chạy **sau `onStop()`**.
- Hệ thống chỉ gọi `onSaveInstanceState()` khi Activity có khả năng bị hủy ngoài ý muốn và cần dựng lại (xoay màn hình, app vào background có nguy cơ bị kill). Khi user chủ động nhấn Back hoặc app gọi `finish()`, `onSaveInstanceState()` **không được gọi**.

## 5. ViewModel Lifecycle và lưu trữ trạng thái

`ViewModel` sống trong `ViewModelStore` gắn với `ViewModelStoreOwner` (Activity, Fragment, hoặc Navigation Graph):
- Sống sót qua **Configuration Change** (xoay màn hình, đổi Dark Mode, đổi ngôn ngữ) vì `ViewModelStore` được giữ lại qua `NonConfigurationInstances`.
- Chỉ gọi `onCleared()` (tự hủy `viewModelScope`) khi Activity thực sự `finish()`, Fragment bị gỡ bỏ vĩnh viễn, hoặc Back Stack entry bị pop khỏi Navigation Graph.
- **Chết cùng process khi xảy ra Process Death.** Để khôi phục trạng thái UI gọn nhẹ sau Process Death (ID màn hình, query tìm kiếm), kết hợp thêm **`SavedStateHandle`** trong `ViewModel`; còn dữ liệu nghiệp vụ dài hạn phải lưu vào Room/DataStore/Backend (xem [State recovery](./state-recovery.md)).

## 6. Jetpack `LifecycleOwner` và `DefaultLifecycleObserver`

Thay vì nhồi hàng loạt lệnh bắt đầu/dừng (analytics, location, player) vào các hàm `onStart()`/`onStop()` của Activity, ta tách chúng thành component riêng implement **`DefaultLifecycleObserver`** rồi đăng ký vào `lifecycle.addObserver(...)`:

```kotlin
class LocationTracker(
    private val onLocation: (Location) -> Unit,
) : DefaultLifecycleObserver {
    override fun onStart(owner: LifecycleOwner) {
        // Bắt đầu lắng nghe GPS
    }

    override fun onStop(owner: LifecycleOwner) {
        // Dừng lắng nghe GPS
    }
}

// Trong Activity/Fragment:
viewLifecycleOwner.lifecycle.addObserver(LocationTracker(::handleLocation))
```

*(Lưu ý: `@OnLifecycleEvent` cũ đã bị deprecated; hãy dùng `DefaultLifecycleObserver` hoặc `LifecycleEventObserver`.)*

Tham khảo: [The activity lifecycle](https://developer.android.com/guide/components/activities/activity-lifecycle), [Fragment lifecycle](https://developer.android.com/guide/fragments/lifecycle).

## Đọc sâu và thực hành

[Activity & Fragment](./activity-fragment.md) · [State recovery](./state-recovery.md) · [Context và memory ownership](./context-memory.md) · [Flow theo lifecycle](../foundation/kotlin/flow-lifecycle.md).

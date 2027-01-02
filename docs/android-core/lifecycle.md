---
title: Android Lifecycle
sidebar_position: 2
mdx:
  format: mdx
---

import { LifecycleSimulatorDemo } from '@site/src/components/android-core/ActivityFragmentVisuals';

# Android Lifecycle

Nắm chắc vòng đời của Activity, Fragment và ViewModel giúp tránh ba lỗi kinh điển trên Android: **leak bộ nhớ**, **crash khi truy cập View đã hủy** và **mất dữ liệu khi xoay màn hình hoặc Process Death**.

Xem thêm cơ chế nội bộ ở [Activity & Fragment](./activity-fragment.md) và chi tiết khôi phục trạng thái ở [State recovery](./state-recovery.md).

## 1. Tương tác trực tiếp: Activity Lifecycle, ViewModel và SavedStateHandle

Thay vì học thuộc biểu đồ tĩnh, hãy bấm thử từng tình huống thực tế (mở `AlertDialog`, mở Activity trong suốt, xoay màn hình, bấm Home, Process Death, `finish()`) để quan sát chuỗi callback và dữ liệu nào sống sót:

<LifecycleSimulatorDemo />

### Ý nghĩa thực tế của từng callback

- **`onCreate()`:** Chạy 1 lần cho mỗi instance Activity. Khởi tạo UI (`setContentView`), lấy `ViewModel`, đăng ký `registerForActivityResult` (bắt buộc trước `STARTED`), và khôi phục trạng thái từ `savedInstanceState`.
- **`onStart()`:** Activity bắt đầu nhìn thấy trên màn hình nhưng chưa nhận tương tác. Phù hợp đăng ký UI observer (`repeatOnLifecycle(STARTED)`).
- **`onResume()`:** Activity có focus và đang tương tác. Bật các tài nguyên chỉ cần khi thực sự ở foreground (camera preview, sensor tần suất cao, video đang xem).
- **`onPause()`:** Mất focus nhưng vẫn có thể nhìn thấy một phần (Activity dạng Dialog/Translucent, chia đôi màn hình Multi-Window). Dừng animation/camera; **tuyệt đối không** chạy tác vụ nặng (DB, file, mã hóa) vì sẽ chặn màn hình kế tiếp mở ra.
- **`onStop()`:** Không còn nhìn thấy trên màn hình. Giải phóng tài nguyên nặng, lưu bản nháp xuống DB/DataStore nếu cần.
- **`onRestart()`:** Chạy khi Activity quay lại từ trạng thái `Stopped` trước khi gọi lại `onStart()`.
- **`onDestroy()`:** Chạy trước khi Activity bị hủy (do `finish()` hoặc Configuration Change). **Không dựa vào `onDestroy()` để lưu dữ liệu quan trọng**, vì khi app ở background, hệ thống có thể kill process trực tiếp mà không bao giờ gọi `onDestroy()`.

## 2. Chuyển màn hình Activity A → Activity B và các trường hợp dễ nhầm

Khi Activity A đang `RESUMED` mở Activity B toàn màn hình:

```text
A.onPause() → B.onCreate() → B.onStart() → B.onResume() → A.onStop() → A.onSaveInstanceState()
```

A phải chạy xong `onPause()` để nhường quyền tương tác trước khi B khởi tạo, nhưng chỉ chạy `onStop()` **sau khi B đã `onResume()`** để tránh chớp màn hình đen.

**Ba chi tiết hay bị hỏi trong phỏng vấn:**

1. **`AlertDialog` vs Activity dạng Dialog/Translucent:** Mở `AlertDialog` thuộc chính Activity A **không** kích hoạt `A.onPause()` vì dialog nằm trong cùng cửa sổ của A. Chỉ khi mở một **Activity khác** có theme trong suốt/Dialog đè lên thì A mới gọi `onPause()` (và không gọi `onStop()`).
2. **Multi-Window (Split-screen):** Từ Android 7 (API 24+), khi chia đôi màn hình, cả hai Activity đều `STARTED` và chỉ bên đang chạm là `RESUMED`; từ **Android 10 (API 29+)** trở đi, cả hai Activity hiển thị đồng thời có thể cùng ở trạng thái `RESUMED` (*multi-resume*).
3. **Gọi `finish()` ngay trong `onCreate()`:** Hệ thống sẽ nhảy thẳng sang `onDestroy()`, **bỏ qua hoàn toàn** `onStart()`, `onResume()`, `onPause()` và `onStop()` (hay gặp ở màn Splash / điều hướng sớm khi chưa đăng nhập).

## 3. Fragment Lifecycle (Hai vòng đời tách biệt)

Khác với Activity, Fragment tách riêng **vòng đời Instance** (`onAttach` → `onDetach`) và **vòng đời View** (`onCreateView` → `onDestroyView`) — xem hoạt ảnh điện thoại tương tác chi tiết tại [Activity & Fragment · Mục 1.2](./activity-fragment.md#12-fragment-controller-độc-lập-gắn-trên-cây-view).

Ba nguyên tắc bắt buộc nhớ:

- Khi Fragment vào Back Stack qua `replace().addToBackStack()`, chỉ **cây View bị hủy** (`onDestroyView()`) để trả RAM, còn **Instance vẫn sống trên Heap**. Lúc pop Back Stack, hệ thống không chạy lại `onAttach()`/`onCreate()` mà đi thẳng từ `onCreateView()`.
- Trong `onDestroyView()`, luôn gán `_binding = null` (và gỡ `RecyclerView.Adapter` nếu giữ reference ở field Fragment) để tránh leak toàn bộ cây View cũ.
- Luôn gắn Observer (`LiveData`, `repeatOnLifecycle`) với **`viewLifecycleOwner`** trong `onViewCreated()`, không gắn với `this` để tránh nhân đôi callback mỗi lần pop Back Stack.

## 4. So sánh nhanh: Rotation vs Background vs Process Death vs `finish()`

| Tình huống | `onSaveInstanceState()` | `onDestroy()` | `ViewModel` (RAM) | `SavedStateHandle` (OS Bundle) |
|------------|-------------------------|---------------|-------------------|-------------------------------|
| **Xoay màn hình / Đổi Dark Mode** | Có (sau `onStop()` từ API 28+) | Có (tạo lại Activity) | **Sống nguyên vẹn** | **Sống** |
| **Bấm Home (App vào nền)** | Có (sau `onStop()` từ API 28+) | Không | **Sống** | **Sống** |
| **Process Death (OS kill khi ở nền)** | Đã chạy lúc vào nền | **Không được gọi!** | **Chết (mất sạch)** | **Sống (OS khôi phục lại)** |
| **User bấm Back / `finish()`** | **Không được gọi** | Có | **Chết (`onCleared()`)** | **Xóa sạch** |

> **Lưu ý mốc API 28 (Android 9+):** Trước API 28, `onSaveInstanceState()` chạy trước `onStop()` (có thể trước hoặc sau `onPause()`). Từ Android 9 trở đi, `onSaveInstanceState()` **luôn chạy sau `onStop()`**.

## 5. ViewModel Lifecycle và lưu trữ trạng thái

`ViewModel` nằm trong `ViewModelStore` gắn với `ViewModelStoreOwner` (Activity, Fragment, hoặc Navigation Graph):

- **Sống sót qua Configuration Change** (xoay màn hình, đổi ngôn ngữ, đổi font/Dark Mode) vì `ViewModelStore` được hệ thống giữ lại qua `NonConfigurationInstances`.
- Chỉ gọi `onCleared()` (tự hủy `viewModelScope`) khi Activity thực sự `finish()`, Fragment bị gỡ bỏ vĩnh viễn, hoặc Back Stack entry bị pop khỏi Navigation Graph.
- **Không chống được Process Death.** Để khôi phục trạng thái UI gọn nhẹ sau Process Death (ID màn hình, từ khóa tìm kiếm, tab đang chọn), kết hợp **`SavedStateHandle`** trong `ViewModel`; còn dữ liệu nghiệp vụ lớn phải lưu ở Room / DataStore / Server (xem [State recovery](./state-recovery.md)).

## 6. Tách logic khỏi Activity bằng `DefaultLifecycleObserver`

Thay vì nhồi hàng loạt lệnh khởi tạo/dọn dẹp (GPS, analytics, media player) vào `onStart()`/`onStop()` của Activity khiến file phình to, hãy đóng gói chúng thành component độc lập implement **`DefaultLifecycleObserver`**:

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

// Trong Activity hoặc Fragment (dùng viewLifecycleOwner cho UI component):
viewLifecycleOwner.lifecycle.addObserver(LocationTracker(::handleLocation))
```

*(Lưu ý: `@OnLifecycleEvent` cũ dùng annotation processor/reflection đã bị deprecated; hãy dùng `DefaultLifecycleObserver` hoặc `LifecycleEventObserver`.)*

Tham khảo: [The activity lifecycle](https://developer.android.com/guide/components/activities/activity-lifecycle), [Fragment lifecycle](https://developer.android.com/guide/fragments/lifecycle).

## Đọc sâu và thực hành

[Activity & Fragment](./activity-fragment.md) · [State recovery](./state-recovery.md) · [Context và memory ownership](./context-memory.md) · [Flow theo lifecycle](../foundation/kotlin/flow-lifecycle.md).

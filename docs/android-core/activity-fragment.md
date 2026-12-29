---
title: Activity & Fragment
sidebar_position: 1
---

# Activity & Fragment

`Activity` và `Fragment` là hai thành phần nền tảng xây dựng UI trên Android. Bài này tập trung vào cơ chế vận hành bên dưới (`PhoneWindow`, `DecorView`, `ViewRootImpl`), cách `FragmentManager` điều phối transaction, các lỗi dễ gặp với lifecycle/memory leak và bộ câu hỏi phỏng vấn thực chiến.

## 1. Kiến trúc bên dưới của Activity và Fragment

### 1.1 Activity từ `setContentView()` đến pixel trên màn hình

`Activity` không trực tiếp vẽ View lên màn hình mà đóng vai trò bộ điều phối kết nối app với `ActivityTaskManagerService` (ATMS) và `WindowManagerService` (WMS).

```text
+-------------------------------------------------------------+
|                         Activity                            |
|  +-------------------------------------------------------+  |
|  |             PhoneWindow (kế thừa Window)              |  |
|  |  +-------------------------------------------------+  |  |
|  |  |              DecorView (FrameLayout)            |  |  |
|  |  |  +---------------------+  +------------------+  |  |  |
|  |  |  |   Action Bar/Title  |  | Content          |  |  |  |
|  |  |  +---------------------+  | (R.id.content)   |  |  |  |
|  |  |                           +------------------+  |  |  |
|  |  +-------------------------------------------------+  |  |
|  +-------------------------------------------------------+  |
+-------------------------------------------------------------+
                               |
                         ViewRootImpl
                               |
                   WindowManagerService (WMS)
                               |
                          SurfaceFlinger
```

1. **`Window` và `PhoneWindow`:** `Window` là abstract class đại diện cho một cửa sổ hiển thị; `PhoneWindow` là bản cài đặt chuẩn trong AOSP quản lý giao diện của Activity.
2. **`DecorView`:** Là root view của cả cửa sổ (kế thừa `FrameLayout`), chia làm vùng cho hệ thống (Status Bar, Navigation Bar, Action Bar) và container `android.R.id.content`.
3. **`setContentView(layoutResID)`:** Khởi tạo `DecorView` (nếu chưa có), gọi `LayoutInflater` đọc file XML tạo cây View rồi gắn vào làm con của `android.R.id.content`.
4. **`ViewRootImpl` và Render Pipeline:** `ViewRootImpl` thực sự được tạo và gắn với `DecorView` khi Activity vào bước resume (`ActivityThread.handleResumeActivity()` gọi `WindowManager.addView()`), không phải ngay lúc `setContentView()`. Nó là cầu nối giữa cây View với WMS, điều phối chu trình `Measure` -> `Layout` -> `Draw`, ghi kết quả vào Surface buffer rồi gửi qua Binder IPC tới `SurfaceFlinger` để tổng hợp ra màn hình.

### 1.2 Fragment: Controller độc lập gắn trên cây View

Khác với Activity, `Fragment` **không phải là một `Context`**. Nó là một controller quản lý một cây View con được gắn vào container của Activity thông qua `FragmentManager`. Mọi sự kiện từ OS (lifecycle, input, intent result) đều đi qua Activity trước khi chuyển tiếp xuống Fragment.

Điểm dễ nhầm nhất của Fragment là nó có **hai vòng đời tách biệt**: vòng đời instance (`onAttach` -> `onDetach`) và vòng đời View (`onCreateView` -> `onDestroyView`). Khi Fragment vào Back Stack, View bị hủy để trả RAM nhưng instance vẫn giữ nguyên trong bộ nhớ; lúc pop Back Stack, hệ thống chỉ chạy lại từ `onCreateView()`.

### 1.3 Single-Activity vs Multi-Activity

Từ khi có Android Jetpack và Jetpack Compose, kiến trúc chuẩn chuyển sang **Single-Activity** (1 Activity chứa nhiều Fragment hoặc Composable):

| Tiêu chí | Single-Activity | Multi-Activity |
|----------|-----------------|----------------|
| Chuyển màn hình | Đổi Fragment / Composable trong cùng Window | Tạo Window mới, gọi IPC tới ATMS và WMS |
| Overhead | Nhẹ, tái sử dụng Window, DecorView, ViewRootImpl | Nặng, cấp phát Window và Surface mới mỗi Activity |
| Chia sẻ dữ liệu | Dùng chung `ViewModel` theo Activity hoặc NavGraph | Phải truyền qua Intent/Bundle (giới hạn Binder ~1MB cả process) |
| Animation chuyển cảnh | Mượt, dễ làm Shared Element Transition | Phụ thuộc Window Transition của OS |
| Điều hướng & Deep Link | Tập trung qua Jetpack Navigation | Phức tạp với `launchMode` và `FLAG_ACTIVITY_*` |

## 2. Lifecycle chuyển màn hình và Phục hồi trạng thái

Chi tiết đầy đủ các callback xem tại [Android Lifecycle](./lifecycle.md) và [State recovery](./state-recovery.md). Tóm gọn ba điểm quan trọng nhất:

- **Chuyển Activity A -> B toàn màn hình:** Thứ tự thông thường là `A.onPause()` -> `B.onCreate()` -> `B.onStart()` -> `B.onResume()` -> `A.onStop()`. Vì B chỉ hiện sau khi A xong `onPause()`, không bao giờ chạy tác vụ nặng (DB, file, mã hóa) trong `onPause()`. Nếu B là Activity dạng Dialog/Translucent, `A.onStop()` không chạy; còn nếu là `AlertDialog` thuộc chính A thì `A.onPause()` cũng không chạy.
- **Configuration Change (xoay màn hình, đổi ngôn ngữ, đổi Dark Mode):** Process vẫn sống, Activity/View bị recreate để nạp lại resources, còn `ViewModel` giữ nguyên trong RAM.
- **Process Death (LMK kill app khi ở nền):** Toàn bộ heap (gồm `ViewModel`, Singleton, biến static) bị xóa sạch. Dữ liệu UI gọn nhẹ (ID, query, vị trí cuộn) phải khôi phục qua `SavedStateHandle` / `onSaveInstanceState()`; dữ liệu nghiệp vụ lớn lấy lại từ Room / DataStore / Server.

## 3. `FragmentManager` và `FragmentTransaction`

### 3.1 So sánh `add()`, `replace()`, `show()`/`hide()`, `detach()`/`attach()`

| Thao tác | Tác động lên View | Tác động lên Lifecycle Fragment cũ | Hay dùng khi |
|----------|-------------------|------------------------------------|--------------|
| `add()` | Chèn View mới đè lên container, giữ nguyên View cũ bên dưới | Không đổi (Fragment cũ vẫn `RESUMED`) | Overlay, hoặc gắn nhiều Fragment vào nhiều container |
| `replace()` | Gỡ toàn bộ View cũ trong container rồi gắn View mới | Có `addToBackStack()`: gọi `onDestroyView()`, giữ instance. Không có: hủy hẳn (`onDestroy`, `onDetach`) | Điều hướng màn hình tuần tự |
| `show()` / `hide()` | Đổi `View.VISIBLE` / `View.GONE`, giữ nguyên cây View | **Không đổi lifecycle**, chỉ gọi `onHiddenChanged(hidden)` | Tab / BottomNavigation muốn giữ scroll và input (cần tự pause video/animation trong `onHiddenChanged`) |
| `detach()` / `attach()` | Tách hoặc gắn lại cây View vào hierarchy | `detach` gọi `onDestroyView()`; `attach` chạy lại từ `onCreateView()` | Adapter cũ muốn giải phóng RAM của View nhưng giữ instance |

### 3.2 `childFragmentManager` vs `parentFragmentManager` vs `supportFragmentManager`

- Ở trong Activity, dùng `supportFragmentManager` để quản lý các Fragment trực tiếp của Activity.
- Ở trong Fragment, dùng **`parentFragmentManager`** để thao tác với FragmentManager đã chứa chính nó (ví dụ pop back stack hoặc replace chính nó).
- Khi một Fragment chứa các Fragment con bên trong layout của mình (như `ViewPager2` hoặc tab lồng nhau), bắt buộc phải dùng **`childFragmentManager`** để lifecycle của Fragment con gắn đúng với Fragment cha (nếu dùng nhầm `parentFragmentManager`, Fragment con có thể sống lệch vòng đời và gây crash hoặc leak).

### 3.3 Bốn biến thể của `commit()`

```kotlin
supportFragmentManager.beginTransaction().replace(R.id.container, fragment).commit()
supportFragmentManager.beginTransaction().replace(R.id.container, fragment).commitNow()
supportFragmentManager.beginTransaction().replace(R.id.container, fragment).commitAllowingStateLoss()
supportFragmentManager.beginTransaction().replace(R.id.container, fragment).commitNowAllowingStateLoss()
```

- **`commit()` vs `commitNow()`:** `commit()` chạy bất đồng bộ (đẩy vào `MessageQueue` của Main Thread), còn `commitNow()` chạy đồng bộ ngay lập tức. **Không được kết hợp `commitNow()` với `addToBackStack()`** (ném `IllegalStateException`) vì một transaction đồng bộ chen ngang sẽ phá vỡ thứ tự LIFO của các transaction `commit()` đang nằm trong hàng đợi. Nếu cần thêm Back Stack và ép chạy ngay, dùng `commit()` kèm `supportFragmentManager.executePendingTransactions()`.
- **`commitAllowingStateLoss()`:** Sau khi `onSaveInstanceState()` chạy, `FragmentManager` khóa không cho `commit()` thường vì thay đổi đó sẽ không kịp lưu vào `Bundle` (gây `IllegalStateException: Can not perform this action after onSaveInstanceState`). Dùng `commitAllowingStateLoss()` chỉ khi chấp nhận mất thay đổi đó nếu process bị kill (ví dụ đóng một dialog loading phụ).

### 3.4 `FragmentFactory` và Constructor Injection

Mặc định Android dùng reflection (`getConstructor().newInstance()`) gọi constructor không tham số khi recreate Fragment sau xoay màn hình hoặc Process Death. Muốn truyền dependency qua constructor mà vẫn sống qua recreate, ta cài đặt một `FragmentFactory` tùy biến **trước `super.onCreate()`** của Activity:

```kotlin
class CustomFragmentFactory(
    private val analytics: AnalyticsTracker,
    private val userRepo: UserRepository,
) : FragmentFactory() {
    override fun instantiate(classLoader: ClassLoader, className: String): Fragment =
        when (className) {
            UserProfileFragment::class.java.name -> UserProfileFragment(analytics, userRepo)
            else -> super.instantiate(classLoader, className)
        }
}

@AndroidEntryPoint
class MainActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        // Phải gán TRƯỚC super.onCreate() để FragmentManager dùng khi khôi phục Fragment.
        // Với Hilt (@AndroidEntryPoint), field @Inject chỉ được tiêm BÊN TRONG super.onCreate(),
        // nên cần lấy qua EntryPointAccessors.fromActivity(...) trước đó để tránh UninitializedPropertyAccessException.
        val entryPoint = EntryPointAccessors.fromActivity(this, FactoryEntryPoint::class.java)
        supportFragmentManager.fragmentFactory = entryPoint.customFragmentFactory
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
    }
}
```

*(Lưu ý: với Hilt `@AndroidEntryPoint`, Fragment thường vẫn giữ constructor rỗng và dùng field injection hoặc `ViewModel` injection thay vì viết `FragmentFactory` tay.)*

## 4. Giao tiếp giữa Activity và Fragment

**Fragment Result API (1-1 giữa hai Fragment):** Thay cho `targetFragment` (đã deprecated) và interface callback thủ công, an toàn với vòng đời và không giữ tham chiếu trực tiếp giữa hai Fragment:

```kotlin
// Màn gửi kết quả (FilterFragment)
btnApply.setOnClickListener {
    setFragmentResult("request_filter", bundleOf("selected_status" to "COMPLETED"))
    parentFragmentManager.popBackStack()
}

// Màn nhận kết quả (ProductListFragment)
override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    setFragmentResultListener("request_filter") { _, bundle ->
        viewModel.filterByStatus(bundle.getString("selected_status"))
    }
}
```

**Shared ViewModel (1-nhiều hoặc luồng nhiều bước như Checkout):** Các Fragment chia sẻ cùng một instance `ViewModel` theo Activity (`by activityViewModels()`) hoặc theo Navigation Graph (`by navGraphViewModels(R.id.checkout_graph)`).

## 5. Hai lỗi Memory Leak và Lifecycle hay gặp nhất

### 5.1 Leak ViewBinding và Adapter trong Fragment

Khi Fragment vào Back Stack, `onDestroyView()` chạy nhưng instance Fragment vẫn sống. Nếu giữ reference mạnh tới `ViewBinding` (hoặc `RecyclerView.Adapter` gắn với View), toàn bộ cây View cũ sẽ bị giữ trong Heap.

```kotlin
class UserProfileFragment : Fragment(R.layout.fragment_user_profile) {
    private var _binding: FragmentUserProfileBinding? = null
    private val binding get() = _binding!! // Chỉ dùng giữa onCreateView và onDestroyView

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)
        _binding = FragmentUserProfileBinding.bind(view)
        binding.txtName.text = "Phong"
    }

    override fun onDestroyView() {
        binding.recyclerView.adapter = null // Nếu giữ adapter ở field Fragment, gỡ khỏi RecyclerView
        _binding = null
        super.onDestroyView()
    }
}
```

### 5.2 Collect Flow bằng `repeatOnLifecycle` thay cho `launchWhenStarted`

`launchWhenStarted` đã bị deprecated vì khi app xuống background (`STOPPED`), coroutine chỉ bị **suspend** chứ không bị **cancel**, khiến các Hot Flow producer vẫn tiếp tục chạy ngầm tốn tài nguyên. Cách chuẩn hiện tại là `repeatOnLifecycle` gắn với `viewLifecycleOwner`:

```kotlin
viewLifecycleOwner.lifecycleScope.launch {
    viewLifecycleOwner.repeatOnLifecycle(Lifecycle.State.STARTED) {
        viewModel.uiState.collect { state -> renderUI(state) }
    }
}
```

Khi View xuống dưới `STARTED`, block bên trong bị hủy hoàn toàn; khi quay lại `STARTED`, block tự chạy lại từ đầu.

## 6. Câu hỏi phỏng vấn Senior

**Q1: Dùng nhầm `this` thay vì `viewLifecycleOwner` trong `onViewCreated` sẽ gây hậu quả gì?**

`this` sống từ `onAttach` tới `onDetach`, còn `viewLifecycleOwner` chỉ sống từ `onCreateView` tới `onDestroyView`. Khi Fragment vào Back Stack rồi pop quay lại, `onViewCreated()` chạy lại và đăng ký thêm một observer mới trong khi observer cũ gắn với `this` vẫn chưa bị gỡ. Kết quả là mỗi lần dữ liệu đổi, callback UI chạy lặp 2-3 lần (bắn toast/analytics trùng hoặc crash khi chạm vào View đã hủy).

**Q2: Xử lý lỗi `IllegalStateException: Can not perform this action after onSaveInstanceState` thế nào?**

Không gọi `commit()` trực tiếp từ callback bất đồng bộ không gắn lifecycle. Thu thập dữ liệu bằng `repeatOnLifecycle(STARTED)` để dừng transaction khi UI đã vào nền, hoặc chuyển sang phản ứng theo UI State. Chỉ dùng `commitAllowingStateLoss()` cho các thao tác phụ không ảnh hưởng dữ liệu người dùng (như đóng dialog loading).

**Q3: Quản lý 5 tab phức tạp trong `BottomNavigationView` như thế nào?**

Có hai hướng:
1. **`show()` / `hide()`:** Chuyển tab tức thì, giữ nguyên scroll và input, nhưng tốn RAM vì cây View cả 5 tab nằm sẵn trong bộ nhớ; phải override `onHiddenChanged()` để dừng video, camera, animation khi tab bị ẩn.
2. **Multiple Back Stacks (Jetpack Navigation 2.4+):** Khi rời tab, View bị hủy để trả RAM nhưng Back Stack và saved state của tab được lưu lại và khôi phục khi quay về. Thường là lựa chọn gọn và tiết kiệm RAM hơn.

**Q4: Hiện tượng Fragment Overlapping (vẽ đè nhau khi xoay màn hình) do đâu?**

Khi xoay màn hình, `FragmentManager` tự động phục hồi các Fragment từ `savedInstanceState`. Nếu trong `Activity.onCreate()` bạn gọi `add()`/`replace()` mà không kiểm tra `if (savedInstanceState == null)`, hệ thống sẽ tạo thêm một bản mới chồng lên bản đã khôi phục. Cách sửa: luôn bọc transaction khởi tạo ban đầu trong `if (savedInstanceState == null)`.

**Q5: Tại sao `setRetainInstance(true)` bị deprecated?**

Nó giữ lại Fragment instance qua xoay màn hình, làm mờ ranh giới giữa UI Controller và nơi giữ dữ liệu, không chống được Process Death, và rất dễ leak Activity/View cũ. Thay bằng `ViewModel` (qua rotation) + `SavedStateHandle` (qua Process Death).

**Q6: `onBackPressed()` bị deprecated từ Android 13 (API 33). Dùng `OnBackPressedCallback` thế nào để hỗ trợ Predictive Back (Android 14+)?**

`onBackPressed()` chặn phím Back đột ngột nên OS không thể biết trước app có xử lý Back hay không để chạy animation xem trước (*Predictive Back Gesture*). Khi dùng `OnBackPressedDispatcher`, **không nên để `isEnabled = true` mọi lúc** rồi mới kiểm tra `if (hasUnsavedChanges)` bên trong `handleOnBackPressed()`. Thay vào đó, hãy cập nhật `callback.isEnabled = hasUnsavedChanges` ngay mỗi khi dữ liệu form đổi để lúc không cần chặn Back, OS tự chạy Predictive Back animation (và có thể override `handleOnBackProgressed()` nếu muốn vẽ animation vuốt tùy biến):

```kotlin
private val backCallback = object : OnBackPressedCallback(false) {
    override fun handleOnBackPressed() {
        showConfirmDiscardDialog()
    }
}

override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
    requireActivity().onBackPressedDispatcher.addCallback(viewLifecycleOwner, backCallback)
    viewLifecycleOwner.lifecycleScope.launch {
        viewLifecycleOwner.repeatOnLifecycle(Lifecycle.State.STARTED) {
            viewModel.hasUnsavedChanges.collect { hasChanges ->
                backCallback.isEnabled = hasChanges
            }
        }
    }
}
```

**Q7: Giả lập Process Death đúng cách như thế nào?**

Không bấm nút Stop trong Android Studio (tương đương Force Stop, xóa sạch saved state). Quy trình chuẩn: mở app và nhập dữ liệu -> nhấn **Home** đưa app về background (để OS gọi `onSaveInstanceState`) -> chạy `adb shell am kill <package_name>` -> mở lại app từ **Recent Apps**.

**Q8: Trong Single-Activity Multi-Module, làm sao Fragment ở `:feature:auth` mở Fragment ở `:feature:dashboard` mà không phụ thuộc chéo?**

Hai cách phổ biến: dùng **Deep Link URI** của Jetpack Navigation (`findNavController().navigate("app://dashboard/home".toUri())`) hoặc **Router / Mediator interface** đặt trong `:core:navigation`, để module `:app` implement và cấp qua Hilt/Dagger.

Tham khảo: [Fragments guide](https://developer.android.com/guide/fragments), [Predictive back gesture](https://developer.android.com/guide/navigation/custom-back/predictive-back-gesture).

## Đọc sâu và thực hành

- [State recovery và ma trận kiểm chứng](./state-recovery.md)
- [Context, ownership và memory leak](./context-memory.md)
- [Flow theo lifecycle và quản lý coroutine](../foundation/kotlin/flow-lifecycle.md)

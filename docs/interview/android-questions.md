---
sidebar_position: 1
title: Câu hỏi phỏng vấn Android
---

# Câu hỏi phỏng vấn Android: từ nền tảng đến Senior

Bộ 36 câu hỏi phỏng vấn thực chiến chia theo 8 nhóm trọng tâm của Android. Khi trả lời phỏng vấn, nên đi theo khung **cơ chế -> bẫy hay dính -> cách xử lý -> cách kiểm chứng** thay vì học thuộc định nghĩa.

[Tra cứu bài đọc theo câu hỏi](./reading-guide.md) · [Học theo lộ trình Senior](./senior-android.md) · [Banking & Fintech](./banking-fintech.md) · [System design](./system-design.md) · [Luyện quiz](/quiz)

## 1. Context, Memory và Leak {#context-memory}

**Q1: `Application Context` khác `Activity Context` ở đâu? Khi nào dùng sai sẽ gây crash hoặc leak?**

`Activity Context` mang theo theme, configuration và window token của màn hình đó; `Application Context` sống theo cả process và không có UI theme. Dùng `Application Context` để inflate View hoặc mở Dialog sẽ sai theme hoặc crash `BadTokenException`. Ngược lại, đưa `Activity Context` vào một Singleton/Database sống theo process sẽ giữ chặt cả Activity cũ và cây View trong Heap sau khi xoay màn hình hay đóng màn hình.

**Q2: Sau khi mở rồi đóng màn hình camera 20 lần, RAM cứ tăng dần. Bạn điều tra thế nào?**

Trước tiên tách 3 khả năng: **memory leak** (Activity/View cũ tăng tuyến tính theo số lần mở), **cache có chủ đích** (heap tăng tới trần rồi đi ngang), và **allocation churn** (tạo nhiều object ngắn hạn khiến GC chạy liên tục). Quy trình: tái hiện đúng kịch bản 20 lần -> chờ animation kết thúc -> dùng LeakCanary hoặc chụp Heap Dump trong Android Profiler -> tìm các instance Activity đã `onDestroy()` còn nằm trong heap -> lần chuỗi reference tới GC root -> sửa đúng chỗ đăng ký/giữ callback -> chạy lại kịch bản để chứng minh số instance cũ về 0. Không coi `System.gc()` hay bật `largeHeap="true"` là cách sửa leak.

**Q3: Đã đổi tham số truyền vào Singleton từ `Activity Context` sang `Application Context`, vì sao Activity vẫn bị leak?**

Vì `Context` chỉ là một đường reference. Nếu Activity truyền một lambda/listener (như `statusSource.addListener { binding.tvStatus.text = it }`) vào Singleton mà không gỡ khi đóng màn hình, chính closure đó capture `binding` hoặc `this@Activity`, tạo đường reference mạnh giữ toàn bộ cây View và Activity. Cần gỡ đúng listener theo vòng đời owner (ví dụ bọc bằng `callbackFlow` + `awaitClose` và collect theo `repeatOnLifecycle`).

**Q4: Bọc listener bằng `WeakReference` có phải cách chuẩn để sửa memory leak không?**

Không. `WeakReference` không giải quyết vấn đề vòng đời sở hữu (ownership): nếu không có ai khác giữ strong reference tới listener (đặc biệt là anonymous object/lambda), GC có thể dọn sạch listener ngay lúc màn hình vẫn đang mở và cần nhận sự kiện, gây bug mất callback khó tái hiện. Cách đúng là có cơ chế `register`/`unregister` rõ ràng gắn với `LifecycleOwner`.

Đọc sâu: [Context, ownership và memory leak](../android-core/context-memory.md), [quy trình điều tra heap](../android-core/context-memory.md#diagnose), [Memory management](../performance/memory.md).

## 2. Lifecycle, Activity/Fragment và State Recovery {#state-recovery}

**Q5: Xoay màn hình, hệ thống kill process (Process Death) và Force Stop khác nhau thế nào? Lưu state ở đâu?**

| Tình huống | `ViewModel` | `SavedStateHandle` / `onSaveInstanceState` | Room / DataStore / Backend |
| --- | --- | --- | --- |
| Configuration Change (xoay màn hình, đổi Dark Mode) | Còn sống | Có | Có |
| System Process Death (LMK kill khi ở nền) | Mất sạch | Phục hồi khi mở lại task từ Recents | Có |
| User bấm Back (`finish()`) / Vuốt tắt Recent / Force Stop | Mất sạch | Mất sạch | Có |

Lưu ý quan trọng: `ViewModel` sau Process Death là **instance mới hoàn toàn**, chỉ lấy lại ID/query nhỏ từ `SavedStateHandle` rồi gọi Repository nạp lại dữ liệu (không lưu list lớn hay Bitmap vào `Bundle` vì giới hạn Binder ~1MB cả process).

**Q6: Trong `Fragment.onViewCreated()`, dùng nhầm `this` thay vì `viewLifecycleOwner` để observe `LiveData`/`Flow` gây hậu quả gì?**

Fragment có 2 vòng đời tách biệt: instance (`onAttach` -> `onDetach`) và View (`onCreateView` -> `onDestroyView`). Khi Fragment bị `replace()` kèm `addToBackStack()`, View bị hủy nhưng instance vẫn sống. Lúc user bấm Back quay lại, `onViewCreated()` chạy lại và đăng ký thêm 1 observer mới trong khi observer cũ gắn với `this` vẫn còn sống. Kết quả là mỗi lần dữ liệu đổi, callback UI chạy lặp 2-3 lần (bắn toast/analytics trùng hoặc crash khi chạm vào View cũ).

**Q7: Nguyên nhân gốc của `IllegalStateException: Can not perform this action after onSaveInstanceState`? Tại sao `commitNow()` không đi được với `addToBackStack()`?**

- Khi Activity vào nền, hệ thống gọi `onSaveInstanceState()` (từ Android 9+ chạy sau `onStop()`) để chụp snapshot Back Stack vào `Bundle`. Nếu một `FragmentTransaction.commit()` chạy sau thời điểm đó (thường do callback API về trễ), thay đổi này sẽ không được lưu vào snapshot và biến mất nếu process bị kill, nên Android chủ động ném lỗi. Cách sửa đúng là thu thập kết quả theo `repeatOnLifecycle(STARTED)` hoặc dựng UI từ State, chỉ dùng `commitAllowingStateLoss()` cho thao tác phụ như đóng loading dialog.
- `commit()` xếp hàng đợi bất đồng bộ trên Main Thread, còn `commitNow()` chạy đồng bộ ngay lập tức. Nếu cho `commitNow()` chèn vào Back Stack chung trong khi các `commit()` trước còn đang nằm trong hàng đợi, thứ tự LIFO của Back Stack sẽ bị đảo lộn nên framework cấm kết hợp hai lệnh này (muốn chạy ngay có Back Stack thì gọi `commit()` kèm `executePendingTransactions()`).

**Q8: Tại sao `onBackPressed()` bị deprecated từ Android 13 và viết `OnBackPressedCallback` thế nào để hỗ trợ Predictive Back (Android 14+)?**

`onBackPressed()` chỉ phản hồi sau khi user đã bấm xong, khiến OS không biết trước màn hình nào chặn phím Back để chạy animation xem trước (*Predictive Back Gesture*). Khi dùng `OnBackPressedDispatcher`, **không để `isEnabled = true` mọi lúc** rồi mới `if (hasUnsavedChanges)` bên trong `handleOnBackPressed()`. Hãy đồng bộ `backCallback.isEnabled = hasUnsavedChanges` ngay khi state thay đổi để lúc không cần chặn Back, OS tự chạy animation xem trước mượt mà.

**Q9: `singleTask` khác `singleTop` thế nào? Bẫy nào hay gặp với `onNewIntent()` và `FLAG_ACTIVITY_CLEAR_TOP`?**

- `singleTop` chỉ tái sử dụng Activity nếu nó đang nằm ngay **đỉnh** Back Stack; nằm ở giữa stack vẫn tạo mới. `singleTask` tìm instance trong toàn bộ Task, nếu đã có sẽ **hủy mọi Activity nằm phía trên** rồi tái sử dụng nó.
- **Bẫy 1 (`onNewIntent`):** Khi Activity được tái sử dụng, `onNewIntent(intent)` chạy nhưng `this.intent` vẫn giữ Intent cũ trừ khi bạn gọi `setIntent(intent)`.
- **Bẫy 2 (`FLAG_ACTIVITY_CLEAR_TOP`):** Dùng `FLAG_ACTIVITY_CLEAR_TOP` một mình trên Activity `standard` sẽ phá hủy luôn Activity đích rồi tạo mới (`onCreate()`), không gọi `onNewIntent()`. Muốn tái sử dụng phải ghép thêm `FLAG_ACTIVITY_SINGLE_TOP`.

Đọc sâu: [Activity & Fragment](../android-core/activity-fragment.md), [Android Lifecycle](../android-core/lifecycle.md), [Launch Mode](../android-core/launch_mode.md), [State recovery](../android-core/state-recovery.md).

## 3. Coroutines, Flow và Background Work {#background-work}

**Q10: Chọn Coroutines, Foreground Service hay WorkManager cho một tác vụ nền?**

| Nhu cầu | Lựa chọn | Lưu ý thực tế |
| --- | --- | --- |
| Tải dữ liệu cho màn hình đang mở | Coroutines theo `viewModelScope` / `lifecycleScope` | Hủy khi rời màn hình; chết cùng process |
| Upload/đồng bộ cần chạy tiếp sau khi đóng app hoặc restart máy | **WorkManager** + dữ liệu đã persist | Không hứa chạy ngay lập tức; chịu Doze, quota và cần idempotency key |
| Phát nhạc tắt màn hình, ghi âm, GPS tracking người dùng đang nhận biết | **Foreground Service** (hoặc Media3) | Android 12+ chặn start từ nền; Android 14+ bắt buộc `foregroundServiceType`, quyền tương ứng và có timeout (`onTimeout()`) |

Service mặc định chạy trên **Main Thread** (không tự tạo worker thread) nên vẫn dính ANR nếu chạy việc nặng trực tiếp trong `onStartCommand()`.

**Q11: `suspend` có tự chuyển thread không? Gọi `launch` mặc định (`CoroutineStart.DEFAULT`) có luôn chạy sau dòng code bên dưới không?**

- `suspend` chỉ đánh dấu hàm có thể tạm ngưng (biên dịch theo CPS + State Machine), **không tự chuyển thread**. Repository phải tự đảm bảo *main-safety* bằng `withContext(Dispatchers.IO)` cho blocking I/O (nhưng không cần bọc máy móc quanh Retrofit/Room `suspend` vốn đã main-safe).
- Với `CoroutineStart.DEFAULT`, thứ tự chạy phụ thuộc Dispatcher: nếu đang ở Main Thread và dùng `Dispatchers.Main.immediate`, block `launch` có thể chạy **ngay lập tức** trước dòng kế tiếp. Không nên giả định cứng mọi `launch` đều chạy sau.

**Q12: Tại sao viết `viewModelScope.launch(SupervisorJob()) { ... }` là sai nghiêm trọng? `supervisorScope` khác `coroutineScope` thế nào?**

Truyền `SupervisorJob()` trực tiếp vào `launch(...)` tạo ra một Job mới **không có parent**, làm đứt cây structured concurrency: khi `viewModelScope` bị hủy lúc thoát màn hình, coroutine đó vẫn tiếp tục chạy ngầm gây leak! Muốn các nhánh con thất bại độc lập mà vẫn nằm trong vòng đời `viewModelScope`, phải bọc bằng **`supervisorScope { ... }`**.

Điểm cần nhớ với `supervisorScope`: nó chỉ ngăn lỗi của child A hủy child B, **không tự bắt exception khi gọi `deferred.await()`**. Nếu exception thoát khỏi chính thân `supervisorScope`, toàn bộ scope vẫn fail và hủy mọi child khác.

**Q13: Tại sao `catch (e: Exception)` hoặc `runCatching` trong Coroutine rất dễ tạo bug? Và sao `launchWhenStarted` bị deprecated?**

- Cancellation trong Coroutines hoạt động bằng cách ném `CancellationException`. Bắt `Exception` chung chung (hoặc dùng `runCatching`) mà không ném lại `CancellationException` sẽ nuốt tín hiệu hủy, làm coroutine tiếp tục chạy hoặc hiện nhầm thông báo lỗi mạng khi user đã rời màn hình.
- `launchWhenStarted` khi màn hình vào nền (`STOPPED`) chỉ **suspend** chứ không **cancel** coroutine, khiến producer của Hot Flow vẫn tiếp tục phát dữ liệu tốn CPU/pin. **`repeatOnLifecycle(Lifecycle.State.STARTED)`** hủy hẳn block collect khi xuống dưới `STARTED` và khởi tạo lại khi quay về.

**Q14: `StateFlow` khác `SharedFlow` thế nào? Tại sao tăng `extraBufferCapacity` trên `SharedFlow(replay = 0)` vẫn làm mất event khi UI ở background?**

`StateFlow` là dạng chuyên biệt của `SharedFlow`: luôn có `initialValue`, `replay = 1`, có `distinctUntilChanged` (so `equals()`) và backpressure conflation (collector chậm bỏ giá trị trung gian), đọc đồng bộ qua `.value` và cập nhật an toàn đa luồng bằng `.update { ... }`. `SharedFlow` không cần giá trị đầu, tự cấu hình `replay` và `extraBufferCapacity`.

Khi UI `STOPPED`, `repeatOnLifecycle` hủy collector nên số subscriber bằng 0. **`extraBufferCapacity` chỉ đệm cho subscriber đang đăng ký nhưng xử lý chậm**, không lưu hộ subscriber chưa tồn tại; vì `replay = 0`, event phát ra lúc đó bị vứt bỏ hoàn toàn.

Đọc sâu: [Coroutines](../foundation/kotlin/coroutines.md), [Structured concurrency](../foundation/kotlin/structured-concurrency.md), [Flows](../foundation/kotlin/flows.md), [Flow theo lifecycle](../foundation/kotlin/flow-lifecycle.md), [Background work](../android-core/background-work.md).

## 4. Kiến trúc, UDF và Modularization {#architecture}

**Q15: Trong UDF (MVVM/Compose), kết quả thanh toán trả về đúng lúc UI đang `STOPPED` thì thiết kế thế nào để không bị mất cũng không bị điều hướng lặp 2 lần?**

Không đẩy kết quả nghiệp vụ quan trọng qua `SharedFlow(replay = 0)` (mất event) hay `Channel` (vẫn có thể mất nếu consumer bị cancel giữa lúc nhận hoặc chết process). Thay vào đó:
1. Lưu kết quả giao dịch (gắn với `orderId` / `requestId`) trong persistent storage hoặc Repository làm nguồn tin cậy.
2. Biểu diễn nó trong **`UiState`** (ví dụ `CheckoutState.Confirmed(orderId)` hoặc danh sách `userMessages` có `id` duy nhất).
3. Khi UI quay lại `STARTED`, UI đọc state để điều hướng/hiển thị rồi gọi `onEventConsumed(id)` xóa **đúng ID đó** (không gọi `clearAll()` kẻo xóa nhầm thông báo mới vừa tới).

**Q16: Khi user gõ search nhanh ("A" rồi "B"), Response A về chậm hơn Response B và ghi đè màn hình. Xử lý thế nào?**

Nếu dùng Flow pipeline, kết hợp `debounce()` + `flatMapLatest()` để hủy request cũ khi query mới tới. Tuy nhiên nếu gọi hàm `suspend` rời hoặc API không kịp hủy trước khi trả dữ liệu, cần thêm **`version` tăng dần** trong state và cập nhật bằng `_state.updateAndGet { reduce(it, Submitted) }` để chụp atomic đúng cặp `(query, version)`. Khi response về, reducer chỉ nhận `Loaded(version, items)` nếu `action.version == state.version`, bỏ qua mọi response cũ.

**Q17: Trong Clean Architecture, DIP hoạt động thế nào, khi nào cần tạo `UseCase`, và Mapper nên đặt ở tầng nào?**

- **DIP (Dependency Inversion Principle):** Tầng `:domain` (business policy ổn định) định nghĩa interface Repository (`Orders`); tầng `:data` phụ thuộc ngược vào `:domain` để implement bằng Room/Retrofit. Nhờ vậy `:domain` hoàn toàn sạch, không import thư viện Android hay DTO mạng.
- **UseCase:** Chỉ nên tạo khi đóng gói business rule dùng lại ở nhiều màn hình hoặc điều phối nhiều Repository (ví dụ đặt hàng: kiểm tra tồn kho + tạo `requestId` + ghi outbox). Một `GetUserUseCase` chỉ chuyển tiếp đúng 1 dòng `repo.getUser()` trong màn CRUD đơn giản thường chỉ làm tăng boilerplate.
- **Vị trí Mapper:** `:data` map giữa DTO/Entity và Domain model; `:feature` map từ Domain model sang UI State.

**Q18: Chia module theo Feature (`:feature:*`) khác chia theo Layer thuần (`:data`, `:domain`, `:presentation`) thế nào? Tránh Circular Dependency giữa hai feature ra sao?**

Chia thuần theo Layer tạo nút cổ chai khi app lớn: sửa 1 màn hình trong `:presentation` kéo theo compile lại cả tầng UI, mọi team đụng chung 1 module. Chia theo **Feature kết hợp tách `:api` / `:impl`** (ví dụ `:feature:orders:api` chỉ chứa interface/model nhỏ, `:feature:orders:impl` chứa cài đặt) giúp Gradle build song song và sửa code trong `:impl` không gây ABI ripple sang feature khác.

Để `:feature:auth` mở màn hình của `:feature:dashboard` mà không phụ thuộc vòng: dùng **Deep Link URI** của Navigation hoặc định nghĩa interface Router trong `:core:navigation` rồi để `:app` (composition root) nối implementation qua DI. Trong Gradle, dùng `implementation` mặc định để giấu dependency khỏi compile classpath của consumer; chỉ dùng `api` khi public signature của module thực sự expose kiểu dữ liệu từ thư viện đó.

Đọc sâu: [UDF và event delivery](../architecture/ui-state-events.md), [MVVM vs MVI](../architecture/mvvm-vs-mvi.md), [Clean Architecture](../architecture/clean-architecture.md), [Modularization](../architecture/modularization.md).

## 5. Custom View, View System và Jetpack Compose {#custom-view}

**Q19: Phân biệt `onMeasure`, `onLayout`, `onSizeChanged`, `onDraw` và khi nào gọi `invalidate()` vs `requestLayout()`?**

- `onMeasure()`: tính kích thước mong muốn dựa trên `MeasureSpec` (`EXACTLY`, `AT_MOST`, `UNSPECIFIED`), padding và minimum size rồi gọi `setMeasuredDimension()`.
- `onSizeChanged()`: chạy khi kích thước thay đổi, là nơi khởi tạo lại `Path`, `Shader`, tọa độ hình học phụ thuộc width/height.
- `onDraw()`: vẽ lên `Canvas` bằng `Paint` đã tạo sẵn; **không cấp phát object (`Paint()`, `RectF()`, `Bitmap`) hay chạy I/O ở đây** vì chạy tới 60-120 lần/giây.
- `invalidate()`: chỉ vẽ lại (`onDraw()`) khi màu sắc/nội dung đổi nhưng kích thước không đổi. `requestLayout()`: đo và sắp xếp lại toàn bộ nhánh cây (`onMeasure` -> `onLayout` -> `onDraw`) khi kích thước hoặc vị trí thay đổi, tốn kém hơn nhiều.

**Q20: `ViewRootImpl` được tạo khi nào (có phải trong `setContentView()` không) và quá trình render tới màn hình đi qua đâu?**

`setContentView()` chỉ khởi tạo `DecorView` (nếu chưa có) và inflate layout XML gắn vào `android.R.id.content` của `PhoneWindow`. `ViewRootImpl` thực sự được tạo và gắn với `DecorView` khi Activity vào bước resume (`ActivityThread.handleResumeActivity()` gọi `WindowManager.addView()`). Từ đó `ViewRootImpl` điều phối `Measure` -> `Layout` -> `Draw`, ghi frame vào Surface buffer và gửi qua Binder IPC tới **`SurfaceFlinger`** tổng hợp ra màn hình.

**Q21: Trong Jetpack Compose, phân biệt `LaunchedEffect(key)`, `rememberUpdatedState` và `derivedStateOf`?**

- **`LaunchedEffect(key)`:** Chạy coroutine gắn với vòng đời Composition; mỗi khi `key` đổi, coroutine cũ bị **cancel** và chạy lại từ đầu. Truyền `Unit` nghĩa là chỉ chạy 1 lần khi Composable vào Composition.
- **`rememberUpdatedState(lambda)`:** Khi có một effect dài hạn (như `LaunchedEffect(Unit)` chờ timeout) nhưng cần gọi bản callback/state mới nhất mà **không muốn restart lại effect** khi callback thay đổi.
- **`derivedStateOf { ... }`:** Dùng khi đầu vào đổi liên tục (như `listState.firstVisibleItemIndex` lúc cuộn) nhưng kết quả UI chỉ đổi ít lần (ví dụ `showScrollToTopButton = firstVisibleItemIndex > 0`), giúp giảm số lần recompose thừa.

**Q22: Tại sao truyền `List<Item>` trong Compose thường bị coi là unstable, và Strong Skipping Mode thay đổi điều gì?**

`kotlin.collections.List` là interface read-only, bên dưới vẫn có thể là `MutableList` thay đổi ngầm nên Compose compiler mặc định coi là **unstable** (trừ khi dùng `kotlinx.collections.immutable` hoặc cấu hình stability file). Từ **Kotlin 2.0.20** trở đi, **Strong Skipping Mode** được bật mặc định: Composable có tham số unstable **vẫn có thể skip recomposition** (tham số stable so bằng `equals()`, còn tham số unstable so bằng instance identity `===`). Tuy nhiên tuyệt đối không gắn `@Immutable` lên class chứa `MutableList` bị sửa tại chỗ, vì Compose sẽ không phát hiện ra thay đổi và không vẽ lại UI.

**Q23: Làm sao để Custom View hoặc Compose hỗ trợ TalkBack (Accessibility) tốt?**

Gắn `contentDescription` / `semantics` rõ vai trò (button, heading, state mô tả), đánh dấu icon trang trí thuần là không quan trọng với accessibility (`importantForAccessibility = NO` hoặc `contentDescription = null`), đảm bảo vùng chạm tối thiểu `48dp x 48dp`, kiểm tra thứ tự focus và thử bật phóng to cỡ chữ (Font Scale 200%). Với Custom View có nhiều vùng chạm bên trong (như biểu đồ), triển khai `ExploreByTouchHelper` để tạo virtual accessibility hierarchy.

Đọc sâu: [Custom View](../ui/custom-view.md), [Jetpack Compose](../ui/jetpack-compose.md).

## 6. Components, IPC và File Sharing {#components-ipc}

**Q24: `BroadcastReceiver` đăng ký động (`registerReceiver`) khác khai báo trong Manifest thế nào?**

- **Dynamic (`Context.registerReceiver`):** Sống theo vòng đời component đăng ký (Activity/Service), bắt buộc `unregisterReceiver()` khi dừng để tránh leak, và từ **Android 14 (API 34+)** bắt buộc truyền `RECEIVER_NOT_EXPORTED` (nội bộ) hoặc `RECEIVER_EXPORTED` (nhận từ ngoài).
- **Static (khai báo `<receiver>` trong Manifest):** Nhận được broadcast kể cả khi app chưa chạy, nhưng từ **Android 8.0 (API 26+)** Android chặn hầu hết implicit broadcast trong Manifest để tiết kiệm pin (chỉ giữ vài ngoại lệ như `BOOT_COMPLETED`, `LOCALE_CHANGED`).

**Q25: `ContentProvider` và `FileProvider` giải quyết vấn đề gì? Tại sao bỏ `Uri.fromFile()` từ Android 7.0+?**

`ContentProvider` cung cấp giao diện chuẩn (`ContentResolver`, URI, phân quyền chi tiết) để chia sẻ dữ liệu có cấu trúc giữa các ứng dụng. Từ **Android 7.0 (API 24+)**, Android bật `StrictMode` chặn truyền `file://` URI sang app khác (`Uri.fromFile()` ném `FileUriExposedException`) vì làm lộ đường dẫn vật lý và không thu hồi được quyền. Thay vào đó dùng **`FileProvider`** cấp `content://` URI tạm thời kèm `FLAG_GRANT_READ_URI_PERMISSION`.

**Q26: Android dùng cơ chế nào để giao tiếp liên tiến trình (IPC)? So sánh Binder, AIDL và Messenger.**

Nền tảng IPC cốt lõi của Android là **Binder**: chỉ copy dữ liệu **1 lần** thông qua vùng nhớ ánh xạ `mmap` trong kernel (nhanh hơn socket/pipe vốn copy 2 lần), nhưng bộ đệm Binder transaction giới hạn khoảng **1MB dùng chung cho toàn process** (vượt quá ném `TransactionTooLargeException`). Trên nền Binder có:
- **`Messenger`:** Dựa trên `Handler`, xếp hàng các message xử lý **tuần tự đơn luồng**, dễ viết khi không cần đa luồng.
- **`AIDL`:** Hỗ trợ nhiều client gọi **song song đa luồng** qua Binder thread pool (Service phải tự đảm bảo thread-safety).
- **`Intent` / `Broadcast` / `ContentProvider`:** Các lớp trừu tượng cấp cao cũng chạy trên Binder.

**Q27: `PendingIntent` có những thay đổi và bẫy nào trên Android 12 - 14+?**

- **Android 12 (API 31+):** Bắt buộc truyền `FLAG_IMMUTABLE` hoặc `FLAG_MUTABLE`, thiếu sẽ crash `IllegalArgumentException`. Mặc định dùng `FLAG_IMMUTABLE`; chỉ dùng `FLAG_MUTABLE` khi OS cần điền dữ liệu (như Inline Reply).
- **Android 14 (API 34+):** Cấm tạo `PendingIntent` vừa implicit vừa `FLAG_MUTABLE` (chặn app độc hại sửa đích Intent).
- **Bẫy `requestCode`:** Android không so sánh `extras` khi đối chiếu hai `PendingIntent`. Gửi 2 notification khác `orderId` nhưng cùng `requestCode = 0` sẽ bị ghi đè hoặc mở nhầm extra cũ; cần truyền `requestCode` riêng hoặc chọn đúng `FLAG_UPDATE_CURRENT` / `FLAG_CANCEL_CURRENT`.

Đọc sâu: [Intents và PendingIntent](../android-core/intents.md), [Service](../android-core/service.md), [Permissions và components](../security/permissions-components.md).

## 7. Data, Room, Paging và Networking {#data-network}

**Q28: Trong Room, tại sao `@Insert(OnConflictStrategy.REPLACE)` nguy hiểm khi có Foreign Key `CASCADE`, và tại sao `Flow` theo ID vẫn re-emit khi dòng khác đổi?**

- `OnConflictStrategy.REPLACE` trong SQLite thực hiện **`DELETE` bản ghi cũ rồi `INSERT` bản ghi mới**, nên sẽ kích hoạt `ForeignKey.CASCADE` xóa sạch toàn bộ dữ liệu liên quan ở bảng con (và làm mất các cột cục bộ không truyền vào). Từ **Room 2.5+**, dùng **`@Upsert`** (`INSERT ... ON CONFLICT DO UPDATE`) để cập nhật tại chỗ an toàn.
- `InvalidationTracker` của Room theo dõi thay đổi ở **cấp độ bảng**, không phải cấp độ từng dòng. Khi dòng `id = 2` đổi, query `observeById(1)` vẫn chạy lại và phát lại cùng object `id = 1`, nên cần gắn `.distinctUntilChanged()` ở Repository.

**Q29: Xử lý 401 Unauthorized khi 5 request đồng thời cùng hết hạn token trong OkHttp `Authenticator` như thế nào?**

1. Không gọi refresh token song song 5 lần: đồng bộ hóa quá trình refresh và **kiểm tra xem token của request vừa bị 401 có khác token hiện tại trong storage chưa**. Nếu một request trước đã kịp refresh xong, request sau chỉ việc gắn token mới rồi gửi lại mà không refresh lần nữa.
2. Giới hạn số lần retry (ví dụ tối đa 1-2 lần qua header hoặc đếm `priorResponse`) để tránh vòng lặp vô hạn nếu server vẫn trả 401.
3. Cô lập client gọi API refresh để không đi ngược lại vào chính `Authenticator`.
4. Kiểm tra **account/session ID** trước khi lưu token mới: nếu người dùng vừa logout hoặc đổi tài khoản giữa lúc chờ refresh, tuyệt đối không lưu đè token cũ vào phiên mới.
5. Phân biệt refresh bị từ chối vĩnh viễn (401/403 -> logout) với lỗi mạng tạm thời (`IOException` -> không xóa dữ liệu user).

**Q30: Trong hệ thống Offline-first (Outbox Pattern), tại sao `Room.withTransaction` + `WorkManager.enqueueUniqueWork` vẫn chưa đủ để đảm bảo không mất hoặc trùng đơn hàng?**

Vì còn **2 khoảng hở giữa các commit riêng biệt**:
- **Khoảng hở 1 (sau Room commit, trước `enqueueUniqueWork`):** App có thể bị kill ngay giữa 2 lệnh này. Nếu chỉ trông chờ vào lần enqueue từ UI, bản ghi outbox sẽ nằm chết trong DB mãi mãi -> cần cơ chế **scan/reconcile** các bản ghi `PENDING` khi app khởi động lại hoặc có mạng trở lại.
- **Khoảng hở 2 (sau server commit, trước khi client nhận response):** Client thấy timeout và Worker retry. `enqueueUniqueWork(KEEP)` chỉ quản lý lịch ở client chứ không ngăn tạo trùng ở server -> bắt buộc gửi kèm **`idempotencyKey` (`clientRequestId`) ổn định** tạo ngay từ bước lưu local để server deduplicate.

**Q31: Trong Paging 3, `RemoteMediator` khác `PagingSource` ở đâu, và bẫy `initialLoadSize` hay gặp là gì?**

`PagingSource` chỉ tải trang từ 1 nguồn duy nhất (mạng hoặc Room). `RemoteMediator` điều phối mô hình offline-first: kéo trang mới từ mạng rồi ghi cả `items` và bảng `RemoteKeys` vào Room trong cùng một `withTransaction`, còn UI chỉ quan sát `PagingSource` của Room.

Bẫy hay gặp: `PagingConfig` đặt mặc định **`initialLoadSize = 3 * pageSize`** (ví dụ `pageSize = 20` nhưng lần tải đầu `params.loadSize = 60`). Nếu API phân trang theo số trang cố định (`page = 1, 2, 3`) nhưng backend lại trả về 60 item ở trang 1, trang 2 sẽ bị trùng dữ liệu. Giải pháp là set rõ `initialLoadSize = pageSize` hoặc dùng cursor/offset khớp với `params.loadSize`.

Đọc sâu: [Room Database](../data/room.md), [Paging 3](../data/paging.md), [Networking và authentication](../data/retrofit.md), [Offline-first](../data/offline-first.md).

## 8. ANR, Performance, Security và FCM {#anr-fcm}

**Q32: ANR xảy ra ở những ngưỡng nào? Ngoài disk/network I/O trên Main Thread còn nguyên nhân nào khó thấy hơn?**

Các ngưỡng phổ biến: **5 giây** không phản hồi input (chạm/phím), **10 giây** cho foreground `BroadcastReceiver`, **20 giây** khi khởi chạy `Service`. Ngoài việc chạy I/O trên Main Thread, 3 nguyên nhân hay gặp ở app lớn là:
- **Lock contention / Deadlock:** Main Thread chờ một `synchronized` lock đang bị worker thread giữ lâu trong lúc làm I/O.
- **Binder IPC đồng bộ bị nghẽn:** Gọi các system service nặng (`PackageManager`, `SharedPreferences`, `ConnectivityManager`) liên tục trên Main Thread lúc máy đang tải cao.
- **`SharedPreferences.apply()`:** Ghi bất đồng bộ nhưng Android ép flush toàn bộ `QueuedWork` trên Main Thread tại `onStop()`/`onPause()` của Activity, gây ANR khi chuyển màn hình (lý do nên chuyển sang DataStore).

Cách debug: đọc ANR stack trace trên Play Console hoặc `adb bugreport` (`traces.txt`) để xác định Main Thread đang kẹt ở hàm nào và chờ lock của thread nào; đo local bằng **Perfetto / System Trace** và bật `StrictMode` ở bản debug.

**Q33: Phân biệt Cold, Warm, Hot Startup và cách tối ưu Cold Startup có bằng chứng?**

- **Cold start:** Chưa có process -> OS phải fork tiến trình mới từ Zygote, tạo `Application`, tạo `Activity`, inflate layout và vẽ frame đầu tiên (TTID - Time To Initial Display). Tốn kém nhất.
- **Warm start:** Process đã tồn tại, chỉ tạo lại `Activity` (ví dụ sau khi user bấm Back thoát app rồi mở lại).
- **Hot start:** Process và `Activity` đều còn trong RAM, chỉ đưa lên foreground.

Tối ưu Cold Startup đúng cách: đo bằng **Macrobenchmark** trên thiết bị thật ở bản release/profileable (không đo trên debug build), dùng Perfetto xem hàm nào chiếm thời gian trong `Application.onCreate()`, hoãn khởi tạo SDK nặng (Analytics, Crashlytics, Ads, DI nặng) sang sau frame đầu hoặc lazy init, và dùng **Baseline Profiles** để ART biên dịch trước (AOT) các đường code startup quan trọng.

**Q34: Chuyển API key từ Kotlin sang `BuildConfig` hay C++ (NDK) có biến nó thành secret không? Lưu token trên Android hiện nay thế nào khi `EncryptedSharedPreferences` đã bị deprecated?**

Không. Mọi giá trị đóng gói trong APK (dù ở Kotlin, `BuildConfig`, resource hay thư viện `.so` C++) đều nằm trên máy người dùng và có thể bị trích xuất (R8/NDK chỉ tăng công sức dịch ngược). Secret thật sự của backend phải nằm trên server; client chỉ giữ credential ngắn hạn theo phiên.

Vì `androidx.security:security-crypto` (`EncryptedSharedPreferences`) đã bị Google deprecated từ bản 1.1.0, hướng hiện đại là kết hợp **Android Keystore + Google Tink** (ví dụ bọc qua custom `Serializer` của DataStore), đồng thời cấu hình **`android:dataExtractionRules`** trên Android 12+ để loại trừ file ciphertext cục bộ khỏi Auto Backup (do hardware-backed key trong Keystore không chuyển sang máy mới được).

**Q35: Lỗ hổng Intent Redirection là gì? Verified App Links khác Custom Scheme ở điểm nào?**

- **Intent Redirection:** Một component `exported="true"` nhận một `Intent` lồng trong extra rồi gọi thẳng `startActivity(nestedIntent)`. App độc hại có thể mượn quyền của app bạn để mở component `exported="false"` hoặc đọc `ContentProvider` nội bộ.
- **Custom Scheme (`myapp://...`)** có thể bị nhiều app đăng ký trùng để chặn link. **Verified App Links** (`https://`, `android:autoVerify="true"` kèm file `/.well-known/assetlinks.json` chứa package name + SHA-256 trên domain) giúp OS xác minh chủ sở hữu domain và mở thẳng app. Tuy nhiên link vẫn là dữ liệu từ ngoài vào nên luôn phải validate và kiểm tra authorization ở tầng dữ liệu.

**Q36: FCM `data payload` khác `notification payload` thế nào khi app ở background?**

- **`notification payload`:** Khi app ở foreground thì vào `onMessageReceived()`; khi app ở **background hoặc đã bị kill**, hệ thống tự hiển thị notification lên thanh trạng thái và **bỏ qua `onMessageReceived()`**.
- **`data payload`:** Luôn đi vào `onMessageReceived()` cả ở foreground lẫn background, cho phép app tự lọc theo account đang đăng nhập, dựng notification tùy biến hoặc kích hoạt đồng bộ nền (vẫn chịu giới hạn Doze và App Standby quota, nên không được coi FCM là kênh đồng bộ thay thế cho cơ chế pull/reconcile).

Đọc sâu: [Profiling và đo frame](../performance/profiling.md), [App Startup](../performance/startup.md), [Security model](../security/security-model.md), [Permissions và components](../security/permissions-components.md).

## Tự đánh giá câu trả lời

Một câu trả lời Senior tốt luôn nêu rõ giả định, chỉ ra ít nhất một trường hợp thất bại (failure case), giải thích đánh đổi của phương án đã chọn và cách kiểm chứng bằng test hoặc công cụ đo.

## Nguồn chính thức

- [Lưu UI state (Android Developers)](https://developer.android.com/topic/libraries/architecture/saving-states)
- [Chọn background work (Android Developers)](https://developer.android.com/develop/background-work)
- [UI events (Android Developers)](https://developer.android.com/topic/architecture/ui-layer/events)
- [Tạo custom View (Android Developers)](https://developer.android.com/develop/ui/views/layout/custom-views/custom-drawing)
- [Strong skipping (Jetpack Compose)](https://developer.android.com/develop/ui/compose/performance/stability/strongskipping)
- [Android security best practices](https://developer.android.com/privacy-and-security/security-best-practices)
- [CoroutineStart.DEFAULT (Kotlin)](https://kotlinlang.org/api/kotlinx.coroutines/kotlinx-coroutines-core/kotlinx.coroutines/-coroutine-start/-d-e-f-a-u-l-t/)

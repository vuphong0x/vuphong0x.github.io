---
title: Kotlin Flows
sidebar_position: 3
description: Nền tảng Kotlin Flow — Flow builders (flow, callbackFlow), các nhóm toán tử, Context Preservation (flowOn), xử lý lỗi, cancellation/backpressure và StateFlow vs SharedFlow.
---

# Kotlin Flows

**Flow** là API trong Kotlin Coroutines dùng để xử lý luồng dữ liệu bất đồng bộ (*asynchronous data stream*) theo mô hình tuần tự, hỗ trợ cancellation và structured concurrency.

Kiến thức trước: [Kotlin Coroutines](./coroutines.md). Đọc chuyên sâu về lifecycle, sharing và backpressure: [Flow, sharing và lifecycle](./flow-lifecycle.md), [UI state và event delivery](../../architecture/ui-state-events.md).

---

## 1. Flow Builders (Cách tạo Flow)

- **`flow { emit(...) }`:** Builder linh hoạt nhất, tạo một **Cold Flow**, cho phép gọi hàm `suspend` bên trong và mặc định tự kiểm tra cancellation ở mỗi lần `emit`.
- **`flowOf(...)` và `.asFlow()`:** Chuyển nhanh các giá trị cố định, `Collection`, `Sequence` hoặc `Range` thành Flow.
- **`callbackFlow { ... awaitClose { ... } }`:** Dùng để bọc các API dạng **callback/listener nhiều lần** (Location, NetworkCallback, Firebase listener...) thành Flow an toàn theo Coroutines. Bên trong dùng `trySend(...)` từ callback và **bắt buộc gọi `awaitClose { ... }`** ở cuối để hủy đăng ký listener khi Flow bị cancel (tránh memory leak).

```kotlin
fun observeNetworkStatus(connectivityManager: ConnectivityManager): Flow<Boolean> = callbackFlow {
    val callback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
            trySend(true)
        }
        override fun onLost(network: Network) {
            trySend(false)
        }
    }

    connectivityManager.registerDefaultNetworkCallback(callback)

    // Giữ Flow sống và đảm bảo dọn listener khi collector hủy
    awaitClose {
        connectivityManager.unregisterNetworkCallback(callback)
    }
}
```

Nguồn: [Asynchronous Flow — Kotlin Docs](https://kotlinlang.org/docs/flow.html), [callbackFlow và awaitClose](https://kotlinlang.org/api/kotlinx.coroutines/kotlinx-coroutines-core/kotlinx.coroutines.flow/callback-flow.html).

---

## 2. Các nhóm toán tử trong Flow

### 2.1. Toán tử trung gian (Intermediate Operators)

Biến đổi luồng dữ liệu **upstream** trước khi tới **downstream**. Đặc điểm cốt lõi là **Lazy** — chưa chạy bất kỳ logic nào cho tới khi có toán tử terminal (như `collect`).

- **`map`:** Biến đổi từng phần tử phát ra thành một giá trị khác.
- **`filter`:** Chỉ cho qua các phần tử thỏa điều kiện.
- **`onEach`:** Thực hiện side-effect (logging, lưu cache...) mà không thay đổi giá trị đi qua.
- **`transform`:** Linh hoạt hơn `map`/`filter`, có thể `emit` 0, 1 hoặc nhiều giá trị cho mỗi phần tử đầu vào.
- **`debounce`:** Chỉ phát giá trị mới nhất nếu sau khoảng thời gian chỉ định không có giá trị mới nào tới — rất hữu ích cho ô tìm kiếm (Search).
- **`distinctUntilChanged`:** Bỏ qua các giá trị trùng lặp liên tiếp.

### 2.2. Toán tử kết hợp (Combining Operators)

Dùng khi cần gộp dữ liệu từ nhiều Flow khác nhau. Trong 3 ví dụ dưới đây, `numbersFlow` phát mỗi `300ms` và `lettersFlow` phát mỗi `400ms` (mốc thời gian lệch nhau hoàn toàn để kết quả xác định):

#### `zip` — Ghép từng cặp 1-1 theo thứ tự
Đợi **cả hai** Flow cùng có phần tử mới rồi mới ghép cặp; khi 1 trong 2 Flow kết thúc, phần tử thừa của Flow còn lại sẽ bị bỏ qua.

```kotlin
fun main() = runBlocking {
    val numbersFlow = flowOf(1, 2, 3).onEach { delay(300) }          // 300, 600, 900ms
    val lettersFlow = flowOf("A", "B", "C", "D").onEach { delay(400) } // 400, 800, 1200, 1600ms

    numbersFlow.zip(lettersFlow) { number, letter ->
        "$number$letter"
    }.collect { println("Zip: $it") }
    // Kết quả: 1A, 2B, 3C ("D" bị bỏ qua vì numbersFlow đã kết thúc)
}
```

#### `combine` — Ghép giá trị mới nhất của từng Flow
Sau khi cả hai Flow đã có giá trị đầu tiên, mỗi khi **bất kỳ Flow nào** phát giá trị mới, `combine` lập tức ghép nó với giá trị mới nhất hiện có của Flow kia. *(Ứng dụng: kết hợp Search Query + Filter để lọc danh sách.)*

```kotlin
fun main() = runBlocking {
    val numbersFlow = flowOf(1, 2, 3).onEach { delay(300) }          // 300, 600, 900ms
    val lettersFlow = flowOf("A", "B", "C", "D").onEach { delay(400) } // 400, 800, 1200, 1600ms

    numbersFlow.combine(lettersFlow) { number, letter ->
        "$number$letter"
    }.collect { println("Combine: $it") }
    // Mốc 400: 1A | 600: 2A | 800: 2B | 900: 3B | 1200: 3C | 1600: 3D
}
```

#### `merge` — Trộn nhiều Flow cùng kiểu thành một luồng
Không biến đổi hay ghép cặp; Flow nào phát trước thì đi ra trước.

```kotlin
fun main() = runBlocking {
    val numbersFlow = flowOf(1, 2, 3).onEach { delay(300) }.map { it.toString() }
    val lettersFlow = flowOf("A", "B", "C", "D").onEach { delay(400) }

    merge(numbersFlow, lettersFlow).collect { println("Merge: $it") }
    // Mốc 300: 1 | 400: A | 600: 2 | 800: B | 900: 3 | 1200: C | 1600: D
}
```

### 2.3. Toán tử làm phẳng (Flattening Operators)

Dùng khi mỗi giá trị từ Flow gốc lại sinh ra một **Flow con** (`Flow<Flow<T>>`). Giả sử có 2 hàm sau:

```kotlin
fun getIdsFlow(): Flow<Int> = flow {
    for (id in 1..3) {
        delay(100) // Phát 1 (100ms), 2 (200ms), 3 (300ms)
        emit(id)
    }
}

fun fetchUserData(id: Int): Flow<String> = flow {
    println("Bắt đầu lấy data cho ID: $id")
    delay(500)
    emit("Hoàn thành ID: $id")
}
```

- **`flatMapConcat` (Tuần tự):** Chờ Flow con hiện tại hoàn thành hẳn rồi mới thu nhận Flow con tiếp theo.

```kotlin
runBlocking {
    val startTime = System.currentTimeMillis()
    getIdsFlow()
        .flatMapConcat { id -> fetchUserData(id) }
        .collect { println(it) }
    println("Tổng thời gian: ${System.currentTimeMillis() - startTime}ms")
}
// Bắt đầu 1 -> Hoàn thành 1 -> Bắt đầu 2 -> Hoàn thành 2 -> Bắt đầu 3 -> Hoàn thành 3
// Tổng thời gian: ~1800ms (mỗi ID mất 100ms emit + 500ms fetch)
```

- **`flatMapMerge` (Song song):** Collect đồng thời nhiều Flow con (giới hạn bởi tham số `concurrency`, mặc định `DEFAULT_CONCURRENCY = 16`). Không bảo toàn thứ tự hoàn thành nếu các Flow con có độ trễ khác nhau.

```kotlin
runBlocking {
    val startTime = System.currentTimeMillis()
    getIdsFlow()
        .flatMapMerge(concurrency = 3) { id -> fetchUserData(id) }
        .collect { println(it) }
    println("Tổng thời gian: ${System.currentTimeMillis() - startTime}ms")
}
// Bắt đầu 1 (100ms), 2 (200ms), 3 (300ms) -> Hoàn thành 1 (600ms), 2 (700ms), 3 (800ms)
// Tổng thời gian: ~800ms (300ms để phát ID 3 + 500ms để fetch ID 3)
```

- **`flatMapLatest` (Hủy cũ, giữ mới nhất):** Khi Flow gốc phát giá trị mới, Flow con đang chạy trước đó bị **cancel ngay lập tức** để chạy Flow con mới. Rất phù hợp cho **Search** (kết hợp `debounce`).

```kotlin
runBlocking {
    val startTime = System.currentTimeMillis()
    getIdsFlow()
        .flatMapLatest { id -> fetchUserData(id) }
        .collect { println(it) }
    println("Tổng thời gian: ${System.currentTimeMillis() - startTime}ms")
}
// Bắt đầu 1 (100ms) -> 200ms: hủy 1, bắt đầu 2 -> 300ms: hủy 2, bắt đầu 3 -> 800ms: Hoàn thành 3
// Tổng thời gian: ~800ms
```

### 2.4. Toán tử kết thúc (Terminal Operators)

Là các hàm `suspend` kích hoạt dòng chảy Flow:
- **`collect`:** Thu nhận toàn bộ phần tử tuần tự.
- **`collectLatest`:** Hủy block xử lý phần tử cũ nếu phần tử mới tới trước khi xử lý xong.
- **`first()` / `firstOrNull()`:** Lấy phần tử đầu tiên (hoặc khớp điều kiện) rồi hủy Flow ngay lập tức.
- **`single()`:** Kỳ vọng Flow phát đúng 1 phần tử (ném Exception nếu rỗng hoặc > 1 phần tử).
- **`toList()` / `toSet()`:** Gom toàn bộ phần tử vào Collection.
- **`reduce` / `fold`:** Gộp luồng dữ liệu thành một giá trị duy nhất (`fold` có giá trị khởi đầu nên an toàn khi Flow rỗng).

Nguồn: [Asynchronous Flow — Intermediate & Terminal Operators](https://kotlinlang.org/docs/flow.html#intermediate-flow-operators).

---

## 3. Context Preservation & `flowOn` (Flow chạy trên Thread nào?)

Flow tuân theo nguyên tắc **Context Preservation**: theo mặc định, toàn bộ mã trong `flow { ... }` và các toán tử trung gian chạy trên **chính `CoroutineContext` (và Thread/Dispatcher) của coroutine gọi `collect()`**.

- **Cấm đổi Dispatcher bằng `withContext` bên trong `flow { ... }`:** Flow kiểm tra context tại mỗi lần `emit()`; nếu bạn đổi dispatcher bằng `withContext` bên trong `flow { ... }`, chương trình sẽ ném `IllegalStateException: Flow invariant is violated`.
- **Cách đúng — dùng `flowOn(dispatcher)`:** Chỉ thay đổi Dispatcher cho **các toán tử phía trước (upstream)**, không ảnh hưởng tới các toán tử phía sau hay `collect()`. Khi chuyển dispatcher, `flowOn` tự động chèn một buffer nội bộ để chuyển dữ liệu an toàn sang thread của downstream.

```kotlin
// SAI: ném IllegalStateException (vi phạm Context Preservation)
fun wrongFlow(): Flow<Int> = flow {
    withContext(Dispatchers.IO) {
        emit(loadFromDisk())
    }
}

// ĐÚNG: dùng flowOn — upstream chạy trên IO, map sau chạy trên Default, collect chạy trên Main
fun loadItems(): Flow<List<UiItem>> = flow {
    emit(loadFromDisk())        // Chạy trên Dispatchers.IO
}
    .flowOn(Dispatchers.IO)
    .map { mapToUiItems(it) }   // Chạy trên Dispatchers.Default
    .flowOn(Dispatchers.Default)
// collect() vẫn giữ nguyên context của caller (ví dụ Dispatchers.Main)
```

Nguồn: [Flow context & `flowOn` operator — Kotlin Docs](https://kotlinlang.org/docs/flow.html#flow-context).

---

## 4. Xử lý lỗi, Cancellation & Backpressure cơ bản

### 4.1. Xử lý lỗi (Exception Transparency)
- **`.catch { e -> ... }` chỉ bắt lỗi từ upstream** (các toán tử đứng *trước* `.catch`), **không** bắt được exception phát sinh bên trong `collect { ... }`. Muốn bắt cả lỗi ở bước xử lý cuối, chuyển logic xử lý sang `.onEach { ... }` trước `.catch { ... }` rồi gọi `.collect()` rỗng.
- **`.retry(n)` / `.retryWhen { cause, attempt -> ... }`:** Thử collect lại upstream khi gặp lỗi thỏa điều kiện (ví dụ chỉ retry khi `cause is IOException`).
- **`.onCompletion { cause -> ... }`:** Chạy khi Flow kết thúc (tương tự `finally`); `cause == null` nghĩa là hoàn thành bình thường, khác `null` là có lỗi hoặc bị cancel.

```kotlin
repository.observeFeed()
    .retryWhen { cause, attempt -> cause is IOException && attempt < 3 }
    .onEach { render(it) }
    .catch { error -> showError(error) } // Bắt được lỗi từ observeFeed() và cả onEach()
    .onCompletion { cause ->
        if (cause == null) println("Hoàn thành bình thường")
    }
    .collect()
```

### 4.2. Cancellation
- Builder `flow { ... }` mặc định gọi `ensureActive()` ở mỗi lần `emit()`, nên có thể hủy ngay khi coroutine bị cancel.
- Các builder tối ưu hiệu năng như `flowOf(...)` và `(1..5).asFlow()` **không** tự kiểm tra cancellation giữa các lần emit — hãy gắn `.cancellable()` nếu cần hủy giữa vòng lặp xử lý nhanh.

### 4.3. Backpressure cơ bản
Khi producer phát nhanh hơn consumer xử lý, có 3 toán tử chính (xem phân tích chuyên sâu kèm bài toán production tại [Flow theo lifecycle](./flow-lifecycle.md#backpressure)):
- **`buffer()`:** Cho producer chạy song song trước consumer trong giới hạn kích thước buffer.
- **`conflate()`:** Giữ giá trị mới nhất khi consumer bận, bỏ qua các giá trị trung gian (phù hợp hiển thị progress).
- **`collectLatest()`:** Hủy block xử lý giá trị cũ ngay khi có giá trị mới.

Nguồn: [Flow exceptions & cancellation — Kotlin Docs](https://kotlinlang.org/docs/flow.html#flow-exceptions).

---

## 5. Cold Flow vs Hot Flow

| Tiêu chí | Cold Flow (`Flow`) | Hot Flow (`StateFlow`, `SharedFlow`) |
|----------|--------------------|--------------------------------------|
| Thời điểm chạy producer | Chỉ bắt đầu chạy khi có `collect()` | Tồn tại độc lập và chia sẻ một luồng chung giữa nhiều subscriber |
| Nhiều collector | Mỗi collector kích hoạt một lần chạy producer **độc lập** | Các collector **dùng chung** dữ liệu phát ra từ cùng một nguồn |
| Trường hợp điển hình | Gọi API một lần, đọc file, truy vấn Room (mỗi collector đăng ký luồng riêng) | Chia sẻ UI State (`StateFlow`), broadcast trạng thái/sự kiện (`SharedFlow`) |

> **Lưu ý:** "Hot Flow" không đồng nghĩa producer luôn chạy vĩnh viễn ngay cả khi không có collector. Khi tạo `StateFlow`/`SharedFlow` từ Cold Flow bằng `stateIn`/`shareIn` với `SharingStarted.WhileSubscribed` hoặc `Lazily`, upstream chỉ khởi chạy khi có subscriber đầu tiên và có thể dừng khi không còn subscriber (xem [Flow theo lifecycle](./flow-lifecycle.md#cold-hot)).

---

## 6. `StateFlow` vs `SharedFlow`

`StateFlow` thực chất là một dạng chuyên biệt của `SharedFlow` (`replay = 1`, luôn có giá trị hiện tại).

| Đặc điểm | `StateFlow` | `SharedFlow` |
|----------|-------------|--------------|
| Giá trị khởi tạo (`initialValue`) | **Bắt buộc** | Không cần |
| `replay` cho collector mới | Luôn `1` (giá trị mới nhất) | Cấu hình tự do (mặc định `0`) |
| Bỏ qua giá trị trùng (`equals`) | **Có** (`distinctUntilChanged` tích hợp sẵn) | **Không** (phát mọi giá trị) |
| Backpressure conflation | **Có** (collector chậm nhảy thẳng sang state mới nhất) | Cấu hình qua `extraBufferCapacity` & `onBufferOverflow` |
| Đọc đồng bộ `.value` | **Có** | Không (chỉ có `replayCache`) |
| `emit()` / `tryEmit()` | `emit()` **không bao giờ suspend**; `tryEmit()` luôn trả `true` | `emit()` **suspend** nếu buffer đầy (khi `SUSPEND`); `tryEmit()` trả `false` nếu không ghi được |
| Chuyển từ Cold Flow | `stateIn(scope, started, initialValue)` | `shareIn(scope, started, replay)` |

### 6.1. Best Practice với `StateFlow` trên Android
- Dùng **`_uiState.asStateFlow()`** thay vì upcast `val uiState: StateFlow<UiState> = _uiState` để ngăn bên ngoài ép kiểu ngược về `MutableStateFlow`.
- Dùng **`_uiState.update { it.copy(...) }`** (CAS loop atomic) thay vì `_uiState.value = _uiState.value.copy(...)` để tránh mất cập nhật khi nhiều coroutine sửa state đồng thời.

```kotlin
private val _uiState = MutableStateFlow(UiState())
val uiState: StateFlow<UiState> = _uiState.asStateFlow()

fun onToggleFavorite(itemId: String) {
    _uiState.update { current ->
        current.copy(favoriteIds = current.favoriteIds + itemId)
    }
}
```

### 6.2. Chuyển Cold Flow sang `StateFlow` bằng `stateIn`
```kotlin
val uiState: StateFlow<UiState> = repository.observeItems()
    .map<List<Item>, UiState> { UiState.Success(it) }
    .stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = UiState.Loading,
    )
```

### 6.3. Cảnh báo khi dùng `SharedFlow` cho UI Events (Snackbar, Navigation)
Nhiều tài liệu cũ khuyên dùng `MutableSharedFlow<Event>()` cho one-off UI events, nhưng cần hiểu rõ **rủi ro mất/lặp event**:
- Với mặc định `replay = 0, extraBufferCapacity = 0`, nếu event được phát ra đúng lúc UI đang ở background hoặc xoay màn hình (không có collector), **event sẽ bị rơi mất hoàn toàn** (và tăng `extraBufferCapacity` cũng **không** lưu hộ cho subscriber chưa tồn tại).
- Nếu tăng `replay = 1`, event có thể bị phát lặp lại sau khi recreate màn hình.
- **Khuyến nghị chính thức của Android:** Với các sự kiện UI quan trọng (hiển thị lỗi/Snackbar, điều hướng không được bỏ sót), hãy **biểu diễn chúng như một phần của UI State** (và xóa khỏi state sau khi UI xác nhận đã xử lý). Xem phân tích đầy đủ tại [UI state và event delivery](../../architecture/ui-state-events.md) và [SharedFlow không có subscriber](./flow-lifecycle.md#event-delivery).

Nguồn: [StateFlow](https://kotlinlang.org/api/kotlinx.coroutines/kotlinx-coroutines-core/kotlinx.coroutines.flow/-state-flow/), [SharedFlow](https://kotlinlang.org/api/kotlinx.coroutines/kotlinx-coroutines-core/kotlinx.coroutines.flow/-shared-flow/), [StateFlow and SharedFlow — Android Docs](https://developer.android.com/kotlin/flow/stateflow-and-sharedflow), [UI events — Android Docs](https://developer.android.com/topic/architecture/ui-layer/events).

---

## Đọc sâu và thực hành

[Flow, sharing, backpressure và lifecycle](./flow-lifecycle.md) · [UI state và event delivery](../../architecture/ui-state-events.md) · [Test coroutines & Flow](../../testing/coroutines.md).

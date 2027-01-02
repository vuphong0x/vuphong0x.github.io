---
title: Kotlin Flows
sidebar_position: 3
mdx:
  format: mdx
---

import {
  FlowBackpressureDemo,
  FlowColdHotDemo,
} from '@site/src/components/kotlin/FlowVisuals';

# Flows

Flow là API của Kotlin Coroutines để xử lý luồng dữ liệu bất đồng bộ (*asynchronous data stream*). Kiến thức liên quan: [Kotlin Coroutines](./coroutines.md), [Flow, sharing và lifecycle](./flow-lifecycle.md), [UI state và event delivery](../../architecture/ui-state-events.md).

## 1. Cách tạo Flow (Flow Builders)

- `flow { emit(...) }`: tạo Cold Flow, gọi được hàm `suspend` bên trong và tự kiểm tra cancellation ở mỗi lần `emit`.
- `flowOf(...)` / `.asFlow()`: tạo nhanh từ các giá trị cố định, `List`, `Range` hoặc `Sequence`.
- `callbackFlow { ... awaitClose { ... } }`: bọc các API dạng listener/callback (Location, NetworkCallback, Firebase...) thành Flow. Bên trong dùng `trySend(...)` từ callback và bắt buộc gọi `awaitClose { ... }` để hủy đăng ký listener lúc Flow bị cancel, tránh leak.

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
    awaitClose {
        connectivityManager.unregisterNetworkCallback(callback)
    }
}
```

Tham khảo: [Asynchronous Flow](https://kotlinlang.org/docs/flow.html), [callbackFlow](https://kotlinlang.org/api/kotlinx.coroutines/kotlinx-coroutines-core/kotlinx.coroutines.flow/callback-flow.html).

## 2. Các nhóm toán tử trong Flow

### a. Toán tử trung gian (Intermediate Operators)

Biến đổi luồng dữ liệu upstream trước khi đến downstream. Chúng đều là **Lazy**, chưa chạy gì cho đến khi gặp terminal operator (`collect`, `first`...).

- `map`: đổi từng phần tử sang giá trị khác.
- `filter`: lọc phần tử theo điều kiện.
- `onEach`: chạy side effect (log, lưu cache...) mà không đổi giá trị đi qua.
- `transform`: cho phép `emit` 0, 1 hoặc nhiều giá trị cho mỗi đầu vào.
- `debounce`: chỉ phát nếu sau khoảng thời gian chỉ định không có giá trị mới tới (hay dùng cho Search).
- `distinctUntilChanged`: bỏ qua giá trị trùng liên tiếp.

### b. Toán tử kết hợp (Combining Operators)

Dùng khi cần gộp nhiều Flow. Các ví dụ dưới dùng `numbersFlow` phát mỗi 300ms (`300, 600, 900`) và `lettersFlow` phát mỗi 400ms (`400, 800, 1200, 1600`) để mốc thời gian không đụng nhau.

**`zip`:** Đợi cả hai Flow đều phát giá trị mới rồi ghép thành từng cặp 1-1. Một bên kết thúc thì phần tử thừa bên kia bị bỏ qua.

```kotlin
fun main() = runBlocking {
    val numbersFlow = flowOf(1, 2, 3).onEach { delay(300) }
    val lettersFlow = flowOf("A", "B", "C", "D").onEach { delay(400) }

    numbersFlow.zip(lettersFlow) { number, letter ->
        "$number$letter"
    }.collect { println("Zip: $it") }
    // Output: 1A, 2B, 3C ("D" bị bỏ qua)
}
```

**`combine`:** Sau khi cả hai bên đều có giá trị đầu tiên, cứ một bên phát mới là ghép ngay với giá trị mới nhất của bên kia (hay dùng để kết hợp Search Query + Filter).

```kotlin
fun main() = runBlocking {
    val numbersFlow = flowOf(1, 2, 3).onEach { delay(300) }
    val lettersFlow = flowOf("A", "B", "C", "D").onEach { delay(400) }

    numbersFlow.combine(lettersFlow) { number, letter ->
        "$number$letter"
    }.collect { println("Combine: $it") }
    // Output: 1A (400ms), 2A (600ms), 2B (800ms), 3B (900ms), 3C (1200ms), 3D (1600ms)
}
```

**`merge`:** Trộn nhiều Flow cùng kiểu thành một luồng, bên nào phát trước ra trước.

```kotlin
fun main() = runBlocking {
    val numbersFlow = flowOf(1, 2, 3).onEach { delay(300) }.map { it.toString() }
    val lettersFlow = flowOf("A", "B", "C", "D").onEach { delay(400) }

    merge(numbersFlow, lettersFlow).collect { println("Merge: $it") }
    // Output: 1, A, 2, B, 3, C, D
}
```

### c. Toán tử làm phẳng (Flattening Operators)

Dùng khi mỗi phần tử từ Flow gốc sinh ra một Flow con (`Flow<Flow<T>>`). Giả sử ta có 2 hàm:

```kotlin
fun getIdsFlow(): Flow<Int> = flow {
    for (id in 1..3) {
        delay(100) // Phát 1 (100ms), 2 (200ms), 3 (300ms)
        emit(id)
    }
}

fun fetchUserData(id: Int): Flow<String> = flow {
    println("Bắt đầu ID: $id")
    delay(500)
    emit("Xong ID: $id")
}
```

**`flatMapConcat`:** Chạy tuần tự từng Flow con, xong cái trước mới mở cái sau.

```kotlin
runBlocking {
    val start = System.currentTimeMillis()
    getIdsFlow()
        .flatMapConcat { id -> fetchUserData(id) }
        .collect { println(it) }
    println("Tổng: ${System.currentTimeMillis() - start}ms")
}
// Bắt đầu 1 -> Xong 1 -> Bắt đầu 2 -> Xong 2 -> Bắt đầu 3 -> Xong 3
// Tổng: ~1800ms
```

**`flatMapMerge`:** Collect nhiều Flow con song song (giới hạn bởi `concurrency`, mặc định `DEFAULT_CONCURRENCY = 16`), không đảm bảo thứ tự xong.

```kotlin
runBlocking {
    val start = System.currentTimeMillis()
    getIdsFlow()
        .flatMapMerge(concurrency = 3) { id -> fetchUserData(id) }
        .collect { println(it) }
    println("Tổng: ${System.currentTimeMillis() - start}ms")
}
// Bắt đầu 1, 2, 3 -> Xong 1 (600ms), Xong 2 (700ms), Xong 3 (800ms)
// Tổng: ~800ms (300ms phát ID 3 + 500ms fetch ID 3)
```

**`flatMapLatest`:** Khi Flow gốc phát giá trị mới, hủy ngay Flow con đang chạy trước đó để mở Flow con mới (hay ghép với `debounce` cho tính năng Search).

```kotlin
runBlocking {
    val start = System.currentTimeMillis()
    getIdsFlow()
        .flatMapLatest { id -> fetchUserData(id) }
        .collect { println(it) }
    println("Tổng: ${System.currentTimeMillis() - start}ms")
}
// Bắt đầu 1 -> hủy 1, bắt đầu 2 -> hủy 2, bắt đầu 3 -> Xong 3
// Tổng: ~800ms
```

### d. Toán tử kết thúc (Terminal Operators)

Các hàm `suspend` kích hoạt dòng chảy: `collect`, `collectLatest` (hủy block xử lý giá trị cũ khi có giá trị mới), `first()` / `firstOrNull()`, `single()`, `toList()` / `toSet()`, `reduce` / `fold`.

Tham khảo: [Flow operators](https://kotlinlang.org/docs/flow.html#intermediate-flow-operators).

## 3. Flow chạy trên Thread nào? (Context Preservation & `flowOn`)

Flow mặc định chạy trên chính `CoroutineContext` của coroutine gọi `collect()`. Ta **không được** dùng `withContext(Dispatchers.IO)` bên trong `flow { ... }` để đổi thread, vì Flow kiểm tra tính bảo toàn ngữ cảnh ở mỗi lần `emit()` và sẽ ném `IllegalStateException: Flow invariant is violated`.

Muốn đổi Dispatcher, phải dùng `flowOn()`. `flowOn` chỉ tác động lên các toán tử đứng **trước nó (upstream)**, không đổi context của downstream/`collect()`, và tự thêm buffer trung gian khi chuyển thread.

```kotlin
// Sai: ném IllegalStateException
fun wrongFlow(): Flow<Int> = flow {
    withContext(Dispatchers.IO) { emit(loadFromDisk()) }
}

// Đúng
fun loadItems(): Flow<List<UiItem>> = flow {
    emit(loadFromDisk())      // Dispatchers.IO
}
    .flowOn(Dispatchers.IO)
    .map { mapToUiItems(it) } // Dispatchers.Default
    .flowOn(Dispatchers.Default)
// collect() vẫn chạy trên context của caller (ví dụ Main)
```

Tham khảo: [Flow context & `flowOn`](https://kotlinlang.org/docs/flow.html#flow-context).

## 4. Xử lý lỗi, Cancellation và Backpressure

- **`.catch { e -> ... }`** chỉ bắt lỗi từ **upstream** (đứng trước nó), không bắt lỗi xảy ra trong `collect { ... }`. Muốn gom cả lỗi ở bước xử lý cuối, đưa logic đó lên `.onEach { ... }` trước `.catch` rồi gọi `.collect()` rỗng.
- **`.retry(n)` / `.retryWhen { cause, attempt -> ... }`** thử collect lại upstream theo điều kiện.
- **`.onCompletion { cause -> ... }`** chạy khi Flow xong (giống `finally`), `cause == null` nếu hoàn thành bình thường.

```kotlin
repository.observeFeed()
    .retryWhen { cause, attempt -> cause is IOException && attempt < 3 }
    .onEach { render(it) }
    .catch { error -> showError(error) }
    .onCompletion { cause -> if (cause == null) println("Done") }
    .collect()
```

Về cancellation, `flow { ... }` tự kiểm tra `ensureActive()` ở mỗi lần `emit`. Riêng `flowOf()` và `(1..5).asFlow()` không tự kiểm tra để tối ưu hiệu năng, nếu cần hủy giữa vòng chạy nhanh thì gắn thêm `.cancellable()`.

Khi producer phát nhanh hơn consumer xử lý, ta có `buffer()` (cho producer chạy trước trong giới hạn buffer), `conflate()` (bỏ giá trị trung gian, giữ giá trị mới nhất), và `collectLatest()` (hủy block xử lý cũ khi có giá trị mới). Xem phân tích chi tiết ở [Flow theo lifecycle](./flow-lifecycle.md#backpressure).

<FlowBackpressureDemo />

Tham khảo: [Flow exceptions & cancellation](https://kotlinlang.org/docs/flow.html#flow-exceptions).

## 5. Cold Flow vs Hot Flow

**Cold Flow (`Flow`)** chỉ chạy producer khi có người gọi `collect()`, và mỗi collector kích hoạt một lần chạy độc lập (ví dụ gọi API một lần, truy vấn Room).

**Hot Flow (`StateFlow`, `SharedFlow`)** chia sẻ cùng một luồng dữ liệu cho nhiều subscriber. Tuy nhiên không phải Hot Flow nào cũng chạy sẵn khi chưa có collector: nếu tạo từ Cold Flow bằng `stateIn`/`shareIn` với `SharingStarted.WhileSubscribed` hoặc `Lazily`, upstream chỉ chạy khi có subscriber đầu tiên và có thể dừng khi hết subscriber (xem [Flow theo lifecycle](./flow-lifecycle.md#cold-hot)).

<FlowColdHotDemo />

## 6. `StateFlow` vs `SharedFlow`

`StateFlow` thực chất là một dạng chuyên biệt của `SharedFlow` (`replay = 1`, luôn giữ trạng thái hiện tại).

| Tiêu chí | `StateFlow` | `SharedFlow` |
|----------|-------------|--------------|
| Giá trị khởi tạo | Bắt buộc | Không cần |
| `replay` cho collector mới | Luôn là 1 | Tự cấu hình (mặc định 0) |
| Bỏ qua giá trị giống nhau (`equals`) | Có (`distinctUntilChanged`) | Không |
| Backpressure conflation | Có (nhảy thẳng sang giá trị mới nhất) | Cấu hình qua `extraBufferCapacity` và `onBufferOverflow` |
| Đọc đồng bộ `.value` | Có | Không (chỉ có `replayCache`) |
| `emit()` / `tryEmit()` | `emit()` không bao giờ suspend; `tryEmit()` luôn `true` | `emit()` suspend khi buffer đầy (`SUSPEND`); `tryEmit()` trả `false` nếu ghi thất bại |
| Chuyển từ Cold Flow | `stateIn(...)` | `shareIn(...)` |

Cần phân biệt hai tính chất của `StateFlow`: `distinctUntilChanged` là bỏ qua nếu `newValue == oldValue`, còn *conflation* là khi producer phát liên tục (`1 -> 2 -> 3`) nhanh hơn collector, collector sẽ bỏ qua `2` và nhận thẳng `3`.

Khi dùng `MutableStateFlow` trong ViewModel, nên expose bằng `.asStateFlow()` (tránh bên ngoài ép kiểu ngược về `MutableStateFlow`) và cập nhật bằng `.update { ... }` (CAS loop an toàn thread) thay vì `_uiState.value = _uiState.value.copy(...)`:

```kotlin
private val _uiState = MutableStateFlow(UiState())
val uiState: StateFlow<UiState> = _uiState.asStateFlow()

fun onToggleFavorite(itemId: String) {
    _uiState.update { it.copy(favoriteIds = it.favoriteIds + itemId) }
}
```

Với Cold Flow từ Repository, chuyển sang `StateFlow` bằng `stateIn`:

```kotlin
val uiState: StateFlow<UiState> = repository.observeItems()
    .map<List<Item>, UiState> { UiState.Success(it) }
    .stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = UiState.Loading,
    )
```

**Lưu ý khi dùng `SharedFlow` cho UI Events (Snackbar, Navigation):** Với `replay = 0`, nếu event phát đúng lúc UI ở background hoặc đang xoay màn hình (chưa có collector), event sẽ bị mất (tăng `extraBufferCapacity` cũng không giữ hộ subscriber chưa xuất hiện). Còn tăng `replay = 1` lại dễ phát lặp sau khi recreate màn hình. Vì vậy với các sự kiện quan trọng không được bỏ sót, tài liệu Android khuyến nghị đưa chúng vào **UI State** rồi xóa sau khi UI xử lý xong (xem [UI state và event delivery](../../architecture/ui-state-events.md) và [Flow theo lifecycle](./flow-lifecycle.md#event-delivery)).

Tham khảo: [StateFlow](https://kotlinlang.org/api/kotlinx.coroutines/kotlinx-coroutines-core/kotlinx.coroutines.flow/-state-flow/), [SharedFlow](https://kotlinlang.org/api/kotlinx.coroutines/kotlinx-coroutines-core/kotlinx.coroutines.flow/-shared-flow/), [StateFlow and SharedFlow (Android)](https://developer.android.com/kotlin/flow/stateflow-and-sharedflow), [UI events (Android)](https://developer.android.com/topic/architecture/ui-layer/events).

## Đọc sâu và thực hành

[Flow, sharing, backpressure và lifecycle](./flow-lifecycle.md) · [UI state và event delivery](../../architecture/ui-state-events.md) · [Test coroutines & Flow](../../testing/coroutines.md).

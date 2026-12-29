---
title: Kotlin Coroutines
sidebar_position: 2
description: Bản chất CPS/State Machine, launch vs async vs withContext, CoroutineStart, Dispatchers, CoroutineContext, xử lý lỗi/cancellation và các kịch bản Android thực tế.
---

# Kotlin Coroutines

Coroutine là một mô hình lập trình đồng thời (concurrency design pattern) giúp viết code bất đồng bộ theo phong cách tuần tự, dễ đọc và kiểm soát vòng đời chặt chẽ.

Đọc liên quan: [Structured concurrency và partial failure](./structured-concurrency.md), [Flows](./flows.md), [Flow theo lifecycle](./flow-lifecycle.md), [Test coroutines](../../testing/coroutines.md).

---

## 1. Bản chất của "Lightweight Thread" và `suspend` function

### a. Tại sao gọi là "Lightweight Thread"?
- **Thread (OS Thread):** Mỗi Thread mới cần OS cấp phát một vùng nhớ stack riêng (thường khoảng ~1MB) và chuyển ngữ cảnh (Context Switching) ở mức nhân hệ điều hành khá tốn kém.
- **Coroutine:** Thực chất là các object nhỏ cấp phát trên **JVM Heap**, chạy ghép kênh (multiplex) trên một số lượng ít OS Thread trong Thread Pool thông qua cơ chế **suspension + state machine + dispatcher scheduling**. Khi chờ I/O hoặc `delay()`, coroutine tạm ngưng (*suspend*) và trả lại Thread cho coroutine khác sử dụng thay vì chặn (block) OS Thread.

### b. `suspend` function: CPS & State Machine
Bản chất của `suspend` function trên JVM là **CPS (Continuation-Passing Style)** kết hợp với **State Machine** do Kotlin Compiler tự động sinh ra.

Khi viết hàm:
```kotlin
suspend fun getUser(id: String): User
```

Kotlin Compiler biến đổi chữ ký hàm thành:
```kotlin
// Trả về Any? vì hàm có thể trả về kết quả User ngay lập tức
// HOẶC trả về sentinel object COROUTINE_SUSPENDED nếu đang tạm ngưng.
fun getUser(id: String, continuation: Continuation<User>): Any?
```

Tham số `Continuation` được thêm vào cuối hàm đóng vai trò như một callback có cấu trúc, lưu ngữ cảnh (`CoroutineContext`), trạng thái hiện tại (`label`), và các biến cục bộ cần giữ lại sau điểm treo (*suspension point*). Bên trong hàm có nhiều điểm treo, compiler sinh ra một **State Machine** theo `label`:
1. Khi gặp điểm treo, hàm lưu `label` kế tiếp cùng các biến cục bộ vào đối tượng `Continuation`, rồi `return COROUTINE_SUSPENDED` để giải phóng Thread.
2. Khi tác vụ bất đồng bộ hoàn tất, hệ thống gọi `continuation.resumeWith(result)` để gọi lại chính hàm đó và nhảy thẳng vào `label` tiếp theo.

```kotlin
// 1. Interface cốt lõi của Kotlin stdlib dùng để tiếp tục luồng thực thi
interface Continuation<in T> {
    val context: CoroutineContext
    fun resumeWith(result: Result<T>)
}

// 2. Mã giả minh họa State Machine sau khi biên dịch cho:
// suspend fun fetchData(): String {
//     println("Bắt đầu")
//     val user = api.getUser()
//     println("Đã có user: $user")
//     val friends = api.getFriends(user)
//     return "Xong: $user có ${friends.size} bạn"
// }
fun fetchData(completion: Continuation<String>): Any? {
    class FetchDataStateMachine(
        val completion: Continuation<String>,
    ) : Continuation<Any?> {
        override val context: CoroutineContext get() = completion.context
        var label = 0
        var result: Result<Any?> = Result.success(null)
        var user: String? = null // Lưu biến cục bộ cần dùng sau khi resume

        override fun resumeWith(result: Result<Any?>) {
            this.result = result
            val outcome = fetchData(this)
            if (outcome !== COROUTINE_SUSPENDED) {
                @Suppress("UNCHECKED_CAST")
                completion.resumeWith(Result.success(outcome as String))
            }
        }
    }

    val sm = completion as? FetchDataStateMachine ?: FetchDataStateMachine(completion)

    while (true) {
        when (sm.label) {
            0 -> {
                sm.result.getOrThrow() // Ném lại exception nếu bước trước lỗi
                println("Bắt đầu")
                sm.label = 1
                val res = api.getUser(sm)
                if (res === COROUTINE_SUSPENDED) return COROUTINE_SUSPENDED
                sm.result = Result.success(res) // Không suspend -> vòng lặp chạy tiếp label 1
            }
            1 -> {
                val user = sm.result.getOrThrow() as String
                println("Đã có user: $user")
                sm.user = user
                sm.label = 2
                val res = api.getFriends(user, sm)
                if (res === COROUTINE_SUSPENDED) return COROUTINE_SUSPENDED
                sm.result = Result.success(res) // Không suspend -> vòng lặp chạy tiếp label 2
            }
            2 -> {
                @Suppress("UNCHECKED_CAST")
                val friends = sm.result.getOrThrow() as List<String>
                return "Xong: ${sm.user} có ${friends.size} bạn"
            }
        }
    }
}
```

Nguồn: [Coroutines basics — Kotlin Docs](https://kotlinlang.org/docs/coroutines-basics.html).

---

## 2. `launch`, `async`, `withContext` và `CoroutineStart`

### a. So sánh `launch`, `async` và `withContext`

| Builder / Hàm | Kiểu trả về | Mục đích chính | Hành vi Exception |
|---------------|-------------|----------------|-------------------|
| `launch` | `Job` | Tác vụ *fire-and-forget* (không trả về kết quả) | Ném thẳng lên parent / `CoroutineExceptionHandler` |
| `async` | `Deferred<T>` | Chạy song song và trả về kết quả qua `await()` | **Root `async`**: giữ lỗi trong `Deferred` và chỉ ném khi gọi `await()`. **Child `async`** (trong `coroutineScope`): vẫn báo lỗi lên parent ngay khi fail |
| `withContext` | `T` | Chuyển `CoroutineContext` / `Dispatcher` **tuần tự** (không tạo coroutine con song song mới) | Ném exception trực tiếp ra caller như hàm thông thường |

```kotlin
// withContext: chuyển sang IO để đọc file (main-safe), xong tự quay về dispatcher ban đầu
suspend fun readConfig(file: File): String = withContext(Dispatchers.IO) {
    file.readText()
}
```

> **Lưu ý với `withContext(NonCancellable)`:** Chỉ dùng cho đoạn cleanup `suspend` rất ngắn bên trong `finally` (ví dụ đóng tài nguyên) khi coroutine đã bị hủy. Không dùng để che mọi tác vụ khỏi cancellation.

### b. Khi gọi `launch` / `async`, code bên trong có chạy ngay lập tức không?

Câu trả lời phụ thuộc vào **`CoroutineStart`** và **`CoroutineDispatcher`** trong context. Với `CoroutineStart.DEFAULT`, coroutine tuân theo dispatcher: có thể bị đưa vào hàng đợi (*dispatch*) **hoặc chạy ngay** nếu dispatcher không cần dispatch (ví dụ `Dispatchers.Main.immediate` khi đang đứng sẵn trên Main thread). Vì vậy, **không nên suy đoán cứng** rằng mọi `launch` đều chạy sau câu lệnh kế tiếp.

#### 1. `CoroutineStart.DEFAULT` (Mặc định)
- **Cơ chế:** Lên lịch thực thi theo dispatcher hiện tại. Trong ví dụ `runBlocking` dùng event loop bên dưới, block `launch` chạy sau `println("C")`.
- **Khả năng hủy:** Nếu gọi `job.cancel()` ngay sau `launch`, coroutine có thể bị hủy **trước khi kịp chạy dòng code đầu tiên**.

```kotlin
fun main() = runBlocking {
    println("A")
    launch {
        println("B") // Trong runBlocking (event loop), chạy sau khi block ngoài gặp điểm suspend/kết thúc
    }
    println("C")
}
// Kết quả trong runBlocking: A -> C -> B
```

#### 2. `CoroutineStart.LAZY` (Chỉ chạy khi cần)
- **Cơ chế:** Chỉ tạo coroutine mà chưa lên lịch chạy. Coroutine chỉ bắt đầu khi gọi `start()`, `join()` hoặc `await()`.
- **Lưu ý:** Nếu tạo coroutine `LAZY` trong `coroutineScope` / `runBlocking` mà quên `start()` hoặc `cancel()`, scope cha sẽ chờ vô hạn (deadlock/treo).

```kotlin
fun main() = runBlocking {
    println("A")
    val lazyJob = launch(start = CoroutineStart.LAZY) {
        println("B")
    }
    lazyJob.start() // Hoặc lazyJob.join()
    println("C")
}
```

#### 3. `CoroutineStart.ATOMIC` (`@DelicateCoroutinesApi`)
- **Cơ chế:** Tương tự `DEFAULT`, nhưng **không thể bị hủy trước khi bắt đầu chạy**. Dù gọi `job.cancel()` ngay sau `launch(start = CoroutineStart.ATOMIC)`, coroutine vẫn đi vào body cho tới khi gặp điểm suspend đầu tiên rồi mới dừng.
- **Khi nào dùng:** API nhạy cảm (`@DelicateCoroutinesApi`), chỉ nên dùng khi cần chắc chắn coroutine vào được khối `try / finally` để giải phóng tài nguyên đã cấp phát bên ngoài.

#### 4. `CoroutineStart.UNDISPATCHED`
- **Cơ chế:** Chạy **ngay lập tức** trên **thread hiện tại** cho tới khi gặp điểm treo (*suspension point*) đầu tiên. Sau khi resume, nó sẽ tiếp tục chạy trên `Dispatcher` được định nghĩa trong `CoroutineContext`.

```kotlin
fun main() = runBlocking {
    println("Code đang chạy trên: ${Thread.currentThread().name}")

    launch(Dispatchers.Default, start = CoroutineStart.UNDISPATCHED) {
        println("Trước Suspend: ${Thread.currentThread().name}")
        delay(100) // Điểm treo (Suspension point)
        println("Sau Suspend: ${Thread.currentThread().name}")
    }
    println("Lệnh launch đã xong: ${Thread.currentThread().name}")
}
// Kết quả:
// Code đang chạy trên: main @coroutine#1
// Trước Suspend: main @coroutine#2
// Lệnh launch đã xong: main @coroutine#1
// Sau Suspend: DefaultDispatcher-worker-1 @coroutine#2
```

Nguồn: [Composing suspending functions](https://kotlinlang.org/docs/composing-suspending-functions.html), [CoroutineStart.DEFAULT](https://kotlinlang.org/api/kotlinx.coroutines/kotlinx-coroutines-core/kotlinx.coroutines/-coroutine-start/-d-e-f-a-u-l-t/).

---

## 3. Quản lý Context, Scope & Dispatchers {#senior-dispatch}

### a. Phân biệt các loại Dispatchers

- **`Dispatchers.Main`:** Chạy trên Main UI Thread của Android để cập nhật UI và các tác vụ nhẹ. Biến thể **`Dispatchers.Main.immediate`** sẽ thực thi **ngay lập tức** không qua hàng đợi nếu caller đang ở sẵn trên Main thread (giảm trễ 1 lần dispatch).
- **`Dispatchers.IO`:** Tối ưu cho **blocking I/O** (đọc/ghi file, database blocking, gọi socket/network blocking). Dùng pool thread co giãn theo nhu cầu, hạn mức song song mặc định là **`max(64, số CPU core)`** (có thể tùy chỉnh bằng system property `kotlinx.coroutines.io.parallelism` hoặc tách làn bằng `limitedParallelism(n)`).
- **`Dispatchers.Default`:** Tối ưu cho tác vụ **CPU-intensive** (sắp xếp tập dữ liệu lớn, parse JSON phức tạp, tính toán mã hóa/ảnh). Số thread tối đa mặc định bằng **số CPU core, tối thiểu là 2** (`max(2, cores)`).
- **`Dispatchers.Unconfined`:** Bắt đầu chạy trên thread hiện tại cho đến điểm suspend đầu tiên; sau đó nó sẽ **resume trên bất kỳ thread nào mà hàm suspending bên trong gọi `resume`** (ví dụ `delay()` resume trên `kotlinx.coroutines.DefaultExecutor`). Không khuyến nghị dùng cho code nghiệp vụ Android vì rất khó kiểm soát thread thực thi.

### b. `Dispatchers.IO` và `Dispatchers.Default` chia sẻ Thread Pool như thế nào?

Trên JVM, `Dispatchers.IO` và `Dispatchers.Default` **chia sẻ chung thread scheduler (`DefaultScheduler`)** nhằm tránh chi phí đổi OS thread khi chuyển ngữ cảnh giữa `Default` và `IO` (ví dụ `withContext(Dispatchers.IO)` gọi từ `Dispatchers.Default` có thể tiếp tục ngay trên cùng worker thread đó).

Để hạn chế tác vụ blocking I/O làm nghẽn (starvation) tác vụ CPU của `Default`:
- Hai dispatcher áp dụng **hạn mức song song độc lập** (CPU giới hạn theo số core; IO mặc định `max(64, cores)`, còn view `Dispatchers.IO.limitedParallelism(n)` có cơ chế elasticity riêng cho phép vượt giới hạn 64 chung mà không chiếm slot của `Default`).
- Scheduler có thể tạo thêm worker bù cho các tác vụ được đánh dấu là blocking I/O. Tuy nhiên, đây không phải cơ chế tự động phát hiện mọi lệnh blocking (nếu bạn gọi `Thread.sleep()` hay blocking I/O trực tiếp trên `Dispatchers.Default`, pool CPU vẫn bị nghẽn).

### c. Main-safety & Inject Dispatcher

`suspend` chỉ cho phép tạm ngưng, **không tự động chuyển thread**.
- Repository nên cung cấp các hàm **main-safe** (gọi từ Main thread không gây giật lag): tự dùng `withContext(Dispatchers.IO)` cho blocking I/O hoặc `withContext(Dispatchers.Default)` cho tính toán CPU nặng.
- Không bọc `withContext(Dispatchers.IO)` một cách máy móc quanh các API `suspend` đã tự main-safe sẵn (như Retrofit `suspend` hoặc Room `suspend`).
- Luôn **inject `CoroutineDispatcher`** vào Repository/UseCase thay vì hardcode `Dispatchers.IO`/`Default`, giúp unit test thay bằng `StandardTestDispatcher` / `UnconfinedTestDispatcher` để kiểm soát lịch chạy (xem [Test coroutines](../../testing/coroutines.md)).

### d. `CoroutineScope` vs `CoroutineContext`, phép `+` và cấu trúc dữ liệu bên dưới

- **`CoroutineContext`:** Là một **immutable indexed set** (tập hợp bất biến đánh chỉ mục theo `CoroutineContext.Key`) chứa các `Element` định nghĩa hành vi của coroutine: `Job`, `CoroutineDispatcher`, `CoroutineName`, `CoroutineExceptionHandler`.
- **Cấu trúc dữ liệu bên dưới:**
  - Khi rỗng: `EmptyCoroutineContext`.
  - Khi có 1 phần tử: chính `Element` đó (mỗi `Element` đều triển khai `CoroutineContext`).
  - Khi có từ 2 phần tử trở lên: **`CombinedContext(left, element)`** — một cấu trúc liên kết bất biến (dạng linked list lệch trái), trong đó mỗi `Key` chỉ xuất hiện **tối đa 1 lần**.
- **Phép cộng `+` (`operator fun plus`) làm gì?** Hợp nhất hai `CoroutineContext` thành một `CoroutineContext` mới bất biến. Nếu hai vế có phần tử **trùng `Key`**, **phần tử bên phải sẽ ghi đè phần tử bên trái**:

```kotlin
val baseContext = Dispatchers.IO + SupervisorJob() + CoroutineName("Sync")
// Trùng Key ContinuationInterceptor (Dispatcher) -> Dispatchers.Default ghi đè Dispatchers.IO
val overrideContext = baseContext + Dispatchers.Default
// Kết quả: Dispatchers.Default + SupervisorJob + CoroutineName("Sync")
```

- **`CoroutineScope`:** Là một interface chỉ chứa duy nhất một thuộc tính `val coroutineContext: CoroutineContext`. Vai trò chính của nó là **gắn vòng đời (lifecycle) của các coroutine** với một chủ thể sở hữu (*owner*) — trên Android là `viewModelScope` hoặc `lifecycleScope`.
- **Tránh `GlobalScope`:** Coroutine tạo từ `GlobalScope` không có parent `Job` gắn với màn hình/ViewModel nên không tự động hủy khi UI bị destroy, dễ gây rò rỉ bộ nhớ (memory leak), tốn tài nguyên và crash khi cập nhật UI đã hủy.

Nguồn: [Coroutine context and dispatchers — Kotlin Docs](https://kotlinlang.org/docs/coroutine-context-and-dispatchers.html).

---

## 4. Xử lý Lỗi, Hủy bỏ & Structured Concurrency {#senior-cancellation}

### a. `Job` vs `SupervisorJob` và `coroutineScope` vs `supervisorScope`

- **`Job` (Mặc định) / `coroutineScope {}`:** Áp dụng nguyên tắc *all-or-nothing*. Nếu một child coroutine thất bại (ném exception ngoài `CancellationException`), lỗi lan lên cha và **hủy toàn bộ các child sibling còn lại**.
- **`SupervisorJob` / `supervisorScope {}`:** Cô lập lỗi theo từng nhánh — một child thất bại sẽ **không làm hủy cha và các sibling khác**. Phù hợp khi chạy nhiều tác vụ độc lập (ví dụ tải đồng thời các widget độc lập trên dashboard).

> **Hai cạm bẫy kinh điển với `SupervisorJob` / `supervisorScope`:**
> 1. **Không truyền `SupervisorJob()` trực tiếp vào builder con** như `viewModelScope.launch(SupervisorJob()) { ... }` — làm vậy sẽ **tạo một `SupervisorJob` không có parent**, cắt đứt structured concurrency khiến coroutine đó **không bị hủy** khi `viewModelScope` bị clear! Hãy dùng `supervisorScope { ... }` bên trong hoặc gắn `SupervisorJob()` vào chính `CoroutineScope`.
> 2. **`supervisorScope` không tự nuốt lỗi từ `await()`:** Nếu gọi `deferred.await()` mà `deferred` fail, `await()` vẫn ném exception; và nếu exception thoát ra khỏi **chính thân `supervisorScope`**, toàn bộ scope vẫn thất bại và hủy các child khác. Muốn đạt *partial success*, hãy xử lý lỗi dự kiến ngay trong từng nhánh.

### b. `try/catch` vs `CoroutineExceptionHandler` (CEH)

- **`try/catch`:** Dùng để bắt các lỗi nghiệp vụ/dự kiến (như `IOException`) bên trong coroutine hoặc quanh suspend function. Khi bắt `Exception` rộng (hoặc dùng `runCatching`), **bắt buộc phải ném lại `CancellationException`** để không phá vỡ cơ chế hủy coroutine:

```kotlin
suspend fun load(): DomainResult = try {
    DomainResult.Success(api.load())
} catch (cancelled: CancellationException) {
    throw cancelled // Không bao giờ nuốt CancellationException!
} catch (error: IOException) {
    DomainResult.NetworkError(error)
}
```
*(Trong ví dụ trên, `DomainResult` là sealed type do ứng dụng định nghĩa để tách lỗi dự kiến khỏi lỗi lập trình.)*

- **`CoroutineExceptionHandler` (CEH):** Lớp bảo vệ cuối cùng để log/xử lý các *uncaught exceptions* thay vì làm crash tiến trình. Cần nhớ **2 quy tắc bắt buộc**:
  1. **Vị trí gắn:** CEH chỉ hoạt động khi được gắn vào **root coroutine** (hoặc child trực tiếp của một scope dùng `SupervisorJob`). Gắn CEH vào một child coroutine bên trong `Job` thường sẽ bị bỏ qua vì lỗi luôn được chuyển lên parent xử lý.
  2. **Không bắt lỗi từ root `async`:** Root `async` đóng gói exception bên trong `Deferred` và chỉ ném ra khi caller gọi `await()`, nên CEH không được kích hoạt.

```kotlin
val handler = CoroutineExceptionHandler { _, throwable ->
    println("Uncaught: $throwable")
}

// ĐÚNG: gắn CEH ở root scope / root launch
val scope = CoroutineScope(SupervisorJob() + handler)
scope.launch {
    error("Boom!") // CEH sẽ bắt được lỗi này
}
```

### c. Cancellation có tính hợp tác (Cooperative Cancellation)

Hủy một coroutine (`job.cancel()`) không "giết ngang" thread như `Thread.stop()`. Coroutine chỉ dừng khi nó **chủ động hợp tác**:
- Mọi hàm `suspend` trong `kotlinx.coroutines` (`delay`, `yield`, `withContext`...) đều tự kiểm tra trạng thái hủy và ném `CancellationException`.
- Với vòng lặp tính toán CPU dài không chứa điểm suspend, cần chủ động gọi `ensureActive()` (hoặc kiểm tra `isActive`) ở mỗi bước lặp.
- `CancellationException` là tín hiệu điều khiển bình thường: bị `CoroutineExceptionHandler` bỏ qua và **không** làm hủy parent hay sibling.

Nguồn: [Exception handling](https://kotlinlang.org/docs/exception-handling.html), [Cancellation and timeouts](https://kotlinlang.org/docs/cancellation-and-timeouts.html). Xem phân tích chuyên sâu và bài toán dashboard thực tế tại [Structured concurrency và partial failure](./structured-concurrency.md).

---

## 5. Các kịch bản Android thực tế

### 5.1. Gọi 2 API song song
Dùng `coroutineScope` kết hợp `async` để hai request chạy đồng thời nhưng vẫn tuân thủ structured concurrency (nếu một request lỗi hoặc scope cha bị hủy, request còn lại tự động bị hủy theo):

```kotlin
suspend fun loadData(): Pair<User, Settings> = coroutineScope {
    val userDeferred = async { getUser() }
    val settingsDeferred = async { getSettings() }
    Pair(userDeferred.await(), settingsDeferred.await())
}
```
*(Nếu nghiệp vụ cho phép một API lỗi vẫn hiển thị dữ liệu của API kia — partial success — xem mẫu thiết kế tại [Structured concurrency](./structured-concurrency.md#partial-success).)*

### 5.2. Đang gọi API mà user nhấn Back — tránh leak & tốn băng thông
- Chọn scope theo đúng **owner của công việc**:
  - `viewModelScope` chỉ bị hủy khi `ViewModel` thực sự bị `onCleared()` (sống qua configuration change như xoay màn hình, bị hủy khi user nhấn Back thoát màn hình).
  - Tác vụ gắn với View (ví dụ collect Flow để cập nhật UI) cần theo View lifecycle bằng `repeatOnLifecycle` (tránh `launchWhenStarted` đã deprecated vì chỉ suspend chứ không hủy producer khi vào background).
  - Tác vụ cần sống tiếp ngay cả khi rời màn hình hoặc mất process cần owner dài hơn (ví dụ `WorkManager` — xem [Background work](../../android-core/background-work.md)).
- Retrofit `suspend` API có hỗ trợ hủy HTTP call khi coroutine bị cancel. Tuy nhiên, **hủy phía client không bảo đảm server sẽ rollback** thao tác ghi (POST/PUT) nếu server đã nhận và xử lý request.

### 5.3. Tránh gọi API trùng lặp khi user spam "Refresh"

Tùy yêu cầu nghiệp vụ, chọn một trong 3 chính sách (policy) rõ ràng:

#### Cách 1: Bỏ qua khi đang `Loading` (Drop while in-flight)
Phù hợp cho nút Refresh / Submit thanh toán (không muốn chạy lại yêu cầu khi yêu cầu cũ chưa xong).
- **Lưu ý quan trọng:** Cập nhật `_uiState.value = UiState.Loading` **ngay trước khi `launch`** trên Main thread để tránh race condition khi 2 cú click đến quá sát nhau, và luôn có `try / catch` để không bị kẹt ở `Loading` vĩnh viễn khi API lỗi.

```kotlin
fun refreshData() {
    if (_uiState.value is UiState.Loading) return
    _uiState.value = UiState.Loading // Set ngay lập tức trên Main thread trước khi launch

    viewModelScope.launch {
        try {
            val result = repository.getData()
            _uiState.value = UiState.Success(result)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (e: IOException) {
            _uiState.value = UiState.Error(e.message ?: "Network error")
        }
    }
}
```

#### Cách 2: Hủy Job cũ, giữ lần gọi mới nhất (Cancel previous)
Phù hợp cho **Search Bar** hoặc bộ lọc (filter), nơi người dùng luôn cần kết quả của thao tác sau cùng.

```kotlin
private var refreshJob: Job? = null

fun refreshData() {
    refreshJob?.cancel()
    refreshJob = viewModelScope.launch {
        val result = repository.getData()
        _uiState.value = UiState.Success(result)
    }
}
```

#### Cách 3: Reactive Throttling bằng Flow (`throttleFirst`)
Tách riêng logic lọc spam sự kiện UI khỏi logic gọi API. Nên dùng đồng hồ đơn điệu (`TimeSource.Monotonic` hoặc `SystemClock.elapsedRealtime()`) thay vì `System.currentTimeMillis()` để không bị ảnh hưởng khi đồng hồ hệ thống đổi giờ.

```kotlin
fun <T> Flow<T>.throttleFirst(windowDuration: Duration): Flow<T> = flow {
    var lastMark: TimeMark? = null
    collect { value ->
        val mark = lastMark
        if (mark == null || mark.elapsedNow() >= windowDuration) {
            lastMark = TimeSource.Monotonic.markNow()
            emit(value)
        }
    }
}

// Sử dụng trong ViewModel
private val clickFlow = MutableSharedFlow<Unit>(extraBufferCapacity = 1)

init {
    clickFlow
        .throttleFirst(500.milliseconds) // Chặn spam click trong cửa sổ 0.5s
        .onEach { performRefresh() }
        .launchIn(viewModelScope)
}

fun onRefreshClick() {
    clickFlow.tryEmit(Unit)
}
```

> **Lưu ý:** `throttleFirst(500ms)` chỉ chặn các cú click lặp trong 500ms đầu. Nếu request `performRefresh()` mất 3 giây và user bấm lại ở giây thứ 1, click mới vẫn lọt qua — vì vậy với thao tác gọi mạng lâu, cần kết hợp thêm Cách 1 (`Loading` guard) hoặc dùng `collectLatest` / Cách 2 tùy hành vi mong muốn.

---

## 6. Ghi chú nhanh về Flow Sharing & Mất dữ liệu {#senior-sharing}

Khi dùng Coroutines cùng `StateFlow` / `SharedFlow` trên Android, có 3 lưu ý dễ gây bug ở môi trường production (xem phân tích đầy đủ tại [Flow theo lifecycle](./flow-lifecycle.md)):
- **`stateIn(..., WhileSubscribed(5_000), initial)`** dừng upstream sau 5 giây khi không còn subscriber (giúp sống qua rotation), nhưng replay cache mặc định vẫn giữ giá trị cuối cùng; muốn reset cache cần cấu hình `replayExpirationMillis`.
- **`conflate()`** bỏ qua các giá trị trung gian khi consumer xử lý chậm — phù hợp với thanh tiến trình (progress) nhưng **không phù hợp** cho các sự kiện cần xử lý từng lệnh một (như lệnh giao dịch).
- **`SharedFlow(replay = 0)`** sẽ làm rơi event nếu phát ra khi chưa có subscriber; tăng `extraBufferCapacity` **không** lưu trữ hộ cho subscriber chưa đăng ký.

Nguồn: [WhileSubscribed](https://kotlinlang.org/api/kotlinx.coroutines/kotlinx-coroutines-core/kotlinx.coroutines.flow/-sharing-started/-companion/-while-subscribed.html), [SharedFlow](https://kotlinlang.org/api/kotlinx.coroutines/kotlinx-coroutines-core/kotlinx.coroutines.flow/-shared-flow/).

---

[Luyện quiz](/quiz) · [Test coroutines](../../testing/coroutines.md)

## Đọc sâu và thực hành

[Structured concurrency và partial failure](./structured-concurrency.md) · [Flow theo lifecycle](./flow-lifecycle.md).

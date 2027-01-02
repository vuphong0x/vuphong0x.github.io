---
title: Kotlin Coroutines
sidebar_position: 2
mdx:
  format: mdx
---

import {
  LightweightThreadDemo,
  CoroutinesMechanismDemo,
  LaunchAsyncStartDemo,
  JobSupervisorDemo,
} from '@site/src/components/coroutines/CoroutinesVisuals';

# Kotlin Coroutines

Coroutine là cơ chế xử lý bất đồng bộ trong Kotlin, cho phép viết code async theo luồng tuần tự và quản lý vòng đời tác vụ chặt chẽ.

Đọc thêm: [Structured concurrency và partial failure](./structured-concurrency.md), [Flows](./flows.md), [Flow theo lifecycle](./flow-lifecycle.md), [Test coroutines](../../testing/coroutines.md).

## 1. Bản chất của "Lightweight Thread" và `suspend` function

**a. Lightweight Thread**

Coroutine thường được ví là **"lightweight thread" (luồng siêu nhẹ)** vì nó cho cảm giác chạy nhiều tác vụ đồng thời giống như thread, nhưng thực chất **không tạo thêm OS Thread mới** mà nhẹ hơn rất nhiều về cả bộ nhớ lẫn chi phí chuyển đổi.

Cụ thể, mỗi OS Thread cần một vùng nhớ stack riêng (khoảng 1 MB) và mỗi lần hệ điều hành chuyển qua lại giữa các thread (*context switching*) đều tốn chi phí CPU, nên tạo hàng nghìn thread cùng lúc rất dễ ngốn RAM hoặc làm chậm ứng dụng. Ngược lại, mỗi coroutine chỉ là một object gọn nhẹ trên JVM Heap (~vài trăm byte); hàng nghìn coroutine có thể luân phiên dùng chung một vài OS Thread có sẵn trong pool nhờ **Dispatcher** điều phối.

Để ít OS Thread vẫn gánh được rất nhiều coroutine như vậy, cốt lõi nằm ở cơ chế **tạm ngưng (*suspend*)**: khi gặp lệnh chờ I/O hoặc `delay()`, coroutine không khóa cứng thread (*block*) như cách truyền thống. Thay vào đó, nó lưu trạng thái hiện tại ra Heap rồi **trả thread lại ngay** cho coroutine khác chạy tiếp; khi dữ liệu sẵn sàng, coroutine mới được đánh thức (*resume*) để chạy nốt trên một thread rảnh trong pool.

<LightweightThreadDemo />

**b. Bản chất `suspend` function: CPS và State Machine**

Khi viết:

```kotlin
suspend fun getUser(id: String): User
```

Kotlin Compiler biến nó thành hàm thường với thêm tham số `Continuation` ở cuối (CPS - Continuation-Passing Style):

```kotlin
// Trả về Any? vì kết quả có thể là User hoặc cờ COROUTINE_SUSPENDED
fun getUser(id: String, continuation: Continuation<User>): Any?
```

`Continuation` đóng vai trò như callback lưu `CoroutineContext`, bước hiện tại (`label`) và các biến cục bộ cần dùng lại sau điểm suspend. Bên trong hàm có nhiều điểm suspend, compiler sinh ra một State Machine chạy theo `label`: khi tạm ngưng nó lưu `label` tiếp theo rồi `return COROUTINE_SUSPENDED`; lúc có kết quả, hệ thống gọi `resumeWith(result)` để quay lại đúng `label` đó.

<CoroutinesMechanismDemo />

```kotlin
interface Continuation<in T> {
    val context: CoroutineContext
    fun resumeWith(result: Result<T>)
}

// Mã giả State Machine cho:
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
        var user: String? = null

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
                sm.result.getOrThrow()
                println("Bắt đầu")
                sm.label = 1
                val res = api.getUser(sm)
                if (res === COROUTINE_SUSPENDED) return COROUTINE_SUSPENDED
                sm.result = Result.success(res)
            }
            1 -> {
                val user = sm.result.getOrThrow() as String
                println("Đã có user: $user")
                sm.user = user
                sm.label = 2
                val res = api.getFriends(user, sm)
                if (res === COROUTINE_SUSPENDED) return COROUTINE_SUSPENDED
                sm.result = Result.success(res)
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

Tham khảo: [Coroutines basics](https://kotlinlang.org/docs/coroutines-basics.html).

## 2. `launch`, `async`, `withContext` và `CoroutineStart`

**So sánh `launch`, `async` và `withContext`**

| Hàm | Trả về | Dùng khi | Exception |
|-----|--------|----------|-----------|
| `launch` | `Job` | Chạy tác vụ không cần giá trị trả về | Ném thẳng lên parent / `CoroutineExceptionHandler` |
| `async` | `Deferred<T>` | Chạy song song và lấy kết quả bằng `await()` | Root `async` giữ lỗi tới khi `await()`; child `async` trong `coroutineScope` vẫn báo lỗi lên parent ngay khi fail |
| `withContext` | `T` | Đổi Dispatcher tuần tự, không tạo coroutine song song mới | Ném thẳng ra caller như hàm thường |

```kotlin
suspend fun readConfig(file: File): String = withContext(Dispatchers.IO) {
    file.readText()
}
```

Nếu cần gọi hàm `suspend` ngắn trong `finally` để dọn dẹp khi coroutine đã bị hủy, có thể dùng `withContext(NonCancellable)`, nhưng không dùng nó để che tác vụ nghiệp vụ khỏi cancellation.

**Q: Khi gọi `launch` hoặc `async`, code bên trong có chạy ngay lập tức không?**

Phụ thuộc vào `CoroutineStart` và `Dispatcher`. Với `CoroutineStart.DEFAULT`, coroutine chạy theo quy tắc của dispatcher: có thể phải xếp hàng đợi dispatch, hoặc chạy ngay nếu dispatcher không cần dispatch (như `Dispatchers.Main.immediate` khi đang ở sẵn trên Main thread). Vì vậy đừng mặc định mọi `launch` đều chạy sau dòng code bên dưới nó.

1. **`CoroutineStart.DEFAULT` (mặc định):** Lên lịch theo dispatcher hiện tại. Nếu gọi `job.cancel()` ngay sau `launch`, coroutine có thể bị hủy trước khi chạy dòng đầu tiên. Trong ví dụ `runBlocking` (dùng event loop), `launch` chạy sau `println("C")`:

```kotlin
fun main() = runBlocking {
    println("A")
    launch {
        println("B")
    }
    println("C")
}
// Output: A -> C -> B
```

2. **`CoroutineStart.LAZY`:** Chỉ tạo coroutine, chưa lên lịch chạy. Phải gọi `start()`, `join()` hoặc `await()` mới bắt đầu. Nếu tạo `LAZY` trong `runBlocking` / `coroutineScope` mà quên gọi `start()` hoặc `cancel()`, scope cha sẽ chờ mãi không kết thúc.

```kotlin
fun main() = runBlocking {
    println("A")
    val lazyJob = launch(start = CoroutineStart.LAZY) {
        println("B")
    }
    lazyJob.start()
    println("C")
}
```

3. **`CoroutineStart.ATOMIC` (`@DelicateCoroutinesApi`):** Lên lịch qua dispatcher giống `DEFAULT`, nhưng không thể bị hủy trước khi vào thân coroutine. Dù gọi `job.cancel()` ngay sau `launch`, nó vẫn chạy đến suspension point đầu tiên rồi mới dừng. Chỉ nên dùng khi bắt buộc phải vào được khối `try / finally` để dọn tài nguyên.

4. **`CoroutineStart.UNDISPATCHED`:** Chạy ngay trên thread hiện tại cho đến suspension point đầu tiên. Sau khi resume, nó mới chuyển sang chạy trên Dispatcher khai báo trong context.

```kotlin
fun main() = runBlocking {
    println("Main: ${Thread.currentThread().name}")

    launch(Dispatchers.Default, start = CoroutineStart.UNDISPATCHED) {
        println("Trước suspend: ${Thread.currentThread().name}")
        delay(100)
        println("Sau suspend: ${Thread.currentThread().name}")
    }
    println("Sau launch: ${Thread.currentThread().name}")
}
// Main: main @coroutine#1
// Trước suspend: main @coroutine#2
// Sau launch: main @coroutine#1
// Sau suspend: DefaultDispatcher-worker-1 @coroutine#2
```

Tham khảo: [Composing suspending functions](https://kotlinlang.org/docs/composing-suspending-functions.html), [CoroutineStart.DEFAULT](https://kotlinlang.org/api/kotlinx.coroutines/kotlinx-coroutines-core/kotlinx.coroutines/-coroutine-start/-d-e-f-a-u-l-t/).

<LaunchAsyncStartDemo />

## 3. Quản lý Context, Scope và Dispatchers {#senior-dispatch}

**Q: Phân biệt `Main`, `IO`, `Default`, `Unconfined`?**

- `Dispatchers.Main`: Chạy trên Main UI thread của Android để cập nhật UI. Biến thể `Dispatchers.Main.immediate` chạy luôn không cần dispatch lại nếu đang ở sẵn trên Main thread.
- `Dispatchers.IO`: Dùng cho blocking I/O (file, database blocking, socket). Pool mở rộng theo nhu cầu với giới hạn mặc định là `max(64, số CPU core)`.
- `Dispatchers.Default`: Dùng cho tác vụ nặng CPU (sort list lớn, parse JSON phức tạp, tính toán). Số thread tối đa mặc định bằng `max(2, số CPU core)`.
- `Dispatchers.Unconfined`: Chạy ngay trên thread gọi cho tới điểm suspend đầu tiên, sau đó resume trên bất kỳ thread nào mà hàm suspending bên trong gọi `resume` (ví dụ `delay()` resume trên `DefaultExecutor`). Ít dùng trong code ứng dụng Android vì khó kiểm soát thread.

**Q: `Dispatchers.IO` và `Dispatchers.Default` dùng chung thread pool, làm sao tránh IO làm nghẽn CPU?**

Hai dispatcher chia sẻ chung `DefaultScheduler` (nên chuyển giữa `Default` và `IO` ít tốn công đổi OS thread) nhưng tách riêng hạn mức song song. `Default` giới hạn theo số CPU core, còn `IO` có giới hạn riêng (`max(64, cores)`) và các view `limitedParallelism(n)` trên `IO` có cơ chế co giãn độc lập. Scheduler tạo thêm worker bù cho các task được đánh dấu là blocking, nhưng nếu bạn gọi thẳng blocking I/O hoặc `Thread.sleep()` trên `Dispatchers.Default`, pool CPU vẫn bị nghẽn bình thường.

**Main-safety và Inject Dispatcher:** Từ khóa `suspend` chỉ cho phép tạm ngưng, không tự chuyển thread. Repository nên để các hàm của mình main-safe (tự bọc `withContext(Dispatchers.IO)` cho blocking I/O hoặc `Default` cho CPU work), còn các hàm `suspend` của Retrofit/Room vốn đã main-safe thì không cần bọc thêm `Dispatchers.IO` một cách máy móc. Nên inject `CoroutineDispatcher` từ ngoài vào để unit test kiểm soát được lịch chạy.

**Q: `CoroutineScope` khác `CoroutineContext` thế nào? Phép `+` làm gì và cấu trúc dữ liệu bên dưới là gì?**

`CoroutineContext` là một **immutable indexed set** gồm các phần tử định nghĩa hành vi của coroutine: `Job`, `CoroutineDispatcher`, `CoroutineName`, `CoroutineExceptionHandler`, mỗi loại định danh bởi một `CoroutineContext.Key`.

Bên dưới nó là một cấu trúc liên kết bất biến: khi rỗng là `EmptyCoroutineContext`, có 1 phần tử là chính `Element` đó, từ 2 phần tử trở lên là `CombinedContext(left, element)` (dạng linked list lệch trái, mỗi `Key` chỉ xuất hiện tối đa 1 lần). Phép cộng `+` ghép hai `CoroutineContext` thành một context mới; nếu trùng `Key`, **phần tử bên phải ghi đè phần tử bên trái**:

```kotlin
val ctx = Dispatchers.IO + SupervisorJob() + CoroutineName("Sync")
val updated = ctx + Dispatchers.Default
// Kết quả: Dispatchers.Default + SupervisorJob + CoroutineName("Sync")
```

`CoroutineScope` là một interface chỉ có duy nhất `val coroutineContext: CoroutineContext`, dùng để gắn vòng đời coroutine với owner của nó (trên Android là `viewModelScope`, `lifecycleScope`). Tránh dùng `GlobalScope` vì không gắn với lifecycle của màn hình hay ViewModel, dễ leak bộ nhớ và crash khi UI đã hủy.

Tham khảo: [Coroutine context and dispatchers](https://kotlinlang.org/docs/coroutine-context-and-dispatchers.html).

## 4. Xử lý lỗi và Hủy bỏ (Cancellation) {#senior-cancellation}

**Q: `Job` khác `SupervisorJob` thế nào? `coroutineScope` khác `supervisorScope` ra sao?**

Với `Job` mặc định (và `coroutineScope {}`), một child coroutine lỗi sẽ hủy parent và kéo theo toàn bộ các child còn lại (*all-or-nothing*). Với `SupervisorJob` (và `supervisorScope {}`), lỗi ở một child không lan sang parent hay các sibling khác, phù hợp khi nhiều tác vụ chạy độc lập.

Có hai lỗi rất hay gặp:
1. Viết `viewModelScope.launch(SupervisorJob()) { ... }` sẽ tạo một `SupervisorJob` mồ côi, cắt đứt quan hệ cha-con khiến coroutine không bị hủy khi `viewModelScope` bị clear. Thay vào đó, gắn `SupervisorJob()` vào `CoroutineScope` hoặc dùng `supervisorScope { ... }`.
2. `supervisorScope` chỉ cô lập lỗi giữa các child, không tự bắt exception khi gọi `deferred.await()`. Nếu exception thoát ra khỏi chính block `supervisorScope`, toàn bộ scope vẫn fail và hủy các child đang chạy.

<JobSupervisorDemo />

**Q: Handle exception đúng cách trong Coroutine như thế nào?**

Dùng `try / catch` cho các lỗi dự kiến (như `IOException`). Khi bắt `Exception` rộng hoặc dùng `runCatching`, phải kiểm tra và **ném lại `CancellationException`** để không nuốt tín hiệu hủy:

```kotlin
suspend fun load(): DomainResult = try {
    DomainResult.Success(api.load())
} catch (cancelled: CancellationException) {
    throw cancelled
} catch (error: IOException) {
    DomainResult.NetworkError(error)
}
```

`CoroutineExceptionHandler` (CEH) chỉ là lưới đỡ cuối cùng cho uncaught exception. Nó có hai giới hạn bắt buộc nhớ:
- Chỉ hoạt động khi gắn vào **root coroutine** (hoặc child trực tiếp của scope dùng `SupervisorJob`). Gắn CEH vào child của `Job` thường sẽ bị bỏ qua.
- Không bắt được lỗi của **root `async`**, vì `async` giữ exception trong `Deferred` cho tới lúc gọi `await()`.

```kotlin
val handler = CoroutineExceptionHandler { _, e -> println("Uncaught: $e") }
val scope = CoroutineScope(SupervisorJob() + handler)
scope.launch { error("Boom!") } // CEH bắt được
```

**Cancellation có tính hợp tác:** `job.cancel()` không ép dừng thread ngay lập tức. Các hàm `suspend` chuẩn của `kotlinx.coroutines` (`delay`, `yield`...) tự kiểm tra cancellation; còn với vòng lặp tính toán CPU không gọi suspend, ta phải chủ động gọi `ensureActive()` hoặc kiểm tra `isActive`. `CancellationException` bị CEH bỏ qua và không làm hủy parent.

Tham khảo: [Exception handling](https://kotlinlang.org/docs/exception-handling.html), [Cancellation and timeouts](https://kotlinlang.org/docs/cancellation-and-timeouts.html). Đọc sâu thêm tại [Structured concurrency và partial failure](./structured-concurrency.md).

## 5. Các kịch bản gọi API trên Android

**1. Gọi 2 API song song**

```kotlin
suspend fun loadData(): Pair<User, Settings> = coroutineScope {
    val user = async { getUser() }
    val settings = async { getSettings() }
    Pair(user.await(), settings.await())
}
```

Nếu muốn một API lỗi nhưng dữ liệu API kia vẫn hiển thị được (*partial success*), xem mẫu ở [Structured concurrency](./structured-concurrency.md#partial-success).

**2. User nhấn Back khi đang gọi API**

Chọn scope theo đúng owner của công việc. `viewModelScope` sống qua rotation và chỉ bị hủy khi `ViewModel` thực sự clear (ví dụ user Back thoát màn hình). Việc collect dữ liệu cập nhật View nên theo View lifecycle bằng `repeatOnLifecycle` (tránh `launchWhenStarted` đã deprecated vì chỉ suspend chứ không hủy producer lúc vào background). Tác vụ cần sống tiếp khi rời màn hình hoặc mất process thì giao cho `WorkManager` (xem [Background work](../../android-core/background-work.md)).

Retrofit `suspend` hỗ trợ hủy HTTP call khi coroutine bị cancel, nhưng hủy ở client không có nghĩa server sẽ rollback thao tác đã nhận.

**3. Tránh gọi API trùng lặp khi user spam nút Refresh**

Tùy màn hình, chọn 1 trong 3 cách:

1. **Bỏ qua khi đang `Loading`:** Set `_uiState.value = UiState.Loading` **trước khi `launch`** trên Main thread để tránh 2 cú click sát nhau cùng lọt qua điều kiện, và bọc `try / catch` để không bị kẹt ở `Loading` khi request lỗi.

```kotlin
fun refreshData() {
    if (_uiState.value is UiState.Loading) return
    _uiState.value = UiState.Loading

    viewModelScope.launch {
        try {
            val result = repository.getData()
            _uiState.value = UiState.Success(result)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (e: IOException) {
            _uiState.value = UiState.Error(e.message ?: "Network error")
        } catch (e: HttpException) {
            _uiState.value = UiState.Error("HTTP ${e.code()}")
        }
        // Các lỗi bất ngờ khác (nếu không thuộc contract UI) để fail-fast ở tầng test/crashlytics;
        // hoặc chuyển repository trả về sealed Result để không bao giờ sót trạng thái Loading.
    }
}
```

2. **Hủy Job cũ (phù hợp Search Bar):** Giữ tham chiếu `Job`, mỗi lần bấm mới thì `cancel()` Job cũ rồi gọi lại.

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

3. **Throttle bằng Flow:** Chặn click lặp trong một khoảng thời gian bằng `TimeSource.Monotonic` (tránh `System.currentTimeMillis()` vì có thể nhảy giờ khi hệ thống đổi đồng hồ).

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

private val clickFlow = MutableSharedFlow<Unit>(extraBufferCapacity = 1)

init {
    clickFlow
        .throttleFirst(500.milliseconds)
        .onEach { performRefresh() }
        .launchIn(viewModelScope)
}

fun onRefreshClick() {
    clickFlow.tryEmit(Unit)
}
```

Cách 3 chỉ lọc spam click trong 500ms đầu. Nếu request chạy mất 3 giây và user bấm lại ở giây thứ 1 thì lệnh mới vẫn đi qua, nên với request lâu thường kết hợp thêm cách 1 hoặc cách 2.

## 6. Ghi chú thêm về Flow sharing và mất dữ liệu {#senior-sharing}

- `stateIn(..., WhileSubscribed(5_000), initial)` dừng upstream sau 5 giây khi hết subscriber, nhưng replay cache mặc định vẫn giữ giá trị cũ; muốn xóa cache thì cấu hình thêm `replayExpirationMillis`.
- `conflate()` bỏ giá trị trung gian khi consumer chậm (hợp với progress, không hợp với lệnh giao dịch cần chạy từng lệnh).
- `SharedFlow` với `replay = 0` sẽ mất event lúc không có subscriber; `extraBufferCapacity` không lưu hộ subscriber chưa đăng ký.

Tham khảo: [WhileSubscribed](https://kotlinlang.org/api/kotlinx.coroutines/kotlinx-coroutines-core/kotlinx.coroutines.flow/-sharing-started/-companion/-while-subscribed.html), [SharedFlow](https://kotlinlang.org/api/kotlinx.coroutines/kotlinx-coroutines-core/kotlinx.coroutines.flow/-shared-flow/).

[Luyện quiz](/quiz) · [Test coroutines](../../testing/coroutines.md)

## Đọc sâu và thực hành

[Structured concurrency và partial failure](./structured-concurrency.md) · [Flow theo lifecycle](./flow-lifecycle.md).

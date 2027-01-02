---
title: Test Coroutines & StateFlow
mdx:
  format: mdx
---

import { CoroutinesTestDispatcherDemo } from '@site/src/components/testing/TestingVisuals';

# Test Coroutines và StateFlow

Test nên kiểm tra hành vi người dùng/contract: state cuối đúng, cancellation được giữ, retry không tạo side effect trùng. Tránh dùng `Thread.sleep()` để chờ một lịch chạy không kiểm soát được.

## Virtual time và dispatcher {#virtual-time}

`runTest` kiểm soát virtual time qua `TestCoroutineScheduler`. Công việc chạy trên IO/Default thật không tự tham gia scheduler này. Inject dispatcher; các TestDispatcher phối hợp cần dùng chung scheduler.

```kotlin
class DelayedGreeting(private val dispatcher: CoroutineDispatcher) {
    suspend fun load(): String = withContext(dispatcher) {
        delay(1_000)
        "Hello"
    }
}

class DelayedGreetingTest {
    @Test
    fun returnsGreeting() = runTest {
        val loader = DelayedGreeting(StandardTestDispatcher(testScheduler))
        assertEquals("Hello", loader.load())
    }
}
```

- **`StandardTestDispatcher` vs `UnconfinedTestDispatcher`:** `StandardTestDispatcher` xếp coroutine mới vào hàng đợi (cần `runCurrent()`/`advanceUntilIdle()` để chạy, phù hợp khi cần assert trạng thái trung gian như `Loading`); `UnconfinedTestDispatcher` chạy ngay lập tức tới điểm suspend đầu tiên (tiện cho collector đơn giản nhưng dễ bỏ sót bước trung gian).
- **`runCurrent()`, `advanceTimeBy()` và `advanceUntilIdle()`:** `runCurrent()` chạy công việc sẵn sàng tại mốc hiện tại; `advanceTimeBy(1_000)` tiến virtual time nhưng **không tự chạy task được schedule đúng tại mốc `t + 1_000`**, cần gọi thêm `runCurrent()` (đây là bẫy rất hay gặp từ `kotlinx-coroutines-test` 1.6+); `advanceUntilIdle()` chạy tới khi hết task trên scheduler. Khi code dùng `viewModelScope`, thay Main bằng test dispatcher (xem `MainDispatcherRule` tại [Unit test](./junit.md)) và luôn reset trong cleanup.

<CoroutinesTestDispatcherDemo />

Nguồn: [Testing Kotlin coroutines](https://developer.android.com/kotlin/coroutines/test).

## stateIn và subscriber {#stateflow-test}

StateFlow có conflation; không mặc định mọi collector sẽ thấy mọi state trung gian. Assert state tại thời điểm phù hợp. Với `stateIn(WhileSubscribed)`, cần collector để upstream bắt đầu, dù test chỉ đọc `.value`.

```kotlin
@OptIn(ExperimentalCoroutinesApi::class)
@Test
fun sharesLatestValue() = runTest {
    val source = MutableStateFlow(0)
    val state = source.stateIn(
        backgroundScope,
        SharingStarted.WhileSubscribed(5_000),
        -1,
    )
    backgroundScope.launch(UnconfinedTestDispatcher(testScheduler)) {
        state.collect {}
    }
    runCurrent()
    source.value = 42
    runCurrent()
    assertEquals(42, state.value)
}
```

`backgroundScope` được hủy khi test kết thúc, tránh chờ collector vô hạn. Để kiểm tra timeout của `WhileSubscribed(5_000)`, hủy job collector rồi gọi `advanceTimeBy(5_000); runCurrent()` và xác nhận fake upstream đã nhận tín hiệu stop. Với chuỗi nhiều emission (`Loading -> Success`) hoặc `SharedFlow(replay = 0)`, thư viện **Turbine** (`flow.test { assertEquals(Loading, awaitItem()); ... }`) giúp kiểm tra thứ tự gọn và rõ hơn. Trong test ViewModel, dùng fake repository phát dữ liệu kiểm soát được và kết thúc scope do test sở hữu.

Nguồn: [Testing Kotlin flows](https://developer.android.com/kotlin/flow/test).

## Test failure case có ý nghĩa

| Trường hợp | Điều cần chứng minh |
| --- | --- |
| Parent bị cancel | Child kết thúc; không biến cancellation thành lỗi network |
| Một request độc lập fail | Request khác vẫn trả kết quả nếu contract cho phép |
| Timeout sau remote commit | Retry cùng ID không tạo dữ liệu trùng |
| Room upgrade | Schema và dữ liệu cũ đúng sau migration |
| UI bị recreate/mất process | Khôi phục đúng từ ID và dữ liệu persist |

[State recovery](../android-core/state-recovery.md#verify-restoration) · [Offline-first](../data/offline-first.md) · [Quiz](/quiz)

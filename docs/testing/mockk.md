---
title: MockK trong Unit Test Kotlin
---

# MockK trong Unit Test Kotlin

MockK là thư viện mocking viết riêng cho Kotlin, hỗ trợ tốt `final` class mặc định, `suspend` function, extension function và `object` mà không cần mở `open` như Mockito cũ.

## 1. Khởi tạo, Stubbing (`every` / `coEvery`) và Verify

Thay vì tự gọi `MockKAnnotations.init(this)` thủ công, có thể dùng `MockKRule(this)` (JUnit 4) hoặc `@ExtendWith(MockKExtension::class)` (JUnit 5) để tự động khởi tạo và dọn dẹp mock:

```kotlin
class GetUserNameUseCaseTest {
    @get:Rule
    val mockkRule = MockKRule(this)

    @MockK
    private lateinit var repository: UserRepository

    @Test
    fun `returns user name when repository succeeds`() = runTest {
        coEvery { repository.fetchUser("123") } returns User(id = "123", name = "Phong")
        val useCase = GetUserNameUseCase(repository)

        val name = useCase("123")

        assertEquals("Phong", name)
        coVerify(exactly = 1) { repository.fetchUser("123") }
    }
}
```

- Với hàm thường: dùng `every { ... }` và `verify { ... }`.
- Với hàm `suspend`: bắt buộc dùng **`coEvery { ... }`** và **`coVerify { ... }`**.
- Với hàm trả về `Unit`: dùng `every { analytics.track(any()) } just Runs` (hoặc `justRun { analytics.track(any()) }`).

## 2. `relaxed = true` vs `relaxUnitFun = true`

- **`mockk<Repo>()` (strict mặc định):** Bất kỳ hàm nào gọi mà chưa stub sẽ ném `MockKException`. An toàn nhất vì phát hiện ngay tương tác ngoài dự kiến.
- **`mockk<Repo>(relaxUnitFun = true)`:** Chỉ tự bỏ qua các hàm trả về `Unit` (như logger, analytics), vẫn bắt lỗi nếu gọi hàm có giá trị trả về mà chưa stub. Đây thường là lựa chọn cân bằng nhất.
- **`mockk<Repo>(relaxed = true)`:** Tự trả về giá trị rỗng (`0`, `""`, `emptyList()`, object rỗng) cho mọi hàm chưa stub. Tiện nhưng **dễ che giấu bug** (ví dụ hàm trả `Boolean` ngầm trả `false` làm test đi sai nhánh mà không hay biết).

## 3. Bắt tham số với `slot` và `mutableListOf`

`slot<T>()` chỉ có ý nghĩa khi cần kiểm tra **dữ liệu được code tạo ra động bên trong** (như object kèm timestamp, request ID, hoặc trạng thái đã biến đổi), không nên dùng nếu giá trị truyền vào đã biết sẵn là một hằng số cố định:

```kotlin
val orderSlot = slot<OrderRequest>()
coEvery { api.submit(capture(orderSlot)) } returns SubmitResponse.Ok

useCase.placeOrder(cartId = "cart_1", amount = 50_000L)

assertEquals("cart_1", orderSlot.captured.cartId)
assertEquals(50_000L, orderSlot.captured.amount)
assertTrue(orderSlot.captured.idempotencyKey.isNotBlank())
```

Nếu hàm bị gọi nhiều lần và cần kiểm tra toàn bộ danh sách tham số, truyền `val calls = mutableListOf<OrderRequest>()` vào `capture(calls)`.

## 4. `mockkObject`, `mockkStatic` và bẫy rò rỉ trạng thái test

MockK cho phép mock `object` singleton (`mockkObject(AppClock)`) và hàm top-level / extension (`mockkStatic("com.app.StringExtKt")`). Tuy nhiên hai API này thay đổi bytecode ở cấp class loader trong JVM:

```kotlin
@After
fun tearDown() {
    unmockkAll() // Hoặc unmockkObject(AppClock) / unmockkStatic(...)
}
```

**Nếu quên gọi `unmockkObject()` / `unmockkStatic()` / `unmockkAll()` trong `@After`, mock đó sẽ rò sang các test chạy sau**, gây lỗi test lúc xanh lúc đỏ phụ thuộc thứ tự chạy! Ngoài ra việc phải dùng `mockkStatic`/`mockkObject` thường là dấu hiệu thiết kế đang hardcode phụ thuộc (nên inject interface như `Clock` hoặc repository thay vì mock static).

## 5. Khi nào nên dùng Fake thay cho MockK?

MockK phù hợp khi cần xác minh một tương tác side-effect cụ thể (ví dụ kiểm tra analytics được gửi đúng 1 lần, hoặc giả lập lỗi `IOException` hiếm gặp). Với các thành phần **có trạng thái (stateful)** như Repository, DAO, `Flow`/`StateFlow` hoặc Cache:
- **Ưu tiên viết Fake** (class nhẹ giữ dữ liệu trong `MutableStateFlow` / `Map` in-memory). Test bằng Fake kiểm tra đúng behavior đầu ra và không bị vỡ hàng loạt khi bạn refactor chi tiết gọi hàm bên trong (xem thêm [Test strategy](./test-strategy.md)).
- Tránh lạm dụng `verifyOrder` / `verifySequence` cho các chi tiết cài đặt nội bộ không thuộc contract.

Tham khảo: [MockK Documentation](https://mockk.io/).

## Đọc sâu và thực hành

[Unit test và scheduler](./junit.md) · [Test Coroutines & StateFlow](./coroutines.md) · [Test strategy](./test-strategy.md).

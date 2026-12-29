---
title: Inline Function
sidebar_position: 7
---

# Inline Function

Khi truyền một lambda vào higher-order function bình thường (nhất là **capturing lambda** dùng biến cục bộ bên ngoài), ở Java Bytecode Kotlin phải cấp phát một object `FunctionN` để gói đoạn code đó (xem thêm mục Lambdas ở [Kotlin Basics](./basics.md)). Nếu hàm chạy trong vòng lặp hoặc gọi liên tục, việc tạo nhiều object ngắn hạn sẽ gây áp lực lên Garbage Collector. `inline` ra đời để loại bỏ chi phí này và mở ra hai tính năng đặc biệt: **non-local return** và **`reified` type parameter**.

## 1. `inline` hoạt động như thế nào?

Khi gắn `inline` trước hàm, compiler sẽ chép thẳng thân hàm và thân các lambda truyền vào ngay tại chỗ gọi, không phát sinh lời gọi hàm hay tạo object `FunctionN`.

```kotlin
inline fun measureTime(block: () -> Unit) {
    val start = System.currentTimeMillis()
    block()
    println("Time: ${System.currentTimeMillis() - start}ms")
}

fun doWork() {
    measureTime {
        println("Working...")
    }
}
```

Sau khi biên dịch, `doWork()` tương đương với:

```kotlin
fun doWork() {
    val start = System.currentTimeMillis()
    println("Working...")
    println("Time: ${System.currentTimeMillis() - start}ms")
}
```

**Khi nào không nên dùng `inline`?**
- Hàm thường không có tham số lambda và không có `reified`: JVM JIT compiler vốn đã tự tối ưu inline rất tốt, gắn `inline` không thêm lợi ích gì (compiler Kotlin cũng sẽ báo warning).
- Hàm dài, chứa nhiều logic phức tạp và được gọi ở nhiều nơi: gây phình kích thước bytecode/APK (**Code Bloat**) và làm giảm hiệu quả CPU instruction cache.
- Hàm đệ quy trực tiếp hoặc constructor (Kotlin không hỗ trợ `inline` cho constructor).

## 2. `noinline`

Mặc định khi một hàm là `inline`, toàn bộ tham số lambda của nó đều bị inline. Vì bị inline nên tham số lambda đó không còn tồn tại như một object thật: ta **không thể** gán nó vào biến, lưu vào list, hay truyền nó sang một hàm không-inline khác.

Nếu muốn ngoại trừ một tham số lambda cụ thể để giữ nó lại thành object `FunctionN`, gắn `noinline` trước tham số đó:

```kotlin
inline fun executeTasks(task1: () -> Unit, noinline task2: () -> Unit) {
    task1()              // Được copy thẳng vào nơi gọi
    saveTaskForLater(task2) // Hợp lệ vì task2 vẫn là object Function0
}

fun saveTaskForLater(task: () -> Unit) { /* ... */ }
```

## 3. `crossinline` và Non-local Return

**Non-local return là gì?** Với lambda truyền vào hàm `inline`, viết `return` trần bên trong lambda sẽ **thoát luôn khỏi hàm bên ngoài** chứa lời gọi đó (vì code đã được dán thẳng vào thân hàm ngoài). Muốn chỉ thoát khỏi lambda thì phải dùng labeled return (`return@forEach`).

```kotlin
fun findZero(list: List<Int>) {
    list.forEach { n -> // forEach là inline function
        if (n == 0) return // Non-local return: thoát luôn hàm findZero()
    }
    println("Không tìm thấy 0")
}
```

Vấn đề xảy ra khi hàm `inline` không gọi lambda trực tiếp mà **đẩy lambda vào một ngữ cảnh thực thi khác** (như `Runnable`, callback `OnClickListener`, hoặc một object ẩn danh). Lúc này lambda sẽ chạy ở thời điểm/ngữ cảnh khác, lệnh `return` thoát hàm ngoài trở nên vô nghĩa nên compiler báo lỗi.

Gắn `crossinline` báo cho compiler: **vẫn inline lambda này, nhưng cấm non-local return bên trong nó**.

```kotlin
inline fun View.onSafeClick(crossinline action: (View) -> Unit) {
    setOnClickListener { v ->
        action(v) // Nếu không có crossinline sẽ lỗi compile
    }
}
```

*(Lưu ý nhỏ: ở ví dụ trên, `onSafeClick` và `action` được inline vào bên trong lambda của `setOnClickListener`, nhưng bản thân object `OnClickListener` truyền cho `View` vẫn được tạo bình thường.)*

## 4. `reified` Type Parameter

Trên JVM có cơ chế **Type Erasure** (xóa thông tin kiểu generic lúc runtime), nên trong hàm generic thường `fun <T> checkType(item: Any)` ta không thể viết `item is T` hay `T::class.java`.

Khi kết hợp `inline` với `reified` (`inline fun <reified T>`), vì thân hàm được copy thẳng vào từng chỗ gọi, compiler biết chính xác kiểu `T` tại chỗ gọi đó và thay thế `T` bằng class thật (ví dụ `String`).

```kotlin
inline fun <reified T> checkType(item: Any): Boolean = item is T

// Ứng dụng thực tế rất hay gặp trên Android:
inline fun <reified T : Activity> Context.startActivity() {
    startActivity(Intent(this, T::class.java))
}

// Khi gọi: context.startActivity<DetailActivity>()
// Compiler inline thành: context.startActivity(Intent(context, DetailActivity::class.java))
```

**Hai giới hạn của `reified` cần biết:**
- **Không gọi được từ code Java**, vì Java không có cơ chế inline của Kotlin compiler.
- Không tự xóa được Type Erasure cho generic lồng nhau: nếu gọi `checkType<List<String>>(x)`, lúc runtime vẫn chỉ kiểm tra được `List<*>` chứ không kiểm tra được phần tử bên trong là `String`.

## 5. Câu hỏi phỏng vấn nhanh

**Q: Tại sao không gắn `inline` cho tất cả hàm trong project?**

Vì **Code Bloat**. Code hàm được nhân bản ở mọi nơi gọi làm tăng dung lượng APK/DEX và giảm tỉ lệ trúng CPU instruction cache. Ngoài ra hàm không có lambda và không có `reified` không hưởng lợi từ `inline` vì JVM JIT đã tự inline lúc chạy.

**Q: Hàm `inline` có truy cập được biến hoặc hàm `private` của class chứa nó không?**

Phụ thuộc vào visibility của chính hàm `inline`:
- Nếu là **`public` hoặc `protected` inline function**: **Không.** Vì thân hàm có thể bị copy sang một class ở bên ngoài; nơi gọi đó không có quyền truy cập member `private` (sẽ gây lỗi truy cập ở JVM). Nếu muốn giữ ẩn khỏi public API nhưng vẫn cho phép `public inline` gọi, ta đánh dấu member đó là `internal` kèm annotation `@PublishedApi`.
- Nếu là **`private` inline function**: **Có**, vì nó chỉ được gọi nội bộ trong cùng class.

```kotlin
class AuthManager {
    @PublishedApi
    internal val tokenPrefix = "Bearer "

    private val rawSecret = "XYZ_123"

    inline fun runWithPrefix(action: (String) -> Unit) {
        action(tokenPrefix) // Hợp lệ nhờ @PublishedApi internal
        // action(rawSecret) // Lỗi compile: Public-API inline function cannot access non-public-API
    }
}
```

Tham khảo: [Inline functions](https://kotlinlang.org/docs/inline-functions.html).

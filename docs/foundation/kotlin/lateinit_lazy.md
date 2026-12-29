---
title: Lateinit và Lazy
sidebar_position: 8
---

# Lateinit và Lazy

`lateinit` và `by lazy` đều giải quyết bài toán trì hoãn khởi tạo property trên Kotlin để tránh phải khai báo nullable (`?`) rồi lặp lại `?.` hoặc `!!` khắp nơi.

## 1. `lateinit var`

`lateinit` là từ khóa ngôn ngữ cho phép khai báo một property non-null mà chưa cần gán giá trị ngay trong constructor (rất hay gặp với Dependency Injection như Hilt/Dagger, `@Before` trong Unit Test, hoặc các thành phần khởi tạo theo lifecycle Android).

Các quy tắc bắt buộc của `lateinit`:
- Chỉ đi với `var`, không dùng được cho `val`.
- Không dùng cho kiểu nullable (`String?`) và **không dùng cho kiểu nguyên thủy** (`Int`, `Boolean`, `Float`...).
- Không được khai báo trong primary constructor và không được có custom getter/setter.

**Tại sao `lateinit` không hỗ trợ kiểu nguyên thủy (Primitive)?**

Dưới Java Bytecode, compiler sinh một field `private` bình thường và chèn lệnh kiểm tra `if (field == null)` vào getter; nếu chưa gán giá trị thì ném `UninitializedPropertyAccessException`. Vì kiểu nguyên thủy trên JVM (`int`, `boolean`...) không thể mang giá trị `null` để đánh dấu trạng thái "chưa khởi tạo", nên `lateinit` không hỗ trợ chúng.

```kotlin
class UserActivity {
    lateinit var userName: String

    fun printName() {
        if (::userName.isInitialized) {
            println(userName)
        }
    }
}
```

Decompiled Java Bytecode:

```java
public final class UserActivity {
    private String userName;

    @NotNull
    public final String getUserName() {
        String var1 = this.userName;
        if (var1 != null) {
            return var1;
        }
        Intrinsics.throwUninitializedPropertyAccessException("userName");
        return null;
    }

    public final void setUserName(@NotNull String var1) {
        Intrinsics.checkNotNullParameter(var1, "<set-?>");
        this.userName = var1;
    }
}
```

Để tránh crash, ta kiểm tra trước bằng `::userName.isInitialized`. Tuy nhiên biểu thức này chỉ dùng được bên trong cùng class hoặc cùng phạm vi có quyền truy cập vào property đó.

## 2. `by lazy`

Khác với `lateinit`, `lazy` không phải từ khóa mà là một **higher-order function** trả về object `Lazy<T>`, dùng thông qua cơ chế Property Delegation (`by`).

- Chỉ đi với `val` (read-only).
- Khối lambda chạy **1 lần duy nhất** ở lần đọc đầu tiên, sau đó cache lại kết quả cho các lần gọi sau.
- Hỗ trợ mọi kiểu dữ liệu, kể cả primitive (`Int`, `Boolean`) và nullable (`String?`).
- Nếu lambda ném **Exception** ở lần gọi đầu, `lazy` **không cache lỗi**: lần đọc tiếp theo lambda sẽ chạy lại.

**Dưới Java Bytecode:** Compiler không tạo trực tiếp field `String`, mà tạo một field delegate `private final Lazy databaseUrl$delegate`. Mỗi lần gọi getter đều đi qua `delegate.getValue()`. Do đó `by lazy` có thêm một ít chi phí bộ nhớ cho object `Lazy` (và khóa đồng bộ nếu dùng chế độ mặc định).

```kotlin
class UserActivity {
    val databaseUrl: String by lazy {
        println("Computing...")
        "https://my-database.com"
    }
}
```

```java
public final class UserActivity {
    @NotNull
    private final Lazy databaseUrl$delegate;

    public UserActivity() {
        this.databaseUrl$delegate = LazyKt.lazy((Function0) () -> {
            System.out.println("Computing...");
            return "https://my-database.com";
        });
    }

    @NotNull
    public final String getDatabaseUrl() {
        return (String) this.databaseUrl$delegate.getValue();
    }
}
```

## 3. Ba chế độ Thread-safety của `by lazy` (`LazyThreadSafetyMode`)

Đây là chi tiết rất hay bị bỏ qua khi dùng `by lazy` trên Android:

- **`LazyThreadSafetyMode.SYNCHRONIZED` (mặc định):** Dùng double-checked locking (`synchronized`) để đảm bảo chỉ 1 thread chạy initializer. An toàn đa luồng nhưng có một chút chi phí khóa.
- **`LazyThreadSafetyMode.PUBLICATION`:** Nhiều thread có thể cùng chạy lambda khởi tạo nếu truy cập đồng thời, nhưng chỉ giá trị trả về đầu tiên được giữ lại và dùng chung.
- **`LazyThreadSafetyMode.NONE`:** Không đồng bộ hóa, không tốn chi phí lock. **Trên Android UI** (Activity, Fragment, View, vốn chỉ truy cập từ Main thread), nên dùng `by lazy(LazyThreadSafetyMode.NONE) { ... }` cho nhẹ.

```kotlin
val adapter by lazy(LazyThreadSafetyMode.NONE) { UserAdapter() }
```

## 4. So sánh nhanh `lateinit` vs `by lazy`

| Tiêu chí | `lateinit` | `by lazy` |
|----------|------------|-----------|
| Từ khóa đi kèm | `var` | `val` |
| Gán lại nhiều lần | Có | Không |
| Kiểu Primitive (`Int`, `Boolean`...) | Không | Có |
| Kiểu Nullable (`String?`) | Không | Có |
| Kiểm tra đã khởi tạo | `::prop.isInitialized` | Không cần (tự khởi tạo khi đọc) |
| Thread-safety mặc định | Không | Có (`SYNCHRONIZED`) |
| Chi phí bộ nhớ | 1 field thường + null check | Thêm object `Lazy` + lambda |

## 5. Lỗi thực tế hay gặp với `by lazy` trong Fragment

Không nên dùng `by lazy` để giữ `View` hoặc `ViewBinding` trong **Fragment**:

```kotlin
// Nguy hiểm trong Fragment!
private val titleTextView by lazy(LazyThreadSafetyMode.NONE) {
    requireView().findViewById<TextView>(R.id.title)
}
```

Lý do: vòng đời của `Fragment` dài hơn vòng đời `View` của nó. Khi Fragment vào back stack, `onDestroyView()` chạy và View cũ bị hủy, nhưng `by lazy` vẫn cache tham chiếu tới `TextView` cũ đó. Khi quay lại màn hình, View mới được tạo nhưng `titleTextView` vẫn trỏ về View cũ gây memory leak và không cập nhật UI. Với View trong Fragment, nên giữ biến nullable và set `null` trong `onDestroyView()`.

Tham khảo: [Late-initialized properties](https://kotlinlang.org/docs/properties.html#late-initialized-properties-and-variables), [Lazy properties](https://kotlinlang.org/docs/delegated-properties.html#lazy-properties).

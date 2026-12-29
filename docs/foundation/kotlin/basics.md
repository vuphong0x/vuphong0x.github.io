---
title: Kotlin Basics
sidebar_position: 1
description: Tổng hợp kiến thức nền tảng cốt lõi của Kotlin (kèm góc nhìn JVM Bytecode, bẫy thực tế và dẫn chứng tài liệu chính thức) dành cho lập trình viên Kotlin/Android.
---

# Kotlin Basics

Bài viết tổng hợp các khái niệm nền tảng cốt lõi của Kotlin dưới góc nhìn **JVM Bytecode** và thực chiến Android/phỏng vấn. Với các chủ đề chuyên sâu hơn, xem thêm [Data Class](./data_class.md), [Sealed Class](./sealed_class.md), [Inline Function](./inline_function.md), [Lateinit & Lazy](./lateinit_lazy.md), [Extension Function](./extension_function.md) và [Coroutines](./coroutines.md).

---

## 1. `val` vs `var` vs `const val`

### `val` — Read-only Property (Không phải Immutable)
- Biến/property **chỉ đọc** (chỉ có `getter`, không có `setter`) — không thể gán lại tham chiếu sau khi khởi tạo.
- Giá trị có thể được tính toán **tại runtime**.
- **Lưu ý quan trọng:** `val` là **read-only**, không đồng nghĩa **immutable** (bất biến):
  1. Nếu `val` có **custom getter**, giá trị trả về vẫn có thể khác nhau sau mỗi lần đọc.
  2. Nếu `val` trỏ đến một object mutable (như `MutableList`), nội dung bên trong object đó vẫn thay đổi được.

```kotlin
val currentTime = System.currentTimeMillis() // Hợp lệ — tính tại runtime

// 1. Custom getter: val vẫn trả về giá trị khác mỗi lần truy cập
val now: Long
    get() = System.currentTimeMillis()

// 2. Reference là read-only, nhưng trạng thái object vẫn mutable
val items = mutableListOf("A", "B")
items.add("C") // Hợp lệ — không gán lại biến items
// items = mutableListOf("D") // LỖI COMPILE
```

### `var` — Mutable Variable / Property
- Có cả `getter` và `setter`, cho phép gán lại giá trị sau khi khởi tạo.

```kotlin
var counter = 0
counter = 1 // Hợp lệ
```

### `const val` — Compile-time Constant
- Giá trị phải được biết **ngay tại thời điểm biên dịch** và **không được có custom getter**.
- Chỉ áp dụng cho các kiểu **primitive** (`Byte`, `Short`, `Int`, `Long`, `Float`, `Double`, `Boolean`, `Char`) và `String`.
- Phải được khai báo ở **top-level**, trong `object`, hoặc trong `companion object`.

```kotlin
const val MAX_RETRY = 3           // OK — biết lúc compile
const val API_URL = "https://..." // OK — String literal

// const val time = System.currentTimeMillis() // LỖI — không biết lúc compile
```

**Under the hood (Java Bytecode):**
- `const val` vẫn sinh ra một field `public static final` (giúp Java hoặc reflection truy cập trực tiếp mà **không cần getter**), đồng thời compiler **inline trực tiếp giá trị** vào mọi nơi gọi lúc compile. *(Lưu ý: nếu một thư viện đổi giá trị `const val` mà module tiêu thụ không recompile, module tiêu thụ vẫn giữ giá trị cũ đã inline.)*
- `val` (khi là property ở top-level hoặc trong class) sinh ra một `private final` field kèm hàm getter `getXxx()`. *(Biến `val` cục bộ trong hàm chỉ là local variable thông thường, không tạo field hay getter.)*

```java
// const val MAX_RETRY = 3
// Trong class khai báo vẫn có field public static final:
public static final int MAX_RETRY = 3;
// Tại nơi gọi trong Kotlin/Java, compiler inline trực tiếp giá trị:
int retry = 3; // Không gọi getter

// val apiUrl = "https://..." (property của class)
private final String apiUrl = "https://...";
public final String getApiUrl() { return this.apiUrl; }
```

Nguồn: [Properties & Compile-time constants — Kotlin Docs](https://kotlinlang.org/docs/properties.html#compile-time-constants).

---

## 2. Null Safety & Platform Types

Kotlin phân biệt kiểu **non-nullable** và **nullable** ngay trong Type System để phát hiện rủi ro `NullPointerException` (NPE) tại thời điểm biên dịch.

### Nullable Type (`?`)
```kotlin
var name: String = "Kotlin"
// name = null // LỖI COMPILE — String không chấp nhận null

var nullableName: String? = "Kotlin"
nullableName = null // Hợp lệ — String? chấp nhận null
```

### Safe Call (`?.`) & Safe Call Chaining
Nếu receiver là `null`, biểu thức dừng lại và trả về `null` thay vì ném Exception.
```kotlin
val length: Int? = nullableName?.length // null nếu nullableName là null
val city: String? = user?.address?.city // Chuỗi gọi an toàn
```

### Elvis Operator (`?:`)
Cung cấp giá trị mặc định — hoặc thoát sớm bằng `return`/`throw` (vì trong Kotlin, `return` và `throw` đều là expression có kiểu `Nothing`) — khi vế trái là `null`.
```kotlin
val length: Int = nullableName?.length ?: 0

fun sendNotification(user: User?) {
    val email = user?.email ?: return // Thoát hàm an toàn nếu null
    dispatch(email)
}
```

### Not-null Assertion (`!!`)
Ép compiler coi giá trị là non-null. **Nếu giá trị là `null` → crash ngay lập tức** với `NullPointerException`.
```kotlin
val length: Int = nullableName!!.length // Nguy hiểm — tránh dùng nếu có thể
```

> **Quy tắc thực tế:** Hạn chế dùng `!!` tối đa. Khi cần khẳng định một điều kiện bất biến (invariant) kèm thông báo lỗi rõ ràng, ưu tiên `requireNotNull(x) { "..." }` hoặc `checkNotNull(x) { "..." }` thay vì `!!`, hoặc xử lý luồng bằng `?: return` / `?.let {}`.

### Platform Types (`T!`) khi gọi code Java
Đây là **nguyên nhân gây NPE phổ biến nhất** trong các dự án Kotlin/Android thực tế.
- Vì Java không bắt buộc khai báo nullability, mọi kiểu trả về từ Java không có annotation (`@Nullable` / `@NotNull`) đều được Kotlin coi là **Platform Type** (hiển thị trên IDE/lỗi biên dịch dưới dạng `String!`, không viết trực tiếp được trong code).
- Kotlin cho phép gán `String!` vào cả `String` lẫn `String?` mà **không báo lỗi compile**; nếu Java thực tế trả về `null`, chương trình sẽ ném `NullPointerException` tại runtime.

```kotlin
// Java: public String getUsername() { return null; } (không có @Nullable)
val javaRepo = JavaUserRepo()

// Biến có kiểu String! — nếu gán thẳng vào non-null String sẽ crash lúc runtime
val unsafeName: String = javaRepo.username // NullPointerException tại runtime!

// An toàn hơn: chủ động khai báo kiểu nullable khi gọi API Java không rõ nullability
val safeName: String? = javaRepo.username
```

Nguồn: [Null safety](https://kotlinlang.org/docs/null-safety.html), [Null-safety and platform types (Java interop)](https://kotlinlang.org/docs/java-interop.html#null-safety-and-platform-types).

---

## 3. Control Flow, Functions & Visibility

Một số đặc trưng nền tảng của Kotlin khác biệt rõ rệt so với Java:

### `if` và `when` là Expression
Cả `if` và `when` đều có thể trả về giá trị (Kotlin không cần toán tử ba ngôi `?:` kiểu Java). Khi dùng `when` như một expression với `enum` hoặc `sealed`, compiler kiểm tra tính **exhaustive** (bắt buộc phủ hết mọi nhánh — xem thêm [Sealed Class](./sealed_class.md)).

```kotlin
val label = if (score >= 50) "Pass" else "Fail"

val statusText = when (code) {
    200 -> "OK"
    in 400..499 -> "Client Error"
    in 500..599 -> "Server Error"
    else -> "Unknown"
}
```

### Default & Named Arguments
Giảm đáng kể nhu cầu viết nhiều hàm overload như Java và làm lời gọi hàm dễ đọc hơn khi có nhiều tham số cùng kiểu (`Boolean`, `Int`...).

```kotlin
fun fetchUsers(
    page: Int = 1,
    pageSize: Int = 20,
    includeInactive: Boolean = false,
) { /* ... */ }

fetchUsers(page = 2, includeInactive = true) // Rõ nghĩa, không phụ thuộc thứ tự
```

### `final` mặc định & Visibility Modifier `internal`
- Mọi `class` và method trong Kotlin mặc định là **`final`** (không thể kế thừa/override trừ khi gắn `open`, `abstract`, hoặc `sealed`).
- Kotlin **không có** `package-private` như Java, mà có **`internal`**: chỉ truy cập được trong **cùng một compilation module** (ví dụ: cùng một Gradle module). Điều này rất hữu ích trong kiến trúc multi-module Android để ẩn implementation khỏi các module khác.

| Modifier | Phạm vi truy cập (Top-level / Class member) |
|----------|---------------------------------------------|
| `public` (mặc định) | Mọi nơi |
| `internal` | Trong cùng module biên dịch |
| `protected` | Chỉ trong class và subclass (không áp dụng cho top-level) |
| `private` | Trong cùng file (top-level) hoặc cùng class (member) |

Nguồn: [Conditions and loops](https://kotlinlang.org/docs/control-flow.html), [Functions](https://kotlinlang.org/docs/functions.html), [Visibility modifiers](https://kotlinlang.org/docs/visibility-modifiers.html), [Inheritance](https://kotlinlang.org/docs/inheritance.html).

---

## 4. Scope Functions

Scope functions là nhóm hàm cho phép **thực thi một block code trong context của một object**. Chúng khác nhau ở hai tiêu chí: **cách truy cập context object** (`this` hay `it`) và **giá trị trả về** (context object hay lambda result).

### Bảng so sánh

| Function | Context Object | Return Value | Use Case |
|----------|---------------|--------------|----------|
| `let`    | `it`          | Lambda result | Null check, transformation |
| `run`    | `this`        | Lambda result | Object configuration + compute result (hoặc block độc lập `run { }`) |
| `with`   | `this`        | Lambda result | Gọi nhiều method trên một object non-null |
| `apply`  | `this`        | Context object | Object configuration |
| `also`   | `it`          | Context object | Side effects (logging, validation, debugging) |

### `let` — Null check & Transformation
```kotlin
// Null-safe call
val user: User? = findUser(id)
user?.let { u ->
    println("Found: ${u.name}")
    sendEmail(u.email)
}

// Transformation
val result = "Hello".let { it.uppercase() } // "HELLO"
```

> **Cạm bẫy phổ biến với `?.let { ... } ?: ...`:** Nếu block `let` trả về `null`, nhánh sau `?:` **vẫn sẽ chạy** ngay cả khi `user != null`! Khi muốn rẽ nhánh thuần túy theo `user == null`, hãy dùng `if / else` rõ ràng.

```kotlin
// Nếu user != null nhưng user.nickname == null -> handleMissingUser() vẫn bị gọi!
val display = user?.let { it.nickname } ?: handleMissingUser()
```

### `apply` — Object Configuration
```kotlin
val textView = TextView(context).apply {
    text = "Hello" // this.text = "Hello"
    textSize = 16f
    setTextColor(Color.BLACK)
}
// apply trả về chính object -> textView là TextView đã được config
```

### `also` — Side Effects
```kotlin
val numbers = mutableListOf(1, 2, 3)
    .apply { add(4) }
    .also { println("Danh sách sau khi thêm: $it") } // Side effect: logging/debug
```

### `run` — Compute trên Object & Non-extension `run`
```kotlin
// 1. Extension run: thao tác trên object và trả về kết quả tính toán
val service = DatabaseService()
val result = service.run {
    connect()          // this.connect()
    query("SELECT *")  // this.query(...)
}

// 2. Non-extension run: giới hạn phạm vi biến cục bộ và trả về giá trị
val fullUrl = run {
    val host = "https://api.example.com"
    val path = "/v1/users"
    "$host$path"
}
```

### `with` — Gọi nhiều method không cần lặp tên
```kotlin
val user = User("Phong", 25)
with(user) {
    println(name) // this.name
    println(age)  // this.age
}
```

**Under the hood:** Tất cả scope functions đều là **`inline` higher-order functions**. Nhờ `inline`, compiler chép trực tiếp thân lambda vào nơi gọi, tránh tạo object `Function` trung gian (đánh đổi bằng kích thước bytecode tăng nhẹ — xem chi tiết tại [Inline Function](./inline_function.md)).

Nguồn: [Scope functions — Kotlin Docs](https://kotlinlang.org/docs/scope-functions.html).

---

## 5. `object` Keyword

Từ khóa `object` trong Kotlin có 3 cách sử dụng:

### Object Declaration (Singleton)
Tạo một **singleton** — chỉ có duy nhất một instance, được khởi tạo **lazy và thread-safe** ngay lần đầu class được truy cập nhờ cơ chế class loading của JVM.

```kotlin
object AppConfig {
    var isDarkMode: Boolean = false
    fun reset() { isDarkMode = false }
}

// Sử dụng
AppConfig.isDarkMode = true
```

**Under the hood:** Compiler sinh ra một `final` class với **constructor `private`** và một trường `public static final INSTANCE` được khởi tạo trong `static { }` block.

```java
public final class AppConfig {
    public static final AppConfig INSTANCE;
    private static boolean isDarkMode;

    private AppConfig() {} // Ngăn khởi tạo thêm instance từ bên ngoài

    static {
        INSTANCE = new AppConfig();
    }
}
```

### Companion Object
- Mỗi class chỉ có tối đa **một** `companion object`.
- **Lưu ý quan trọng:** `companion object` **không phải** là `static` member thuần của Java. Bản chất nó là một **singleton object thật** (inner class tên `Companion` được giữ qua trường `public static final Companion`), nên nó có thể **implement interface** hoặc khai báo extension function.
- Nếu muốn gọi từ Java như true `static` method/field (không phải gọi qua `User.Companion.create(...)`), cần gắn `@JvmStatic` / `@JvmField` (hoặc dùng `const val` cho hằng số compile-time).

```kotlin
interface Factory<T> {
    fun create(name: String): T
}

class User(val name: String) {
    companion object : Factory<User> {
        const val TAG = "User"

        @JvmStatic
        override fun create(name: String): User = User(name)
    }
}

// Gọi trong Kotlin
val user = User.create("Phong")
println(User.TAG)
```

### Anonymous Object (Object Expression)
Tạo một **instance ẩn danh mới** mỗi lần biểu thức được thực thi, phù hợp khi cần implement interface/abstract class có **nhiều hơn 1 method** (hoặc cần giữ trạng thái cục bộ).

```kotlin
// Phù hợp khi interface có nhiều method (TextWatcher có 3 method)
val watcher = object : TextWatcher {
    override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
    override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {
        println("Typing: $s")
    }
    override fun afterTextChanged(s: Editable?) {}
}
```

> **Lưu ý với Java SAM interface (1 abstract method):** Với các interface như `View.OnClickListener` hoặc `Runnable`, Kotlin hỗ trợ **SAM conversion**, nên viết gọn bằng lambda (`view.setOnClickListener { ... }`) thay vì `object : View.OnClickListener`.

Nguồn: [Object expressions and declarations](https://kotlinlang.org/docs/object-declarations.html), [Calling Kotlin from Java (`@JvmStatic`, `@JvmField`)](https://kotlinlang.org/docs/java-to-kotlin-interop.html#static-methods).

---

## 6. `object` vs `data object`

### `object` thông thường
```kotlin
object Loading

println(Loading)            // com.example.Loading@1a2b3c4d
println(Loading == Loading) // true (so sánh cùng reference)
```

### `data object` (Kotlin 1.9+)
Compiler tự động sinh `toString()`, `equals()`, và `hashCode()` chuẩn cho singleton:
- `toString()` trả về tên class gọn gàng (`"Loading"`) thay vì kèm `@hashcode`.
- `equals()` kiểm tra theo kiểu (`other is Loading`) thay vì chỉ so sánh địa chỉ bộ nhớ — giúp giữ đúng ngữ nghĩa singleton ngay cả khi một instance thứ hai vô tình được tạo qua **Java serialization** hoặc **reflection**.
- **Khác với `data class`:** `data object` **không sinh** `copy()` hay `componentN()` vì singleton không được phép sao chép và không có thuộc tính constructor.

```kotlin
data object Loading

println(Loading)            // Loading (gọn gàng, dễ đọc log)
println(Loading == Loading) // true
```

**Khi nào dùng:** `data object` là chuẩn mực khi làm nhánh không mang dữ liệu trong `sealed class` / `sealed interface` (xem thêm [Sealed Class](./sealed_class.md) và [Data Class](./data_class.md)):

```kotlin
sealed interface UiState {
    data object Loading : UiState
    data object Empty : UiState
    data class Success(val data: List<Item>) : UiState
    data class Error(val message: String) : UiState
}
```

Nguồn: [Data objects — Kotlin Docs](https://kotlinlang.org/docs/object-declarations.html#data-objects).

---

## 7. Type Casting & Smart Cast

### Smart Cast (`is` / `!is`)
Kotlin compiler tự động cast kiểu sau khi kiểm tra bằng `is`, `!is` hoặc trong `when` nếu đảm bảo giá trị không thay đổi từ lúc kiểm tra đến lúc sử dụng:

```kotlin
fun process(any: Any) {
    if (any !is String) return
    // Compiler tự hiểu 'any' là String ở đây
    println(any.length) // Không cần cast thủ công
}
```

**Khi nào Smart Cast KHÔNG hoạt động?**
Compiler chỉ smart cast khi đảm bảo giá trị không thể thay đổi giữa lúc kiểm tra và lúc dùng. Smart cast sẽ bị từ chối với:
- `var` property (có thể bị thread khác hoặc hàm gọi xen giữa thay đổi).
- Property có **custom getter** (mỗi lần gọi có thể trả về đối tượng khác).
- `open` property (subclass có thể override bằng custom getter).
- `val` property từ module khác (có thể thay đổi khi biên dịch lại).

### Unsafe Cast (`as`)
Ép kiểu trực tiếp. **Ném `ClassCastException` nếu sai kiểu** (hoặc nếu ép `null` sang non-null type).
```kotlin
val str: String = any as String // Crash nếu any không phải String
```

### Safe Cast (`as?`)
Trả về `null` nếu cast thất bại, **không ném Exception** — thường kết hợp cùng Elvis `?:`:
```kotlin
val str: String = (any as? String) ?: "" // An toàn, không crash
```

> **Lưu ý về Type Erasure trên JVM:** Thông tin kiểu generic bị xóa tại runtime, nên không thể kiểm tra `if (items is List<String>)`. Thay vào đó dùng star-projection `if (items is List<*>)`.

Nguồn: [Type checks and casts — Kotlin Docs](https://kotlinlang.org/docs/typecasts.html).

---

## 8. Equality — `==` vs `===`

| Operator | Tên gọi | Ý nghĩa | Cơ chế tương đương |
|----------|---------|---------|--------------------|
| `==`     | Structural Equality | So sánh **nội dung** (null-safe) | `a?.equals(b) ?: (b === null)` |
| `===`    | Referential Equality | So sánh **địa chỉ bộ nhớ** (cùng instance?) | `==` trong Java (với reference type) |

Khác với `a.equals(b)` của Java (ném NPE nếu `a == null`), toán tử `==` trong Kotlin biên dịch sang `Intrinsics.areEqual(a, b)` nên hoàn toàn **null-safe**.

```kotlin
val a = "Hello"
val b = "Hello"
val c = String("Hello".toCharArray())

println(a == b)   // true  — cùng nội dung
println(a === b)  // true  — cùng reference (String pool)
println(a == c)   // true  — cùng nội dung
println(a === c)  // false — khác reference (new object)

val nullStr: String? = null
println(nullStr == "Hello") // false — không bị NPE!
```

> **Bẫy phỏng vấn với kiểu số nullable (`Int?`) trên JVM:** Kiểu `Int` không nullable được biên dịch thành primitive `int` (nên `===` tương đương `==`). Nhưng `Int?` bị boxing thành `java.lang.Integer`, và JVM chỉ cache các giá trị từ `-128` đến `127`:

```kotlin
val x: Int? = 100
val y: Int? = 100
println(x === y) // true (cùng object trong Integer cache)

val m: Int? = 1000
val n: Int? = 1000
println(m === n) // false (2 object Integer khác nhau!)
println(m == n)  // true  (so sánh giá trị)
```

Nguồn: [Equality — Kotlin Docs](https://kotlinlang.org/docs/equality.html).

---

## 9. Higher-Order Functions & Lambdas

### Higher-Order Function
Là hàm nhận **hàm khác làm tham số** hoặc **trả về một hàm**.

```kotlin
fun operate(a: Int, b: Int, operation: (Int, Int) -> Int): Int {
    return operation(a, b)
}

// Sử dụng
val sum = operate(3, 4) { x, y -> x + y }     // 7
val product = operate(3, 4) { x, y -> x * y } // 12
```

### Lambda Expression & Function Reference (`::`)
Lambda là một hàm ẩn danh có thể truyền như một giá trị. Nếu lambda chỉ có **1 tham số**, Kotlin cung cấp sẵn tên ngầm định là `it`. Ngoài ra có thể truyền trực tiếp tham chiếu hàm bằng `::`.

```kotlin
val greet: (String) -> String = { name -> "Hello, $name!" }
println(greet("Kotlin")) // Hello, Kotlin!

fun isEven(n: Int): Boolean = n % 2 == 0
val evens = listOf(1, 2, 3, 4).filter(::isEven) // [2, 4]
```

### Trailing Lambda
Nếu tham số cuối cùng là lambda, có thể đặt nó **bên ngoài dấu ngoặc tròn** (và bỏ hẳn `()` nếu lambda là tham số duy nhất):
```kotlin
listOf(1, 2, 3).filter { it > 1 } // Thay vì .filter({ it > 1 })
```

**Under the hood (JVM Bytecode):**
Chi phí cấp phát bộ nhớ của lambda không `inline` phụ thuộc vào việc lambda có **capture biến ngoài** hay không:
1. **Non-capturing lambda** (không dùng biến cục bộ bên ngoài, như `{ name -> "Hello, $name!" }`): Không tạo object mới mỗi lần gọi — được tái sử dụng dưới dạng singleton (hoặc sinh qua **`invokedynamic` / `LambdaMetafactory`**, mặc định từ **Kotlin 2.0.0**, giúp giảm kích thước binary/DEX).
2. **Capturing lambda** (bắt biến cục bộ từ scope ngoài): Phải **cấp phát một object `FunctionN` mới** mỗi lần thực thi để mang theo các biến đã capture. Nếu capture một `var`, compiler còn bọc biến đó trong một wrapper object (`Ref.IntRef`, `Ref.ObjectRef`...).

Đây là lý do các hàm gọi lặp lại nhiều lần (như `forEach`, `filter`, `let`...) được đánh dấu **`inline`** để loại bỏ hoàn toàn chi phí cấp phát object này — xem chi tiết tại [Inline Function](./inline_function.md).

Nguồn: [Higher-order functions and lambdas](https://kotlinlang.org/docs/lambdas.html), [Kotlin 2.0 — Generation of lambda functions using `invokedynamic`](https://kotlinlang.org/docs/whatsnew20.html#generation-of-lambda-functions-using-invokedynamic).

---

## 10. Collections & Sequences

### Read-only vs Mutable (Không đồng nghĩa Immutable)

| Read-only Interface | Mutable Interface |
|---------------------|-------------------|
| `listOf()` → `List<T>` | `mutableListOf()` → `MutableList<T>` |
| `setOf()` → `Set<T>` | `mutableSetOf()` → `MutableSet<T>` |
| `mapOf()` → `Map<K, V>` | `mutableMapOf()` → `MutableMap<K, V>` |

**Phân biệt Read-only và Immutable:** `List<T>` trong Kotlin chỉ là một **read-only view** (không expose `add`/`remove`), **không đảm bảo bất biến tuyệt đối** vì bên dưới nó vẫn có thể trỏ tới một `MutableList<T>`:

```kotlin
val mutable = mutableListOf(1, 2, 3)
val readOnly: List<Int> = mutable // Hợp lệ vì MutableList kế thừa List

mutable.add(4)
println(readOnly) // [1, 2, 3, 4] — readOnly vẫn thay đổi!
```

> Nếu cần tập dữ liệu bất biến thực sự (ví dụ cho Jetpack Compose stability hoặc chia sẻ giữa nhiều thread), hãy copy bằng `.toList()` khi expose hoặc dùng thư viện `kotlinx.collections.immutable`.

### Các hàm biến đổi phổ biến

```kotlin
val numbers = listOf(1, 2, 3, 4, 5)

// filter — lọc phần tử
numbers.filter { it > 3 }          // [4, 5]

// map — biến đổi từng phần tử
numbers.map { it * 2 }             // [2, 4, 6, 8, 10]

// flatMap — biến đổi + làm phẳng
val nested = listOf(listOf(1, 2), listOf(3, 4))
nested.flatMap { it }              // [1, 2, 3, 4]

// groupBy — nhóm theo điều kiện
numbers.groupBy { if (it % 2 == 0) "even" else "odd" }
// {odd=[1, 3, 5], even=[2, 4]}

// associateWith — tạo Map từ List
numbers.associateWith { it * it }  // {1=1, 2=4, 3=9, 4=16, 5=25}

// fold / reduce — gộp thành một giá trị
numbers.reduce { acc, n -> acc + n }   // 15 (ném Exception nếu list rỗng)
numbers.fold(10) { acc, n -> acc + n } // 25 (an toàn với list rỗng, bắt đầu từ 10)
```

### Sequence vs Collection

| Tiêu chí | Collection (`Iterable`) | Sequence |
|----------|-------------------------|----------|
| Cách đánh giá | **Eager** — chạy xong toàn bộ bước 1 rồi mới sang bước 2 | **Lazy** — chỉ chạy khi gặp terminal operation (`toList()`, `first()`...) |
| Thứ tự xử lý | Theo từng bước (horizontal) — mỗi bước tạo 1 list trung gian | Theo từng phần tử (vertical) đi xuyên qua cả pipeline |
| Short-circuiting (`first()`, `take()`) | Vẫn xử lý hết toàn bộ list trước đó | **Dừng ngay** khi tìm đủ kết quả |
| Phù hợp khi | Collection nhỏ, chuỗi 1–2 bước | Collection lớn, chuỗi nhiều bước, hoặc có `first()` / `take()` |

```kotlin
val numbers = listOf(1, 2, 3, 4, 5)

// Collection (Eager): filter chạy hết 5 phần tử -> map chạy hết 3 phần tử -> mới lấy first
val eagerResult = numbers
    .filter { it > 2 } // Tạo [3, 4, 5]
    .map { it * 2 }    // Tạo [6, 8, 10]
    .first()           // 6 (đã tốn 8 phép tính + 2 list trung gian)

// Sequence (Lazy + Short-circuit): 1 (fail) -> 2 (fail) -> 3 (pass -> map = 6 -> DỪNG!)
val lazyResult = numbers
    .asSequence()
    .filter { it > 2 }
    .map { it * 2 }
    .first()           // 6 (chỉ tốn 4 phép tính, 0 list trung gian!)
```

> **Lưu ý:** Các phép toán stateful như `sorted()` trên `Sequence` vẫn phải gom toàn bộ phần tử vào bộ nhớ để sắp xếp trước khi chuyển sang bước tiếp theo.

Nguồn: [Collections overview](https://kotlinlang.org/docs/collections-overview.html), [Sequences](https://kotlinlang.org/docs/sequences.html).

---

## 11. Delegation — `by`

### Interface Delegation (Class Delegation)
Cho phép một class **ủy quyền** toàn bộ việc implement interface cho một object khác mà không phải viết boilerplate forwarding method.

```kotlin
interface Printer {
    fun print(message: String)
}

class ConsolePrinter : Printer {
    override fun print(message: String) = println(message)
}

// Ủy quyền cho consolePrinter thực hiện tất cả method của Printer
class DocumentPrinter(consolePrinter: Printer) : Printer by consolePrinter

val printer = DocumentPrinter(ConsolePrinter())
printer.print("Hello") // Gọi ConsolePrinter.print()
```

**Under the hood & Giới hạn quan trọng:**
Compiler sinh ra một field `private final` (thường tên `$$delegate_0`) lưu tham chiếu của `consolePrinter` ngay trong constructor, kèm các method chuyển tiếp (forwarding methods).
- Do `$$delegate_0` là **`final`**, bạn **không thể thay đổi delegate tại runtime** sau khi tạo object — ngay cả khi khai báo constructor parameter là `var`:

```kotlin
class SwappablePrinter(var delegate: Printer) : Printer by delegate

val p = SwappablePrinter(ConsolePrinter())
p.delegate = AnotherPrinter()
p.print("Hello") // VẪN gọi ConsolePrinter cũ vì $$delegate_0 không đổi!
```

### Property Delegation (`by lazy`, `by observable`, `by map`)
Property delegation ủy quyền logic `get`/`set` cho một object khác thông qua cặp operator convention `getValue()` / `setValue()`.

```kotlin
// 1. Lazy delegation — khởi tạo 1 lần khi truy cập đầu tiên (xem chi tiết tại Lateinit & Lazy)
val heavyObject: HeavyObject by lazy { HeavyObject() }

// 2. Observable delegation — lắng nghe mỗi khi giá trị thay đổi
var name: String by Delegates.observable("Initial") { _, old, new ->
    println("$old -> $new")
}

// 3. Map delegation — lấy giá trị từ Map theo tên property
// Lưu ý: ném NoSuchElementException nếu thiếu key (trừ khi dùng map.withDefault { ... })
class User(map: Map<String, Any?>) {
    val name: String by map
    val age: Int by map
}
val user = User(mapOf("name" to "Phong", "age" to 25))
println(user.name) // Phong
```

Xem phân tích bytecode chi tiết của `by lazy` tại [Lateinit & Lazy](./lateinit_lazy.md).

Nguồn: [Delegation](https://kotlinlang.org/docs/delegation.html), [Delegated properties](https://kotlinlang.org/docs/delegated-properties.html).

---

## Interview Questions

**Q1: `val` khác `const val` như thế nào? `val` có phải là immutable không?**

`val` là **read-only property** (chỉ có getter), giá trị có thể tính tại runtime — nhưng **không đảm bảo immutable** vì vẫn có thể dùng custom getter trả về giá trị khác mỗi lần đọc, hoặc trỏ tới một object mutable (như `MutableList`). `const val` là **compile-time constant**, chỉ dùng cho kiểu primitive và `String` ở top-level/`object`/`companion object`, không có custom getter; compiler sinh field `public static final` (không có getter) và inline trực tiếp giá trị tại các call site lúc biên dịch.

**Q2: `List<T>` trong Kotlin có phải Immutable không?**

Không. `List<T>`, `Set<T>`, `Map<K, V>` trong Kotlin chỉ là **read-only interfaces** (không cung cấp hàm thay đổi phần tử). Một biến `List<T>` hoàn toàn có thể trỏ tới một `MutableList<T>` bên dưới và bị thay đổi từ tham chiếu khác. Muốn bất biến thực sự, cần copy (`.toList()`) khi trả ra ngoài hoặc dùng `kotlinx.collections.immutable`.

**Q3: Phân biệt `let` và `apply`. Bẫy phổ biến khi dùng `?.let { ... } ?: ...` là gì?**

`let` dùng `it` và trả về kết quả của lambda (hợp với null check, biến đổi dữ liệu); `apply` dùng `this` và trả về chính receiver object (hợp với cấu hình object). Bẫy phổ biến của `obj?.let { transform(it) } ?: fallback()` là: nếu `obj != null` nhưng `transform(obj)` trả về `null`, `fallback()` vẫn sẽ bị thực thi — khác với `if (obj != null) ... else fallback()`.

**Q4: `object`, `data object` và `companion object` khác nhau ở điểm nào?**

- `object` khai báo một singleton (`INSTANCE` trong `static {}` kèm constructor `private`), `toString()` có dạng `ClassName@hashcode`.
- `data object` (Kotlin 1.9+) tự sinh `toString()` sạch (chỉ tên class), kèm `equals()`/`hashCode()` kiểm tra theo kiểu để an toàn hơn với serialization/reflection (nhưng không có `copy()`/`componentN()`), rất hợp làm nhánh không mang data trong `sealed` hierarchy.
- `companion object` là một singleton gắn với một class (không phải `static` thuần của Java nên có thể implement interface); muốn Java gọi như true `static` cần `@JvmStatic` / `@JvmField`.

**Q5: Khi nào nên dùng `Sequence` thay vì `Collection`?**

Khi có chuỗi nhiều phép biến đổi (`filter`, `map`...) trên tập dữ liệu lớn, hoặc khi kết hợp với phép toán **short-circuiting** như `first()`, `take(n)`. `Collection` chạy eager và tạo list trung gian ở mỗi bước; `Sequence` chạy lazy theo từng phần tử xuyên qua cả pipeline, không tạo list trung gian và dừng ngay khi đủ kết quả. Tuy nhiên, với collection nhỏ không có short-circuiting, `Collection` thường nhanh hơn vì không có overhead của đối tượng `Sequence` trung gian.

**Q6: Smart cast hoạt động như thế nào? Khi nào nó không hoạt động?**

Sau khi kiểm tra bằng `is` / `!is`, compiler tự cast biến sang kiểu đích nếu chắc chắn giá trị không thể thay đổi giữa lúc kiểm tra và lúc sử dụng. Smart cast **không hoạt động** với `var` property (có thể bị thread khác sửa), property có custom getter, `open` property, hoặc `val` property từ module khác.

**Q7: Giải thích cơ chế Delegation (`by`) trong Kotlin. Tại sao nó tốt hơn Inheritance và có giới hạn gì?**

Class delegation (`class A(d: I) : I by d`) nhờ compiler sinh tự động các forwarding method gọi sang object `d`, giúp áp dụng *composition over inheritance* và tránh vấn đề *fragile base class* (thay đổi chi tiết nội bộ của base class không làm vỡ class con). **Giới hạn cần nhớ:** Kotlin lưu delegate trong một field `private final` (`$$delegate_0`) lúc khởi tạo, nên **không thể thay đổi delegate tại runtime** kể cả khi truyền vào một `var`; nếu cần đổi hành vi động ở runtime, hãy tự giữ `var delegate` và forward thủ công.

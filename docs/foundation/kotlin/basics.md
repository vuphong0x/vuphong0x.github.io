---
title: Kotlin Basics
sidebar_position: 1
---

# Kotlin Basics

Ghi chú nhanh các kiến thức cốt lõi của Kotlin kèm bytecode JVM và một số chỗ dễ nhầm khi làm dự án Android. Các chủ đề tách bài riêng: [Data Class](./data_class.md), [Sealed Class](./sealed_class.md), [Inline Function](./inline_function.md), [Lateinit & Lazy](./lateinit_lazy.md), [Extension Function](./extension_function.md), [Coroutines](./coroutines.md).

## 1. `val`, `var` và `const val`

`val` là biến hoặc property **chỉ đọc** (chỉ có getter, không có setter), giá trị có thể tính tại runtime. Nhưng `val` không đồng nghĩa với bất biến (immutable). Nếu viết custom getter, mỗi lần đọc `val` vẫn có thể ra giá trị khác; còn nếu `val` trỏ tới `MutableList`, phần tử bên trong vẫn thêm bớt được, chỉ có tham chiếu là không gán lại được.

```kotlin
val currentTime = System.currentTimeMillis()

val now: Long
    get() = System.currentTimeMillis() // Đọc mỗi lúc một khác

val items = mutableListOf("A", "B")
items.add("C") // OK
// items = mutableListOf("D") // Lỗi compile
```

`var` thì có cả getter và setter, gán lại được giá trị sau khi khởi tạo.

```kotlin
var counter = 0
counter = 1
```

`const val` là hằng số **compile-time**. Giá trị phải biết ngay lúc biên dịch, không có custom getter, chỉ áp dụng cho kiểu nguyên thủy (`Byte`, `Short`, `Int`, `Long`, `Float`, `Double`, `Boolean`, `Char`) và `String`, và phải đặt ở top-level, trong `object` hoặc `companion object`.

```kotlin
const val MAX_RETRY = 3
const val API_URL = "https://..."
// const val time = System.currentTimeMillis() // Lỗi compile
```

**Dưới góc nhìn JVM bytecode (minh họa bằng mã Java dịch ngược tương đương):** `const val` vẫn tạo ra một field `public static final` (để Java hoặc reflection đọc trực tiếp, không có getter), đồng thời compiler inline giá trị thẳng vào chỗ gọi lúc compile. Vì bị inline nên nếu thư viện đổi giá trị `const val` mà module gọi không biên dịch lại, nó vẫn giữ giá trị cũ.

Với `val` property, compiler **chỉ sinh backing field** khi nó có initializer/default getter hoặc custom getter có truy cập `field` (trong class là `private final` + `getXxx()`, ở top-level là `private static final` + `public static final getXxx()`). Nếu `val` chỉ có custom getter không dùng `field` (như `val now` ở trên), extension property, hay property trong `interface` thì **không sinh backing field nào** (chỉ sinh hàm getter); còn `val` cục bộ trong hàm là local variable bình thường, và delegated property (`by lazy`) sinh field delegate thay cho field giá trị.

```java
// Mã Java dịch ngược tương đương từ JVM bytecode (không phải bytecode thô):
// const val MAX_RETRY = 3
public static final int MAX_RETRY = 3;
// Chỗ gọi trong bytecode thay thẳng bằng hằng số (vd: iconst_3 / bipush):
int retry = 3;

// val apiUrl = "https://..." (class property có backing field)
private final String apiUrl = "https://...";
public final String getApiUrl() { return this.apiUrl; }

// val now get() = System.currentTimeMillis() (không có backing field)
public final long getNow() { return System.currentTimeMillis(); }
```

Tham khảo: [Properties & Compile-time constants](https://kotlinlang.org/docs/properties.html#compile-time-constants).

## 2. Null Safety và Platform Types

Kotlin tách kiểu non-null (`String`) và nullable (`String?`) ngay ở mức compile để chặn phần lớn `NullPointerException`.

```kotlin
var name: String = "Kotlin"
// name = null // Lỗi compile

var nullableName: String? = "Kotlin"
nullableName = null // OK

val len1: Int? = nullableName?.length     // Safe call, trả null nếu receiver null
val city: String? = user?.address?.city   // Gọi chuỗi an toàn
val len2: Int = nullableName?.length ?: 0 // Elvis cung cấp giá trị mặc định
```

Elvis `?:` còn đi chung với `return` hoặc `throw` được vì cả hai đều là expression có kiểu `Nothing`:

```kotlin
fun sendNotification(user: User?) {
    val email = user?.email ?: return
    dispatch(email)
}
```

Toán tử `!!` ép compiler tin biến khác null. Nếu thực tế là null thì app crash ngay với `NullPointerException`. Trong dự án thực tế nên né `!!`; nếu cần assert một điều kiện không thể null kèm message rõ ràng thì dùng `requireNotNull(x) { "..." }` hoặc `checkNotNull(x) { "..." }`.

**Tại sao viết Kotlin vẫn hay dính NPE khi gọi code Java?**

Do **Platform Types (`T!`)**. Code Java không gắn `@Nullable`/`@NotNull` khi gọi từ Kotlin sẽ có kiểu `String!` (chỉ thấy trong gợi ý IDE hoặc thông báo lỗi, không tự gõ được). Compiler cho phép gán `String!` vào cả `String` lẫn `String?` mà không báo lỗi, nên nếu Java trả về `null` thì crash ngay lúc runtime.

```kotlin
// Java: public String getUsername() { return null; }
val javaRepo = JavaUserRepo()

val unsafeName: String = javaRepo.username // Crash NPE lúc runtime
val safeName: String? = javaRepo.username  // Khai báo nullable để tự kiểm soát
```

Tham khảo: [Null safety](https://kotlinlang.org/docs/null-safety.html), [Platform types](https://kotlinlang.org/docs/java-interop.html#null-safety-and-platform-types).

## 3. Control Flow, Default Args và Visibility

Khác với Java, `if` và `when` trong Kotlin là **expression** (trả về được giá trị). Với `enum` và `sealed`, từ Kotlin 1.7 compiler ép phải xử lý đủ mọi nhánh (exhaustive) cho **cả `when` expression lẫn statement** (xem [Sealed Class](./sealed_class.md)).

```kotlin
val label = if (score >= 50) "Pass" else "Fail"

val statusText = when (code) {
    200 -> "OK"
    in 400..499 -> "Client Error"
    else -> "Other"
}
```

Hàm trong Kotlin hỗ trợ **default arguments** và **named arguments**, đỡ phải viết nhiều hàm overload và tránh truyền nhầm thứ tự khi có nhiều tham số `Boolean`/`Int`.

```kotlin
fun fetchUsers(page: Int = 1, pageSize: Int = 20, includeInactive: Boolean = false) { /* ... */ }

fetchUsers(page = 2, includeInactive = true)
```

Mọi `class` và method mặc định đều là **`final`** (muốn kế thừa hoặc override phải thêm `open`, `abstract` hoặc `sealed`). Về phạm vi truy cập, Kotlin không có `package-private` như Java mà thay bằng **`internal`**: chỉ thấy được trong cùng một module biên dịch (ví dụ cùng Gradle module), rất tiện để giấu phần cài đặt bên trong khi chia multi-module.

| Modifier | Phạm vi |
|----------|---------|
| `public` (mặc định) | Mọi nơi |
| `internal` | Trong cùng module biên dịch |
| `protected` | Trong class và subclass (không dùng cho top-level) |
| `private` | Trong cùng file (top-level) hoặc cùng class |

Tham khảo: [Control flow](https://kotlinlang.org/docs/control-flow.html), [Visibility modifiers](https://kotlinlang.org/docs/visibility-modifiers.html), [Inheritance](https://kotlinlang.org/docs/inheritance.html).

## 4. Scope Functions

5 hàm `let`, `run`, `with`, `apply`, `also` khác nhau ở hai chỗ: bên trong block gọi object bằng `this` hay `it`, và kết quả trả về là chính object hay dòng cuối của lambda.

| Function | Context object | Giá trị trả về | Hay dùng khi |
|----------|---------------|----------------|--------------|
| `let` | `it` | Kết quả lambda | Null check, biến đổi giá trị |
| `run` | `this` | Kết quả lambda | Cấu hình object rồi tính kết quả, hoặc tạo scope cục bộ `run { }` |
| `with` | `this` | Kết quả lambda | Gọi nhiều hàm trên một object non-null |
| `apply` | `this` | Chính object | Khởi tạo / cấu hình object |
| `also` | `it` | Chính object | Side effect như log, debug |

```kotlin
// let: check null hoặc transform
val user: User? = findUser(id)
user?.let { u ->
    println("Found: ${u.name}")
    sendEmail(u.email)
}
val upper = "Hello".let { it.uppercase() }

// apply + also: cấu hình rồi log
val numbers = mutableListOf(1, 2, 3)
    .apply { add(4) }
    .also { println("List sau khi thêm: $it") }

// run (extension và non-extension)
val result = DatabaseService().run {
    connect()
    query("SELECT *")
}
val fullUrl = run {
    val host = "https://api.example.com"
    "$host/v1/users"
}

// with
with(User("Phong", 25)) {
    println(name)
    println(age)
}
```

Có một lỗi hay gặp khi viết `user?.let { it.nickname } ?: handleMissingUser()`: nếu `user` khác null nhưng `nickname` lại là null, vế sau `?:` vẫn chạy. Nếu mục đích chỉ là rẽ nhánh theo `user == null`, dùng `if / else` sẽ rõ ràng hơn.

Về hiệu năng, cả 5 scope function đều là **`inline`**, compiler chép thẳng code lambda vào chỗ gọi nên không sinh thêm object `Function` trung gian (xem [Inline Function](./inline_function.md)).

Tham khảo: [Scope functions](https://kotlinlang.org/docs/scope-functions.html).

## 5. Từ khóa `object`

**Object Declaration (Singleton):** Tạo một instance duy nhất, khởi tạo lazy và thread-safe lần đầu class được load nhờ cơ chế class loading của JVM.

```kotlin
object AppConfig {
    var isDarkMode: Boolean = false
    fun reset() { isDarkMode = false }
}
```

Khi biên dịch sang JVM bytecode, mã Java dịch ngược tương đương là một `final class` có constructor `private` và trường `INSTANCE` khởi tạo trong khối `static`:

```java
public final class AppConfig {
    public static final AppConfig INSTANCE;
    private static boolean isDarkMode;

    private AppConfig() {}

    static {
        INSTANCE = new AppConfig();
    }
}
```

**Companion Object:** Mỗi class có tối đa một `companion object`. Điểm cần phân biệt là nó **không phải** `static` thuần của Java mà là một singleton object thật (inner class `Companion`). Nhờ vậy nó mới implement được interface hoặc viết extension function lên nó. Nếu bên Java muốn gọi thẳng kiểu `User.create(...)` mà không phải `User.Companion.create(...)`, ta gắn `@JvmStatic` (hoặc `@JvmField` cho field).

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
```

**Anonymous Object (Object Expression):** Tạo object ẩn danh mới mỗi lần chạy, dùng khi cần implement interface có nhiều hơn 1 method (như `TextWatcher`). Còn với Java SAM interface chỉ có 1 method như `View.OnClickListener`, trong Kotlin viết thẳng lambda `view.setOnClickListener { ... }` gọn hơn nhiều.

```kotlin
val watcher = object : TextWatcher {
    override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
    override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {
        println("Typing: $s")
    }
    override fun afterTextChanged(s: Editable?) {}
}
```

Tham khảo: [Object expressions and declarations](https://kotlinlang.org/docs/object-declarations.html), [Calling Kotlin from Java](https://kotlinlang.org/docs/java-to-kotlin-interop.html#static-methods).

## 6. `object` vs `data object`

`object` thường khi in ra log sẽ có dạng `com.example.Loading@1a2b3c4d`. Từ Kotlin 1.9, thêm từ khóa `data` trước `object` sẽ tự sinh `toString()`, `equals()` và `hashCode()`.

```kotlin
object OldLoading
data object Loading

println(OldLoading) // com.example.OldLoading@1a2b3c4d
println(Loading)    // Loading
```

Tại sao singleton mà lại cần sinh `equals()` và `hashCode()`? Vì nếu một instance thứ hai vô tình được tạo ra qua Java serialization hoặc reflection, `equals()` mặc định so sánh địa chỉ bộ nhớ sẽ trả về `false`, còn `data object` kiểm tra `other is Loading` nên vẫn giữ đúng ngữ nghĩa singleton. Tuy nhiên khác với `data class`, `data object` không sinh `copy()` hay `componentN()`.

`data object` hay đi cặp với `data class` trong `sealed interface` / `sealed class` (xem [Sealed Class](./sealed_class.md), [Data Class](./data_class.md)):

```kotlin
sealed interface UiState {
    data object Loading : UiState
    data object Empty : UiState
    data class Success(val data: List<Item>) : UiState
    data class Error(val message: String) : UiState
}
```

Tham khảo: [Data objects](https://kotlinlang.org/docs/object-declarations.html#data-objects).

## 7. Type Casting và Smart Cast

Sau khi kiểm tra bằng `is` hoặc `!is`, compiler tự ép kiểu biến đó trong phạm vi còn lại mà không cần viết `as`:

```kotlin
fun process(any: Any) {
    if (any !is String) return
    println(any.length) // Đã smart cast sang String
}
```

**Khi nào Smart Cast không hoạt động?** Compiler chỉ smart cast khi chắc chắn giá trị không thể đổi giữa lúc kiểm tra và lúc dùng. Vì vậy nó từ chối với:
- `var` property (thread khác hoặc hàm gọi xen giữa có thể đổi giá trị)
- Property có custom getter (mỗi lần gọi có thể trả về object khác)
- `open` property (class con có thể override thành custom getter)
- `val` property từ module khác

Với ép kiểu tường minh, `as` sẽ ném `ClassCastException` nếu sai kiểu, còn `as?` trả về `null` và hay ghép với `?:`:

```kotlin
val unsafe: String = any as String       // Crash nếu sai kiểu
val safe: String = (any as? String) ?: "" // An toàn
```

Do Type Erasure trên JVM xóa kiểu generic lúc runtime, ta không check được `if (items is List<String>)` mà phải viết `if (items is List<*>)`.

Tham khảo: [Type checks and casts](https://kotlinlang.org/docs/typecasts.html).

## 8. So sánh `==` và `===`

| Toán tử | Ý nghĩa | Cơ chế |
|---------|---------|--------|
| `==` | So sánh nội dung (structural) | `a?.equals(b) ?: (b === null)` (null-safe) |
| `===` | So sánh địa chỉ bộ nhớ (referential) | Giống `==` trong Java với object |

Khác với `a.equals(b)` của Java dễ bị NPE khi `a == null`, toán tử `==` trong Kotlin biên dịch sang `Intrinsics.areEqual(a, b)` nên an toàn với `null`.

```kotlin
val a = "Hello"
val b = "Hello"
val c = String("Hello".toCharArray())

println(a == b)   // true
println(a === b)  // true (cùng String pool)
println(a == c)   // true
println(a === c)  // false (khác instance)

val nullStr: String? = null
println(nullStr == "Hello") // false, không bị NPE
```

Với số nguyên nullable (`Int?`), trên JVM nó bị boxing thành `java.lang.Integer`. Theo chuẩn JLS, `Integer.valueOf()` bắt buộc cache **tối thiểu** khoảng `-128` đến `127` (cận trên có thể cao hơn tùy cấu hình JVM như `-XX:AutoBoxCacheMax`), nên so sánh bằng `===` trên số boxed có thể ra kết quả bất ngờ:

```kotlin
val x: Int? = 100
val y: Int? = 100
println(x === y) // true (nằm trong Integer cache)

val m: Int? = 1000
val n: Int? = 1000
println(m === n) // false (hai object Integer khác nhau)
println(m == n)  // true
```

Tham khảo: [Equality](https://kotlinlang.org/docs/equality.html).

## 9. Higher-Order Functions và Lambdas

Higher-order function là hàm nhận hàm khác làm tham số hoặc trả về một hàm. Nếu lambda chỉ có 1 tham số, Kotlin đặt sẵn tên là `it`; nếu lambda đứng cuối danh sách tham số, có thể đưa nó ra ngoài dấu ngoặc tròn (trailing lambda). Ta cũng có thể truyền trực tiếp tham chiếu hàm bằng `::`.

```kotlin
fun operate(a: Int, b: Int, operation: (Int, Int) -> Int): Int = operation(a, b)

val sum = operate(3, 4) { x, y -> x + y }
val filtered = listOf(1, 2, 3).filter { it > 1 }

fun isEven(n: Int): Boolean = n % 2 == 0
val evens = listOf(1, 2, 3, 4).filter(::isEven)
```

**Lambda không `inline` tạo object như thế nào?**

Cần tách hai trường hợp ở mức biên dịch:
- **Non-capturing lambda** (không chạm tới biến cục bộ ngoài hay `this` của class chứa nó, như `{ it > 1 }`): thường không cấp phát object mới mỗi lần gọi. Trên JVM, Kotlin tái sử dụng dạng singleton hoặc sinh qua **`invokedynamic` / `LambdaMetafactory`** (mặc định từ Kotlin 2.0.0 giúp giảm số class sinh ra trong JAR; lưu ý trên Android, D8/R8 sẽ desugar `invokedynamic` về synthetic lambda class và gộp class khi tối ưu DEX).
- **Capturing lambda** (dùng biến cục bộ ngoài hoặc gọi member qua `this` của class): ở mức bytecode có cấp phát một object `FunctionN` mới mang theo trạng thái đã bắt; nếu capture `var`, compiler còn bọc biến trong wrapper (`Ref.IntRef`, `Ref.ObjectRef`...). Dù JIT/ART đôi khi có thể khử allocation lúc runtime bằng Escape Analysis, ta không thể phụ thuộc vào tối ưu đó trong hot loop.

Chính vì vậy các hàm hay nằm trong vòng lặp như `forEach`, `filter`, `let` được gắn `inline` để đảm bảo bỏ chi phí tạo object ngay từ lúc compile (xem [Inline Function](./inline_function.md)).

Tham khảo: [Lambdas](https://kotlinlang.org/docs/lambdas.html), [Kotlin 2.0 `invokedynamic` lambdas](https://kotlinlang.org/docs/whatsnew20.html#generation-of-lambda-functions-using-invokedynamic).

## 10. Collections và Sequences

### Read-only không phải Immutable

| Read-only | Mutable |
|-----------|---------|
| `listOf()` (`List<T>`) | `mutableListOf()` (`MutableList<T>`) |
| `setOf()` (`Set<T>`) | `mutableSetOf()` (`MutableSet<T>`) |
| `mapOf()` (`Map<K, V>`) | `mutableMapOf()` (`MutableMap<K, V>`) |

`List<T>` trong Kotlin chỉ là interface **chỉ đọc** (không có `add`/`remove`), không phải immutable thực sự vì bên dưới nó vẫn có thể trỏ tới một `MutableList`:

```kotlin
val mutable = mutableListOf(1, 2, 3)
val readOnly: List<Int> = mutable

mutable.add(4)
println(readOnly) // [1, 2, 3, 4]
```

Lưu ý: gọi `.toList()` chỉ tạo **defensive shallow copy** (tách khỏi tham chiếu `MutableList` gốc), chứ **chưa thực sự immutable**: trên JVM khi có từ 2 phần tử trở lên, `.toList()` vẫn trả về `ArrayList` (vẫn ép kiểu ngược sang `MutableList` hoặc sửa từ Java được), và phần tử bên trong nếu là object mutable vẫn bị sửa được. Muốn chặn sửa ở runtime dùng `Collections.unmodifiableList(...)`, còn muốn bất biến ở mức type contract (nhất là cho Jetpack Compose stability) dùng `kotlinx.collections.immutable` (`ImmutableList`) kết hợp với phần tử bất biến.

### Các phép biến đổi hay dùng

```kotlin
val numbers = listOf(1, 2, 3, 4, 5)

numbers.filter { it > 3 }                // [4, 5]
numbers.map { it * 2 }                   // [2, 4, 6, 8, 10]
listOf(listOf(1, 2), listOf(3, 4)).flatMap { it } // [1, 2, 3, 4]
numbers.groupBy { if (it % 2 == 0) "even" else "odd" }
numbers.associateWith { it * it }        // {1=1, 2=4, 3=9, 4=16, 5=25}
numbers.reduce { acc, n -> acc + n }     // 15 (ném exception nếu list rỗng)
numbers.fold(10) { acc, n -> acc + n }   // 25 (an toàn khi list rỗng)
```

### Collection vs Sequence

`Collection` chạy **eager** theo từng bước: xong hết `filter` tạo ra một list trung gian, rồi mới chạy `map` tạo thêm một list nữa. `Sequence` chạy **lazy** theo từng phần tử đi xuyên suốt pipeline và chỉ chạy khi gặp terminal operation (`toList()`, `first()`...).

Lợi thế rõ nhất của `Sequence` thấy ngay khi có **short-circuiting** như `first()` hoặc `take(n)`:

```kotlin
val numbers = listOf(1, 2, 3, 4, 5)

// Eager: filter chạy hết 5 số -> map chạy hết 3 số -> mới lấy first (tạo 2 list trung gian)
val eager = numbers
    .filter { it > 2 }
    .map { it * 2 }
    .first()

// Lazy: 1 (loại) -> 2 (loại) -> 3 (lọt -> map = 6 -> dừng ngay, 0 list trung gian)
val lazy = numbers
    .asSequence()
    .filter { it > 2 }
    .map { it * 2 }
    .first()
```

Lưu ý là các phép toán cần biết toàn bộ phần tử như `sorted()` vẫn phải gom hết dữ liệu vào bộ nhớ dù dùng `Sequence`.

Tham khảo: [Collections overview](https://kotlinlang.org/docs/collections-overview.html), [Sequences](https://kotlinlang.org/docs/sequences.html).

## 11. Delegation (`by`)

### Class Delegation (Ủy quyền Interface)
Thay vì tự viết lại toàn bộ các method chuyển tiếp, ta dùng `by` để compiler tự sinh các forwarding method gọi sang object được ủy quyền:

```kotlin
interface Printer {
    fun print(message: String)
}

class ConsolePrinter : Printer {
    override fun print(message: String) = println(message)
}

class DocumentPrinter(consolePrinter: Printer) : Printer by consolePrinter

DocumentPrinter(ConsolePrinter()).print("Hello")
```

**Giới hạn cần biết:** Compiler lưu `consolePrinter` vào một field `private final` (tên dạng `$$delegate_0`) ngay trong constructor. Vì field này là `final`, ta **không thể đổi delegate lúc runtime**, kể cả khi khai báo constructor parameter là `var`:

```kotlin
class SwappablePrinter(var delegate: Printer) : Printer by delegate

val p = SwappablePrinter(ConsolePrinter())
p.delegate = AnotherPrinter()
p.print("Hello") // Vẫn gọi ConsolePrinter cũ vì $$delegate_0 không đổi
```

### Property Delegation
Ủy quyền logic đọc/ghi của property sang object khác thông qua cặp operator `getValue()` / `setValue()`. Xem chi tiết bytecode của `by lazy` tại [Lateinit & Lazy](./lateinit_lazy.md).

```kotlin
val heavyObject: HeavyObject by lazy { HeavyObject() }

var name: String by Delegates.observable("Initial") { _, old, new ->
    println("$old -> $new")
}

// Map delegation: ném NoSuchElementException nếu thiếu key (trừ khi dùng withDefault)
class User(map: Map<String, Any?>) {
    val name: String by map
    val age: Int by map
}
```

Tham khảo: [Delegation](https://kotlinlang.org/docs/delegation.html), [Delegated properties](https://kotlinlang.org/docs/delegated-properties.html).

## Câu hỏi phỏng vấn nhanh

**Q: `val` khác `const val` ở đâu? `val` có phải immutable không?**

`val` là read-only property (chỉ có getter), giá trị tính được lúc runtime và không đồng nghĩa immutable (vẫn đổi giá trị được qua custom getter hoặc thay đổi nội dung object mutable bên trong). `const val` là hằng số compile-time cho kiểu primitive và `String` (top-level/`object`/`companion object`), sinh field `public static final` không có getter và được inline giá trị tại nơi gọi.

**Q: `List<T>` trong Kotlin có phải Immutable không?**

Không. `List<T>` chỉ là read-only view, bên dưới vẫn có thể là một `MutableList<T>` và bị thay đổi qua tham chiếu khác. Gọi `.toList()` chỉ tạo defensive shallow copy (runtime vẫn thường là `ArrayList`); muốn bất biến ở mức type contract thì dùng `kotlinx.collections.immutable` kết hợp với phần tử bất biến.

**Q: `let` khác `apply` thế nào? Bẫy của `?.let { ... } ?: ...` là gì?**

`let` dùng `it` và trả về kết quả lambda; `apply` dùng `this` và trả về chính object. Khi viết `obj?.let { it.prop } ?: fallback()`, nếu `obj` khác null nhưng `it.prop` lại null thì `fallback()` vẫn chạy.

**Q: Phân biệt `object`, `data object` và `companion object`?**

`object` là singleton thông thường (`toString()` kèm `@hashcode`). `data object` (Kotlin 1.9+) tự sinh `toString()` gọn và `equals()`/`hashCode()` kiểm tra theo kiểu để an toàn với serialization/reflection (không có `copy()`/`componentN()`). `companion object` là singleton gắn với class, không phải `static` thuần của Java nên implement được interface; muốn gọi kiểu static từ Java phải thêm `@JvmStatic`/`@JvmField`.

**Q: Khi nào nên dùng `Sequence` thay cho `Collection`?**

Khi nối nhiều bước biến đổi trên tập dữ liệu lớn hoặc có short-circuiting như `first()`, `take()`. `Sequence` xử lý từng phần tử một nên không tạo list trung gian và dừng ngay khi đủ kết quả. Với list nhỏ không short-circuit, `Collection` thường nhanh hơn vì đỡ overhead của `Sequence`.

**Q: Tại sao nói Delegation tốt hơn Inheritance, và `by` có nhược điểm gì?**

Delegation áp dụng composition over inheritance, tránh vấn đề *fragile base class* (sửa class cha làm hỏng class con) mà không phải gõ boilerplate forwarding. Nhược điểm là `by` khóa cứng delegate vào field `private final` (`$$delegate_0`) trong constructor nên không đổi delegate lúc runtime được; muốn đổi động phải tự giữ `var` và forward tay.

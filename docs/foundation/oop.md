---
title: OOP trong Kotlin
sidebar_position: 2
---

# OOP trong Kotlin

Kotlin giữ nền tảng OOP của JVM nhưng siết lại nhiều điểm dễ gây lỗi của Java (khóa kế thừa mặc định, bỏ `package-private`, thêm `sealed`, `data`, `by` delegation). Các chủ đề chuyên biệt xem thêm ở [Kotlin Basics](./kotlin/basics.md), [Data Class](./kotlin/data_class.md) và [Sealed Class](./kotlin/sealed_class.md).

## 1. Constructor và thứ tự khởi tạo (`init`)

Một class trong Kotlin có tối đa 1 **primary constructor** (ở header class) và có thể có nhiều **secondary constructor**. Nếu đã có primary constructor, mọi secondary constructor bắt buộc phải ủy quyền về nó qua `: this(...)`.

**Thứ tự chạy khi tạo object:** Các property initializer và các block `init` chạy **theo đúng thứ tự từ trên xuống dưới trong thân class**, và toàn bộ chúng chạy **trước** thân của secondary constructor.

```kotlin
class User(val name: String) {
    val firstProp = "1. Property đầu: $name".also(::println)

    init {
        println("2. Init block")
    }

    constructor(name: String, age: Int) : this(name) {
        println("3. Secondary constructor: age=$age")
    }
}
// Output khi gọi User("Phong", 25):
// 1. Property đầu: Phong
// 2. Init block
// 3. Secondary constructor: age=25
```

## 2. Kế thừa (`final` mặc định) và bẫy gọi `open` trong `init`

Mọi `class` và method trong Kotlin mặc định là **`final`**. Muốn cho kế thừa hoặc override phải gắn tường minh từ khóa `open` (hoặc dùng `abstract`, `sealed`).

Thiết kế này đi theo quy tắc trong sách *Effective Java*: **"Design and document for inheritance or else prohibit it"** (hoặc thiết kế và ghi tài liệu rõ ràng để cho kế thừa, hoặc cấm hẳn việc kế thừa). Mục đích là hạn chế lỗi **fragile base class** (lỗi *class cha mong manh*: sửa một chi tiết nội bộ ở class cha nhưng vô tình làm hỏng hành vi của các class con đang kế thừa nó).

```kotlin
open class Animal(val name: String) {
    open fun makeSound() = println("Animal sound")
}

class Dog(name: String) : Animal(name) {
    override fun makeSound() = println("Bark")
}
```

**Bẫy rất hay gặp: gọi `open` property hoặc `open` method trong `init` của class cha**

Khi tạo object của class con, constructor và `init` của class cha luôn chạy **trước** khi các property của class con được gán giá trị. Nếu class cha gọi một `open` property/method mà class con đã override, nó sẽ đọc phải giá trị chưa khởi tạo mặc định của JVM (`null`, `0`, `false`) và dễ gây `NullPointerException` ngay cả với kiểu non-null `String`:

```kotlin
open class Base {
    open val label: String = "Base"
    init {
        println(label.length) // Nguy hiểm!
    }
}

class Child : Base() {
    override val label: String = "Child"
}

fun main() {
    Child() // NullPointerException tại label.length vì Child.label vẫn đang là null!
}
```

Cách tránh: không gọi hàm/property `open` trong `init` hoặc property initializer của class cha; hãy truyền giá trị qua tham số constructor hoặc để nó là `final`.

## 3. `interface` vs `abstract class`

`interface` trong Kotlin có thể chứa default method implementation và khai báo property, nhưng **property trong `interface` không có backing field (`field`)** nên chỉ có thể là abstract hoặc viết bằng custom getter.

| Tiêu chí | `interface` | `abstract class` |
|----------|-------------|------------------|
| Constructor | Không | Có |
| State (backing field) | Không | Có |
| Đa kế thừa | Implement được nhiều interface | Chỉ kế thừa 1 class |
| Mục đích chính | Định nghĩa hành vi / hợp đồng (contract) | Chia sẻ state và khung logic chung |

Khi một class implement 2 `interface` có cùng tên method đã có thân hàm, compiler bắt buộc phải override để phân giải xung đột bằng cú pháp `super<TênInterface>.tenHam()`:

```kotlin
interface Clickable {
    fun showOff() = println("I'm clickable")
}

interface Focusable {
    fun showOff() = println("I'm focusable")
}

class Button : Clickable, Focusable {
    override fun showOff() {
        super<Clickable>.showOff()
        super<Focusable>.showOff()
    }
}
```

## 4. Visibility Modifiers (Khác Java ở hai điểm quan trọng)

| Modifier | Phạm vi truy cập |
|----------|------------------|
| `public` (mặc định) | Mọi nơi |
| `internal` | Trong cùng module biên dịch (ví dụ cùng Gradle module) |
| `protected` | Chỉ trong class đó và các subclass (không dùng cho top-level) |
| `private` | Trong cùng file (top-level) hoặc cùng class (member) |

Hai điểm khác biệt lớn so với Java:
- `protected` trong Kotlin **không** truy cập được từ các class khác nằm chung package (chỉ subclass mới thấy).
- Kotlin bỏ `package-private` của Java (mọi class chung package đều truy cập được) và thay bằng `internal` (khóa theo module biên dịch), rất hữu ích khi chia multi-module Android để ẩn các class implementation khỏi module bên ngoài.

## 5. Composition over Inheritance trong Kotlin

*Composition over Inheritance* (ưu tiên lắp ghép các thành phần nhỏ thay vì kéo dài cây kế thừa `open class` nhiều tầng) giúp code dễ sửa và tránh lỗi *fragile base class*. Trong Kotlin thường áp dụng bằng:
- Tách hành vi thành các `interface` nhỏ rồi ghép lại bằng **Class Delegation (`by`)** để không phải viết tay các hàm chuyển tiếp (xem mục Delegation tại [Kotlin Basics](./kotlin/basics.md)).
- Dùng `sealed interface` / `sealed class` khi tập các kiểu con là hữu hạn và biết trước lúc biên dịch (xem [Sealed Class](./kotlin/sealed_class.md)).
- Dùng `companion object` thay cho `static` của Java để giữ factory method hoặc hằng số gắn với class (xem mục `object` tại [Kotlin Basics](./kotlin/basics.md)).

## Câu hỏi phỏng vấn nhanh

**Q: `sealed class` khác `abstract class` ở điểm nào?**

`abstract class` cho phép bất kỳ đâu cũng kế thừa được. Còn `sealed class` / `sealed interface` giới hạn toàn bộ **subclass trực tiếp** phải nằm trong **cùng package và cùng module biên dịch** (từ Kotlin 1.5+, không còn bị bó buộc trong cùng 1 file như trước). Nhờ vậy compiler biết đủ mọi nhánh và kiểm tra **exhaustive** (bắt buộc xử lý đủ tất cả các nhánh, không được bỏ sót) khi dùng với `when`.

**Q: `internal` khác `package-private` của Java như thế nào?**

`package-private` trong Java cho phép mọi class trong cùng package truy cập, kể cả khi class đó nằm ở một module khác nhưng đặt trùng tên package. `internal` của Kotlin khóa chặt trong phạm vi cùng **module biên dịch** (ví dụ cùng Gradle module), bất kể khác package bên trong module đó.

**Q: Tại sao không nên gọi `open` method trong khối `init` của class cha?**

Vì `init` của class cha chạy trước khi các property của class con được khởi tạo. Nếu class con override method/property đó và truy cập property riêng của mình, nó sẽ đọc phải giá trị chưa khởi tạo (`null`, `0`, `false`) và có thể gây `NullPointerException` lúc runtime.

Tham khảo: [Classes](https://kotlinlang.org/docs/classes.html), [Inheritance](https://kotlinlang.org/docs/inheritance.html), [Interfaces](https://kotlinlang.org/docs/interfaces.html), [Visibility modifiers](https://kotlinlang.org/docs/visibility-modifiers.html).

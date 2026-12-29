---
title: Extension Function
sidebar_position: 6
---

# Extension Function

Extension function cho phép gắn thêm hàm mới vào một class đã tồn tại mà không cần kế thừa hay viết Decorator pattern (kể cả các class `final` của SDK như `String`, `View`, `Context`).

## 1. Bản chất dưới Java Bytecode

**Q: Extension function có thật sự sửa class gốc không?**

Không. Nó không chèn code vào class gốc. Khi biên dịch sang Java Bytecode, extension function chỉ là một **`public static final` method** đặt trong class của file chứa nó, nhận đối tượng receiver làm tham số đầu tiên.

```kotlin
// File: ImageExtensions.kt
fun ImageView.loadImage(url: String) {
    Glide.with(this.context)
        .load(url)
        .into(this)
}
```

Decompile ra Java:

```java
public final class ImageExtensionsKt {
    public static final void loadImage(@NotNull ImageView $this$loadImage, @NotNull String url) {
        Intrinsics.checkNotNullParameter($this$loadImage, "<this>");
        Intrinsics.checkNotNullParameter(url, "url");
        Glide.with($this$loadImage.getContext())
            .load(url)
            .into($this$loadImage);
    }
}
```

Từ bản chất static method này suy ra ngay 3 hệ quả:
- Không truy cập được thuộc tính hay hàm `private` và `protected` của class gốc.
- Khi gọi từ Java, gọi như hàm static bình thường: `ImageExtensionsKt.loadImage(imageView, url)` (có thể đổi tên class bằng `@file:JvmName("ImageUtils")`).
- Không có tính đa hình lúc runtime (Static Dispatch).

## 2. Static Dispatch (Chọn hàm lúc compile)

Extension function được quyết định dựa trên **kiểu khai báo của biến lúc compile**, không phải kiểu object thực tế lúc runtime.

```kotlin
open class Shape
class Rectangle : Shape()

fun Shape.getName() = "Shape"
fun Rectangle.getName() = "Rectangle"

fun printClassName(s: Shape) {
    println(s.getName()) // Kiểu khai báo của s là Shape
}

fun main() {
    printClassName(Rectangle())
    // Output: Shape (KHÔNG phải Rectangle)
}
```

Lý do: vì `getName()` được biên dịch thành hai static method riêng `getName(Shape)` và `getName(Rectangle)`. Trong `printClassName(s: Shape)`, compiler chỉ nhìn thấy kiểu `Shape` nên nó gắn cứng lời gọi tới `getName(Shape)`.

## 3. Trùng tên với Member Function

- Nếu extension function trùng **cả tên lẫn danh sách tham số** với member function của class, **member function luôn thắng**, extension bị bỏ qua.
- Nếu trùng tên nhưng **khác tham số (overload)** thì extension hoạt động bình thường.

```kotlin
class Example {
    fun printInfo() { println("Member") }
}

fun Example.printInfo() { println("Extension") }          // Bị bỏ qua
fun Example.printInfo(tag: String) { println("$tag: Ext") } // Hoạt động bình thường

fun main() {
    val ex = Example()
    ex.printInfo()       // Output: Member
    ex.printInfo("TAG")  // Output: TAG: Ext
}
```

## 4. Nullable Receiver

Một điểm rất hay của extension function là receiver có thể là **nullable** (`String?`, `Any?`). Ta kiểm tra `this == null` ngay bên trong hàm và bên ngoài gọi thẳng không cần `?.`. Nhiều hàm chuẩn của Kotlin (`orEmpty()`, `isNullOrBlank()`, `Any?.toString()`) đều viết theo cách này.

```kotlin
fun String?.orDefault(default: String = "N/A"): String {
    return if (this.isNullOrBlank()) default else this
}

val name: String? = null
println(name.orDefault()) // Output: N/A (không cần name?.orDefault())
```

## 5. Extension Property

Kotlin cho phép viết extension property, nhưng vì không thể thêm field thật vào class gốc nên extension property **không có backing field (`field`)** và không được gán giá trị khởi tạo trực tiếp. Nó chỉ có thể định nghĩa bằng getter (và setter cho `var` nếu ghi gián tiếp qua API sẵn có của receiver).

```kotlin
val String.lastChar: Char
    get() = this[length - 1]

// Sai: Extension property cannot be initialized because it has no backing field
// val String.tag: String = "default"
```

## 6. Extension khai báo bên trong một Class khác (Member Extension)

Khi khai báo extension của class `Host` bên trong class `Connection`, ta có hai receiver cùng lúc: `Connection` là **dispatch receiver** và `Host` là **extension receiver**.

- Nếu hai bên trùng tên hàm (ví dụ `toString()`), `this` ưu tiên extension receiver (`Host`); muốn gọi của `Connection` phải viết rõ `this@Connection.toString()`.
- Nếu `Connection` là `open` và được class con override lại extension đó: lời gọi sẽ là **virtual (đa hình)** theo kiểu runtime của dispatch receiver (`Connection`), nhưng vẫn là **static** theo kiểu compile của extension receiver (`Host`).

```kotlin
open class Base
class Derived : Base()

open class Caller {
    open fun Base.print() = println("Base in Caller")
    open fun Derived.print() = println("Derived in Caller")

    fun call(b: Base) {
        b.print() // Dispatch theo runtime của Caller, nhưng static theo kiểu Base của b
    }
}

class SubCaller : Caller() {
    override fun Base.print() = println("Base in SubCaller")
    override fun Derived.print() = println("Derived in SubCaller")
}

fun main() {
    Caller().call(Derived())    // Output: Base in Caller
    SubCaller().call(Derived()) // Output: Base in SubCaller
}
```

Tham khảo: [Extensions](https://kotlinlang.org/docs/extensions.html).

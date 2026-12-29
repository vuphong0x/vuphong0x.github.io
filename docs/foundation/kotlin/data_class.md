---
title: Data Class
sidebar_position: 4
---

# Data Class

`data class` được tạo ra để chứa dữ liệu. Compiler tự sinh sẵn `equals()`, `hashCode()`, `toString()`, `copy()` và `componentN()`, giúp bỏ qua rất nhiều boilerplate code.

## 1. Điều kiện khai báo Data Class

Một `data class` phải thỏa các điều kiện sau:
- Primary constructor phải có ít nhất 1 tham số.
- Mọi tham số trong primary constructor phải khai báo `val` hoặc `var`.
- Không thể là `abstract`, `open`, `sealed` hoặc `inner` (nó mặc định là `final`).

Dù không thể làm class cha (`open`), `data class` vẫn kế thừa được class khác (`open` / `abstract` / `sealed class`) và implement `interface` bình thường.

## 2. Tại sao tham số primary constructor phải là `val` hoặc `var`?

Nếu không có `val`/`var`, tham số trong constructor chỉ là tham số tạm, chỉ dùng được trong khối `init` và khởi tạo field, không tồn tại thành property của object. Vì `equals()`, `hashCode()`, `toString()`, `copy()` và `componentN()` đều cần đọc dữ liệu từ các property của object, compiler buộc tham số primary constructor phải là `val` hoặc `var` để sinh backing field cùng getter/setter.

Dưới góc nhìn Java Bytecode, `data class User(val name: String, val age: Int)` tương đương với:

```java
public final class User {
    private final String name;
    private final int age;

    public User(String name, int age) {
        this.name = name;
        this.age = age;
    }

    public final String getName() { return name; }
    public final int getAge() { return age; }

    public final String component1() { return name; }
    public final int component2() { return age; }

    public final User copy(String name, int age) {
        return new User(name, age);
    }

    // Hỗ trợ gọi copy() với default arguments
    public static User copy$default(User user, String name, int age, int mask, Object obj) {
        if ((mask & 1) != 0) name = user.name;
        if ((mask & 2) != 0) age = user.age;
        return user.copy(name, age);
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof User)) return false;
        User other = (User) o;
        return age == other.age && Intrinsics.areEqual(name, other.name);
    }

    @Override
    public int hashCode() {
        return name.hashCode() * 31 + Integer.hashCode(age);
    }

    @Override
    public String toString() {
        return "User(name=" + name + ", age=" + age + ")";
    }
}
```

## 3. Hàm `copy()` là Shallow Copy

Hàm `copy()` chỉ sao chép nông (*shallow copy*): nó tạo object `User` mới trên Heap, nhưng các thuộc tính là reference type (như `Address`, `MutableList`) vẫn trỏ về cùng instance cũ. Sửa nội dung object lồng nhau ở bản gốc sẽ làm bản sao đổi theo.

```kotlin
data class Cart(val id: String, val items: MutableList<String>)

val cart1 = Cart("1", mutableListOf("Book"))
val cart2 = cart1.copy()

cart1.items.add("Pen")
println(cart2.items) // [Book, Pen] vì cả hai cùng trỏ vào 1 MutableList
```

Khi dùng `data class` làm UI State (ví dụ với `StateFlow` hay Compose), nên dùng read-only `List` và tạo bản sao mới (`items = current.items + "Pen"`) thay vì giữ `MutableList` bên trong `data class`.

## 4. Các lỗi rất hay gặp với Data Class

**a. Property khai báo trong thân class bị bỏ qua**

Compiler chỉ đưa các property trong **primary constructor** vào `equals()`, `hashCode()`, `toString()`, `copy()` và `componentN()`. Mọi property khai báo trong thân class đều không được tính tới:

```kotlin
data class User(val id: String) {
    var isSelected: Boolean = false
}

val u1 = User("1").apply { isSelected = true }
val u2 = User("1").apply { isSelected = false }

println(u1 == u2)         // true! Dù isSelected khác nhau
println(u1.copy().isSelected) // false! copy() không sao chép isSelected
```

Trên Android, lỗi này hay làm `DiffUtil` hoặc `StateFlow` tưởng hai state bằng nhau và bỏ qua không vẽ lại UI.

**b. Chứa `Array` (`IntArray`, `ByteArray`, `Array<T>`)**

Với mảng trên JVM, `equals()` mặc định so sánh địa chỉ tham chiếu chứ không so sánh từng phần tử. Hai instance `data class` chứa hai mảng có nội dung giống hệt nhau vẫn trả về `false` khi dùng `==`:

```kotlin
data class Packet(val bytes: ByteArray)

val p1 = Packet(byteArrayOf(1, 2, 3))
val p2 = Packet(byteArrayOf(1, 2, 3))
println(p1 == p2) // false!
```

Nếu `data class` có thuộc tính là `Array`, phải tự override `equals()` và `hashCode()` bằng `contentEquals()` và `contentHashCode()`, hoặc đổi sang `List` nếu không bắt buộc dùng mảng.

**c. Destructuring (`componentN`) phụ thuộc thứ tự, không phụ thuộc tên**

`val (first, last) = person` thực chất gọi `person.component1()` và `person.component2()`. Nếu sau này đổi thứ tự 2 tham số cùng kiểu `String` trong constructor (`lastName` lên trước `firstName`), code destructuring vẫn compile bình thường nhưng giá trị bị đảo ngược âm thầm.

## 5. `==`, `===` và override hàm tự sinh

Nhờ `equals()` tự sinh theo dữ liệu constructor, `userOriginal == userCopy` trả về `true` còn `userOriginal === userCopy` trả về `false` (xem thêm phân biệt `==` và `===` tại [Kotlin Basics](./basics.md)).

Ta có thể override `equals()`, `hashCode()`, `toString()`. Khi đó compiler dùng bản override thay cho bản tự sinh, còn các hàm không override vẫn sinh dựa trên primary constructor. Một trường hợp rất thực tế là override `toString()` cho các model chứa token, mật khẩu hoặc số thẻ để tránh lộ thông tin nhạy cảm vào log hay Crashlytics:

```kotlin
data class Credentials(val username: String, val password: String) {
    override fun toString(): String = "Credentials(username=$username, password=***)"
}
```

Tham khảo: [Data classes](https://kotlinlang.org/docs/data-classes.html).

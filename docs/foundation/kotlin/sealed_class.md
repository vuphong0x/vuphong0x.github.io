---
title: Sealed Class và Sealed Interface
sidebar_position: 5
---

# Sealed Class và Sealed Interface

`sealed class` và `sealed interface` biểu diễn một hệ thống phân cấp đóng (restricted hierarchy): tập hợp toàn bộ các class con trực tiếp đã được biết trước lúc biên dịch.

Từ Kotlin 1.5 trở đi, tất cả **subclass trực tiếp** của một sealed class/interface phải nằm trong **cùng package và cùng module biên dịch** (không còn bị bó buộc trong cùng 1 file như trước đây). Subclass gián tiếp (kế thừa từ một `open` subclass của sealed class) thì có thể đặt ở package khác.

## 1. Ví dụ và tính Exhaustive của `when`

Nhờ biết hết các nhánh lúc biên dịch, khi dùng `when` trên sealed type, compiler kiểm tra tính **exhaustive** (từ Kotlin 1.7 áp dụng cho cả `when` expression lẫn statement) và báo lỗi ngay nếu thiếu nhánh.

```kotlin
sealed interface UiState {
    data object Loading : UiState
    data class Success(val data: List<String>) : UiState
    data class Error(val message: String) : UiState
}

fun render(state: UiState) {
    when (state) {
        UiState.Loading -> showSpinner()
        is UiState.Success -> showList(state.data)
        is UiState.Error -> showError(state.message)
    }
}
```

*Lưu ý về nhánh `else`:* Không nên thêm `else -> ...` vào `when` khi duyệt sealed type. Nếu có `else`, sau này bạn thêm trạng thái mới như `data object Empty : UiState` mà quên xử lý trong `render()`, compiler sẽ im lặng đẩy nó vào `else` thay vì báo lỗi biên dịch.

## 2. `sealed class` vs `sealed interface`

`sealed interface` được thêm từ Kotlin 1.5 và thường là lựa chọn mặc định gọn hơn cho UI State hoặc Domain Error. Chọn loại nào tùy theo nhu cầu:

- **Dùng `sealed class`** khi các nhánh cần dùng chung **constructor parameter / state** (backing field) hoặc logic khởi tạo chung. Nhược điểm là mỗi subclass chỉ kế thừa được 1 class.
- **Dùng `sealed interface`** khi không cần state chung hoặc cần **đa kế thừa** (một error/state có thể thuộc nhiều nhóm sealed khác nhau). Thậm chí một `enum class` cũng có thể implement `sealed interface`.

```kotlin
sealed interface LoginError
sealed interface PaymentError

// Một error dùng chung thuộc cả 2 hierarchy
data object NetworkUnavailable : LoginError, PaymentError
data object InvalidCredentials : LoginError
data class InsufficientFunds(val missing: Long) : PaymentError
```

Với nhánh không mang dữ liệu (như `Loading`, `NetworkUnavailable`), nên dùng `data object` (Kotlin 1.9+) thay cho `object` thường để log `toString()` đẹp và có `equals()`/`hashCode()` nhất quán với `data class` (xem thêm [Kotlin Basics](./basics.md)).

## 3. Dưới góc nhìn Java Bytecode

`sealed class` bản chất được biên dịch thành một `abstract class` có **constructor `protected` / `private`** kèm synthetic marker (`DefaultConstructorMarker`). Nhờ đó, code Kotlin ngoài module hoặc code Java bên ngoài không thể tự ý `extends` thêm nhánh mới vào hệ thống phân cấp này.

## 4. So sánh `Enum`, `Sealed Class/Interface` và `Abstract Class`

| Tiêu chí | `enum class` | `sealed class` / `sealed interface` | `abstract class` |
|----------|--------------|-------------------------------------|------------------|
| Số lượng instance mỗi nhánh | Cố định 1 instance (singleton) | Tùy ý (`data class` nhiều instance, `data object` singleton) | Tùy ý |
| Cấu trúc dữ liệu mỗi nhánh | Giống nhau giữa mọi hằng số | Mỗi nhánh có thuộc tính riêng biệt | Tự do |
| Phạm vi khai báo subclass | Ngay bên trong `enum` | Cùng package và cùng module | Bất kỳ đâu |
| Exhaustive `when` | Có | Có | Không (luôn cần `else`) |

Ví dụ: `enum class` hợp cho danh sách cố định như `SortOrder` (`ASC`, `DESC`), còn `sealed` hợp cho kết quả tải dữ liệu nơi `Success` mang `List<User>` trong khi `Error` mang `Throwable` và mã lỗi.

Tham khảo: [Sealed classes and interfaces](https://kotlinlang.org/docs/sealed-classes.html).

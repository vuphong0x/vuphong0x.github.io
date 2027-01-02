---
title: Sealed Class và Sealed Interface
sidebar_position: 5
---

# Sealed Class và Sealed Interface

`sealed class` và `sealed interface` biểu diễn một **hệ thống phân cấp đóng (*restricted hierarchy*)**: toàn bộ tập hợp subclass trực tiếp đã được biết trước tại thời điểm biên dịch. Trong Android hiện đại, đây là công cụ chuẩn để mô hình hóa **UI State**, **User Action (Intent)** và **Domain Error / Result** một cách an toàn kiểu dữ liệu.

Từ Kotlin 1.5 trở đi, tất cả **subclass trực tiếp** của một sealed class/interface phải nằm trong **cùng package và cùng module biên dịch** (không còn bị bó buộc trong cùng 1 file như trước đây). Subclass gián tiếp (kế thừa từ một `open` subclass của sealed class) có thể đặt ở package khác.

## 1. Tính Exhaustive của `when` — lợi thế lớn nhất

Nhờ biết hết các nhánh lúc biên dịch, khi dùng `when` trên sealed type, compiler kiểm tra tính **exhaustive** (từ Kotlin 1.7 áp dụng cho cả `when` expression lẫn statement) và báo lỗi biên dịch ngay nếu bạn quên xử lý một nhánh.

```kotlin
sealed interface UiState<out T> {
    data object Loading : UiState<Nothing>
    data object Empty : UiState<Nothing>
    data class Content<T>(val items: List<T>, val isRefreshing: Boolean = false) : UiState<T>
    data class Error(val reason: DomainError, val canRetry: Boolean = true) : UiState<Nothing>
}

fun render(state: UiState<Order>) {
    when (state) {
        UiState.Loading -> showSkeleton()
        UiState.Empty -> showEmptyPlaceholder()
        is UiState.Content -> showOrders(state.items, state.isRefreshing)
        is UiState.Error -> showErrorBanner(state.reason, state.canRetry)
    }
}
```

> **Tuyệt đối tránh nhánh `else -> ...` khi duyệt sealed type:** Nếu bạn viết `else`, sau này đồng đội thêm nhánh mới (ví dụ `data object SessionExpired : UiState<Nothing>`) mà quên cập nhật `render()`, compiler sẽ im lặng đẩy trạng thái mới vào `else` thay vì báo lỗi ngay lúc build!

## 2. `sealed class` vs `sealed interface`

`sealed interface` được thêm từ Kotlin 1.5 và thường là **lựa chọn mặc định** gọn hơn cho UI State hoặc Domain Error.

| Tiêu chí | `sealed interface` | `sealed class` |
|----------|--------------------|----------------|
| Constructor parameter / backing field chung | Không | Có (ví dụ `sealed class ApiError(val code: Int)`) |
| Đa kế thừa (1 class thuộc nhiều nhóm sealed) | **Có** | Không (JVM chỉ đơn kế thừa class) |
| Cho phép `enum class` implement | **Có** | Không |
| Bytecode nhẹ hơn cho nhánh không state | Rất gọn | Sinh constructor `protected` + synthetic marker |

Ví dụ sức mạnh đa kế thừa của `sealed interface` khi chia sẻ lỗi dùng chung giữa nhiều tính năng:

```kotlin
sealed interface LoginError
sealed interface PaymentError

// Một error dùng chung thuộc cả 2 hierarchy mà không phải lặp lại định nghĩa
data object NetworkUnavailable : LoginError, PaymentError
data object InvalidCredentials : LoginError
data class InsufficientFunds(val missingAmount: Long) : PaymentError
```

Với các nhánh không mang dữ liệu (`Loading`, `Empty`, `NetworkUnavailable`), hãy dùng **`data object`** (Kotlin 1.9+) thay cho `object` thường để nhận `toString()` sạch đẹp khi debug/log và có `equals()`/`hashCode()` nhất quán với `data class` (xem thêm [Kotlin Basics](./basics.md)).

## 3. So sánh `enum class`, `sealed class/interface` và `abstract class`

| Tiêu chí | `enum class` | `sealed class` / `sealed interface` | `abstract class` |
|----------|--------------|-------------------------------------|------------------|
| Số lượng instance mỗi nhánh | Cố định 1 instance (singleton) | Tùy ý (`data class` nhiều instance, `data object` singleton) | Tùy ý |
| Cấu trúc dữ liệu mỗi nhánh | Giống nhau giữa mọi hằng số | Mỗi nhánh mang bộ thuộc tính riêng biệt | Tự do |
| Phạm vi khai báo subclass | Ngay bên trong `enum` | Cùng package và cùng module | Bất kỳ đâu |
| Exhaustive `when` | Có | Có | Không (luôn cần `else`) |

**Quy tắc chọn nhanh:** Dùng `enum class` cho tập hằng số đồng nhất (`SortOrder.ASC`, `SortOrder.DESC`); dùng `sealed` khi mỗi nhánh mang cấu trúc dữ liệu khác nhau (`Success` chứa `List<User>`, `Error` chứa `errorCode` và `retryAfterMs`).

## 4. Dưới góc nhìn Java Bytecode & Multi-Module

- **Java Bytecode:** `sealed class` được biên dịch thành `abstract class` có constructor `private`/`protected` kèm tham số synthetic `DefaultConstructorMarker`, ngăn code ngoài module hoặc Java tự ý `extends` thêm nhánh.
- **Ranh giới Multi-Module:** Vì mọi subclass trực tiếp phải nằm trong **cùng module biên dịch**, một `sealed interface` khai báo ở `:core:model` **không thể** được implement thêm ở `:feature:auth`. Khi thiết kế app đa module, hãy đặt toàn bộ các nhánh dùng chung trong `:core:model` (ví dụ `AppError`), còn state/action đặc thù màn hình đặt ngay trong module `:feature:*` tương ứng.
- **Kotlinx Serialization & R8/ProGuard:** Với `@Serializable sealed interface`, Kotlinx Serialization tự thêm trường phân biệt `type` khi serialize/deserialize đa hình mà không cần viết custom adapter thủ công.

Tham khảo: [Sealed classes and interfaces](https://kotlinlang.org/docs/sealed-classes.html).

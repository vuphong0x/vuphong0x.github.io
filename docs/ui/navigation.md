---
title: Jetpack Navigation
---

# Jetpack Navigation

Jetpack Navigation quản lý luồng chuyển màn hình, Back Stack và Deep Link trong kiến trúc Single-Activity (cả Fragment lẫn Jetpack Compose).

## 1. Type-Safe Routing trong Navigation 2.8+

Trước bản 2.8, Navigation Compose dùng route dạng chuỗi (`"profile/{userId}"`), rất dễ gõ sai tên tham số hoặc lệch kiểu lúc runtime. Từ **Navigation 2.8.0+**, ta định nghĩa route bằng Kotlin Serialization (`@Serializable`) để compiler kiểm tra kiểu ngay lúc biên dịch:

```kotlin
@Serializable
data object Home

@Serializable
data class UserProfile(val userId: String)

@Composable
fun AppNavHost(navController: NavHostController) {
    NavHost(navController = navController, startDestination = Home) {
        composable<Home> {
            HomeScreen(
                onOpenProfile = { id -> navController.navigate(UserProfile(id)) },
            )
        }
        composable<UserProfile>(
            deepLinks = listOf(navDeepLink<UserProfile>(basePath = "https://example.com/user")),
        ) { backStackEntry ->
            val route: UserProfile = backStackEntry.toRoute()
            ProfileScreen(userId = route.userId)
        }
    }
}
```

*(Chú ý tên tham số là **`deepLinks = listOf(...)`** ở dạng số nhiều, không phải `deepLink`.)*

Ưu điểm lớn nhất của `toRoute<T>()` là có thể đọc thẳng trong **`ViewModel`** thông qua `SavedStateHandle`, tách sạch logic đọc tham số khỏi tầng UI:

```kotlin
class ProfileViewModel(savedStateHandle: SavedStateHandle) : ViewModel() {
    private val route = savedStateHandle.toRoute<UserProfile>()
    val userId: String = route.userId
}
```

Với kiểu custom phức tạp hơn primitive/String (như object lồng nhau), cần cung cấp thêm `typeMap` với `NavType` tùy biến. Tuy nhiên chỉ nên truyền ID hoặc tham số nhỏ qua route, không nhồi object lớn vì dữ liệu vẫn đi qua `SavedStateHandle`/`Bundle` (dễ dính giới hạn Binder ~1MB và làm dữ liệu nhanh cũ).

## 2. Quản lý Back Stack và Multiple Back Stacks

Các thao tác điều hướng hay dùng thực tế:

- **Chống double-click mở 2 màn giống nhau:** dùng `launchSingleTop = true`.
- **Xóa màn Login sau khi đăng nhập thành công:** dùng `popUpTo` kết hợp `inclusive = true`:

```kotlin
navController.navigate(Home) {
    popUpTo<Login> { inclusive = true }
    launchSingleTop = true
}
```

- **Multiple Back Stacks cho Bottom Navigation:** giữ nguyên trạng thái và Back Stack riêng của từng tab bằng bộ 3 `saveState` + `launchSingleTop` + `restoreState`:

```kotlin
navController.navigate(tabRoute) {
    popUpTo(navController.graph.findStartDestination().id) {
        saveState = true
    }
    launchSingleTop = true
    restoreState = true
}
```

## 3. Nested Navigation Graph và Scope của ViewModel

Gom một luồng nhiều bước (như Checkout gồm Giỏ hàng -> Địa chỉ -> Thanh toán) vào một **Nested Navigation Graph** giúp:
- Scope một `ViewModel` chung cho đúng luồng đó (`by navGraphViewModels(...)` ở Fragment hoặc `hiltViewModel(parentEntry)` ở Compose).
- Ngay khi người dùng hoàn tất hoặc thoát khỏi luồng Checkout, `ViewModel` tự động `onCleared()` giải phóng RAM, không sống dai tới tận lúc đóng Activity.

## 4. Nguyên tắc tách phụ thuộc, Deep Link và Predictive Back

- **Không truyền `NavController` xuống Screen composable con:** chỉ đặt `NavController` ở tầng `NavHost` và truyền event lambda xuống màn hình con (`onUserClick: (String) -> Unit`). Cách này giúp Screen dễ viết Preview, dễ test độc lập và dễ dùng trong kiến trúc multi-module.
- **Deep Link là input từ bên ngoài:** dù dùng App Links đã xác minh, luôn kiểm tra định dạng tham số và quyền truy cập (authorization) ở tầng dữ liệu/backend, không tin nguyên tham số trong URI (xem [Permissions và App Links](../security/permissions-components.md#app-links)).
- **Predictive Back (Android 13/14+):** Navigation hỗ trợ animation vuốt back xem trước; tránh giữ `OnBackPressedCallback(isEnabled = true)` chặn mọi lúc nếu không thực sự cần chặn (xem chi tiết tại [Activity & Fragment](../android-core/activity-fragment.md)).

Tham khảo: [Navigation Compose](https://developer.android.com/develop/ui/compose/navigation), [Navigation 2.8 release notes](https://developer.android.com/jetpack/androidx/releases/navigation#2.8.0).

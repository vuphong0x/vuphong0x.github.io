---
title: DataStore, schema và lỗi lưu trữ
---

# DataStore: cấu hình nhỏ, cập nhật atomic và error policy

DataStore là thư viện Jetpack thay thế `SharedPreferences`, phù hợp lưu cấu hình nhỏ dưới dạng **Preferences (key–value)** hoặc **Typed DataStore** (qua `Serializer` như Protobuf hoặc Kotlinx Serialization JSON). Với truy vấn quan hệ, cập nhật từng phần trên tập dữ liệu lớn hoặc outbox đồng bộ, hãy dùng [Room](./room.md).

## 1. So sánh `SharedPreferences`, `Preferences DataStore` và `Typed DataStore`

| Tiêu chí | `SharedPreferences` (Cũ) | `Preferences DataStore` | `Typed DataStore` (Proto / JSON) |
|----------|--------------------------|-------------------------|----------------------------------|
| API bất đồng bộ | Đồng bộ (dễ chặn Main Thread / ANR khi `apply()` chờ fsync lúc `onStop`) | **Coroutines + Flow** (main-safe) | **Coroutines + Flow** (main-safe) |
| An toàn kiểu (Type Safety) | Không (lỗi kiểu lúc runtime) | Theo từng `Key<T>` | **Schema đầy đủ lúc compile** |
| Xử lý lỗi đọc/ghi | Ném runtime exception khó kiểm soát | Tích hợp `catch` trên Flow & `ReplaceFileCorruptionHandler` | Tích hợp `catch` & `ReplaceFileCorruptionHandler` |
| Cập nhật Atomic | Không hoàn toàn an toàn đa luồng | **Transactional `edit {}`** | **Transactional `updateData {}`** |
| Phù hợp cho | Code legacy chưa kịp migrate | Theme, cờ onboarding, ngôn ngữ | Struct cấu hình có nhiều field liên quan nhau |

> **Lưu ý bảo mật:** DataStore **không tự mã hóa** dữ liệu lưu trên đĩa. Type safety không thay thế cơ chế mã hóa credential; với token/bí mật nhạy cảm, xem [Security Model & Keystore](../security/security-model.md#keystore).

## 2. Một instance duy nhất cho mỗi file + Migration & Corruption Handler

Không bao giờ tạo nhiều instance `DataStore` trỏ cùng một file trong cùng process (sẽ ném `IllegalStateException`). Đặt delegate ở top-level hoặc quản lý như `@Singleton` trong DI, đồng thời cấu hình rõ `SharedPreferencesMigration` và `ReplaceFileCorruptionHandler`:

```kotlin
val Context.settingsStore: DataStore<Preferences> by preferencesDataStore(
    name = "settings",
    corruptionHandler = ReplaceFileCorruptionHandler { ex ->
        // Ghi telemetry lỗi corrupt file trước khi quyết định fallback về mặc định
        logCorruption(ex)
        emptyPreferences()
    },
    produceMigrations = { context ->
        listOf(SharedPreferencesMigration(context, "legacy_prefs"))
    },
)

class SettingsRepository(private val store: DataStore<Preferences>) {
    private val darkMode = booleanPreferencesKey("dark_mode")

    val useDarkMode: Flow<Boolean> = store.data
        .catch { error ->
            if (error is IOException) emit(emptyPreferences()) else throw error
        }
        .map { prefs -> prefs[darkMode] ?: false }

    suspend fun setDarkMode(enabled: Boolean) {
        store.edit { prefs -> prefs[darkMode] = enabled }
    }
}
```

*(Nếu ứng dụng chạy nhiều process và cần đọc/ghi cùng một DataStore, phải dùng `MultiProcessDataStoreFactory` thay vì `preferencesDataStore` mặc định.)*

## 3. Atomic update không phải multi-store transaction

- `edit { ... }` / `updateData { ... }` đảm bảo tính atomic trên **chính file DataStore đó**. Không đọc giá trị ra ngoài rồi tính toán và ghi lại (dễ gây *lost update* khi 2 coroutine cập nhật đồng thời); hãy đọc và tính ngay bên trong lambda `edit`/`updateData`.
- Một lệnh cập nhật DataStore **không atomic** với Room transaction hay HTTP request. Nếu hai bản ghi phải đồng bộ cùng nhau (như tin nhắn + outbox), hãy đặt chúng trong cùng một transaction của Room.

## 4. Chính sách xử lý lỗi đọc và Corruption

Không phải lỗi đọc nào cũng nên âm thầm nuốt thành `emptyPreferences()`:

- Với tùy chọn giao diện (Dark Mode, kích thước chữ), fallback về mặc định là chấp nhận được.
- Với cờ đồng ý quyền riêng tư (*consent*), trạng thái onboarding quan trọng hoặc cấu hình liên quan bảo mật, fallback im lặng có thể gây sai nghiệp vụ — hãy log telemetry rõ ràng và xử lý có chủ đích.
- Với Typed DataStore (Proto / JSON), phải kiểm thử tương thích schema cũ → mới (default values, bỏ/đổi field) trước khi phát hành.

## 5. Main safety và bẫy `runBlocking`

- Không bao giờ viết `runBlocking { dataStore.data.first() }` trên **Main Thread** (đặc biệt trong `Application.onCreate()` hoặc `Activity.onCreate()`) vì đọc đĩa lần đầu có thể kéo dài startup hoặc gây ANR.
- Với API đồng bộ (như OkHttp `Interceptor`), tránh gọi `runBlocking` chéo thread pool gây deadlock; hãy duy trì cache trong bộ nhớ được đồng bộ từ Flow hoặc thiết kế ranh giới khởi tạo bất đồng bộ rõ ràng.

Nguồn: [DataStore guide](https://developer.android.com/topic/libraries/architecture/datastore).

## Đọc sâu và thực hành

[Room](./room.md) · [Offline-first](./offline-first.md) · [State recovery](../android-core/state-recovery.md).

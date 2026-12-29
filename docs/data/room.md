---
title: Room Database
---

# Room Database

Room là lớp trừu tượng bên trên SQLite của Android Jetpack. Điểm mạnh lớn nhất của Room là **kiểm tra cú pháp SQL và ánh xạ kiểu dữ liệu ngay lúc compile** (thay vì đợi tới runtime mới crash) và tích hợp sẵn với `suspend` function, `Flow`, và `PagingSource`.

## 1. Ba thành phần cốt lõi

**a. Entity** đại diện cho một bảng trong SQLite:

```kotlin
@Entity(
    tableName = "users",
    indices = [Index(value = ["email"], unique = true)],
)
data class UserEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    @ColumnInfo(name = "first_name") val firstName: String,
    val lastName: String,
    val email: String,
)
```

**b. DAO (Data Access Object)** khai báo các câu truy vấn; Room tự sinh code triển khai lúc biên dịch:

```kotlin
@Dao
interface UserDao {
    @Query("SELECT * FROM users")
    fun observeAll(): Flow<List<UserEntity>>

    @Query("SELECT * FROM users WHERE id = :id")
    fun observeById(id: Long): Flow<UserEntity?>

    @Upsert
    suspend fun upsertAll(users: List<UserEntity>)

    @Delete
    suspend fun delete(user: UserEntity)
}
```

**c. Database** kế thừa `RoomDatabase`, giữ danh sách Entity, phiên bản schema và các DAO:

```kotlin
@Database(entities = [UserEntity::class], version = 1, exportSchema = true)
@TypeConverters(DateConverters::class)
abstract class AppDatabase : RoomDatabase() {
    abstract fun userDao(): UserDao
}
```

*(Các kiểu Kotlin/Java không có sẵn trong SQLite như `Instant`, `LocalDate`, `List<String>` cần viết `TypeConverter` chuyển qua lại `Long` hoặc `String`.)*

## 2. Tại sao không được query Database trên Main Thread?

Đọc/ghi SQLite là thao tác disk I/O (có thể mất hàng chục đến hàng trăm mili-giây nếu bảng lớn hoặc bị khóa ghi). Chạy trực tiếp trên Main Thread sẽ làm rớt khung hình (jank) hoặc gây **ANR**. Vì vậy Room mặc định chặn mọi query đồng bộ trên Main Thread bằng `IllegalStateException` (trừ khi bật `.allowMainThreadQueries()`, chỉ nên dùng lúc test).

Với các hàm DAO đánh dấu **`suspend`** hoặc trả về **`Flow`**, Room tự động chuyển việc thực thi sang **internal query/transaction executor** ở background thread, nên gọi chúng từ `viewModelScope` trên Main Thread là hoàn toàn **main-safe** (không cần bọc thêm `withContext(Dispatchers.IO)` một cách máy móc).

## 3. Ba cạm bẫy thực chiến rất hay gặp ở Room

### a. `@Insert(onConflict = OnConflictStrategy.REPLACE)` vs `@Upsert`
`OnConflictStrategy.REPLACE` trong SQLite thực chất là **`DELETE` dòng cũ rồi `INSERT` dòng mới**. Điều này gây hai hậu quả nguy hiểm:
- Nếu bảng con có `ForeignKey(onDelete = ForeignKey.CASCADE)` trỏ về bảng này, lệnh `REPLACE` sẽ kích hoạt **`DELETE` và xóa sạch toàn bộ dữ liệu liên quan ở bảng con**!
- Nếu dòng cũ có các cột cục bộ không nằm trong bản ghi mới (hoặc tự tăng `autoGenerate`), giá trị cũ sẽ bị mất hoặc đổi ID.

Từ **Room 2.5+**, ưu tiên dùng **`@Upsert`** (chạy `INSERT ... ON CONFLICT DO UPDATE`): nếu trùng khóa chính thì cập nhật tại chỗ mà **không** xóa dòng cũ và không kích hoạt `CASCADE DELETE`.

### b. Quan hệ `@Relation` bắt buộc phải gắn `@Transaction`
Khi truy vấn quan hệ 1-N hoặc N-N bằng `@Relation` (ví dụ `UserWithPosts`), bên dưới Room thực hiện **2 câu SQL riêng biệt** (1 câu lấy `users`, 1 câu lấy `posts`). Nếu không gắn **`@Transaction`** lên hàm DAO, dữ liệu có thể thay đổi ở giữa hai câu query khiến kết quả bị lệch nhau (Room cũng sẽ cảnh báo lúc compile).

```kotlin
data class UserWithPosts(
    @Embedded val user: UserEntity,
    @Relation(parentColumn = "id", entityColumn = "user_id")
    val posts: List<PostEntity>,
)

@Transaction
@Query("SELECT * FROM users WHERE id = :userId")
fun observeUserWithPosts(userId: Long): Flow<UserWithPosts?>
```

*(Cột `user_id` làm Foreign Key ở bảng `posts` nên được đánh chỉ mục bằng `@ColumnInfo(index = true)` hoặc `indices = [Index("user_id")]` trong `@Entity` để tránh full-table scan mỗi khi xóa/sửa bảng cha.)*

### c. `Flow` của Room theo dõi theo cấp bảng (`InvalidationTracker`)
Room phát hiện thay đổi ở **cấp độ bảng**, không phải từng dòng. Nếu bạn đang collect `observeById(1)` nhưng có thao tác cập nhật dòng `id = 2` trong cùng bảng `users`, Room vẫn kích hoạt truy vấn lại và phát lại đúng `UserEntity(id = 1)`. Vì vậy với query theo ID cụ thể, nên gắn **`.distinctUntilChanged()`** ở Repository để tránh re-render UI không cần thiết.

## 4. Migrations (Nâng cấp Schema an toàn)

Bật `exportSchema = true` (kèm thư mục schema trong Gradle) để Room xuất file JSON schema cho từng version, phục vụ cả AutoMigration lẫn viết test.

### a. AutoMigration (Room 2.4+)
Phù hợp cho các thay đổi đơn giản (thêm bảng, thêm cột mới có giá trị mặc định). Nếu đổi tên hoặc xóa cột/bảng, bổ sung `AutoMigrationSpec` với `@RenameTable`, `@DeleteTable`, `@RenameColumn`, `@DeleteColumn`:

```kotlin
@Database(
    version = 2,
    entities = [UserEntity::class],
    autoMigrations = [
        AutoMigration(from = 1, to = 2, spec = AppDatabase.Migration1To2::class),
    ],
    exportSchema = true,
)
abstract class AppDatabase : RoomDatabase() {
    @RenameColumn(tableName = "users", fromColumnName = "first_name", toColumnName = "given_name")
    class Migration1To2 : AutoMigrationSpec
}
```

### b. Manual Migration
Dùng khi thay đổi phức tạp hơn (đổi kiểu dữ liệu cột, tách bảng, tính toán dữ liệu cũ sang cột mới).

**Lưu ý rất hay gây crash:** Tên bảng, tên cột và ràng buộc `NOT NULL` trong câu SQL phải **khớp tuyệt đối** với khai báo Kotlin Entity. Ví dụ thêm `@ColumnInfo(name = "phone_number") val phoneNumber: String = ""` (kiểu **non-null**) vào bảng `users`, câu SQL bắt buộc phải có `NOT NULL DEFAULT ''` và đúng tên `phone_number`; viết thiếu `NOT NULL` hoặc lệch tên cột sẽ crash `Migration didn't properly handle`:

```kotlin
val MIGRATION_1_2 = object : Migration(1, 2) {
    override fun migrate(db: SupportSQLiteDatabase) {
        db.execSQL("ALTER TABLE users ADD COLUMN phone_number TEXT NOT NULL DEFAULT ''")
    }
}

val db = Room.databaseBuilder(applicationContext, AppDatabase::class.java, "app.db")
    .addMigrations(MIGRATION_1_2)
    .build()
```

Tránh gọi `.fallbackToDestructiveMigration()` làm phương án mặc định trên app production vì nó sẽ xóa sạch dữ liệu người dùng nếu quên viết đường migration.

### c. Kiểm thử Migration bằng `MigrationTestHelper`
Không test migration thủ công bằng cách cài bản cũ rồi cài đè bản mới. Thêm dependency `androidx.room:room-testing` và dùng `MigrationTestHelper`: tạo DB ở version cũ từ file schema JSON, chèn dữ liệu mẫu, rồi gọi `runMigrationsAndValidate(...)` lên version mới để xác nhận cả schema lẫn dữ liệu cũ đều còn nguyên vẹn (xem thêm [Offline-first](./offline-first.md#migrations)).

Tham khảo: [Accessing data with Room DAOs](https://developer.android.com/training/data-storage/room/accessing-data), [Define relationships](https://developer.android.com/training/data-storage/room/relationships), [Migrate your Room database](https://developer.android.com/training/data-storage/room/migrating-db-versions), [MigrationTestHelper](https://developer.android.com/reference/androidx/room/testing/MigrationTestHelper).

## Đọc sâu và thực hành

[Offline-first và đồng bộ](./offline-first.md) · [Paging 3](./paging.md) · [DataStore](./datastore.md).

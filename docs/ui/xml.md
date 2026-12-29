---
title: XML Views, ViewBinding và RecyclerView
---

# XML Views, ViewBinding và RecyclerView

Dù Jetpack Compose là hướng đi chính cho màn hình mới, rất nhiều dự án Android production vẫn chạy XML Views hoặc kết hợp song song XML và Compose. Nắm rõ chi phí layout, `ViewBinding`, `RecyclerView` và interop giúp tránh leak và jank.

## 1. Hệ thống Layout và tối ưu View Hierarchy

- **Không mặc định `ConstraintLayout` luôn nhanh hơn:** Với bố cục tuyến tính đơn giản 1 chiều (không dùng `layout_weight`), `FrameLayout` hoặc `LinearLayout` nhẹ hơn vì `ConstraintLayout` có solver giải ràng buộc phức tạp hơn. `ConstraintLayout` phát huy giá trị khi thay thế các `LinearLayout` lồng nhau có `layout_weight` (gây chi phí measure tăng theo hàm mũ `O(2^n)`) hoặc giao diện nhiều ràng buộc phức tạp.
- **Tái sử dụng và trì hoãn inflate:**
  - `<include>` tách layout dùng chung; `<merge>` làm thẻ gốc của layout được include để bỏ bớt một lớp `ViewGroup` thừa.
  - **`ViewStub`** dùng cho phần UI hiếm khi hiển thị (như trạng thái lỗi phức tạp hoặc banner phụ): lúc đầu gần như không tốn chi phí inflate, chỉ tạo View thật khi gọi `stub.inflate()`.
- **`GONE` vs `INVISIBLE`:** `INVISIBLE` ẩn View nhưng vẫn chiếm chỗ (đổi qua lại `VISIBLE` chỉ gọi `invalidate()` vẽ lại). `GONE` loại View khỏi tính toán bố cục (đổi qua lại `VISIBLE` kích hoạt **`requestLayout()`** đo và sắp xếp lại cả nhánh cây View).

## 2. `ViewBinding` và lỗi Memory Leak trong Fragment

`ViewBinding` sinh class binding cho từng file XML lúc biên dịch: an toàn kiểu (type-safe), an toàn null (null-safe) và nhẹ hơn `DataBinding` (không chạy annotation processor/biểu thức trong XML).

Lỗi phổ biến nhất khi dùng `ViewBinding` trong **Fragment** là quên gán `_binding = null` trong `onDestroyView()`. Vì Fragment instance sống lâu hơn View khi nằm trong Back Stack, giữ reference tới binding sẽ giữ luôn toàn bộ cây View cũ gây memory leak (xem mẫu code chuẩn tại [Activity & Fragment](../android-core/activity-fragment.md)).

## 3. `RecyclerView`, `ListAdapter` và `DiffUtil`

`RecyclerView` tái sử dụng lại các `ViewHolder` đã cuộn ra khỏi màn hình thay vì inflate mới liên tục. Khi cập nhật danh sách, dùng `ListAdapter` (chạy `DiffUtil` ở background thread) thay cho `notifyDataSetChanged()`.

```kotlin
object UserDiffCallback : DiffUtil.ItemCallback<User>() {
    override fun areItemsTheSame(oldItem: User, newItem: User): Boolean =
        oldItem.id == newItem.id

    override fun areContentsTheSame(oldItem: User, newItem: User): Boolean =
        oldItem == newItem

    // Trả về payload nhỏ khi chỉ đổi 1 phần (vd: nút Like) để tránh rebind cả item gây nháy ảnh
    override fun getChangePayload(oldItem: User, newItem: User): Any? =
        if (oldItem.isLiked != newItem.isLiked) newItem.isLiked else null
}
```

Các bẫy hay gặp với `RecyclerView`:
- **Truyền lại cùng một instance `MutableList` vào `submitList()`:** `ListAdapter` so sánh `newList === currentList` trước; nếu bạn mutate list cũ rồi truyền lại cùng reference, `DiffUtil` sẽ **bỏ qua không cập nhật UI**. Luôn truyền bản sao mới (`list.toList()`) hoặc danh sách immutable.
- **Lấy vị trí item lúc click:** dùng **`bindingAdapterPosition`** (thay cho `adapterPosition` đã deprecated) và luôn kiểm tra `!= RecyclerView.NO_POSITION` trước khi đọc item.
- **Tối ưu danh sách phức tạp:** dùng `ConcatAdapter` để ghép header/footer/nhiều section tách biệt, và chia sẻ `RecycledViewPool` khi có `RecyclerView` lồng ngang bên trong `RecyclerView` dọc.

## 4. Accessibility và Đơn vị đo (`dp` / `sp`)

- **Ảnh trang trí vs ảnh mang thông tin:** Với `ImageView` mang ý nghĩa hoặc tương tác, đặt `android:contentDescription` rõ ràng. Với **ảnh trang trí thuần túy** (không mang nội dung), đặt **`android:contentDescription="@null"`** hoặc `android:importantForAccessibility="no"` để TalkBack không đọc nhiễu.
- **Vùng chạm tối thiểu:** Mọi nút bấm/vùng tương tác nên đảm bảo `android:minWidth="48dp"` và `android:minHeight="48dp"`.
- **`dp` cho kích thước layout, `sp` cho cỡ chữ:** `sp` co giãn theo thiết lập Font Scale của người dùng (từ Android 14+ hỗ trợ co giãn phi tuyến để chữ lớn không vỡ khung).

## 5. Interop giữa XML và Jetpack Compose

- **Nhúng Compose vào XML (`ComposeView`):** Khi đặt `ComposeView` trong **Fragment**, bắt buộc cấu hình **`ViewCompositionStrategy.DisposeOnViewTreeLifecycleDestroyed`** để Composition bị hủy đồng bộ với `onDestroyView()` của Fragment, tránh rò rỉ bộ nhớ và observer.
- **Nhúng View cũ vào Compose (`AndroidView`):** Dùng cho các thành phần chưa có bản Compose native (MapView, WebView, SurfaceView chuyên dụng); tách phần tạo View trong `factory` và phần cập nhật state trong `update`.

Tham khảo: [View Binding](https://developer.android.com/topic/libraries/view-binding), [RecyclerView](https://developer.android.com/develop/ui/views/layout/recyclerview), [Compose interoperability](https://developer.android.com/develop/ui/compose/migrate/interoperability-apis).

## Đọc sâu và thực hành

[Custom View và MeasureSpec](./custom-view.md) · [Jetpack Compose](./jetpack-compose.md).

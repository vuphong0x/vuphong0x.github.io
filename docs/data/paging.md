---
title: Paging 3
---

# Paging 3

Paging 3 giúp tải và hiển thị tập dữ liệu lớn theo từng trang từ mạng, Room hoặc kết hợp cả hai (offline-first), giảm đáng kể lượng RAM và băng thông so với việc tải cả danh sách một lần.

## 1. Kiến trúc 3 tầng của Paging 3

### a. `PagingSource`
Định nghĩa cách tải một trang dữ liệu từ **một nguồn duy nhất** (mạng hoặc Room) và cách tính khóa trang (`prevKey`, `nextKey`, `getRefreshKey`).

```kotlin
class UserPagingSource(
    private val api: ApiService,
) : PagingSource<Int, User>() {

    override suspend fun load(params: LoadParams<Int>): LoadResult<Int, User> {
        val page = params.key ?: 1
        return try {
            val response = api.getUsers(page = page, limit = params.loadSize)
            LoadResult.Page(
                data = response.items,
                prevKey = if (page == 1) null else page - 1,
                nextKey = if (response.items.isEmpty()) null else page + 1,
            )
        } catch (cancelled: CancellationException) {
            throw cancelled // Không biến cancellation thành LoadResult.Error
        } catch (e: IOException) {
            LoadResult.Error(e)
        } catch (e: HttpException) {
            LoadResult.Error(e)
        }
    }

    override fun getRefreshKey(state: PagingState<Int, User>): Int? {
        // Tìm trang gần nhất với vị trí người dùng đang đứng để refresh không bị nhảy về trang 1
        val anchorPosition = state.anchorPosition ?: return null
        val closestPage = state.closestPageToPosition(anchorPosition)
        return closestPage?.prevKey?.plus(1) ?: closestPage?.nextKey?.minus(1)
    }
}
```

Hai điểm rất hay bị viết sai trong `PagingSource`:
- Dùng `catch (e: Exception)` chung chung sẽ bắt luôn **`CancellationException`** và đẩy nó thành `LoadResult.Error`, làm UI hiện lỗi giả khi request bị hủy bình thường.
- Nếu bỏ trống `getRefreshKey()` (trả về `null`), mỗi lần `PagingSource` bị invalidate hoặc gọi `refresh()`, danh sách luôn tải lại từ trang đầu thay vì giữ gần vị trí đang cuộn.

### b. `Pager` và `PagingConfig`
`Pager` kết hợp `PagingConfig` với nhà máy tạo `PagingSource` để phát ra luồng `Flow<PagingData<T>>`.

```kotlin
val userFlow: Flow<PagingData<UserUi>> = Pager(
    config = PagingConfig(
        pageSize = 20,
        initialLoadSize = 20, // Mặc định của Paging 3 là 3 * pageSize (60)!
        prefetchDistance = 5,
        enablePlaceholders = false,
    ),
    pagingSourceFactory = { UserPagingSource(apiService) },
).flow
    .map { pagingData -> pagingData.map { it.toUi() } } // Transform đặt TRƯỚC cachedIn
    .cachedIn(viewModelScope)
```

- **`initialLoadSize` mặc định bằng `3 * pageSize`:** Rất nhiều người cấu hình `pageSize = 20` rồi bất ngờ khi thấy lần gọi API đầu tiên gửi `params.loadSize = 60` (và nếu backend trả về đúng 60 phần tử ở trang 1 nhưng công thức `page + 1` vẫn tính theo 20 phần tử/trang thì sẽ bị trùng dữ liệu ở trang 2!). Nếu API phân trang theo số trang cố định (`page = 1, 2, 3`), nên set rõ `initialLoadSize = pageSize` hoặc truyền `params.loadSize` khớp với offset của backend.
- **Vị trí của `cachedIn(viewModelScope)`:** Luôn gọi `.cachedIn(viewModelScope)` để giữ dữ liệu đã tải qua xoay màn hình và tránh crash khi có nhiều collector. Các phép biến đổi `.map {}`, `.filter {}`, `.insertSeparators {}` nên đặt **trước** `cachedIn` để không bị chạy lại mỗi lần cấu hình thay đổi.

### c. `RemoteMediator` (Network + Room Offline-First)
`PagingSource` chỉ đọc từ 1 nguồn. Khi muốn lưu cache vào Room làm Single Source of Truth (đọc nhanh kể cả khi mất mạng), ta dùng thêm **`RemoteMediator`**:
- UI chỉ quan sát `PagingSource` do Room cung cấp.
- Khi Room hết dữ liệu (hoặc khi refresh), Paging 3 gọi `RemoteMediator.load(loadType, state)` để kéo thêm từ mạng và ghi vào Room. Room tự động invalidate `PagingSource` để UI cập nhật.
- Cần một bảng phụ **`RemoteKeys`** (lưu `prevKey`/`nextKey` theo từng `itemId`) và **ghi cả `items` lẫn `remoteKeys` trong cùng một `database.withTransaction`** để con trỏ trang không bao giờ bị lệch với dữ liệu.
- Override `initialize()` trả về `InitializeAction.SKIP_INITIAL_REFRESH` nếu cache trong Room còn tươi, tránh cứ mở lại màn hình là gọi mạng đè lên cache. Xem thêm tại [Offline-first](./offline-first.md#pagination).

## 2. Hiển thị trên UI và xử lý `LoadState`

- **RecyclerView:** Dùng `PagingDataAdapter` (tích hợp sẵn `DiffUtil`).
- **Jetpack Compose:** Dùng `.collectAsLazyPagingItems()` và **nhớ gắn `key = lazyPagingItems.itemKey { it.id }`** để Compose giữ đúng state của từng item khi danh sách chèn/xóa hoặc refresh:

```kotlin
val lazyPagingItems = viewModel.userFlow.collectAsLazyPagingItems()

LazyColumn {
    items(
        count = lazyPagingItems.itemCount,
        key = lazyPagingItems.itemKey { it.id },
    ) { index ->
        val user = lazyPagingItems[index] // Có thể null nếu enablePlaceholders = true
        if (user != null) {
            UserItem(user)
        }
    }
}
```

**Phân biệt trạng thái tải (`CombinedLoadStates`):**
- `loadState.refresh`: trạng thái tải lần đầu hoặc kéo refresh toàn bộ danh sách (hiện full-screen loading / full-screen error kèm nút `lazyPagingItems.retry()`).
- `loadState.append`: trạng thái tải thêm trang tiếp theo khi cuộn xuống cuối (hiện spinner hoặc nút Retry ở footer).
- `loadState.prepend`: trạng thái tải trang phía trước khi cuộn ngược lên đầu.
- Khi dùng `RemoteMediator`, kiểm tra `loadState.mediator` (trạng thái gọi mạng) tách biệt với `loadState.source` (trạng thái đọc Room).

## Câu hỏi phỏng vấn nhanh

**Q: `prevKey` và `nextKey` trong `PagingSource` dùng để làm gì?**

Chúng là con trỏ giúp Paging 3 biết cần truyền tham số gì cho trang trước hoặc trang sau (số trang `Int`, cursor token `String`, hoặc offset). Khi `nextKey == null`, Paging 3 hiểu đã tới cuối danh sách và ngừng gọi `APPEND`.

**Q: Tại sao nên dùng `RemoteMediator` thay vì chỉ `PagingSource` khi làm app offline-first?**

`PagingSource` chỉ hỗ trợ đọc từ 1 nguồn (hoặc chỉ mạng, hoặc chỉ DB). `RemoteMediator` đóng vai trò cầu nối tải trang mới từ mạng rồi ghi vào Room (trong transaction cùng `RemoteKeys`), còn UI chỉ observe duy nhất `PagingSource` của Room làm Single Source of Truth.

Tham khảo: [Paging 3 overview](https://developer.android.com/topic/libraries/architecture/paging/v3-overview), [Paging from network and database](https://developer.android.com/topic/libraries/architecture/paging/v3-network-db).

## Đọc sâu và thực hành

[Room Database](./room.md) · [Offline-first và đồng bộ](./offline-first.md#pagination).

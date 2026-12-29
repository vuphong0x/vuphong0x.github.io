---
title: Service
sidebar_position: 5
---

# Service

`Service` là một trong 4 component chính của Android, dùng cho các tác vụ chạy ngầm không cần giao diện (phát nhạc, theo dõi vị trí, giữ kết nối dài hạn). Để quyết định khi nào nên dùng Service, WorkManager hay Coroutines, xem bài [Chọn background work](./background-work.md).

## 1. Service mặc định chạy trên Main Thread

Service **không tự tạo thread riêng** và cũng không chạy ở process riêng (trừ khi khai báo `android:process`). Toàn bộ callback như `onCreate()`, `onStartCommand()`, `onBind()`, `onDestroy()` đều chạy trên **Main Thread**. Nếu thực hiện tác vụ nặng (đọc file lớn, gọi mạng, truy vấn DB) trực tiếp trong các hàm này, app sẽ dính **ANR** (Application Not Responding).

Do đó bên trong Service phải tự đưa việc nặng sang worker thread (ví dụ tạo một `CoroutineScope(SupervisorJob() + Dispatchers.IO)` rồi gọi `cancel()` trong `onDestroy()`).

## 2. Ba loại Service

### a. Foreground Service (FGS)
Dùng cho tác vụ chạy nền mà **người dùng nhận biết được** (phát nhạc tắt màn hình, ghi âm, dẫn đường GPS, gọi thoại).
- **Bắt buộc hiển thị Notification** liên tục để người dùng biết app đang chạy ngầm.
- **Android 8 (API 26+):** Khi app ở background, gọi `startService()` bình thường sẽ crash `IllegalStateException`. Phải dùng `startForegroundService()` và gọi `startForeground(id, notification)` trong vài giây đầu; nếu trễ, API 26-30 ném `RemoteServiceException` / ANR, còn từ Android 12 (API 31+) hệ thống ném `ForegroundServiceDidNotStartInTimeException`.
- **Android 12 (API 31+):** Chặn khởi chạy Foreground Service từ background (ném `ForegroundServiceStartNotAllowedException`), trừ một số ngoại lệ được phép (như từ tương tác người dùng, Notification click, FCM high-priority...).
- **Android 14+ (API 34+):** Bắt buộc khai báo **`android:foregroundServiceType`** trong Manifest (ví dụ `mediaPlayback`, `location`, `dataSync`, `shortService`...) kèm quyền tương ứng (`FOREGROUND_SERVICE_LOCATION`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`...; riêng `shortService` chỉ cần quyền `FOREGROUND_SERVICE` chung). Một số loại như `shortService` hay `dataSync` (từ Android 15) có giới hạn thời gian chạy tối đa và gọi callback `onTimeout()` để Service tự dừng sạch sẽ.

### b. Background Service
Chạy các tác vụ người dùng không trực tiếp nhìn thấy. Từ **Android 8.0 (API 26+)** trở đi, hệ thống siết rất chặt Background Service (giết sớm khi app vào nền và chặn khởi chạy từ nền). Với tác vụ đồng bộ, tải lên, nén file cần bền vững qua restart, nên dùng **WorkManager** thay cho Background Service (xem [background-work.md](./background-work.md)).

### c. Bound Service
Hoạt động theo mô hình Client-Server: Activity hoặc app khác gọi `bindService()` để gắn vào Service, gửi lệnh và đọc trạng thái. Có 3 cách giao tiếp tùy phạm vi process:
- **Local `Binder`:** Client và Service nằm cùng process (nhanh nhất, không tốn IPC).
- **`Messenger`:** Giao tiếp khác process thông qua `Handler`; các request được xếp hàng xử lý **tuần tự trên 1 thread**, không cần lo đa luồng.
- **`AIDL`:** Giao tiếp khác process với yêu cầu **xử lý đa luồng song song** qua Binder thread pool (Service phải tự đảm bảo thread-safety).

*(Lưu ý: `IntentService` cũ đã bị deprecated từ API 30; thay bằng `WorkManager` hoặc `Service` kết hợp Coroutines.)*

## 3. Vòng đời Started, Bound và Hybrid Service

- **Started Service (`startService`):** `onCreate()` -> `onStartCommand()` -> chạy cho đến khi tự gọi `stopSelf()` hoặc bên ngoài gọi `stopService()` -> `onDestroy()`.
- **Bound Service (`bindService`):** `onCreate()` -> `onBind()` -> khi **tất cả** client gọi `unbindService()` -> `onUnbind()` -> `onDestroy()`.
- **Hybrid Service (vừa Started vừa Bound):** Rất phổ biến với app nghe nhạc. App gọi `startForegroundService()` để nhạc không bị tắt khi người dùng rời màn hình, đồng thời Activity gọi `bindService()` để cập nhật thanh tiến trình và bấm play/pause. Service dạng này chỉ bị hủy khi **cả hai** điều kiện cùng xảy ra: mọi client đã `unbindService()` **và** đã gọi `stopSelf()`/`stopService()`.

## 4. Các giá trị trả về của `onStartCommand()`

Giá trị trả về quyết định hành vi của hệ thống nếu tiến trình chứa Service bị OS kill do thiếu RAM:

- **`START_NOT_STICKY`:** Hệ thống **không** tự khởi động lại Service trừ khi có Intent mới gửi tới. Hợp với tác vụ định kỳ hoặc tác vụ sẽ tự chạy lại ở lần đồng bộ sau.
- **`START_STICKY`:** Hệ thống cố khởi động lại Service khi có đủ bộ nhớ, nhưng `intent` truyền vào `onStartCommand()` lúc này có thể là **`null`** (phải luôn xử lý `intent == null`). Hợp với Service tự duy trì trạng thái (như phát nhạc chờ lệnh).
- **`START_REDELIVER_INTENT`:** Khởi động lại Service và **truyền lại đúng `Intent` cuối cùng** chưa hoàn thành trước khi bị kill. Hợp với tác vụ cần hoàn tất đúng công việc theo Intent đầu vào (như tải một file cụ thể).

## 5. Tại sao không nên so sánh ngang hàng Service với Thread?

- **Service là một Android Component:** Nó khai báo với hệ điều hành rằng app đang làm một việc quan trọng dù không có UI hiển thị. Nhờ đó OS biết để giữ mức độ ưu tiên process cao hơn (đặc biệt là Foreground Service) và quản lý qua vòng đời chuẩn (`onCreate`, `onStartCommand`, `onDestroy`).
- **Thread chỉ là đơn vị thực thi (execution unit):** OS Android không gắn vòng đời Component vào một `Thread` trần. Nếu bạn chỉ tạo `Thread` trong Activity rồi user rời app, tiến trình rất dễ bị hệ thống xem là process rảnh (cached process) và kill ngay khi thiếu RAM, còn bản thân `Thread` đó có thể leak Activity nếu giữ tham chiếu ngầm.

Tham khảo: [Services overview](https://developer.android.com/guide/components/services), [Bound services](https://developer.android.com/guide/components/bound-services), [Foreground service types](https://developer.android.com/develop/background-work/services/fgs/service-types).

## Đọc sâu và thực hành

[Chọn Coroutines, WorkManager hoặc Foreground Service](./background-work.md).

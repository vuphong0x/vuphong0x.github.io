---
title: Phỏng vấn Android Banking & Fintech
sidebar_position: 6
---

# Phỏng vấn Android Banking & Fintech

Bộ câu hỏi chuyên sâu và bài toán thiết kế đặc thù cho app ngân hàng, ví điện tử và cổng thanh toán trên Android. Đọc kèm nền tảng chung tại [Câu hỏi phỏng vấn Android](./android-questions.md), [Security model](../security/security-model.md) và [Permissions & components](../security/permissions-components.md).

## 1. Xác thực sinh trắc học (`BiometricPrompt` + `CryptoObject`) {#biometric}

**Q1: Tại sao chỉ nghe callback `onAuthenticationSucceeded()` của `BiometricPrompt` là chưa đủ an toàn cho app ngân hàng?**

Nếu app chỉ kiểm tra `onAuthenticationSucceeded()` rồi tự lấy token ra gọi API chuyển tiền, kẻ tấn công có thể dùng công cụ hook runtime (Frida/Xposed) để ép hàm `onAuthenticationSucceeded()` chạy thẳng mà không cần vân tay thật.

Cách làm chuẩn ngân hàng là gắn **`BiometricPrompt.CryptoObject`** chứa một `Cipher` hoặc `Signature` dùng khóa lưu trong **Android Keystore** (TEE/StrongBox) có cấu hình `setUserAuthenticationRequired(true)`:
- Khóa nằm trong phần cứng bảo mật, **bị khóa hoàn toàn** cho tới khi hệ thống xác nhận sinh trắc học thành công ở mức hệ điều hành.
- Nếu bị hook bỏ qua callback mà không xác thực thật, lệnh `cipher.doFinal()` / `signature.sign()` sẽ ném lỗi ngay vì khóa chưa được mở khóa.

```kotlin
val keySpec = KeyGenParameterSpec.Builder(
    "biometric_tx_key",
    KeyProperties.PURPOSE_SIGN,
)
    .setDigests(KeyProperties.DIGEST_SHA256)
    .setUserAuthenticationRequired(true)
    .setInvalidatedByBiometricEnrollment(true) // Vô hiệu khóa nếu user thêm vân tay mới
    .build()

// Sau khi sinh khóa trong Keystore, khởi tạo Signature và truyền vào CryptoObject:
val signature = Signature.getInstance("SHA256withECDSA").apply { initSign(privateKey) }
biometricPrompt.authenticate(promptInfo, BiometricPrompt.CryptoObject(signature))
```

**Q2: Chuyện gì xảy ra khi người dùng thêm một dấu vân tay mới trong Cài đặt máy?**

Nhờ `setInvalidatedByBiometricEnrollment(true)`, khi user đăng ký thêm vân tay mới, Android Keystore tự động vô hiệu hóa khóa cũ. Lần sau gọi `initSign(privateKey)` sẽ ném **`KeyPermanentlyInvalidatedException`**. App ngân hàng cần bắt riêng lỗi này, tắt trạng thái đăng nhập/ký giao dịch sinh trắc học, xóa khóa cũ và yêu cầu user xác thực lại bằng mật khẩu/PIN + OTP rồi mới bật lại sinh trắc học.

**Q3: `BIOMETRIC_STRONG`, `BIOMETRIC_WEAK` và `DEVICE_CREDENTIAL` khác nhau thế nào?**

- **`BIOMETRIC_STRONG` (Class 3):** Đạt chuẩn bảo mật phần cứng cao nhất, là mức **duy nhất** được phép dùng kèm `CryptoObject` và Keystore.
- **`BIOMETRIC_WEAK` (Class 2):** Thường là mở khóa khuôn mặt 2D bằng camera thường trên nhiều máy Android, dễ bị đánh lừa bằng ảnh hơn và **không mở khóa được `CryptoObject`**.
- **`DEVICE_CREDENTIAL`:** PIN/Pattern/Password khóa màn hình của máy. Lưu ý không được truyền `setNegativeButtonText()` cùng lúc với `DEVICE_CREDENTIAL` (ném `IllegalArgumentException`).

## 2. Toàn vẹn thiết bị, Tapjacking và Gian lận giao diện {#device-integrity}

**Q4: Play Integrity API (thay SafetyNet) kiểm tra gì? Tại sao check Root / Frida / Emulator ở client không bao giờ là phòng tuyến duy nhất?**

**Play Integrity API** (thay thế SafetyNet đã ngừng hoạt động) trả về một token đã được Google ký, giúp **backend** xác minh 3 nhóm tín hiệu: app có đúng bản phát hành từ Play Store chưa (app integrity), thiết bị có chạy Android nguyên bản không bị root/giả lập không (device integrity), và trạng thái cấp phép tài khoản. Token phải gắn kèm **`nonce`** gắn với giao dịch/phiên từ server để chống replay attack, và **bắt buộc giải mã/kiểm tra ở phía server** (không tin phán quyết ở client).

Mọi kiểm tra ở client (tìm binary `su`, Magisk, cổng Frida, thuộc tính Emulator) đều chỉ là tầng làm khó kẻ tấn công vì chính đoạn `if (isRooted) finish()` cũng có thể bị sửa trong APK/RAM. Vì vậy ngân hàng luôn kết hợp tín hiệu thiết bị với **Risk Engine ở backend** (hạn mức giao dịch, hành vi bất thường, bước xác thực mạnh hơn như eKYC/Soft OTP).

**Q5: Tapjacking (Overlay Attack) là gì và chặn thế nào trên Android?**

App độc hại có thể vẽ một cửa sổ trong suốt hoặc giả mạo đè lên nút "Xác nhận chuyển tiền" của app ngân hàng để lừa người dùng bấm nhầm. Hai lớp bảo vệ chuẩn:
- Đặt **`android:filterTouchesWhenObscured="true"`** (hoặc kiểm tra `FLAG_WINDOW_IS_OBSCURED` / `FLAG_WINDOW_IS_PARTIALLY_OBSCURED` trong `onTouchEvent`) trên các View nhạy cảm để hệ thống tự hủy sự kiện chạm khi có cửa sổ khác đè lên.
- Từ **Android 12 (API 31+)**, khai báo quyền `HIDE_OVERLAY_WINDOWS` và gọi **`window.setHideOverlayWindows(true)`** trên Activity giao dịch để OS chủ động ẩn toàn bộ cửa sổ overlay không phải hệ thống khi màn hình đó đang mở.

**Q6: Kẻ gian lừa người dùng cài app có quyền Accessibility Service hoặc chia sẻ màn hình (Screen Sharing). `FLAG_SECURE` có chặn được hết không?**

**Không.** `WindowManager.LayoutParams.FLAG_SECURE` ngăn chụp ảnh màn hình, quay màn hình, xem trước trong Recent Apps và hiển thị lên các virtual display không an toàn, **nhưng không chặn được Accessibility Service đọc cây View** hoặc tự thực hiện hành động bấm nút (`performAction`).

Với các màn hình nhạy cảm (chuyển tiền, hiển thị số thẻ/OTP), cần kết hợp thêm:
- Phát hiện chia sẻ màn hình qua `DisplayManager` (kiểm tra có `Display` ảo / presentation display đang hoạt động không) để cảnh báo hoặc khóa thao tác chuyển tiền.
- Từ **Android 14 (API 34+)**, dùng `android:accessibilityDataSensitive="yes"` để chỉ cho phép các dịch vụ trợ năng đã xác minh (như TalkBack) đọc nội dung, chặn các Accessibility Service không rõ nguồn gốc.
- Đánh giá rủi ro nếu có Accessibility Service ngoài danh sách tin cậy đang bật (cẩn thận không chặn nhầm người dùng khiếm thị dùng TalkBack).

**Q7: Bảo vệ mã PIN, OTP và Clipboard như thế nào?**

- **Clipboard (Android 13+):** Khi cho user copy số tài khoản hoặc mã nhạy cảm, đánh dấu `ClipDescription.EXTRA_IS_SENSITIVE = true` để bàn phím/hệ thống ẩn nội dung preview ở chế độ rõ (tránh nhìn trộm và tránh app đọc clipboard preview).
- **Bàn phím bên thứ ba (Keylogger):** Nhiều app ngân hàng dùng **custom in-app PIN pad** (và tắt gợi ý bàn phím `TYPE_TEXT_FLAG_NO_SUGGESTIONS`) cho màn hình nhập mã PIN/Smart OTP thay vì phụ thuộc bàn phím cài ngoài.
- **Giữ bí mật trong RAM ngắn nhất có thể:** Với mã PIN/mật khẩu, tránh giữ lâu trong `String` bất biến (không xóa được khỏi Heap cho tới lúc GC chạy); khi xử lý mật mã ở tầng thấp có thể dùng `CharArray` / `ByteArray` rồi ghi đè bằng `fill(0)` ngay sau khi dùng xong.

```kotlin
val clip = ClipData.newPlainText("Account", accountNumber).apply {
    description.extras = PersistableBundle().apply {
        putBoolean(ClipDescription.EXTRA_IS_SENSITIVE, true)
    }
}
clipboardManager.setPrimaryClip(clip)
```

## 3. Bảo mật Mạng cấp Ngân hàng {#network-security}

**Q8: Triển khai SSL/Certificate Pinning thế nào để không làm sập toàn bộ app khi chứng chỉ hết hạn?**

- **Pin Public Key (SPKI SHA-256)** thay vì pin nguyên leaf certificate: khi backend gia hạn cert nhưng giữ nguyên cặp khóa (hoặc pin Intermediate CA tùy threat model), app vẫn hoạt động mà không cần ép update ngay.
- **Luôn cài ít nhất 2 pin (primary + backup pin):** Một pin cho khóa hiện tại và một pin cho khóa dự phòng đã tạo sẵn ngoài hệ thống, phòng khi phải thu hồi khóa khẩn cấp.
- Có cơ chế **force-update** trước ngày chứng chỉ hết hạn và kế hoạch rotation rõ ràng (xem thêm mục TLS & Pinning tại [Security model](../security/security-model.md#tls)).

**Q9: mTLS (Mutual TLS) khác TLS thường ở đâu và dùng khi nào?**

TLS một chiều chỉ có client xác thực chứng chỉ của server. **mTLS (TLS hai chiều)** buộc cả **server xác thực ngược lại client** bằng client certificate (lưu trong Keystore hoặc PKCS#12). Thường dùng cho tích hợp Open Banking, thiết bị POS/kiosk, hoặc kênh giao tiếp giữa app nội bộ với cổng core banking.

**Q10: Đã dùng HTTPS (TLS), tại sao nhiều hệ thống ngân hàng vẫn ký Payload (Request Signing / JWS / HMAC)?**

TLS bảo vệ đường truyền giữa app và server, nhưng nếu kẻ tấn công tự cài CA giả vào thiết bị (hoặc hook tầng OkHttp trước khi mã hóa TLS), chúng có thể sửa số tiền hoặc số tài khoản thụ hưởng ngay trên đường đi. Ký payload bằng khóa gắn với thiết bị/phiên kèm **`nonce` (mã ngẫu nhiên dùng 1 lần) + `timestamp`** giúp server phát hiện payload bị sửa đổi và chống **replay attack** (gửi lặp lại nguyên gói tin cũ).

## 4. Tính đúng đắn Giao dịch Tài chính {#transactions}

**Q11: Tại sao cấm dùng `Float` / `Double` cho tiền tệ? Dùng kiểu gì để không sai lệch số học?**

`Float` và `Double` dùng dấu phẩy động nhị phân IEEE 754 nên không biểu diễn chính xác số thập phân (ví dụ `0.1 + 0.2 == 0.30000000000000004`), cộng dồn nhiều giao dịch sẽ lệch tiền hoặc sai phí/lãi suất.
- Dùng **`Long` theo đơn vị nhỏ nhất (minor units)** (ví dụ VND là đồng nguyên, USD là cent -> `$10.50` lưu là `1050L`) cho tính toán nhanh, gọn và không sai số.
- Hoặc dùng **`BigDecimal`** (luôn khởi tạo từ `String` như `BigDecimal("10.50")`, **tuyệt đối không** dùng `BigDecimal(10.50)` từ `Double`) kèm `RoundingMode` rõ ràng (`HALF_UP` hoặc `HALF_EVEN`) cho phép tính lãi suất, tỷ giá ngoại tệ. JSON từ backend nên trả số tiền dưới dạng `String` hoặc minor unit integer.

**Q12: Xử lý Double-Transfer và Read Timeout ngay lúc bấm "Xác nhận chuyển tiền" thế nào?**

Đây là tình huống nguy hiểm nhất trong app tài chính: client đã gửi lệnh chuyển tiền, **core banking đã trừ tiền thành công**, nhưng mạng rớt ngay trước khi response kịp về tới app (Read Timeout).

1. **Tuyệt đối không auto-retry mù** trên API chuyển tiền nếu không có cơ chế idempotency; và **không** báo "Giao dịch thất bại" rồi để user bấm chuyển lại bằng một mã giao dịch mới!
2. Tạo một **`clientTransactionId` (UUID / Idempotency Key)** duy nhất khi vào bước xác nhận giao dịch, gắn chặt với đúng cặp `(nguồn, đích, số tiền)`. Khóa nút bấm ngay trên Main Thread trước khi `launch` coroutine.
3. Khi gặp Read Timeout (`SocketTimeoutException` / `IOException`), chuyển UI sang trạng thái **`PENDING_CONFIRMATION` (Đang kiểm tra kết quả)**, rồi gọi API **Inquiry / Reconcile** theo `clientTransactionId` để hỏi trạng thái thật từ server (nếu server hỗ trợ retry idempotent, chỉ retry với đúng `clientTransactionId` đó).

## 5. OTP, Smart OTP, Session Timeout và eKYC / NFC {#otp-ekyc}

**Q13: Tự động điền SMS OTP mà không cần xin quyền `READ_SMS` như thế nào?**

Google Play kiểm duyệt rất chặt và từ chối hầu hết app xin quyền `READ_SMS` (chỉ cấp cho app SMS mặc định). Có 2 API chính thức của Google Play Services không cần quyền đọc tin nhắn:
- **SMS Retriever API:** Server gửi tin nhắn có chứa **app hash 11 ký tự** ở cuối SMS. Play Services tự lọc đúng tin nhắn đó và gửi thẳng vào app mà không hiện popup hỏi quyền.
- **SMS User Consent API:** Không cần đổi nội dung SMS (không cần hash 11 ký tự), Play Services hiện một bottom sheet hỏi người dùng đồng ý cho app đọc đúng 1 tin nhắn vừa tới.

**Q14: Smart OTP (Soft OTP) sinh mã offline hoạt động ra sao? Tại sao ngân hàng chuyển từ SMS OTP sang Smart OTP?**

SMS OTP có rủi ro bị lộ qua SIM swap, malware đọc tin nhắn hoặc người dùng đọc nhầm mã cho kẻ lừa đảo (vì mã 6 số không gắn với giao dịch cụ thể nào).
- **Smart OTP** kích hoạt một lần cho thiết bị (lưu seed bí mật đã mã hóa gắn với Android Keystore).
- Khi giao dịch, app sinh mã offline theo chuẩn **TOTP (RFC 6238)** (dựa trên thời gian) hoặc tốt hơn là **OCRA (RFC 6287)**, băm kèm thông tin giao dịch (challenge gồm số tài khoản nhận + số tiền). Nhờ vậy mã OTP chỉ hợp lệ cho **đúng giao dịch đó**, kẻ gian không thể đánh tráo số tài khoản nhận.
- **Xử lý lệch đồng hồ thiết bị:** Không tin thẳng `System.currentTimeMillis()` nếu máy user chỉnh sai giờ. Lúc khởi tạo phiên, tính `serverTimeOffset = serverTime - SystemClock.elapsedRealtime()` rồi suy ra thời gian chuẩn khi sinh OTP offline.

**Q15: Cài đặt Session Idle Timeout và Auto-Lock khi ẩn app sao cho user không lách được?**

- Ghi nhận mốc hoạt động cuối bằng **`SystemClock.elapsedRealtime()`** (đồng hồ đơn điệu tính từ lúc boot máy, không bị thay đổi khi user chỉnh giờ trong Cài đặt) tại `Activity.onUserInteraction()` và khi app vào background (`ProcessLifecycleOwner` -> `ON_STOP`).
- Khi app quay lại `ON_START` hoặc user chạm màn hình, nếu `elapsedRealtime() - lastActiveTime > timeoutMillis` thì khóa màn hình / yêu cầu đăng nhập lại và hủy toàn bộ request đang chạy.
- Luôn nhớ: cơ chế trên client chỉ là lớp UX/bảo vệ màn hình; **server mới là nơi cưỡng chế thời hạn Access/Refresh Token thật sự**.

**Q16: Bài toán eKYC (CameraX Liveness) và đọc chip CCCD qua NFC hay gặp những lỗi kỹ thuật nào?**

- **CameraX Liveness:** Dùng `ImageAnalysis` với chiến lược `STRATEGY_KEEP_ONLY_LATEST` để không bị dồn frame gây OOM; luôn gọi `imageProxy.close()` trong `finally` nếu không pipeline camera sẽ đứng cứng; giữ ảnh chân dung/CCCD trong bộ nhớ (hoặc file tạm trong `cacheDir` nội bộ) và xóa ngay sau khi upload xong, **tuyệt đối không** lưu ra External Storage / Gallery.
- **Đọc chip CCCD gắn chip (NFC - ISO 14443 / ICAO 9303):**
  1. Quét vùng MRZ trên mặt sau CCCD (số CCCD, ngày sinh, ngày hết hạn) để tạo khóa mở giao tiếp chip qua giao thức **BAC** (Basic Access Control) hoặc **PACE**.
  2. Giao tiếp với chip qua `IsoDep` (tăng `isoDep.timeout` vì đọc ảnh chân dung `DG2` mất vài giây, chạy toàn bộ trên `Dispatchers.IO`, xử lý `TagLostException` khi user nhấc thẻ sớm để hướng dẫn giữ nguyên thẻ).
  3. Đọc các Data Group (`DG1` thông tin nhân thân, `DG2` ảnh chân dung, `DG13`...) kèm đối tượng chữ ký **`SOD`** gửi về backend thực hiện **Passive Authentication** (kiểm tra chữ ký số của Bộ Công An / CSCA) để xác nhận chip không bị giả mạo.

## 6. System Design mẫu: Luồng Chuyển tiền 24/7 + Smart OTP {#transfer-design}

### Kiến trúc luồng xử lý

```text
1. Nhập giao dịch (tài khoản nhận, số tiền Long/BigDecimal)
   -> Client validate format + gọi API inquiry tên người thụ hưởng
2. Màn hình Xác nhận (sinh clientTransactionId cố định cho giao dịch này)
   -> Bật FLAG_SECURE + filterTouchesWhenObscured + setHideOverlayWindows(true)
3. Ký xác thực
   -> BiometricPrompt + CryptoObject (Keystore) hoặc Smart OTP (OCRA gắn số tiền + tài khoản đích)
4. Gửi lệnh chuyển tiền (kèm clientTransactionId + chữ ký/OTP + Play Integrity / device risk token)
   -> Khóa nút bấm ngay trên Main Thread, KHÔNG auto-retry mù
5. Xử lý kết quả
   -> 200 Confirmed: hiện biên lai
   -> 4xx Rejected (sai OTP, thiếu số dư): báo lỗi rõ ràng, cho sửa
   -> Read Timeout / mất mạng: chuyển sang PENDING_CONFIRMATION -> gọi API Inquiry đối soát theo clientTransactionId
```

### Bảng Failure Matrix cần trình bày khi phỏng vấn

| Tình huống lỗi | Hệ quả nếu làm ẩu | Cách xử lý đúng |
| --- | --- | --- |
| Read Timeout sau khi Core Banking đã trừ tiền | Báo lỗi giả, user bấm chuyển lại -> trừ tiền 2 lần | Giữ `clientTransactionId`, hiện `PENDING_CONFIRMATION` và gọi API Inquiry đối soát |
| User bấm liên tục nút "Xác nhận" | Gửi 2 request song song | Guard trạng thái ngay trên Main Thread trước `launch` + server dedup theo `clientTransactionId` |
| Process Death ở màn hình nhập Smart OTP | Mất state hoặc crash `NullPointerException` | Không lưu PIN/OTP vào `SavedStateHandle`; phục hồi về bước an toàn hoặc hủy phiên ký giao dịch để ký lại |
| User thêm vân tay mới trong lúc app ở nền | Crash chưa bắt `KeyPermanentlyInvalidatedException` | Bắt ngoại lệ, tắt sinh trắc học, yêu cầu xác thực mật khẩu + OTP để kích hoạt lại |
| Có app Overlay đè lên nút Xác nhận / đang chia sẻ màn hình | User bị lừa bấm chuyển tiền (Tapjacking) | `filterTouchesWhenObscured`, `setHideOverlayWindows(true)`, cảnh báo virtual display |
| User chỉnh lùi đồng hồ máy để né Idle Timeout hoặc làm sai TOTP | Không tự khóa app hoặc sinh sai mã Smart OTP | Dùng `SystemClock.elapsedRealtime()` cho idle timeout và `serverTimeOffset` cho TOTP |

## Nguồn tham khảo chính thức

- [Biometric authentication (Android Developers)](https://developer.android.com/identity/sign-in/biometric-auth)
- [Play Integrity API (Android Developers)](https://developer.android.com/google/play/integrity/overview)
- [Tapjacking & Overlay mitigation (Android Developers)](https://developer.android.com/privacy-and-security/risks/tapjacking)
- [Sensitive content in Clipboard (Android Developers)](https://developer.android.com/develop/ui/views/touch-and-input/copy-paste#sensitive-content)
- [SMS Retriever API (Google Developers)](https://developers.google.com/identity/sms-retriever/overview)
- [Android Keystore System](https://developer.android.com/privacy-and-security/keystore)

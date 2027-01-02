---
title: Threat model, secrets và dữ liệu nhạy cảm
sidebar_position: 1
mdx:
  format: mdx
---

import { BiometricCryptoObjectDemo } from '@site/src/components/security/SecurityVisuals';

# Bảo mật Android: thiết kế từ ranh giới tin cậy

Một ứng dụng Senior cần giải thích **tài sản nào cần bảo vệ, ai có thể truy cập và điều gì xảy ra khi một lớp bảo vệ thất bại**. Thêm mã hóa hoặc obfuscation mà không có threat model có thể tạo cảm giác an toàn trong khi token vẫn bị ghi vào log hoặc endpoint vẫn chấp nhận truy cập trái phép.

## 1. Viết threat model trước khi chọn công cụ {#threat-model}

Ví dụ app lưu tài liệu theo account:

| Tài sản/ranh giới | Failure case | Biện pháp và giới hạn |
| --- | --- | --- |
| API authorization | User sửa document ID để đọc account khác | Backend kiểm tra ownership; UI ẩn nút không đủ |
| Phiên đăng nhập | Token lọt vào crash report | Không log token; redact và kiểm tra telemetry |
| Dữ liệu local | File/cache còn sau logout hoặc backup ngoài dự kiến | Chính sách retention, account isolation và backup rõ ràng |
| Kết nối mạng | Cleartext hoặc trust manager chấp nhận mọi certificate | TLS và trust policy đúng; không bỏ hostname verification |
| Link/Intent bên ngoài | Input mở chức năng đặc quyền | Validate input và kiểm tra authorization tại nơi thực hiện |
| Thiết bị bị xâm nhập | Runtime đọc dữ liệu khi app đang giải mã | Giảm lượng dữ liệu lưu, giới hạn session và xử lý rủi ro ở backend |

Không phải mọi app cần cùng mức kiểm soát. Hãy ghi giả định và ưu tiên rủi ro thực tế thay vì coi một checklist là chứng nhận an toàn.

Nguồn: [Android security best practices](https://developer.android.com/privacy-and-security/security-best-practices).

## 2. BuildConfig, NDK và R8 không tạo secret {#secrets}

`local.properties` giúp tránh commit credential vào repository. Nếu giá trị được đưa vào APK qua BuildConfig/resource/native library, nó vẫn được phân phối cho thiết bị người dùng và có thể bị trích xuất. R8 hoặc chia chuỗi trong NDK chỉ tăng công sức phân tích, không biến client thành nơi giữ server secret.

Phân biệt public client identifier/API key có giới hạn theo platform với credential có quyền truy cập dữ liệu hoặc ký giao dịch. Secret của backend phải nằm ở hệ thống được kiểm soát phía server; client dùng credential ngắn hạn và quyền tối thiểu phù hợp protocol. Không “sửa” lộ secret bằng cách chuyển cùng secret từ Kotlin sang C++.

Nguồn: [Hardcoded cryptographic secrets](https://developer.android.com/privacy-and-security/risks/hardcoded-cryptographic-secrets).

## 3. TLS là nền tảng; pinning có chi phí vận hành {#tls}

Dùng HTTPS với certificate và hostname verification hợp lệ. Khai báo `network_security_config.xml` để chặn cleartext ở release và tách riêng user CA cho debug (giúp QA dùng Charles/Proxyman mà tuyệt đối không lọt sang bản release), thay vì viết trust manager chấp nhận mọi chứng chỉ:

```xml
<network-security-config>
    <base-config cleartextTrafficPermitted="false" />
    <debug-overrides>
        <trust-anchors>
            <certificates src="user" />
        </trust-anchors>
    </debug-overrides>
</network-security-config>
```

Certificate pinning thu hẹp tập chứng chỉ/key được chấp nhận, đồng thời tạo nguy cơ mất kết nối khi certificate/key được thay mà client chưa cập nhật. Android không khuyến nghị dùng pinning như mặc định cho mọi ứng dụng. Nếu threat model yêu cầu, cần chiến lược backup pin, rotation, rollout, thiết bị chưa update và incident response.

Không kết luận “HTTPS chưa đủ nên mọi request phải tự AES-encrypt”. Mã hóa payload chỉ có ý nghĩa khi protocol định nghĩa rõ threat model, authenticated encryption, key distribution/rotation, nonce, replay protection và lỗi tương thích. Một interceptor AES tự viết không thay authorization, TLS hoặc key management.

Nguồn: [Network security configuration và pinning](https://developer.android.com/privacy-and-security/security-config).

## 4. Keystore giữ khóa, không phải kho chứa mọi token {#keystore}

Android Keystore quản lý cryptographic keys và có thể áp dụng ràng buộc sử dụng/hardware protection tùy thiết bị. Dữ liệu cần mã hóa được lưu ở storage phù hợp; key dùng để bảo vệ dữ liệu có lifetime, quyền sử dụng và tình huống invalidation riêng.

Thiết kế phải trả lời: restore backup sang thiết bị khác thì key còn dùng được không? Key trong Android Keystore (đặc biệt là hardware-backed) không rời khỏi thiết bị cũ, nên nếu file đã mã hóa bị kéo sang máy mới qua Auto Backup / Device-to-Device transfer thì app sẽ không giải mã được. Với Android 12+ (API 31+), hãy cấu hình `android:dataExtractionRules` (`<cloud-backup>` và `<device-transfer>`) để loại trừ file token/ciphertext cục bộ. Ngoài ra cần tính trường hợp user đổi khóa màn hình làm key bị vô hiệu (invalidated): khi giải mã lỗi, app nên hướng dẫn đăng nhập lại hay xử lý ra sao. Dữ liệu đã giải mã trong RAM vẫn cần được quản lý; Keystore không khiến mọi hành vi trong process trở nên đáng tin cậy.

DataStore/Room không mặc định mã hóa dữ liệu. Lưu ý `androidx.security:security-crypto` (`EncryptedSharedPreferences`, `EncryptedFile`, `MasterKey`) đã bị Google deprecated từ bản 1.1.0; hướng thay thế hiện tại là dùng trực tiếp Android Keystore kết hợp Google Tink (ví dụ bọc qua custom `Serializer` của DataStore) tùy theo threat model.

<BiometricCryptoObjectDemo />

Nguồn: [Android Keystore](https://developer.android.com/privacy-and-security/keystore).

## 5. Session, logout và telemetry {#session}

Logout là chuyển trạng thái của cả hệ thống: vô hiệu hóa/revoke theo protocol, dừng hoặc cô lập work theo account, xóa cache/credential theo chính sách, và tránh response cũ ghi vào session mới. Chỉ xóa một preference không xử lý request đã bay đi.

Log/crash report chỉ nên chứa dữ liệu đã được phân loại. Không ghi Authorization, refresh token, mật khẩu, nguyên body chứa PII hoặc URL có credential. Redact header chưa đủ nếu body/query/path vẫn mang dữ liệu đó. Theo dõi lỗi bằng mã lỗi, endpoint đã chuẩn hóa và correlation ID không tiết lộ nội dung người dùng. Với các màn hình hiển thị thông tin nhạy cảm (OTP, mã PIN, số dư), cân nhắc bật `WindowManager.LayoutParams.FLAG_SECURE` để OS không chụp ảnh màn hình lưu vào Recent Apps hay lộ khi quay/chia sẻ màn hình.

## 6. Bài tập review bảo mật

Review tính năng tải tài liệu theo account. Viết ít nhất một test cho mỗi trường hợp: account A truy cập ID của B, đổi account trong lúc request đang chạy, token hết hạn, cleartext bị chặn và crash report không chứa token/body nhạy cảm. Kiểm tra release manifest/network config cùng hành vi runtime, không chỉ đọc code debug.

**Câu hỏi tự kiểm:** tại sao mã hóa token bằng key hardcode trong APK vẫn chưa bảo vệ được secret theo threat model trích xuất APK? Cả ciphertext và key đều được phân phối cùng client; cần thay cách quản lý key/credential theo threat model.

Đọc tiếp: [Networking và authentication](../data/retrofit.md), [permissions và external input](./permissions-components.md), [capstone Senior](../interview/senior-capstone.md).

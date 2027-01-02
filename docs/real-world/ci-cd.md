---
title: CI/CD, release gates và rollback
---

# CI/CD: từ bằng chứng ở PR đến rollout có kiểm soát

Pipeline tự động chạy lệnh; nó không tự bảo đảm build tái lập, test đủ hoặc merge bị chặn. Những điều đó cần cấu hình toolchain, dependency, branch protection và release gate cụ thể. Một dấu tích xanh trên CI chỉ có giá trị trong phạm vi các check thực sự chạy.

## 1. Thiết kế các tầng kiểm chứng (Quality Gates)

| Giai đoạn | Check cần chọn theo rủi ro | Artifact nên lưu giữ |
| --- | --- | --- |
| **Pull Request** | Compile, unit/contract tests, Detekt/ktlint, Android Lint | Test report, báo cáo lỗi tái hiện được |
| **Integration / Nightly** | Room DB migration, HTTP contract, UI/lifecycle test trên emulator | Logs đã redact, schema diff, video/screenshot lỗi |
| **Release Candidate** | Bản release có R8 (`minifyEnabled`), signing, smoke test hành trình lõi | AAB/APK, `mapping.txt` & native symbols, commit SHA |
| **Staged Rollout** | Theo dõi 1% → 5% → 20% → 100% theo cohort phiên bản | Crash-free, ANR, startup P95, tỉ lệ lỗi sync/thanh toán |

> Build debug pass **không** chứng minh bản release có R8 chạy đúng (rất dễ thiếu keep-rules cho DTO/reflection/JNI). Migration cũng phải được test nâng cấp từ các schema cũ đang lưu hành, không chỉ cài mới từ đầu.

## 2. Mẫu pipeline GitHub Actions chuẩn cho Android

Một cấu hình nền tảng rõ ràng: xác thực `gradle-wrapper.jar`, bật Gradle Build Cache (`setup-gradle@v4`), tách riêng job PR và job Release có quyền tối thiểu:

```yaml
name: Android CI

on:
  pull_request:
    branches: [main]
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: 17

      # Chống tấn công sửa đổi gradle-wrapper.jar trên PR lạ
      - uses: gradle/actions/wrapper-validation@v4
      - uses: gradle/actions/setup-gradle@v4

      - name: Run Unit Tests & Lint
        run: ./gradlew testDebugUnitTest lintDebug --stacktrace

      - name: Verify Release Compilation & R8 Shrinking
        if: github.event_name == 'push'
        run: ./gradlew bundleRelease --stacktrace

      - name: Upload R8 Mapping (cho Crashlytics / Play Console)
        if: github.event_name == 'push'
        uses: actions/upload-artifact@v4
        with:
          name: release-mapping
          path: app/build/outputs/mapping/release/mapping.txt
```

Pin phiên bản toolchain/dependency theo policy dự án; lưu ý tên task (`testDebugUnitTest`, `bundleRelease`) có thể khác nhau khi app có `productFlavors` (`prodRelease`, `stagingDebug`).

## 3. Signing và quản lý Credential

- Tách biệt **Upload Key** (CI giữ để ký AAB tải lên Play Console — có thể xin Google reset nếu lộ) và **App Signing Key** (Google Play App Signing quản lý để ký bản phân phối tới người dùng cuối).
- Giới hạn quyền release secret chỉ trong `environment: production` có approval; **tuyệt đối không** giải mã keystore trên workflow `pull_request` mở từ fork bên ngoài.
- Base64 chỉ là encoding, không phải mã hóa; xóa file keystore tạm ngay sau bước ký và đảm bảo không in mật khẩu ra stdout/log.

Nguồn: [Android app signing](https://developer.android.com/studio/publish/app-signing).

## 4. Staged Rollout và Rollback có giới hạn trên Android

Trước khi bấm rollout, chốt sẵn **ngưỡng dừng (*stop condition*)**, thời gian quan sát và người chịu trách nhiệm. Đừng chỉ nhìn mỗi Crash-free toàn app — hãy soi theo cohort phiên bản mới: tuổi trung bình của outbox sync, crash migration từ bản cũ, hoặc tỉ lệ thất bại thanh toán.

> **Sự thật quan trọng về Rollback trên Google Play:** Play Store **không cho phép hạ `versionCode`** đối với người dùng đã cài bản lỗi. Nút **Halt Rollout** chỉ ngăn người dùng mới tải về. Để cứu người đã cập nhật, bạn cần 1 trong 2 phương án đã chuẩn bị từ trước:
> 1. Tắt tính năng lỗi tức thì qua **Feature Flag / Remote Config** (kill switch).
> 2. Đẩy bản hotfix có **`versionCode` cao hơn** kết hợp **Play In-App Updates API** (chế độ `IMMEDIATE` cho lỗi nghiêm trọng).
>
> Đồng thời, backend luôn phải giữ tương thích ngược (*backward compatibility*) vì các phiên bản app cũ vẫn tồn tại ngoài thị trường nhiều tuần đến nhiều tháng.

## 5. Bài tập release review

Chuẩn bị release tính năng thêm Outbox đồng bộ và Auth Refresh 401. Liệt kê: (1) check bắt buộc ở PR, (2) check ở bản Release Candidate (gồm R8 + `mapping.txt`), (3) metric theo dõi trong 24h đầu ở mức rollout 5%, và (4) kịch bản xử lý nếu bản mới gặp lỗi migration từ schema cũ.

Đọc tiếp: [Test strategy](../testing/test-strategy.md) · [Observability](./analytics.md) · [Legacy refactor](./legacy-code.md) · [Capstone](../interview/senior-capstone.md).

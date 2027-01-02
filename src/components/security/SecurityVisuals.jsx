import React, { useState } from 'react';
import styles from '../android-core/activityFragmentVisuals.module.css';

export function BiometricCryptoObjectDemo() {
  const [mode, setMode] = useState('boolean'); // 'boolean' | 'crypto'
  const [attacked, setAttacked] = useState(false);

  const isSecure = mode === 'crypto';
  const bypassed = attacked && !isSecure;
  const blocked = attacked && isSecure;

  const switchMode = (next) => {
    setMode(next);
    setAttacked(false);
  };

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>Mô phỏng tấn công · Android Keystore &amp; Biometric</span>
          <span className={styles.title}>
            Vì sao kiểm tra Boolean Biometric bị Frida bypass còn CryptoObject (TEE) chặn đứng?
          </span>
        </div>

        <div className={styles.modePills} role="group" aria-label="Chọn cơ chế xác thực sinh trắc học">
          <button
            type="button"
            className={`${styles.modeBtn} ${!isSecure ? styles.modeBtnDanger : ''}`}
            onClick={() => switchMode('boolean')}
          >
            Chỉ callback Boolean (Dễ bị hack!)
          </button>
          <button
            type="button"
            className={`${styles.modeBtn} ${isSecure ? styles.modeBtnGood : ''}`}
            onClick={() => switchMode('crypto')}
          >
            CryptoObject + Hardware Keystore (Chuẩn)
          </button>
        </div>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnDanger}`}
            onClick={() => setAttacked(true)}
          >
            💀 Giả lập Frida Hook: Ép gọi onAuthenticationSucceeded()
          </button>
          <button type="button" className={styles.btn} onClick={() => setAttacked(false)}>
            Đặt lại
          </button>
        </div>
      </div>

      <div
        className={`${styles.caption} ${
          bypassed ? styles.captionDanger : blocked ? '' : ''
        }`}
      >
        {!attacked
          ? 'Bấm nút "💀 Giả lập Frida Hook" để xem hacker bỏ qua vân tay như thế nào khi app chỉ dùng callback Boolean vs khi gắn khóa mật mã trong phần cứng TEE/StrongBox.'
          : bypassed
            ? 'BYPASS THÀNH CÔNG! Frida gọi thẳng onAuthenticationSucceeded() mà không cần vân tay thật -> App tin tưởng callback Boolean và mở phiên / cho chuyển tiền ngay lập tức!'
            : 'CHẶN ĐỨNG TẤN CÔNG! Dù Frida ép gọi onAuthenticationSucceeded(), khóa bí mật trong phần cứng TEE/StrongBox VẪN BỊ KHÓA (chưa nhận xác thực vân tay phần cứng) -> cipher.doFinal() ném UserNotAuthenticatedException!'}
      </div>

      <div className={styles.factStrip}>
        <div
          className={styles.factChip}
          style={{
            padding: '0.72rem',
            borderColor: attacked ? 'rgba(239, 68, 68, 0.55)' : 'var(--ak-card-border)',
          }}
        >
          <span className={styles.factLabel}>1. Lớp App (BiometricPrompt)</span>
          <span className={`${styles.factVal} ${attacked ? styles.textDanger : ''}`}>
            {attacked ? 'Frida ép gọi onAuthenticationSucceeded()!' : 'Đang chờ xác thực vân tay'}
          </span>
        </div>

        <div
          className={styles.factChip}
          style={{
            padding: '0.72rem',
            borderColor: blocked
              ? 'rgba(27, 156, 90, 0.6)'
              : bypassed
                ? 'rgba(239, 68, 68, 0.55)'
                : 'var(--ak-card-border)',
          }}
        >
          <span className={styles.factLabel}>2. Hardware Keystore (TEE / StrongBox)</span>
          <span className={`${styles.factVal} ${blocked ? styles.textGood : bypassed ? styles.textDanger : ''}`}>
            {!isSecure
              ? 'Không dùng! (App tự tin vào Boolean)'
              : attacked
                ? '🔒 KHÓA VẪN ĐÓNG (Không có chữ ký phần cứng!)'
                : 'Giữ private key · Yêu cầu vân tay phần cứng'}
          </span>
        </div>

        <div
          className={styles.factChip}
          style={{
            padding: '0.72rem',
            borderColor: blocked
              ? 'rgba(27, 156, 90, 0.6)'
              : bypassed
                ? 'rgba(239, 68, 68, 0.6)'
                : 'var(--ak-card-border)',
          }}
        >
          <span className={styles.factLabel}>3. Kết quả giải mã / Giao dịch</span>
          <span className={`${styles.factVal} ${blocked ? styles.textGood : bypassed ? styles.textDanger : ''}`}>
            {!attacked
              ? 'Đang chờ kiểm tra...'
              : bypassed
                ? '🔓 LỘ DỮ LIỆU / BYPASS XÁC THỰC! ✕'
                : '🛡 Ném Exception → Chặn tuyệt đối! ✓'}
          </span>
        </div>
      </div>
    </div>
  );
}

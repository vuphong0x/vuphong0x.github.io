import React, { useState } from 'react';
import styles from './activityFragmentVisuals.module.css';

const EVENTS = {
  rotation: {
    label: '↻ Xoay màn hình',
    tone: 'good',
    caption:
      'Configuration Change: Activity tạo lại để nạp layout/theme mới, nhưng Process vẫn sống -> Cả 4 tầng (kể cả ViewModel trên RAM) đều sống nguyên vẹn!',
    tiers: [
      { name: 'ViewModel (RAM)', alive: true, detail: 'Sống nguyên vẹn (ViewModelStore)' },
      { name: 'SavedStateHandle / Bundle', alive: true, detail: 'Sống (query, selectedId)' },
      { name: 'DataStore', alive: true, detail: 'Sống trên ổ đĩa' },
      { name: 'Room DB / Backend', alive: true, detail: 'Sống lâu dài' },
    ],
  },
  processDeath: {
    label: '💥 Process Death (am kill)',
    tone: 'danger',
    caption:
      'OS giết Process khi app ở nền: Toàn bộ RAM (ViewModel, Singleton) bị xóa sạch! Khi mở lại từ Recents, Activity đọc lại query/ID nhỏ từ SavedStateHandle rồi tải dữ liệu mới từ Room/Server.',
    tiers: [
      { name: 'ViewModel (RAM)', alive: false, detail: 'MẤT SẠCH (RAM bị thu hồi!)' },
      { name: 'SavedStateHandle / Bundle', alive: true, detail: 'OS KHÔI PHỤC (chỉ dữ liệu nhỏ!)' },
      { name: 'DataStore', alive: true, detail: 'Sống trên ổ đĩa' },
      { name: 'Room DB / Backend', alive: true, detail: 'Sống lâu dài (nguồn tin cậy)' },
    ],
  },
  dismissTask: {
    label: '🗑 Vuốt tắt Task / finish()',
    tone: 'amber',
    caption:
      'User chủ động đóng app hoặc vuốt tắt khỏi Recents: Cả ViewModel lẫn SavedStateHandle đều bị xóa. Chỉ dữ liệu lưu xuống ổ đĩa (DataStore, Room) hoặc Backend còn giữ lại.',
    tiers: [
      { name: 'ViewModel (RAM)', alive: false, detail: 'Hủy (onCleared)' },
      { name: 'SavedStateHandle / Bundle', alive: false, detail: 'Bị xóa cùng Task' },
      { name: 'DataStore', alive: true, detail: 'Vẫn giữ (setting, theme...)' },
      { name: 'Room DB / Backend', alive: true, detail: 'Vẫn giữ (giỏ hàng, bản nháp...)' },
    ],
  },
  oversizedBundle: {
    label: '⚠ Nhét List 2MB vào Bundle',
    tone: 'danger',
    caption:
      'BẪY KINH ĐIỂN: Bộ đệm Binder IPC dùng chung toàn process chỉ khoảng ~1 MB! Nhét Bitmap hoặc list lớn vào SavedStateHandle / Bundle sẽ ném TransactionTooLargeException và crash app lúc vào nền!',
    tiers: [
      { name: 'ViewModel (RAM)', alive: true, detail: 'Giữ list lớn trên RAM OK (khi chưa chết process)' },
      { name: 'SavedStateHandle / Bundle', alive: false, detail: 'CRASH! TransactionTooLargeException (>1MB)' },
      { name: 'DataStore', alive: true, detail: 'Chỉ hợp cấu hình nhỏ (key-value)' },
      { name: 'Room DB / Backend', alive: true, detail: 'CHUẨN: Chỉ lưu ID vào Bundle, tải list từ Room!' },
    ],
  },
};

export function StateRecoveryDemo() {
  const [evKey, setEvKey] = useState('processDeath');
  const current = EVENTS[evKey];

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>Ma trận sống còn · State Recovery</span>
          <span className={styles.title}>
            Dữ liệu nào sống sót qua Xoay màn hình, Process Death và Giới hạn 1 MB Binder?
          </span>
        </div>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          {Object.entries(EVENTS).map(([k, ev]) => (
            <button
              key={k}
              type="button"
              className={`${styles.btn} ${
                evKey === k
                  ? ev.tone === 'danger'
                    ? styles.btnDanger
                    : ev.tone === 'amber'
                      ? styles.btnAmber
                      : styles.btnPrimary
                  : ''
              }`}
              onClick={() => setEvKey(k)}
            >
              {ev.label}
            </button>
          ))}
        </div>
      </div>

      <div
        className={`${styles.caption} ${
          current.tone === 'danger'
            ? styles.captionDanger
            : current.tone === 'amber'
              ? styles.captionAmber
              : ''
        }`}
      >
        {current.caption}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.6rem' }}>
        {current.tiers.map((t) => (
          <div
            key={t.name}
            className={styles.factChip}
            style={{
              padding: '0.72rem',
              borderColor: t.alive ? 'rgba(27, 156, 90, 0.5)' : 'rgba(239, 68, 68, 0.55)',
              background: t.alive ? 'rgba(27, 156, 90, 0.06)' : 'rgba(239, 68, 68, 0.07)',
            }}
          >
            <span className={styles.factLabel}>{t.name}</span>
            <span className={`${styles.badge} ${t.alive ? styles.badgeGreen : styles.badgeRed}`} style={{ alignSelf: 'flex-start', margin: '4px 0' }}>
              {t.alive ? 'CÒN SỐNG ✓' : 'MẤT / LỖI ✕'}
            </span>
            <span style={{ fontSize: '0.74rem', color: 'var(--ifm-font-color-base)', lineHeight: 1.4 }}>
              {t.detail}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

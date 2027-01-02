import React, { useState } from 'react';
import styles from './activityFragmentVisuals.module.css';

const SCENARIOS = [
  {
    id: 'ui_api',
    title: 'Tải danh sách sản phẩm cho màn hình đang mở',
    tool: 'Coroutines (viewModelScope)',
    tone: 'badgeBlue',
    survivesClose: 'Không (tự hủy khi đóng màn hình)',
    survivesReboot: 'Không',
    pitfall: 'Không dùng GlobalScope — phải hủy khi ViewModel clear để tránh leak và gọi mạng thừa.',
  },
  {
    id: 'upload',
    title: 'Upload ảnh / Đồng bộ dữ liệu cần chạy xong kể cả khi tắt app',
    tool: 'WorkManager (Persistent Work)',
    tone: 'badgeGreen',
    survivesClose: 'Có (lưu lịch trong SQLite của OS)',
    survivesReboot: 'Có (tự chạy lại sau reboot)',
    pitfall: 'Không nhét file/bitmap vào inputData (>10KB). Persist file & truyền uploadId + dùng Idempotency-Key!',
  },
  {
    id: 'music',
    title: 'Phát nhạc tắt màn hình / Ghi âm / Dẫn đường GPS',
    tool: 'Foreground Service (kèm Notification)',
    tone: 'badgeAmber',
    survivesClose: 'Có (process ưu tiên cao)',
    survivesReboot: 'Không (trừ khi có trigger hợp lệ)',
    pitfall: 'Chạy trên Main Thread -> việc nặng phải chuyển Coroutine IO; Android 14+ bắt buộc khai báo foregroundServiceType.',
  },
  {
    id: 'alarm',
    title: 'Báo thức / Nhắc uống thuốc đúng chính xác 07:00',
    tool: 'AlarmManager (setExactAndAllowWhileIdle)',
    tone: 'badgeRed',
    survivesClose: 'Có',
    survivesReboot: 'Cần đăng ký lại ở BOOT_COMPLETED',
    pitfall: 'WorkManager KHÔNG hứa chạy đúng từng giây khi máy vào Doze; Android 14+ cần quyền SCHEDULE_EXACT_ALARM.',
  },
];

function WorkManagerSimulator() {
  const [hasNetwork, setHasNetwork] = useState(false);
  const [timeoutBug, setTimeoutBug] = useState(true);
  const [state, setState] = useState('IDLE'); // IDLE | ENQUEUED | RUNNING | RETRY | SUCCEEDED
  const [attempts, setAttempts] = useState(0);
  const [serverRecords, setServerRecords] = useState(0);
  const [log, setLog] = useState(
    'Bấm "Enqueue UploadWorker" khi Mạng đang TẮT để xem WorkManager giữ hàng đợi bền vững qua Process Death!',
  );

  const enqueue = () => {
    setAttempts(0);
    setServerRecords(0);
    if (!hasNetwork) {
      setState('ENQUEUED');
      setLog('Work đã lưu xuống DB của WorkManager (ENQUEUED). Đang chờ Constraint NetworkType.CONNECTED...');
    } else {
      runAttempt(1, 0);
    }
  };

  const runAttempt = (nextAttempt, curRecords) => {
    setState('RUNNING');
    setAttempts(nextAttempt);
    if (timeoutBug && nextAttempt === 1) {
      setServerRecords(1);
      setState('RETRY');
      setLog(
        'Lần 1: Server ĐÃ lưu ảnh (uploadId = U-42) nhưng response bị rớt mạng (timeout)! Worker trả Result.retry() với Exponential Backoff (30s)...',
      );
    } else {
      setServerRecords(Math.max(1, curRecords));
      setState('SUCCEEDED');
      setLog(
        nextAttempt > 1
          ? 'Lần 2 (Retry cùng uploadId = U-42): Server thấy trùng Idempotency-Key -> trả OK luôn mà KHÔNG tạo ảnh thứ 2! (Tổng ảnh trên Server = 1 ✓)'
          : 'Mạng ổn định -> Upload thành công (Result.success(), tổng ảnh trên Server = 1 ✓).',
      );
    }
  };

  const toggleNetwork = () => {
    const nextNet = !hasNetwork;
    setHasNetwork(nextNet);
    if (nextNet && (state === 'ENQUEUED' || state === 'RETRY')) {
      runAttempt(attempts + 1, serverRecords);
    }
  };

  const killProcess = () => {
    if (state === 'ENQUEUED' || state === 'RETRY') {
      setLog(
        '💥 Process vừa bị OS kill! Nhưng lịch UploadWorker (uploadId = U-42) vẫn nằm an toàn trong SQLite của WorkManager. Bật Mạng ON để OS tự đánh thức Worker!',
      );
    } else {
      setLog('Process bị kill — nếu đã Enqueue trước đó, WorkManager sẽ tự phục hồi khi thỏa Constraints.');
    }
  };

  return (
    <>
      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={enqueue}>
            1. Enqueue UploadWorker
          </button>
          <button
            type="button"
            className={`${styles.btn} ${hasNetwork ? styles.btnPrimary : styles.btnDanger}`}
            onClick={toggleNetwork}
          >
            Wi-Fi: {hasNetwork ? 'BẬT ✓' : 'TẮT ✕'}
          </button>
          <button
            type="button"
            className={`${styles.btn} ${timeoutBug ? styles.btnAmber : ''}`}
            onClick={() => setTimeoutBug((t) => !t)}
          >
            Giả lập Timeout sau Commit: {timeoutBug ? 'BẬT' : 'TẮT'}
          </button>
          <button type="button" className={`${styles.btn} ${styles.btnDanger}`} onClick={killProcess}>
            💥 Kill Process
          </button>
          {state === 'RETRY' && hasNetwork && (
            <button
              type="button"
              className={`${styles.btn} ${styles.btnPrimary}`}
              onClick={() => runAttempt(attempts + 1, serverRecords)}
            >
              ↻ Chạy Retry lần {attempts + 1}
            </button>
          )}
        </div>
      </div>

      <div
        className={`${styles.caption} ${
          state === 'RETRY' ? styles.captionAmber : ''
        }`}
      >
        {log}
      </div>

      <div className={styles.factStrip}>
        <div className={styles.factChip}>
          <span className={styles.factLabel}>Trạng thái WorkInfo</span>
          <span
            className={`${styles.factVal} ${
              state === 'SUCCEEDED'
                ? styles.textGood
                : state === 'RETRY' || state === 'ENQUEUED'
                  ? styles.textAmber
                  : ''
            }`}
          >
            {state} (Thử: {attempts} lần)
          </span>
        </div>
        <div className={styles.factChip}>
          <span className={styles.factLabel}>Idempotency-Key (uploadId)</span>
          <span className={styles.factVal}>U-42 (Giữ nguyên mọi lần retry)</span>
        </div>
        <div className={styles.factChip}>
          <span className={styles.factLabel}>Số ảnh tạo trên Server</span>
          <span className={`${styles.factVal} ${serverRecords === 1 ? styles.textGood : ''}`}>
            {serverRecords} ảnh (Không bao giờ bị trùng!)
          </span>
        </div>
      </div>
    </>
  );
}

export function BackgroundWorkSelectorDemo() {
  const [tab, setTab] = useState('selector');
  const [selectedId, setSelectedId] = useState('upload');
  const selected = SCENARIOS.find((s) => s.id === selectedId) || SCENARIOS[0];

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>Minh họa tương tác · Background Work</span>
          <span className={styles.title}>
            Chọn đúng công cụ chạy nền &amp; Mô phỏng WorkManager + Idempotency
          </span>
        </div>

        <div className={styles.tabs} role="tablist" aria-label="Chọn tab Background Work">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'selector'}
            className={`${styles.tabBtn} ${tab === 'selector' ? styles.tabBtnActive : ''}`}
            onClick={() => setTab('selector')}
          >
            1. Chọn công cụ theo kịch bản
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'workmanager'}
            className={`${styles.tabBtn} ${tab === 'workmanager' ? styles.tabBtnActive : ''}`}
            onClick={() => setTab('workmanager')}
          >
            2. Mô phỏng WorkManager &amp; Retry
          </button>
        </div>
      </div>

      {tab === 'selector' ? (
        <>
          <div className={styles.toolbar}>
            <div className={styles.controlGroup}>
              {SCENARIOS.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  className={`${styles.btn} ${selectedId === sc.id ? styles.btnPrimary : ''}`}
                  onClick={() => setSelectedId(sc.id)}
                >
                  {sc.title}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.caption}>
            <strong>Khuyến nghị:</strong>{' '}
            <span className={`${styles.badge} ${styles[selected.tone]}`}>{selected.tool}</span>
            <div style={{ marginTop: 6 }}>
              <strong>Lưu ý thực chiến:</strong> {selected.pitfall}
            </div>
          </div>

          <div className={styles.factStrip}>
            <div className={styles.factChip}>
              <span className={styles.factLabel}>Công cụ chuẩn</span>
              <span className={`${styles.factVal} ${styles.textGood}`}>{selected.tool}</span>
            </div>
            <div className={styles.factChip}>
              <span className={styles.factLabel}>Sống khi đóng màn hình?</span>
              <span className={styles.factVal}>{selected.survivesClose}</span>
            </div>
            <div className={styles.factChip}>
              <span className={styles.factLabel}>Sống qua Reboot máy?</span>
              <span className={styles.factVal}>{selected.survivesReboot}</span>
            </div>
          </div>
        </>
      ) : (
        <WorkManagerSimulator />
      )}
    </div>
  );
}

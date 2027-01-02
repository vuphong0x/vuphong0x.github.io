import React, { useState } from 'react';
import styles from '../android-core/activityFragmentVisuals.module.css';

export function CoroutinesTestDispatcherDemo() {
  const [dispatcher, setDispatcher] = useState('standard'); // 'standard' | 'unconfined'
  const [timeMs, setTimeMs] = useState(0);
  const [uiState, setUiState] = useState('Idle'); // Idle | Loading | Success("Phong")
  const [queue, setQueue] = useState([]);
  const [called, setCalled] = useState(false);
  const [note, setNote] = useState(
    'Bấm "1. Gọi vm.loadProfile()" rồi so sánh StandardTestDispatcher vs UnconfinedTestDispatcher!',
  );
  const [warn, setWarn] = useState(false);

  const reset = (nextDisp = dispatcher) => {
    setDispatcher(nextDisp);
    setTimeMs(0);
    setUiState('Idle');
    setQueue([]);
    setCalled(false);
    setWarn(false);
    setNote(
      nextDisp === 'standard'
        ? 'StandardTestDispatcher: Coroutine mới xếp vào hàng đợi -> giúp bạn dễ dàng assert từng trạng thái trung gian (Idle → Loading → Success).'
        : 'UnconfinedTestDispatcher: Coroutine mới chạy NGAY lập tức tới điểm suspend đầu tiên (delay) -> bỏ qua trạng thái Idle ngay khi vừa gọi hàm!',
    );
  };

  const callLoad = () => {
    if (called) return;
    setCalled(true);
    setWarn(false);
    if (dispatcher === 'standard') {
      setQueue(['launch { Loading; delay(1000); Success } @ t=0ms']);
      setNote(
        'StandardTestDispatcher: Đã xếp coroutine vào hàng đợi @ t=0ms nhưng CHƯA chạy! vm.state.value vẫn là Idle -> Bấm runCurrent() để bắt đầu.',
      );
    } else {
      setUiState('Loading');
      setQueue(['resume Success("Phong") @ t=1000ms']);
      setNote(
        'UnconfinedTestDispatcher: Chạy NGAY lập tức tới delay(1_000)! vm.state.value đã nhảy ngay sang Loading và xếp lịch resume tại t=1000ms.',
      );
    }
  };

  const runCurrent = () => {
    setWarn(false);
    if (!called) {
      setNote('Chưa gọi vm.loadProfile() nên hàng đợi đang rỗng.');
      return;
    }
    if (uiState === 'Idle') {
      setUiState('Loading');
      setQueue(['resume Success("Phong") @ t=1000ms']);
      setNote(
        'runCurrent() chạy task tại t=0ms -> vm.state.value chuyển sang Loading (assert được Loading ✓) và gặp delay(1_000) nên dừng lại chờ t=1000ms.',
      );
    } else if (uiState === 'Loading' && timeMs >= 1000) {
      setUiState('Success("Phong")');
      setQueue([]);
      setNote(
        'runCurrent() chạy task đã đến hạn tại t=1000ms -> vm.state.value cập nhật thành Success("Phong") ✓!',
      );
    } else if (uiState === 'Loading') {
      setNote(`Tại t=${timeMs}ms chưa có task nào tới hạn (task tiếp theo ở t=1000ms). Hãy gọi advanceTimeBy(1_000) hoặc advanceUntilIdle().`);
    } else {
      setNote('Mọi task đã hoàn tất!');
    }
  };

  const advance1000 = () => {
    if (!called) {
      setNote('Hãy bấm "1. Gọi vm.loadProfile()" trước.');
      return;
    }
    if (uiState === 'Idle') {
      setTimeMs(1000);
      setUiState('Loading');
      setQueue(['resume Success("Phong") @ t=2000ms']);
      setWarn(true);
      setNote(
        'Task ở t=0ms chạy vào Loading rồi đặt delay(1_000) -> giờ đồng hồ là 1000ms nhưng task resume ở t=1000ms CHƯA tự chạy (bẫy advanceTimeBy không chạy task đúng ranh giới!). Hãy bấm runCurrent()!',
      );
      return;
    }
    if (uiState === 'Loading' && timeMs < 1000) {
      setTimeMs(1000);
      setWarn(true);
      setNote(
        'BẪY KINH ĐIỂN (coroutines-test 1.6+): advanceTimeBy(1_000) đã đẩy đồng hồ tới đúng 1000ms NHƯNG KHÔNG tự chạy task nằm đúng mốc t=1000ms! vm.state vẫn là Loading — phải gọi thêm runCurrent()!',
      );
      return;
    }
    setTimeMs((t) => t + 1000);
    setNote('Đồng hồ đã tiến thêm 1000ms.');
  };

  const advanceUntilIdle = () => {
    if (!called) {
      setNote('Hãy bấm "1. Gọi vm.loadProfile()" trước.');
      return;
    }
    setWarn(false);
    setTimeMs(1000);
    setUiState('Success("Phong")');
    setQueue([]);
    setNote(
      'advanceUntilIdle(): Tự động chạy toàn bộ hàng đợi và nhảy nhanh qua delay(1_000) trong 0ms thực tế -> vm.state = Success("Phong") ✓!',
    );
  };

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>Mô phỏng Virtual Time · kotlinx-coroutines-test</span>
          <span className={styles.title}>
            StandardTestDispatcher vs UnconfinedTestDispatcher &amp; Bẫy advanceTimeBy()
          </span>
        </div>

        <div className={styles.modePills} role="group" aria-label="Chọn TestDispatcher">
          <button
            type="button"
            className={`${styles.modeBtn} ${dispatcher === 'standard' ? styles.modeBtnGood : ''}`}
            onClick={() => reset('standard')}
          >
            StandardTestDispatcher
          </button>
          <button
            type="button"
            className={`${styles.modeBtn} ${dispatcher === 'unconfined' ? styles.modeBtnGood : ''}`}
            onClick={() => reset('unconfined')}
          >
            UnconfinedTestDispatcher
          </button>
        </div>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            disabled={called}
            onClick={callLoad}
          >
            1. vm.loadProfile()
          </button>
          <button type="button" className={styles.btn} onClick={runCurrent}>
            2. runCurrent()
          </button>
          <button type="button" className={`${styles.btn} ${styles.btnAmber}`} onClick={advance1000}>
            3. advanceTimeBy(1_000)
          </button>
          <button type="button" className={styles.btn} onClick={advanceUntilIdle}>
            4. advanceUntilIdle()
          </button>
          <button type="button" className={styles.btn} onClick={() => reset(dispatcher)}>
            Đặt lại
          </button>
        </div>
      </div>

      <div className={`${styles.caption} ${warn ? styles.captionAmber : ''}`}>{note}</div>

      <div className={styles.factStrip}>
        <div className={styles.factChip}>
          <span className={styles.factLabel}>Virtual Clock (TestScheduler)</span>
          <span className={styles.factVal} style={{ fontFamily: 'var(--ifm-font-family-monospace)' }}>
            t = {timeMs} ms
          </span>
        </div>
        <div className={styles.factChip}>
          <span className={styles.factLabel}>vm.state.value hiện tại</span>
          <span
            className={`${styles.factVal} ${
              uiState.startsWith('Success')
                ? styles.textGood
                : uiState === 'Loading'
                  ? styles.textAmber
                  : ''
            }`}
          >
            {uiState}
          </span>
        </div>
        <div className={styles.factChip}>
          <span className={styles.factLabel}>Hàng đợi Scheduler</span>
          <span className={styles.factVal} style={{ fontSize: '0.72rem', fontFamily: 'var(--ifm-font-family-monospace)' }}>
            {queue.length === 0 ? 'Rỗng (Idle)' : queue[0]}
          </span>
        </div>
      </div>
    </div>
  );
}

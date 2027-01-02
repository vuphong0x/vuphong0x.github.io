import React, { useEffect, useRef, useState } from 'react';
import styles from './coroutinesVisuals.module.css';
export { LightweightThreadDemo } from './LightweightThreadDemo';
export { CoroutinesMechanismDemo } from './CoroutinesMechanismDemo';

/* ══════════════════════════════════════════════════
   1. Suspend vs Block & CPS State Machine Demo
   ══════════════════════════════════════════════════ */

const COROUTINE_STEPS = [
  {
    label: 0,
    user: 'null',
    friends: 'null',
    ret: '—',
    mainState: 'running',
    uiAlive: true,
    note: 'Bước 1 (label = 0): Main Thread chạy đoạn đầu fetchData(), lưu label = 1 rồi gọi api.getUser(sm).',
  },
  {
    label: 1,
    user: 'null',
    friends: 'null',
    ret: 'COROUTINE_SUSPENDED',
    mainState: 'ui',
    uiAlive: true,
    note: 'Bước 2 (Suspend): fetchData() return COROUTINE_SUSPENDED. Main Thread lập tức rảnh để vẽ UI 60fps trong lúc IO tải user.',
  },
  {
    label: 1,
    user: '"Phong"',
    friends: 'null',
    ret: '—',
    mainState: 'running',
    uiAlive: true,
    note: 'Bước 3 (Resume label = 1): resumeWith("Phong") gọi lại fetchData(sm). Lưu sm.user = "Phong", set label = 2 rồi gọi api.getFriends().',
  },
  {
    label: 2,
    user: '"Phong"',
    friends: 'null',
    ret: 'COROUTINE_SUSPENDED',
    mainState: 'ui',
    uiAlive: true,
    note: 'Bước 4 (Suspend lần 2): Main Thread tiếp tục rảnh để xử lý cuộn/bấm nút trong khi IO tải danh sách bạn bè.',
  },
  {
    label: 2,
    user: '"Phong"',
    friends: '[An, Bình]',
    ret: '"Xong: Phong có 2 bạn"',
    mainState: 'done',
    uiAlive: true,
    note: 'Bước 5 (Resume label = 2): Đọc lại sm.user từ Heap và kết quả bạn bè, hoàn tất hàm mà chưa từng chặn Main Thread.',
  },
];

const BLOCKING_STEPS = [
  {
    label: '—',
    user: 'null',
    friends: 'null',
    ret: 'đang giữ stack',
    mainState: 'running',
    uiAlive: true,
    note: 'Bước 1: Main Thread bắt đầu gọi blockingApi.getUser().',
  },
  {
    label: '—',
    user: 'đang chờ...',
    friends: 'null',
    ret: 'BLOCKED',
    mainState: 'blocked',
    uiAlive: false,
    note: 'Bước 2 (BLOCKED): Main Thread bị khóa cứng chờ mạng. Không thể vẽ frame mới -> UI giật/đơ (nguy cơ ANR).',
  },
  {
    label: '—',
    user: '"Phong"',
    friends: 'null',
    ret: 'đang giữ stack',
    mainState: 'running',
    uiAlive: true,
    note: 'Bước 3: Nhận được user "Phong", tiếp tục gọi blockingApi.getFriends().',
  },
  {
    label: '—',
    user: '"Phong"',
    friends: 'đang chờ...',
    ret: 'BLOCKED',
    mainState: 'blocked',
    uiAlive: false,
    note: 'Bước 4 (BLOCKED lần 2): Main Thread lại bị khóa cứng hoàn toàn cho tới khi API thứ 2 trả về.',
  },
  {
    label: '—',
    user: '"Phong"',
    friends: '[An, Bình]',
    ret: '"Xong: Phong có 2 bạn"',
    mainState: 'done',
    uiAlive: true,
    note: 'Bước 5: Hàm kết thúc nhưng người dùng đã chịu cảm giác ứng dụng bị treo trong suốt thời gian chờ mạng.',
  },
];

export function SuspendStateMachineDemo() {
  const [mode, setMode] = useState('coroutine');
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);

  const steps = mode === 'coroutine' ? COROUTINE_STEPS : BLOCKING_STEPS;
  const current = steps[step];

  useEffect(() => {
    if (!playing) return undefined;
    if (step >= steps.length - 1) {
      setPlaying(false);
      return undefined;
    }
    const id = setTimeout(() => setStep((s) => s + 1), 1300);
    return () => clearTimeout(id);
  }, [playing, step, steps.length]);

  const switchMode = (next) => {
    setMode(next);
    setPlaying(false);
    setStep(0);
  };

  const mainLabels =
    mode === 'coroutine'
      ? ['label 0', 'Vẽ UI 60fps', 'label 1', 'Vẽ UI 60fps', 'label 2']
      : ['Start', 'BLOCKED', 'Tiếp tục', 'BLOCKED', 'Done'];

  const ioLabels = ['rảnh', 'getUser()', 'rảnh', 'getFriends()', 'rảnh'];

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>Minh họa tương tác · Mục 1</span>
          <span className={styles.title}>Suspend vs Blocking &amp; CPS State Machine</span>
        </div>
        <div className={styles.tabs} role="tablist" aria-label="Chế độ thực thi">
          <button
            type="button"
            className={`${styles.tabBtn} ${mode === 'coroutine' ? styles.tabBtnActive : ''}`}
            onClick={() => switchMode('coroutine')}
          >
            Coroutine (Suspend)
          </button>
          <button
            type="button"
            className={`${styles.tabBtn} ${mode === 'blocking' ? styles.tabBtnActive : ''}`}
            onClick={() => switchMode('blocking')}
          >
            Thread (Blocking)
          </button>
        </div>
      </div>

      <div className={styles.controls}>
        <button
          type="button"
          className={`${styles.btn} ${styles.btnPrimary}`}
          onClick={() => {
            if (step >= steps.length - 1) setStep(0);
            setPlaying((p) => !p);
          }}
        >
          {playing ? 'Tạm dừng' : step >= steps.length - 1 ? 'Chạy lại' : 'Chạy hoạt ảnh'}
        </button>
        <button
          type="button"
          className={styles.btn}
          disabled={playing || step >= steps.length - 1}
          onClick={() => setStep((s) => Math.min(steps.length - 1, s + 1))}
        >
          Bước tiếp ({step + 1}/{steps.length})
        </button>
        <button
          type="button"
          className={styles.btn}
          onClick={() => {
            setPlaying(false);
            setStep(0);
          }}
        >
          Đặt lại
        </button>
      </div>

      <div className={`${styles.statusBar} ${!current.uiAlive ? styles.statusBarDanger : ''}`}>
        {current.note}
      </div>

      <div className={styles.splitGrid}>
        <div className={styles.panel}>
          <div className={styles.panelLabel}>Dòng thời gian Thread</div>

          <div className={styles.laneRow}>
            <div className={styles.laneHead}>
              <span>Main Thread (UI)</span>
              <span className={styles.uiPulse}>
                <span
                  className={`${styles.dot} ${
                    current.uiAlive ? styles.dotLive : styles.dotBlocked
                  }`}
                />
                {current.uiAlive ? 'UI mượt' : 'UI bị đơ!'}
              </span>
            </div>
            <div className={styles.laneTrack}>
              {mainLabels.map((lbl, idx) => {
                const isWait = idx === 1 || idx === 3;
                const tone = isWait
                  ? mode === 'coroutine'
                    ? styles.slotUi
                    : styles.slotBlocked
                  : styles.slotRun;
                const stateClass =
                  idx === step ? styles.slotActive : idx < step ? styles.slotDone : '';
                return (
                  <div key={idx} className={`${styles.slot} ${tone} ${stateClass}`}>
                    {lbl}
                  </div>
                );
              })}
            </div>
          </div>

          <div className={styles.laneRow}>
            <div className={styles.laneHead}>
              <span>IO / Network</span>
              <span>{step === 1 || step === 3 ? 'Đang gọi API' : 'Chờ'}</span>
            </div>
            <div className={styles.laneTrack}>
              {ioLabels.map((lbl, idx) => {
                const isActiveIo = idx === 1 || idx === 3;
                const stateClass =
                  idx === step ? styles.slotActive : idx < step ? styles.slotDone : '';
                return (
                  <div
                    key={idx}
                    className={`${styles.slot} ${isActiveIo ? styles.slotIo : ''} ${stateClass}`}
                  >
                    {lbl}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className={styles.panel}>
          <div className={styles.panelLabel}>
            {mode === 'coroutine' ? 'Continuation trên JVM Heap' : 'OS Thread Stack (~1MB)'}
          </div>
          <div className={styles.heapBox}>
            <div className={`${styles.heapRow} ${step > 0 && mode === 'coroutine' ? styles.heapRowHighlight : ''}`}>
              <span>sm.label</span>
              <strong>{String(current.label)}</strong>
            </div>
            <div className={`${styles.heapRow} ${step === 2 ? styles.heapRowHighlight : ''}`}>
              <span>sm.user</span>
              <strong>{current.user}</strong>
            </div>
            <div className={`${styles.heapRow} ${step === 4 ? styles.heapRowHighlight : ''}`}>
              <span>friends</span>
              <strong>{current.friends}</strong>
            </div>
            <div className={styles.heapRow}>
              <span>return</span>
              <strong>{current.ret}</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════
   2. CoroutineStart & Async Parallel vs Sequential Demo
   ══════════════════════════════════════════════════ */

function buildStartTimeline(startMode, cancelImmediately) {
  if (startMode === 'DEFAULT') {
    if (cancelImmediately) {
      return [
        { text: 'println("A")', thread: 'main @#1', kind: 'main' },
        { text: 'launch(DEFAULT) -> đưa vào hàng đợi', thread: 'main @#1', kind: 'main' },
        { text: 'job.cancel() -> hủy TRƯỚC khi dòng đầu chạy!', thread: 'CANCELLED', kind: 'cancel' },
        { text: 'println("C") (B không bao giờ chạy)', thread: 'main @#1', kind: 'main' },
      ];
    }
    return [
      { text: 'println("A")', thread: 'main @#1', kind: 'main' },
      { text: 'launch(DEFAULT) -> xếp lịch trên event loop', thread: 'main @#1', kind: 'main' },
      { text: 'println("C")', thread: 'main @#1', kind: 'main' },
      { text: 'println("B") (chạy sau khi block ngoài nhường)', thread: 'main @#2', kind: 'main' },
    ];
  }
  if (startMode === 'LAZY') {
    if (cancelImmediately) {
      return [
        { text: 'println("A")', thread: 'main @#1', kind: 'main' },
        { text: 'launch(LAZY) -> tạo Job nhưng CHƯA chạy', thread: 'main @#1', kind: 'main' },
        { text: 'job.cancel() -> hủy ngay khi chưa từng start()', thread: 'CANCELLED', kind: 'cancel' },
        { text: 'println("C")', thread: 'main @#1', kind: 'main' },
      ];
    }
    return [
      { text: 'println("A")', thread: 'main @#1', kind: 'main' },
      { text: 'launch(LAZY) -> đứng yên chờ start() / join()', thread: 'main @#1', kind: 'main' },
      { text: 'println("C")', thread: 'main @#1', kind: 'main' },
      { text: 'lazyJob.start() -> kích hoạt coroutine!', thread: 'main @#1', kind: 'main' },
      { text: 'println("B")', thread: 'main @#2', kind: 'main' },
    ];
  }
  if (startMode === 'ATOMIC') {
    if (cancelImmediately) {
      return [
        { text: 'println("A")', thread: 'main @#1', kind: 'main' },
        { text: 'launch(ATOMIC) -> xếp lịch không thể hủy trước khi vào thân', thread: 'main @#1', kind: 'main' },
        { text: 'job.cancel() -> đánh dấu hủy nhưng vẫn phải vào body!', thread: 'main @#1', kind: 'main' },
        { text: 'println("B - trước suspend") -> VẪN CHẠY', thread: 'main @#2', kind: 'main' },
        { text: 'delay(100) -> dừng tại suspension point đầu tiên', thread: 'CANCELLED', kind: 'cancel' },
      ];
    }
    return [
      { text: 'println("A")', thread: 'main @#1', kind: 'main' },
      { text: 'launch(ATOMIC) -> xếp lịch qua dispatcher', thread: 'main @#1', kind: 'main' },
      { text: 'println("C")', thread: 'main @#1', kind: 'main' },
      { text: 'println("B") -> chạy bình thường', thread: 'main @#2', kind: 'main' },
    ];
  }
  // UNDISPATCHED
  if (cancelImmediately) {
    return [
      { text: 'println("A")', thread: 'main @#1', kind: 'main' },
      { text: 'Trước suspend: CHẠY NGAY trên main trước khi launch trả về', thread: 'main @#2', kind: 'main' },
      { text: 'delay(100) -> gặp suspension point, trả quyền về caller', thread: 'main @#2', kind: 'main' },
      { text: 'job.cancel() -> hủy lúc đang suspend (không chạy tiếp sau delay)', thread: 'CANCELLED', kind: 'cancel' },
    ];
  }
  return [
    { text: 'Code đang chạy', thread: 'main @#1', kind: 'main' },
    { text: 'Trước suspend: CHẠY NGAY trên thread gọi!', thread: 'main @#2', kind: 'main' },
    { text: 'delay(100) -> suspend, trả quyền về caller', thread: 'main @#2', kind: 'main' },
    { text: 'Lệnh launch đã xong', thread: 'main @#1', kind: 'main' },
    { text: 'Sau suspend: resume trên Dispatchers.Default!', thread: 'Default-worker-1', kind: 'worker' },
  ];
}

export function LaunchAsyncStartDemo() {
  const [tab, setTab] = useState('start');
  const [startMode, setStartMode] = useState('DEFAULT');
  const [cancelAfter, setCancelAfter] = useState(false);
  const [visibleCount, setVisibleCount] = useState(0);
  const [runningStart, setRunningStart] = useState(false);

  // Async race state
  const [raceRunning, setRaceRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const rafRef = useRef(null);

  const timeline = buildStartTimeline(startMode, cancelAfter);

  useEffect(() => {
    if (!runningStart) return undefined;
    if (visibleCount >= timeline.length) {
      setRunningStart(false);
      return undefined;
    }
    const id = setTimeout(() => setVisibleCount((c) => c + 1), 650);
    return () => clearTimeout(id);
  }, [runningStart, visibleCount, timeline.length]);

  useEffect(() => {
    if (!raceRunning) return undefined;
    const startTs = performance.now();
    const duration = 1400; // simulated ms (1:1 for visual clarity)
    const tick = (now) => {
      const dt = Math.min(duration, Math.round(now - startTs));
      setElapsedMs(dt);
      if (dt < duration) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setRaceRunning(false);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [raceRunning]);

  const selectStartMode = (m) => {
    setStartMode(m);
    setRunningStart(false);
    setVisibleCount(0);
  };

  // Sequential: getUser (0..600ms) then getSettings (600..1400ms) = 1400ms
  const seqUserPct = Math.min(100, (elapsedMs / 600) * 100);
  const seqSettingsPct = elapsedMs <= 600 ? 0 : Math.min(100, ((elapsedMs - 600) / 800) * 100);
  // Parallel async: getUser (0..600ms) and getSettings (0..800ms) = 800ms
  const parUserPct = Math.min(100, (elapsedMs / 600) * 100);
  const parSettingsPct = Math.min(100, (elapsedMs / 800) * 100);

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>Minh họa tương tác · Mục 2</span>
          <span className={styles.title}>CoroutineStart &amp; So sánh <code>async</code> song song</span>
        </div>
        <div className={styles.tabs}>
          <button
            type="button"
            className={`${styles.tabBtn} ${tab === 'start' ? styles.tabBtnActive : ''}`}
            onClick={() => setTab('start')}
          >
            4 chế độ CoroutineStart
          </button>
          <button
            type="button"
            className={`${styles.tabBtn} ${tab === 'async' ? styles.tabBtnActive : ''}`}
            onClick={() => setTab('async')}
          >
            Tuần tự vs async song song
          </button>
        </div>
      </div>

      {tab === 'start' ? (
        <>
          <div className={styles.controls}>
            {['DEFAULT', 'LAZY', 'ATOMIC', 'UNDISPATCHED'].map((m) => (
              <button
                key={m}
                type="button"
                className={`${styles.btn} ${startMode === m ? styles.btnPrimary : ''}`}
                onClick={() => selectStartMode(m)}
              >
                {m}
              </button>
            ))}
            <label className={styles.checkboxLabel}>
              <input
                type="checkbox"
                checked={cancelAfter}
                onChange={(e) => {
                  setCancelAfter(e.target.checked);
                  setRunningStart(false);
                  setVisibleCount(0);
                }}
              />
              Gọi <code>job.cancel()</code> ngay sau <code>launch</code>
            </label>
          </div>

          <div className={styles.controls}>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnPrimary}`}
              onClick={() => {
                setVisibleCount(1);
                setRunningStart(true);
              }}
            >
              {runningStart ? 'Đang chạy...' : 'Chạy mô phỏng'}
            </button>
            <button
              type="button"
              className={styles.btn}
              onClick={() => {
                setRunningStart(false);
                setVisibleCount(0);
              }}
            >
              Xóa log
            </button>
          </div>

          <div className={styles.logBox}>
            {visibleCount === 0 ? (
              <span style={{ color: 'var(--ak-text-muted)' }}>
                Chọn chế độ rồi bấm &quot;Chạy mô phỏng&quot; để xem thứ tự in log và thread thực thi...
              </span>
            ) : (
              timeline.slice(0, visibleCount).map((item, idx) => (
                <div key={idx} className={styles.logLine}>
                  <span>
                    {idx + 1}. {item.text}
                  </span>
                  <span
                    className={`${styles.threadBadge} ${
                      item.kind === 'worker'
                        ? styles.threadWorker
                        : item.kind === 'cancel'
                          ? styles.threadCancel
                          : styles.threadMain
                    }`}
                  >
                    {item.thread}
                  </span>
                </div>
              ))
            )}
          </div>
        </>
      ) : (
        <>
          <div className={styles.controls}>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnPrimary}`}
              disabled={raceRunning}
              onClick={() => {
                setElapsedMs(0);
                setRaceRunning(true);
              }}
            >
              {raceRunning ? 'Đang chạy...' : 'Chạy so sánh tốc độ'}
            </button>
            <span className={styles.timerChip}>Thời gian: {elapsedMs}ms</span>
          </div>

          <div className={styles.splitGrid}>
            <div className={styles.panel}>
              <div className={styles.panelLabel}>
                Gọi tuần tự (Tổng: {elapsedMs >= 1400 ? '1400ms ✓' : `${elapsedMs}ms`})
              </div>
              <div className={styles.barGroup}>
                <div className={styles.barItem}>
                  <div className={styles.barMeta}>
                    <span>getUser() (600ms)</span>
                    <span>{Math.round(seqUserPct)}%</span>
                  </div>
                  <div className={styles.barTrack}>
                    <div
                      className={`${styles.barFill} ${styles.barFillBlue}`}
                      style={{ width: `${seqUserPct}%` }}
                    />
                  </div>
                </div>
                <div className={styles.barItem}>
                  <div className={styles.barMeta}>
                    <span>getSettings() (800ms)</span>
                    <span>{Math.round(seqSettingsPct)}%</span>
                  </div>
                  <div className={styles.barTrack}>
                    <div
                      className={`${styles.barFill} ${styles.barFillAmber}`}
                      style={{ width: `${seqSettingsPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className={styles.panel}>
              <div className={styles.panelLabel}>
                async song song (Tổng: {elapsedMs >= 800 ? '800ms ✓ Xong sớm 600ms!' : `${elapsedMs}ms`})
              </div>
              <div className={styles.barGroup}>
                <div className={styles.barItem}>
                  <div className={styles.barMeta}>
                    <span>async &#123; getUser() &#125; (600ms)</span>
                    <span>{Math.round(parUserPct)}%</span>
                  </div>
                  <div className={styles.barTrack}>
                    <div
                      className={`${styles.barFill} ${styles.barFillPrimary}`}
                      style={{ width: `${parUserPct}%` }}
                    />
                  </div>
                </div>
                <div className={styles.barItem}>
                  <div className={styles.barMeta}>
                    <span>async &#123; getSettings() &#125; (800ms)</span>
                    <span>{Math.round(parSettingsPct)}%</span>
                  </div>
                  <div className={styles.barTrack}>
                    <div
                      className={`${styles.barFill} ${styles.barFillPrimary}`}
                      style={{ width: `${parSettingsPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════
   3. Job vs SupervisorJob Failure Propagation Tree
   ══════════════════════════════════════════════════ */

const INITIAL_TREE = {
  parent: 'IDLE',
  children: [
    { id: 'c1', name: 'Child 1 · Profile', state: 'IDLE', pct: 0 },
    { id: 'c2', name: 'Child 2 · Feed', state: 'IDLE', pct: 0 },
    { id: 'c3', name: 'Child 3 · Ads', state: 'IDLE', pct: 0 },
  ],
  message: 'Chọn chế độ Job hoặc SupervisorJob rồi bấm "Chạy", sau đó thử "Gây lỗi Child 2" hoặc "Hủy Parent".',
  isDanger: false,
};

function nodeClass(state) {
  if (state === 'RUNNING') return styles.nodeRunning;
  if (state === 'COMPLETED') return styles.nodeCompleted;
  if (state === 'FAILED') return styles.nodeFailed;
  if (state === 'CANCELLED') return styles.nodeCancelled;
  return '';
}

function edgeColor(childState, parentState) {
  if (childState === 'FAILED' || parentState === 'FAILED') return '#ef4444';
  if (childState === 'CANCELLED' || parentState === 'CANCELLED') return '#f59e0b';
  if (childState === 'COMPLETED') return 'var(--ifm-color-primary)';
  if (childState === 'RUNNING') return '#3b82f6';
  return 'var(--ak-card-border)';
}

export function JobSupervisorDemo() {
  const [scopeMode, setScopeMode] = useState('job'); // 'job' | 'supervisor'
  const [tree, setTree] = useState(INITIAL_TREE);
  const timerRef = useRef(null);

  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => () => stopTimer(), []);

  const reset = (nextMode = scopeMode) => {
    stopTimer();
    setScopeMode(nextMode);
    setTree(INITIAL_TREE);
  };

  const startRun = () => {
    stopTimer();
    setTree({
      parent: 'RUNNING',
      children: [
        { id: 'c1', name: 'Child 1 · Profile', state: 'RUNNING', pct: 10 },
        { id: 'c2', name: 'Child 2 · Feed', state: 'RUNNING', pct: 10 },
        { id: 'c3', name: 'Child 3 · Ads', state: 'RUNNING', pct: 10 },
      ],
      message: `Đang chạy song song 3 child trong ${
        scopeMode === 'job' ? 'coroutineScope (Job thường)' : 'supervisorScope (SupervisorJob)'
      }. Hãy bấm "Gây lỗi Child 2" để xem lỗi lan thế nào!`,
      isDanger: false,
    });

    timerRef.current = setInterval(() => {
      setTree((prev) => {
        let anyRunning = false;
        const nextChildren = prev.children.map((c, idx) => {
          if (c.state !== 'RUNNING') return c;
          const step = idx === 0 ? 14 : idx === 1 ? 10 : 12;
          const nextPct = Math.min(100, c.pct + step);
          if (nextPct < 100) anyRunning = true;
          return {
            ...c,
            pct: nextPct,
            state: nextPct >= 100 ? 'COMPLETED' : 'RUNNING',
          };
        });
        if (!anyRunning) {
          stopTimer();
          const anyFailed = nextChildren.some((c) => c.state === 'FAILED');
          return {
            ...prev,
            parent: prev.parent === 'RUNNING' ? 'COMPLETED' : prev.parent,
            children: nextChildren,
            message: anyFailed
              ? 'SupervisorJob đã cô lập lỗi ở Child 2: Child 1 và Child 3 vẫn hoàn thành bình thường!'
              : 'Cả 3 child đã hoàn thành thành công.',
          };
        }
        return { ...prev, children: nextChildren };
      });
    }, 320);
  };

  const failChild2 = () => {
    setTree((prev) => {
      if (prev.parent !== 'RUNNING') return prev;
      if (scopeMode === 'job') {
        stopTimer();
        return {
          parent: 'FAILED',
          children: prev.children.map((c) =>
            c.id === 'c2'
              ? { ...c, state: 'FAILED' }
              : c.state === 'RUNNING'
                ? { ...c, state: 'CANCELLED' }
                : c,
          ),
          message:
            'Job mặc định (All-or-Nothing): Child 2 ném IOException -> báo lên Parent -> Parent lập tức CANCEL toàn bộ Child 1 và Child 3!',
          isDanger: true,
        };
      }
      return {
        ...prev,
        children: prev.children.map((c) => (c.id === 'c2' ? { ...c, state: 'FAILED' } : c)),
        message:
          'SupervisorJob: Lỗi ở Child 2 bị chặn lại, không lan lên Parent -> Child 1 và Child 3 vẫn tiếp tục chạy tới khi hoàn tất!',
        isDanger: false,
      };
    });
  };

  const cancelParent = () => {
    stopTimer();
    setTree((prev) => {
      if (prev.parent !== 'RUNNING') return prev;
      return {
        parent: 'CANCELLED',
        children: prev.children.map((c) =>
          c.state === 'RUNNING' ? { ...c, state: 'CANCELLED' } : c,
        ),
        message: `Hủy Parent (${
          scopeMode === 'job' ? 'Job' : 'SupervisorJob'
        }): cancellation luôn truyền từ trên xuống -> mọi child đang chạy đều bị hủy theo!`,
        isDanger: true,
      };
    });
  };

  const isRunning = tree.parent === 'RUNNING';

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>Minh họa tương tác · Mục 4</span>
          <span className={styles.title}>Lan truyền lỗi &amp; hủy: Job vs SupervisorJob</span>
        </div>
        <div className={styles.tabs}>
          <button
            type="button"
            className={`${styles.tabBtn} ${scopeMode === 'job' ? styles.tabBtnActive : ''}`}
            onClick={() => reset('job')}
          >
            Job / coroutineScope
          </button>
          <button
            type="button"
            className={`${styles.tabBtn} ${scopeMode === 'supervisor' ? styles.tabBtnActive : ''}`}
            onClick={() => reset('supervisor')}
          >
            SupervisorJob / supervisorScope
          </button>
        </div>
      </div>

      <div className={styles.controls}>
        <button
          type="button"
          className={`${styles.btn} ${styles.btnPrimary}`}
          onClick={startRun}
        >
          Chạy 3 child
        </button>
        <button
          type="button"
          className={`${styles.btn} ${styles.btnDanger}`}
          disabled={!isRunning || tree.children[1].state !== 'RUNNING'}
          onClick={failChild2}
        >
          Gây lỗi Child 2
        </button>
        <button
          type="button"
          className={styles.btn}
          disabled={!isRunning}
          onClick={cancelParent}
        >
          Hủy Parent
        </button>
        <button type="button" className={styles.btn} onClick={() => reset(scopeMode)}>
          Đặt lại
        </button>
      </div>

      <div className={`${styles.statusBar} ${tree.isDanger ? styles.statusBarDanger : ''}`}>
        {tree.message}
      </div>

      <div className={styles.treeWrap}>
        <div className={`${styles.parentNode} ${nodeClass(tree.parent)}`}>
          <div className={styles.nodeTitle}>
            {scopeMode === 'job' ? 'Parent Scope (Job)' : 'Parent Scope (SupervisorJob)'}
          </div>
          <div className={styles.nodeState}>Trạng thái: {tree.parent}</div>
        </div>

        <svg className={styles.treeSvg} viewBox="0 0 520 46" aria-hidden="true">
          {[86, 260, 434].map((x, idx) => (
            <line
              key={x}
              x1="260"
              y1="2"
              x2={x}
              y2="44"
              stroke={edgeColor(tree.children[idx].state, tree.parent)}
              strokeWidth="2.5"
              strokeDasharray={tree.children[idx].state === 'CANCELLED' ? '5 4' : undefined}
            />
          ))}
        </svg>

        <div className={styles.childrenGrid}>
          {tree.children.map((c) => (
            <div key={c.id} className={`${styles.childNode} ${nodeClass(c.state)}`}>
              <div className={styles.nodeTitle}>{c.name}</div>
              <div className={styles.nodeState}>{c.state}</div>
              <div className={styles.miniBar}>
                <div
                  className={styles.miniBarFill}
                  style={{
                    width: `${c.pct}%`,
                    background:
                      c.state === 'FAILED'
                        ? '#ef4444'
                        : c.state === 'CANCELLED'
                          ? '#f59e0b'
                          : c.state === 'COMPLETED'
                            ? 'var(--ifm-color-primary)'
                            : '#3b82f6',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

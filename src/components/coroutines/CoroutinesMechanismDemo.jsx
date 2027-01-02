import React, { useEffect, useRef, useState } from 'react';
import styles from './coroutinesMechanism.module.css';

/* ══════════════════════════════════════════════════════════════════
   VIEW 1: Lifecycle — Code -> Main Thread -> Suspend (Heap) -> IO -> Resume
   ══════════════════════════════════════════════════════════════════ */

const CODE_LINES = [
  'suspend fun fetchData() {',
  '  showLoading()                   // label = 0',
  '  val user = api.getUser()        // SUSPEND #1',
  '  showName(user)                  // label = 1',
  '  val friends = api.getFriends()  // SUSPEND #2',
  '  renderUI(user, friends)         // label = 2',
  '}',
];

const COROUTINE_PHASES = [
  {
    line: 1,
    lineTone: 'run',
    orb: { x: 114, y: 138, color: '#22c55e', badge: 'label = 0' },
    activePath: null,
    activeZone: 'main',
    activeIo: null,
    uiBlocked: false,
    heap: {
      label: '0',
      user: 'null',
      friends: 'null',
      status: 'RUNNING',
      highlight: 'label',
    },
    title: 'Bước 1 · Khởi chạy trên Main Thread (label = 0)',
    note: 'Coroutine bắt đầu chạy trên Main Thread ở label = 0 và gọi showLoading(). Lúc này chưa gặp điểm suspend nào.',
  },
  {
    line: 2,
    lineTone: 'suspend',
    orb: { x: 230, y: 197, color: '#f59e0b', badge: 'SUSPENDED' },
    activePath: 'mainToHeap',
    activeZone: 'heap',
    activeIo: null,
    uiBlocked: false,
    heap: {
      label: '1',
      user: 'null',
      friends: 'null',
      status: 'COROUTINE_SUSPENDED',
      highlight: 'status',
    },
    title: 'Bước 2 · Gặp suspend -> Lưu Continuation lên Heap & nhả Main Thread',
    note: 'Gặp api.getUser(): compiler lưu label = 1 vào Continuation trên JVM Heap rồi return COROUTINE_SUSPENDED. Main Thread được trả tự do ngay để tiếp tục vẽ UI 60fps!',
  },
  {
    line: 2,
    lineTone: 'suspend',
    orb: { x: 496, y: 78, color: '#f59e0b', badge: 'getUser()' },
    activePath: 'dispatchToIo1',
    activeZone: 'io',
    activeIo: 1,
    uiBlocked: false,
    heap: {
      label: '1',
      user: 'đang tải...',
      friends: 'null',
      status: 'WAITING IO',
      highlight: 'user',
    },
    title: 'Bước 3 · Dispatchers.IO chạy getUser() trên IO-Worker-1',
    note: 'Trong khi IO-Worker-1 tải dữ liệu mạng, nhìn sang Main Thread: vòng xoay UI vẫn quay mượt 60 FPS không hề khựng!',
  },
  {
    line: 3,
    lineTone: 'run',
    orb: { x: 114, y: 138, color: '#22c55e', badge: 'resume("Phong")' },
    activePath: 'io1ToMain',
    activeZone: 'main',
    activeIo: null,
    uiBlocked: false,
    heap: {
      label: '1',
      user: '"Phong"',
      friends: 'null',
      status: 'RESUMED',
      highlight: 'user',
    },
    title: 'Bước 4 · resumeWith("Phong") đưa Coroutine quay lại Main Thread',
    note: 'Có kết quả "Phong", Continuation.resumeWith() lưu sm.user = "Phong", nhảy thẳng vào case label = 1 và chạy showName("Phong") trên Main Thread.',
  },
  {
    line: 4,
    lineTone: 'suspend',
    orb: { x: 496, y: 140, color: '#f59e0b', badge: 'getFriends()' },
    activePath: 'dispatchToIo2',
    activeZone: 'io',
    activeIo: 2,
    uiBlocked: false,
    heap: {
      label: '2',
      user: '"Phong"',
      friends: 'đang tải...',
      status: 'COROUTINE_SUSPENDED',
      highlight: 'label',
    },
    title: 'Bước 5 · Suspend lần 2 -> Chuyển sang IO-Worker-2 (vẫn giữ sm.user)',
    note: 'Lưu label = 2 và giữ nguyên sm.user = "Phong" trên Heap. Coroutine tiếp tục nhả Main Thread và có thể chạy trên một worker khác (IO-Worker-2)!',
  },
  {
    line: 5,
    lineTone: 'run',
    orb: { x: 114, y: 138, color: '#22c55e', badge: 'label = 2' },
    activePath: 'io2ToMain',
    activeZone: 'main',
    activeIo: null,
    uiBlocked: false,
    heap: {
      label: '2',
      user: '"Phong"',
      friends: '["An", "Bình"]',
      status: 'RESUMED',
      highlight: 'friends',
    },
    title: 'Bước 6 · Resume tại label = 2, đọc lại sm.user từ Heap',
    note: 'Coroutine đọc lại sm.user = "Phong" đã lưu trước đó kết hợp với danh sách bạn bè để cập nhật UI bằng renderUI().',
  },
  {
    line: 6,
    lineTone: 'run',
    orb: { x: 114, y: 138, color: '#22c55e', badge: 'DONE' },
    activePath: null,
    activeZone: 'main',
    activeIo: null,
    uiBlocked: false,
    heap: {
      label: '2',
      user: '"Phong"',
      friends: '["An", "Bình"]',
      status: 'COMPLETED',
      highlight: 'status',
    },
    title: 'Bước 7 · Hoàn tất — 0 khung hình UI bị bỏ lỡ',
    note: 'Toàn bộ flow bất đồng bộ viết tuần tự như code đồng bộ, nhưng Main Thread chưa từng bị chặn một mili-giây nào.',
  },
];

const BLOCKING_PHASES = [
  {
    line: 1,
    lineTone: 'run',
    orb: { x: 114, y: 138, color: '#22c55e', badge: 'Main' },
    activePath: null,
    activeZone: 'main',
    activeIo: null,
    uiBlocked: false,
    heap: {
      label: '—',
      user: 'null',
      friends: 'null',
      status: 'RUNNING',
      highlight: null,
    },
    title: 'Bước 1 · Main Thread bắt đầu chạy showLoading()',
    note: 'Code đồng bộ (Blocking) chạy trực tiếp trên Main Thread và chiếm giữ toàn bộ OS Thread Stack (~1MB).',
  },
  {
    line: 2,
    lineTone: 'blocked',
    orb: { x: 114, y: 138, color: '#ef4444', badge: 'BLOCKED!' },
    activePath: 'blockedNet',
    activeZone: 'blocked',
    activeIo: null,
    uiBlocked: true,
    heap: {
      label: '—',
      user: 'đang khóa thread...',
      friends: 'null',
      status: 'THREAD BLOCKED',
      highlight: 'status',
    },
    title: 'Bước 2 · Main Thread bị KHÓA CỨNG chờ getUser() -> UI ĐƠ!',
    note: 'Nhìn vào vòng xoay UI trên Main Thread: nó đứng im (0 FPS)! Main Thread bị kẹt chờ mạng nên không thể vẽ frame hay nhận thao tác chạm.',
  },
  {
    line: 3,
    lineTone: 'run',
    orb: { x: 114, y: 138, color: '#22c55e', badge: 'user OK' },
    activePath: null,
    activeZone: 'main',
    activeIo: null,
    uiBlocked: false,
    heap: {
      label: '—',
      user: '"Phong"',
      friends: 'null',
      status: 'RUNNING',
      highlight: 'user',
    },
    title: 'Bước 3 · Mở khóa tạm thời để gọi showName("Phong")',
    note: 'Khi mạng trả về, Main Thread mới chạy tiếp được 1 dòng code rồi lại chuẩn bị bị chặn tiếp.',
  },
  {
    line: 4,
    lineTone: 'blocked',
    orb: { x: 114, y: 138, color: '#ef4444', badge: 'BLOCKED!' },
    activePath: 'blockedNet',
    activeZone: 'blocked',
    activeIo: null,
    uiBlocked: true,
    heap: {
      label: '—',
      user: '"Phong"',
      friends: 'đang khóa thread...',
      status: 'THREAD BLOCKED',
      highlight: 'status',
    },
    title: 'Bước 4 · Main Thread tiếp tục bị KHÓA CỨNG chờ getFriends()',
    note: 'UI lại đóng băng lần 2! Nếu tổng thời gian chặn Main Thread vượt quá ~5 giây trên Android, hệ thống sẽ báo lỗi ANR.',
  },
  {
    line: 5,
    lineTone: 'run',
    orb: { x: 114, y: 138, color: '#22c55e', badge: 'Xong (giật)' },
    activePath: null,
    activeZone: 'main',
    activeIo: null,
    uiBlocked: false,
    heap: {
      label: '—',
      user: '"Phong"',
      friends: '["An", "Bình"]',
      status: 'DONE (ANR RISK)',
      highlight: 'friends',
    },
    title: 'Bước 5 · Kết thúc nhưng trải nghiệm người dùng bị giật/treo',
    note: 'So với Coroutine (Suspend), Blocking khóa chết OS Thread trong suốt thời gian I/O khiến UI không thể phản hồi.',
  },
];

function LifecycleVisualizer() {
  const [mode, setMode] = useState('coroutine');
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [uiAngle, setUiAngle] = useState(0);
  const [ioWave, setIoWave] = useState(0);

  const phases = mode === 'coroutine' ? COROUTINE_PHASES : BLOCKING_PHASES;
  const current = phases[Math.min(step, phases.length - 1)];

  // Auto-start gently unless user prefers reduced motion
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!reduced) {
      setPlaying(true);
    }
    return undefined;
  }, []);

  // Live 60fps UI spinner + IO progress bar animation
  useEffect(() => {
    let rafId;
    let last = performance.now();
    const tick = (now) => {
      const dt = now - last;
      last = now;
      if (!current.uiBlocked) {
        setUiAngle((a) => (a + dt * 0.24) % 360);
      }
      if (current.activeIo || current.uiBlocked) {
        setIoWave((w) => (w + dt * 0.09) % 100);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [current.uiBlocked, current.activeIo]);

  // Step auto-advance loop
  useEffect(() => {
    if (!playing) return undefined;
    const delayMs = Math.round((step === phases.length - 1 ? 2600 : 1850) / speed);
    const id = setTimeout(() => {
      setStep((s) => (s >= phases.length - 1 ? 0 : s + 1));
    }, delayMs);
    return () => clearTimeout(id);
  }, [playing, step, phases.length, speed]);

  const switchMode = (next) => {
    setMode(next);
    setStep(0);
    setPlaying(true);
  };

  const heapCards = [
    { key: 'label', label: 'sm.label', val: current.heap.label },
    { key: 'user', label: 'sm.user', val: current.heap.user },
    { key: 'friends', label: 'sm.friends', val: current.heap.friends },
    { key: 'status', label: 'return / state', val: current.heap.status },
  ];

  return (
    <>
      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          <div className={styles.modePills} role="group" aria-label="Chế độ so sánh">
            <button
              type="button"
              className={`${styles.modeBtn} ${mode === 'coroutine' ? styles.modeBtnCoroutine : ''}`}
              onClick={() => switchMode('coroutine')}
            >
              Coroutine (Suspend)
            </button>
            <button
              type="button"
              className={`${styles.modeBtn} ${mode === 'blocking' ? styles.modeBtnBlocking : ''}`}
              onClick={() => switchMode('blocking')}
            >
              Thread (Blocking)
            </button>
          </div>

          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={() => setPlaying((p) => !p)}
          >
            {playing ? 'Tạm dừng' : 'Chạy tự động'}
          </button>
          <button
            type="button"
            className={styles.btn}
            onClick={() => {
              setPlaying(false);
              setStep((s) => (s <= 0 ? phases.length - 1 : s - 1));
            }}
          >
            Lùi
          </button>
          <button
            type="button"
            className={styles.btn}
            onClick={() => {
              setPlaying(false);
              setStep((s) => (s >= phases.length - 1 ? 0 : s + 1));
            }}
          >
            Tiếp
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

        <div className={styles.speedGroup} aria-label="Tốc độ hoạt ảnh">
          {[0.5, 1, 1.5].map((sp) => (
            <button
              key={sp}
              type="button"
              className={`${styles.speedBtn} ${speed === sp ? styles.speedBtnActive : ''}`}
              onClick={() => setSpeed(sp)}
            >
              {sp}x
            </button>
          ))}
        </div>
      </div>

      <div className={`${styles.narration} ${current.uiBlocked ? styles.narrationDanger : ''}`}>
        <div>
          <strong>{current.title}:</strong> {current.note}
        </div>
        <span className={styles.stepCounter}>
          {step + 1}/{phases.length}
        </span>
      </div>

      <div className={styles.lifecycleGrid}>
        {/* Left: Synchronized Kotlin code */}
        <div className={styles.codeCard}>
          <div className={styles.cardHead}>
            <span>Kotlin Code (Tuần tự)</span>
            <span>{mode === 'coroutine' ? 'CPS State Machine' : 'Blocking Call'}</span>
          </div>
          <div className={styles.codeLines}>
            {CODE_LINES.map((lineText, idx) => {
              const isActive = idx === current.line;
              const activeClass = isActive
                ? current.lineTone === 'blocked'
                  ? styles.codeLineActiveBlocked
                  : current.lineTone === 'suspend'
                    ? styles.codeLineActiveSuspend
                    : styles.codeLineActiveRun
                : '';
              return (
                <div key={idx} className={`${styles.codeLine} ${activeClass}`}>
                  <span className={styles.codePointer}>{isActive ? '▶' : ''}</span>
                  <span>{lineText}</span>
                </div>
              );
            })}
          </div>
          <div className={styles.codeFooter}>
            {mode === 'coroutine'
              ? 'Mỗi điểm suspend chia hàm thành 1 nhánh label trong State Machine. Biến cục bộ (user) được lưu trên Heap.'
              : 'Hàm blocking giữ nguyên call stack của OS Thread (~1MB) và khóa cứng Main Thread khi chờ mạng.'}
          </div>
        </div>

        {/* Right: Live SVG Architecture Canvas */}
        <div className={styles.svgStageCard}>
          <div className={styles.cardHead}>
            <span>Luồng chạy thực tế (Thread · Dispatcher · Heap)</span>
            <span>{current.uiBlocked ? '0 FPS · UI ĐƠ!' : '60 FPS · UI mượt'}</span>
          </div>

          <svg
            className={styles.stageSvg}
            viewBox="0 0 620 344"
            role="img"
            aria-label="Sơ đồ hoạt ảnh vòng đời Coroutine giữa Main Thread, Dispatcher, IO Pool và JVM Heap"
          >
            {/* Connecting dashed paths */}
            <path
              d="M 212 94 L 248 94"
              className={
                current.activePath === 'dispatchToIo1' ||
                current.activePath === 'dispatchToIo2' ||
                current.activePath === 'io1ToMain' ||
                current.activePath === 'io2ToMain'
                  ? styles.svgPathActive
                  : styles.svgPath
              }
            />
            <path
              d="M 364 80 L 398 80"
              className={
                current.activePath === 'dispatchToIo1' || current.activePath === 'io1ToMain'
                  ? styles.svgPathAmber
                  : styles.svgPath
              }
            />
            <path
              d="M 364 106 C 380 106, 380 138, 398 138"
              className={
                current.activePath === 'dispatchToIo2' || current.activePath === 'io2ToMain'
                  ? styles.svgPathAmber
                  : styles.svgPath
              }
            />
            <path
              d="M 114 172 C 114 198, 224 194, 238 222"
              className={current.activePath === 'mainToHeap' ? styles.svgPathAmber : styles.svgPath}
            />
            <path
              d="M 306 132 L 306 222"
              className={
                current.activePath === 'io1ToMain' ||
                current.activePath === 'io2ToMain' ||
                current.activePath === 'dispatchToIo1' ||
                current.activePath === 'dispatchToIo2'
                  ? styles.svgPathActive
                  : styles.svgPath
              }
            />
            {current.activePath === 'blockedNet' && (
              <path d="M 212 138 L 398 138" className={styles.svgPathRed} />
            )}

            {/* Zone 1: Main Thread (UI) */}
            <rect
              x="16"
              y="18"
              width="196"
              height="154"
              rx="12"
              className={`${styles.svgZone} ${
                current.uiBlocked
                  ? styles.svgZoneBlocked
                  : current.activeZone === 'main'
                    ? styles.svgZoneActiveGreen
                    : styles.svgZoneActiveBlue
              }`}
            />
            <text x="28" y="38" className={styles.svgTitle}>
              Main Thread (UI)
            </text>
            <rect
              x="140"
              y="24"
              width="62"
              height="18"
              rx="9"
              fill={current.uiBlocked ? 'rgba(239,68,68,0.22)' : 'rgba(34,197,94,0.2)'}
            />
            <text
              x="171"
              y="36"
              textAnchor="middle"
              fontSize="9.5"
              fontWeight="700"
              fill={current.uiBlocked ? '#ef4444' : '#22c55e'}
            >
              {current.uiBlocked ? '0 FPS!' : '60 FPS'}
            </text>

            {/* Live Spinning UI Ring inside Main Thread */}
            <rect x="28" y="49" width="172" height="42" rx="8" className={styles.svgSubSlot} />
            <g transform="translate(48, 70)">
              <circle
                r="11"
                fill="none"
                stroke={current.uiBlocked ? 'rgba(239,68,68,0.25)' : 'rgba(59,130,246,0.25)'}
                strokeWidth="3.2"
              />
              <circle
                r="11"
                fill="none"
                stroke={current.uiBlocked ? '#ef4444' : '#3b82f6'}
                strokeWidth="3.2"
                strokeDasharray="24 46"
                strokeLinecap="round"
                transform={`rotate(${uiAngle})`}
              />
            </g>
            <text x="68" y="66" className={styles.svgSub}>
              {current.uiBlocked ? 'Vẽ UI bị đóng băng!' : 'UI Loop đang vẽ mượt'}
            </text>
            <text x="68" y="81" fontSize="9.5" fill={current.uiBlocked ? '#ef4444' : '#3b82f6'} fontWeight="700">
              {current.uiBlocked ? 'Chờ mạng... (ANR)' : 'Cuộn & bấm nút bình thường'}
            </text>

            {/* Coroutine Execution Slot inside Main Thread */}
            <rect x="28" y="99" width="172" height="62" rx="8" className={styles.svgSubSlot} />
            <text x="36" y="114" fontSize="9.5" className={styles.svgSub}>
              {current.activeZone === 'main'
                ? 'Đang chạy trên Main:'
                : current.uiBlocked
                  ? 'Thread đang bị chiếm giữ:'
                  : 'Rảnh (Coroutine đã suspend)'}
            </text>

            {/* Zone 2: Dispatcher Router */}
            <rect
              x="248"
              y="54"
              width="116"
              height="78"
              rx="12"
              className={`${styles.svgZone} ${
                current.activePath && current.activePath !== 'blockedNet'
                  ? styles.svgZoneActiveGreen
                  : ''
              }`}
            />
            <text x="306" y="82" textAnchor="middle" className={styles.svgTitle}>
              Dispatcher
            </text>
            <text x="306" y="99" textAnchor="middle" className={styles.svgSub}>
              {mode === 'coroutine' ? 'Main ↔ IO' : 'Không dùng'}
            </text>
            <text
              x="306"
              y="117"
              textAnchor="middle"
              fontSize="9"
              fontWeight="700"
              fill={mode === 'coroutine' ? '#22c55e' : '#ef4444'}
            >
              {current.activePath === 'dispatchToIo1' || current.activePath === 'dispatchToIo2'
                ? 'dispatch(IO)'
                : current.activePath === 'io1ToMain' || current.activePath === 'io2ToMain'
                  ? 'resumeWith()'
                  : mode === 'coroutine'
                    ? 'Điều phối thread'
                    : 'Chặn trực tiếp'}
            </text>

            {/* Zone 3: IO Thread Pool */}
            <rect
              x="398"
              y="18"
              width="206"
              height="154"
              rx="12"
              className={`${styles.svgZone} ${
                current.activeZone === 'io' ? styles.svgZoneActiveAmber : ''
              }`}
            />
            <text x="410" y="38" className={styles.svgTitle}>
              {mode === 'coroutine' ? 'IO Thread Pool' : 'Network / Server'}
            </text>
            <text x="592" y="38" textAnchor="end" className={styles.svgSub}>
              {mode === 'coroutine' ? 'Dispatchers.IO' : 'Sync I/O'}
            </text>

            {/* IO Worker 1 */}
            <rect
              x="410"
              y="47"
              width="182"
              height="56"
              rx="8"
              className={styles.svgSubSlot}
              stroke={current.activeIo === 1 ? '#f59e0b' : undefined}
            />
            <text x="420" y="60" fontSize="9.5" className={styles.svgSub}>
              {mode === 'coroutine' ? 'IO-Worker-1' : 'API Endpoint'}
            </text>
            {current.activeIo === 1 && (
              <>
                <rect x="420" y="94" width="162" height="5" rx="2.5" fill="rgba(245,158,11,0.2)" />
                <rect
                  x="420"
                  y="94"
                  width={Math.max(18, (ioWave / 100) * 162)}
                  height="5"
                  rx="2.5"
                  fill="#f59e0b"
                />
              </>
            )}

            {/* IO Worker 2 */}
            <rect
              x="410"
              y="109"
              width="182"
              height="55"
              rx="8"
              className={styles.svgSubSlot}
              stroke={current.activeIo === 2 ? '#f59e0b' : undefined}
            />
            <text x="420" y="122" fontSize="9.5" className={styles.svgSub}>
              {mode === 'coroutine' ? 'IO-Worker-2' : 'Đợi Main đọc kết quả'}
            </text>
            {current.activeIo === 2 && (
              <>
                <rect x="420" y="155" width="162" height="5" rx="2.5" fill="rgba(245,158,11,0.2)" />
                <rect
                  x="420"
                  y="155"
                  width={Math.max(18, (ioWave / 100) * 162)}
                  height="5"
                  rx="2.5"
                  fill="#f59e0b"
                />
              </>
            )}

            {/* Zone 4: JVM Heap (Continuation) */}
            <rect
              x="16"
              y="222"
              width="588"
              height="108"
              rx="12"
              className={`${styles.svgZone} ${
                current.activeZone === 'heap'
                  ? styles.svgZoneActiveAmber
                  : current.uiBlocked
                    ? styles.svgZoneBlocked
                    : ''
              }`}
            />
            <text x="30" y="243" className={styles.svgTitle}>
              {mode === 'coroutine'
                ? 'JVM Heap · Continuation Object (sm · chỉ ~64–128 bytes)'
                : 'OS Thread Call Stack (Chiếm ~1MB bộ nhớ, bị khóa khi chờ I/O)'}
            </text>

            {heapCards.map((card, i) => {
              const bx = 30 + i * 142;
              const isHi = current.heap.highlight === card.key;
              return (
                <g key={card.key}>
                  <rect
                    x={bx}
                    y="256"
                    width="134"
                    height="60"
                    rx="8"
                    className={styles.svgSubSlot}
                    stroke={
                      isHi
                        ? current.uiBlocked
                          ? '#ef4444'
                          : '#22c55e'
                        : undefined
                    }
                    strokeWidth={isHi ? '2' : '1.2'}
                  />
                  <text x={bx + 9} y="275" className={styles.svgSub}>
                    {card.label}
                  </text>
                  <text
                    x={bx + 9}
                    y="300"
                    className={styles.svgMono}
                    style={{ fontSize: card.val.length > 14 ? '9px' : '10.5px' }}
                    fill={
                      isHi
                        ? current.uiBlocked
                          ? '#ef4444'
                          : '#22c55e'
                        : undefined
                    }
                  >
                    {card.val}
                  </text>
                </g>
              );
            })}

            {/* Moving Coroutine Orb (C1) */}
            <g
              className={styles.movingOrb}
              style={{
                transform: `translate(${current.orb.x}px, ${current.orb.y}px)`,
              }}
            >
              <circle r="17" fill={current.orb.color} className={styles.orbHalo} />
              <rect
                x="-56"
                y="-12"
                width="112"
                height="24"
                rx="12"
                fill={current.orb.color}
              />
              <text
                x="0"
                y="3.5"
                textAnchor="middle"
                fontSize="10"
                fontWeight="800"
                fill="#0b1610"
              >
                C1 · {current.orb.badge}
              </text>
            </g>
          </svg>

          <div className={styles.stepDots} aria-label="Chọn bước trực tiếp">
            {phases.map((p, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Bước ${idx + 1}`}
                className={`${styles.stepDotBtn} ${
                  idx === step
                    ? current.uiBlocked
                      ? styles.stepDotActiveDanger
                      : styles.stepDotActive
                    : ''
                }`}
                onClick={() => {
                  setPlaying(false);
                  setStep(idx);
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

/* ══════════════════════════════════════════════════════════════════
   VIEW 2: Multiplexing — 6+ Coroutines sharing only 2 OS Threads
   ══════════════════════════════════════════════════════════════════ */

const PILL_COLORS = [
  '#4ade80',
  '#38bdf8',
  '#c084fc',
  '#fbbf24',
  '#fb7185',
  '#2dd4bf',
  '#818cf8',
  '#fb923c',
];

function createInitialTasks(count = 6) {
  return Array.from({ length: count }, (_, idx) => ({
    id: idx + 1,
    name: `C${idx + 1}`,
    color: PILL_COLORS[idx % PILL_COLORS.length],
    // States: 'queue1' | 'cpu1' | 'io' | 'blocked_io' | 'queue2' | 'cpu2' | 'done'
    state: 'queue1',
    worker: null, // 0 or 1
    firstWorker: null,
    secondWorker: null,
    progress: 0, // 0..100 within current phase
    cpu1Ms: 520 + (idx % 3) * 140,
    ioMs: 1450 + (idx % 2) * 350,
    cpu2Ms: 480 + ((idx + 1) % 3) * 120,
  }));
}

function MultiplexingVisualizer() {
  const [mode, setMode] = useState('coroutine'); // 'coroutine' | 'blocking'
  const [tasks, setTasks] = useState(() => createInitialTasks(6));
  const [running, setRunning] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [elapsedMs, setElapsedMs] = useState(0);

  const modeRef = useRef(mode);
  const speedRef = useRef(speed);
  modeRef.current = mode;
  speedRef.current = speed;

  const resetSim = (nextMode = mode, count = 6) => {
    setMode(nextMode);
    setTasks(createInitialTasks(count));
    setElapsedMs(0);
    setRunning(true);
  };

  useEffect(() => {
    if (!running) return undefined;
    let rafId;
    let lastTs = performance.now();

    const stepSimulation = (now) => {
      const rawDt = Math.min(60, now - lastTs);
      lastTs = now;
      const dt = rawDt * speedRef.current;

      setTasks((prev) => {
        const allDone = prev.every((t) => t.state === 'done');
        if (allDone) return prev;

        const next = prev.map((t) => ({ ...t }));
        const occupied = [false, false];

        // 1. Advance active tasks
        for (const t of next) {
          if (t.state === 'cpu1') {
            t.progress += (dt / t.cpu1Ms) * 100;
            if (t.progress >= 100) {
              t.progress = 0;
              if (modeRef.current === 'coroutine') {
                // Suspend: release OS thread immediately!
                t.state = 'io';
                t.worker = null;
              } else {
                // Blocking: keep holding the OS thread!
                t.state = 'blocked_io';
              }
            }
          } else if (t.state === 'io') {
            t.progress += (dt / t.ioMs) * 100;
            if (t.progress >= 100) {
              t.progress = 0;
              t.state = 'queue2';
            }
          } else if (t.state === 'blocked_io') {
            t.progress += (dt / t.ioMs) * 100;
            if (t.progress >= 100) {
              t.progress = 0;
              t.state = 'cpu2';
            }
          } else if (t.state === 'cpu2') {
            t.progress += (dt / t.cpu2Ms) * 100;
            if (t.progress >= 100) {
              t.progress = 100;
              t.state = 'done';
              t.worker = null;
            }
          }

          if (t.worker !== null) {
            occupied[t.worker] = true;
          }
        }

        // 2. Dispatch ready tasks onto any free OS thread
        // Prioritize resumed coroutines (queue2) then fresh ones (queue1)
        for (let w = 0; w < 2; w += 1) {
          if (occupied[w]) continue;
          const candidate =
            next.find((t) => t.state === 'queue2') || next.find((t) => t.state === 'queue1');
          if (!candidate) break;
          candidate.worker = w;
          candidate.progress = 0;
          if (candidate.state === 'queue1') {
            candidate.state = 'cpu1';
            candidate.firstWorker = w;
          } else {
            candidate.state = 'cpu2';
            candidate.secondWorker = w;
          }
          occupied[w] = true;
        }

        return next;
      });

      setElapsedMs((ms) => ms + dt);
      rafId = requestAnimationFrame(stepSimulation);
    };

    rafId = requestAnimationFrame(stepSimulation);
    return () => cancelAnimationFrame(rafId);
  }, [running]);

  const allDone = tasks.every((t) => t.state === 'done');
  useEffect(() => {
    if (allDone && running) {
      setRunning(false);
    }
  }, [allDone, running]);

  const addCoroutine = () => {
    if (tasks.length >= 8) return;
    const idx = tasks.length;
    setTasks((prev) => [
      ...prev,
      {
        id: idx + 1,
        name: `C${idx + 1}`,
        color: PILL_COLORS[idx % PILL_COLORS.length],
        state: 'queue1',
        worker: null,
        firstWorker: null,
        secondWorker: null,
        progress: 0,
        cpu1Ms: 520 + (idx % 3) * 140,
        ioMs: 1450 + (idx % 2) * 350,
        cpu2Ms: 480 + ((idx + 1) % 3) * 120,
      },
    ]);
    setRunning(true);
  };

  // Compute coordinates for every coroutine pill inside SVG (viewBox 660 x 308)
  const queueList = tasks.filter((t) => t.state === 'queue1' || t.state === 'queue2');
  const ioList = tasks.filter((t) => t.state === 'io');
  const doneList = tasks.filter((t) => t.state === 'done');

  const getPillPosition = (t) => {
    if (t.state === 'queue1' || t.state === 'queue2') {
      const idx = queueList.findIndex((q) => q.id === t.id);
      return { x: 26, y: 60 + idx * 29 };
    }
    if (t.worker === 0) {
      return { x: 236, y: 84 };
    }
    if (t.worker === 1) {
      return { x: 236, y: 174 };
    }
    if (t.state === 'io') {
      const idx = ioList.findIndex((s) => s.id === t.id);
      return { x: 510, y: 60 + idx * 29 };
    }
    // done tray at bottom center
    const idx = doneList.findIndex((d) => d.id === t.id);
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    return { x: 196 + col * 68, y: 262 + row * 28 };
  };

  const activeThreads = tasks.filter((t) => t.worker !== null).length;
  const blockedThreads = tasks.filter((t) => t.state === 'blocked_io').length;
  const suspendedCount = ioList.length;
  const doneCount = doneList.length;
  const hoppedCount = tasks.filter(
    (t) => t.firstWorker !== null && t.secondWorker !== null && t.firstWorker !== t.secondWorker,
  ).length;

  const workerTask = (w) => tasks.find((t) => t.worker === w) || null;

  return (
    <>
      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          <div className={styles.modePills} role="group" aria-label="Chế độ mô phỏng Thread Pool">
            <button
              type="button"
              className={`${styles.modeBtn} ${mode === 'coroutine' ? styles.modeBtnCoroutine : ''}`}
              onClick={() => resetSim('coroutine', tasks.length)}
            >
              Coroutine (Non-blocking)
            </button>
            <button
              type="button"
              className={`${styles.modeBtn} ${mode === 'blocking' ? styles.modeBtnBlocking : ''}`}
              onClick={() => resetSim('blocking', tasks.length)}
            >
              Thread Pool (Blocking)
            </button>
          </div>

          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={() => {
              if (allDone) {
                resetSim(mode, tasks.length);
              } else {
                setRunning((r) => !r);
              }
            }}
          >
            {allDone ? 'Chạy lại' : running ? 'Tạm dừng' : 'Tiếp tục'}
          </button>
          <button
            type="button"
            className={styles.btn}
            disabled={tasks.length >= 8}
            onClick={addCoroutine}
          >
            + Thêm Coroutine ({tasks.length}/8)
          </button>
          <button type="button" className={styles.btn} onClick={() => resetSim(mode, 6)}>
            Đặt lại
          </button>
        </div>

        <div className={styles.speedGroup} aria-label="Tốc độ mô phỏng">
          {[0.5, 1, 1.5].map((sp) => (
            <button
              key={sp}
              type="button"
              className={`${styles.speedBtn} ${speed === sp ? styles.speedBtnActive : ''}`}
              onClick={() => setSpeed(sp)}
            >
              {sp}x
            </button>
          ))}
        </div>
      </div>

      <div className={`${styles.narration} ${blockedThreads > 0 ? styles.narrationDanger : ''}`}>
        <div>
          {mode === 'coroutine' ? (
            allDone ? (
              <>
                <strong>Hoàn tất {tasks.length} Coroutine chỉ với 2 OS Thread trong {(elapsedMs / 1000).toFixed(1)}s!</strong>{' '}
                Có {hoppedCount} coroutine đã tự nhảy sang OS Thread khác khi resume (<code>W1→W2</code> hoặc <code>W2→W1</code>).
              </>
            ) : (
              <>
                <strong>Cơ chế Multiplexing:</strong> Ngay khi 1 coroutine gặp I/O, nó rời OS Thread sang{' '}
                <strong>Suspended Heap</strong> (tốn 0 Thread) để <code>Worker-1 / Worker-2</code> chạy ngay coroutine tiếp theo!
              </>
            )
          ) : allDone ? (
            <>
              <strong>Blocking tốn tới {(elapsedMs / 1000).toFixed(1)}s cho {tasks.length} tác vụ!</strong>{' '}
              Chuyển sang <strong>Coroutine (Non-blocking)</strong> để thấy tốc độ nhanh gấp đôi chỉ với đúng 2 OS Thread.
            </>
          ) : (
            <>
              <strong>Thread Pool Blocking bị tắc:</strong> Khi chờ I/O, tác vụ khóa cứng <code>Worker-1 / Worker-2</code> màu đỏ,
              khiến các tác vụ còn lại phải xếp hàng chờ dù CPU đang rảnh!
            </>
          )}
        </div>
        <span className={styles.stepCounter}>{(elapsedMs / 1000).toFixed(1)}s</span>
      </div>

      <div className={styles.metricsStrip}>
        <div className={styles.metricCard}>
          <span className={styles.metricLabel}>OS Thread đang dùng</span>
          <span className={`${styles.metricValue} ${blockedThreads > 0 ? styles.metricDanger : ''}`}>
            {activeThreads} / 2 {blockedThreads > 0 ? `(${blockedThreads} bị khóa!)` : ''}
          </span>
        </div>
        <div className={styles.metricCard}>
          <span className={styles.metricLabel}>Suspend trên Heap</span>
          <span className={`${styles.metricValue} ${suspendedCount > 0 ? styles.metricGood : ''}`}>
            {suspendedCount} (0 Thread)
          </span>
        </div>
        <div className={styles.metricCard}>
          <span className={styles.metricLabel}>Đổi Thread khi Resume</span>
          <span className={styles.metricValue}>{hoppedCount} lần</span>
        </div>
        <div className={styles.metricCard}>
          <span className={styles.metricLabel}>Đã hoàn thành</span>
          <span className={`${styles.metricValue} ${allDone ? styles.metricGood : ''}`}>
            {doneCount} / {tasks.length}
          </span>
        </div>
      </div>

      <div className={styles.svgStageCard}>
        <svg
          className={styles.stageSvg}
          viewBox="0 0 660 336"
          role="img"
          aria-label="Mô phỏng nhiều Coroutine chạy ghép trên 2 OS Thread"
        >
          {/* Flow arrows */}
          <path
            d="M 162 104 L 184 104 M 162 194 L 184 194"
            className={running ? styles.svgPathActive : styles.svgPath}
          />
          <path
            d="M 476 104 L 498 104 M 476 194 L 498 194"
            className={mode === 'coroutine' && running ? styles.svgPathAmber : styles.svgPath}
          />

          {/* Zone 1: Ready Queue */}
          <rect x="14" y="16" width="148" height="306" rx="12" className={styles.svgZone} />
          <text x="26" y="34" className={styles.svgTitle}>
            Ready Queue
          </text>
          <text x="26" y="48" className={styles.svgSub}>
            {queueList.length} tác vụ đang chờ
          </text>

          {/* Zone 2: OS Thread Pool (2 Threads) */}
          <rect x="184" y="16" width="292" height="212" rx="12" className={styles.svgZone} />
          <text x="198" y="36" className={styles.svgTitle}>
            OS Thread Pool (Chỉ 2 Thread)
          </text>

          {[0, 1].map((w) => {
            const wt = workerTask(w);
            const yTop = w === 0 ? 50 : 140;
            const isBlocked = wt?.state === 'blocked_io';
            return (
              <g key={w}>
                <rect
                  x="198"
                  y={yTop}
                  width="264"
                  height="76"
                  rx="10"
                  className={`${styles.svgSubSlot} ${
                    isBlocked
                      ? styles.svgZoneBlocked
                      : wt
                        ? styles.svgZoneActiveGreen
                        : ''
                  }`}
                />
                <text x="210" y={yTop + 20} className={styles.svgTitle}>
                  Worker-{w + 1}
                </text>
                <text
                  x="450"
                  y={yTop + 20}
                  textAnchor="end"
                  fontSize="10"
                  fontWeight="700"
                  fill={isBlocked ? '#ef4444' : wt ? '#22c55e' : '#94a3b8'}
                >
                  {isBlocked
                    ? 'BLOCKED I/O!'
                    : wt
                      ? wt.state === 'cpu1'
                        ? 'Đang chạy CPU (lượt 1)'
                        : 'Resume CPU (lượt 2)'
                      : 'Rảnh (IDLE)'}
                </text>
              </g>
            );
          })}

          {/* Done Tray */}
          <rect x="184" y="236" width="292" height="86" rx="10" className={styles.svgZone} />
          <text x="196" y="252" fontSize="9.5" fontWeight="700" className={styles.svgSub}>
            Hoàn thành ({doneCount}/{tasks.length})
          </text>

          {/* Zone 3: JVM Heap (Suspended I/O) */}
          <rect
            x="498"
            y="16"
            width="148"
            height="306"
            rx="12"
            className={`${styles.svgZone} ${suspendedCount > 0 ? styles.svgZoneActiveAmber : ''}`}
          />
          <text x="510" y="34" className={styles.svgTitle}>
            Suspended Heap
          </text>
          <text x="510" y="48" className={styles.svgSub}>
            {suspendedCount} chờ I/O · 0 Thread
          </text>
          {mode === 'blocking' && (
            <text x="572" y="158" textAnchor="middle" className={styles.svgSub}>
              Không dùng khi Blocking
            </text>
          )}

          {/* Animated Coroutine Pills */}
          {tasks.map((t) => {
            const pos = getPillPosition(t);
            const isWorker = t.worker !== null;
            const isDone = t.state === 'done';
            const isBlocked = t.state === 'blocked_io';
            const isIo = t.state === 'io';
            const width = isWorker ? 186 : isDone ? 64 : 124;
            const height = isWorker ? 34 : isDone ? 22 : 24;
            const hopped =
              t.firstWorker !== null &&
              t.secondWorker !== null &&
              t.firstWorker !== t.secondWorker;

            return (
              <g
                key={t.id}
                className={styles.pillMover}
                style={{ transform: `translate(${pos.x}px, ${pos.y}px)` }}
              >
                <rect
                  x="0"
                  y="0"
                  width={width}
                  height={height}
                  rx={height / 2}
                  fill={isBlocked ? '#ef4444' : t.color}
                  opacity={isDone ? 0.9 : 1}
                />
                {/* Progress bar overlay when running CPU or IO */}
                {(isWorker || isIo) && (
                  <rect
                    x="3"
                    y={height - 5}
                    width={Math.max(4, ((width - 6) * Math.min(100, t.progress)) / 100)}
                    height="3"
                    rx="1.5"
                    fill="rgba(11, 22, 16, 0.55)"
                  />
                )}
                <text
                  x={isDone ? width / 2 : 11}
                  y={height / 2 + 3.5}
                  textAnchor={isDone ? 'middle' : 'start'}
                  fontSize={isDone ? '9.5' : '10.5'}
                  fontWeight="800"
                  fill={isBlocked ? '#ffffff' : '#0b1610'}
                >
                  {isDone
                    ? hopped
                      ? `${t.name} ✓`
                      : `${t.name} ✓`
                    : isBlocked
                      ? `${t.name} · BLOCKED I/O`
                      : isIo
                        ? `${t.name} · I/O ${Math.round(t.progress)}%`
                        : isWorker
                          ? `${t.name} · ${t.state === 'cpu1' ? 'CPU 1' : hopped ? `Resume W${t.firstWorker + 1}→W${t.secondWorker + 1}` : 'Resume CPU 2'}`
                          : t.state === 'queue2'
                            ? `${t.name} · Sẵn sàng`
                            : `${t.name} · Chờ`}
                </text>
              </g>
            );
          })}
        </svg>

        <div className={styles.legendRow}>
          <span className={styles.legendItem}>
            <span className={styles.legendDot} style={{ background: '#4ade80' }} />
            Chạy CPU trên OS Thread
          </span>
          <span className={styles.legendItem}>
            <span className={styles.legendDot} style={{ background: '#f59e0b' }} />
            Suspend trên Heap (nhả Thread khi chờ I/O)
          </span>
          <span className={styles.legendItem}>
            <span className={styles.legendDot} style={{ background: '#ef4444' }} />
            Blocking (khóa cứng OS Thread)
          </span>
        </div>
      </div>
    </>
  );
}

/* ══════════════════════════════════════════════════════════════════
   EXPORTED COMBINED MECHANISM DEMO
   ══════════════════════════════════════════════════════════════════ */

export function CoroutinesMechanismDemo() {
  const [view, setView] = useState('lifecycle');

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>Hoạt ảnh cơ chế hoạt động · Mục 1</span>
          <span className={styles.title}>
            Bên trong Kotlin Coroutines: Suspend/Resume &amp; Multiplexing
          </span>
        </div>
        <div className={styles.tabs} role="tablist" aria-label="Chọn hoạt ảnh cơ chế Coroutines">
          <button
            type="button"
            role="tab"
            aria-selected={view === 'lifecycle'}
            className={`${styles.tabBtn} ${view === 'lifecycle' ? styles.tabBtnActive : ''}`}
            onClick={() => setView('lifecycle')}
          >
            1. Vòng đời Suspend &amp; Resume
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'multiplexing'}
            className={`${styles.tabBtn} ${view === 'multiplexing' ? styles.tabBtnActive : ''}`}
            onClick={() => setView('multiplexing')}
          >
            2. Nhiều Coroutine trên 2 Thread
          </button>
        </div>
      </div>

      {view === 'lifecycle' ? <LifecycleVisualizer /> : <MultiplexingVisualizer />}
    </div>
  );
}

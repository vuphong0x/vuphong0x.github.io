import React, { useEffect, useRef, useState } from 'react';
import styles from './lightweightThreadDemo.module.css';

const SCALES = [
  {
    id: 'small',
    label: '6 tác vụ',
    taskCount: 6,
    osRamLabel: '~6 MB',
    osRamPct: 16,
    osDanger: false,
    coroHeapLabel: '~1.2 KB',
    coroRamPct: 4,
    switchMultiplier: 1,
    overflowOs: '+ 2 OS Thread khác (mỗi thread thêm ~1 MB stack)',
    overflowCoro: '6 object gọn nhẹ chia sẻ luân phiên 2 OS Thread',
    summary:
      'Với 6 tác vụ chờ I/O / delay(): 6 OS Thread chiếm ~6 MB stack và đều bị khóa cứng khi chờ. 6 Coroutine chỉ cần 2 OS Thread và trả thread ngay khi tạm ngưng.',
  },
  {
    id: 'medium',
    label: '1.000 tác vụ',
    taskCount: 1000,
    osRamLabel: '~1 GB',
    osRamPct: 68,
    osDanger: true,
    coroHeapLabel: '~200 KB',
    coroRamPct: 7,
    switchMultiplier: 6,
    overflowOs: '+ 996 OS Thread khác tranh CPU · ngốn ~1 GB stack',
    overflowCoro: '+ 994 coroutine khác trên JVM Heap (~200 KB) · 0 block',
    summary:
      'Ở mức 1.000 tác vụ: 1.000 OS Thread ngốn ~1 GB stack và làm hệ điều hành tốn CPU chuyển ngữ cảnh liên tục. 1.000 Coroutine vẫn chỉ ~200 KB trên Heap chia sẻ cùng 2 OS Thread.',
  },
  {
    id: 'large',
    label: '10.000 tác vụ',
    taskCount: 10000,
    osRamLabel: '~10 GB (OOM!)',
    osRamPct: 100,
    osDanger: true,
    coroHeapLabel: '~2 MB',
    coroRamPct: 12,
    switchMultiplier: 18,
    overflowOs: '+ 9.996 OS Thread khác -> Quá tải Context Switch & OOM!',
    overflowCoro: '+ 9.994 coroutine khác trên JVM Heap (~2 MB) · chạy êm',
    summary:
      'Ở mức 10.000 tác vụ: tạo 10.000 OS Thread đòi ~10 GB stack và rất dễ OutOfMemoryError. Trong khi 10.000 Coroutine chỉ tốn ~2 MB Heap và vẫn luân phiên mượt trên đúng 2 OS Thread!',
  },
];

const CORO_COLORS = ['#4ade80', '#38bdf8', '#c084fc', '#fbbf24', '#fb7185', '#2dd4bf'];

function createInitialCoroutines() {
  return Array.from({ length: 6 }, (_, idx) => ({
    id: idx + 1,
    name: `C${idx + 1}`,
    color: CORO_COLORS[idx],
    // 'ready' | 'run1' | 'suspended' | 'ready2' | 'run2'
    state: idx < 2 ? 'run1' : idx < 4 ? 'suspended' : 'ready',
    worker: idx < 2 ? idx : null,
    progress: idx < 2 ? idx * 35 : idx < 4 ? (idx - 2) * 45 : 0,
    run1Ms: 680 + (idx % 3) * 120,
    waitMs: 1700 + (idx % 2) * 350,
    run2Ms: 560 + ((idx + 1) % 3) * 110,
  }));
}

// 4 representative OS threads running continuously with staggered phase offsets
const OS_CYCLE_MS = 3400;
const OS_OFFSETS = [0, 820, 1650, 2480];

function getOsThreadPhase(clockMs, idx) {
  const t = (clockMs + OS_OFFSETS[idx]) % OS_CYCLE_MS;
  const ratio = t / OS_CYCLE_MS;
  if (ratio < 0.2) {
    return {
      kind: 'running',
      pct: (ratio / 0.2) * 100,
      label: 'Chạy CPU',
    };
  }
  if (ratio < 0.85) {
    return {
      kind: 'blocked',
      pct: ((ratio - 0.2) / 0.65) * 100,
      label: 'BLOCKED · chờ I/O / delay()',
    };
  }
  return {
    kind: 'switch',
    pct: ((ratio - 0.85) / 0.15) * 100,
    label: 'OS Context Switch...',
  };
}

export function LightweightThreadDemo() {
  const [scaleId, setScaleId] = useState('small');
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [clockMs, setClockMs] = useState(250);
  const [sim, setSim] = useState(() => ({
    items: createInitialCoroutines(),
    completed: 0,
  }));

  const speedRef = useRef(speed);
  speedRef.current = speed;

  const scale = SCALES.find((s) => s.id === scaleId) || SCALES[0];

  // Auto-start gently unless reduced motion is preferred
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!reduced) {
      setPlaying(true);
    }
    return undefined;
  }, []);

  useEffect(() => {
    if (!playing) return undefined;
    let rafId;
    let lastTs = performance.now();

    const tick = (now) => {
      const rawDt = Math.min(50, now - lastTs);
      lastTs = now;
      const dt = rawDt * speedRef.current;

      setClockMs((prev) => prev + dt);

      setSim((prev) => {
        let newlyCompleted = 0;
        const next = prev.items.map((c) => ({ ...c }));
        const occupied = [false, false];

        for (const c of next) {
          if (c.state === 'run1') {
            c.progress += (dt / c.run1Ms) * 100;
            if (c.progress >= 100) {
              c.progress = 0;
              c.state = 'suspended';
              c.worker = null;
            }
          } else if (c.state === 'suspended') {
            c.progress += (dt / c.waitMs) * 100;
            if (c.progress >= 100) {
              c.progress = 0;
              c.state = 'ready2';
            }
          } else if (c.state === 'run2') {
            c.progress += (dt / c.run2Ms) * 100;
            if (c.progress >= 100) {
              c.progress = 0;
              c.state = 'ready';
              c.worker = null;
              newlyCompleted += 1;
            }
          }

          if (c.worker !== null) {
            occupied[c.worker] = true;
          }
        }

        // Dispatcher assigns ready coroutines onto any free OS thread in the 2-thread pool
        for (let w = 0; w < 2; w += 1) {
          if (occupied[w]) continue;
          const candidate =
            next.find((c) => c.state === 'ready2') || next.find((c) => c.state === 'ready');
          if (!candidate) break;
          candidate.worker = w;
          candidate.progress = 0;
          candidate.state = candidate.state === 'ready2' ? 'run2' : 'run1';
          occupied[w] = true;
        }

        return {
          items: next,
          completed: prev.completed + newlyCompleted,
        };
      });

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing]);

  const handleReset = () => {
    setClockMs(250);
    setSim({ items: createInitialCoroutines(), completed: 0 });
    setPlaying(true);
  };

  const coros = sim.items;
  const completedCoros = sim.completed;

  // Compute OS Thread panel state
  const osThreads = OS_OFFSETS.map((_, idx) => getOsThreadPhase(clockMs, idx));
  const activeOsIdx = osThreads.findIndex((t) => t.kind === 'running');
  const switchingOsIdx = osThreads.findIndex((t) => t.kind === 'switch');
  const osSwitchCount = Math.floor((clockMs / 460) * scale.switchMultiplier);

  // Compute Coroutine panel coordinates
  const readyList = coros.filter((c) => c.state === 'ready' || c.state === 'ready2');
  const suspendedList = coros.filter((c) => c.state === 'suspended');
  const workerCoro = (w) => coros.find((c) => c.worker === w) || null;

  const getCoroPlacement = (c) => {
    if (c.worker === 0) {
      return { x: 25, y: 56, w: 124, h: 22, inThread: true };
    }
    if (c.worker === 1) {
      return { x: 171, y: 56, w: 124, h: 22, inThread: true };
    }
    if (c.state === 'suspended') {
      const idx = suspendedList.findIndex((s) => s.id === c.id);
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      return { x: 168 + col * 68, y: 174 + row * 24, w: 64, h: 20, inThread: false };
    }
    const idx = readyList.findIndex((r) => r.id === c.id);
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    return { x: 20 + col * 68, y: 174 + row * 24, w: 64, h: 20, inThread: false };
  };

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>Hoạt ảnh minh họa · Mục 1a</span>
          <span className={styles.title}>
            OS Thread (Blocking) vs Kotlin Coroutine (Lightweight)
          </span>
        </div>

        <div className={styles.scaleTabs} role="tablist" aria-label="Chọn quy mô tác vụ">
          {SCALES.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={scaleId === s.id}
              className={`${styles.scaleBtn} ${scaleId === s.id ? styles.scaleBtnActive : ''}`}
              onClick={() => setScaleId(s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={() => setPlaying((p) => !p)}
          >
            {playing ? 'Tạm dừng' : 'Chạy hoạt ảnh'}
          </button>
          <button type="button" className={styles.btn} onClick={handleReset}>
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

      <div className={`${styles.narration} ${scale.osDanger ? styles.narrationDanger : ''}`}>
        {scale.summary}
      </div>

      <div className={styles.compareGrid}>
        {/* ═══ LEFT: OS THREADS (BLOCKING) ═══ */}
        <div className={`${styles.sideCard} ${scale.osDanger ? styles.sideCardDanger : ''}`}>
          <div className={styles.sideHead}>
            <span className={styles.sideTitle}>OS Thread (1 tác vụ = 1 Thread)</span>
            <span className={`${styles.badge} ${scale.osDanger ? styles.badgeRed : styles.badgeAmber}`}>
              {scale.taskCount.toLocaleString('vi-VN')} Thread
            </span>
          </div>

          <svg
            className={styles.stageSvg}
            viewBox="0 0 320 274"
            role="img"
            aria-label="Hoạt ảnh OS Thread chiếm 1MB stack riêng, tốn context switch và bị block khi chờ I/O"
          >
            {/* OS Kernel Scheduler / CPU Core */}
            <rect
              x="10"
              y="10"
              width="300"
              height="38"
              rx="9"
              className={`${styles.svgBox} ${
                switchingOsIdx !== -1 || scale.osDanger ? styles.svgBoxAmber : ''
              }`}
            />
            <text x="20" y="26" className={styles.svgTitle}>
              OS Kernel Scheduler (Context Switching)
            </text>
            <text
              x="20"
              y="40"
              fontSize="9.2"
              fontWeight="700"
              fill={switchingOsIdx !== -1 || scale.osDanger ? '#f59e0b' : '#94a3b8'}
            >
              {switchingOsIdx !== -1
                ? `Đang chuyển ngữ cảnh sang Thread #${switchingOsIdx + 1} (lưu/khôi phục thanh ghi)`
                : activeOsIdx !== -1
                  ? `CPU đang cấp lát cắt cho Thread #${activeOsIdx + 1}`
                  : 'Các thread đều đang BLOCKED chờ I/O — CPU chờ phí'}
            </text>

            {/* 4 Representative OS Thread Rows */}
            {osThreads.map((th, idx) => {
              const y = 58 + idx * 42;
              const isRun = th.kind === 'running';
              const isBlocked = th.kind === 'blocked';
              const isSwitch = th.kind === 'switch';

              return (
                <g key={idx}>
                  <rect
                    x="10"
                    y={y}
                    width="300"
                    height="36"
                    rx="8"
                    className={`${styles.svgBox} ${
                      isBlocked
                        ? styles.svgBoxRed
                        : isSwitch
                          ? styles.svgBoxAmber
                          : isRun
                            ? styles.svgBoxGreen
                            : ''
                    }`}
                  />

                  {/* Dedicated 1MB Stack pill */}
                  <rect
                    x="16"
                    y={y + 6}
                    width="72"
                    height="24"
                    rx="5"
                    fill={
                      isBlocked || scale.osDanger
                        ? 'rgba(239, 68, 68, 0.16)'
                        : 'rgba(148, 163, 184, 0.16)'
                    }
                    stroke={isBlocked || scale.osDanger ? '#ef4444' : 'rgba(148,163,184,0.45)'}
                    strokeWidth="1"
                  />
                  <text
                    x="52"
                    y={y + 16}
                    textAnchor="middle"
                    fontSize="8.8"
                    fontWeight="700"
                    fill={isBlocked || scale.osDanger ? '#ef4444' : 'var(--ifm-font-color-base)'}
                  >
                    Thread #{idx + 1}
                  </text>
                  <text
                    x="52"
                    y={y + 26}
                    textAnchor="middle"
                    fontSize="8"
                    fontWeight="600"
                    fill={isBlocked || scale.osDanger ? '#ef4444' : 'var(--ak-text-muted)'}
                  >
                    Stack ~1 MB
                  </text>

                  {/* Execution Bar */}
                  <rect x="94" y={y + 6} width="208" height="24" rx="5" className={styles.svgSlot} />
                  <rect
                    x="95"
                    y={y + 7}
                    width={Math.max(8, (206 * Math.min(100, th.pct)) / 100)}
                    height="22"
                    rx="4"
                    fill={
                      isBlocked
                        ? 'rgba(239, 68, 68, 0.22)'
                        : isSwitch
                          ? 'rgba(245, 158, 11, 0.24)'
                          : 'rgba(34, 197, 94, 0.22)'
                    }
                  />
                  <text
                    x="103"
                    y={y + 21.5}
                    fontSize="9.3"
                    fontWeight="700"
                    fill={isBlocked ? '#ef4444' : isSwitch ? '#f59e0b' : 'var(--ifm-color-primary)'}
                  >
                    {th.label}
                  </text>
                </g>
              );
            })}

            {/* Overflow indicator */}
            <rect
              x="10"
              y="228"
              width="300"
              height="36"
              rx="8"
              className={`${styles.svgBox} ${scale.osDanger ? styles.svgBoxRed : ''}`}
            />
            <text
              x="160"
              y="250"
              textAnchor="middle"
              fontSize="9.6"
              fontWeight="700"
              fill={scale.osDanger ? '#ef4444' : 'var(--ak-text-muted)'}
            >
              {scale.overflowOs}
            </text>
          </svg>

          <div className={styles.sideMetrics}>
            <div className={styles.meterRow}>
              <div className={styles.meterHead}>
                <span>Bộ nhớ Stack ước tính</span>
                <strong className={scale.osDanger ? styles.meterDanger : ''}>
                  {scale.osRamLabel}
                </strong>
              </div>
              <div className={styles.meterTrack}>
                <div
                  className={`${styles.meterFill} ${styles.meterFillRed}`}
                  style={{ width: `${scale.osRamPct}%` }}
                />
              </div>
            </div>
            <div className={styles.statPair}>
              <span>OS Context Switch (nặng)</span>
              <strong className={scale.osDanger ? styles.meterDanger : ''}>
                {osSwitchCount.toLocaleString('vi-VN')} lượt
              </strong>
            </div>
          </div>
        </div>

        {/* ═══ RIGHT: KOTLIN COROUTINES (LIGHTWEIGHT) ═══ */}
        <div className={`${styles.sideCard} ${styles.sideCardGood}`}>
          <div className={styles.sideHead}>
            <span className={styles.sideTitle}>Kotlin Coroutines (Dùng chung Pool)</span>
            <span className={`${styles.badge} ${styles.badgeGreen}`}>Chỉ 2 OS Thread</span>
          </div>

          <svg
            className={styles.stageSvg}
            viewBox="0 0 320 274"
            role="img"
            aria-label="Hoạt ảnh nhiều Coroutine gọn nhẹ trên JVM Heap chia sẻ 2 OS Thread qua Dispatcher và suspend khi chờ I/O"
          >
            {/* Top Zone: OS Thread Pool (2 Threads) */}
            <rect x="10" y="10" width="300" height="86" rx="10" className={styles.svgBox} />
            <text x="20" y="26" className={styles.svgTitle}>
              OS Thread Pool (Cố định 2 Thread)
            </text>

            {[0, 1].map((w) => {
              const active = workerCoro(w);
              const bx = w === 0 ? 18 : 164;
              return (
                <g key={w}>
                  <rect
                    x={bx}
                    y="34"
                    width="138"
                    height="52"
                    rx="8"
                    className={`${styles.svgSlot} ${active ? styles.svgBoxGreen : ''}`}
                  />
                  <text x={bx + 9} y="48" className={styles.svgTitle}>
                    Thread-{w + 1}
                  </text>
                  <text
                    x={bx + 129}
                    y="48"
                    textAnchor="end"
                    fontSize="8.6"
                    fontWeight="700"
                    fill={active ? '#22c55e' : '#94a3b8'}
                  >
                    {active ? 'Đang chạy' : 'Rảnh'}
                  </text>
                </g>
              );
            })}

            {/* Connectors + Dispatcher Pill */}
            <path
              d="M 87 96 L 87 136"
              className={playing ? styles.svgPathGreen : styles.svgPath}
            />
            <path
              d="M 233 96 L 233 136"
              className={playing ? styles.svgPathAmber : styles.svgPath}
            />
            <rect
              x="102"
              y="104"
              width="116"
              height="24"
              rx="12"
              className={`${styles.svgBox} ${styles.svgBoxGreen}`}
            />
            <text x="160" y="119.5" textAnchor="middle" className={styles.svgMono}>
              Dispatcher
            </text>

            {/* Bottom Zone: JVM Heap (Coroutine Objects) */}
            <rect x="10" y="136" width="300" height="128" rx="10" className={styles.svgBox} />
            <text x="20" y="152" className={styles.svgTitle}>
              JVM Heap · Coroutine Objects (~vài trăm byte)
            </text>

            {/* Ready vs Suspended columns */}
            <text x="20" y="167" className={styles.svgSub}>
              Sẵn sàng (Ready)
            </text>
            <line
              x1="160"
              y1="158"
              x2="160"
              y2="244"
              stroke="var(--ak-card-border)"
              strokeDasharray="3 3"
            />
            <text x="168" y="167" fontSize="9.5" fontWeight="700" fill="#d97706">
              Suspend (delay / I/O)
            </text>

            {/* Bottom Heap scale note */}
            <text
              x="160"
              y="256"
              textAnchor="middle"
              fontSize="9.2"
              fontWeight="700"
              fill="var(--ifm-color-primary)"
            >
              {scale.overflowCoro}
            </text>

            {/* Animated Coroutine Pills */}
            {coros.map((c) => {
              const pos = getCoroPlacement(c);
              const isSuspended = c.state === 'suspended';
              const isRunning = pos.inThread;
              const pillLabel = isRunning
                ? `${c.name} · ${c.state === 'run1' ? 'Chạy CPU' : 'Resume'}`
                : isSuspended
                  ? `${c.name} · I/O`
                  : c.state === 'ready2'
                    ? `${c.name} · xong`
                    : `${c.name} · chờ`;

              return (
                <g
                  key={c.id}
                  className={styles.pillMover}
                  style={{ transform: `translate(${pos.x}px, ${pos.y}px)` }}
                >
                  <rect
                    x="0"
                    y="0"
                    width={pos.w}
                    height={pos.h}
                    rx={pos.h / 2}
                    fill={isSuspended ? '#f59e0b' : c.color}
                  />
                  {(isRunning || isSuspended) && (
                    <rect
                      x="4"
                      y={pos.h - 4}
                      width={Math.max(4, ((pos.w - 8) * Math.min(100, c.progress)) / 100)}
                      height="2.5"
                      rx="1.25"
                      fill="rgba(11, 22, 16, 0.5)"
                    />
                  )}
                  <text
                    x={pos.w / 2}
                    y={pos.h / 2 + 3}
                    textAnchor="middle"
                    fontSize={isRunning ? '9.8' : '9'}
                    fontWeight="800"
                    fill="#0b1610"
                  >
                    {pillLabel}
                  </text>
                </g>
              );
            })}
          </svg>

          <div className={styles.sideMetrics}>
            <div className={styles.meterRow}>
              <div className={styles.meterHead}>
                <span>JVM Heap cho Coroutine (+ 2 Thread pool)</span>
                <strong className={styles.meterGood}>{scale.coroHeapLabel}</strong>
              </div>
              <div className={styles.meterTrack}>
                <div
                  className={`${styles.meterFill} ${styles.meterFillGreen}`}
                  style={{ width: `${scale.coroRamPct}%` }}
                />
              </div>
            </div>
            <div className={styles.statPair}>
              <span>OS Thread bị block · Lượt hoàn thành</span>
              <strong className={styles.meterGood}>0 block · {completedCoros} lượt</strong>
            </div>
          </div>
        </div>
      </div>

      <div className={styles.takeaways}>
        <div className={styles.takeawayItem}>
          <span className={styles.takeawayLabel}>Bộ nhớ</span>
          <span className={styles.takeawayText}>
            OS Thread tốn <strong>~1 MB stack/thread</strong>; Coroutine chỉ là object nhỏ trên{' '}
            <strong>JVM Heap</strong>.
          </span>
        </div>
        <div className={styles.takeawayItem}>
          <span className={styles.takeawayLabel}>Điều phối</span>
          <span className={styles.takeawayText}>
            Thay vì <strong>OS Context Switch</strong> nặng, <strong>Dispatcher</strong> luân phiên
            nhiều coroutine trên ít thread.
          </span>
        </div>
        <div className={styles.takeawayItem}>
          <span className={styles.takeawayLabel}>Khi chờ I/O / delay()</span>
          <span className={styles.takeawayText}>
            Không <strong>block</strong> thread: coroutine <strong>suspend</strong> ra Heap và nhường
            thread ngay cho coroutine khác.
          </span>
        </div>
      </div>
    </div>
  );
}

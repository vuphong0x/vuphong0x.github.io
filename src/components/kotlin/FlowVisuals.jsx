import React, { useEffect, useRef, useState } from 'react';
import styles from '../android-core/activityFragmentVisuals.module.css';

/* ══════════════════════════════════════════════════════════════════
   1. FLOW OPERATORS & BACKPRESSURE ANIMATED TIMELINE
   ══════════════════════════════════════════════════════════════════ */

const BACKPRESSURE_MODES = {
  sequential: {
    id: 'sequential',
    label: 'Mặc định (Tuần tự)',
    totalMs: 4200,
    caption:
      'Không có buffer: Producer phải ĐỨNG CHỜ Collector xử lý xong từng phần tử rồi mới phát tiếp -> Tổng thời gian dài nhất (~4.2s), không mất phần tử nào.',
    received: [1, 2, 3, 4, 5],
    dropped: [],
    cancelled: [],
    // Each item: { id, emitAt, startAt, endAt, state: 'done' | 'dropped' | 'cancelled' }
    items: [
      { id: 1, emitAt: 200, startAt: 200, endAt: 850, status: 'done' },
      { id: 2, emitAt: 1050, startAt: 1050, endAt: 1700, status: 'done' },
      { id: 3, emitAt: 1900, startAt: 1900, endAt: 2550, status: 'done' },
      { id: 4, emitAt: 2750, startAt: 2750, endAt: 3400, status: 'done' },
      { id: 5, emitAt: 3600, startAt: 3600, endAt: 4200, status: 'done' },
    ],
  },
  buffer: {
    id: 'buffer',
    label: 'buffer()',
    totalMs: 3500,
    caption:
      'buffer(): Producer chạy tách coroutine, phát nhanh 1→5 vào hàng đợi Buffer trong khi Collector xử lý song song -> Nhanh hơn đáng kể (~3.5s) và giữ đủ 5 phần tử.',
    received: [1, 2, 3, 4, 5],
    dropped: [],
    cancelled: [],
    items: [
      { id: 1, emitAt: 200, startAt: 220, endAt: 860, status: 'done' },
      { id: 2, emitAt: 450, startAt: 860, endAt: 1500, status: 'done' },
      { id: 3, emitAt: 700, startAt: 1500, endAt: 2140, status: 'done' },
      { id: 4, emitAt: 950, startAt: 2140, endAt: 2780, status: 'done' },
      { id: 5, emitAt: 1200, startAt: 2780, endAt: 3420, status: 'done' },
    ],
  },
  conflate: {
    id: 'conflate',
    label: 'conflate()',
    totalMs: 2200,
    caption:
      'conflate(): Trong lúc Collector đang bận xử lý #1, #2 bị ghi đè bởi #3 (bỏ qua #2), tương tự bỏ qua #4 để nhảy thẳng tới #5 -> Rất hợp hiển thị % progress, KHÔNG dùng cho lệnh giao dịch!',
    received: [1, 3, 5],
    dropped: [2, 4],
    cancelled: [],
    items: [
      { id: 1, emitAt: 200, startAt: 220, endAt: 860, status: 'done' },
      { id: 2, emitAt: 450, startAt: null, endAt: null, status: 'dropped' },
      { id: 3, emitAt: 700, startAt: 860, endAt: 1500, status: 'done' },
      { id: 4, emitAt: 950, startAt: null, endAt: null, status: 'dropped' },
      { id: 5, emitAt: 1200, startAt: 1500, endAt: 2140, status: 'done' },
    ],
  },
  collectLatest: {
    id: 'collectLatest',
    label: 'collectLatest()',
    totalMs: 1950,
    caption:
      'collectLatest(): Ngay khi giá trị mới tới, HỦY NGAY block đang xử lý giá trị cũ (#1..#4 đều bị cancel giữa chừng!) và chỉ chạy trọn vẹn #5 -> Chuẩn cho ô Search!',
    received: [5],
    dropped: [],
    cancelled: [1, 2, 3, 4],
    items: [
      { id: 1, emitAt: 200, startAt: 200, endAt: 450, status: 'cancelled' },
      { id: 2, emitAt: 450, startAt: 450, endAt: 700, status: 'cancelled' },
      { id: 3, emitAt: 700, startAt: 700, endAt: 950, status: 'cancelled' },
      { id: 4, emitAt: 950, startAt: 950, endAt: 1200, status: 'cancelled' },
      { id: 5, emitAt: 1200, startAt: 1200, endAt: 1850, status: 'done' },
    ],
  },
};

const FLATMAP_MODES = {
  concat: {
    id: 'concat',
    label: 'flatMapConcat (Tuần tự)',
    totalMs: 1900,
    caption:
      'flatMapConcat: Chạy từng Flow con nối đuôi nhau — xong ID 1 mới mở ID 2, xong ID 2 mới mở ID 3. Đảm bảo đúng thứ tự nhưng chậm nhất (~1800ms).',
    bars: [
      { id: 1, start: 100, end: 600, status: 'done' },
      { id: 2, start: 600, end: 1100, status: 'done' },
      { id: 3, start: 1100, end: 1600, status: 'done' },
    ],
  },
  merge: {
    id: 'merge',
    label: 'flatMapMerge (Song song)',
    totalMs: 950,
    caption:
      'flatMapMerge: Mở đồng thời cả 3 Flow con song song (tối đa concurrency = 16). Rất nhanh (~800ms) nhưng thứ tự kết quả không đảm bảo.',
    bars: [
      { id: 1, start: 100, end: 600, status: 'done' },
      { id: 2, start: 200, end: 700, status: 'done' },
      { id: 3, start: 300, end: 800, status: 'done' },
    ],
  },
  latest: {
    id: 'latest',
    label: 'flatMapLatest (Hủy cũ)',
    totalMs: 950,
    caption:
      'flatMapLatest: Khi ID 2 tới ở 200ms -> HỦY NGAY request ID 1; khi ID 3 tới ở 300ms -> HỦY NGAY ID 2; chỉ lấy kết quả của ID 3 (chuẩn cho Search + debounce).',
    bars: [
      { id: 1, start: 100, end: 200, status: 'cancelled' },
      { id: 2, start: 200, end: 300, status: 'cancelled' },
      { id: 3, start: 300, end: 800, status: 'done' },
    ],
  },
};

export function FlowBackpressureDemo() {
  const [tab, setTab] = useState('backpressure'); // 'backpressure' | 'flatmap'
  const [bpMode, setBpMode] = useState('conflate');
  const [fmMode, setFmMode] = useState('latest');
  const [clock, setClock] = useState(0);
  const [playing, setPlaying] = useState(true);

  const bp = BACKPRESSURE_MODES[bpMode];
  const fm = FLATMAP_MODES[fmMode];
  const duration = tab === 'backpressure' ? bp.totalMs : fm.totalMs;

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setPlaying(false);
      setClock(duration);
    }
  }, [duration]);

  useEffect(() => {
    if (!playing) return undefined;
    let raf;
    let last = performance.now();
    const tick = (now) => {
      const dt = Math.min(50, now - last);
      last = now;
      setClock((c) => {
        const next = c + dt;
        return next >= duration + 900 ? 0 : next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, duration]);

  const selectBp = (id) => {
    setBpMode(id);
    setClock(0);
    setPlaying(true);
  };

  const selectFm = (id) => {
    setFmMode(id);
    setClock(0);
    setPlaying(true);
  };

  const curTime = Math.min(clock, duration);
  const xScale = (ms, maxMs) => 126 + (ms / maxMs) * 476;

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>Hoạt ảnh dòng thời gian · Toán tử Flow</span>
          <span className={styles.title}>
            Trực quan hóa Backpressure (buffer / conflate / collectLatest) &amp; flatMap
          </span>
        </div>

        <div className={styles.tabs} role="tablist" aria-label="Chọn nhóm toán tử Flow">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'backpressure'}
            className={`${styles.tabBtn} ${tab === 'backpressure' ? styles.tabBtnActive : ''}`}
            onClick={() => {
              setTab('backpressure');
              setClock(0);
            }}
          >
            1. Backpressure (Chậm / Nhanh)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'flatmap'}
            className={`${styles.tabBtn} ${tab === 'flatmap' ? styles.tabBtnActive : ''}`}
            onClick={() => {
              setTab('flatmap');
              setClock(0);
            }}
          >
            2. flatMapConcat / Merge / Latest
          </button>
        </div>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          {tab === 'backpressure'
            ? Object.values(BACKPRESSURE_MODES).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`${styles.btn} ${bpMode === m.id ? styles.btnPrimary : ''}`}
                  onClick={() => selectBp(m.id)}
                >
                  {m.label}
                </button>
              ))
            : Object.values(FLATMAP_MODES).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`${styles.btn} ${fmMode === m.id ? styles.btnPrimary : ''}`}
                  onClick={() => selectFm(m.id)}
                >
                  {m.label}
                </button>
              ))}
        </div>

        <div className={styles.controlGroup}>
          <button type="button" className={styles.btn} onClick={() => setPlaying((p) => !p)}>
            {playing ? 'Tạm dừng' : 'Chạy tiếp'}
          </button>
          <button
            type="button"
            className={styles.btn}
            onClick={() => {
              setClock(0);
              setPlaying(true);
            }}
          >
            Chạy lại
          </button>
        </div>
      </div>

      <div className={styles.caption}>{tab === 'backpressure' ? bp.caption : fm.caption}</div>

      {tab === 'backpressure' ? (
        <div className={styles.stageCard}>
          <svg
            className={styles.stageSvg}
            viewBox="0 0 640 218"
            role="img"
            aria-label="Biểu đồ marble hoạt ảnh so sánh buffer, conflate và collectLatest khi Producer nhanh hơn Collector"
          >
            {/* Lane 1: Fast Producer */}
            <rect x="14" y="16" width="612" height="58" rx="10" className={styles.svgCard} />
            <text x="26" y="42" className={styles.svgTitle}>
              Producer (Nhanh)
            </text>
            <text x="26" y="57" className={styles.svgSub}>
              emit(1..5)
            </text>
            <line x1="126" y1="45" x2="606" y2="45" stroke="var(--ak-card-border)" strokeWidth="2" />

            {/* Lane 2: Slow Collector */}
            <rect x="14" y="88" width="612" height="72" rx="10" className={styles.svgCard} />
            <text x="26" y="118" className={styles.svgTitle}>
              Collector (Chậm)
            </text>
            <text x="26" y="134" className={styles.svgSub}>
              650ms / item
            </text>
            <line x1="126" y1="124" x2="606" y2="124" stroke="var(--ak-card-border)" strokeWidth="2" />

            {/* Items */}
            {bp.items.map((it) => {
              const ex = xScale(it.emitAt, bp.totalMs);
              const emitted = curTime >= it.emitAt;
              const started = it.startAt !== null && curTime >= it.startAt;
              const barStart = it.startAt !== null ? xScale(it.startAt, bp.totalMs) : ex;
              const barEnd =
                it.endAt !== null ? xScale(Math.min(curTime, it.endAt), bp.totalMs) : ex;
              const isDone = it.status === 'done' && it.endAt !== null && curTime >= it.endAt;
              const isCancelled =
                it.status === 'cancelled' && it.endAt !== null && curTime >= it.endAt;
              const isDropped = it.status === 'dropped' && emitted;

              return (
                <g key={it.id} opacity={emitted ? 1 : 0.18}>
                  {/* Producer marble */}
                  <circle
                    cx={ex}
                    cy="45"
                    r="11"
                    fill={isDropped ? '#94a3b8' : '#3b82f6'}
                  />
                  <text x={ex} y="48.5" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#ffffff">
                    {it.id}
                  </text>

                  {/* Dropped arrow */}
                  {isDropped && (
                    <g>
                      <line x1={ex} y1="56" x2={ex} y2="82" stroke="#94a3b8" strokeDasharray="3 2" />
                      <text x={ex} y="106" textAnchor="middle" fontSize="8" fontWeight="800" fill="#f59e0b">
                        Bỏ #{it.id}
                      </text>
                    </g>
                  )}

                  {/* Collector execution bar */}
                  {started && (
                    <g>
                      <line
                        x1={ex}
                        y1="56"
                        x2={barStart}
                        y2="110"
                        stroke="var(--ak-card-border)"
                        strokeDasharray="3 2"
                      />
                      <rect
                        x={barStart}
                        y="108"
                        width={Math.max(10, barEnd - barStart)}
                        height="32"
                        rx="8"
                        fill={
                          isCancelled
                            ? 'rgba(239, 68, 68, 0.22)'
                            : isDone
                              ? 'rgba(27, 156, 90, 0.24)'
                              : 'rgba(59, 130, 246, 0.22)'
                        }
                        stroke={isCancelled ? '#ef4444' : isDone ? '#22c55e' : '#3b82f6'}
                        strokeWidth="1.6"
                      />
                      <text
                        x={barStart + Math.max(10, barEnd - barStart) / 2}
                        y="128"
                        textAnchor="middle"
                        fontSize="8.8"
                        fontWeight="800"
                        fill={isCancelled ? '#ef4444' : isDone ? '#22c55e' : 'var(--ifm-font-color-base)'}
                      >
                        {isCancelled ? `✕#${it.id}` : isDone ? `#${it.id} ✓` : `#${it.id}`}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Playhead */}
            <line
              x1={xScale(curTime, bp.totalMs)}
              y1="14"
              x2={xScale(curTime, bp.totalMs)}
              y2="162"
              stroke="var(--ifm-color-primary)"
              strokeWidth="2"
            />

            {/* Bottom Summary */}
            <text x="20" y="192" fontSize="9.6" fontWeight="700" fill="var(--ifm-font-color-base)">
              Kết quả hoàn tất: [{bp.received.join(', ')}]
              {bp.dropped.length > 0 ? ` · Đã bỏ qua: [${bp.dropped.join(', ')}]` : ''}
              {bp.cancelled.length > 0 ? ` · Bị hủy giữa chừng: [${bp.cancelled.join(', ')}]` : ''}
            </text>
            <text x="620" y="192" textAnchor="end" fontSize="9.5" fontWeight="800" fill="var(--ifm-color-primary)">
              {(curTime / 1000).toFixed(1)}s / {(bp.totalMs / 1000).toFixed(1)}s
            </text>
          </svg>
        </div>
      ) : (
        <div className={styles.stageCard}>
          <svg
            className={styles.stageSvg}
            viewBox="0 0 640 218"
            role="img"
            aria-label="Biểu đồ so sánh flatMapConcat, flatMapMerge và flatMapLatest theo trục thời gian"
          >
            {/* Upstream IDs */}
            <rect x="14" y="16" width="612" height="44" rx="10" className={styles.svgCard} />
            <text x="26" y="42" className={styles.svgTitle}>
              IDs (100ms)
            </text>
            <line x1="126" y1="38" x2="606" y2="38" stroke="var(--ak-card-border)" strokeWidth="2" />
            {[1, 2, 3].map((id) => {
              const ex = xScale(id * 100, fm.totalMs);
              const emitted = curTime >= id * 100;
              return (
                <g key={id} opacity={emitted ? 1 : 0.2}>
                  <circle cx={ex} cy="38" r="10" fill="#3b82f6" />
                  <text x={ex} y="41.5" textAnchor="middle" fontSize="9" fontWeight="800" fill="#ffffff">
                    {id}
                  </text>
                </g>
              );
            })}

            {/* 3 Sub-flow rows */}
            {fm.bars.map((b, idx) => {
              const y = 72 + idx * 38;
              const started = curTime >= b.start;
              const sx = xScale(b.start, fm.totalMs);
              const ex = xScale(Math.min(curTime, b.end), fm.totalMs);
              const finished = curTime >= b.end;
              const isCancel = b.status === 'cancelled' && finished;

              return (
                <g key={b.id}>
                  <text x="26" y={y + 19} className={styles.svgSub}>
                    fetchUser({b.id})
                  </text>
                  <line x1="126" y1={y + 15} x2="606" y2={y + 15} stroke="var(--ak-card-border)" strokeDasharray="3 3" />
                  {started && (
                    <g>
                      <rect
                        x={sx}
                        y={y + 3}
                        width={Math.max(14, ex - sx)}
                        height="24"
                        rx="7"
                        fill={
                          isCancel
                            ? 'rgba(239, 68, 68, 0.22)'
                            : finished
                              ? 'rgba(27, 156, 90, 0.24)'
                              : 'rgba(59, 130, 246, 0.22)'
                        }
                        stroke={isCancel ? '#ef4444' : finished ? '#22c55e' : '#3b82f6'}
                        strokeWidth="1.6"
                      />
                      <text
                        x={sx + Math.max(14, ex - sx) / 2}
                        y={y + 18.5}
                        textAnchor="middle"
                        fontSize="8.6"
                        fontWeight="800"
                        fill={isCancel ? '#ef4444' : finished ? '#22c55e' : 'var(--ifm-font-color-base)'}
                      >
                        {isCancel ? 'HỦY ✕' : finished ? `Xong ID ${b.id} ✓` : `Tải ${b.id}...`}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            <line
              x1={xScale(curTime, fm.totalMs)}
              y1="14"
              x2={xScale(curTime, fm.totalMs)}
              y2="184"
              stroke="var(--ifm-color-primary)"
              strokeWidth="2"
            />
            <text x="620" y="204" textAnchor="end" fontSize="9.5" fontWeight="800" fill="var(--ifm-color-primary)">
              Thời gian: {Math.round(curTime)}ms / {fm.totalMs}ms
            </text>
          </svg>
        </div>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   2. COLD FLOW vs STATEFLOW vs SHAREDFLOW INTERACTIVE DEMO
   ══════════════════════════════════════════════════════════════════ */

export function FlowColdHotDemo() {
  const [kind, setKind] = useState('state'); // 'cold' | 'state' | 'shared'
  const [c1, setC1] = useState({ attached: true, log: ['Init: 0'] });
  const [c2, setC2] = useState({ attached: false, log: [] });
  const [currentVal, setCurrentVal] = useState(0);
  const [producerRuns, setProducerRuns] = useState(1);
  const [status, setStatus] = useState(
    'StateFlow luôn giữ 1 giá trị hiện tại (0). Thử bấm "Phát giá trị mới", "Phát trùng" rồi gắn "Collector 2 vào muộn"!',
  );
  const [warn, setWarn] = useState(false);

  const switchKind = (next) => {
    setKind(next);
    setCurrentVal(0);
    setWarn(false);
    if (next === 'cold') {
      setProducerRuns(1);
      setC1({ attached: true, log: ['Run #1 → 1, 2'] });
      setC2({ attached: false, log: [] });
      setStatus(
        'Cold Flow: Mỗi lần gọi collect(), producer chạy LẠI TỪ ĐẦU (độc lập). Hãy bấm "Gắn Collector 2" để thấy số lần chạy Producer nhảy lên 2!',
      );
    } else if (next === 'state') {
      setProducerRuns(1);
      setC1({ attached: true, log: ['Init: 0'] });
      setC2({ attached: false, log: [] });
      setStatus(
        'StateFlow (replay = 1, distinctUntilChanged): Chỉ có 1 luồng chung; collector vào muộn nhận ngay giá trị mới nhất, giá trị trùng bị bỏ qua.',
      );
    } else {
      setProducerRuns(1);
      setC1({ attached: true, log: ['(chờ event...)'] });
      setC2({ attached: false, log: [] });
      setStatus(
        'SharedFlow (replay = 0): Không lưu giá trị cũ! Thử ngắt hết Collector rồi bấm "Phát giá trị mới" để thấy event bị rơi mất.',
      );
    }
  };

  const toggleC1 = () => {
    setWarn(false);
    if (c1.attached) {
      setC1((prev) => ({ ...prev, attached: false }));
      return;
    }
    if (kind === 'cold') {
      const nextRun = producerRuns + 1;
      setProducerRuns(nextRun);
      setC1((prev) => ({ attached: true, log: [...prev.log.slice(-3), `Run #${nextRun} → 1, 2`] }));
    } else if (kind === 'state') {
      setC1((prev) => ({ attached: true, log: [...prev.log.slice(-3), `Replay: ${currentVal}`] }));
    } else {
      setC1((prev) => ({ attached: true, log: [...prev.log.slice(-3), '(vào muộn · 0 replay)'] }));
    }
  };

  const toggleC2 = () => {
    setWarn(false);
    if (c2.attached) {
      setC2((prev) => ({ ...prev, attached: false }));
      return;
    }
    if (kind === 'cold') {
      const nextRun = producerRuns + 1;
      setProducerRuns(nextRun);
      setStatus(`Cold Flow vừa chạy LẠI producer lần #${nextRun} riêng cho Collector 2 (ví dụ gọi lại API lần 2)!`);
      setWarn(true);
      setC2({ attached: true, log: [`Run #${nextRun} → 1, 2`] });
    } else if (kind === 'state') {
      setStatus(`StateFlow phát ngay giá trị đang giữ (${currentVal}) cho Collector 2 (replay = 1) mà KHÔNG chạy lại producer!`);
      setC2({ attached: true, log: [`Replay ngay: ${currentVal}`] });
    } else {
      setStatus('SharedFlow (replay = 0): Collector 2 vào muộn KHÔNG nhận được các event trước đó.');
      setC2({ attached: true, log: ['(0 replay · chỉ nhận mới)'] });
    }
  };

  const emitValue = (duplicate = false) => {
    const nextVal = duplicate ? currentVal : currentVal + 1;
    if (kind === 'cold') {
      setStatus('Cold Flow không có hàm emit() từ bên ngoài như Hot Flow — nó chỉ phát khi có người gọi collect()!');
      return;
    }

    if (kind === 'state') {
      if (duplicate) {
        setWarn(true);
        setStatus(`StateFlow bỏ qua emit(${nextVal}) vì bằng giá trị cũ (${currentVal}) — cơ chế distinctUntilChanged!`);
        return;
      }
      setWarn(false);
      setCurrentVal(nextVal);
      if (c1.attached) setC1((p) => ({ ...p, log: [...p.log.slice(-3), `Nhận: ${nextVal}`] }));
      if (c2.attached) setC2((p) => ({ ...p, log: [...p.log.slice(-3), `Nhận: ${nextVal}`] }));
      setStatus(
        c1.attached || c2.attached
          ? `StateFlow cập nhật value = ${nextVal} và đẩy cho mọi Collector đang gắn.`
          : `Không có Collector nào nhưng StateFlow vẫn lưu giữ value = ${nextVal} để phát ngay khi có Collector mới!`,
      );
      return;
    }

    // SharedFlow (replay = 0)
    setCurrentVal(nextVal);
    if (!c1.attached && !c2.attached) {
      setWarn(true);
      setStatus(`MẤT EVENT (${nextVal})! SharedFlow với replay = 0 không giữ event khi đang có 0 subscriber!`);
      return;
    }
    setWarn(false);
    if (c1.attached) setC1((p) => ({ ...p, log: [...p.log.slice(-3), `Event: ${nextVal}`] }));
    if (c2.attached) setC2((p) => ({ ...p, log: [...p.log.slice(-3), `Event: ${nextVal}`] }));
    setStatus(
      duplicate
        ? `SharedFlow vẫn phát lại giá trị trùng (${nextVal}) bình thường (KHÔNG distinctUntilChanged như StateFlow)!`
        : `SharedFlow broadcast Event #${nextVal} cho các Collector đang mở.`,
    );
  };

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>So sánh tương tác · Mục 5 &amp; 6</span>
          <span className={styles.title}>Cold Flow vs Hot StateFlow vs SharedFlow (replay = 0)</span>
        </div>

        <div className={styles.tabs} role="tablist" aria-label="Chọn loại Flow">
          <button
            type="button"
            role="tab"
            aria-selected={kind === 'cold'}
            className={`${styles.tabBtn} ${kind === 'cold' ? styles.tabBtnActive : ''}`}
            onClick={() => switchKind('cold')}
          >
            Cold Flow
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={kind === 'state'}
            className={`${styles.tabBtn} ${kind === 'state' ? styles.tabBtnActive : ''}`}
            onClick={() => switchKind('state')}
          >
            StateFlow (replay=1)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={kind === 'shared'}
            className={`${styles.tabBtn} ${kind === 'shared' ? styles.tabBtnActive : ''}`}
            onClick={() => switchKind('shared')}
          >
            SharedFlow (replay=0)
          </button>
        </div>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            disabled={kind === 'cold'}
            onClick={() => emitValue(false)}
          >
            ⚡ Emit giá trị mới ({currentVal + 1})
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnAmber}`}
            disabled={kind === 'cold'}
            onClick={() => emitValue(true)}
          >
            ⚡ Emit trùng ({currentVal})
          </button>
          <button type="button" className={styles.btn} onClick={toggleC1}>
            {c1.attached ? 'Ngắt Collector 1' : '+ Gắn Collector 1'}
          </button>
          <button type="button" className={styles.btn} onClick={toggleC2}>
            {c2.attached ? 'Ngắt Collector 2' : '+ Gắn Collector 2 (vào muộn)'}
          </button>
        </div>
      </div>

      <div className={`${styles.caption} ${warn ? styles.captionDanger : ''}`}>{status}</div>

      <div className={styles.factStrip}>
        <div className={styles.factChip} style={{ padding: '0.7rem' }}>
          <span className={styles.factLabel}>Producer (Nguồn phát)</span>
          <span className={styles.factVal}>
            {kind === 'cold'
              ? `Số lần chạy độc lập: ${producerRuns} lần`
              : kind === 'state'
                ? `1 nguồn chung · .value = ${currentVal}`
                : '1 nguồn chung · replayCache = []'}
          </span>
        </div>

        <div
          className={styles.factChip}
          style={{
            padding: '0.7rem',
            borderColor: c1.attached ? 'rgba(27, 156, 90, 0.5)' : 'var(--ak-card-border)',
            opacity: c1.attached ? 1 : 0.55,
          }}
        >
          <span className={styles.factLabel}>
            Collector 1 ({c1.attached ? 'Đang collect' : 'Đã ngắt'})
          </span>
          <span className={styles.factVal} style={{ fontFamily: 'var(--ifm-font-family-monospace)', fontSize: '0.73rem' }}>
            {c1.log.join(' → ') || '—'}
          </span>
        </div>

        <div
          className={styles.factChip}
          style={{
            padding: '0.7rem',
            borderColor: c2.attached ? 'rgba(59, 130, 246, 0.5)' : 'var(--ak-card-border)',
            opacity: c2.attached ? 1 : 0.55,
          }}
        >
          <span className={styles.factLabel}>
            Collector 2 ({c2.attached ? 'Đang collect' : 'Chưa gắn'})
          </span>
          <span className={styles.factVal} style={{ fontFamily: 'var(--ifm-font-family-monospace)', fontSize: '0.73rem' }}>
            {c2.log.join(' → ') || 'Chưa gắn collector'}
          </span>
        </div>
      </div>
    </div>
  );
}

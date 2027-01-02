import React, { useEffect, useRef, useState } from 'react';
import styles from './activityFragmentVisuals.module.css';

/* ══════════════════════════════════════════════════════════════════
   TAB 1: Interactive ViewBinding Leak + Animated GC Sweeper Beam
   ══════════════════════════════════════════════════════════════════ */

function ViewBindingGcVisualizer() {
  const [mode, setMode] = useState('leak'); // 'leak' | 'clean'
  const [heap, setHeap] = useState({
    views: [{ id: 1, status: 'active' }],
    gcMessage: '',
  });
  const [gcSweep, setGcSweep] = useState(null); // null or 0..1

  const isLeak = mode === 'leak';
  const { views, gcMessage } = heap;

  const resetAll = (nextMode = mode) => {
    setMode(nextMode);
    setHeap({ views: [{ id: 1, status: 'active' }], gcMessage: '' });
    setGcSweep(null);
  };

  const pushAndPop = () => {
    if (views.length >= 4 || gcSweep !== null) return;
    setHeap((prev) => {
      const nextId = prev.views.length + 1;
      const updated = prev.views.map((v) =>
        v.status === 'active'
          ? { ...v, status: isLeak ? 'detached_leaked' : 'detached_free' }
          : v,
      );
      return {
        views: [...updated, { id: nextId, status: 'active' }],
        gcMessage: '',
      };
    });
  };

  const runGc = () => {
    if (gcSweep !== null) return;
    setHeap((prev) => ({ ...prev, gcMessage: '' }));
    const start = performance.now();
    const duration = 950;
    let raf;

    const step = (now) => {
      const p = Math.min(1, (now - start) / duration);
      setGcSweep(p);
      if (p < 1) {
        raf = requestAnimationFrame(step);
      } else {
        setHeap((prev) => {
          const hasLeaked = prev.views.some((v) => v.status === 'detached_leaked');
          const hasFree = prev.views.some((v) => v.status === 'detached_free');
          const nextMsg = hasFree
            ? 'GC đã quét sạch toàn bộ Cây View cũ không còn tham chiếu -> Trả lại RAM!'
            : hasLeaked
              ? 'GC KHÔNG dọn được! Các Cây View cũ vẫn bị xích đỏ bởi _binding / Adapter.'
              : 'Heap đang sạch: chỉ có 1 Cây View hiện tại đang hiển thị.';
          return {
            views: prev.views.map((v) =>
              v.status === 'detached_free' ? { ...v, status: 'collected' } : v,
            ),
            gcMessage: nextMsg,
          };
        });
        setTimeout(() => setGcSweep(null), 260);
      }
    };
    raf = requestAnimationFrame(step);
  };

  const leakedCount = views.filter((v) => v.status === 'detached_leaked').length;
  const freeCount = views.filter((v) => v.status === 'detached_free').length;
  const ramMb = ((1 + leakedCount + freeCount) * 3.2).toFixed(1);

  return (
    <>
      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          <div className={styles.modePills} role="group" aria-label="Chọn chế độ ViewBinding">
            <button
              type="button"
              className={`${styles.modeBtn} ${isLeak ? styles.modeBtnDanger : ''}`}
              onClick={() => resetAll('leak')}
            >
              Quên _binding = null (LEAK!)
            </button>
            <button
              type="button"
              className={`${styles.modeBtn} ${!isLeak ? styles.modeBtnGood : ''}`}
              onClick={() => resetAll('clean')}
            >
              Đúng chuẩn (_binding = null)
            </button>
          </div>

          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            disabled={views.length >= 4 || gcSweep !== null}
            onClick={pushAndPop}
          >
            + Push → Pop BackStack ({views.length - 1}/3)
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnAmber}`}
            disabled={gcSweep !== null}
            onClick={runGc}
          >
            🧹 Quét rác (Chạy GC)
          </button>
          <button type="button" className={styles.btn} onClick={() => resetAll(mode)}>
            Đặt lại
          </button>
        </div>
      </div>

      <div
        className={`${styles.caption} ${
          leakedCount > 0 ? styles.captionDanger : gcMessage ? '' : ''
        }`}
      >
        {gcMessage ||
          (views.length === 1
            ? 'Thử bấm "+ Push → Pop BackStack" 2–3 lần để tạo nhiều vòng View cũ, rồi bấm "🧹 Quét rác (Chạy GC)" để xem tia GC quét qua Heap!'
            : isLeak
              ? `Đang có ${leakedCount} Cây View cũ đã tắt màn hình nhưng vẫn bị dây đỏ giữ chặt! Bấm "🧹 Quét rác (Chạy GC)" để kiểm chứng.`
              : `Đang có ${freeCount} Cây View cũ đã cắt đứt dây (_binding = null). Bấm "🧹 Quét rác (Chạy GC)" để xem GC dọn sạch chúng!`)}
      </div>

      <div className={styles.stageCard}>
        <svg
          className={styles.stageSvg}
          viewBox="0 0 640 228"
          role="img"
          aria-label="Hoạt ảnh tia Garbage Collector quét qua JVM Heap cho thấy cây View cũ bị giữ chết khi quên gán _binding = null"
        >
          {/* Left: Fragment Instance (GC Root reachable) */}
          <rect
            x="16"
            y="44"
            width="148"
            height="140"
            rx="12"
            className={`${styles.svgCard} ${leakedCount > 0 ? styles.svgRed : styles.svgGreen}`}
          />
          <text x="90" y="68" textAnchor="middle" className={styles.svgTitle}>
            Fragment Instance
          </text>
          <text x="90" y="84" textAnchor="middle" className={styles.svgSub}>
            Sống trên JVM Heap
          </text>
          <rect x="28" y="96" width="124" height="32" rx="7" fill="var(--ifm-background-color)" stroke="var(--ak-card-border)" />
          <text
            x="90"
            y="115.5"
            textAnchor="middle"
            fontSize="9.2"
            fontWeight="800"
            fill={isLeak ? '#ef4444' : '#22c55e'}
          >
            {isLeak ? 'Quên _binding = null' : 'onDestroyView → null'}
          </text>
          <text x="90" y="150" textAnchor="middle" fontSize="8.4" fontWeight="700" fill="var(--ak-text-muted)">
            RAM đang chiếm:
          </text>
          <text
            x="90"
            y="170"
            textAnchor="middle"
            fontSize="14"
            fontWeight="800"
            fill={leakedCount > 0 ? '#ef4444' : '#22c55e'}
          >
            ~{ramMb} MB
          </text>

          {/* Right: Heap Memory Zone */}
          <rect x="218" y="18" width="406" height="192" rx="12" className={styles.svgCard} />
          <text x="232" y="38" className={styles.svgTitle}>
            Vùng nhớ JVM Heap (Mỗi Cây View + Adapter ~3.2 MB)
          </text>

          {/* Render up to 4 View Tree Blocks */}
          {views.map((v, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const bx = 236 + col * 188;
            const by = 52 + row * 74;
            const isActive = v.status === 'active';
            const isLeaked = v.status === 'detached_leaked';
            const isFree = v.status === 'detached_free';
            const isCollected = v.status === 'collected';

            const sweepX = gcSweep !== null ? 218 + gcSweep * 406 : -100;
            const sweptPast = gcSweep !== null && sweepX > bx + 80;
            const fadeOut = isCollected || (isFree && sweptPast);

            return (
              <g key={v.id}>
                {/* Reference chain from Fragment Instance to View Block */}
                {isActive && (
                  <path
                    d={`M 164 114 C 192 114, 198 ${by + 30}, ${bx} ${by + 30}`}
                    className={styles.svgDashGreen}
                  />
                )}
                {isLeaked && (
                  <path
                    d={`M 164 114 C 192 114, 198 ${by + 30}, ${bx} ${by + 30}`}
                    className={styles.svgDashRed}
                  />
                )}
                {isFree && !fadeOut && (
                  <g>
                    <line
                      x1="164"
                      y1="114"
                      x2={bx}
                      y2={by + 30}
                      stroke="var(--ak-card-border)"
                      strokeDasharray="3 4"
                      strokeWidth="1.4"
                    />
                    <text
                      x="192"
                      y={(114 + by + 30) / 2}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="800"
                      fill="#22c55e"
                    >
                      ✂
                    </text>
                  </g>
                )}

                {/* View Tree Block */}
                <g
                  className={styles.smoothMove}
                  style={{ opacity: fadeOut ? 0.16 : 1 }}
                >
                  <rect
                    x={bx}
                    y={by}
                    width="172"
                    height="60"
                    rx="10"
                    className={`${styles.svgCard} ${
                      isActive
                        ? styles.svgGreen
                        : isLeaked
                          ? styles.svgRed
                          : isFree
                            ? styles.svgAmber
                            : ''
                    }`}
                    strokeDasharray={fadeOut || isFree ? '5 4' : undefined}
                  />
                  {/* Mini UI icon inside block */}
                  <rect
                    x={bx + 10}
                    y={by + 11}
                    width="28"
                    height="38"
                    rx="5"
                    fill={isActive ? 'rgba(27,156,90,0.22)' : isLeaked ? 'rgba(239,68,68,0.2)' : 'rgba(148,163,184,0.18)'}
                    stroke={isActive ? '#22c55e' : isLeaked ? '#ef4444' : '#94a3b8'}
                  />
                  <rect x={bx + 14} y={by + 16} width="20" height="5" rx="2" fill="currentColor" opacity="0.35" />
                  <rect x={bx + 14} y={by + 25} width="20" height="14" rx="2" fill="currentColor" opacity="0.22" />

                  <text x={bx + 47} y={by + 24} fontSize="10" fontWeight="800" fill="var(--ifm-font-color-base)">
                    Cây View #{v.id}
                  </text>
                  <text
                    x={bx + 47}
                    y={by + 40}
                    fontSize="8.4"
                    fontWeight="700"
                    fill={
                      fadeOut
                        ? '#22c55e'
                        : isActive
                          ? '#22c55e'
                          : isLeaked
                            ? '#ef4444'
                            : '#f59e0b'
                    }
                  >
                    {fadeOut
                      ? 'Đã GC dọn sạch (0 MB ✓)'
                      : isActive
                        ? 'Đang hiển thị (~3.2 MB)'
                        : isLeaked
                          ? 'LEAK! Bị xích (~3.2 MB)'
                          : 'Đã cắt dây · Chờ GC dọn'}
                  </text>
                </g>
              </g>
            );
          })}

          {/* Live Cyan GC Sweeper Beam */}
          {gcSweep !== null && (
            <g>
              <rect
                x={218 + gcSweep * 392}
                y="22"
                width="14"
                height="184"
                rx="7"
                fill="rgba(56, 189, 248, 0.35)"
              />
              <line
                x1={225 + gcSweep * 392}
                y1="22"
                x2={225 + gcSweep * 392}
                y2="206"
                stroke="#38bdf8"
                strokeWidth="3"
              />
              <rect
                x={Math.min(548, 200 + gcSweep * 392)}
                y="4"
                width="68"
                height="18"
                rx="9"
                fill="#38bdf8"
              />
              <text
                x={Math.min(582, 234 + gcSweep * 392)}
                y="16"
                textAnchor="middle"
                fontSize="8.6"
                fontWeight="800"
                fill="#0b1610"
              >
                GC quét...
              </text>
            </g>
          )}
        </svg>
      </div>
    </>
  );
}

/* ══════════════════════════════════════════════════════════════════
   TAB 2: 60fps Signal Pipes — launchWhenStarted vs repeatOnLifecycle
   ══════════════════════════════════════════════════════════════════ */

function SignalPipeVisualizer() {
  const [inBackground, setInBackground] = useState(false);
  const [phase, setPhase] = useState(0);
  const [wasted, setWasted] = useState(0);

  const bgRef = useRef(inBackground);
  bgRef.current = inBackground;

  // Smooth 60fps radar rotation & packet stream
  useEffect(() => {
    let raf;
    let last = performance.now();
    let wasteAccum = 0;

    const tick = (now) => {
      const dt = Math.min(50, now - last);
      last = now;
      setPhase((p) => (p + dt * 0.0014) % 1000);

      if (bgRef.current) {
        wasteAccum += dt;
        if (wasteAccum >= 650) {
          wasteAccum -= 650;
          setWasted((w) => w + 1);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const radarAngle = (phase * 220) % 360;
  // 4 evenly spaced packets along pipe x=122..474 (valve at x=316)
  const packetOffsets = [0, 0.25, 0.5, 0.75];

  return (
    <>
      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          <button
            type="button"
            className={`${styles.btn} ${inBackground ? styles.btnPrimary : styles.btnDanger}`}
            onClick={() => setInBackground((b) => !b)}
          >
            {inBackground ? '▶ Mở lại App (Foreground · STARTED)' : '⏸ Bấm Home đưa App xuống nền (STOPPED)'}
          </button>
          <button
            type="button"
            className={styles.btn}
            onClick={() => {
              setInBackground(false);
              setWasted(0);
            }}
          >
            Đặt lại
          </button>
        </div>

        <span className={`${styles.badge} ${inBackground ? styles.badgeRed : styles.badgeGreen}`}>
          {inBackground ? 'App ở nền (STOPPED)' : 'App đang mở (STARTED)'}
        </span>
      </div>

      <div className={`${styles.caption} ${inBackground ? styles.captionDanger : ''}`}>
        {inBackground
          ? 'Quan sát 2 đường ống khi App xuống nền: launchWhenStarted chỉ đóng VAN giữa đường nên trạm GPS/Socket bên trái VẪN QUAY & bắn gói tin đỏ tốn pin! Còn repeatOnLifecycle ngắt thẳng cầu dao -> trạm dừng hẳn (0% lãng phí).'
          : 'Cả 2 đường ống đều đang dẫn dữ liệu xanh mượt về màn hình. Hãy bấm "⏸ Bấm Home đưa App xuống nền" để thấy sự khác biệt ngay lập tức!'}
      </div>

      <div className={styles.stageCard}>
        <svg
          className={styles.stageSvg}
          viewBox="0 0 640 264"
          role="img"
          aria-label="Hoạt ảnh 2 đường ống dữ liệu so sánh launchWhenStarted vẫn chạy ngầm producer khi xuống nền với repeatOnLifecycle ngắt hẳn producer"
        >
          {/* ══════════ LANE 1 (TOP): launchWhenStarted (Deprecated) ══════════ */}
          <rect
            x="14"
            y="14"
            width="612"
            height="112"
            rx="12"
            className={`${styles.svgCard} ${inBackground ? styles.svgRed : ''}`}
          />
          <text x="26" y="33" className={styles.svgTitle}>
            1. launchWhenStarted (Deprecated — Chỉ SUSPEND, không hủy!)
          </text>
          <text
            x="614"
            y="33"
            textAnchor="end"
            fontSize="9"
            fontWeight="800"
            fill={inBackground ? '#ef4444' : '#22c55e'}
          >
            {inBackground ? `Lãng phí ngầm: ${wasted} gói tin!` : 'Đang chạy bình thường'}
          </text>

          {/* Top Pipe track */}
          <rect x="116" y="68" width="372" height="18" rx="9" fill="var(--ifm-background-color)" stroke="var(--ak-card-border)" />

          {/* Moving packets on Top Lane */}
          {packetOffsets.map((off, i) => {
            const prog = (phase * 0.55 + off) % 1;
            // When background: packets only travel from producer (126) up to closed valve (302) in RED!
            const x = inBackground ? 126 + prog * 172 : 126 + prog * 352;
            return (
              <circle
                key={`top-${i}`}
                cx={x}
                cy="77"
                r="6"
                fill={inBackground ? '#ef4444' : '#22c55e'}
              />
            );
          })}

          {/* Producer Tower (Top Left) — ALWAYS SPINNING! */}
          <rect x="26" y="46" width="92" height="64" rx="10" className={`${styles.svgCard} ${inBackground ? styles.svgRed : styles.svgGreen}`} />
          <g transform="translate(50, 74)">
            <circle r="13" fill="none" stroke={inBackground ? '#ef4444' : '#22c55e'} strokeWidth="2.2" opacity="0.3" />
            <circle
              r="13"
              fill="none"
              stroke={inBackground ? '#ef4444' : '#22c55e'}
              strokeWidth="2.6"
              strokeDasharray="20 62"
              strokeLinecap="round"
              transform={`rotate(${radarAngle})`}
            />
          </g>
          <text x="70" y="70" fontSize="8.8" fontWeight="800" fill="var(--ifm-font-color-base)">
            GPS /
          </text>
          <text x="70" y="83" fontSize="8.8" fontWeight="800" fill="var(--ifm-font-color-base)">
            Socket
          </text>
          <text x="72" y="102" textAnchor="middle" fontSize="7.6" fontWeight="800" fill={inBackground ? '#ef4444' : '#22c55e'}>
            {inBackground ? 'VẪN QUAY TỐN PIN!' : 'Đang phát'}
          </text>

          {/* Middle Valve (Top) — closes when background */}
          <rect
            x="306"
            y="48"
            width="92"
            height="58"
            rx="9"
            className={`${styles.svgCard} ${inBackground ? styles.svgAmber : styles.svgGreen}`}
          />
          <text x="352" y="68" textAnchor="middle" fontSize="8.8" fontWeight="800" fill={inBackground ? '#f59e0b' : '#22c55e'}>
            {inBackground ? 'VAN ĐÓNG' : 'VAN MỞ'}
          </text>
          <text x="352" y="83" textAnchor="middle" fontSize="7.8" fontWeight="700" fill="var(--ak-text-muted)">
            {inBackground ? '(SUSPENDED)' : '(Collecting)'}
          </text>
          {inBackground && (
            <rect x="302" y="64" width="6" height="26" rx="3" fill="#ef4444" />
          )}

          {/* Mini Phone UI (Top Right) */}
          <rect
            x="492"
            y="46"
            width="120"
            height="64"
            rx="10"
            className={styles.svgCard}
            opacity={inBackground ? 0.45 : 1}
          />
          <text x="552" y="72" textAnchor="middle" fontSize="9.2" fontWeight="800" fill="var(--ifm-font-color-base)">
            Màn hình UI
          </text>
          <text x="552" y="90" textAnchor="middle" fontSize="8" fontWeight="700" fill={inBackground ? 'var(--ak-text-muted)' : '#22c55e'}>
            {inBackground ? 'Đang ẩn (Home)' : 'Cập nhật UI ✓'}
          </text>

          {/* ══════════ LANE 2 (BOTTOM): repeatOnLifecycle(STARTED) ══════════ */}
          <rect
            x="14"
            y="138"
            width="612"
            height="112"
            rx="12"
            className={`${styles.svgCard} ${styles.svgGreen}`}
          />
          <text x="26" y="157" className={styles.svgTitle}>
            2. repeatOnLifecycle(STARTED) (Chuẩn — CANCEL hẳn khi xuống nền!)
          </text>
          <text x="614" y="157" textAnchor="end" fontSize="9" fontWeight="800" fill="#22c55e">
            Lãng phí ngầm: 0 gói tin ✓
          </text>

          {/* Bottom Pipe track */}
          <rect x="116" y="192" width="372" height="18" rx="9" fill="var(--ifm-background-color)" stroke="var(--ak-card-border)" />

          {/* Moving packets on Bottom Lane — ONLY when foreground! */}
          {!inBackground &&
            packetOffsets.map((off, i) => {
              const prog = (phase * 0.55 + off) % 1;
              const x = 126 + prog * 352;
              return <circle key={`bot-${i}`} cx={x} cy="201" r="6" fill="#22c55e" />;
            })}

          {/* Producer Tower (Bottom Left) — STOPS COMPLETELY when background! */}
          <rect
            x="26"
            y="170"
            width="92"
            height="64"
            rx="10"
            className={`${styles.svgCard} ${inBackground ? '' : styles.svgGreen}`}
            opacity={inBackground ? 0.55 : 1}
          />
          <g transform="translate(50, 198)">
            <circle r="13" fill="none" stroke={inBackground ? '#64748b' : '#22c55e'} strokeWidth="2.2" opacity="0.3" />
            {!inBackground && (
              <circle
                r="13"
                fill="none"
                stroke="#22c55e"
                strokeWidth="2.6"
                strokeDasharray="20 62"
                strokeLinecap="round"
                transform={`rotate(${radarAngle})`}
              />
            )}
          </g>
          <text x="70" y="194" fontSize="8.8" fontWeight="800" fill="var(--ifm-font-color-base)">
            GPS /
          </text>
          <text x="70" y="207" fontSize="8.8" fontWeight="800" fill="var(--ifm-font-color-base)">
            Socket
          </text>
          <text x="72" y="226" textAnchor="middle" fontSize="7.6" fontWeight="800" fill={inBackground ? '#22c55e' : '#22c55e'}>
            {inBackground ? 'ĐÃ TẮT (0% PIN ✓)' : 'Đang phát'}
          </text>

          {/* Middle Circuit Breaker (Bottom) */}
          <rect
            x="306"
            y="172"
            width="92"
            height="58"
            rx="9"
            className={`${styles.svgCard} ${inBackground ? '' : styles.svgGreen}`}
            strokeDasharray={inBackground ? '4 3' : undefined}
          />
          <text x="352" y="192" textAnchor="middle" fontSize="8.8" fontWeight="800" fill={inBackground ? '#94a3b8' : '#22c55e'}>
            {inBackground ? 'NGẮT CẦU DAO' : 'ĐÓNG MẠCH'}
          </text>
          <text x="352" y="207" textAnchor="middle" fontSize="7.8" fontWeight="700" fill="var(--ak-text-muted)">
            {inBackground ? '(CANCELLED)' : '(Collecting)'}
          </text>

          {/* Mini Phone UI (Bottom Right) */}
          <rect
            x="492"
            y="170"
            width="120"
            height="64"
            rx="10"
            className={styles.svgCard}
            opacity={inBackground ? 0.45 : 1}
          />
          <text x="552" y="196" textAnchor="middle" fontSize="9.2" fontWeight="800" fill="var(--ifm-font-color-base)">
            Màn hình UI
          </text>
          <text x="552" y="214" textAnchor="middle" fontSize="8" fontWeight="700" fill={inBackground ? 'var(--ak-text-muted)' : '#22c55e'}>
            {inBackground ? 'Đang ẩn (Home)' : 'Cập nhật UI ✓'}
          </text>
        </svg>
      </div>
    </>
  );
}

/* ══════════════════════════════════════════════════════════════════
   COMBINED EXPORTED DEMO FOR SECTION 5
   ══════════════════════════════════════════════════════════════════ */

export function FragmentLeakAndFlowDemo() {
  const [tab, setTab] = useState('leak');

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>Minh họa trực quan · Mục 5</span>
          <span className={styles.title}>
            Thấy tận mắt: Tia GC quét ViewBinding Leak &amp; Đường ống Flow khi xuống nền
          </span>
        </div>

        <div className={styles.tabs} role="tablist" aria-label="Chọn minh họa lỗi">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'leak'}
            className={`${styles.tabBtn} ${tab === 'leak' ? styles.tabBtnActive : ''}`}
            onClick={() => setTab('leak')}
          >
            1. Tia GC &amp; ViewBinding Leak
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'flow'}
            className={`${styles.tabBtn} ${tab === 'flow' ? styles.tabBtnActive : ''}`}
            onClick={() => setTab('flow')}
          >
            2. Đường ống Flow khi bấm Home
          </button>
        </div>
      </div>

      {tab === 'leak' ? <ViewBindingGcVisualizer /> : <SignalPipeVisualizer />}
    </div>
  );
}

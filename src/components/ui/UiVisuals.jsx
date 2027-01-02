import React, { useState } from 'react';
import styles from '../android-core/activityFragmentVisuals.module.css';

/* ══════════════════════════════════════════════════════════════════
   1. JETPACK COMPOSE 3 PHASES & STABILITY DEMO
   ══════════════════════════════════════════════════════════════════ */

function ComposePhasesTab() {
  const [readMode, setReadMode] = useState('layout'); // 'composition' | 'layout' | 'draw'
  const [slider, setSlider] = useState(20);
  const [counts, setCounts] = useState({ comp: 1, layout: 1, draw: 1 });

  const switchMode = (next) => {
    setReadMode(next);
    setCounts({ comp: 1, layout: 1, draw: 1 });
  };

  const handleSlide = (val) => {
    setSlider(val);
    setCounts((c) => ({
      comp: readMode === 'composition' ? c.comp + 1 : c.comp,
      layout: readMode === 'composition' || readMode === 'layout' ? c.layout + 1 : c.layout,
      draw: c.draw + 1,
    }));
  };

  const captions = {
    composition:
      'Đọc scroll/offset ở Composition (Modifier.offset(x = dp)): MỖI pixel kéo làm chạy lại CẢ 3 PHA (Composition + Layout + Draw) -> Rất dễ gây jank khi cuộn 60/120Hz!',
    layout:
      'Defer xuống Layout bằng lambda (Modifier.offset { IntOffset(x, 0) }): BỎ QUA HOÀN TOÀN Composition (giữ nguyên 1 lần ✓), chỉ chạy Layout & Draw!',
    draw:
      'Defer xuống Draw (Modifier.graphicsLayer { alpha = ... }): BỎ QUA CẢ Composition LẪN Layout (đều giữ 1 lần ✓), chỉ vẽ lại trên GPU -> Tối ưu nhất cho animation!',
  };

  const compHot = readMode === 'composition' && counts.comp > 1;
  const layoutHot = (readMode === 'composition' || readMode === 'layout') && counts.layout > 1;

  return (
    <>
      <div className={styles.toolbar}>
        <div className={styles.modePills} role="group" aria-label="Nơi đọc State trong Compose">
          <button
            type="button"
            className={`${styles.modeBtn} ${readMode === 'composition' ? styles.modeBtnDanger : ''}`}
            onClick={() => switchMode('composition')}
          >
            Composition: offset(x = dp)
          </button>
          <button
            type="button"
            className={`${styles.modeBtn} ${readMode === 'layout' ? styles.modeBtnGood : ''}`}
            onClick={() => switchMode('layout')}
          >
            Layout: offset &#123; IntOffset &#125;
          </button>
          <button
            type="button"
            className={`${styles.modeBtn} ${readMode === 'draw' ? styles.modeBtnGood : ''}`}
            onClick={() => switchMode('draw')}
          >
            Draw: graphicsLayer &#123; alpha &#125;
          </button>
        </div>
      </div>

      {/* Interactive Slider */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '0.75rem',
          padding: '0.6rem 0.85rem',
          borderRadius: '10px',
          background: 'var(--ifm-background-color)',
          border: '1px solid var(--ak-card-border)',
          marginBottom: '0.8rem',
        }}
      >
        <label htmlFor="compose-phase-slider" style={{ fontSize: '0.8rem', fontWeight: 700 }}>
          Kéo thanh cuộn / Animation ({slider}%):
        </label>
        <input
          id="compose-phase-slider"
          type="range"
          min="0"
          max="100"
          value={slider}
          onChange={(e) => handleSlide(Number(e.target.value))}
          style={{ flex: 1, minWidth: 160, accentColor: 'var(--ifm-color-primary)' }}
        />
        <div
          style={{
            width: 110,
            height: 28,
            borderRadius: 8,
            border: '1px dashed var(--ak-card-border)',
            position: 'relative',
            overflow: 'hidden',
            background: 'var(--ak-card-bg)',
          }}
        >
          <div
            style={{
              width: 34,
              height: 20,
              borderRadius: 6,
              background: 'var(--ifm-color-primary)',
              position: 'absolute',
              top: 3,
              left: 3,
              transform: readMode === 'draw' ? 'translateX(35px)' : `translateX(${(slider / 100) * 68}px)`,
              opacity: readMode === 'draw' ? Math.max(0.15, 1 - slider / 115) : 1,
              transition: 'transform 0.06s linear',
            }}
          />
        </div>
      </div>

      <div className={`${styles.caption} ${readMode === 'composition' ? styles.captionDanger : ''}`}>
        {captions[readMode]}
      </div>

      {/* 3 Phase Cards */}
      <div className={styles.factStrip}>
        <div
          className={styles.factChip}
          style={{
            padding: '0.75rem',
            borderColor: compHot ? 'rgba(239, 68, 68, 0.6)' : 'rgba(27, 156, 90, 0.5)',
          }}
        >
          <span className={styles.factLabel}>Pha 1 · Composition</span>
          <span className={`${styles.factVal} ${compHot ? styles.textDanger : styles.textGood}`}>
            {counts.comp} lần {readMode !== 'composition' ? '(BỎ QUA ✓)' : '(Chạy lại liên tục!)'}
          </span>
        </div>

        <div
          className={styles.factChip}
          style={{
            padding: '0.75rem',
            borderColor:
              readMode === 'draw'
                ? 'rgba(27, 156, 90, 0.5)'
                : layoutHot
                  ? 'rgba(245, 158, 11, 0.55)'
                  : 'var(--ak-card-border)',
          }}
        >
          <span className={styles.factLabel}>Pha 2 · Layout (Đo &amp; Đặt)</span>
          <span
            className={`${styles.factVal} ${
              readMode === 'draw' ? styles.textGood : layoutHot ? styles.textAmber : ''
            }`}
          >
            {counts.layout} lần {readMode === 'draw' ? '(BỎ QUA ✓)' : '(Cập nhật vị trí)'}
          </span>
        </div>

        <div className={styles.factChip} style={{ padding: '0.75rem', borderColor: 'rgba(59, 130, 246, 0.45)' }}>
          <span className={styles.factLabel}>Pha 3 · Drawing (Vẽ GPU)</span>
          <span className={styles.factVal} style={{ color: '#3b82f6' }}>
            {counts.draw} lần (Vẽ khung hình)
          </span>
        </div>
      </div>
    </>
  );
}

function SmartRecompositionTab() {
  const [stable, setStable] = useState(true);
  const [count, setCount] = useState(0);
  const [recomp, setRecomp] = useState({ parent: 1, counter: 1, heavyList: 1 });

  const bump = () => {
    setCount((c) => c + 1);
    setRecomp((r) => ({
      parent: r.parent + 1,
      counter: r.counter + 1,
      heavyList: stable ? r.heavyList : r.heavyList + 1,
    }));
  };

  const toggleStable = (next) => {
    setStable(next);
    setCount(0);
    setRecomp({ parent: 1, counter: 1, heavyList: 1 });
  };

  return (
    <>
      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          <div className={styles.modePills} role="group" aria-label="Tính ổn định của tham số">
            <button
              type="button"
              className={`${styles.modeBtn} ${stable ? styles.modeBtnGood : ''}`}
              onClick={() => toggleStable(true)}
            >
              @Immutable / ImmutableList (Skip ✓)
            </button>
            <button
              type="button"
              className={`${styles.modeBtn} ${!stable ? styles.modeBtnDanger : ''}`}
              onClick={() => toggleStable(false)}
            >
              Unstable (Instance mới mỗi lần!)
            </button>
          </div>
          <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={bump}>
            +1 Counter (count = {count})
          </button>
        </div>
      </div>

      <div className={`${styles.caption} ${!stable && count > 0 ? styles.captionDanger : ''}`}>
        {stable
          ? 'Khi bấm +1 Counter: Chỉ CounterText recompose! HeavyList nhận dữ liệu Stable không đổi nên Compose BỎ QUA (Skip) hoàn toàn (giữ nguyên 1 lần).'
          : 'Khi HeavyList nhận tham số Unstable bị tạo mới instance mỗi lần Parent chạy (và không được skip): bấm +1 Counter kéo theo recompose thừa cả danh sách nặng!'}
      </div>

      <div className={styles.factStrip}>
        <div className={styles.factChip} style={{ padding: '0.7rem' }}>
          <span className={styles.factLabel}>ParentScreen()</span>
          <span className={styles.factVal}>Recompose: {recomp.parent} lần</span>
        </div>
        <div className={styles.factChip} style={{ padding: '0.7rem', borderColor: 'rgba(59,130,246,0.5)' }}>
          <span className={styles.factLabel}>CounterText(count = {count})</span>
          <span className={styles.factVal} style={{ color: '#3b82f6' }}>
            Recompose: {recomp.counter} lần (Cần vẽ lại)
          </span>
        </div>
        <div
          className={styles.factChip}
          style={{
            padding: '0.7rem',
            borderColor: !stable && count > 0 ? 'rgba(239,68,68,0.6)' : 'rgba(27,156,90,0.55)',
          }}
        >
          <span className={styles.factLabel}>HeavyList(100 items)</span>
          <span className={`${styles.factVal} ${!stable && count > 0 ? styles.textDanger : styles.textGood}`}>
            {recomp.heavyList} lần {stable && count > 0 ? '(SKIPPED ✓)' : !stable && count > 0 ? '(RECOMPOSE THỪA!)' : ''}
          </span>
        </div>
      </div>
    </>
  );
}

export function ComposePhasesDemo() {
  const [tab, setTab] = useState('phases');

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>Tương tác trực quan · Jetpack Compose</span>
          <span className={styles.title}>
            3 Pha (Composition → Layout → Draw) &amp; Smart Recomposition Skipping
          </span>
        </div>

        <div className={styles.tabs} role="tablist" aria-label="Chọn mô phỏng Compose">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'phases'}
            className={`${styles.tabBtn} ${tab === 'phases' ? styles.tabBtnActive : ''}`}
            onClick={() => setTab('phases')}
          >
            1. Defer State Read (3 Pha)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'recomp'}
            className={`${styles.tabBtn} ${tab === 'recomp' ? styles.tabBtnActive : ''}`}
            onClick={() => setTab('recomp')}
          >
            2. Skipping &amp; Stability
          </button>
        </div>
      </div>

      {tab === 'phases' ? <ComposePhasesTab /> : <SmartRecompositionTab />}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   2. CUSTOM VIEW: TOUCH EVENT DISPATCH & INVALIDATE vs REQUESTLAYOUT
   ══════════════════════════════════════════════════════════════════ */

function TouchDispatchTab() {
  const [intercept, setIntercept] = useState(false);
  const [childConsume, setChildConsume] = useState(true);
  const [vgConsume, setVgConsume] = useState(false);

  let routeText = '';
  let winner = '';
  if (intercept) {
    winner = vgConsume ? 'ViewGroup (Chặn & Xử lý)' : 'Activity (Bubbled lên trên)';
    routeText = vgConsume
      ? 'Activity.dispatch → ViewGroup.dispatch → ViewGroup.onIntercept(TRUE!) → ViewGroup.onTouchEvent(true) ✓ (Child KHÔNG nhận được sự kiện!)'
      : 'Activity.dispatch → ViewGroup.dispatch → ViewGroup.onIntercept(TRUE!) → ViewGroup.onTouchEvent(false) → Activity.onTouchEvent()';
  } else if (childConsume) {
    winner = 'ChildView (Tiêu thụ sự kiện ✓)';
    routeText =
      'Activity.dispatch → ViewGroup.dispatch → onIntercept(false) → Child.dispatch → Child.onTouchEvent(true) ✓ (Dừng tại Child!)';
  } else if (vgConsume) {
    winner = 'ViewGroup (Nhận ngược chữ U từ Child)';
    routeText =
      'Activity.dispatch → ViewGroup.dispatch → onIntercept(false) → Child.onTouchEvent(false) ↩ quay ngược lên ViewGroup.onTouchEvent(true) ✓';
  } else {
    winner = 'Activity.onTouchEvent() (Cuối chuỗi chữ U)';
    routeText =
      'Đi xuống tới Child (false) ↩ quay ngược lên ViewGroup (false) ↩ quay về Activity.onTouchEvent()!';
  }

  return (
    <>
      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          <button
            type="button"
            className={`${styles.btn} ${intercept ? styles.btnAmber : ''}`}
            onClick={() => setIntercept((v) => !v)}
          >
            ViewGroup.onInterceptTouchEvent: {intercept ? 'TRUE (Chặn!)' : 'false'}
          </button>
          <button
            type="button"
            className={`${styles.btn} ${childConsume ? styles.btnPrimary : ''}`}
            disabled={intercept}
            onClick={() => setChildConsume((v) => !v)}
          >
            Child.onTouchEvent: {childConsume ? 'true (Xử lý)' : 'false'}
          </button>
          <button
            type="button"
            className={`${styles.btn} ${vgConsume ? styles.btnPrimary : ''}`}
            onClick={() => setVgConsume((v) => !v)}
          >
            ViewGroup.onTouchEvent: {vgConsume ? 'true (Xử lý)' : 'false'}
          </button>
        </div>
      </div>

      <div className={styles.caption}>
        <strong>Đường đi cú chạm ({winner}):</strong> {routeText}
      </div>

      <div className={styles.stageCard}>
        <svg className={styles.stageSvg} viewBox="0 0 640 218" role="img" aria-label="Sơ đồ chữ U của cơ chế phân phối sự kiện chạm Android Touch Event Dispatch">
          {/* Downward dispatch arrows (left column) */}
          <path d="M 190 54 L 190 88" className={styles.svgDashBlue} />
          {!intercept && <path d="M 190 130 L 190 162" className={styles.svgDashBlue} />}

          {/* Intercept shortcut */}
          {intercept && <path d="M 276 108 L 364 108" className={styles.svgDashAmber} />}

          {/* Child consume or bubble up */}
          {!intercept && (
            <path
              d="M 276 182 L 364 182"
              className={childConsume ? styles.svgDashGreen : styles.svgDashRed}
            />
          )}
          {!intercept && !childConsume && (
            <path d="M 450 162 L 450 130" className={styles.svgDashRed} />
          )}
          {((!intercept && !childConsume && !vgConsume) || (intercept && !vgConsume)) && (
            <path d="M 450 88 L 450 54" className={styles.svgDashRed} />
          )}

          {/* Row 1: Activity */}
          <rect x="86" y="16" width="208" height="38" rx="9" className={`${styles.svgCard} ${styles.svgBlue}`} />
          <text x="190" y="39" textAnchor="middle" className={styles.svgTitle}>
            Activity.dispatchTouchEvent()
          </text>
          <rect
            x="346"
            y="16"
            width="208"
            height="38"
            rx="9"
            className={`${styles.svgCard} ${
              (!intercept && !childConsume && !vgConsume) || (intercept && !vgConsume) ? styles.svgAmber : ''
            }`}
          />
          <text x="450" y="39" textAnchor="middle" className={styles.svgTitle}>
            Activity.onTouchEvent()
          </text>

          {/* Row 2: ViewGroup */}
          <rect
            x="86"
            y="88"
            width="208"
            height="42"
            rx="9"
            className={`${styles.svgCard} ${intercept ? styles.svgAmber : styles.svgBlue}`}
          />
          <text x="190" y="106" textAnchor="middle" className={styles.svgTitle}>
            ViewGroup.dispatch / onIntercept
          </text>
          <text x="190" y="121" textAnchor="middle" fontSize="8.5" fontWeight="800" fill={intercept ? '#f59e0b' : '#3b82f6'}>
            onIntercept = {intercept ? 'TRUE (Chặn sang phải!)' : 'false (Cho đi tiếp)'}
          </text>

          <rect
            x="346"
            y="88"
            width="208"
            height="42"
            rx="9"
            className={`${styles.svgCard} ${
              (intercept || !childConsume) && vgConsume ? styles.svgGreen : ''
            }`}
          />
          <text x="450" y="106" textAnchor="middle" className={styles.svgTitle}>
            ViewGroup.onTouchEvent()
          </text>
          <text x="450" y="121" textAnchor="middle" fontSize="8.5" fontWeight="700" fill={vgConsume ? '#22c55e' : 'var(--ak-text-muted)'}>
            return {String(vgConsume)}
          </text>

          {/* Row 3: Child View */}
          <rect
            x="86"
            y="162"
            width="208"
            height="40"
            rx="9"
            className={`${styles.svgCard} ${!intercept ? styles.svgBlue : ''}`}
            opacity={intercept ? 0.35 : 1}
          />
          <text x="190" y="186" textAnchor="middle" className={styles.svgTitle}>
            ChildView.dispatchTouchEvent()
          </text>

          <rect
            x="346"
            y="162"
            width="208"
            height="40"
            rx="9"
            className={`${styles.svgCard} ${!intercept ? (childConsume ? styles.svgGreen : styles.svgRed) : ''}`}
            opacity={intercept ? 0.35 : 1}
          />
          <text x="450" y="180" textAnchor="middle" className={styles.svgTitle}>
            ChildView.onTouchEvent()
          </text>
          <text
            x="450"
            y="194"
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="800"
            fill={intercept ? 'var(--ak-text-muted)' : childConsume ? '#22c55e' : '#ef4444'}
          >
            {intercept ? 'Không nhận được' : childConsume ? 'return true (Xong ✓)' : 'return false (Đẩy ngược ↑)'}
          </text>
        </svg>
      </div>
    </>
  );
}

function InvalidateVsRequestLayoutTab() {
  const [action, setAction] = useState('invalidate'); // 'invalidate' | 'requestLayout'
  const [progress, setProgress] = useState(65);
  const [heightPx, setHeightPx] = useState(14);

  const triggerInvalidate = () => {
    setAction('invalidate');
    setProgress((p) => (p >= 90 ? 25 : p + 25));
  };

  const triggerRequestLayout = () => {
    setAction('requestLayout');
    setHeightPx((h) => (h === 14 ? 26 : 14));
  };

  const runsMeasure = action === 'requestLayout';

  return (
    <>
      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          <button
            type="button"
            className={`${styles.btn} ${action === 'invalidate' ? styles.btnPrimary : ''}`}
            onClick={triggerInvalidate}
          >
            Đổi % progress → invalidate()
          </button>
          <button
            type="button"
            className={`${styles.btn} ${action === 'requestLayout' ? styles.btnAmber : ''}`}
            onClick={triggerRequestLayout}
          >
            Đổi chiều cao View → requestLayout()
          </button>
        </div>
      </div>

      <div className={`${styles.caption} ${runsMeasure ? styles.captionAmber : ''}`}>
        {runsMeasure
          ? 'requestLayout(): Kích thước mong muốn đổi (14px ↔ 26px) -> Buộc chạy lại TỪ ĐẦU toàn bộ Measure → Layout → Draw (tốn CPU hơn nếu gọi liên tục trong animation).'
          : 'invalidate(): Kích thước khung giữ nguyên, chỉ đổi độ dài thanh màu bên trong -> Bỏ qua Measure & Layout, chạy thẳng onDraw()!'}
      </div>

      {/* Live Preview of ProgressStrip */}
      <div
        style={{
          padding: '0.85rem 1rem',
          borderRadius: '10px',
          background: 'var(--ifm-background-color)',
          border: '1px solid var(--ak-card-border)',
          marginBottom: '0.8rem',
        }}
      >
        <div
          style={{
            height: heightPx,
            borderRadius: 999,
            background: 'rgba(148, 163, 184, 0.25)',
            overflow: 'hidden',
            transition: 'height 0.28s ease',
          }}
        >
          <div
            style={{
              width: `${progress}%`,
              height: '100%',
              borderRadius: 999,
              background: 'var(--ifm-color-primary)',
              transition: 'width 0.28s ease',
            }}
          />
        </div>
      </div>

      <div className={styles.factStrip}>
        <div className={styles.factChip} style={{ borderColor: runsMeasure ? '#f59e0b' : 'rgba(27,156,90,0.45)' }}>
          <span className={styles.factLabel}>1. onMeasure()</span>
          <span className={`${styles.factVal} ${runsMeasure ? styles.textAmber : styles.textGood}`}>
            {runsMeasure ? 'CHẠY LẠI ↻' : 'Bỏ qua ✓'}
          </span>
        </div>
        <div className={styles.factChip} style={{ borderColor: runsMeasure ? '#f59e0b' : 'rgba(27,156,90,0.45)' }}>
          <span className={styles.factLabel}>2. onLayout()</span>
          <span className={`${styles.factVal} ${runsMeasure ? styles.textAmber : styles.textGood}`}>
            {runsMeasure ? 'CHẠY LẠI ↻' : 'Bỏ qua ✓'}
          </span>
        </div>
        <div className={styles.factChip} style={{ borderColor: '#3b82f6' }}>
          <span className={styles.factLabel}>3. onDraw()</span>
          <span className={styles.factVal} style={{ color: '#3b82f6' }}>
            Vẽ lại Canvas
          </span>
        </div>
      </div>
    </>
  );
}

export function TouchDispatchAndMeasureDemo() {
  const [tab, setTab] = useState('touch');

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>Mô phỏng tương tác · Custom View</span>
          <span className={styles.title}>
            Cơ chế Touch Event Dispatch (Chữ U) &amp; invalidate() vs requestLayout()
          </span>
        </div>

        <div className={styles.tabs} role="tablist" aria-label="Chọn mô phỏng Custom View">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'touch'}
            className={`${styles.tabBtn} ${tab === 'touch' ? styles.tabBtnActive : ''}`}
            onClick={() => setTab('touch')}
          >
            1. Touch Event Dispatch
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'update'}
            className={`${styles.tabBtn} ${tab === 'update' ? styles.tabBtnActive : ''}`}
            onClick={() => setTab('update')}
          >
            2. invalidate vs requestLayout
          </button>
        </div>
      </div>

      {tab === 'touch' ? <TouchDispatchTab /> : <InvalidateVsRequestLayoutTab />}
    </div>
  );
}

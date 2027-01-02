import React, { useEffect, useState } from 'react';
import styles from '../android-core/activityFragmentVisuals.module.css';

/* ══════════════════════════════════════════════════════════════════
   1. UDF ONE-SHOT EVENT TRAP SIMULATOR (ui-state-events.md)
   ══════════════════════════════════════════════════════════════════ */

const EVENT_STRATEGIES = {
  shared0: {
    id: 'shared0',
    label: 'SharedFlow (replay=0)',
    tone: 'danger',
    steps: [
      {
        title: '1. UI đang mở · Bấm Đặt hàng',
        uiVisible: true,
        resultBanner: null,
        stored: 'Không lưu (replay=0)',
        caption: 'User bấm "Thanh toán". Request đang chạy ngầm trên ViewModel.',
      },
      {
        title: '2. Đưa App xuống nền (STOPPED)',
        uiVisible: false,
        resultBanner: null,
        stored: '0 collector đang lắng nghe',
        caption: 'User bấm Home nghe điện thoại -> repeatOnLifecycle(STARTED) hủy collector.',
      },
      {
        title: '3. Server trả về Thành công!',
        uiVisible: false,
        resultBanner: 'LOST',
        stored: 'ĐÃ RƠI MẤT! (0 subscriber)',
        caption: 'LỖI MẤT EVENT: ViewModel emit(Confirmed) khi không có subscriber và replay=0 -> Event bốc hơi mãi mãi!',
      },
      {
        title: '4. Mở lại App (STARTED)',
        uiVisible: true,
        resultBanner: 'LOST',
        stored: 'Trống (Không có gì để hiện)',
        caption: 'User quay lại app nhưng KHÔNG thấy thông báo xác nhận đơn hàng nào dù tiền đã trừ!',
      },
      {
        title: '5. ↻ Xoay màn hình',
        uiVisible: true,
        resultBanner: 'LOST',
        stored: 'Trống',
        caption: 'Event đã mất từ bước 3 -> Màn hình vẫn kẹt hoặc không phản hồi kết quả giao dịch.',
      },
    ],
  },
  shared1: {
    id: 'shared1',
    label: 'SharedFlow (replay=1)',
    tone: 'amber',
    steps: [
      {
        title: '1. UI đang mở · Bấm Đặt hàng',
        uiVisible: true,
        resultBanner: null,
        stored: 'replayCache = []',
        caption: 'User bấm "Thanh toán". Request đang chạy trên ViewModel.',
      },
      {
        title: '2. Đưa App xuống nền (STOPPED)',
        uiVisible: false,
        resultBanner: null,
        stored: 'replayCache = []',
        caption: 'UI tạm xuống nền, collector bị hủy.',
      },
      {
        title: '3. Server trả về Thành công!',
        uiVisible: false,
        resultBanner: null,
        stored: 'replayCache = [Confirmed #99]',
        caption: 'ViewModel emit(Confirmed #99). Nhờ replay=1 nên giá trị được giữ lại trong cache.',
      },
      {
        title: '4. Mở lại App (STARTED)',
        uiVisible: true,
        resultBanner: 'OK',
        stored: 'replayCache = [Confirmed #99] (CHƯA XÓA!)',
        caption: 'Collector mới nhận được Confirmed #99 và hiện Snackbar / Điều hướng thành công... nhưng replayCache vẫn giữ nguyên nó!',
      },
      {
        title: '5. ↻ Xoay màn hình',
        uiVisible: true,
        resultBanner: 'DUPLICATE',
        stored: 'replayCache = [Confirmed #99] (PHÁT LẠI!)',
        caption: 'LỖI PHÁT LẶP: Xoay màn hình tạo collector mới -> replay=1 bắn lại Confirmed #99 lần 2 (hiện lại Snackbar / mở trùng màn xác nhận)!',
      },
    ],
  },
  stateAck: {
    id: 'stateAck',
    label: 'UI State + onConsumed(id) (Chuẩn)',
    tone: 'good',
    steps: [
      {
        title: '1. UI đang mở · Bấm Đặt hàng',
        uiVisible: true,
        resultBanner: null,
        stored: 'state = Submitting',
        caption: 'User bấm "Thanh toán". UiState chuyển sang Submitting.',
      },
      {
        title: '2. Đưa App xuống nền (STOPPED)',
        uiVisible: false,
        resultBanner: null,
        stored: 'state = Submitting',
        caption: 'UI xuống nền, collector tạm hủy an toàn.',
      },
      {
        title: '3. Server trả về Thành công!',
        uiVisible: false,
        resultBanner: null,
        stored: 'state = Confirmed(orderId=#99, shown=false)',
        caption: 'Kết quả được ghi thẳng vào StateFlow (UiState) kèm ID ổn định -> KHÔNG BAO GIỜ RƠI MẤT!',
      },
      {
        title: '4. Mở lại App (STARTED)',
        uiVisible: true,
        resultBanner: 'OK',
        stored: 'UI xử lý xong → gọi onEventConsumed(#99)',
        caption: 'User mở lại App: UI thấy Confirmed(#99), hiển thị xác nhận rồi gọi onEventConsumed(#99) để đánh dấu đã xử lý!',
      },
      {
        title: '5. ↻ Xoay màn hình',
        uiVisible: true,
        resultBanner: 'CLEAN',
        stored: 'shown = true (Không phát lại!)',
        caption: 'HOÀN HẢO: Xoay màn hình tạo lại UI nhưng trạng thái đã được xác nhận xử lý -> Không mất event, không phát lặp!',
      },
    ],
  },
};

export function UdfEventFlowDemo() {
  const [strategyId, setStrategyId] = useState('shared0');
  const [step, setStep] = useState(0);

  const strategy = EVENT_STRATEGIES[strategyId];
  const current = strategy.steps[step];
  const isBug = current.resultBanner === 'LOST' || current.resultBanner === 'DUPLICATE';

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>Mô phỏng tương tác · Event Delivery</span>
          <span className={styles.title}>
            Kịch bản kết quả trả về lúc App ở nền + Xoay màn hình: SharedFlow vs UI State
          </span>
        </div>

        <div className={styles.tabs} role="tablist" aria-label="Chọn cách truyền UI Event">
          {Object.values(EVENT_STRATEGIES).map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={strategyId === s.id}
              className={`${styles.tabBtn} ${strategyId === s.id ? styles.tabBtnActive : ''}`}
              onClick={() => {
                setStrategyId(s.id);
                setStep(0);
              }}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.stepBar}>
        {strategy.steps.map((st, idx) => (
          <button
            key={st.title}
            type="button"
            className={`${styles.stepChip} ${step === idx ? styles.stepChipActive : ''}`}
            onClick={() => setStep(idx)}
          >
            <span className={styles.stepChipNum}>Bước {idx + 1}</span>
            <span>{st.title.replace(/^\d+\.\s*/, '')}</span>
          </button>
        ))}
      </div>

      <div className={`${styles.caption} ${isBug ? styles.captionDanger : ''}`}>
        <strong>{current.title}:</strong> {current.caption}
      </div>

      <div className={styles.factStrip}>
        <div className={styles.factChip}>
          <span className={styles.factLabel}>Trạng thái màn hình (UI)</span>
          <span className={styles.factVal}>
            {current.uiVisible ? 'Đang hiển thị (STARTED)' : 'Ở nền (STOPPED · 0 collector)'}
          </span>
        </div>
        <div className={styles.factChip}>
          <span className={styles.factLabel}>Bộ đệm / State trong ViewModel</span>
          <span className={`${styles.factVal} ${isBug ? styles.textDanger : styles.textGood}`}>
            {current.stored}
          </span>
        </div>
        <div className={styles.factChip}>
          <span className={styles.factLabel}>Trải nghiệm người dùng</span>
          <span
            className={`${styles.factVal} ${
              isBug
                ? styles.textDanger
                : current.resultBanner === 'OK' || current.resultBanner === 'CLEAN'
                  ? styles.textGood
                  : ''
            }`}
          >
            {current.resultBanner === 'LOST'
              ? '✕ MẤT THÔNG BÁO ĐƠN HÀNG!'
              : current.resultBanner === 'DUPLICATE'
                ? '✕ HIỆN LẶP LẠI LẦN 2!'
                : current.resultBanner === 'OK'
                  ? '✓ Hiển thị xác nhận đúng 1 lần'
                  : current.resultBanner === 'CLEAN'
                    ? '✓ Sạch sẽ, không lặp sau xoay!'
                    : 'Đang chờ kết quả...'}
          </span>
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   2. SEARCH RACE CONDITION DEMO (mvvm-vs-mvi.md)
   ══════════════════════════════════════════════════════════════════ */

export function SearchRaceConditionDemo() {
  const [useVersion, setUseVersion] = useState(false);
  const [clock, setClock] = useState(0);
  const [playing, setPlaying] = useState(false);

  const TOTAL = 1700;

  useEffect(() => {
    if (!playing) return undefined;
    let raf;
    let last = performance.now();
    const tick = (now) => {
      const dt = Math.min(50, now - last);
      last = now;
      setClock((c) => {
        if (c + dt >= TOTAL) {
          setPlaying(false);
          return TOTAL;
        }
        return c + dt;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const startRace = (nextUseVersion = useVersion) => {
    setUseVersion(nextUseVersion);
    setClock(0);
    setPlaying(true);
  };

  // Query A starts at 100ms, finishes LATE at 1500ms
  // Query B starts at 320ms, finishes EARLY at 820ms
  const bDone = clock >= 820;
  const aDone = clock >= 1500;
  const queryInBox = clock >= 320 ? 'B' : clock >= 100 ? 'A' : '';

  let uiShown = 'Chưa có kết quả';
  let staleBug = false;
  if (aDone && !useVersion) {
    uiShown = 'Kết quả của "A" (SAI! Ô search đang là "B"!)';
    staleBug = true;
  } else if (bDone) {
    uiShown = 'Kết quả của "B" ✓';
  } else if (clock > 100) {
    uiShown = 'Đang tìm...';
  }

  const xPos = (ms) => 118 + (ms / TOTAL) * 484;

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>Hoạt ảnh Race Condition · Mục 2 &amp; 3</span>
          <span className={styles.title}>
            Response cũ (&quot;A&quot;) về chậm ghi đè kết quả mới (&quot;B&quot;) &amp; Cách chống bằng Version
          </span>
        </div>

        <div className={styles.modePills} role="group" aria-label="Chọn cách chống race condition">
          <button
            type="button"
            className={`${styles.modeBtn} ${!useVersion ? styles.modeBtnDanger : ''}`}
            onClick={() => startRace(false)}
          >
            Không check version (Lỗi!)
          </button>
          <button
            type="button"
            className={`${styles.modeBtn} ${useVersion ? styles.modeBtnGood : ''}`}
            onClick={() => startRace(true)}
          >
            Reducer check version (Chuẩn)
          </button>
        </div>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={() => startRace(useVersion)}
          >
            ▶ Chạy cuộc đua: Gõ &quot;A&quot; → Gõ nhanh &quot;B&quot;
          </button>
        </div>
        <span className={`${styles.badge} ${staleBug ? styles.badgeRed : bDone ? styles.badgeGreen : styles.badgeBlue}`}>
          Ô tìm kiếm: &quot;{queryInBox || '—'}&quot; · UI đang hiện: {uiShown}
        </span>
      </div>

      <div className={`${styles.caption} ${staleBug ? styles.captionDanger : ''}`}>
        {aDone
          ? useVersion
            ? 'Response "A" (version = 1) về chậm ở 1500ms, nhưng state hiện tại là version = 2 -> Reducer BỎ QUA kết quả cũ, UI giữ nguyên kết quả đúng của "B"!'
            : 'LỖI RACE CONDITION: Response "B" về sớm ở 820ms, nhưng Response "A" về chậm ở 1500ms đã ghi đè lên UI -> User gõ "B" mà màn hình lại hiện "A"!'
          : 'Bấm "▶ Chạy cuộc đua" để xem Request A (mạng chậm 1.4s) về sau Request B (nhanh 0.5s).'}
      </div>

      <div className={styles.stageCard}>
        <svg className={styles.stageSvg} viewBox="0 0 640 162" role="img" aria-label="Hoạt ảnh cuộc đua 2 request tìm kiếm A và B">
          {/* Row 1: Request A (slow) */}
          <text x="18" y="48" className={styles.svgTitle}>
            Req &quot;A&quot; (v1)
          </text>
          <line x1="118" y1="44" x2="602" y2="44" stroke="var(--ak-card-border)" strokeDasharray="4 3" />
          {clock >= 100 && (
            <g>
              <rect
                x={xPos(100)}
                y="28"
                width={Math.max(16, xPos(Math.min(clock, 1500)) - xPos(100))}
                height="30"
                rx="8"
                fill={aDone ? (useVersion ? 'rgba(148,163,184,0.22)' : 'rgba(239,68,68,0.24)') : 'rgba(245,158,11,0.2)'}
                stroke={aDone ? (useVersion ? '#94a3b8' : '#ef4444') : '#f59e0b'}
                strokeWidth="1.6"
              />
              <text
                x={xPos(100) + 10}
                y="47"
                fontSize="8.8"
                fontWeight="800"
                fill={aDone ? (useVersion ? '#94a3b8' : '#ef4444') : '#f59e0b'}
              >
                {aDone
                  ? useVersion
                    ? 'v1 != v2 → BỎ QUA (Stale) ✓'
                    : 'Về trễ → GHI ĐÈ UI THÀNH "A"! ✕'
                  : 'Mạng chậm (1.4s)...'}
              </text>
            </g>
          )}

          {/* Row 2: Request B (fast) */}
          <text x="18" y="106" className={styles.svgTitle}>
            Req &quot;B&quot; (v2)
          </text>
          <line x1="118" y1="102" x2="602" y2="102" stroke="var(--ak-card-border)" strokeDasharray="4 3" />
          {clock >= 320 && (
            <g>
              <rect
                x={xPos(320)}
                y="86"
                width={Math.max(16, xPos(Math.min(clock, 820)) - xPos(320))}
                height="30"
                rx="8"
                fill="rgba(27,156,90,0.24)"
                stroke="#22c55e"
                strokeWidth="1.6"
              />
              <text x={xPos(320) + 10} y="105" fontSize="8.8" fontWeight="800" fill="#22c55e">
                {bDone ? 'Về sớm (v2) → Hiện "B" ✓' : 'Đang gọi...'}
              </text>
            </g>
          )}

          <line x1={xPos(clock)} y1="16" x2={xPos(clock)} y2="138" stroke="var(--ifm-color-primary)" strokeWidth="2" />
          <text x="602" y="150" textAnchor="end" fontSize="9" fontWeight="700" fill="var(--ak-text-muted)">
            {Math.round(clock)}ms
          </text>
        </svg>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   3. GRADLE MODULARIZATION BUILD IMPACT GRAPH (modularization.md)
   ══════════════════════════════════════════════════════════════════ */

const MOD_IMPACTS = {
  splitApi: {
    editData: {
      recompiled: ['data:orders', 'app'],
      time: '~4 giây',
      caption:
        'Tách :core:orders-api: Sửa logic Room/Retrofit bên trong :data:orders KHÔNG làm biên dịch lại :feature:checkout hay :feature:catalog! Gradle tái sử dụng build cache cho toàn bộ feature.',
    },
    editApi: {
      recompiled: ['core:orders-api', 'data:orders', 'feature:checkout', 'app'],
      time: '~11 giây',
      caption:
        'Đổi interface public trong :core:orders-api (ABI change): Các module trực tiếp phụ thuộc contract đó (:data:orders, :feature:checkout) phải compile lại, nhưng :feature:catalog vẫn giữ nguyên UP-TO-DATE!',
    },
    editCheckout: {
      recompiled: ['feature:checkout', 'app'],
      time: '~3 giây',
      caption:
        'Sửa UI trong :feature:checkout: Chỉ compile lại đúng :feature:checkout và liên kết :app. Mọi module khác đều UP-TO-DATE!',
    },
  },
  coupled: {
    editData: {
      recompiled: ['data:orders', 'feature:checkout', 'feature:catalog', 'app'],
      time: '~18 giây (Chậm gấp 4.5x!)',
      caption:
        'KHÔNG tách :api (feature phụ thuộc thẳng :data hoặc dùng api()): Sửa 1 dòng private/public ở :data kéo theo compile lại hàng loạt feature phía trên (ABI ripple)!',
    },
    editApi: {
      recompiled: ['core:orders-api', 'data:orders', 'feature:checkout', 'feature:catalog', 'app'],
      time: '~20 giây',
      caption: 'Graph dính chặt khiến 1 thay đổi nhỏ lan truyền biên dịch toàn bộ cây module.',
    },
    editCheckout: {
      recompiled: ['feature:checkout', 'app'],
      time: '~4 giây',
      caption: 'Sửa trong lá :feature:checkout ít ảnh hưởng hơn, nhưng thay đổi ở tầng dưới sẽ làm chậm cả team.',
    },
  },
};

export function ModularizationGraphDemo() {
  const [arch, setArch] = useState('splitApi'); // 'splitApi' | 'coupled'
  const [editTarget, setEditTarget] = useState('editData');

  const impact = MOD_IMPACTS[arch][editTarget];
  const isHot = (id) => impact.recompiled.includes(id);

  const nodes = [
    { id: 'app', x: 256, y: 18, w: 128, label: ':app', sub: 'Composition Root' },
    { id: 'feature:checkout', x: 52, y: 98, w: 156, label: ':feature:checkout', sub: 'UI Checkout' },
    { id: 'feature:catalog', x: 432, y: 98, w: 156, label: ':feature:catalog', sub: 'UI Catalog' },
    { id: 'data:orders', x: 242, y: 98, w: 156, label: ':data:orders', sub: 'Room + Retrofit Impl' },
    { id: 'core:orders-api', x: 226, y: 186, w: 188, label: ':core:orders-api', sub: 'Interface & Pure Model' },
  ];

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>Biểu đồ tác động Build · Mục 1 &amp; 4</span>
          <span className={styles.title}>
            Vì sao tách :api / :impl giúp tăng tốc Incremental Build của Gradle?
          </span>
        </div>

        <div className={styles.modePills} role="group" aria-label="Chọn kiểu phụ thuộc module">
          <button
            type="button"
            className={`${styles.modeBtn} ${arch === 'splitApi' ? styles.modeBtnGood : ''}`}
            onClick={() => setArch('splitApi')}
          >
            Tách :api / :impl (Chuẩn)
          </button>
          <button
            type="button"
            className={`${styles.modeBtn} ${arch === 'coupled' ? styles.modeBtnDanger : ''}`}
            onClick={() => setArch('coupled')}
          >
            Phụ thuộc thẳng :data (Chậm)
          </button>
        </div>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          <button
            type="button"
            className={`${styles.btn} ${editTarget === 'editData' ? styles.btnPrimary : ''}`}
            onClick={() => setEditTarget('editData')}
          >
            Sửa code :data:orders
          </button>
          <button
            type="button"
            className={`${styles.btn} ${editTarget === 'editApi' ? styles.btnAmber : ''}`}
            onClick={() => setEditTarget('editApi')}
          >
            Đổi interface :core:orders-api
          </button>
          <button
            type="button"
            className={`${styles.btn} ${editTarget === 'editCheckout' ? styles.btnPrimary : ''}`}
            onClick={() => setEditTarget('editCheckout')}
          >
            Sửa UI :feature:checkout
          </button>
        </div>
        <span className={`${styles.badge} ${arch === 'coupled' && editTarget === 'editData' ? styles.badgeRed : styles.badgeGreen}`}>
          Compile lại: {impact.recompiled.length}/5 module ({impact.time})
        </span>
      </div>

      <div className={`${styles.caption} ${arch === 'coupled' && editTarget === 'editData' ? styles.captionDanger : ''}`}>
        {impact.caption}
      </div>

      <div className={styles.stageCard}>
        <svg className={styles.stageSvg} viewBox="0 0 640 248" role="img" aria-label="Biểu đồ phụ thuộc Gradle module cho thấy phạm vi biên dịch lại">
          {/* Edges */}
          <line x1="320" y1="62" x2="130" y2="98" stroke="var(--ak-card-border)" strokeWidth="1.8" />
          <line x1="320" y1="62" x2="320" y2="98" stroke="var(--ak-card-border)" strokeWidth="1.8" />
          <line x1="320" y1="62" x2="510" y2="98" stroke="var(--ak-card-border)" strokeWidth="1.8" />

          {arch === 'splitApi' ? (
            <>
              <line x1="130" y1="146" x2="290" y2="186" stroke="#22c55e" strokeWidth="2" />
              <line x1="320" y1="146" x2="320" y2="186" stroke="#22c55e" strokeWidth="2" />
            </>
          ) : (
            <>
              <line x1="208" y1="122" x2="242" y2="122" stroke="#ef4444" strokeWidth="2.4" strokeDasharray="4 3" />
              <line x1="432" y1="122" x2="398" y2="122" stroke="#ef4444" strokeWidth="2.4" strokeDasharray="4 3" />
              <line x1="320" y1="146" x2="320" y2="186" stroke="#ef4444" strokeWidth="2" />
            </>
          )}

          {nodes.map((n) => {
            const hot = isHot(n.id);
            return (
              <g key={n.id}>
                <rect
                  x={n.x}
                  y={n.y}
                  width={n.w}
                  height="46"
                  rx="10"
                  className={`${styles.svgCard} ${hot ? styles.svgAmber : styles.svgGreen}`}
                />
                <text x={n.x + n.w / 2} y={n.y + 19} textAnchor="middle" fontSize="10" fontWeight="800" fill="var(--ifm-font-color-base)">
                  {n.label}
                </text>
                <text
                  x={n.x + n.w / 2}
                  y={n.y + 35}
                  textAnchor="middle"
                  fontSize="8.2"
                  fontWeight="700"
                  fill={hot ? '#f59e0b' : '#22c55e'}
                >
                  {hot ? '↻ Phải compile lại!' : '✓ UP-TO-DATE (Cache)'}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

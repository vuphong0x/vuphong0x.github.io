import React, { useState } from 'react';
import styles from './activityFragmentVisuals.module.css';

const SCENARIOS = [
  {
    id: 'active',
    label: 'Đang mở App (A)',
    short: 'Foreground',
    phoneView: 'A',
    stateNode: 'RESUMED',
    activityAlive: true,
    activityVersion: 1,
    vmAlive: true,
    bundleSaved: false,
    tone: 'good',
    callbacks: ['A.onCreate()', 'A.onStart()', 'A.onResume()'],
    caption:
      'Activity A đang ở Foreground (RESUMED), nhận thao tác chạm. ViewModel giữ count = 42 trên RAM.',
  },
  {
    id: 'alertDialog',
    label: 'Mở AlertDialog (thuộc A)',
    short: 'AlertDialog',
    phoneView: 'ALERT',
    stateNode: 'RESUMED',
    activityAlive: true,
    activityVersion: 1,
    vmAlive: true,
    bundleSaved: false,
    tone: 'good',
    callbacks: ['KHÔNG gọi onPause()! (A vẫn RESUMED)'],
    caption:
      'Bẫy kinh điển: AlertDialog thuộc chính cửa sổ của Activity A nên A KHÔNG gọi onPause() và vẫn giữ trạng thái RESUMED!',
  },
  {
    id: 'translucentB',
    label: 'Mở Activity B (Dialog/Trong suốt)',
    short: 'Translucent B',
    phoneView: 'TRANSLUCENT_B',
    stateNode: 'PAUSED',
    activityAlive: true,
    activityVersion: 1,
    vmAlive: true,
    bundleSaved: false,
    tone: 'amber',
    callbacks: ['A.onPause()', 'B.onCreate()', 'B.onStart()', 'B.onResume()'],
    caption:
      'Activity B trong suốt đè lên nhưng A vẫn nhìn thấy một phần bên dưới -> A chỉ dừng ở onPause(), KHÔNG gọi onStop()!',
  },
  {
    id: 'fullB',
    label: 'Mở Activity B (Toàn màn hình)',
    short: 'A → B Full',
    phoneView: 'FULL_B',
    stateNode: 'STOPPED',
    activityAlive: true,
    activityVersion: 1,
    vmAlive: true,
    bundleSaved: true,
    tone: 'good',
    callbacks: ['A.onPause()', 'B.onCreate()', 'B.onStart()', 'B.onResume()', 'A.onStop()', 'A.onSaveInstanceState()'],
    caption:
      'Thứ tự chuẩn khi A mở B toàn màn hình: A phải xong onPause() thì B mới khởi chạy; chỉ sau khi B đã onResume() thì A mới onStop() rồi onSaveInstanceState() (API 28+).',
  },
  {
    id: 'home',
    label: 'Bấm Home (Xuống nền)',
    short: 'Home',
    phoneView: 'HOME',
    stateNode: 'STOPPED',
    activityAlive: true,
    activityVersion: 1,
    vmAlive: true,
    bundleSaved: true,
    tone: 'amber',
    callbacks: ['A.onPause()', 'A.onStop()', 'A.onSaveInstanceState()'],
    caption:
      'Đưa app về nền: từ Android 9 (API 28+), onSaveInstanceState() luôn chạy SAU onStop() để cất gọn trạng thái UI lên OS Bundle phòng khi bị kill process.',
  },
  {
    id: 'rotate',
    label: '↻ Xoay màn hình',
    short: 'Rotation',
    phoneView: 'ROTATED',
    stateNode: 'RESUMED',
    activityAlive: true,
    activityVersion: 2,
    vmAlive: true,
    bundleSaved: true,
    tone: 'good',
    callbacks: ['onPause()', 'onStop()', 'onSaveInstanceState()', 'onDestroy()', '→ onCreate(#2)', 'onStart()', 'onResume()'],
    caption:
      'Configuration Change: Activity A bị hủy và dựng lại bản #2 để nạp resource mới, nhưng ViewModel (count = 42) sống sót nguyên vẹn trong ViewModelStore!',
  },
  {
    id: 'processDeath',
    label: '💥 Process Death (OS Kill)',
    short: 'OS Kill',
    phoneView: 'DEAD',
    stateNode: 'KILLED',
    activityAlive: false,
    activityVersion: 1,
    vmAlive: false,
    bundleSaved: true,
    tone: 'danger',
    callbacks: ['Process bị LMK kill ở nền!', 'KHÔNG gọi onDestroy()!', 'Mở lại -> khôi phục từ SavedStateHandle'],
    caption:
      'Process Death: toàn bộ RAM (Activity, ViewModel, Singleton) bị xóa sạch mà KHÔNG gọi onDestroy(). Chỉ dữ liệu đã lưu trong SavedStateHandle / Bundle (và Room/DataStore) còn sống!',
  },
  {
    id: 'finish',
    label: '◀ Bấm Back (finish)',
    short: 'finish()',
    phoneView: 'CLOSED',
    stateNode: 'DESTROYED',
    activityAlive: false,
    activityVersion: 1,
    vmAlive: false,
    bundleSaved: false,
    tone: 'danger',
    callbacks: ['A.onPause()', 'A.onStop()', 'A.onDestroy()', 'ViewModel.onCleared()'],
    caption:
      'User chủ động thoát (Back / finish()): onSaveInstanceState() KHÔNG chạy, Activity hủy hẳn và ViewModel gọi onCleared() để hủy viewModelScope.',
  },
];

const STATE_NODES = [
  { id: 'CREATED', x: 38, label: 'CREATED' },
  { id: 'STARTED', x: 108, label: 'STARTED' },
  { id: 'RESUMED', x: 180, label: 'RESUMED' },
  { id: 'PAUSED', x: 252, label: 'PAUSED' },
  { id: 'STOPPED', x: 322, label: 'STOPPED' },
  { id: 'DESTROYED', x: 392, label: 'DESTROY' },
];

export function LifecycleSimulatorDemo() {
  const [scenarioId, setScenarioId] = useState('active');
  const current = SCENARIOS.find((s) => s.id === scenarioId) || SCENARIOS[0];

  const activeNodeId = current.stateNode === 'KILLED' ? 'DESTROYED' : current.stateNode;

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>Mô phỏng tương tác · Mục 1, 2, 4 &amp; 5</span>
          <span className={styles.title}>
            Thử các tình huống thực tế với Activity A: Lifecycle, ViewModel &amp; SavedStateHandle
          </span>
        </div>
        <span
          className={`${styles.badge} ${
            current.tone === 'danger'
              ? styles.badgeRed
              : current.tone === 'amber'
                ? styles.badgeAmber
                : styles.badgeGreen
          }`}
        >
          State A: {current.stateNode}
        </span>
      </div>

      {/* Action Buttons */}
      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          {SCENARIOS.map((sc) => {
            const isSelected = sc.id === scenarioId;
            return (
              <button
                key={sc.id}
                type="button"
                className={`${styles.btn} ${
                  isSelected
                    ? sc.tone === 'danger'
                      ? styles.btnDanger
                      : styles.btnPrimary
                    : ''
                }`}
                onClick={() => setScenarioId(sc.id)}
              >
                {sc.label}
              </button>
            );
          })}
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

      <div className={styles.phoneSplit}>
        {/* ═══ LEFT: MINI ANDROID PHONE ═══ */}
        <div className={styles.phoneWrap}>
          <span className={styles.phoneLabel}>
            {current.phoneView === 'ROTATED' ? 'Điện thoại (Đã xoay ↻)' : 'Màn hình điện thoại'}
          </span>
          <div
            className={styles.phoneBezel}
            style={
              current.phoneView === 'ROTATED'
                ? { borderColor: 'var(--ifm-color-primary)' }
                : current.phoneView === 'DEAD'
                  ? { borderColor: '#ef4444' }
                  : undefined
            }
          >
            <div className={styles.phoneNotch} />
            <div className={styles.phoneScreen}>
              {/* Activity A base screen */}
              {(current.phoneView === 'A' ||
                current.phoneView === 'ALERT' ||
                current.phoneView === 'TRANSLUCENT_B' ||
                current.phoneView === 'ROTATED') && (
                <div
                  className={`${styles.screenCard} ${styles.screenA}`}
                  style={{ opacity: current.phoneView === 'TRANSLUCENT_B' ? 0.55 : 1 }}
                >
                  <div className={styles.screenTitle}>
                    <span>Activity A</span>
                    <span className={`${styles.badge} ${styles.badgeBlue}`}>
                      #{current.activityVersion}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--ifm-font-color-base)', fontWeight: 700 }}>
                    ViewModel count = 42
                  </div>
                  <div style={{ fontSize: '0.67rem', color: 'var(--ak-text-muted)' }}>
                    Input: &quot;Draft...&quot;
                  </div>
                  {current.phoneView === 'ROTATED' && (
                    <span
                      className={`${styles.badge} ${styles.badgeGreen}`}
                      style={{ marginTop: 'auto', alignSelf: 'flex-start' }}
                    >
                      ↻ Recreated · Giữ count=42
                    </span>
                  )}
                </div>
              )}

              {/* AlertDialog overlay belonging to A */}
              {current.phoneView === 'ALERT' && (
                <div
                  style={{
                    position: 'absolute',
                    inset: '54px 14px auto 14px',
                    padding: '0.55rem',
                    borderRadius: '10px',
                    background: 'var(--ak-card-bg)',
                    border: '2px solid var(--ifm-color-primary)',
                    boxShadow: '0 8px 20px rgba(0,0,0,0.35)',
                    fontSize: '0.7rem',
                  }}
                >
                  <strong>AlertDialog (thuộc A)</strong>
                  <div style={{ color: 'var(--ak-text-muted)', marginTop: 3 }}>
                    Cùng cửa sổ Activity A → A vẫn RESUMED!
                  </div>
                </div>
              )}

              {/* Translucent Activity B */}
              {current.phoneView === 'TRANSLUCENT_B' && (
                <div
                  style={{
                    position: 'absolute',
                    inset: '46px 12px 26px 12px',
                    padding: '0.55rem',
                    borderRadius: '11px',
                    background: 'rgba(245, 158, 11, 0.92)',
                    color: '#0b1610',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    boxShadow: '0 8px 20px rgba(0,0,0,0.32)',
                  }}
                >
                  <div>Activity B (Translucent)</div>
                  <div style={{ fontWeight: 500, marginTop: 4 }}>
                    A vẫn lộ bên dưới → A chỉ onPause(), không onStop()!
                  </div>
                </div>
              )}

              {/* Full Screen Activity B */}
              {current.phoneView === 'FULL_B' && (
                <div className={`${styles.screenCard} ${styles.screenB}`}>
                  <div className={styles.screenTitle}>
                    <span>Activity B</span>
                    <span className={`${styles.badge} ${styles.badgeGreen}`}>RESUMED</span>
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--ak-text-muted)' }}>
                    Che kín toàn màn hình → Activity A đã onStop().
                  </div>
                </div>
              )}

              {/* Home Launcher */}
              {current.phoneView === 'HOME' && (
                <div
                  className={styles.screenCard}
                  style={{ justifyContent: 'center', alignItems: 'center', textAlign: 'center', border: '1.5px dashed #f59e0b' }}
                >
                  <span style={{ fontSize: '0.78rem', fontWeight: 800 }}>🏠 Màn hình Home</span>
                  <span style={{ fontSize: '0.67rem', color: 'var(--ak-text-muted)' }}>
                    App ở nền (STOPPED) · Đã lưu Bundle
                  </span>
                </div>
              )}

              {/* Process Death */}
              {current.phoneView === 'DEAD' && (
                <div
                  className={styles.screenCard}
                  style={{
                    justifyContent: 'center',
                    alignItems: 'center',
                    textAlign: 'center',
                    border: '1.5px solid #ef4444',
                    background: 'rgba(239,68,68,0.1)',
                  }}
                >
                  <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#ef4444' }}>
                    💥 OS Killed Process
                  </span>
                  <span style={{ fontSize: '0.67rem', color: 'var(--ak-text-muted)' }}>
                    Heap xóa sạch! Mở lại từ Recents sẽ lấy SavedStateHandle.
                  </span>
                </div>
              )}

              {/* Closed via Back / finish() */}
              {current.phoneView === 'CLOSED' && (
                <div
                  className={styles.screenCard}
                  style={{ justifyContent: 'center', alignItems: 'center', textAlign: 'center', border: '1.5px dashed var(--ak-card-border)' }}
                >
                  <span style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--ak-text-muted)' }}>
                    Đã thoát (finish)
                  </span>
                  <span style={{ fontSize: '0.67rem', color: 'var(--ak-text-muted)' }}>
                    onDestroy + onCleared()
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ═══ RIGHT: LIVE STATE FLOW + 3 MEMORY SURVIVAL BOXES + CALLBACK TRACE ═══ */}
        <div className={styles.stageCard}>
          <svg
            className={styles.stageSvg}
            viewBox="0 0 436 286"
            role="img"
            aria-label="Sơ đồ trạng thái Activity Lifecycle, tình trạng sống còn của ViewModel và SavedStateHandle cùng chuỗi callback thực thi"
          >
            {/* 1. Activity State Strip */}
            <text x="16" y="22" className={styles.svgTitle}>
              1. Trạng thái hiện tại của Activity A
            </text>
            <line x1="38" y1="50" x2="392" y2="50" stroke="var(--ak-card-border)" strokeWidth="2.4" />

            {STATE_NODES.map((n) => {
              const isAct = activeNodeId === n.id;
              const isKilled = current.stateNode === 'KILLED' && n.id === 'DESTROYED';
              const color =
                n.id === 'RESUMED'
                  ? '#22c55e'
                  : n.id === 'PAUSED' || n.id === 'STOPPED'
                    ? '#f59e0b'
                    : n.id === 'DESTROYED'
                      ? '#ef4444'
                      : '#3b82f6';
              return (
                <g key={n.id}>
                  <circle
                    cx={n.x}
                    cy="50"
                    r={isAct ? 12 : 7}
                    fill={isAct ? color : 'var(--ak-card-bg)'}
                    stroke={isAct ? color : 'var(--ak-card-border)'}
                    strokeWidth="2"
                  />
                  <text
                    x={n.x}
                    y="75"
                    textAnchor="middle"
                    fontSize="8"
                    fontWeight={isAct ? '800' : '600'}
                    fill={isAct ? color : 'var(--ak-text-muted)'}
                  >
                    {isKilled ? 'KILLED!' : n.label}
                  </text>
                </g>
              );
            })}

            {/* 2. Memory Survival Comparison (3 cards) */}
            <text x="16" y="102" className={styles.svgTitle}>
              2. Dữ liệu nào còn sống sau thao tác này?
            </text>

            {/* Card 1: Activity Instance */}
            <rect
              x="16"
              y="112"
              width="128"
              height="74"
              rx="10"
              className={`${styles.svgCard} ${current.activityAlive ? styles.svgBlue : styles.svgRed}`}
            />
            <text x="80" y="131" textAnchor="middle" fontSize="9.4" fontWeight="800" fill="var(--ifm-font-color-base)">
              Activity A
            </text>
            <text
              x="80"
              y="151"
              textAnchor="middle"
              fontSize="9.2"
              fontWeight="800"
              fill={current.activityAlive ? '#3b82f6' : '#ef4444'}
            >
              {current.activityAlive
                ? current.activityVersion === 2
                  ? 'Tạo mới (#2) ↻'
                  : 'Còn sống (#1)'
                : 'ĐÃ CHẾT ✕'}
            </text>
            <text x="80" y="171" textAnchor="middle" fontSize="7.8" fill="var(--ak-text-muted)">
              Biến trong Activity
            </text>

            {/* Card 2: ViewModel (RAM) */}
            <rect
              x="154"
              y="112"
              width="128"
              height="74"
              rx="10"
              className={`${styles.svgCard} ${current.vmAlive ? styles.svgGreen : styles.svgRed}`}
            />
            <text x="218" y="131" textAnchor="middle" fontSize="9.4" fontWeight="800" fill="var(--ifm-font-color-base)">
              ViewModel (RAM)
            </text>
            <text
              x="218"
              y="151"
              textAnchor="middle"
              fontSize="9.2"
              fontWeight="800"
              fill={current.vmAlive ? '#22c55e' : '#ef4444'}
            >
              {current.vmAlive ? 'SỐNG (count=42) ✓' : current.stateNode === 'KILLED' ? 'MẤT SẠCH! ✕' : 'onCleared() ✕'}
            </text>
            <text x="218" y="171" textAnchor="middle" fontSize="7.8" fill="var(--ak-text-muted)">
              Sống qua Rotation
            </text>

            {/* Card 3: SavedStateHandle (OS Bundle) */}
            <rect
              x="292"
              y="112"
              width="128"
              height="74"
              rx="10"
              className={`${styles.svgCard} ${current.bundleSaved ? styles.svgGreen : ''}`}
              strokeDasharray={current.bundleSaved ? undefined : '4 3'}
            />
            <text x="356" y="131" textAnchor="middle" fontSize="9.4" fontWeight="800" fill="var(--ifm-font-color-base)">
              SavedStateHandle
            </text>
            <text
              x="356"
              y="151"
              textAnchor="middle"
              fontSize="9"
              fontWeight="800"
              fill={current.bundleSaved ? '#22c55e' : 'var(--ak-text-muted)'}
            >
              {current.bundleSaved ? 'ĐÃ LƯU Ở OS ✓' : 'Không lưu'}
            </text>
            <text x="356" y="171" textAnchor="middle" fontSize="7.8" fill="var(--ak-text-muted)">
              Sống qua Process Death
            </text>

            {/* 3. Exact Callback Sequence */}
            <rect x="16" y="200" width="404" height="72" rx="10" className={styles.svgCard} />
            <text x="28" y="218" className={styles.svgTitle}>
              3. Chuỗi callback vừa chạy theo thứ tự
            </text>

            <text
              x="28"
              y="241"
              fontSize="9.4"
              fontWeight="800"
              fontFamily="var(--ifm-font-family-monospace)"
              fill={
                current.tone === 'danger'
                  ? '#ef4444'
                  : current.tone === 'amber'
                    ? '#f59e0b'
                    : '#22c55e'
              }
            >
              {current.callbacks.slice(0, 4).join(' → ')}
            </text>
            {current.callbacks.length > 4 && (
              <text
                x="28"
                y="259"
                fontSize="9.4"
                fontWeight="800"
                fontFamily="var(--ifm-font-family-monospace)"
                fill="#3b82f6"
              >
                → {current.callbacks.slice(4).join(' → ')}
              </text>
            )}
          </svg>
        </div>
      </div>
    </div>
  );
}

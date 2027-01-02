import React, { useEffect, useState } from 'react';
import styles from './activityFragmentVisuals.module.css';

const MODES = {
  add: {
    id: 'add',
    label: 'add(B)',
    applyLabel: 'Chạy add(B)',
    undoLabel: 'Pop Back (Gỡ B)',
    captionBefore: 'Fragment A đang phát video và cuộn ở y = 420px.',
    captionAfter:
      'add(B) chồng lớp View B ĐÈ LÊN TRÊN View A! Nhìn góc X-Ray 3D: cả 2 tấm kính A và B đều đang sống song song (tốn gấp đôi RAM, dễ vẽ đè / click xuyên).',
    tone: 'amber',
    aViewAlive: true,
    aViewHidden: false,
    aInstanceAlive: true,
    aInBackStack: false,
    bAlive: true,
    stackedOverlay: true,
    videoKeepsRunning: true,
    canUndo: true,
    facts: [
      { label: 'View của A', val: 'Vẫn sống bên dưới B (Overdraw)', tone: 'textAmber' },
      { label: 'Lifecycle A', val: 'Không đổi (vẫn RESUMED!)', tone: 'textAmber' },
      { label: 'Khi Back', val: 'Gỡ B, A giữ nguyên scroll 420px', tone: 'textGood' },
    ],
  },
  replaceBack: {
    id: 'replaceBack',
    label: 'replace + BackStack',
    applyLabel: 'Chạy replace(B) + BackStack',
    undoLabel: 'Pop Back (Về A)',
    captionBefore: 'Fragment A đang hiển thị trong container.',
    captionAfter:
      'replace() XÓA SẠCH tấm View A để trả RAM, chỉ giữ mỗi tấm View B. Vì có addToBackStack(), chip Instance A được cất vào khay Back Stack để quay lại sau.',
    tone: 'good',
    aViewAlive: false,
    aViewHidden: false,
    aInstanceAlive: true,
    aInBackStack: true,
    bAlive: true,
    stackedOverlay: false,
    videoKeepsRunning: false,
    canUndo: true,
    facts: [
      { label: 'View của A', val: 'Đã hủy (onDestroyView) → Trả RAM', tone: 'textGood' },
      { label: 'Instance A', val: 'Giữ trong Back Stack', tone: 'textGood' },
      { label: 'Khi Back', val: 'Tạo lại View A (scroll reset về 0)', tone: '' },
    ],
  },
  replaceNoBack: {
    id: 'replaceNoBack',
    label: 'replace (Không BackStack)',
    applyLabel: 'Chạy replace(B) không BackStack',
    undoLabel: 'Đặt lại ví dụ',
    captionBefore: 'Fragment A đang hiển thị trong container.',
    captionAfter:
      'Không có addToBackStack(): cả View A lẫn Instance A đều bị HỦY HẲN (onDestroy → onDetach). Bấm Back không thể quay lại màn A được nữa!',
    tone: 'danger',
    aViewAlive: false,
    aViewHidden: false,
    aInstanceAlive: false,
    aInBackStack: false,
    bAlive: true,
    stackedOverlay: false,
    videoKeepsRunning: false,
    canUndo: false,
    facts: [
      { label: 'View của A', val: 'Hủy hoàn toàn', tone: 'textDanger' },
      { label: 'Instance A', val: 'Hủy hoàn toàn (onDetach)', tone: 'textDanger' },
      { label: 'Khi Back', val: 'Không thể quay về A!', tone: 'textDanger' },
    ],
  },
  showHide: {
    id: 'showHide',
    label: 'hide(A) / show(B)',
    applyLabel: 'Chuyển sang Tab B (hide A)',
    undoLabel: 'Về Tab A (show A)',
    captionBefore: 'Tab A đang hiển thị (phát video + scroll 420px), Tab B đang ẩn sẵn.',
    captionAfter:
      'hide(A) chỉ đổi sang View.GONE (làm tàng hình) — KHÔNG gọi onPause/onStop! Chú ý thanh video của A vẫn đang chạy ngầm -> phải tự pause trong onHiddenChanged().',
    tone: 'amber',
    aViewAlive: true,
    aViewHidden: true,
    aInstanceAlive: true,
    aInBackStack: false,
    bAlive: true,
    stackedOverlay: false,
    videoKeepsRunning: true,
    canUndo: true,
    facts: [
      { label: 'View của A', val: 'View.GONE (còn nguyên trong RAM)', tone: 'textAmber' },
      { label: 'Lifecycle A', val: 'Không đổi · chỉ gọi onHiddenChanged', tone: 'textAmber' },
      { label: 'Đổi lại Tab A', val: 'Tức thì · giữ y nguyên scroll 420px', tone: 'textGood' },
    ],
  },
  detachAttach: {
    id: 'detachAttach',
    label: 'detach(A) / attach(A)',
    applyLabel: 'Chạy detach(A)',
    undoLabel: 'Chạy attach(A)',
    captionBefore: 'Fragment A đang hiển thị trong container.',
    captionAfter:
      'detach(A) rút hẳn tấm View A ra khỏi màn hình (onDestroyView) để giải phóng RAM, nhưng Instance A vẫn đứng chờ ngay bên cạnh để attach(A) tạo lại View khi cần.',
    tone: 'good',
    aViewAlive: false,
    aViewHidden: false,
    aInstanceAlive: true,
    aInBackStack: false,
    bAlive: false,
    stackedOverlay: false,
    videoKeepsRunning: false,
    canUndo: true,
    facts: [
      { label: 'View của A', val: 'Tách & hủy (onDestroyView)', tone: 'textGood' },
      { label: 'Instance A', val: 'Vẫn giữ trong FragmentManager', tone: 'textGood' },
      { label: 'Khi attach(A)', val: 'Chạy lại từ onCreateView()', tone: '' },
    ],
  },
};

const ORDER = ['add', 'replaceBack', 'replaceNoBack', 'showHide', 'detachAttach'];

export function FragmentTransactionDemo() {
  const [modeId, setModeId] = useState('add');
  const [applied, setApplied] = useState(false);
  const [videoPct, setVideoPct] = useState(30);
  const [scrollPos, setScrollPos] = useState(420);

  const mode = MODES[modeId];

  // Live video timer on Fragment A — visually proves `add` & `hide` keep A running!
  const aVideoRunning = !applied || mode.videoKeepsRunning;
  useEffect(() => {
    if (!aVideoRunning) return undefined;
    const id = setInterval(() => {
      setVideoPct((p) => (p >= 100 ? 8 : p + 4));
    }, 240);
    return () => clearInterval(id);
  }, [aVideoRunning]);

  const switchMode = (id) => {
    setModeId(id);
    setApplied(false);
    setScrollPos(420);
  };

  const handleApply = () => {
    setApplied(true);
  };

  const handleUndo = () => {
    setApplied(false);
    // replace + BackStack & detach recreate View from scratch -> scroll resets to 0 unless saved
    if (modeId === 'replaceBack' || modeId === 'detachAttach') {
      setScrollPos(0);
    }
  };

  // Visual states for 3D Isometric X-Ray
  const showPlateA = !applied || mode.aViewAlive;
  const plateAHidden = applied && mode.aViewHidden;
  const showPlateB = applied && mode.bAlive;
  const instanceAAlive = !applied || mode.aInstanceAlive;

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>So sánh trực quan 3D · Mục 3.1</span>
          <span className={styles.title}>
            Chuyện gì xảy ra với các lớp View khi gọi add / replace / hide / detach?
          </span>
        </div>

        <div className={styles.tabs} role="tablist" aria-label="Chọn loại Transaction">
          {ORDER.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={modeId === id}
              className={`${styles.tabBtn} ${modeId === id ? styles.tabBtnActive : ''}`}
              onClick={() => switchMode(id)}
            >
              {MODES[id].label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            disabled={applied}
            onClick={handleApply}
          >
            {mode.applyLabel}
          </button>
          <button
            type="button"
            className={styles.btn}
            disabled={!applied}
            onClick={handleUndo}
          >
            {mode.undoLabel}
          </button>
        </div>
      </div>

      <div
        className={`${styles.caption} ${
          applied && mode.tone === 'danger'
            ? styles.captionDanger
            : applied && mode.tone === 'amber'
              ? styles.captionAmber
              : ''
        }`}
      >
        {applied ? mode.captionAfter : mode.captionBefore}
      </div>

      <div className={styles.phoneSplit}>
        {/* ═══ LEFT: REAL PHONE SCREEN PREVIEW ═══ */}
        <div className={styles.phoneWrap}>
          <span className={styles.phoneLabel}>Người dùng nhìn thấy</span>
          <div className={styles.phoneBezel}>
            <div className={styles.phoneNotch} />
            <div className={styles.phoneScreen}>
              {/* Fragment A on phone */}
              {(!applied || modeId === 'add') && (
                <div className={`${styles.screenCard} ${styles.screenA}`}>
                  <div className={styles.screenTitle}>
                    <span>Fragment A</span>
                    <span className={`${styles.badge} ${styles.badgeBlue}`}>y={scrollPos}px</span>
                  </div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--ifm-font-color-base)', fontWeight: 700 }}>
                    ▶ Video đang chạy...
                  </div>
                  <div className={styles.miniVideoBar}>
                    <div className={styles.miniVideoFill} style={{ width: `${videoPct}%` }} />
                  </div>
                  <div style={{ fontSize: '0.66rem', color: 'var(--ak-text-muted)', marginTop: 'auto' }}>
                    {scrollPos === 0 ? 'View mới tạo lại (scroll về 0)' : 'Giữ nguyên trạng thái cuộn'}
                  </div>
                </div>
              )}

              {/* Fragment B on phone */}
              {applied && mode.bAlive && (
                <div
                  className={`${styles.screenCard} ${
                    mode.stackedOverlay ? styles.screenOverlayB : styles.screenB
                  }`}
                >
                  <div className={styles.screenTitle}>
                    <span>Fragment B</span>
                    <span className={`${styles.badge} ${styles.badgeGreen}`}>RESUMED</span>
                  </div>
                  <div style={{ fontSize: '0.69rem', opacity: 0.9 }}>
                    {mode.stackedOverlay
                      ? 'Đè trực tiếp lên mặt A! Nhìn xuyên vẫn thấy A bên dưới.'
                      : modeId === 'showHide'
                        ? 'Tab B hiển thị (Tab A ẩn GONE).'
                        : 'Chiếm toàn bộ container (View A đã gỡ).'}
                  </div>

                  {/* Hidden video warning for hide/show */}
                  {modeId === 'showHide' && (
                    <div
                      style={{
                        marginTop: 'auto',
                        padding: '0.35rem 0.45rem',
                        borderRadius: '7px',
                        background: 'rgba(245, 158, 11, 0.2)',
                        border: '1px solid #f59e0b',
                        fontSize: '0.65rem',
                        fontWeight: 700,
                      }}
                    >
                      ⚠ Video ở Tab A vẫn chạy ngầm!
                      <div className={styles.miniVideoBar} style={{ marginTop: 4 }}>
                        <div
                          className={styles.miniVideoFill}
                          style={{ width: `${videoPct}%`, background: '#f59e0b' }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Empty screen for detach */}
              {applied && modeId === 'detachAttach' && (
                <div
                  className={styles.screenCard}
                  style={{ border: '1.5px dashed #f59e0b', justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}
                >
                  <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#f59e0b' }}>
                    Màn hình trống
                  </span>
                  <span style={{ fontSize: '0.66rem', color: 'var(--ak-text-muted)' }}>
                    View A đã rút ra khỏi cây UI
                  </span>
                </div>
              )}
            </div>

            <div className={styles.phoneNav}>
              <button
                type="button"
                className={styles.phoneNavBtn}
                disabled={!applied || !mode.canUndo}
                onClick={handleUndo}
              >
                {applied && !mode.canUndo ? '✕ Không Back được' : '◀ Back / Hoàn tác'}
              </button>
            </div>
          </div>
        </div>

        {/* ═══ RIGHT: 3D ISOMETRIC EXPLODED LAYER X-RAY ═══ */}
        <div className={styles.stageCard}>
          <svg
            className={styles.stageSvg}
            viewBox="0 0 420 278"
            role="img"
            aria-label="Mô hình X-Ray 3D các lớp View và Back Stack cho từng FragmentTransaction"
          >
            <text x="18" y="24" className={styles.svgTitle}>
              Góc nhìn X-Ray 3D · Các lớp bên trong R.id.container
            </text>

            {/* Container Base Shadow Plate */}
            <polygon
              points="210,174 332,134 210,94 88,134"
              fill="rgba(148,163,184,0.08)"
              stroke="var(--ak-card-border)"
              strokeDasharray="4 4"
              strokeWidth="1.4"
            />
            <text x="210" y="162" textAnchor="middle" fontSize="8.4" fontWeight="700" fill="var(--ak-text-muted)">
              Khung R.id.container
            </text>

            {/* ── 3D PLATE A (View of Fragment A) ── */}
            <g
              className={styles.smoothMove}
              style={{
                transform: `translate(0px, ${showPlateA ? (showPlateB ? 10 : -8) : 28}px)`,
                opacity: !showPlateA ? 0.14 : plateAHidden ? 0.36 : 1,
              }}
            >
              <polygon
                points="210,156 326,118 210,80 94,118"
                fill={plateAHidden ? 'rgba(245,158,11,0.16)' : 'rgba(59,130,246,0.26)'}
                stroke={plateAHidden ? '#f59e0b' : '#3b82f6'}
                strokeDasharray={!showPlateA || plateAHidden ? '5 4' : undefined}
                strokeWidth="2"
              />
              <text
                x="210"
                y="116"
                textAnchor="middle"
                fontSize="10.2"
                fontWeight="800"
                fill={plateAHidden ? '#f59e0b' : '#3b82f6'}
              >
                {!showPlateA
                  ? 'View A ĐÃ HỦY (0 MB)'
                  : plateAHidden
                    ? 'View A · GONE (Ẩn, vẫn ăn RAM)'
                    : 'Tấm View A (RESUMED)'}
              </text>
              {showPlateA && (
                <text x="210" y="131" textAnchor="middle" fontSize="8.2" fontWeight="700" fill="var(--ifm-font-color-base)">
                  {plateAHidden ? '▶ Video vẫn đang chạy ngầm!' : 'Scroll y = ' + scrollPos + 'px'}
                </text>
              )}
            </g>

            {/* ── 3D PLATE B (View of Fragment B) ── */}
            <g
              className={styles.smoothMove}
              style={{
                transform: `translate(0px, ${showPlateB ? (showPlateA ? -46 : -14) : -76}px)`,
                opacity: showPlateB ? 1 : 0,
              }}
            >
              <polygon
                points="210,156 326,118 210,80 94,118"
                fill="rgba(27,156,90,0.3)"
                stroke="#22c55e"
                strokeWidth="2"
              />
              <text x="210" y="116" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#22c55e">
                Tấm View B (RESUMED)
              </text>
              <text x="210" y="130" textAnchor="middle" fontSize="8.2" fontWeight="700" fill="var(--ifm-font-color-base)">
                {mode.stackedOverlay ? 'Chồng đè lên View A!' : 'Chiếm trọn màn hình'}
              </text>
            </g>

            {/* Overdraw Callout when add(B) */}
            {applied && mode.stackedOverlay && (
              <g>
                <rect x="292" y="42" width="114" height="32" rx="8" fill="rgba(245,158,11,0.18)" stroke="#f59e0b" />
                <text x="349" y="56" textAnchor="middle" fontSize="8.4" fontWeight="800" fill="#f59e0b">
                  2 lớp cùng vẽ!
                </text>
                <text x="349" y="68" textAnchor="middle" fontSize="7.6" fontWeight="600" fill="var(--ifm-font-color-base)">
                  Tốn RAM &amp; Overdraw
                </text>
              </g>
            )}

            {/* ── BOTTOM DOCK: INSTANCE A IN HEAP / BACK STACK / DESTROYED ── */}
            <rect
              x="18"
              y="194"
              width="384"
              height="68"
              rx="11"
              className={`${styles.svgCard} ${
                !instanceAAlive ? styles.svgRed : applied && mode.aInBackStack ? styles.svgAmber : styles.svgGreen
              }`}
            />
            <text x="32" y="214" className={styles.svgTitle}>
              Instance của Fragment A trong RAM (FragmentManager)
            </text>

            {/* Animated Instance A Chip */}
            <g
              className={styles.smoothMove}
              style={{
                transform: `translate(${!instanceAAlive ? 276 : applied && mode.aInBackStack ? 164 : 32}px, 224px)`,
              }}
            >
              <rect
                x="0"
                y="0"
                width="116"
                height="28"
                rx="14"
                fill={!instanceAAlive ? '#ef4444' : applied && mode.aInBackStack ? '#f59e0b' : '#22c55e'}
              />
              <text
                x="58"
                y="17.5"
                textAnchor="middle"
                fontSize="8.8"
                fontWeight="800"
                fill={!instanceAAlive ? '#ffffff' : '#0b1610'}
              >
                {!instanceAAlive
                  ? '✕ ĐÃ HỦY (GC)'
                  : applied && mode.aInBackStack
                    ? 'Instance A · BackStack'
                    : 'Instance A · Sống'}
              </text>
            </g>

            {/* Dock guide labels */}
            <text x="34" y="246" fontSize="7.6" fill="var(--ak-text-muted)" opacity={!instanceAAlive || (applied && mode.aInBackStack) ? 0.65 : 0}>
              Đang gắn UI
            </text>
            <text x="222" y="246" textAnchor="middle" fontSize="7.6" fill="var(--ak-text-muted)" opacity={applied && mode.aInBackStack ? 0 : 0.65}>
              Khay Back Stack
            </text>
            <text x="386" y="246" textAnchor="end" fontSize="7.6" fill="#ef4444" opacity={!instanceAAlive ? 0 : 0.65}>
              Thùng rác (onDetach)
            </text>
          </svg>
        </div>
      </div>

      {/* Compact 3-chip summary */}
      <div className={styles.factStrip}>
        {mode.facts.map((f) => (
          <div key={f.label} className={styles.factChip}>
            <span className={styles.factLabel}>{f.label}</span>
            <span className={`${styles.factVal} ${f.tone ? styles[f.tone] : ''}`}>{f.val}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

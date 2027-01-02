import React, { useEffect, useState } from 'react';
import styles from './activityFragmentVisuals.module.css';

export function FragmentDualLifecycleDemo() {
  const [ownerMode, setOwnerMode] = useState('viewOwner');
  const [screen, setScreen] = useState('A'); // 'A' | 'B' | 'CLOSED'
  const [viewVersion, setViewVersion] = useState(1);
  const [thisObservers, setThisObservers] = useState(1);
  const [toasts, setToasts] = useState([]);
  const [sparkActive, setSparkActive] = useState(false);

  const isBad = ownerMode === 'fragmentThis';
  const activeWires =
    screen === 'CLOSED'
      ? 0
      : isBad
        ? thisObservers
        : screen === 'A'
          ? 1
          : 0;

  const isDuplicate = isBad && activeWires > 1;

  const pushB = () => {
    if (screen !== 'A') return;
    setScreen('B');
    setToasts([]);
  };

  const popToA = () => {
    if (screen !== 'B') return;
    setScreen('A');
    setViewVersion((v) => v + 1);
    setThisObservers((n) => Math.min(4, n + 1));
    setToasts([]);
  };

  const closeA = () => {
    setScreen('CLOSED');
    setThisObservers(0);
    setToasts([]);
  };

  const resetAll = (nextMode = ownerMode) => {
    setOwnerMode(nextMode);
    setScreen('A');
    setViewVersion(1);
    setThisObservers(1);
    setToasts([]);
  };

  const emitEvent = () => {
    if (screen === 'CLOSED') return;
    setSparkActive(true);
    setTimeout(() => setSparkActive(false), 650);

    const count = activeWires;
    if (count === 0) {
      setToasts([{ id: Date.now(), text: '0 observer (an toàn khi ẩn)', danger: false }]);
    } else if (count === 1 && screen === 'A') {
      setToasts([{ id: Date.now(), text: 'Toast #1 · Cập nhật UI (Đúng)', danger: false }]);
    } else if (count >= 1 && screen === 'B') {
      setToasts([
        {
          id: Date.now(),
          text: `LỖI: Observer cũ vẫn chạy dù View A đã hủy!`,
          danger: true,
        },
      ]);
    } else {
      const nextToasts = Array.from({ length: count }, (_, i) => ({
        id: Date.now() + i,
        text: `Toast lặp lần ${i + 1}/${count} (TRÙNG LẶP!)`,
        danger: true,
      }));
      setToasts(nextToasts);
    }
  };

  // Clear toasts gently after 2.4s
  useEffect(() => {
    if (toasts.length === 0) return undefined;
    const id = setTimeout(() => setToasts([]), 2400);
    return () => clearTimeout(id);
  }, [toasts]);

  const captionText =
    screen === 'CLOSED'
      ? 'Fragment A đã thoát hẳn: cả Cây View lẫn Instance (onDestroy → onDetach) đều bị dọn sạch.'
      : screen === 'B'
        ? isBad
          ? 'Màn B đang hiện: Cây View #1 của A đã tan biến (onDestroyView), nhưng Não (Instance A) vẫn sống trong Back Stack và giữ nguyên dây observer gắn vào this!'
          : 'Màn B đang hiện: Cây View của A đã hủy để trả RAM, nhưng Instance A vẫn nằm chờ trên kệ Back Stack. Observer gắn viewLifecycleOwner đã tự ngắt sạch!'
        : viewVersion > 1
          ? isBad
            ? `Vừa bấm Back về A: Hệ thống tạo Cây View #${viewVersion} mới và cắm THÊM 1 dây observer mới lên this (tổng ${activeWires} dây!). Hãy bấm "Bắn 1 sự kiện" để thấy Toast nổ trùng lặp!`
            : `Vừa bấm Back về A: Hệ thống giữ nguyên Instance A cũ, chỉ tạo lại Cây View #${viewVersion} và cắm đúng 1 dây observer sạch trên viewLifecycleOwner.`
          : 'Thử bấm "Mở màn B" → rồi bấm "◀ Back" trên điện thoại để thấy View bị hủy & tạo lại trong khi Instance vẫn sống!';

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>Tương tác trực tiếp · Mục 1.2 &amp; Q1</span>
          <span className={styles.title}>
            Fragment có 2 vòng đời: &quot;Bộ não&quot; (Instance) sống lâu hơn &quot;Giao diện&quot; (View)
          </span>
        </div>

        <div className={styles.modePills} role="group" aria-label="Chọn cách gắn observer">
          <button
            type="button"
            className={`${styles.modeBtn} ${!isBad ? styles.modeBtnGood : ''}`}
            onClick={() => resetAll('viewOwner')}
          >
            viewLifecycleOwner (Đúng)
          </button>
          <button
            type="button"
            className={`${styles.modeBtn} ${isBad ? styles.modeBtnDanger : ''}`}
            onClick={() => resetAll('fragmentThis')}
          >
            Dùng this (Thử lỗi lặp!)
          </button>
        </div>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            disabled={screen !== 'A'}
            onClick={pushB}
          >
            1. Mở màn B (Push BackStack)
          </button>
          <button
            type="button"
            className={styles.btn}
            disabled={screen !== 'B'}
            onClick={popToA}
          >
            2. Bấm Back ◀ (Pop về A)
          </button>
          <button
            type="button"
            className={`${styles.btn} ${isDuplicate || (isBad && screen === 'B') ? styles.btnDanger : styles.btnAmber}`}
            disabled={screen === 'CLOSED'}
            onClick={emitEvent}
          >
            ⚡ Bắn 1 sự kiện (Emit)
          </button>
          <button
            type="button"
            className={styles.btn}
            disabled={screen === 'CLOSED'}
            onClick={closeA}
          >
            Đóng hẳn A
          </button>
          <button type="button" className={styles.btn} onClick={() => resetAll(ownerMode)}>
            Đặt lại
          </button>
        </div>
      </div>

      <div
        className={`${styles.caption} ${
          isDuplicate || (isBad && screen === 'B') ? styles.captionDanger : screen === 'B' ? styles.captionAmber : ''
        }`}
      >
        {captionText}
      </div>

      <div className={styles.phoneSplit}>
        {/* ═══ LEFT: LIVE INTERACTIVE ANDROID PHONE ═══ */}
        <div className={styles.phoneWrap}>
          <span className={styles.phoneLabel}>Màn hình điện thoại</span>
          <div className={styles.phoneBezel}>
            <div className={styles.phoneNotch} />
            <div className={styles.phoneScreen}>
              {screen === 'A' && (
                <div className={`${styles.screenCard} ${styles.screenA}`}>
                  <div className={styles.screenTitle}>
                    <span>Fragment A</span>
                    <span className={`${styles.badge} ${styles.badgeBlue}`}>View #{viewVersion}</span>
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--ak-text-muted)' }}>
                    {viewVersion === 1
                      ? 'Cây View tạo lần đầu'
                      : `View mới tạo lại ở onCreateView() lần ${viewVersion}`}
                  </div>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnPrimary}`}
                    style={{ marginTop: 'auto', fontSize: '0.72rem', padding: '0.32rem 0.5rem' }}
                    onClick={pushB}
                  >
                    Mở màn B →
                  </button>
                </div>
              )}

              {screen === 'B' && (
                <div className={`${styles.screenCard} ${styles.screenB}`}>
                  <div className={styles.screenTitle}>
                    <span>Fragment B</span>
                    <span className={`${styles.badge} ${styles.badgeGreen}`}>Đang mở</span>
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--ak-text-muted)' }}>
                    Màn B đang chiếm trọn màn hình. Fragment A đang nằm trong Back Stack.
                  </div>
                  <button
                    type="button"
                    className={styles.btn}
                    style={{ marginTop: 'auto', fontSize: '0.72rem', padding: '0.32rem 0.5rem' }}
                    onClick={popToA}
                  >
                    ◀ Quay lại A
                  </button>
                </div>
              )}

              {screen === 'CLOSED' && (
                <div
                  className={styles.screenCard}
                  style={{ border: '1.5px dashed var(--ak-card-border)', justifyContent: 'center', alignItems: 'center' }}
                >
                  <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--ak-text-muted)' }}>
                    Đã thoát Fragment A
                  </span>
                </div>
              )}

              {/* Live Toast Stack! */}
              {toasts.length > 0 && (
                <div className={styles.toastStack}>
                  {toasts.map((t) => (
                    <div
                      key={t.id}
                      className={`${styles.toastPill} ${t.danger ? styles.toastPillDanger : ''}`}
                    >
                      {t.text}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className={styles.phoneNav}>
              <button
                type="button"
                className={styles.phoneNavBtn}
                disabled={screen !== 'B'}
                onClick={popToA}
                title="Pop Back Stack"
              >
                ◀ Back
              </button>
              <button
                type="button"
                className={styles.phoneNavBtn}
                onClick={emitEvent}
                disabled={screen === 'CLOSED'}
                title="Bắn 1 sự kiện từ ViewModel"
              >
                ⚡ Emit
              </button>
            </div>
          </div>
        </div>

        {/* ═══ RIGHT: X-RAY INSIDE RAM (BRAIN vs UI VIEW + OBSERVER WIRES) ═══ */}
        <div className={styles.stageCard}>
          <svg
            className={styles.stageSvg}
            viewBox="0 0 420 288"
            role="img"
            aria-label="X-Ray bên trong RAM cho thấy Instance của Fragment A vẫn sống trong Back Stack khi Cây View bị hủy và các dây observer"
          >
            {/* Left Box: ViewModel Emitter */}
            <rect x="14" y="96" width="84" height="92" rx="11" className={`${styles.svgCard} ${styles.svgBlue}`} />
            <text x="56" y="122" textAnchor="middle" className={styles.svgTitle}>
              ViewModel
            </text>
            <text x="56" y="139" textAnchor="middle" className={styles.svgSub}>
              LiveData / Flow
            </text>
            <rect
              x="24"
              y="152"
              width="64"
              height="24"
              rx="12"
              fill={sparkActive ? '#f59e0b' : 'rgba(59,130,246,0.18)'}
            />
            <text
              x="56"
              y="167.5"
              textAnchor="middle"
              fontSize="8.6"
              fontWeight="800"
              fill={sparkActive ? '#0b1610' : '#3b82f6'}
            >
              {sparkActive ? '⚡ EMIT!' : 'Phát dữ liệu'}
            </text>

            {/* Back Stack Shelf (Right Top) */}
            <rect
              x="278"
              y="18"
              width="128"
              height="108"
              rx="11"
              fill={screen === 'B' ? 'rgba(245,158,11,0.12)' : 'rgba(148,163,184,0.06)'}
              stroke={screen === 'B' ? '#f59e0b' : 'var(--ak-card-border)'}
              strokeDasharray="5 4"
              strokeWidth="1.4"
            />
            <text
              x="342"
              y="35"
              textAnchor="middle"
              fontSize="9"
              fontWeight="700"
              fill={screen === 'B' ? '#f59e0b' : 'var(--ak-text-muted)'}
            >
              Kệ Back Stack (RAM)
            </text>

            {/* Active Area label (Center) */}
            <text x="200" y="28" textAnchor="middle" className={styles.svgSub}>
              Đang gắn với màn hình
            </text>

            {/* ── OBSERVER WIRES (from ViewModel to Instance OR View) ── */}
            {Array.from({ length: activeWires }).map((_, idx) => {
              const targetX = isBad ? (screen === 'B' ? 290 : 146) : 146;
              const targetY = isBad ? 72 + (idx - (activeWires - 1) / 2) * 14 : 210;
              const startY = 142 + (idx - (activeWires - 1) / 2) * 10;
              const dangerWire = isBad && (activeWires > 1 || screen === 'B');
              return (
                <path
                  key={idx}
                  d={`M 98 ${startY} C 122 ${startY}, ${targetX - 24} ${targetY}, ${targetX} ${targetY}`}
                  className={
                    sparkActive
                      ? dangerWire
                        ? styles.svgDashRed
                        : styles.svgDashAmber
                      : dangerWire
                        ? styles.svgDashRed
                        : styles.svgDashGreen
                  }
                />
              );
            })}

            {activeWires === 0 && screen === 'B' && (
              <text x="160" y="148" textAnchor="middle" fontSize="9.2" fontWeight="700" fill="#22c55e">
                ✂ Đã tự ngắt observer (0 dây)
              </text>
            )}

            {/* ── OBJECT 1: FRAGMENT A INSTANCE (THE BRAIN) — moves to Back Stack shelf when screen === 'B'! ── */}
            <g
              className={styles.smoothMove}
              style={{
                transform: `translate(${screen === 'B' ? 290 : 146}px, 44px)`,
                opacity: screen === 'CLOSED' ? 0.25 : 1,
              }}
            >
              <rect
                x="0"
                y="0"
                width="106"
                height="68"
                rx="11"
                className={`${styles.svgCard} ${
                  screen === 'CLOSED' ? '' : isBad && activeWires > 1 ? styles.svgRed : styles.svgGreen
                }`}
                strokeDasharray={screen === 'CLOSED' ? '4 3' : undefined}
              />
              <text x="53" y="21" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="var(--ifm-font-color-base)">
                Fragment A
              </text>
              <text x="53" y="36" textAnchor="middle" fontSize="8.4" fontWeight="700" fill="#22c55e">
                {screen === 'CLOSED' ? 'ĐÃ HỦY (onDetach)' : 'Instance VẪN SỐNG'}
              </text>
              <rect x="11" y="44" width="84" height="16" rx="8" fill="rgba(27,156,90,0.16)" />
              <text x="53" y="55" textAnchor="middle" fontSize="7.6" fontWeight="700" fill="var(--ifm-font-color-base)">
                {screen === 'B' ? 'Ngủ trên Back Stack' : 'onAttach → onDetach'}
              </text>
            </g>

            {/* Link Brain -> View when View exists */}
            {screen === 'A' && (
              <line
                x1="199"
                y1="112"
                x2="199"
                y2="162"
                stroke="#3b82f6"
                strokeWidth="2"
                strokeDasharray="4 3"
              />
            )}

            {/* ── OBJECT 2: FRAGMENT A VIEW TREE (THE UI) — dissolves when screen === 'B'! ── */}
            <g
              className={styles.smoothMove}
              style={{
                transform: 'translate(146px, 162px)',
                opacity: screen === 'A' ? 1 : 0.42,
              }}
            >
              <rect
                x="0"
                y="0"
                width="124"
                height="94"
                rx="11"
                className={`${styles.svgCard} ${screen === 'A' ? styles.svgBlue : styles.svgAmber}`}
                strokeDasharray={screen === 'A' ? undefined : '5 4'}
              />
              <text x="62" y="21" textAnchor="middle" fontSize="9.6" fontWeight="800" fill="var(--ifm-font-color-base)">
                {screen === 'A' ? `Cây View #${viewVersion}` : 'Cây View ĐÃ HỦY'}
              </text>

              {screen === 'A' ? (
                <g>
                  {/* Mini UI skeleton inside the View object */}
                  <rect x="14" y="30" width="96" height="14" rx="4" fill="rgba(59,130,246,0.28)" />
                  <rect x="14" y="49" width="96" height="20" rx="4" fill="rgba(59,130,246,0.16)" />
                  <text x="62" y="84" textAnchor="middle" fontSize="8" fontWeight="700" fill="#3b82f6">
                    viewLifecycleOwner sống
                  </text>
                </g>
              ) : (
                <g>
                  <text x="62" y="50" textAnchor="middle" fontSize="9" fontWeight="800" fill="#f59e0b">
                    onDestroyView()
                  </text>
                  <text x="62" y="68" textAnchor="middle" fontSize="8" fontWeight="600" fill="var(--ak-text-muted)">
                    Đã xóa khỏi màn hình
                  </text>
                  <text x="62" y="82" textAnchor="middle" fontSize="8" fontWeight="600" fill="var(--ak-text-muted)">
                    để giải phóng RAM
                  </text>
                </g>
              )}
            </g>

            {/* Wire count badge bottom right */}
            <rect
              x="284"
              y="186"
              width="122"
              height="64"
              rx="10"
              className={`${styles.svgCard} ${
                isDuplicate || (isBad && screen === 'B') ? styles.svgRed : styles.svgGreen
              }`}
            />
            <text x="345" y="206" textAnchor="middle" fontSize="8.4" fontWeight="700" fill="var(--ak-text-muted)">
              Số dây Observer đang sống
            </text>
            <text
              x="345"
              y="228"
              textAnchor="middle"
              fontSize="16"
              fontWeight="800"
              fill={isDuplicate || (isBad && screen === 'B') ? '#ef4444' : '#22c55e'}
            >
              {activeWires} dây
            </text>
            <text
              x="345"
              y="243"
              textAnchor="middle"
              fontSize="7.8"
              fontWeight="700"
              fill={isDuplicate || (isBad && screen === 'B') ? '#ef4444' : '#22c55e'}
            >
              {isDuplicate ? 'TRÙNG LẶP! Bắn x' + activeWires : isBad && screen === 'B' ? 'Dây thừa chưa gỡ!' : 'Sạch sẽ · Chuẩn'}
            </text>
          </svg>
        </div>
      </div>
    </div>
  );
}

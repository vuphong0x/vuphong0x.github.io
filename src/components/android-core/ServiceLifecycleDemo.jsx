import React, { useEffect, useState } from 'react';
import styles from './activityFragmentVisuals.module.css';

/* ══════════════════════════════════════════════════════════════════
   TAB 1: Hybrid Music Service (2-Lock Visualizer: Started & Bound)
   ══════════════════════════════════════════════════════════════════ */

function HybridServiceVisualizer() {
  const [started, setStarted] = useState(false);
  const [bound, setBound] = useState(false);
  const [created, setCreated] = useState(false);
  const [wasEverAlive, setWasEverAlive] = useState(false);
  const [lastLog, setLastLog] = useState('Service chưa khởi chạy. Hãy bấm "startForegroundService()" hoặc "bindService()".');
  const [progress, setProgress] = useState(25);

  const alive = started || bound;

  // Live music progress bar whenever started (playing audio)
  useEffect(() => {
    if (!started) return undefined;
    const id = setInterval(() => {
      setProgress((p) => (p >= 100 ? 5 : p + 4));
    }, 260);
    return () => clearInterval(id);
  }, [started]);

  const handleStart = () => {
    const first = !created;
    setCreated(true);
    setWasEverAlive(true);
    setStarted(true);
    setLastLog(
      first
        ? 'onCreate() → onStartCommand() → startForeground(NOTI_ID): Bật Khóa 1 (Started) & hiện Notification phát nhạc!'
        : 'onStartCommand(): Service đã tồn tại (không gọi lại onCreate), bật Khóa 1 (Started).',
    );
  };

  const handleBind = () => {
    const first = !created;
    setCreated(true);
    setWasEverAlive(true);
    setBound(true);
    setLastLog(
      first
        ? 'onCreate() → onBind(): Màn hình Player kết nối Binder (Khóa 2 = 1 Client).'
        : 'onBind(): Màn hình Player gắn vào Service đang chạy để hiện thanh tiến trình (Khóa 2 = 1 Client).',
    );
  };

  const handleUnbind = () => {
    if (!bound) return;
    setBound(false);
    if (started) {
      setLastLog(
        'onUnbind(): Màn hình Player đã thoát (Khóa 2 = 0), NHƯNG Service VẪN SỐNG & phát nhạc vì Khóa 1 (Started) vẫn bật!',
      );
    } else {
      setCreated(false);
      setLastLog('onUnbind() → onDestroy(): Cả 2 khóa đều TẮT -> Service tự hủy hoàn toàn!');
    }
  };

  const handleStopSelf = () => {
    if (!started) return;
    setStarted(false);
    if (bound) {
      setLastLog(
        'stopSelf(): Đã tắt Khóa 1 (Started), NHƯNG Service CHƯA hủy vì màn hình Player vẫn đang bind (Khóa 2 = 1)!',
      );
    } else {
      setCreated(false);
      setLastLog('stopSelf() → onDestroy(): Cả 2 khóa đều TẮT -> Service hủy sạch & tắt Notification!');
    }
  };

  const handleReset = () => {
    setStarted(false);
    setBound(false);
    setCreated(false);
    setWasEverAlive(false);
    setProgress(25);
    setLastLog('Đã đặt lại. Thử kịch bản App Nghe Nhạc: startForegroundService → bindService → unbindService → stopSelf!');
  };

  return (
    <>
      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            disabled={started}
            onClick={handleStart}
          >
            1. startForegroundService()
          </button>
          <button
            type="button"
            className={styles.btn}
            disabled={bound}
            onClick={handleBind}
          >
            2. bindService() (Mở UI)
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnAmber}`}
            disabled={!bound}
            onClick={handleUnbind}
          >
            3. unbindService() (Rời UI)
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnDanger}`}
            disabled={!started}
            onClick={handleStopSelf}
          >
            4. stopSelf() (Tắt nhạc)
          </button>
          <button type="button" className={styles.btn} onClick={handleReset}>
            Đặt lại
          </button>
        </div>
      </div>

      <div
        className={`${styles.caption} ${
          started && !bound ? styles.captionAmber : !alive && wasEverAlive ? styles.captionDanger : ''
        }`}
      >
        {lastLog}
      </div>

      <div className={styles.phoneSplit}>
        {/* Left: Mini Phone with Foreground Notification + Player UI */}
        <div className={styles.phoneWrap}>
          <span className={styles.phoneLabel}>Điện thoại (App Nghe Nhạc)</span>
          <div className={styles.phoneBezel}>
            <div className={styles.phoneNotch} />
            <div className={styles.phoneScreen}>
              {/* Foreground Service Notification Pill */}
              {started && (
                <div
                  style={{
                    padding: '0.35rem 0.48rem',
                    borderRadius: '8px',
                    background: 'rgba(27, 156, 90, 0.2)',
                    border: '1px solid #22c55e',
                    fontSize: '0.65rem',
                    fontWeight: 700,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 3,
                  }}
                >
                  <span>🔔 FGS Notification · ♪ Đang phát</span>
                  <div className={styles.miniVideoBar}>
                    <div className={styles.miniVideoFill} style={{ width: `${progress}%`, background: '#22c55e' }} />
                  </div>
                </div>
              )}

              {bound ? (
                <div className={`${styles.screenCard} ${styles.screenA}`}>
                  <div className={styles.screenTitle}>
                    <span>PlayerActivity</span>
                    <span className={`${styles.badge} ${styles.badgeBlue}`}>Bound</span>
                  </div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--ak-text-muted)' }}>
                    {started
                      ? 'Đang nhận tiến trình nhạc trực tiếp qua Binder.'
                      : 'Đã bind vào Service nhưng nhạc đang dừng.'}
                  </div>
                </div>
              ) : (
                <div
                  className={styles.screenCard}
                  style={{
                    justifyContent: 'center',
                    alignItems: 'center',
                    textAlign: 'center',
                    border: '1.5px dashed var(--ak-card-border)',
                  }}
                >
                  <span style={{ fontSize: '0.74rem', fontWeight: 800 }}>
                    {started ? '🏠 Ở màn Home (Nhạc vẫn chạy!)' : 'Màn hình Home'}
                  </span>
                  <span style={{ fontSize: '0.65rem', color: 'var(--ak-text-muted)' }}>
                    {started
                      ? 'PlayerActivity đã unbind, nhưng Foreground Service vẫn sống!'
                      : 'Không có Activity nào bind.'}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: 2-Lock Service Engine SVG */}
        <div className={styles.stageCard}>
          <svg
            className={styles.stageSvg}
            viewBox="0 0 420 264"
            role="img"
            aria-label="Mô hình 2 ổ khóa Started và Bound giải thích khi nào Hybrid Service bị onDestroy"
          >
            <text x="18" y="24" className={styles.svgTitle}>
              Quy tắc sống còn của Hybrid Service: Chỉ onDestroy() khi CẢ 2 KHÓA ĐỀU TẮT!
            </text>

            {/* Lock 1: Started Flag */}
            <rect
              x="22"
              y="42"
              width="176"
              height="82"
              rx="11"
              className={`${styles.svgCard} ${started ? styles.svgGreen : ''}`}
              strokeDasharray={started ? undefined : '4 3'}
            />
            <text x="110" y="64" textAnchor="middle" className={styles.svgTitle}>
              Khóa 1 · Started Flag
            </text>
            <text
              x="110"
              y="88"
              textAnchor="middle"
              fontSize="12"
              fontWeight="800"
              fill={started ? '#22c55e' : 'var(--ak-text-muted)'}
            >
              {started ? '🔒 ĐANG GIỮ SỐNG' : '🔓 Đã mở (OFF)'}
            </text>
            <text x="110" y="108" textAnchor="middle" fontSize="8" fill="var(--ak-text-muted)">
              Bật: startService · Tắt: stopSelf()
            </text>

            {/* Lock 2: Bound Clients */}
            <rect
              x="222"
              y="42"
              width="176"
              height="82"
              rx="11"
              className={`${styles.svgCard} ${bound ? styles.svgBlue : ''}`}
              strokeDasharray={bound ? undefined : '4 3'}
            />
            <text x="310" y="64" textAnchor="middle" className={styles.svgTitle}>
              Khóa 2 · Bound Clients
            </text>
            <text
              x="310"
              y="88"
              textAnchor="middle"
              fontSize="12"
              fontWeight="800"
              fill={bound ? '#3b82f6' : 'var(--ak-text-muted)'}
            >
              {bound ? '🔒 1 Client đang bind' : '🔓 0 Client (OFF)'}
            </text>
            <text x="310" y="108" textAnchor="middle" fontSize="8" fill="var(--ak-text-muted)">
              Bật: bindService · Tắt: unbindService
            </text>

            {/* Connectors down into MusicService */}
            <path
              d="M 110 124 L 110 158 L 164 158"
              className={started ? styles.svgDashGreen : undefined}
              stroke={started ? '#22c55e' : 'var(--ak-card-border)'}
              strokeWidth="2"
              fill="none"
            />
            <path
              d="M 310 124 L 310 158 L 256 158"
              className={bound ? styles.svgDashBlue : undefined}
              stroke={bound ? '#3b82f6' : 'var(--ak-card-border)'}
              strokeWidth="2"
              fill="none"
            />

            {/* Central Service Box */}
            <rect
              x="76"
              y="150"
              width="268"
              height="94"
              rx="13"
              className={`${styles.svgCard} ${
                alive ? styles.svgGreen : wasEverAlive ? styles.svgRed : ''
              }`}
              strokeDasharray={alive ? undefined : '5 4'}
            />
            <text x="210" y="176" textAnchor="middle" fontSize="12" fontWeight="800" fill="var(--ifm-font-color-base)">
              MusicService
            </text>
            <text
              x="210"
              y="200"
              textAnchor="middle"
              fontSize="11"
              fontWeight="800"
              fill={alive ? '#22c55e' : wasEverAlive ? '#ef4444' : 'var(--ak-text-muted)'}
            >
              {alive
                ? started && bound
                  ? '● ĐANG SỐNG (Hybrid: Started + Bound)'
                  : started
                    ? '● ĐANG SỐNG (Foreground · Chạy nền!)'
                    : '● ĐANG SỐNG (Chỉ Bound · Chờ unbind)'
                : wasEverAlive
                  ? '✕ ĐÃ HỦY (onDestroy đã chạy)'
                  : '○ Chưa khởi tạo'}
            </text>
            <text x="210" y="224" textAnchor="middle" fontSize="8.4" fill="var(--ak-text-muted)">
              {alive
                ? 'Chú ý: Callback chạy trên Main Thread — việc nặng phải đẩy sang Coroutine IO!'
                : 'Cả 2 khóa đều tắt -> OS giải phóng Service sạch sẽ.'}
            </text>
          </svg>
        </div>
      </div>
    </>
  );
}

/* ══════════════════════════════════════════════════════════════════
   TAB 2: OS Kill Process — START_NOT_STICKY vs START_STICKY vs REDELIVER
   ══════════════════════════════════════════════════════════════════ */

function StartCommandFlagsVisualizer() {
  const [phase, setPhase] = useState('running'); // 'running' | 'killed' | 'recovered'

  const cards = [
    {
      id: 'not_sticky',
      title: 'START_NOT_STICKY',
      useCase: 'Sync định kỳ / Tác vụ không gấp',
      running: 'Đang chạy với Intent("file.pdf")',
      killed: 'Process bị OS kill 💥',
      recovered: 'KHÔNG tự bật lại (Chờ Intent mới)',
      recTone: 'badgeRed',
      recHighlight: false,
      recDetail: 'Tiết kiệm tài nguyên — phù hợp tác vụ sẽ tự chạy lại ở chu kỳ sau.',
    },
    {
      id: 'sticky',
      title: 'START_STICKY',
      useCase: 'Phát nhạc / Service duy trì trạng thái',
      running: 'Đang chạy với Intent("file.pdf")',
      killed: 'Process bị OS kill 💥',
      recovered: 'Tự hồi sinh · intent == null!',
      recTone: 'badgeAmber',
      recHighlight: true,
      recDetail: 'OS gọi lại onStartCommand(intent = null) -> Bắt buộc kiểm tra null để tránh crash!',
    },
    {
      id: 'redeliver',
      title: 'START_REDELIVER_INTENT',
      useCase: 'Tải 1 file cụ thể phải xong',
      running: 'Đang chạy với Intent("file.pdf")',
      killed: 'Process bị OS kill 💥',
      recovered: 'Tự hồi sinh · Gửi lại Intent("file.pdf")!',
      recTone: 'badgeGreen',
      recHighlight: true,
      recDetail: 'OS gửi lại đúng Intent cuối cùng chưa hoàn tất trước khi bị kill.',
    },
  ];

  return (
    <>
      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          <button
            type="button"
            className={`${styles.btn} ${phase === 'running' ? styles.btnPrimary : ''}`}
            onClick={() => setPhase('running')}
          >
            1. Đang chạy (nhận Intent(&quot;file.pdf&quot;))
          </button>
          <button
            type="button"
            className={`${styles.btn} ${phase === 'killed' ? styles.btnDanger : ''}`}
            onClick={() => setPhase('killed')}
          >
            2. 💥 OS Kill Process (Thiếu RAM)
          </button>
          <button
            type="button"
            className={`${styles.btn} ${phase === 'recovered' ? styles.btnAmber : ''}`}
            onClick={() => setPhase('recovered')}
          >
            3. ♻ Khi máy có lại RAM
          </button>
        </div>
      </div>

      <div
        className={`${styles.caption} ${
          phase === 'killed' ? styles.captionDanger : phase === 'recovered' ? styles.captionAmber : ''
        }`}
      >
        {phase === 'running'
          ? 'Cả 3 Service đều đang xử lý Intent("file.pdf"). Hãy bấm "2. 💥 OS Kill Process" rồi "3. ♻ Khi máy có lại RAM" để so sánh hành vi của Android!'
          : phase === 'killed'
            ? 'Low Memory Killer (LMK) vừa giết toàn bộ Process! Giờ bấm "3. ♻ Khi máy có lại RAM" để xem OS xử lý từng loại giá trị trả về của onStartCommand().'
            : 'Kết quả sau khi có lại RAM: chỉ START_STICKY (với intent = null!) và START_REDELIVER_INTENT (gửi lại đúng Intent cũ) được OS tự khởi động lại.'}
      </div>

      <div className={styles.factStrip}>
        {cards.map((c) => {
          const borderColor =
            phase === 'killed'
              ? 'rgba(239, 68, 68, 0.5)'
              : phase === 'recovered'
                ? c.id === 'redeliver'
                  ? 'rgba(27, 156, 90, 0.55)'
                  : c.id === 'sticky'
                    ? 'rgba(245, 158, 11, 0.55)'
                    : 'rgba(239, 68, 68, 0.4)'
                : 'var(--ak-card-border)';

          return (
            <div
              key={c.id}
              className={styles.factChip}
              style={{ padding: '0.75rem', gap: '0.45rem', borderColor }}
            >
              <span className={styles.factLabel} style={{ color: 'var(--ifm-font-color-base)', fontSize: '0.74rem' }}>
                {c.title}
              </span>
              <span
                className={`${styles.badge} ${
                  phase === 'running'
                    ? styles.badgeBlue
                    : phase === 'killed'
                      ? styles.badgeRed
                      : styles[c.recTone]
                }`}
                style={{ alignSelf: 'flex-start', whiteSpace: 'normal', lineHeight: 1.35 }}
              >
                {phase === 'running' ? c.running : phase === 'killed' ? c.killed : c.recovered}
              </span>
              <span style={{ fontSize: '0.73rem', color: 'var(--ak-text-muted)', lineHeight: 1.45 }}>
                {phase === 'recovered' ? c.recDetail : `Phù hợp: ${c.useCase}`}
              </span>
            </div>
          );
        })}
      </div>
    </>
  );
}

export function ServiceLifecycleDemo() {
  const [tab, setTab] = useState('hybrid');

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>Mô phỏng tương tác · Service Lifecycle</span>
          <span className={styles.title}>
            Cơ chế 2 khóa của Hybrid Service &amp; Hồi sinh sau OS Kill (START_STICKY)
          </span>
        </div>

        <div className={styles.tabs} role="tablist" aria-label="Chọn mô phỏng Service">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'hybrid'}
            className={`${styles.tabBtn} ${tab === 'hybrid' ? styles.tabBtnActive : ''}`}
            onClick={() => setTab('hybrid')}
          >
            1. Hybrid Service (2 khóa)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'sticky'}
            className={`${styles.tabBtn} ${tab === 'sticky' ? styles.tabBtnActive : ''}`}
            onClick={() => setTab('sticky')}
          >
            2. OS Kill &amp; START_STICKY
          </button>
        </div>
      </div>

      {tab === 'hybrid' ? <HybridServiceVisualizer /> : <StartCommandFlagsVisualizer />}
    </div>
  );
}

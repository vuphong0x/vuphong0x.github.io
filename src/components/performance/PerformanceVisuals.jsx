import React, { useState } from 'react';
import styles from '../android-core/activityFragmentVisuals.module.css';

/* ══════════════════════════════════════════════════════════════════
   TAB 1: COLD / WARM / HOT STARTUP TIMELINE + BASELINE PROFILES
   ══════════════════════════════════════════════════════════════════ */

const STARTUP_PROFILES = {
  cold: {
    label: 'Cold Start',
    raw: [
      { name: 'Fork Process', ms: 160, color: '#64748b' },
      { name: 'ContentProviders', ms: 210, color: '#ef4444' },
      { name: 'App.onCreate()', ms: 260, color: '#f59e0b' },
      { name: 'Activity + Frame 1 (TTID)', ms: 240, color: '#3b82f6' },
      { name: 'Load Data → TTFD', ms: 340, color: '#8b5cf6' },
    ],
    optimized: [
      { name: 'Fork Process', ms: 140, color: '#64748b' },
      { name: 'App Startup (Gọn)', ms: 65, color: '#22c55e' },
      { name: 'App.onCreate (Lazy)', ms: 75, color: '#22c55e' },
      { name: 'AOT + Frame 1 (TTID)', ms: 130, color: '#3b82f6' },
      { name: 'Cache → TTFD', ms: 160, color: '#22c55e' },
    ],
    desc: 'Cold Start tạo mới hoàn toàn OS Process, chạy toàn bộ ContentProvider tuần tự trên Main Thread rồi mới tới Application.onCreate() và Activity.',
  },
  warm: {
    label: 'Warm Start',
    raw: [
      { name: 'Activity.onCreate()', ms: 140, color: '#3b82f6' },
      { name: 'Inflate + Frame 1 (TTID)', ms: 150, color: '#f59e0b' },
      { name: 'Khôi phục Data → TTFD', ms: 220, color: '#8b5cf6' },
    ],
    optimized: [
      { name: 'Activity.onCreate()', ms: 85, color: '#22c55e' },
      { name: 'AOT + Frame 1 (TTID)', ms: 90, color: '#3b82f6' },
      { name: 'Cache → TTFD', ms: 110, color: '#22c55e' },
    ],
    desc: 'Warm Start tái sử dụng Process & Application đang sống trong RAM, chỉ tạo lại Activity và nạp lại cây View.',
  },
  hot: {
    label: 'Hot Start',
    raw: [
      { name: 'onRestart → onResume', ms: 55, color: '#22c55e' },
      { name: 'Vẽ lại Frame (TTID)', ms: 45, color: '#3b82f6' },
    ],
    optimized: [
      { name: 'onRestart → onResume', ms: 38, color: '#22c55e' },
      { name: 'Vẽ lại Frame (TTID)', ms: 32, color: '#3b82f6' },
    ],
    desc: 'Hot Start giữ nguyên cả Process lẫn Activity trong bộ nhớ — hệ thống chỉ đưa Activity từ background quay lại foreground.',
  },
};

function StartupTimelineTab() {
  const [kind, setKind] = useState('cold');
  const [optimized, setOptimized] = useState(false);

  const profile = STARTUP_PROFILES[kind];
  const segments = optimized ? profile.optimized : profile.raw;
  const totalMs = segments.reduce((sum, s) => sum + s.ms, 0);
  const ttidMs =
    kind === 'hot'
      ? totalMs
      : segments.slice(0, segments.length - 1).reduce((sum, s) => sum + s.ms, 0);
  const maxBarMs = 1250;

  return (
    <>
      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          {Object.entries(STARTUP_PROFILES).map(([k, p]) => (
            <button
              key={k}
              type="button"
              className={`${styles.btn} ${kind === k ? styles.btnPrimary : ''}`}
              onClick={() => setKind(k)}
            >
              {p.label}
            </button>
          ))}
          <button
            type="button"
            className={`${styles.btn} ${optimized ? styles.btnPrimary : styles.btnAmber}`}
            onClick={() => setOptimized((o) => !o)}
          >
            {optimized ? '✓ Đã bật Baseline Profile + Defer SDK' : '⚡ Thử bật Baseline Profile + Defer SDK'}
          </button>
        </div>

        <span className={`${styles.badge} ${optimized ? styles.badgeGreen : styles.badgeAmber}`}>
          TTID: {ttidMs}ms · TTFD: {totalMs}ms
        </span>
      </div>

      <div className={styles.caption}>
        <strong>{profile.label}:</strong> {profile.desc}{' '}
        {optimized
          ? 'Sau khi gom ContentProvider, defer SDK nặng và biên dịch trước bằng Baseline Profile, thời gian tới frame đầu (TTID) và dữ liệu đầy đủ (TTFD) giảm mạnh!'
          : 'Hãy bấm "⚡ Thử bật Baseline Profile + Defer SDK" để thấy tác động lên từng chặng trên Main Thread!'}
      </div>

      <div className={styles.stageCard} style={{ padding: '0.9rem' }}>
        <div style={{ display: 'flex', height: 34, borderRadius: 9, overflow: 'hidden', background: 'var(--ak-card-bg)', border: '1px solid var(--ak-card-border)' }}>
          {segments.map((seg) => (
            <div
              key={seg.name}
              title={`${seg.name}: ${seg.ms}ms`}
              style={{
                width: `${(seg.ms / maxBarMs) * 100}%`,
                background: seg.color,
                color: '#ffffff',
                fontSize: '0.7rem',
                fontWeight: 800,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                padding: '0 4px',
                transition: 'width 0.35s ease',
              }}
            >
              {seg.ms}ms
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', marginTop: '0.7rem', fontSize: '0.74rem' }}>
          {segments.map((seg) => (
            <span key={seg.name} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <span style={{ width: 10, height: 10, borderRadius: 3, background: seg.color, display: 'inline-block' }} />
              <strong>{seg.name}:</strong> {seg.ms}ms
            </span>
          ))}
        </div>
      </div>
    </>
  );
}

/* ══════════════════════════════════════════════════════════════════
   TAB 2: 16.6ms (60Hz) / 8.3ms (120Hz) FRAME BUDGET & JANK DEMO
   ══════════════════════════════════════════════════════════════════ */

function FrameBudgetTab() {
  const [hz, setHz] = useState(60); // 60 | 120
  const [tasks, setTasks] = useState({ json: false, disk: false, layout: false });

  const budget = hz === 60 ? 16.6 : 8.3;
  const baseMs = 4.2;
  const frameMs =
    baseMs + (tasks.json ? 8.5 : 0) + (tasks.disk ? 11.5 : 0) + (tasks.layout ? 5.5 : 0);
  const dropped = frameMs > budget ? Math.ceil(frameMs / budget) - 1 : 0;
  const isJank = dropped > 0;

  const toggleTask = (k) => setTasks((t) => ({ ...t, [k]: !t[k] }));

  return (
    <>
      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          <div className={styles.modePills} role="group" aria-label="Tần số quét màn hình">
            <button
              type="button"
              className={`${styles.modeBtn} ${hz === 60 ? styles.modeBtnGood : ''}`}
              onClick={() => setHz(60)}
            >
              60 Hz (16.6ms / frame)
            </button>
            <button
              type="button"
              className={`${styles.modeBtn} ${hz === 120 ? styles.modeBtnGood : ''}`}
              onClick={() => setHz(120)}
            >
              120 Hz (8.3ms / frame)
            </button>
          </div>

          <button
            type="button"
            className={`${styles.btn} ${tasks.json ? styles.btnDanger : ''}`}
            onClick={() => toggleTask('json')}
          >
            + Parse JSON trên Main (+8.5ms)
          </button>
          <button
            type="button"
            className={`${styles.btn} ${tasks.disk ? styles.btnDanger : ''}`}
            onClick={() => toggleTask('disk')}
          >
            + Đọc Disk / Prefs (+11.5ms)
          </button>
          <button
            type="button"
            className={`${styles.btn} ${tasks.layout ? styles.btnAmber : ''}`}
            onClick={() => toggleTask('layout')}
          >
            + Layout lồng nhau (+5.5ms)
          </button>
        </div>
      </div>

      <div className={`${styles.caption} ${isJank ? styles.captionDanger : ''}`}>
        {isJank
          ? `JANK (RỚT ${dropped} KHUNG HÌNH!): Main Thread mất ${frameMs.toFixed(1)}ms > ngân sách ${budget}ms ở ${hz}Hz -> VSYNC đi qua mà chưa kịp vẽ xong, người dùng thấy cuộn bị khựng!`
          : `MƯỢT (${frameMs.toFixed(1)}ms ≤ ${budget}ms ở ${hz}Hz): Mọi khung hình đều hoàn tất trước nhịp VSYNC kế tiếp. Hãy bật thử 1 tác vụ nặng trên Main Thread hoặc chuyển sang 120Hz!`}
      </div>

      <div className={styles.stageCard}>
        <svg className={styles.stageSvg} viewBox="0 0 640 148" role="img" aria-label="Biểu đồ so sánh thời gian vẽ 1 khung hình với mốc ngân sách VSYNC">
          {/* VSYNC deadline lines */}
          {[1, 2, 3].map((slot) => {
            const vx = 40 + slot * 175;
            return (
              <g key={slot}>
                <line x1={vx} y1="16" x2={vx} y2="118" stroke="#f59e0b" strokeDasharray="4 3" strokeWidth="1.6" />
                <text x={vx} y="134" textAnchor="middle" fontSize="8.6" fontWeight="700" fill="#f59e0b">
                  VSYNC #{slot} ({(budget * slot).toFixed(1)}ms)
                </text>
              </g>
            );
          })}

          {/* Frame Duration Bar */}
          <rect
            x="40"
            y="44"
            width={Math.min(560, (frameMs / budget) * 175)}
            height="44"
            rx="10"
            fill={isJank ? 'rgba(239, 68, 68, 0.26)' : 'rgba(27, 156, 90, 0.26)'}
            stroke={isJank ? '#ef4444' : '#22c55e'}
            strokeWidth="2"
            style={{ transition: 'width 0.3s ease' }}
          />
          <text
            x="54"
            y="71"
            fontSize="10.5"
            fontWeight="800"
            fill={isJank ? '#ef4444' : '#22c55e'}
          >
            Frame hiện tại: {frameMs.toFixed(1)}ms {isJank ? `→ Rớt ${dropped} frame (Jank!)` : '→ Đạt chuẩn mượt ✓'}
          </text>
        </svg>
      </div>
    </>
  );
}

export function StartupAndFrameBudgetDemo() {
  const [tab, setTab] = useState('startup');

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>Mô phỏng hiệu năng · Startup &amp; VSYNC</span>
          <span className={styles.title}>
            Timeline Cold/Warm/Hot Startup &amp; Ngân sách khung hình 16.6ms / 8.3ms
          </span>
        </div>

        <div className={styles.tabs} role="tablist" aria-label="Chọn mô phỏng hiệu năng">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'startup'}
            className={`${styles.tabBtn} ${tab === 'startup' ? styles.tabBtnActive : ''}`}
            onClick={() => setTab('startup')}
          >
            1. Cold / Warm / Hot Startup
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'jank'}
            className={`${styles.tabBtn} ${tab === 'jank' ? styles.tabBtnActive : ''}`}
            onClick={() => setTab('jank')}
          >
            2. Ngân sách 60Hz / 120Hz (Jank)
          </button>
        </div>
      </div>

      {tab === 'startup' ? <StartupTimelineTab /> : <FrameBudgetTab />}
    </div>
  );
}

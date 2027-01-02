import React, { useEffect, useState } from 'react';
import styles from './activityFragmentVisuals.module.css';

const STAGES = [
  {
    id: 0,
    short: '1. Window',
    api: 'onCreate()',
    caption:
      'Activity chỉ mới mở một khung cửa sổ trống (PhoneWindow). Chưa có nút bấm nào và màn hình vẫn tối đen.',
  },
  {
    id: 1,
    short: '2. Inflate XML',
    api: 'setContentView()',
    caption:
      'LayoutInflater đổ các View từ file XML vào trong DecorView (R.id.content). Lúc này View chỉ là object trong RAM — ViewRootImpl CHƯA được tạo!',
  },
  {
    id: 2,
    short: '3. Gắn Cầu Nối',
    api: 'handleResumeActivity()',
    caption:
      'Tới bước resume, WindowManager.addView() mới tạo ViewRootImpl để nối DecorView ra hệ điều hành (WMS).',
  },
  {
    id: 3,
    short: '4. Đo → Đặt → Vẽ',
    api: 'Measure → Layout → Draw',
    caption:
      'ViewRootImpl quét cây View 3 lượt: Đo kích thước (Measure) → Đặt tọa độ (Layout) → Tô màu vào khung ảnh Surface Buffer (Draw).',
  },
  {
    id: 4,
    short: '5. Ghép Layer',
    api: 'SurfaceFlinger (60Hz)',
    caption:
      'SurfaceFlinger chồng 3 tấm kính trong suốt (Status Bar + App Surface + Nav Bar) thành 1 ảnh hoàn chỉnh và chiếu lên màn hình!',
  },
];

export function ActivityRenderPipelineDemo() {
  const [stage, setStage] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [subPhase, setSubPhase] = useState(0); // 0: Measure, 1: Layout, 2: Draw (during stage 3)
  const [drawScan, setDrawScan] = useState(0);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setPlaying(false);
    }
  }, []);

  // Auto-advance stages smoothly
  useEffect(() => {
    if (!playing) return undefined;
    const ms = stage === 3 ? 3300 : stage === 4 ? 2600 : 2100;
    const id = setTimeout(() => {
      setStage((s) => (s >= STAGES.length - 1 ? 0 : s + 1));
    }, ms);
    return () => clearTimeout(id);
  }, [playing, stage]);

  // Animate Measure -> Layout -> Draw sub-steps while on Stage 3
  useEffect(() => {
    if (stage !== 3) {
      setSubPhase(0);
      setDrawScan(0);
      return undefined;
    }
    setSubPhase(0);
    const t1 = setTimeout(() => setSubPhase(1), 1000);
    const t2 = setTimeout(() => setSubPhase(2), 2000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [stage]);

  // Smooth scanline paint during Draw
  useEffect(() => {
    if (stage !== 3 || subPhase !== 2) return undefined;
    let raf;
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - start) / 950);
      setDrawScan(p);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [stage, subPhase]);

  const current = STAGES[stage];
  const hasXml = stage >= 1;
  const hasViewRoot = stage >= 2;
  const isMeasuring = stage === 3 && subPhase === 0;
  const isLayouting = stage === 3 && subPhase === 1;
  const isDrawing = stage === 3 && subPhase === 2;
  const isComposited = stage === 4;

  // Isometric layer spread: separated while approaching, merged tightly at stage 4
  const layerGap = isComposited ? 11 : 22;

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>Minh họa trực quan · Mục 1.1</span>
          <span className={styles.title}>Hành trình 1 file XML biến thành Pixel trên màn hình</span>
        </div>
        <div className={styles.controlGroup}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={() => setPlaying((p) => !p)}
          >
            {playing ? 'Tạm dừng' : 'Chạy tự động'}
          </button>
          <button
            type="button"
            className={styles.btn}
            onClick={() => {
              setPlaying(false);
              setStage(0);
            }}
          >
            Đặt lại
          </button>
        </div>
      </div>

      {/* 5 Clickable Stage Chips */}
      <div className={styles.stepBar} role="tablist" aria-label="Chọn giai đoạn render">
        {STAGES.map((st, idx) => (
          <button
            key={st.id}
            type="button"
            role="tab"
            aria-selected={stage === idx}
            className={`${styles.stepChip} ${stage === idx ? styles.stepChipActive : ''}`}
            onClick={() => {
              setPlaying(false);
              setStage(idx);
            }}
          >
            <span className={styles.stepChipNum}>{st.api}</span>
            <span>{st.short}</span>
          </button>
        ))}
      </div>

      <div className={styles.caption}>{current.caption}</div>

      <div className={styles.stageCard}>
        <svg
          className={styles.stageSvg}
          viewBox="0 0 680 296"
          role="img"
          aria-label="Minh họa trực quan XML thành cây View trong DecorView, qua ViewRootImpl đo vẽ và SurfaceFlinger ghép 3 lớp kính ra màn hình điện thoại"
        >
          {/* ═══ ZONE 1: APP MEMORY — XML -> DECORVIEW ═══ */}
          <text x="20" y="24" className={styles.svgTitle}>
            A. Trong App (RAM)
          </text>

          {/* XML Blueprint Sheet floating in at Stage 1 */}
          <g
            className={styles.smoothMove}
            style={{
              transform: `translate(${hasXml ? 18 : 6}px, 34px)`,
              opacity: hasXml ? 1 : 0.35,
            }}
          >
            <rect
              x="0"
              y="0"
              width="70"
              height="94"
              rx="8"
              fill="rgba(59,130,246,0.1)"
              stroke="#3b82f6"
              strokeWidth="1.4"
              strokeDasharray="4 3"
            />
            <text x="35" y="18" textAnchor="middle" fontSize="9.2" fontWeight="800" fill="#3b82f6">
              XML
            </text>
            <rect x="10" y="27" width="50" height="10" rx="3" fill="#3b82f6" opacity="0.45" />
            <rect x="10" y="43" width="38" height="8" rx="3" fill="#3b82f6" opacity="0.3" />
            <rect x="10" y="57" width="50" height="18" rx="4" fill="#22c55e" opacity="0.45" />
            <text x="35" y="87" textAnchor="middle" fontSize="7.6" fontWeight="700" fill="var(--ak-text-muted)">
              LayoutInflater
            </text>
          </g>

          {/* Arrow XML -> DecorView */}
          <path
            d="M 92 80 L 116 80"
            className={stage === 1 ? styles.svgDashBlue : undefined}
            stroke={hasXml ? '#3b82f6' : 'var(--ak-card-border)'}
            strokeWidth="2"
            fill="none"
          />

          {/* PhoneWindow + DecorView Frame */}
          <rect
            x="118"
            y="34"
            width="142"
            height="234"
            rx="14"
            className={`${styles.svgCard} ${stage === 0 ? styles.svgBlue : ''}`}
          />
          <text x="128" y="50" fontSize="9" fontWeight="700" fill="var(--ak-text-muted)">
            PhoneWindow
          </text>

          {/* DecorView inner */}
          <rect
            x="126"
            y="57"
            width="126"
            height="202"
            rx="10"
            className={`${styles.svgCard} ${stage === 1 ? styles.svgGreen : ''}`}
          />
          <text x="134" y="71" fontSize="8.8" fontWeight="700" fill="var(--ifm-font-color-base)">
            DecorView
          </text>
          {/* Status bar slot */}
          <rect x="134" y="77" width="110" height="16" rx="4" fill="rgba(148,163,184,0.22)" />
          <text x="189" y="88" textAnchor="middle" fontSize="7.6" fontWeight="700" fill="var(--ak-text-muted)">
            Status / Action Bar
          </text>

          {/* R.id.content */}
          <rect
            x="134"
            y="98"
            width="110"
            height="152"
            rx="8"
            fill="var(--ifm-background-color)"
            stroke={hasXml ? '#22c55e' : 'var(--ak-card-border)'}
            strokeDasharray={hasXml ? undefined : '4 3'}
            strokeWidth="1.3"
          />
          <text x="141" y="111" fontSize="7.8" fontWeight="700" fill="#22c55e">
            R.id.content
          </text>

          {/* Visual UI Blocks inside R.id.content */}
          {hasXml ? (
            <g>
              {/* Header block */}
              <rect
                x="143"
                y="119"
                width="92"
                height="26"
                rx="5"
                fill={stage >= 3 && (isDrawing || isComposited) ? 'rgba(59,130,246,0.26)' : 'rgba(148,163,184,0.16)'}
                stroke={isMeasuring ? '#38bdf8' : isLayouting ? '#f59e0b' : '#3b82f6'}
                strokeWidth="1.4"
              />
              <text x="189" y="135" textAnchor="middle" fontSize="8.2" fontWeight="700" fill="var(--ifm-font-color-base)">
                Header Title
              </text>

              {/* Card block */}
              <rect
                x="143"
                y="153"
                width="92"
                height="48"
                rx="6"
                fill={stage >= 3 && (isDrawing || isComposited) ? 'rgba(27,156,90,0.22)' : 'rgba(148,163,184,0.14)'}
                stroke={isMeasuring ? '#38bdf8' : isLayouting ? '#f59e0b' : '#22c55e'}
                strokeWidth="1.4"
              />
              <circle cx="159" cy="171" r="8" fill={stage >= 3 && (isDrawing || isComposited) ? '#22c55e' : 'rgba(148,163,184,0.4)'} />
              <rect x="173" y="166" width="52" height="6" rx="3" fill="rgba(148,163,184,0.45)" />
              <rect x="173" y="177" width="38" height="5" rx="2.5" fill="rgba(148,163,184,0.3)" />

              {/* Button block */}
              <rect
                x="143"
                y="211"
                width="92"
                height="28"
                rx="14"
                fill={stage >= 3 && (isDrawing || isComposited) ? '#22c55e' : 'rgba(148,163,184,0.2)'}
                stroke={isMeasuring ? '#38bdf8' : isLayouting ? '#f59e0b' : '#22c55e'}
                strokeWidth="1.3"
              />
              <text
                x="189"
                y="228"
                textAnchor="middle"
                fontSize="8.4"
                fontWeight="800"
                fill={stage >= 3 && (isDrawing || isComposited) ? '#0b1610' : 'var(--ifm-font-color-base)'}
              >
                Button
              </text>

              {/* Measure Rulers overlay */}
              {isMeasuring && (
                <g stroke="#38bdf8" strokeWidth="1.2">
                  <line x1="143" y1="115" x2="235" y2="115" />
                  <text x="189" y="113" textAnchor="middle" fontSize="7.4" fontWeight="800" fill="#38bdf8" stroke="none">
                    ← 320dp →
                  </text>
                  <line x1="239" y1="153" x2="239" y2="201" />
                  <text x="242" y="180" fontSize="7.2" fontWeight="800" fill="#38bdf8" stroke="none">
                    H
                  </text>
                </g>
              )}

              {/* Layout Coordinates overlay */}
              {isLayouting && (
                <g fill="#f59e0b" fontSize="7.2" fontWeight="800">
                  <circle cx="143" cy="119" r="3" />
                  <text x="148" y="126">(16, 24)</text>
                  <circle cx="143" cy="153" r="3" />
                  <text x="148" y="162">(16, 88)</text>
                  <circle cx="143" cy="211" r="3" />
                  <text x="148" y="219">(16, 180)</text>
                </g>
              )}

              {/* Draw Paint Scanline */}
              {isDrawing && (
                <g>
                  <rect
                    x="138"
                    y={114 + drawScan * 126}
                    width="102"
                    height="4"
                    rx="2"
                    fill="#22c55e"
                  />
                  <rect
                    x="138"
                    y="114"
                    width="102"
                    height={drawScan * 126}
                    fill="rgba(34,197,94,0.14)"
                  />
                </g>
              )}
            </g>
          ) : (
            <text x="189" y="176" textAnchor="middle" fontSize="8.8" fill="var(--ak-text-muted)">
              Trống
            </text>
          )}

          {/* ═══ ZONE 2: VIEWROOTIMPL BRIDGE + 3D SURFACEFLINGER LAYERS ═══ */}
          <text x="292" y="24" className={styles.svgTitle}>
            B. Cầu nối &amp; Ghép Layer (OS)
          </text>

          {/* Bridge DecorView -> ViewRootImpl */}
          <path
            d="M 260 92 L 296 92"
            className={hasViewRoot ? styles.svgDashGreen : undefined}
            stroke={hasViewRoot ? '#22c55e' : 'var(--ak-card-border)'}
            strokeDasharray="4 4"
            strokeWidth="2"
            fill="none"
          />

          {/* ViewRootImpl Box */}
          <rect
            x="296"
            y="42"
            width="174"
            height="96"
            rx="11"
            className={`${styles.svgCard} ${
              hasViewRoot ? (stage === 2 ? styles.svgAmber : styles.svgGreen) : ''
            }`}
            strokeDasharray={hasViewRoot ? undefined : '5 4'}
            opacity={hasViewRoot ? 1 : 0.45}
          />
          <text x="308" y="61" className={styles.svgTitle}>
            ViewRootImpl
          </text>
          <text
            x="460"
            y="61"
            textAnchor="end"
            fontSize="8.6"
            fontWeight="800"
            fill={hasViewRoot ? '#22c55e' : '#f59e0b'}
          >
            {hasViewRoot ? 'ĐÃ GẮN ✓' : 'CHƯA TẠO'}
          </text>

          {/* 3 Visual Traversal Pills */}
          {[
            { label: '1. Đo', sub: 'Measure', active: isMeasuring, done: stage > 3 || (stage === 3 && subPhase > 0), color: '#38bdf8' },
            { label: '2. Đặt', sub: 'Layout', active: isLayouting, done: stage > 3 || (stage === 3 && subPhase > 1), color: '#f59e0b' },
            { label: '3. Vẽ', sub: 'Draw', active: isDrawing, done: stage > 3, color: '#22c55e' },
          ].map((p, idx) => {
            const px = 304 + idx * 54;
            return (
              <g key={p.sub}>
                <rect
                  x={px}
                  y="74"
                  width="50"
                  height="52"
                  rx="8"
                  fill={p.active ? `${p.color}28` : p.done ? 'rgba(27,156,90,0.14)' : 'var(--ifm-background-color)'}
                  stroke={p.active ? p.color : p.done ? '#22c55e' : 'var(--ak-card-border)'}
                  strokeWidth={p.active ? '2' : '1.2'}
                />
                <text
                  x={px + 25}
                  y="96"
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="800"
                  fill={p.active ? p.color : p.done ? '#22c55e' : 'var(--ifm-font-color-base)'}
                >
                  {p.label}
                </text>
                <text
                  x={px + 25}
                  y="112"
                  textAnchor="middle"
                  fontSize="7.6"
                  fontWeight="600"
                  fill="var(--ak-text-muted)"
                >
                  {p.sub}
                </text>
              </g>
            );
          })}

          {/* Downward IPC line to SurfaceFlinger */}
          <path
            d="M 383 138 L 383 166"
            className={isComposited ? styles.svgDashGreen : undefined}
            stroke={isComposited ? '#22c55e' : 'var(--ak-card-border)'}
            strokeDasharray="4 4"
            strokeWidth="2"
            fill="none"
          />
          <text x="392" y="156" fontSize="8" fontWeight="700" fill="var(--ak-text-muted)">
            WMS · Surface Buffer
          </text>

          {/* 3D Isometric Glass Layers in SurfaceFlinger */}
          <rect
            x="296"
            y="166"
            width="174"
            height="102"
            rx="11"
            className={`${styles.svgCard} ${isComposited ? styles.svgGreen : ''}`}
            opacity={stage >= 3 ? 1 : 0.45}
          />
          <text x="308" y="183" className={styles.svgTitle}>
            SurfaceFlinger
          </text>
          <text x="460" y="183" textAnchor="end" fontSize="8.2" fontWeight="700" fill={isComposited ? '#22c55e' : 'var(--ak-text-muted)'}>
            {isComposited ? 'VSYNC 60Hz' : 'Chờ Buffer'}
          </text>

          {/* 3 Isometric Tilted Plates (Nav Bar + App Surface + Status Bar) */}
          <g transform="translate(383, 212)">
            {/* Bottom plate: App Surface */}
            <g
              className={styles.smoothMove}
              style={{ transform: `translate(0px, ${layerGap}px)` }}
            >
              <polygon
                points="-56,0 0,-18 56,0 0,18"
                fill="rgba(27, 156, 90, 0.25)"
                stroke="#22c55e"
                strokeWidth="1.5"
              />
              <text x="0" y="3" textAnchor="middle" fontSize="7.8" fontWeight="800" fill="#22c55e">
                App Surface
              </text>
            </g>

            {/* Middle plate: Nav Bar */}
            <g className={styles.smoothMove} style={{ transform: 'translate(0px, 0px)' }}>
              <polygon
                points="-56,0 0,-18 56,0 0,18"
                fill="rgba(59, 130, 246, 0.22)"
                stroke="#3b82f6"
                strokeWidth="1.4"
              />
              <text x="0" y="3" textAnchor="middle" fontSize="7.6" fontWeight="700" fill="#3b82f6">
                Navigation Bar
              </text>
            </g>

            {/* Top plate: Status Bar */}
            <g
              className={styles.smoothMove}
              style={{ transform: `translate(0px, ${-layerGap}px)` }}
            >
              <polygon
                points="-56,0 0,-18 56,0 0,18"
                fill="rgba(245, 158, 11, 0.22)"
                stroke="#f59e0b"
                strokeWidth="1.4"
              />
              <text x="0" y="3" textAnchor="middle" fontSize="7.6" fontWeight="700" fill="#f59e0b">
                Status Bar
              </text>
            </g>
          </g>

          {/* ═══ ZONE 3: REAL PHONE SCREEN RESULT ═══ */}
          <path
            d="M 470 218 C 492 218, 492 152, 514 152"
            className={isComposited ? styles.svgDashGreen : undefined}
            stroke={isComposited ? '#22c55e' : 'var(--ak-card-border)'}
            strokeDasharray="4 4"
            strokeWidth="2.2"
            fill="none"
          />

          <text x="590" y="24" textAnchor="middle" className={styles.svgTitle}>
            C. Màn hình thật
          </text>

          {/* Phone Bezel */}
          <rect
            x="520"
            y="34"
            width="140"
            height="236"
            rx="22"
            className={`${styles.svgCard} ${isComposited ? styles.svgGreen : ''}`}
            strokeWidth="2.2"
          />
          <rect x="568" y="43" width="44" height="4" rx="2" fill="var(--ak-card-border)" />
          <rect x="530" y="54" width="120" height="204" rx="12" fill="var(--ifm-background-color)" stroke="var(--ak-card-border)" />

          {isComposited ? (
            <g>
              {/* Crisp Rendered Android UI */}
              <rect x="530" y="54" width="120" height="16" rx="4" fill="rgba(245,158,11,0.22)" />
              <text x="538" y="65" fontSize="7.6" fontWeight="700" fill="var(--ifm-font-color-base)">
                9:41
              </text>
              <text x="642" y="65" textAnchor="end" fontSize="7.4" fontWeight="700" fill="#22c55e">
                100%
              </text>

              <rect x="530" y="70" width="120" height="26" fill="var(--ifm-color-primary)" />
              <text x="540" y="86" fontSize="9.2" fontWeight="800" fill="#0b1610">
                Header Title
              </text>

              <rect x="539" y="106" width="102" height="58" rx="8" fill="rgba(27,156,90,0.16)" stroke="#22c55e" strokeWidth="1.2" />
              <circle cx="557" cy="126" r="9" fill="#22c55e" />
              <rect x="572" y="120" width="58" height="7" rx="3.5" fill="var(--ifm-font-color-base)" opacity="0.65" />
              <rect x="572" y="132" width="42" height="5" rx="2.5" fill="var(--ak-text-muted)" opacity="0.65" />

              <rect x="539" y="176" width="102" height="30" rx="15" fill="#22c55e" />
              <text x="590" y="194" textAnchor="middle" fontSize="9.2" fontWeight="800" fill="#0b1610">
                Button
              </text>

              {/* Nav Bar */}
              <rect x="530" y="242" width="120" height="16" rx="4" fill="rgba(59,130,246,0.18)" />
              <rect x="572" y="248" width="36" height="3.5" rx="2" fill="#3b82f6" />
            </g>
          ) : stage === 3 ? (
            <g>
              {/* Live Wireframe / Painting preview */}
              <rect
                x="539"
                y="76"
                width="102"
                height="24"
                rx="5"
                fill={isDrawing ? 'rgba(59,130,246,0.22)' : 'none'}
                stroke={isMeasuring ? '#38bdf8' : isLayouting ? '#f59e0b' : '#22c55e'}
                strokeDasharray={isDrawing ? undefined : '4 2'}
              />
              <rect
                x="539"
                y="108"
                width="102"
                height="56"
                rx="7"
                fill={isDrawing ? 'rgba(27,156,90,0.2)' : 'none'}
                stroke={isMeasuring ? '#38bdf8' : isLayouting ? '#f59e0b' : '#22c55e'}
                strokeDasharray={isDrawing ? undefined : '4 2'}
              />
              <rect
                x="539"
                y="176"
                width="102"
                height="28"
                rx="14"
                fill={isDrawing ? 'rgba(27,156,90,0.35)' : 'none'}
                stroke={isMeasuring ? '#38bdf8' : isLayouting ? '#f59e0b' : '#22c55e'}
                strokeDasharray={isDrawing ? undefined : '4 2'}
              />
              <text
                x="590"
                y="234"
                textAnchor="middle"
                fontSize="8.8"
                fontWeight="800"
                fill={isMeasuring ? '#38bdf8' : isLayouting ? '#f59e0b' : '#22c55e'}
              >
                {isMeasuring ? 'Đang đo (Measure)...' : isLayouting ? 'Đặt tọa độ (Layout)...' : 'Đang tô màu (Draw)...'}
              </text>
            </g>
          ) : (
            <g>
              <text x="590" y="148" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="var(--ak-text-muted)">
                Màn hình tối
              </text>
              <text x="590" y="164" textAnchor="middle" fontSize="8.2" fill="var(--ak-text-muted)">
                {hasViewRoot ? 'Đã mở Surface, chờ vẽ' : 'Chưa gắn vào hệ thống'}
              </text>
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}

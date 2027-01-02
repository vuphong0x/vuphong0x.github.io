import React, { useState } from 'react';
import styles from '../android-core/activityFragmentVisuals.module.css';

/* ══════════════════════════════════════════════════════════════════
   1. OFFLINE-FIRST SSOT & OUTBOX SYNC DEMO (offline-first.md)
   ══════════════════════════════════════════════════════════════════ */

const SAMPLE_TEXTS = ['Chào bạn!', 'Đã nhận hàng nhé', 'Gửi mình hóa đơn', 'OK hẹn mai!'];

export function OfflineFirstSyncDemo() {
  const [online, setOnline] = useState(false);
  const [dropFirstResponse, setDropFirstResponse] = useState(true);
  const [messages, setMessages] = useState([]);
  const [serverIds, setServerIds] = useState([]);
  const [log, setLog] = useState(
    'Wi-Fi đang TẮT. Hãy bấm "💬 Gửi tin nhắn" để thấy UI hiện ngay từ Room (PENDING) + ghi vào Outbox trong 1 transaction!',
  );

  const sendMessage = () => {
    if (messages.length >= 4) return;
    const idx = messages.length;
    const id = `msg-${idx + 1}`;
    const text = SAMPLE_TEXTS[idx];
    const nextMsg = { id, text, status: 'PENDING', retries: 0 };
    const nextList = [...messages, nextMsg];
    setMessages(nextList);

    if (!online) {
      setLog(
        `Đã ghi ${id} vào Room (PENDING) + Outbox trong cùng withTransaction! UI hiện ngay dù Wi-Fi TẮT. Bật Wi-Fi để WorkManager đồng bộ!`,
      );
    } else {
      syncMessages(nextList, serverIds, true);
    }
  };

  const syncMessages = (currentMsgs, currentServerIds, isOnlineNow) => {
    if (!isOnlineNow) {
      setLog('Đang ngoại tuyến — các bản ghi PENDING vẫn nằm an toàn trong Outbox chờ mạng.');
      return;
    }

    const pending = currentMsgs.filter((m) => m.status === 'PENDING' || m.status === 'RETRY');
    if (pending.length === 0) {
      setLog('Outbox trống — mọi tin nhắn đã đồng bộ (SENT ✓).');
      return;
    }

    // If dropFirstResponse enabled and first pending message hasn't retried yet: simulate commit on server + lost response!
    const target = pending[0];
    if (dropFirstResponse && target.retries === 0) {
      const nextServer = currentServerIds.includes(target.id)
        ? currentServerIds
        : [...currentServerIds, target.id];
      setServerIds(nextServer);
      setMessages(
        currentMsgs.map((m) =>
          m.id === target.id ? { ...m, status: 'RETRY', retries: 1 } : m,
        ),
      );
      setLog(
        `TIMEOUT SAU COMMIT: Server ĐÃ lưu ${target.id}, nhưng response rớt mạng! Client giữ Outbox (RETRY). Bấm "↻ Đồng bộ Outbox" để thấy Server chống trùng bằng clientId=${target.id}!`,
      );
      return;
    }

    // Normal / Idempotent sync of all pending
    const nextServer = [...currentServerIds];
    let deduped = false;
    for (const m of pending) {
      if (nextServer.includes(m.id)) {
        deduped = true;
      } else {
        nextServer.push(m.id);
      }
    }
    setServerIds(nextServer);
    setMessages(currentMsgs.map((m) => ({ ...m, status: 'SENT' })));
    setLog(
      deduped
        ? `IDEMPOTENT RETRY THÀNH CÔNG: Server nhận lại cùng clientId (${target.id}), phát hiện đã tồn tại -> trả 200 OK mà KHÔNG tạo tin nhắn trùng! (Server có đúng ${nextServer.length} tin ✓)`
        : `Đồng bộ thành công ${pending.length} tin nhắn từ Outbox -> Room cập nhật SENT ✓ và xóa khỏi Outbox!`,
    );
  };

  const toggleOnline = () => {
    const next = !online;
    setOnline(next);
    if (next) {
      syncMessages(messages, serverIds, true);
    } else {
      setLog('Đã TẮT Wi-Fi. Bạn vẫn tiếp tục gửi tin nhắn bình thường vào Room + Outbox.');
    }
  };

  const resetAll = () => {
    setOnline(false);
    setMessages([]);
    setServerIds([]);
    setLog('Đã đặt lại. Thử gửi 1–2 tin nhắn khi Wi-Fi TẮT rồi bật Wi-Fi để xem cơ chế Outbox + Idempotency!');
  };

  const outboxItems = messages.filter((m) => m.status !== 'SENT');

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>Mô phỏng tương tác · Offline-First SSOT</span>
          <span className={styles.title}>
            Room làm Single Source of Truth + Hàng đợi Outbox &amp; Chống trùng bằng Idempotency
          </span>
        </div>
        <span className={`${styles.badge} ${online ? styles.badgeGreen : styles.badgeRed}`}>
          {online ? 'Wi-Fi: ONLINE' : 'Wi-Fi: OFFLINE'}
        </span>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            disabled={messages.length >= 4}
            onClick={sendMessage}
          >
            💬 Gửi tin nhắn ({messages.length}/4)
          </button>
          <button
            type="button"
            className={`${styles.btn} ${online ? styles.btnPrimary : styles.btnDanger}`}
            onClick={toggleOnline}
          >
            {online ? 'Tắt Wi-Fi' : 'Bật Wi-Fi (Online)'}
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnAmber}`}
            disabled={!online || outboxItems.length === 0}
            onClick={() => syncMessages(messages, serverIds, online)}
          >
            ↻ Đồng bộ Outbox ({outboxItems.length})
          </button>
          <button
            type="button"
            className={styles.btn}
            onClick={() => setDropFirstResponse((d) => !d)}
          >
            Rớt response lần đầu: {dropFirstResponse ? 'BẬT' : 'TẮT'}
          </button>
          <button type="button" className={styles.btn} onClick={resetAll}>
            Đặt lại
          </button>
        </div>
      </div>

      <div
        className={`${styles.caption} ${
          messages.some((m) => m.status === 'RETRY') ? styles.captionAmber : ''
        }`}
      >
        {log}
      </div>

      <div className={styles.factStrip}>
        {/* Column 1: UI reading Flow from Room */}
        <div className={styles.factChip} style={{ padding: '0.72rem', gap: '0.4rem' }}>
          <span className={styles.factLabel}>1. Màn hình UI (Đọc Flow từ Room)</span>
          {messages.length === 0 ? (
            <span style={{ fontSize: '0.74rem', color: 'var(--ak-text-muted)' }}>Chưa có tin nhắn</span>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '0.75rem',
                  padding: '0.3rem 0.45rem',
                  borderRadius: 7,
                  background: 'var(--ak-card-bg)',
                  border: '1px solid var(--ak-card-border)',
                }}
              >
                <span>{m.text}</span>
                <span
                  className={`${styles.badge} ${
                    m.status === 'SENT'
                      ? styles.badgeGreen
                      : m.status === 'RETRY'
                        ? styles.badgeRed
                        : styles.badgeAmber
                  }`}
                >
                  {m.status === 'SENT' ? 'SENT ✓' : m.status === 'RETRY' ? 'RETRY ↻' : 'PENDING ⏳'}
                </span>
              </div>
            ))
          )}
        </div>

        {/* Column 2: Room Outbox Table */}
        <div className={styles.factChip} style={{ padding: '0.72rem', gap: '0.4rem' }}>
          <span className={styles.factLabel}>2. Bảng Outbox trong Room</span>
          {outboxItems.length === 0 ? (
            <span style={{ fontSize: '0.74rem', color: 'var(--ifm-color-primary)', fontWeight: 700 }}>
              {messages.length > 0 ? 'Trống — Đã đồng bộ sạch ✓' : 'Chưa có thao tác chờ'}
            </span>
          ) : (
            outboxItems.map((m) => (
              <div
                key={m.id}
                style={{
                  fontSize: '0.73rem',
                  fontFamily: 'var(--ifm-font-family-monospace)',
                  padding: '0.3rem 0.45rem',
                  borderRadius: 7,
                  background: 'rgba(245, 158, 11, 0.1)',
                  border: '1px solid rgba(245, 158, 11, 0.45)',
                }}
              >
                clientId={m.id} · {m.status}
              </div>
            ))
          )}
        </div>

        {/* Column 3: Backend Server (Idempotency Store) */}
        <div className={styles.factChip} style={{ padding: '0.72rem', gap: '0.4rem' }}>
          <span className={styles.factLabel}>3. Server DB (Dedup theo clientId)</span>
          {serverIds.length === 0 ? (
            <span style={{ fontSize: '0.74rem', color: 'var(--ak-text-muted)' }}>Chưa nhận bản ghi nào</span>
          ) : (
            serverIds.map((id) => (
              <div
                key={id}
                style={{
                  fontSize: '0.73rem',
                  fontFamily: 'var(--ifm-font-family-monospace)',
                  padding: '0.3rem 0.45rem',
                  borderRadius: 7,
                  background: 'rgba(27, 156, 90, 0.1)',
                  border: '1px solid rgba(27, 156, 90, 0.45)',
                  color: 'var(--ifm-color-primary)',
                  fontWeight: 700,
                }}
              >
                ✓ Stored {id} (unique)
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   2. RETROFIT / OKHTTP 401 REFRESH STAMPEDE DEMO (retrofit.md)
   ══════════════════════════════════════════════════════════════════ */

const AUTH_STEPS = {
  stampede: [
    {
      title: '1. Cả 3 API cùng nhận 401 Unauthorized',
      reqs: ['401 (token v1)', '401 (token v1)', '401 (token v1)'],
      refreshCalls: 0,
      sessionState: 'Token v1 hết hạn',
      danger: false,
      caption: '/profile, /orders và /balance gọi song song khi Access Token v1 vừa hết hạn -> cả 3 cùng lọt vào OkHttp Authenticator.',
    },
    {
      title: '2. Không đồng bộ → Cả 3 CÙNG gọi /auth/refresh!',
      reqs: ['Gọi /refresh #1', 'Gọi /refresh #2!', 'Gọi /refresh #3!'],
      refreshCalls: 3,
      sessionState: 'LỖI REFRESH ROTATION!',
      danger: true,
      caption:
        'THẢM HỌA STAMPEDE: /refresh #1 đổi Refresh Token mới (v2) và hủy Refresh Token cũ; /refresh #2 & #3 gửi lại Refresh Token đã bị hủy -> Backend phát hiện reuse và THU HỒI TOÀN BỘ PHIÊN!',
    },
    {
      title: '3. Hậu quả: User bị đá ra màn hình Login!',
      reqs: ['401 Forced Logout ✕', '401 Forced Logout ✕', '401 Forced Logout ✕'],
      refreshCalls: 3,
      sessionState: 'BỊ LOGOUT NGOÀI Ý MUỐN ✕',
      danger: true,
      caption: 'Chỉ vì mở 3 API song song lúc token hết hạn, người dùng bị đăng xuất oan khỏi ứng dụng!',
    },
  ],
  singleFlight: [
    {
      title: '1. Cả 3 API cùng nhận 401 Unauthorized',
      reqs: ['401 (token v1)', '401 (token v1)', '401 (token v1)'],
      refreshCalls: 0,
      sessionState: 'Token v1 hết hạn',
      danger: false,
      caption: '/profile, /orders và /balance cùng gặp 401 với token v1 và đi vào Authenticator cô lập.',
    },
    {
      title: '2. Chỉ 1 luồng chạy /refresh — 2 luồng kia chờ & kiểm tra version',
      reqs: ['Đang gọi /refresh → v2', 'Chờ kết quả refresh...', 'Chờ kết quả refresh...'],
      refreshCalls: 1,
      sessionState: 'Refresh thành công → v2 ✓',
      danger: false,
      caption:
        'Single-flight: Request 1 gọi /auth/refresh (đúng 1 lần!) lấy token v2. Request 2 & 3 vào sau thấy request.token (v1) != currentToken (v2) nên KHÔNG gọi refresh nữa!',
    },
    {
      title: '3. Cả 3 tự retry với Bearer v2 → 200 OK!',
      reqs: ['Retry v2 → 200 OK ✓', 'Retry v2 → 200 OK ✓', 'Retry v2 → 200 OK ✓'],
      refreshCalls: 1,
      sessionState: 'Phiên ổn định (v2) ✓',
      danger: false,
      caption:
        'Cả 3 API hoàn tất mượt mà với đúng 1 lần gọi /refresh, có giới hạn số lần retry để tránh vòng lặp vô hạn và kiểm tra đúng session hiện tại trước khi lưu token.',
    },
  ],
};

export function RetrofitAuth401Demo() {
  const [mode, setMode] = useState('stampede'); // 'stampede' | 'singleFlight'
  const [step, setStep] = useState(0);

  const steps = AUTH_STEPS[mode];
  const current = steps[step];
  const endpoints = ['GET /profile', 'GET /orders', 'GET /balance'];

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>Mô phỏng tương tác · OkHttp Authenticator 401</span>
          <span className={styles.title}>
            3 API đồng thời gặp 401: Refresh Stampede (Logout oan) vs Single-Flight (Chuẩn)
          </span>
        </div>

        <div className={styles.modePills} role="group" aria-label="Chọn cách xử lý 401">
          <button
            type="button"
            className={`${styles.modeBtn} ${mode === 'stampede' ? styles.modeBtnDanger : ''}`}
            onClick={() => {
              setMode('stampede');
              setStep(0);
            }}
          >
            Không đồng bộ (Stampede!)
          </button>
          <button
            type="button"
            className={`${styles.modeBtn} ${mode === 'singleFlight' ? styles.modeBtnGood : ''}`}
            onClick={() => {
              setMode('singleFlight');
              setStep(0);
            }}
          >
            Single-Flight + Version Check
          </button>
        </div>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          {steps.map((s, idx) => (
            <button
              key={s.title}
              type="button"
              className={`${styles.btn} ${step === idx ? (s.danger ? styles.btnDanger : styles.btnPrimary) : ''}`}
              onClick={() => setStep(idx)}
            >
              {s.title}
            </button>
          ))}
        </div>
        <span className={`${styles.badge} ${current.danger ? styles.badgeRed : styles.badgeGreen}`}>
          Số lần gọi /refresh: {current.refreshCalls} · {current.sessionState}
        </span>
      </div>

      <div className={`${styles.caption} ${current.danger ? styles.captionDanger : ''}`}>
        {current.caption}
      </div>

      <div className={styles.factStrip}>
        {endpoints.map((ep, idx) => (
          <div
            key={ep}
            className={styles.factChip}
            style={{
              padding: '0.72rem',
              borderColor: current.danger
                ? 'rgba(239, 68, 68, 0.55)'
                : step === 2
                  ? 'rgba(27, 156, 90, 0.55)'
                  : 'var(--ak-card-border)',
            }}
          >
            <span className={styles.factLabel}>{ep}</span>
            <span
              className={`${styles.factVal} ${
                current.danger ? styles.textDanger : step === 2 ? styles.textGood : styles.textAmber
              }`}
            >
              {current.reqs[idx]}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

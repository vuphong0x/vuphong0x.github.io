import React, { useState } from 'react';
import styles from './activityFragmentVisuals.module.css';

const LAUNCH_MODES = [
  {
    id: 'standard',
    label: 'standard',
    desc: 'Mỗi lần startActivity(B) luôn tạo instance B mới chồng lên đỉnh Task hiện tại.',
  },
  {
    id: 'singleTop',
    label: 'singleTop',
    desc: 'Nếu B đang ở ĐỈNH stack -> tái sử dụng (onNewIntent). Nếu B nằm dưới (như A → B → C → mở B) -> vẫn tạo mới B #2!',
  },
  {
    id: 'singleTask',
    label: 'singleTask',
    desc: 'Nếu B đã có trong Task -> xóa sạch mọi Activity phía trên B (Clear Top) rồi gọi B.onNewIntent()!',
  },
  {
    id: 'singleInstance',
    label: 'singleInstance',
    desc: 'B luôn đứng MỘT MÌNH trong Task riêng (Task #2). Mở C từ B sẽ đẩy C quay về Task #1!',
  },
  {
    id: 'singleInstancePerTask',
    label: 'singleInstancePerTask',
    desc: 'B làm root của Task riêng (Task #2), NHƯNG khác singleInstance ở chỗ C vẫn mở chồng lên trong Task #2 được; mở lại B sẽ xóa C phía trên.',
  },
];

const INITIAL_SIM = {
  tasks: [{ id: 1, title: 'Task #1 · com.app', items: [{ name: 'A', seq: 1, event: 'root' }] }],
  activeTaskId: 1,
  counters: { A: 1, B: 0, C: 0 },
  lastEvent: 'Task #1 khởi đầu với Activity A #1. Hãy bấm mở B, C hoặc chạy chuỗi mẫu A → B → C → B!',
  lastTone: 'good',
  destroyedNames: [],
};

function applyLaunch(prev, target, bMode) {
  const tasks = prev.tasks.map((t) => ({ ...t, items: t.items.map((x) => ({ ...x, event: 'idle' })) }));
  const counters = { ...prev.counters };
  let activeTaskId = prev.activeTaskId;
  let lastEvent = '';
  let lastTone = 'good';
  let destroyedNames = [];

  const getTask = (id) => tasks.find((t) => t.id === id);

  if (target === 'B') {
    if (bMode === 'standard') {
      counters.B += 1;
      const t = getTask(activeTaskId);
      t.items.push({ name: 'B', seq: counters.B, event: 'new' });
      lastEvent = `standard: Tạo mới B #${counters.B} (onCreate) chồng lên đỉnh Task #${t.id}.`;
    } else if (bMode === 'singleTop') {
      const t = getTask(activeTaskId);
      const top = t.items[t.items.length - 1];
      if (top && top.name === 'B') {
        top.event = 'reused';
        lastEvent = `singleTop: B #${top.seq} đang ở ngay ĐỈNH -> Tái sử dụng & gọi onNewIntent()!`;
        lastTone = 'amber';
      } else {
        counters.B += 1;
        t.items.push({ name: 'B', seq: counters.B, event: 'new' });
        lastEvent = `singleTop: B không ở đỉnh -> Vẫn tạo mới B #${counters.B} (onCreate)!`;
      }
    } else if (bMode === 'singleTask') {
      const holder = tasks.find((t) => t.items.some((x) => x.name === 'B'));
      if (holder) {
        const idx = holder.items.findIndex((x) => x.name === 'B');
        const removed = holder.items.slice(idx + 1);
        destroyedNames = removed.map((r) => `${r.name} #${r.seq}`);
        holder.items = holder.items.slice(0, idx + 1);
        holder.items[idx].event = 'reused';
        activeTaskId = holder.id;
        lastEvent =
          destroyedNames.length > 0
            ? `singleTask: Tìm thấy B #${holder.items[idx].seq} -> Xóa sạch phía trên (${destroyedNames.join(', ')}) và gọi B.onNewIntent()!`
            : `singleTask: Tái sử dụng B #${holder.items[idx].seq} và gọi onNewIntent()!`;
        lastTone = destroyedNames.length > 0 ? 'danger' : 'amber';
      } else {
        counters.B += 1;
        const t = getTask(activeTaskId);
        t.items.push({ name: 'B', seq: counters.B, event: 'new' });
        lastEvent = `singleTask: Chưa có B -> Tạo B #${counters.B} trong Task #${t.id} (cùng taskAffinity mặc định).`;
      }
    } else if (bMode === 'singleInstance') {
      const holder = tasks.find((t) => t.items.some((x) => x.name === 'B'));
      if (holder) {
        holder.items[0].event = 'reused';
        activeTaskId = holder.id;
        lastEvent = `singleInstance: Đưa Task #${holder.id} (chỉ chứa duy nhất B #${holder.items[0].seq}) lên foreground & gọi onNewIntent()!`;
        lastTone = 'amber';
      } else {
        counters.B += 1;
        tasks.push({
          id: 2,
          title: 'Task #2 · Riêng cho B',
          items: [{ name: 'B', seq: counters.B, event: 'new' }],
        });
        activeTaskId = 2;
        lastEvent = `singleInstance: Tách sang Task #2 mới — B #${counters.B} đứng MỘT MÌNH làm root!`;
        lastTone = 'amber';
      }
    } else if (bMode === 'singleInstancePerTask') {
      const holder = tasks.find((t) => t.items.some((x) => x.name === 'B'));
      if (holder) {
        const removed = holder.items.slice(1);
        destroyedNames = removed.map((r) => `${r.name} #${r.seq}`);
        holder.items = holder.items.slice(0, 1);
        holder.items[0].event = 'reused';
        activeTaskId = holder.id;
        lastEvent =
          destroyedNames.length > 0
            ? `singleInstancePerTask: Đưa Task #${holder.id} lên, xóa phía trên (${destroyedNames.join(', ')}) và gọi B.onNewIntent()!`
            : `singleInstancePerTask: Tái sử dụng root B #${holder.items[0].seq} trong Task #${holder.id} (onNewIntent)!`;
        lastTone = destroyedNames.length > 0 ? 'danger' : 'amber';
      } else {
        counters.B += 1;
        tasks.push({
          id: 2,
          title: 'Task #2 · Root B (PerTask)',
          items: [{ name: 'B', seq: counters.B, event: 'new' }],
        });
        activeTaskId = 2;
        lastEvent = `singleInstancePerTask: Tạo Task #2 với B #${counters.B} làm root (các Activity khác vẫn mở chung vào Task #2 được).`;
        lastTone = 'amber';
      }
    }
  } else {
    // Launching A or C (always standard)
    counters[target] += 1;
    let targetTask = getTask(activeTaskId);
    // In singleInstance, B's Task #2 does NOT allow other activities!
    if (bMode === 'singleInstance' && activeTaskId === 2) {
      targetTask = getTask(1) || tasks[0];
      activeTaskId = targetTask.id;
      targetTask.items.push({ name: target, seq: counters[target], event: 'new' });
      lastEvent = `Vì B là singleInstance (Task #2 độc quyền), ${target} #${counters[target]} bị đẩy sang Task #${targetTask.id}!`;
      lastTone = 'amber';
    } else {
      targetTask.items.push({ name: target, seq: counters[target], event: 'new' });
      lastEvent = `Mở ${target} #${counters[target]} (onCreate) chồng lên đỉnh Task #${targetTask.id}.`;
    }
  }

  return { tasks, activeTaskId, counters, lastEvent, lastTone, destroyedNames };
}

function LaunchModePlayground() {
  const [bMode, setBMode] = useState('singleTask');
  const [sim, setSim] = useState(INITIAL_SIM);

  const reset = (nextMode = bMode) => {
    setBMode(nextMode);
    setSim(INITIAL_SIM);
  };

  const launch = (target) => {
    setSim((prev) => applyLaunch(prev, target, bMode));
  };

  const runPreset = () => {
    let st = INITIAL_SIM;
    st = applyLaunch(st, 'B', bMode);
    st = applyLaunch(st, 'C', bMode);
    st = applyLaunch(st, 'B', bMode);
    setSim(st);
  };

  const popBack = () => {
    setSim((prev) => {
      const tasks = prev.tasks.map((t) => ({ ...t, items: [...t.items] }));
      const cur = tasks.find((t) => t.id === prev.activeTaskId);
      if (!cur || cur.items.length === 0) return prev;
      const popped = cur.items.pop();
      const nonEmpty = tasks.filter((t) => t.items.length > 0);
      if (nonEmpty.length === 0) {
        return {
          ...INITIAL_SIM,
          lastEvent: `Pop ${popped.name} #${popped.seq} — Stack rỗng, quay về trạng thái ban đầu.`,
        };
      }
      const nextActiveId = cur.items.length > 0 ? cur.id : nonEmpty[nonEmpty.length - 1].id;
      return {
        ...prev,
        tasks: nonEmpty,
        activeTaskId: nextActiveId,
        destroyedNames: [`${popped.name} #${popped.seq}`],
        lastEvent: `Bấm Back: Hủy ${popped.name} #${popped.seq} (onDestroy). Foreground hiện là Task #${nextActiveId}.`,
        lastTone: 'good',
      };
    });
  };

  const modeMeta = LAUNCH_MODES.find((m) => m.id === bMode) || LAUNCH_MODES[0];

  return (
    <>
      <div className={styles.toolbar}>
        <div className={styles.modePills} role="tablist" aria-label="Chọn launchMode cho Activity B">
          {LAUNCH_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={bMode === m.id}
              className={`${styles.modeBtn} ${bMode === m.id ? styles.modeBtnGood : ''}`}
              onClick={() => reset(m.id)}
            >
              B: {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          <button type="button" className={styles.btn} onClick={() => launch('A')}>
            + Mở A
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={() => launch('B')}
          >
            + Mở B ({bMode})
          </button>
          <button type="button" className={styles.btn} onClick={() => launch('C')}>
            + Mở C
          </button>
          <button type="button" className={`${styles.btn} ${styles.btnAmber}`} onClick={runPreset}>
            ⚡ Chạy mẫu: A → B → C → B
          </button>
          <button type="button" className={styles.btn} onClick={popBack}>
            ◀ Back
          </button>
          <button type="button" className={styles.btn} onClick={() => reset(bMode)}>
            Đặt lại
          </button>
        </div>
      </div>

      <div
        className={`${styles.caption} ${
          sim.lastTone === 'danger'
            ? styles.captionDanger
            : sim.lastTone === 'amber'
              ? styles.captionAmber
              : ''
        }`}
      >
        <div>
          <strong>{modeMeta.label}:</strong> {sim.lastEvent}
        </div>
        <div style={{ fontSize: '0.76rem', color: 'var(--ak-text-muted)', marginTop: 3 }}>
          {modeMeta.desc}
        </div>
      </div>

      {/* Visual Recent Apps Tasks & LIFO Stacks */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: sim.tasks.length > 1 ? 'repeat(2, minmax(0, 1fr))' : '1fr',
          gap: '0.85rem',
        }}
      >
        {sim.tasks.map((task) => {
          const isFg = task.id === sim.activeTaskId;
          return (
            <div
              key={task.id}
              className={styles.stageCard}
              style={{
                borderColor: isFg ? 'var(--ifm-color-primary)' : 'var(--ak-card-border)',
                padding: '0.8rem',
                gap: '0.55rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem' }}>
                <strong style={{ fontSize: '0.84rem' }}>{task.title}</strong>
                <span className={`${styles.badge} ${isFg ? styles.badgeGreen : styles.badgeBlue}`}>
                  {isFg ? 'Foreground Task' : 'Background Task'}
                </span>
              </div>

              {/* Stack items rendered TOP -> BOTTOM (LIFO) */}
              <div style={{ display: 'flex', flexDirection: 'column-reverse', gap: '0.4rem', minHeight: 144, justifyContent: 'flex-start' }}>
                {task.items.map((item, idx) => {
                  const isTop = idx === task.items.length - 1;
                  const isB = item.name === 'B';
                  const bg =
                    item.event === 'reused'
                      ? 'rgba(245, 158, 11, 0.2)'
                      : item.event === 'new'
                        ? 'rgba(27, 156, 90, 0.18)'
                        : isB
                          ? 'rgba(59, 130, 246, 0.14)'
                          : 'var(--ak-card-bg)';
                  const border =
                    item.event === 'reused'
                      ? '#f59e0b'
                      : item.event === 'new'
                        ? '#22c55e'
                        : isB
                          ? '#3b82f6'
                          : 'var(--ak-card-border)';

                  return (
                    <div
                      key={`${item.name}-${item.seq}-${idx}`}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0.5rem 0.72rem',
                        borderRadius: '9px',
                        background: bg,
                        border: `1.5px solid ${border}`,
                        fontSize: '0.8rem',
                        fontWeight: 700,
                      }}
                    >
                      <span>
                        Activity {item.name} #{item.seq}
                        {idx === 0 ? ' (Root)' : ''}
                        {isTop ? ' ← Đỉnh' : ''}
                      </span>
                      <span
                        className={`${styles.badge} ${
                          item.event === 'reused'
                            ? styles.badgeAmber
                            : item.event === 'new'
                              ? styles.badgeGreen
                              : styles.badgeBlue
                        }`}
                      >
                        {item.event === 'reused'
                          ? 'onNewIntent() ♻'
                          : item.event === 'new'
                            ? 'onCreate() +'
                            : isB
                              ? bMode
                              : 'standard'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {sim.destroyedNames.length > 0 && (
        <div style={{ marginTop: '0.65rem', fontSize: '0.78rem', fontWeight: 700, color: '#ef4444' }}>
          🗑 Vừa bị hủy (onDestroy): {sim.destroyedNames.join(', ')}
        </div>
      )}
    </>
  );
}

/* ══════════════════════════════════════════════════════════════════
   TAB 2: Classic Intent Flags Trap (CLEAR_TOP vs CLEAR_TOP + SINGLE_TOP)
   ══════════════════════════════════════════════════════════════════ */

const FLAG_SCENARIOS = {
  init: {
    label: 'Trạng thái đầu: A → B → C → D',
    items: [
      { name: 'A #1', tag: 'Root', tone: 'badgeBlue' },
      { name: 'B #1', tag: 'Đích', tone: 'badgeBlue' },
      { name: 'C #1', tag: 'Đang chờ', tone: 'badgeBlue' },
      { name: 'D #1', tag: 'Đỉnh', tone: 'badgeGreen' },
    ],
    destroyed: [],
    tone: 'good',
    caption:
      'Back Stack đang có [A #1, B #1, C #1, D #1]. Hãy bấm 3 tổ hợp Intent Flags bên trên để thấy sự khác biệt (đặc biệt là bẫy CLEAR_TOP đứng một mình!).',
  },
  clearTopOnly: {
    label: 'CLEAR_TOP (Bẫy phỏng vấn!)',
    items: [
      { name: 'A #1', tag: 'Giữ nguyên', tone: 'badgeBlue' },
      { name: 'B #2', tag: 'onCreate() MỚI!', tone: 'badgeRed' },
    ],
    destroyed: ['D #1', 'C #1', 'B #1 (bị hủy rồi tạo lại!)'],
    tone: 'danger',
    caption:
      'BẪY KINH ĐIỂN: Dùng FLAG_ACTIVITY_CLEAR_TOP một mình trên B (standard) sẽ xóa D, C VÀ HỦY LUÔN B #1 rồi gọi onCreate() tạo B #2 mới (KHÔNG gọi onNewIntent)!',
  },
  clearTopSingleTop: {
    label: 'CLEAR_TOP | SINGLE_TOP (Chuẩn)',
    items: [
      { name: 'A #1', tag: 'Giữ nguyên', tone: 'badgeBlue' },
      { name: 'B #1', tag: 'onNewIntent() ♻', tone: 'badgeGreen' },
    ],
    destroyed: ['D #1', 'C #1'],
    tone: 'good',
    caption:
      'CHUẨN TÁI SỬ DỤNG: Ghép thêm FLAG_ACTIVITY_SINGLE_TOP -> Xóa D và C phía trên, GIỮ NGUYÊN B #1 và chỉ gọi B.onNewIntent()!',
  },
  clearTask: {
    label: 'NEW_TASK | CLEAR_TASK (Logout)',
    items: [{ name: 'Login #1', tag: 'Root mới (onCreate)', tone: 'badgeGreen' }],
    destroyed: ['D #1', 'C #1', 'B #1', 'A #1'],
    tone: 'amber',
    caption:
      'LOGOUT / RESET LUỒNG: Xóa sạch toàn bộ Task cũ [A, B, C, D] và đặt Login làm root duy nhất — bấm Back sẽ thoát app chứ không quay về màn cũ.',
  },
};

function IntentFlagsVisualizer() {
  const [flagKey, setFlagKey] = useState('init');
  const current = FLAG_SCENARIOS[flagKey];

  return (
    <>
      <div className={styles.toolbar}>
        <div className={styles.controlGroup}>
          <button
            type="button"
            className={`${styles.btn} ${flagKey === 'clearTopOnly' ? styles.btnDanger : ''}`}
            onClick={() => setFlagKey('clearTopOnly')}
          >
            CLEAR_TOP mở B (Bẫy!)
          </button>
          <button
            type="button"
            className={`${styles.btn} ${flagKey === 'clearTopSingleTop' ? styles.btnPrimary : ''}`}
            onClick={() => setFlagKey('clearTopSingleTop')}
          >
            CLEAR_TOP | SINGLE_TOP mở B
          </button>
          <button
            type="button"
            className={`${styles.btn} ${flagKey === 'clearTask' ? styles.btnAmber : ''}`}
            onClick={() => setFlagKey('clearTask')}
          >
            NEW_TASK | CLEAR_TASK (Login)
          </button>
          <button type="button" className={styles.btn} onClick={() => setFlagKey('init')}>
            Đặt lại [A→B→C→D]
          </button>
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

      <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 0.85fr', gap: '0.85rem' }}>
        <div className={styles.stageCard} style={{ padding: '0.8rem', gap: '0.45rem' }}>
          <strong style={{ fontSize: '0.8rem' }}>Back Stack sau khi chạy Flag</strong>
          <div style={{ display: 'flex', flexDirection: 'column-reverse', gap: '0.4rem', minHeight: 152 }}>
            {current.items.map((it) => (
              <div
                key={it.name}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '0.5rem 0.72rem',
                  borderRadius: '9px',
                  background: 'var(--ak-card-bg)',
                  border: `1.5px solid ${
                    it.tone === 'badgeRed'
                      ? '#ef4444'
                      : it.tone === 'badgeGreen'
                        ? '#22c55e'
                        : 'var(--ak-card-border)'
                  }`,
                  fontWeight: 700,
                  fontSize: '0.8rem',
                }}
              >
                <span>Activity {it.name}</span>
                <span className={`${styles.badge} ${styles[it.tone]}`}>{it.tag}</span>
              </div>
            ))}
          </div>
        </div>

        <div className={styles.stageCard} style={{ padding: '0.8rem', gap: '0.45rem' }}>
          <strong style={{ fontSize: '0.8rem' }}>Các Activity bị hủy (onDestroy)</strong>
          {current.destroyed.length === 0 ? (
            <div style={{ fontSize: '0.78rem', color: 'var(--ak-text-muted)', margin: 'auto 0' }}>
              Chưa có Activity nào bị hủy.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              {current.destroyed.map((d) => (
                <div
                  key={d}
                  style={{
                    padding: '0.42rem 0.65rem',
                    borderRadius: '8px',
                    background: 'rgba(239, 68, 68, 0.1)',
                    border: '1px solid rgba(239, 68, 68, 0.45)',
                    color: '#ef4444',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                  }}
                >
                  ✕ {d}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

export function LaunchModeSimulatorDemo() {
  const [tab, setTab] = useState('modes');

  return (
    <div className={styles.demo}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.kicker}>Sandbox tương tác · Task &amp; Back Stack</span>
          <span className={styles.title}>
            Thử trực tiếp 5 chế độ Launch Mode &amp; Bẫy Intent Flags trên Back Stack
          </span>
        </div>

        <div className={styles.tabs} role="tablist" aria-label="Chọn mô phỏng Launch Mode">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'modes'}
            className={`${styles.tabBtn} ${tab === 'modes' ? styles.tabBtnActive : ''}`}
            onClick={() => setTab('modes')}
          >
            1. 5 chế độ Launch Mode
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'flags'}
            className={`${styles.tabBtn} ${tab === 'flags' ? styles.tabBtnActive : ''}`}
            onClick={() => setTab('flags')}
          >
            2. Bẫy CLEAR_TOP &amp; Flags
          </button>
        </div>
      </div>

      {tab === 'modes' ? <LaunchModePlayground /> : <IntentFlagsVisualizer />}
    </div>
  );
}

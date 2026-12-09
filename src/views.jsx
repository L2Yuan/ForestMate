import {dateLabel} from "./display-date.js";
import { maps } from "./community.jsx";
import { Trash2 } from "lucide-react";
import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import {
  Check,
  ChevronRight,
  CalendarDays,
  Sprout,
  TreePine,
  Clock3,
} from "lucide-react";
import { dayOf, monday } from "./personal-api.js";
import { landscape } from "./maps.js";

const tasksRoot = createRoot(document.querySelector("#task-list"));
const historyRoot = createRoot(document.querySelector("#record-list"));
const statsRoot = createRoot(document.querySelector("#insights"));
const rewardRoot = createRoot(document.querySelector("#reward"));
function TaskRows({ items, editable, done, empty }) {
  if (!items.length)
    return (
      <div className="empty">
        <Sprout size={35} />
        <strong>{empty || (done ? "还没有完成的任务" : "还没有待办任务")}</strong>
      </div>
    );
  return items.map((t) => (
    <article className="todo" key={t.id}>
      <button
        className="task-check"
        data-action="done"
        disabled={!editable}
        data-id={t.id}
        aria-label={(done ? "重新打开" : "完成") + "任务：" + t.title}
      >
        {done && <Check size={15} />}
      </button>
      <button
        className="task-select"
        aria-haspopup="dialog"
        data-action="select"
        data-id={t.id}
      >
        {done ? <s className="completed-task-title">{t.title}</s> : t.title}
        {t.due && (
          <small>
            <CalendarDays size={14} />
            {dateLabel(t.due,false)}，周{"日一二三四五六"[new Date(t.due+"T00:00:00Z").getUTCDay()]} 到期
          </small>
        )}
      </button>
      {editable ? (
        <button
          className="trash"
          data-action="delete"
          data-id={t.id}
          aria-label={"删除任务 " + t.title}
        >
          <ChevronRight size={17} />
          <Trash2 size={18} />
        </button>
      ) : (
        <ChevronRight size={17} />
      )}
    </article>
  ));
}
export function renderTasks(items, editable, done, empty) {
  tasksRoot.render(<TaskRows {...{ items, editable, done, empty }} />);
}
export function plantName(r) {
  if (r.endType === "abandon") return "枯树";
  if (r.plant?.includes("灌木")) return "灌木丛";
  return maps[r.species || r.map]?.[1] || "树木";
}
function RecordThumb({ record: r }) {
  const ref = React.useRef(null);
  React.useEffect(() => {
    if (r.plant && landscape?.layer)
      landscape.thumbnail(r.plant, ref.current, r.species || r.map);
  }, [r.plant, r.species, r.map]);
  return <canvas ref={ref} width="96" height="96" aria-hidden="true" />;
}
export function renderHistory(records, timeRange) {
  historyRoot.render(
    records.length ? (
      records.map((r) => (
        <button className="dayRecord" key={r.id} data-record={r.id}>
          <strong>{r.title}</strong>
          <span className="leaf-coin">+{r.points || 0}</span>
          <span className="record-line"><span title={r.type}>{r.type}</span> · {r.minutes} 分钟 · {{abandon:"中途放弃",early:"提前完成",complete:"正常结束"}[r.endType]}</span>
          <RecordThumb record={r} />
          <small>{timeRange(r)}</small>
        </button>
      ))
    ) : (
      <div className="empty">
        <Sprout />
        当天暂无专注记录
      </div>
    ),
  );
}
const sum = (rows) => rows.reduce((n, r) => n + r.minutes, 0);
function Insights({ state, day }) {
  const week = monday(day),
    daily = state.records.filter((r) => dayOf(r.startedAt) === day),
    weekly = state.records.filter((r) => r.week === week);
  const days = Array.from("一二三四五六日", (label, i) => {
    const date = new Date(Date.parse(week) + i * 86400000)
      .toISOString()
      .slice(0, 10);
    return {
      date,
      label,
      value: sum(state.records.filter((r) => dayOf(r.startedAt) === date)),
    };
  });
  const peak = Math.max(1, ...days.map((d) => d.value));
  const tasks = new Map(), tags = new Map();
  const titles=new Map(state.tasks.map(t=>[t.id,t.title]));
  for (const r of weekly) {
    if (!tasks.has(r.taskId))
      tasks.set(r.taskId, { title: titles.get(r.taskId)||r.title, minutes: 0 });
    tasks.get(r.taskId).minutes += r.minutes;
  }
  for (const r of weekly) tags.set(r.type, (tags.get(r.type) || 0) + r.minutes);
  return (
    <>
      <div className="metrics">
        {[
          ["当日 · " + daily.length + " 条记录", sum(daily)],
          ["该周 · " + weekly.length + " 条记录", sum(weekly)],

        ].map(([k, v]) => (
          <div key={k}>
            {k}
            <strong>
              {v}
              <small> 分钟</small>
            </strong>
          </div>
        ))}
      </div>
      <h3>
        每周专注时长 <small>按开始日 · 分钟</small>
      </h3>
      <div className="bars">
        {days.map((d) => (
          <div key={d.date} className={day === d.date ? "chosen" : ""}>
            <b>{d.value}</b>
            <i style={{ height: Math.max(3, (82 * d.value) / peak) }} />周
            {d.label}
          </div>
        ))}
      </div>
      {!!tags.size && (
        <>
          <h3>该周标签</h3>
          <div className="chips">
            {Array.from(tags, ([k, v]) => (
              <span key={k}>
                {k} · {v} 分钟
              </span>
            ))}
          </div>
        </>
      )}
      <h3>该周任务专注时长</h3>
      {!tasks.size && <p>还没有任务记录</p>}
      <ul id="stats-tasks">
        {[...tasks]
          .sort((a, b) => b[1].minutes - a[1].minutes)
          .map(([id, t]) => (
            <li key={id}>
              {t.title}
              <b>{t.minutes} 分钟</b>
            </li>
          ))}
      </ul>
      
    </>
  );
}
export function renderInsights(state, day) {
  statsRoot.render(<Insights state={state} day={day} />);
}
export function dismissHarvest() {
  rewardRoot.render(null);
  document.body.classList.remove("show-harvest");
}
export function showHarvest(record, done) {
  const close = () => {
    dismissHarvest();
    done?.();
  };
  document.body.classList.add("show-harvest");

  landscape?.layer?.grow(record.id);
  flushSync(() =>
    rewardRoot.render(
      <aside className="harvest-card glass" aria-label="本次结算">
        <Sprout size={32} />
        <h2>已种下 · {plantName(record)}</h2>
        <p><strong>{record.title}</strong></p>
        <div className="reward-line">
          <Clock3 size={18} />
          {record.minutes} 分钟{" "}
          {record.endType==="abandon" ? <span>中途放弃</span> : <span className="leaf-coin">+{record.points || 0}</span>}
        </div>
        <small>{dateLabel(dayOf(record.startedAt))}</small>
        <button autoFocus className="primary" onClick={close}>
          完成
        </button>
      </aside>,
    ),
  );
  landscape?.lookAt(record.site,record.plant,record.species);
}

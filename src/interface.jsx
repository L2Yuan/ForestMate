import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import {
  Timer as Stopwatch,
  Users,
  Store,
  ChartNoAxesColumn,
  TreePine,
  UserRound,
  Plus,
  Map as MapIcon,
  ChevronUp,
  X,
  CalendarDays,
  FileText,
  Circle,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
} from "lucide-react";
function Brand() {
  return (
    <a className="brand" href="/">
      <img className="brand-mark" src="/favicon.svg" width="38" height="38" alt="" />
      ForestMate<span>森伴</span>
    </a>
  );
}
function Navigation() {
  const links = [
    ["focus", Stopwatch, "个人专注"],
    ["room", Users, "多人专注"],
    ["forest", TreePine, "我的森林"],
    ["shop", Store, "商店"],
  ];
  return (
    <header className="app-header">
      <Brand />
      <nav aria-label="主导航">
        {links.map(([key, Icon, label]) => (
          <button key={key} id={"nav-" + key}>
            <Icon />
            <span>{label}</span>
          </button>
        ))}
      </nav>
      <button
        className="local-profile"
        id="account-button"
        aria-label="个人资料"
      >
        <UserRound />
        <span>个人账号</span>
      </button>
    </header>
  );
}
function PlannerToggle() {
  const [folded, setFolded] = useState(false);
  return (
    <button
      className="fold"
      aria-expanded={!folded}
      aria-label={folded ? "展开任务" : "收起任务"}
      onClick={() => setFolded(!folded)}
    >
      {folded ? <PanelLeftOpen /> : <PanelLeftClose />}
    </button>
  );
}
function Planner() {
  return (
    <aside className="planner glass" aria-label="任务与专注设置">
      <div className="panel-heading">
        <h2>
          <span id="task-scope">我的任务</span> <span id="task-count">0</span>
        </h2>
        <button className="icon-button" id="add-task" aria-label="新建任务">
          <Plus />
        </button>
      </div>
      <p id="room-caption"></p>
      <div className="task-filters">
        <button id="filter-open" className="selected">
          待完成
        </button>
        <button id="filter-done">已完成</button>
      </div>
      <div id="task-list"></div>
      <section className="daily-strip" aria-label="今日概览">
        <div>
          <span>今日专注</span>
          <strong id="today-minutes">
            0 <small>分钟</small>
          </strong>
        </div>

        <div>
          <span>今日完成</span>
          <strong id="today-sessions">
            0 <small>次</small>
          </strong>
        </div>
      </section>
    </aside>
  );
}
function Timer() {
  return (
    <section
      id="focus-running"
      className="focus-hud"
      aria-label="专注计时"
      hidden
    >
      <p id="active-task" className="active-task"></p>
      <output id="clock" aria-label="专注剩余时间">
        <span id="clock-min">25</span><span>:</span><span id="clock-sec">00</span>
      </output>
      <p id="clock-label">正在专注</p>
      <div className="timer-line" aria-hidden="true">
        <span id="clock-progress"></span>
      </div>
      <button id="pause-focus" className="pause-button">
        暂停
      </button>
      <div id="ending-actions" className="ending-actions" hidden>
        <button id="early-focus">提前完成</button>
        <button id="abandon-focus">中途放弃</button>
      </div>
    </section>
  );
}
function History() {
  return (
    <>
    <button id="history-toggle" className="glass" type="button" aria-controls="forest-panel" aria-expanded="true" aria-label="收起专注足迹" title="收起专注足迹" hidden>
      <PanelRightClose size={20} aria-hidden="true" />
      <PanelRightOpen size={20} aria-hidden="true" />
    </button>
    <section id="forest-panel" className="forest-panel glass" hidden>
      <div className="panel-heading">
        <div>
          <h2>专注足迹</h2>
        </div>
      </div>
      <div className="forest-tools">
        <input hidden type="date" id="forest-week" />
        <div id="week-bar" />
        <button data-view="grid">
          一周<span>纵览</span>
        </button>
        <button data-view="summary">
          一周<span>总结</span>
        </button>
        <button id="this-week">
          回到<span>本周</span>
        </button>
        <label>
          <input type="checkbox" id="hide-withered" /> 隐藏枯树
        </label>
      </div>
      <p id="week-summary"></p>
      <div id="record-list"></div>
    </section>
    </>
  );
}
function MapDock() {
  return (
    <footer className="scene-footer">
      <details className="map-dock glass">
        <summary>
          <MapIcon />
          <span id="map-title"></span>
          <ChevronUp />
        </summary>
        <div className="week-map">
          <div id="plot-list" />
          <p id="map-description" hidden></p>
          <div className="map-picker" role="group" aria-label="选择地图">
            <button data-map="meadow" aria-pressed="true">
              林间空地
            </button>
            <button data-map="garden" aria-pressed="false">
              溪谷林苑
            </button>
            <button data-map="winter" aria-pressed="false">
              雪境湖畔
            </button>
            <button data-map="violet" aria-pressed="false">
              雾隐海岸
            </button>
          </div>
        </div>
      </details>
    </footer>
  );
}
function TaskDetails() {
  return (
    <dialog id="task-details" aria-label="任务详情">
      <header className="detail-header">
        <div className="task-field" data-task-field="title">
          <input
            id="detail-title"
            aria-label="任务名称"
            maxLength="80"
            required
            aria-describedby="title-error"
          />
          <small id="title-error" role="status"></small>
        </div>
        <button id="detail-close" aria-label="关闭任务详情" autoFocus>
          <X size={19} />
        </button>
      </header>
      <div className="detail-scroll">
        <div className="task-properties">
          <div className="task-field" data-task-field="due">
            <div className="task-date-row">
              <div className="date-picker">
                <input
                  id="detail-due"
                  type="date"
                  aria-label="截止日期"
                  aria-describedby="due-error"
                />
                <button id="detail-pick-date" type="button" hidden>
                  <CalendarDays className="task-icon" size={19} />
                  <span data-date-label>添加截止日期</span>
                </button>
              </div>
              <button
                id="detail-clear-date"
                type="button"
                aria-label="清除截止日期"
                hidden
              >
                <X size={19} />
              </button>
            </div>
            <small id="due-error" role="status"></small>
          </div>
          <div className="task-field icon-field" data-task-field="note">
            <FileText className="task-icon" size={19} />
            <textarea
              className="task-note"
              id="detail-note"
              rows="1"
              maxLength="200"
              aria-label="备注"
              placeholder="添加备注"
              aria-describedby="note-error"
            ></textarea>
            <small id="note-error" role="status"></small>
          </div>
        </div>
        <section id="focus-setup" aria-label="本次专注">
          <h3>本次专注</h3>
          <div className="setup-row">
            <label htmlFor="tree-select">树种</label>
            <select id="tree-select"></select>
          </div>
          <div className="setup-row">
            <span>标签</span>
            <button
              id="focus-type"
              type="button"
              popoverTarget="tag-popup"
              aria-label="专注标签"
              aria-expanded="false"
            >
              <span>学习</span>
            </button>
            <div
              id="tag-popup"
              popover="auto"
              role="group"
              aria-label="选择专注标签"
            >
              <div className="tag-options">
                <button data-tag="学习">学习</button>
                <button data-tag="工作">工作</button>
                <button data-tag="休息">休息</button>
                <button data-tag="运动">运动</button>
                <button data-tag="娱乐">娱乐</button>
                <button data-tag="">自定义…</button>
              </div>
              <form hidden>
                <input
                  name="tag"
                  maxLength="48"
                  aria-label="自定义标签名"
                  placeholder="输入标签名"
                  required
                />
                <button type="submit">确定</button>
              </form>
            </div>
          </div>
          <div className="setup-row">
            <span>时长</span>
            <div
              className="duration-options"
              role="group"
              aria-label="专注时长"
            >
              <button
                data-minutes="25"
                className="selected"
                aria-pressed="true"
              >
                25 分钟
              </button>
              <button data-minutes="60" aria-pressed="false">
                60 分钟
              </button>
              <div className="customSlot">
                <button
                  data-minutes="custom"
                  aria-pressed="false"
                  aria-controls="custom-duration"
                >
                  自定义
                </button>
                <label id="custom-duration" hidden>
                  <input
                    id="minutes"
                    aria-label="自定义专注时长（分钟）"
                    type="number"
                    min="10"
                    max="180"
                    step="5"
                    required
                    defaultValue="25"
                    aria-describedby="duration-error"
                  />
                  分钟
                </label>
              </div>
            </div>
          </div>

          <div
            id="ruler"
            role="slider"
            tabIndex="0"
            aria-label="调整分钟"
            aria-valuemin="10"
            aria-valuemax="180"
          />
          <small id="duration-error" role="status"></small>
          <div className="plant-choice">
            <canvas
              id="plant-thumb"
              width="80"
              height="80"
              aria-hidden="true"
            ></canvas>
            <span id="plant-label"></span>
          </div>
        </section>
        <section className="detail-history">
          <header>
            <h3>最近专注</h3>
            <span id="detail-total"></span>
          </header>
          <div id="detail-recent"></div>
          <details id="detail-more">
            <summary>更多记录</summary>
            <div></div>
          </details>
        </section>
      </div>
      <footer>
        <button id="start-focus" className="primary">
          去森林选地 →
        </button>
      </footer>
    </dialog>
  );
}
function NewTask() {
  return (
    <dialog id="task-dialog" aria-labelledby="task-dialog-title">
      <form id="task-form">
        <h2 id="task-dialog-title">新建任务</h2>
        <label className="icon-field">
          <Circle className="task-icon" size={19} />
          <input
            name="title"
            required
            maxLength="80"
            autoComplete="off"
            placeholder="任务名称"
            aria-label="任务名称"
            autoFocus
          />
        </label>
        <div className="task-date-row">
          <div className="date-picker">
            <input id="due-date" name="due" type="date" aria-label="截止日期" />
            <button type="button" id="pick-date" hidden>
              <CalendarDays className="task-icon" size={19} />
              <span data-date-label>截止日期</span>
            </button>
          </div>
          <button
            type="button"
            id="clear-date"
            aria-label="清除截止日期"
            hidden
          >
            <X size={19} />
          </button>
        </div>
        <label className="icon-field">
          <FileText className="task-icon" size={19} />
          <textarea
            className="task-note"
            name="note"
            maxLength="200"
            rows="1"
            aria-label="备注"
            placeholder="备注"
          ></textarea>
        </label>
        <div className="dialog-actions">
          <button type="button" data-close="task-dialog">
            取消
          </button>
          <button className="primary" type="submit">
            创建任务
          </button>
        </div>
      </form>
    </dialog>
  );
}
function Account() {
  return (
    <dialog id="account-dialog">
      <form id="account-form">
        <div className="auth-brand">
          <Brand />
        </div>
        <h2 id="account-heading">登录森伴</h2>
        <label id="login-label">
          账号
          <input
            id="login-account"
            minLength="4"
            maxLength="32"
            pattern="[A-Za-z0-9_]{4,32}"
            autoComplete="username"
            aria-describedby="login-account-error"
            required
          />
          <small
            id="login-account-error"
            className="signup-error"
            aria-live="polite"
          ></small>
        </label>
        <label id="password-label">
          密码
          <input
            id="login-password"
            type="password"
            minLength="8"
            maxLength="64"
            autoComplete="current-password"
            aria-describedby="login-password-error"
            required
          />
          <small
            id="login-password-error"
            className="signup-error"
            aria-live="polite"
          ></small>
        </label>
        <label id="confirm-label" hidden>
          确认密码
          <input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            aria-describedby="confirm-password-error"
          />
          <small
            id="confirm-password-error"
            className="signup-error"
            aria-live="polite"
          ></small>
        </label>
        <label id="nick-label" hidden>
          昵称
          <input id="profile-nick" maxLength="24" />
        </label>
        <p id="account-error" role="status"></p>
        <div className="dialog-actions">
          <button type="button" id="auth-switch">
            注册账号
          </button>
          <button
            type="button"
            aria-label="关闭个人资料"
            id="account-cancel"
            hidden
          >
            <X size={19} />
          </button>
          <button className="primary" id="account-submit">
            登录
          </button>
        </div>
      </form>
    </dialog>
  );
}
function Interface() {
  return (
    <>
      <Navigation />
      <div className="workspace-heading"></div>
      <PlannerToggle />
      <Planner />
      <Timer />
      <History />
      <MapDock />
      <div id="pick-guide" className="glass" hidden>
        <span>点选浅绿色地块</span>{" "}
        <button id="cancel-pick">取消</button>
      </div>
      <div id="map-status" role="status">
        正在走进森林…
      </div>
      <div id="map-error" role="alert" hidden></div>
      <div id="notice" role="status" hidden></div>
      <TaskDetails />
      <NewTask />
      <dialog id="message-dialog">
        <h2 id="message-title"></h2>
        <div id="message-body"></div>
        <div className="dialog-actions">
          <button id="message-cancel">取消</button>
          <button id="message-ok" className="primary">
            知道了
          </button>
        </div>
      </dialog>
      <aside id="rooms-panel" className="glass" hidden>
        <button className="rooms-toggle" aria-expanded="false" aria-controls="room-links">
          我的房间 <ChevronUp size={16} aria-hidden="true" />
        </button>
        <section id="room-links" />
      </aside>
      <dialog id="community-dialog" aria-labelledby="community-title">
        <header className="community-head">
          <h2 id="community-title"></h2>
          <span className="leaf-coin" id="balance" hidden />
          <button data-dismiss="community-dialog" aria-label="关闭">
            <X size={19} />
          </button>
        </header>

        <div id="community-body"></div>
        <p id="community-status" role="status"></p>
      </dialog>
      <dialog id="stats-dialog">
        <div className="stats-head">
          <h2>专注统计</h2>
          <button id="stats-close" aria-label="关闭统计">
            <X />
          </button>
        </div>
        <div id="stats-week" /> <div id="timeline" />
        <div id="insights"></div>
      </dialog>
      <Account />
      <div id="reward"></div>
    </>
  );
}
const root = createRoot(document.getElementById("interface"));
flushSync(() => root.render(<Interface />));

import {bindTaskSort} from "./task-sort.js";
import {dateLabel} from "./display-date.js";
import {
  gallery,
  speciesPicker,
  choose,
  ruler,
  navigation,
  weekBar,
  timeline,
} from "./controls.js";
import { emptyState, effectiveMs, plantLabel } from "./focus-state.js";
import { request, dayOf, monday } from "./personal-api.js";
import { accountUI } from "./account-ui.js";
import {
  showHarvest, plantName,
  dismissHarvest,
  renderTasks,
  renderHistory,
  renderInsights,
} from "./views.jsx";
import { taskFields, datePicker } from "./task-fields.js";
import { focusTag } from "./focus-tag.js";
import { community, maps, numeral, chooseMap } from "./community.jsx";
import { landscape } from "./maps.js";
const $ = (s) => document.querySelector(s),
  uid = () =>
    crypto.randomUUID?.() ||
    "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
      (
        +c ^
        (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))
      ).toString(16),
    );
const escape = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
let state = emptyState(),
  filter = "open",
  editing = null,
  forest = false,
  historyFolded = false,
  noticeTimer,
  settling = false;
let page="focus", lastRoom=null, savedForest={}, mobileRooms=false;
let roomId = null,
  plotId = null,
  socket = null,
  socketUser = null;
const joined=()=>state.rooms || (state.room?[state.room]:[]);
const room = () =>
  joined().find((r) => r && r.id === roomId);
const tasks = () => room()?.tasks || (page==="room"?[]:state.tasks);
const allPlots = () => room()?.plots || (page==="room"?[]:state.plots || []);
const weekPlots = () => allPlots().filter((p) => p.week === viewingWeek());
function plot() {
  const mine =
    !forest && state.session
      ? (room()?.trees || state.trees || []).find(
          (t) => t.id === state.session.id,
        )
      : null;
  return (
    weekPlots().find((p) => p.id === (mine?.plotId || plotId)) || weekPlots()[0]
  );
}
function plotKey(id){
  return "forestmate-plot-"+state.user?.id+"-"+(id||"personal")+"-"+currentWeek();
}
function rememberView() {
  if(state.user&&!forest&&page!=="shop"&&plotId)
    sessionStorage.setItem(plotKey(roomId),plotId);
  if (state.user)
    sessionStorage.setItem(
      "forestmate-view-" + state.user.id,
      JSON.stringify({ roomId, plotId, selectedWeek, forest,page,lastRoom,savedForest,day }),
    );
}
const trees = () =>
  (room()?.trees || state.trees || []).filter((t) => t.plotId === plot()?.id);
const host = () =>
  !room() || room().host === state.user?.id;
const scope = () => (room() ? { roomId: room().id } : {});
function enter(id) { navigate("room",id || joined()[0]?.id || null); }
function selectScope(id) {
  closeDetails();
  endPicking();
  roomId = id;
  plotId = sessionStorage.getItem(plotKey(id));
  selectedWeek = null;
  forest = false;
  render();
}
const events = new AbortController();
const on = (selector, event, handler) =>
  $(selector).addEventListener(event, handler, { signal: events.signal });
function notify(text) {
  $("#notice").textContent = text;
  $("#notice").hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => ($("#notice").hidden = true), 4500);
}
let selectedWeek = null,
  serverEpoch = Date.now(),
  clock = performance.now(),
  sequence = 0,
  writing = false;
let signature = "",
  lastError = "",
  nextFinishTry = 0;
const serverNow = () => serverEpoch + performance.now() - clock;
const currentWeek = () => monday(dayOf(serverNow()));
const viewingWeek = () =>
  forest && selectedWeek
    ? selectedWeek
    : !forest && state.session
      ? monday(dayOf(state.session.startedAt))
      : currentWeek();
const hiddenKey = () => "forestmate-hide-withered-" + state.user?.id;
function clearUser() {
  sessionStorage.removeItem("forestmate-session-known");
  sequence++;
  signature = "";
  page="focus";lastRoom=null;savedForest={};
  roomId = plotId = null;
  socketUser = null;
  socket?.close();
  endPicking();
  closeDetails();
  for (const d of document.querySelectorAll(
    "dialog[open]:not(#account-dialog)",
  ))
    d.close();
  dismissHarvest();
  state = emptyState();
  selectedWeek = null;
  forest = false;
  editing = null;
  filter = "open";
  render();
}
const account = accountUI({
  getUser: () => state.user,
  authenticated: () => sync(true),
  signedOut: clearUser,
});
async function sync(force = false) {
  const serial = ++sequence;
  try {
    const data = await request("state");
    if (serial !== sequence) return;
    if (state.user && state.user.id !== data.user.id) clearUser();
    serverEpoch = data.serverTime;
    clock = performance.now();
    const freshLogin = !state.user;
    const previous = state.session?.id;
    if (
      (socketUser !== data.user.id || !socket || socket.readyState === 3)
    ) {
      socket?.close();
      socketUser = data.user.id;
      socket = new WebSocket(
        (location.protocol === "https:" ? "wss://" : "ws://") +
          location.host +
          "/ws/forest",
      );
      socket.onmessage = () => {
        if (!writing) sync();
      };
    }
    const next = JSON.stringify([
      data.user,
      data.tasks,
      data.session,
      data.records,
      data.plots,
      data.trees,
      data.room,data.rooms,
      data.shop,
      data.currentWeek,
    ]);
    if (signature !== next || force) {
      signature = next;
      state = data;
      if (freshLogin) {
        sessionStorage.setItem("forestmate-session-known", "1");
        account.resume();
        try {
          const saved = JSON.parse(
            sessionStorage.getItem("forestmate-view-" + data.user.id) || "{}",
          );
          page=saved.page || (saved.forest?"forest":saved.roomId?"room":"focus");lastRoom=saved.lastRoom;savedForest=saved.savedForest||{};day=saved.day||null;
          roomId = saved.roomId || data.session?.roomId || null;
          plotId = saved.plotId || null;
          selectedWeek = saved.selectedWeek || null;
          forest = !!saved.forest && !data.session;
        } catch {}
      }
      if(data.session){
        if(previous!==data.session.id || freshLogin){
          dismissHarvest();closeDetails();endPicking();
          for(const d of document.querySelectorAll("dialog[open]"))d.close();
        }
        roomId=data.session.roomId||null;page=roomId?"room":"focus";forest=false;selectedWeek=null;
      }else if(previous){
        $("#message-dialog").close();
      }
      if(page==="room"&&!roomId)roomId=joined()[0]?.id||null;
      if (roomId && !room()) {
        forest=false;selectedWeek=null;mobileRooms=false;filter="open";
        $("#filter-open").classList.add("selected");$("#filter-done").classList.remove("selected");
        if(!freshLogin)notify(joined().length?"原房间已不可用，已切换至"+joined()[0].name:"原房间已不可用。");
        for(const d of document.querySelectorAll("dialog[open]:not(#community-dialog)"))d.close();
        roomId = plotId = null;
        endPicking();
        closeDetails();
      }
      if(page==="room"&&!roomId)roomId=joined()[0]?.id||null;
      if (selectedWeek >= currentWeek()) selectedWeek = null;
      $("#hide-withered").checked = localStorage.getItem(hiddenKey()) === "1";
      render();
      if (!writing && !force && previous && !data.session) {
        const finished = data.records.find((r) => r.id === previous);
        if (finished) harvest(finished);
        else notify("专注已结束，有效时长不足，未生成植物。");
      }
    }
    lastError = "";
  } catch (error) {
    if (serial !== sequence) return;
    if (error.status === 401) {
      sessionStorage.removeItem("forestmate-session-known");
      if (state.user) clearUser();
      account.login();
    } else if (error.message !== lastError) {
      lastError = error.message;
      notify(error.message);
      if (!state.user) account.login(error.message);
    }
    if (force) throw error;
  }
}
async function command(action, body = {}) {
  if (writing || !state.user) return;
  writing = true;
  sequence++;
  try {
    const result = await request(action, { ...body, owner: state.user.id });
    await sync(true);
    return result;
  } catch (error) {
    if(["room-remove","room-dissolve","room-leave"].includes(action))message("暂时无法操作",error.message);else notify(error.message);
    $("#community-status").textContent = error.message;
    await sync();
  } finally {
    writing = false;
  }
}
function message(
  title,
  body,
  { confirm = false, label = "知道了", action } = {},
) {
  $("#message-ok").classList.toggle("danger", /^(删除|退出|移出|解散)/.test(label));
  $("#message-title").textContent = title;
  $("#message-body").textContent = body;
  $("#message-ok").textContent = label;
  $("#message-cancel").hidden = !confirm;
  $("#message-ok").onclick = () => {
    $("#message-dialog").close();
    action?.();
  };
  if (!$("#message-dialog").open) $("#message-dialog").showModal();
  if(confirm)$("#message-cancel").focus();
}
let taggedId = null,
  viewKey = "";
const hub = community({
  state: () => state,
  command,
  enter,
  week: currentWeek,
  inform:message,
  confirm: (title, body, action,label="确认") =>
    message(title, body, { confirm: true, label, action }),
});
function currentMap() {
  return (
    document.body.dataset.map ||
    new URLSearchParams(location.search).get("map") ||
    "meadow"
  );
}
const shortDate = date=>dateLabel(date,false);
const clockFormat=new Intl.DateTimeFormat("zh-CN",{timeZone:"Asia/Shanghai",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
function timeRange(r,omitDate=false){
  const a=dayOf(r.startedAt),b=dayOf(r.endedAt);
  const start=(omitDate?"":shortDate(a)+" ")+clockFormat.format(r.startedAt);
  const next=a===b?"":Date.parse(b)-Date.parse(a)===86400000?"次日 ":shortDate(b)+" ";
  return start+" ~ "+next+clockFormat.format(r.endedAt);
}
const setup = $("#focus-setup");
const tag = focusTag($("#focus-type"), $("#tag-popup"));
navigation();
const refreshSpecies = speciesPicker($("#tree-select"));
const details = $("#task-details");
let detailId = null;
let choosing = false;
const fields = taskFields(details, async (id, field, value) => {
  await request("task-field", {
    owner: state.user.id,
    id,
    field,
    value,
    ...scope(),
  });
  const task = tasks().find((t) => t.id === id);
  if (task) task[field] = value;
  await sync(true);
});
const prefsKey = "forestmate-focus-settings";
let prefs = {};
try {
  prefs = JSON.parse(localStorage.getItem(prefsKey)) || {};
} catch {}
let durationMode = ["25", "60", "custom"].includes(prefs.mode)
  ? prefs.mode
  : "25";
$("#minutes").value = prefs.minutes ?? 25;
ruler();
$("#custom-duration").hidden = durationMode !== "custom";
for (const b of setup.querySelectorAll("[data-minutes]")) {
  b.classList.toggle("selected", b.dataset.minutes === durationMode);
  b.setAttribute("aria-pressed", String(b.dataset.minutes === durationMode));
}
function saveSettings() {
  localStorage.setItem(
    prefsKey,
    JSON.stringify({ mode: durationMode, minutes: $("#minutes").value }),
  );
}
function durationProblem() {
  if (durationMode !== "custom") return "";
  const value = $("#minutes").valueAsNumber;
  if (!Number.isFinite(value)) return "请输入专注分钟数。";
  if (value < 10) return "最短 10 分钟。";
  if (value > 180) return "最长 180 分钟。";
  return Number.isInteger(value) && value % 5 === 0
    ? ""
    : "请选择 5 的倍数，例如 30 或 35 分钟。";
}
let pending = null,
  confirming = false,
  renderedWeek;
function endPicking() {
  if (!pending) return;
  pending.layer.highlight(null);
  pending.layer.preview(null, null);
  pending = null;
  landscape.trackSite(null);
  document.body.classList.remove("picking-site");
  $("#pick-guide").hidden = true;
}
let framedSession = null;
function syncForest() {
  const selected = plot(),
    week = viewingWeek(),
    historic = week !== currentWeek();
  const key = [
    state.user?.id,
    roomId,
    selected?.id,
    week,
    forest,
    state.session?.id,
  ].join("/");
  if (viewKey !== key) {
    taggedId = null;
    landscape?.labelTree(null);
    viewKey = key;
  }
  const map = selected?.map || "meadow";
  renderedWeek = currentWeek();
  const list = weekPlots();
  const locked = !!(
    historic ||
    state.session ||
    selected?.locked ||
    !host() ||
    pending ||
    !selected
  );
  const menu = $("#plot-list");
  menu.replaceChildren();
  if (list.length > 1)
    for (const p of list) {
      const b = document.createElement("button");
      b.textContent =
        numeral(p.ordinal) + " " + maps[p.map][0] + (p.full ? " · 已满" : "");
      b.disabled = !!pending || !!state.session;
      b.setAttribute("aria-pressed", String(p.id === selected?.id));
      b.onclick = () => {
        plotId = p.id;
        $(".map-dock").open = false;
        render();
      };
      menu.append(b);
    }
  $(".week-map").classList.toggle("locked", locked);
  $(".map-picker").hidden = locked;
  const fixed = locked && list.length < 2;
  $(".map-dock").classList.toggle("fixedMap", fixed);
  if (fixed) $(".map-dock").open = false;
  $("#map-title").textContent = !selected
    ? "本周暂无林地"
    : (!locked && !selected.confirmed
        ? "选择本周地图"
        : (list.length > 1 ? numeral(selected.ordinal) + " " : "") +
          maps[map][0]) +
      (selected?.full ? " · 已满" : "");
  if(list.length>1){
    for(const node of [$("#map-title"),...menu.children]){
      const text=node.textContent,split=text.indexOf(" ");
      if(split<0)continue;
      const number=document.createElement("span");number.className="plot-number";number.textContent=text.slice(0,split);
      node.replaceChildren(number,text.slice(split+1));
    }
  }
  const availableMaps = state.shop?.owned || ["meadow"];
  for (const btn of document.querySelectorAll(".map-picker button"))
    btn.disabled = !availableMaps.includes(btn.dataset.map);
  const select = $("#tree-select"),
    prev = select.value;
  select.innerHTML = Object.keys(maps).filter(k => availableMaps.includes(k))
    .map((k) => '<option value="' + k + '">' + maps[k][1] + "</option>")
    .join("");
  if (availableMaps.includes(prev)) select.value = prev;
  else if (availableMaps.includes(map)) select.value = map;
  if (!landscape?.layer) {
    refreshSpecies();
    return;
  }
  if (map !== landscape.map) {
    landscape.select(map);
    return;
  }
  const layer = landscape.layer,
    records = trees().filter((t) => t.endedAt);
  const reserved = trees()
    .filter((t) => !t.endedAt)
    .map((t) => ({
      ...t,
      plant: "幼苗",
      reservedPlant: plantLabel(t.minutes),
    }));
  layer.records(
    [...records, ...reserved],
    $("#hide-withered").checked,
  );
  if (taggedId && !visibleTree(taggedId)) {
    taggedId = null;
    landscape.labelTree(null);
  }
  layer.showSeedling(null);
  if (!state.session) framedSession = null;
  const sprout = reserved.find(r => r.id === state.session?.id);
  if (sprout?.site && framedSession !== sprout.id) {
    landscape.lookAt(sprout.site, "幼苗");
    framedSession = sprout.id;
  }
  if (
    pending &&
    (state.session ||
      forest ||
      pending.options.map !== map ||
      !tasks().some(
        (t) => t.id === pending.options.taskId && !t.done && !t.deleted,
      ))
  )
    endPicking();
  const minutes = plannedMinutes(),
    label = plantLabel(minutes);
  const species = maps[select.value][1];
  $("#plant-label").textContent =
    "预计种下 · " + (label.endsWith("树") ? species : "灌木丛");
  if (details.open)
    for (const o of select.options) {
      const c = document.createElement("canvas");
      c.width = c.height = 64;
      landscape.thumbnail("大树", c, o.value);
      o.dataset.thumb = c.toDataURL();
    }
  refreshSpecies();
  if (details.open && label)
    landscape.thumbnail(label, $("#plant-thumb"), select.value);
  $("#duration-error").textContent = durationProblem();
  $("#minutes").setAttribute(
    "aria-invalid",
    String(Boolean(durationProblem())),
  );
  if (pending) {
    layer.preview(label, null);
    if (!layer.highlight(label, $("#tree-select").value)) {
      endPicking();
      notify("当前地图没有合适的空地。");
    }
  }
}
function returnToDetails() {
  endPicking();
  refreshDetails();
}
on("#cancel-pick", "click", returnToDetails);
document.addEventListener(
  "keydown",
  (e) => {
    if (e.key === "Escape" && pending) {
      e.preventDefault();
      returnToDetails();
    }
  },
  { signal: events.signal },
);

window.addEventListener("forest-map", syncForest, { signal: events.signal });
function visibleTree(id) {
  if (!id) return null;
  const list = trees();
  return list.find(
    (t) =>
      t.id === id &&
      t.map === landscape?.map &&
      (!$("#hide-withered").checked || t.endType !== "abandon"),
  );
}
window.addEventListener(
  "forest-pick",
  ({ detail }) => {
    if (pending || state.session || (page==="room"&&!room())) return;
    const record = visibleTree(detail.recordId);
    inspect(record);
  },
  { signal: events.signal },
);
window.addEventListener(
  "forest-confirm-site",
  async ({ detail: site }) => {
    if (!pending || confirming) return;
    const selection = pending;
    confirming = true;
    try {
      const { options, layer } = selection;
      if (!layer.allowed(site, plantLabel(options.minutes), options.species)) {
        notify("该位置已不可用，请换一处空地。");
        return;
      }
      await command("start", { ...options, site });
    } catch (error) {
      notify(error.message);
    } finally {
      confirming = false;
    }
  },
  { signal: events.signal },
);
on("#minutes", "input", () => {
  saveSettings();
  const label = plantLabel(plannedMinutes()),
    species = $("#tree-select").value;
  $("#plant-label").textContent =
    "预计种下 · " + (label.endsWith("树") ? maps[species][1] : "灌木丛");
  landscape?.thumbnail(label, $("#plant-thumb"), species);
  $("#duration-error").textContent = durationProblem();
  $("#minutes").setAttribute(
    "aria-invalid",
    String(Boolean(durationProblem())),
  );
});
function plannedMinutes() {
  return durationMode === "custom"
    ? Number($("#minutes").value)
    : Number(durationMode);
}
function closeDetails() {
  fields.clear();
  const id = detailId;
  detailId = null;
  if (details.open) details.close();
  if (id)
    document
      .querySelector('.task-select[data-id="' + CSS.escape(id) + '"]')
      ?.focus();
}
function refreshDetails() {
  const task = tasks().find((t) => t.id === detailId && !t.deleted);
  if (!task || state.session) {
    closeDetails();
    return;
  }
  fields.render(task);
  details
    .querySelectorAll(
      "[data-task-field] input,[data-task-field] textarea,[data-task-field] button",
    )
    .forEach((e) => (e.disabled = !host()));

  details.setAttribute("aria-label", task.title + " · 任务详情");
  setup.hidden = task.done;
  $("#start-focus").hidden = setup.hidden;
  const rows = (room()?.trees || state.records)
    .filter((r) => r.endedAt && r.taskId === task.id && (!room() || r.userId===state.user.id))
    .sort((a, b) => b.endedAt - a.endedAt);
  $("#detail-total").textContent =
    "累计 " + rows.reduce((n, r) => n + r.minutes, 0) + " 分钟";
  const row = (r) =>
    `<p><time>${escape(timeRange(r))}</time><span>${escape(r.type)} · 有效专注 ${r.minutes} 分钟</span></p>`;
  $("#detail-recent").innerHTML =
    rows.slice(0, 2).map(row).join("") || "<p>还没有专注记录</p>";
  $("#detail-more").hidden = rows.length <= 2;
  $("#detail-more div").innerHTML = rows.slice(2).map(row).join("");
  if (!pending && !details.open) {
    details.showModal();
    $("#detail-close").focus({ preventScroll: true });
  }
}
function render() {
  document.body.classList.toggle("is-focusing", !!state.session);
  document.body.classList.toggle("forest-view", forest);
  updateHistoryVisibility();
  $("#task-scope").textContent=page==="room"?"房间任务":"我的任务";
  $("#room-caption").textContent=room()?.name||"";
  $("#add-task").hidden = !host() || (page==="room"&&!room());
  renderNavigation();
  hub.refresh();
  $("#task-count").textContent = tasks().filter(
    (t) => !t.deleted && !t.done,
  ).length;
  const list = tasks().filter(
    (t) => !t.deleted && !!t.done === (filter === "done"),
  );
  const session = state.session;
  $("#start-focus").textContent = landscape?.layer
    ? "去森林选地 →"
    : "开始专注";
  const restoreTimerFocus =
    !!session && document.activeElement?.id === "start-focus";
  renderTasks(list, host(), filter === "done",page==="room"&&!room()?"还没有加入房间":null);
  if (detailId) refreshDetails();
  $("#active-task").textContent = session?.title || "";
  $("#active-task").title = session?.title || "";
  $("#focus-running").hidden = !session;
  $("#ending-actions").hidden = !session || session.running;
  $("#pause-focus").textContent = session?.running ? "暂停" : "继续专注";
  document.body.classList.toggle("is-paused", !!session && !session.running);
  if (restoreTimerFocus) $("#pause-focus").focus();
  $("#account-button span").textContent = state.user?.nickname || "个人账号";
  const dailySource=page==="room"?(room()?.trees||[]).filter(r=>r.endedAt&&r.userId===state.user?.id):state.records;
  const today = dailySource.filter(
      (r) => dayOf(r.startedAt) === dayOf(serverNow()),
    );
  $("#today-minutes").innerHTML =
    `${today.reduce((n, r) => n + r.minutes, 0)} <small>分钟</small>`;

  $("#today-sessions").innerHTML =
    `${today.filter((r) => r.endType !== "abandon").length} <small>次</small>`;
  $("#forest-week").max = dayOf(serverNow());

  if (!day || monday(day) !== viewingWeek())
    day = viewingWeek() === currentWeek() ? dayOf(serverNow()) : viewingWeek();
  $("#forest-week").value = day;
  weekBar($("#week-bar"), viewingWeek(), day, changeWeek, room()?.trees || state.trees || []);
  const shown = (room()?.trees || state.trees || []).filter(
    (t) => t.endedAt && dayOf(t.startedAt) === day,
  );
  $("#week-summary").textContent =
    shortDate(day) +
    " · " +
    shown.filter((t) => t.endType !== "abandon").length +
    " 次专注 · " +
    shown.reduce((n, r) => n + r.minutes, 0) +
    " 分钟";
  const records = shown.sort((a, b) => b.endedAt - a.endedAt);
  renderHistory(records, r=>timeRange(r,true));
  if ($("#stats-dialog").open) renderStats();
  syncForest();
  tick();
  rememberView();
}
function tick() {
  if (renderedWeek !== undefined && renderedWeek !== currentWeek())
    syncForest();
  const session = state.session,
    planned = (session?.minutes || plannedMinutes() || 25) * 60000;
  const spent = session ? effectiveMs(session, serverNow()) : 0,
    remaining = Math.max(0, Math.ceil((planned - spent) / 1000));
  const pad = (n) => String(n).padStart(2, "0");
  $("#clock-min").textContent=String(Math.floor(remaining/60));
  $("#clock-sec").textContent=pad(remaining%60);
  $("#clock-label").textContent = session
    ? session.running
      ? `${session.type} · 已专注 ${Math.floor(spent / 60000)} 分钟`
      : "已暂停"
    : "";
  $("#clock-progress").style.width =
    `${session ? Math.min(100, (spent / planned) * 100) : 0}%`;
  if (
    session &&
    spent >= planned &&
    !settling &&
    !writing &&
    performance.now() >= nextFinishTry
  ) {
    settling = true;
    nextFinishTry = performance.now() + 4000;
    settle("complete").finally(() => (settling = false));
  }
}
function harvest(record) {
  const planted =
    (room()?.trees || state.trees || []).find((r) => r.id === record.id) ||
    record;
  if(planted.week!==currentWeek()){forest=true;selectedWeek=planted.week;day=dayOf(planted.startedAt);if(!roomId)page="forest";}
  plotId=planted.plotId;
  render();
  showHarvest(planted,render);
}
async function settle(type) {
  const id = state.session?.id;
  const result = await command("finish", { id, endType: type });
  if (!result) return;

  if (!result.saved) {
    message(
      "这一次，先不计入记录。",
      "有效专注不足 5 分钟，不保存正式记录，也不生成植被或金币。准备好了，再开始一段。",
    );
    return;
  }
  landscape?.layer?.preview(null, null);
  harvest(result);
}
const dueInput = $("#due-date");
const syncDateField = datePicker(dueInput, $("#pick-date"), $("#clear-date"));
function editTask(id = null) {
  editing = id;
  const task = tasks().find((t) => t.id === id);
  $("#task-dialog-title").textContent = task ? "编辑任务" : "新建任务";
  const f = $("#task-form");
  f.elements.title.value = task?.title || "";
  f.elements.note.value = task?.note || "";
  f.elements.due.value = task?.due || "";
  syncDateField();
  $("#task-dialog").showModal();
  f.elements.title.focus();
}
on("#add-task", "click", () => editTask());
on("#task-form", "submit", async (e) => {
  e.preventDefault();
  const f = e.currentTarget,
    title = f.elements.title.value.trim();
  if (!title) {
    notify("请填写任务名称。");
    return;
  }
  const id = editing || uid(),
    note = f.elements.note.value.trim(),
    due = f.elements.due.value;
  const result = await command(editing ? "task-edit" : "task-create", {
    id,
    title,
    note,
    due,
    ...scope(),
  });
  if (result) {
    if (!editing && filter === "done") $("#filter-open").click();
    $("#task-dialog").close();
  }
});
on('[data-close="task-dialog"]', "click", () => $("#task-dialog").close());
async function leaveDetails() {
  if (await fields.flush()) closeDetails();
}
on("#detail-close", "click", leaveDetails);
on("#task-details", "cancel", (e) => {
  e.preventDefault();
  leaveDetails();
});
on("#task-details", "click", (e) => {
  const r = details.getBoundingClientRect();
  if (
    e.target === details &&
    (e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom)
  )
    leaveDetails();
});

bindTaskSort($("#task-list"), () => host() && !writing, (id,target,after) => command("task-reorder",{id,target,after,done:filter==="done",...scope()}));
on("#task-list", "click", (e) => {
  const button = e.target.closest("[data-action]");
  if (!button) return;
  const { action, id } = button.dataset;
  if (action === "delete" && host())
    message("删除这项任务？", "删除后，已有专注记录仍会保留。", {
      confirm: true,
      label: "删除任务",
      action: () => command("task-delete", { id, ...scope() }),
    });
  if (action === "create") {
    editTask();
    return;
  }
  if (action === "select") {
    tag.reset();
    detailId = id;
    $("#detail-more").open = false;
    refreshDetails();
    syncForest();
    return;
  }
  if (action === "done") {
    const task = tasks().find((t) => t.id === id);
    if (task) command("task-done", { id, done: !task.done, ...scope() });
  }
});
for (const id of ["open", "done"])
  on("#filter-" + id, "click", () => {
    filter = id;
    $("#filter-open").classList.toggle("selected", id === "open");
    $("#filter-done").classList.toggle("selected", id === "done");
    render();
  });
for (const button of setup.querySelectorAll("[data-minutes]")) {
  button.addEventListener(
    "click",
    () => {
      durationMode = button.dataset.minutes;
      for (const option of setup.querySelectorAll("[data-minutes]")) {
        const selected = option === button;
        option.classList.toggle("selected", selected);
        option.setAttribute("aria-pressed", String(selected));
      }
      $("#custom-duration").hidden = durationMode !== "custom";
      if (durationMode === "custom")
        $("#minutes").focus({ preventScroll: true });
      saveSettings();
      syncForest();
    },
    { signal: events.signal },
  );
}
function pickText(){return "移动预览 · 双击空地开始计时";}
on("#start-focus", "click", async () => {
  if (choosing || pending) return;
  choosing = true;
  try {
    if (!(await fields.flush()) || !details.open) return;
    const issue = durationProblem();
    $("#duration-error").textContent = issue;
    if (issue) {
      $("#minutes").focus();
      return;
    }
    const type = tag.value;
    const species = $("#tree-select").value,
      minutes = plannedMinutes();
    let selected;
    try {
      selected = await prepare(species, minutes);
    } catch (e) {
      message("暂时无法选地", e.message);
      return;
    }
    if (!selected || !details.open) return;
    const options = {
      id: uid(),
      taskId: detailId,
      minutes,
      type,
      map: selected.map,
      plotId: selected.id,
      species,
      ...scope(),
    };
    if (!landscape?.layer && room()) {
      const choice = await chooseTextSlot(selected, options);
      if (choice) await command("start", { ...options, site: choice });
      return;
    }
    if (!landscape?.layer) {
      command("start", { ...options, site: null });
      return;
    }
    const label = plantLabel(options.minutes),
      layer = landscape.layer;
    if (!layer.highlight(label, options.species)) {
      layer.highlight(null);
      message("当前林地已满", "请重新选择林地。");
      return;
    }
    taggedId = null;
    landscape.labelTree(null);
    pending = { options, layer };
    details.close();
    $("#cancel-pick").textContent = "返回任务";
    $("#pick-guide span").textContent = pickText();
    $("#pick-guide").hidden = false;
    document.body.classList.add("picking-site");
    landscape.trackSite((site, reason) => {
      layer.preview(label, site, options.species);
      $("#pick-guide span").textContent = reason || pickText();
    });
  } finally {
    choosing = false;
  }
});
on("#pause-focus", "click", () => {
  const s = state.session;
  if (s)
    command(s.running ? "pause" : "resume", {
      id: s.id,
      resumedAt: s.resumedAt,
    });
});
for (const [id, type] of [
  ["early-focus", "early"],
  ["abandon-focus", "abandon"],
])
  on("#" + id, "click", () =>
    message(
      type === "early" ? "提前完成这段专注？" : "中途放弃这段专注？",
      type === "early"
        ? "达到 5 分钟：保存记录，获得正常植被和金币。\n不足 5 分钟：不计入记录、植被或金币。"
        : "达到 5 分钟：保留专注时长，生成枯树，不奖励金币。\n不足 5 分钟：不保留正式记录。",
      {
        confirm: true,
        label: type === "early" ? "提前完成" : "中途放弃",
        action: () => settle(type),
      },
    ),
  );
on("#message-cancel", "click", () => $("#message-dialog").close());
function navigate(next,id,historyChange=true){
  if(state.session)return;
  if(page==="forest")savedForest={plotId,selectedWeek,day};
  if(roomId)lastRoom=roomId;
  dismissHarvest();inspect(null);mobileRooms=false;
  for(const d of document.querySelectorAll("dialog[open]"))d.close();
  page=next;
  if(page==="room"&&id===undefined)id=joined().find(r=>r.id===lastRoom)?.id||joined()[0]?.id;
  if(page==="shop"){closeDetails();endPicking();render();}
  else selectScope(page==="room"?(joined().find(r=>r.id===id)||joined()[0])?.id||null:null);
  if(page==="forest"){
    forest=true;plotId=savedForest.plotId||null;selectedWeek=savedForest.selectedWeek||null;day=savedForest.day||null;render();
  }
  if(historyChange)history.pushState({page,roomId},"","#"+page);
}
for(const name of ["focus","room","forest","shop"])on("#nav-"+name,"click",()=>navigate(name));
window.addEventListener("popstate",e=>{
  if(state.session)return;
  navigate(e.state?.page||"focus",e.state?.roomId,false);
});
function updateHistoryVisibility(){
  $("#forest-panel").hidden = !forest || historyFolded;
  const toggle=$("#history-toggle"), label=historyFolded?"展开专注足迹":"收起专注足迹";
  toggle.hidden=!forest;
  toggle.setAttribute("aria-expanded",String(!historyFolded));
  toggle.setAttribute("aria-label",label);
  toggle.title=label;
}
on("#history-toggle","click",()=>{
  historyFolded=!historyFolded;
  updateHistoryVisibility();
});
function renderNavigation(){
  document.body.dataset.page=page;
  document.body.classList.toggle("no-room",page==="room"&&!room());
  for(const key of ["focus","room","forest","shop"]){
    const b=$("#nav-"+key);b.classList.toggle("selected",page===key);
    b.setAttribute("aria-pressed",String(page===key));
  }
  if(page==="shop"&&state.user&&!$("#community-dialog").open)hub.open("shop");
  const panel=$("#rooms-panel");
  panel.hidden=page!=="room"||!!state.session;
  if(panel.hidden)return;
  panel.classList.toggle("expanded",mobileRooms);
  const row=r=>'<div class="room-entry"><button data-room="'+escape(r.id)+'" aria-pressed="'+(r.id===roomId)+'">'+escape(r.name)+'</button><button data-details="'+escape(r.id)+'" title="查看详情" aria-label="查看'+escape(r.name)+'详情">ⓘ</button></div>';
  panel.querySelector(".rooms-toggle").setAttribute("aria-expanded",String(mobileRooms));
  const html='<h2>我的房间</h2>'+
    joined().map(row).join("")+'<button class="primary" data-new>创建或加入房间</button>';
  if(panel.dataset.layout!==html){panel.querySelector("#room-links").innerHTML=html;panel.dataset.layout=html;}
  panel.onclick=e=>{
    const b=e.target.closest("button");if(!b)return;
    if(b.dataset.room)enter(b.dataset.room);
    else if(b.hasAttribute("data-new"))hub.open("room");
    else if(b.dataset.details)hub.open("room",b.dataset.details);
    else{mobileRooms=!mobileRooms;renderNavigation()}
  };
}
const mapChoice = (title) => chooseMap(title, state.shop.owned);
async function prepare(species, minutes) {
  let selected = plot();
  if (!selected) return;
  const personal = () => state.plots.filter((p) => p.week === currentWeek()),
    first = room() ? personal()[0] : selected;
  if (first && !first.confirmed && !first.locked) {
    const map = await mapChoice("选择本周个人森林地图");
    if (!map) return;
    if (!(await command("map", { map, plotId: first.id }))) {
      message("未能选择地图", $("#notice").textContent);
      return;
    }
    selected = plot();
  }
  const sizes = { species, minutes },
    status = await request("capacity", {
      owner: state.user.id,
      ...scope(),
      ...sizes,
    });
  if (room() && personal().every((p) => status[p.id] === "full")) {
    if (personal().length >= 10) {
      message("个人森林已满", "本周已达到十块林地上限。");
      return;
    }
    const map = await mapChoice("个人森林已满，请新增个人林地");
    if (
      !map ||
      !(await command("plot-add", { map, plotId: first.id, ...sizes }))
    )
      return;
  }
  if (selected && ["limited", "full"].includes(status[selected.id])) {
    const full = status[selected.id] === "full",
      list = weekPlots();
    const canAdd = host() && list.length < 10;
    const items = list.map((p) => ({
      id: p.id,
      map: p.map,
      disabled: status[p.id] === "full",
      label:
        numeral(p.ordinal) +
        " " +
        maps[p.map][0] +
        ({ full: " · 已满" }[status[p.id]] || ""),
    }));
    if (canAdd) items.push({ id: "new", label: "＋ 新建林地" });
    const alternative =
      canAdd || items.some((i) => !i.disabled && i.id !== selected.id);
    const hint =
      list.length >= 10
        ? "本周已达到十块林地上限"
        : !host()
          ? "可联系房主新增林地"
          : "";
    const action = await choose(
      (full ? "当前林地已满" : "可选位置较少") + (hint ? "，" + hint : ""),
      [
        ...(!full ? [["continue", "继续选地"]] : []),
        ...(alternative ? [["switch", "切换林地"]] : []),
      ],
    );
    if (!action) return;
    if (action === "continue") return selected;
    const next = await gallery("切换林地", items);
    if (!next) return;

    if (next === "new") {
      const map = await mapChoice("新增林地");
      if (
        !map ||
        !(await command("plot-add", {
          ...scope(),
          ...sizes,
          map,
          plotId: selected.id,
        }))
      )
        return;
      plotId = weekPlots().at(-1).id;
    } else plotId = next;
    render();
    selected = plot();
  }
  return selected;
}
function inspect(r) {
  taggedId = r?.id;
  landscape?.labelTree(
    r
      ? {
          ...r,
          displayOwner:room()?r.nickname:null,displayPlant:plantName(r),displayTime:r.endedAt?timeRange(r):"",
        }
      : null,
  );
}
function locate(r) {
  $("#stats-dialog").close();
  day=dayOf(r.startedAt);selectedWeek = r.week;
  plotId = r.plotId;
  if (r.endType === "abandon") $("#hide-withered").checked = false;
  render();
  inspect(null);
  landscape?.lookAt(r.site, r.plant, r.species);
  if(!matchMedia("(prefers-reduced-motion: reduce)").matches)landscape?.layer?.grow(r.id);
}
let tab = "grid",
  day = "";
function changeWeek(d) {
  day = d;
  selectedWeek = monday(d);
  render();
}
function renderStats() {
  const w = viewingWeek(),
    rows = (room()?.trees || state.trees || []).filter((r) => r.endedAt);
  weekBar($("#stats-week"), w, day, changeWeek, rows);
  $("#stats-dialog h2").textContent = tab === "grid" ? "一周纵览" : "一周总结";
  $("#timeline").hidden = tab !== "grid";
  $("#insights").hidden = tab === "grid";
  if (tab === "grid") timeline($("#timeline"), w, rows, locate);
  else renderInsights({ ...state, records: rows, tasks: tasks() }, day);
}
for (const b of document.querySelectorAll("[data-view]"))
  b.onclick = () => {
    tab = b.dataset.view;
    if (!$("#stats-dialog").open) $("#stats-dialog").showModal();
    renderStats();
  };
on("#stats-close", "click", () => $("#stats-dialog").close());
on("#record-list", "click", (e) => {
  const r = (room()?.trees || state.trees || []).find(
    (r) => r.id === e.target.closest("[data-record]")?.dataset.record,
  );
  if (r) locate(r);
});
on("#forest-week", "change", (e) => {
  if (!e.target.value || !e.target.validity.valid) {
    render();
    return;
  }
  changeWeek(e.target.value);
});
on("#this-week", "click", () => {
  day = dayOf(serverNow());
  selectedWeek = null;
  render();
});
on("#hide-withered", "change", (e) => {
  localStorage.setItem(hiddenKey(), e.target.checked ? "1" : "0");
  syncForest();
});
for (const button of document.querySelectorAll(".map-picker button")) {
  button.addEventListener(
    "click",
    (e) => {
      e.stopImmediatePropagation();
      $(".map-dock").open = false;

      if (state.user && viewingWeek() === currentWeek())
        command("map", {
          map: button.dataset.map,
          plotId: plot()?.id,
          ...scope(),
        });
    },
    { capture: true, signal: events.signal },
  );
}
on("#tree-select", "change", syncForest);
async function chooseTextSlot(selected, options) {
  let free;
  if (landscape?.layer) {
    free = landscape.layer
      .candidates(plantLabel(options.minutes), options.species)
      .map((p) => ({ x: p.x, z: p.z, turn: 0 }));
  } else {
    try {
      free = await request("plot-sites", {
        owner: state.user.id,
        ...scope(),
        plotId: selected.id,
        species: options.species,
        minutes: options.minutes,
      });
    } catch (error) {
      notify(error.message);
      return null;
    }
  }
  if (!free.length) {
    notify("没有适合这株植物的空地。");
    return null;
  }
  const dialog = document.createElement("dialog"),
    form = document.createElement("form"),
    choice = document.createElement("select");
  form.method = "dialog";
  choice.setAttribute("aria-label", "林地位置");
  free.forEach((p, i) =>
    choice.add(
      new Option(
        "地块（" + Math.round(p.x / 0.4) + "，" + Math.round(p.z / 0.4) + "）",
        String(i),
      ),
    ),
  );
  const ok = document.createElement("button"),
    cancel = document.createElement("button");
  ok.value = "ok";
  ok.textContent = "确认位置";
  cancel.value = "cancel";
  cancel.textContent = "取消";
  form.append(choice, ok, cancel);
  dialog.append(form);
  document.body.append(dialog);
  dialog.showModal();
  return new Promise(
    (resolve) =>
      (dialog.onclose = () => {
        resolve(
          dialog.returnValue === "ok" ? free[Number(choice.value)] : null,
        );
        dialog.remove();
      }),
  );
}
window.addEventListener(
  "focus",
  () => {
    if (!writing) sync();
  },
  { signal: events.signal },
);
const interval = setInterval(tick, 500);
const polling = setInterval(() => {
  if (!document.hidden && !writing && state.user) sync();
}, 2500);
if (!sessionStorage.getItem("forestmate-session-known"))
  account.login();
render();
sync();
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    endPicking();
    events.abort();
    clearInterval(interval);
    clearInterval(polling);
    clearTimeout(noticeTimer);
  });

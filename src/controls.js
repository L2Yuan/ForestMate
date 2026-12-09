import {dateLabel} from "./display-date.js";
import { dayOf, monday } from "./personal-api.js";
const $ = (s) => document.querySelector(s);
export const shift = (d, n) =>
  new Date(Date.parse(d) + 86400000 * n).toISOString().slice(0, 10);
function modal(title) {
  const d = document.createElement("dialog");
  d.className = "choices";
  d.setAttribute("aria-label", title);
  document.body.append(d);
  d.onclose = () => d.remove();
  d.onclick = (e) => {
    const r = d.getBoundingClientRect();
    if (
      e.target === d &&
      (e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom)
    )
      d.close();
  };
  return d;
}
export function choose(title, items) {
  return new Promise((resolve) => {
    const d = modal(title);
    d.append(
      Object.assign(document.createElement("h3"), { textContent: title }),
    );
    for (const [key, label] of [...items, ["", "取消"]]) {
      const b = document.createElement("button");
      b.textContent = label;
      b.dataset.choice = key;
      b.onclick = () => d.close(key);
      d.append(b);
    }
    d.addEventListener("close", () => resolve(d.returnValue));
    d.showModal();
  });
}
export function calendar(input, weekly = false, records = []) {
  const today = dayOf(Date.now()),
    d = modal("选择日期");
  const days = new Set(records.filter(r => r.endedAt).map(r => dayOf(r.startedAt)));
  const markedMonths = new Set([...days].map(date => date.slice(0,7)));
  let value = input.value || today,
    month = value.slice(0, 7) + "-01",
    months = false,
    start,
    until = 0;
  function move(n) {
    const t = new Date(month);
    t.setUTCMonth(t.getUTCMonth() + n * (months ? 12 : 1));
    month = t.toISOString().slice(0, 10);
    draw(n);
  }
  function draw(dir = 0) {
    const year = month.slice(0, 4),
      first = monday(month);
    d.innerHTML =
      "<header><button>" +
      year +
      " 年 " +
      (months ? "" : Number(month.slice(5, 7)) + " 月") +
      '</button><button aria-label="上一页"></button><button aria-label="下一页"></button></header><section class="' +
      (months ? "months" : "dates") +
      '"></section><footer><button>取消</button><button class="primary">保存</button></footer>';
    const [title, prev, next, c, s] = d.querySelectorAll("button");
    title.onclick = () => {
      months = !months;
      draw();
    };
    prev.onclick = () => move(-1);
    next.onclick = () => move(1);
    c.onclick = () => d.close();
    title.disabled = months;
    s.onclick = () => {
      input.value = value;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      d.close();
    };
    const grid = d.querySelector("section");
    if (!months)
      for (const x of "一二三四五六日")
        grid.append(
          Object.assign(document.createElement("small"), { textContent: x }),
        );
    const nextMonth = new Date(month);
    nextMonth.setUTCMonth(nextMonth.getUTCMonth()+1);
    const dayCells = Math.ceil((nextMonth.getTime()-Date.parse(first))/86400000/7)*7;
    for (let i = 0; i < (months ? 12 : dayCells); i++) {
      const date = months
          ? year + "-" + String(i + 1).padStart(2, "0") + "-01"
          : shift(first, i),
        b = document.createElement("button");
      b.textContent = months ? i + 1 + "月" : Number(date.slice(8));
      b.title = date;
      b.className =
        (!months && date.slice(0, 7) !== month.slice(0, 7) ? "muted " : "") +
        (date === today ? "today " : "") +
        (!months && weekly && monday(date) === monday(value) ? "inWeek " : "") +
        ((months ? date === month : date === value) ? "chosen" : "");
      if (months ? markedMonths.has(date.slice(0,7)) : days.has(date)) {
        b.classList.add("has-record");
        b.setAttribute("aria-label", (months ? date.slice(0,7) : date) + "，有种植记录");
      }
      b.disabled = !months && !!input.max && date > input.max;
      b.onclick = () => {
        if (!months) value = date;
        month = date.slice(0, 7) + "-01";
        months = false;
        draw();
      };
      grid.append(b);
    }
    if (dir && !matchMedia("(prefers-reduced-motion: reduce)").matches)
      grid.animate(
        [
          { opacity: 0.4, transform: "translateY(" + dir * 22 + "px)" },
          { opacity: 1, transform: "none" },
        ],
        180,
      );
  }
  d.onwheel = (e) => {
    e.preventDefault();
    if (Date.now() > until && e.deltaY) {
      move(Math.sign(e.deltaY));
      until = Date.now() + 300;
    }
  };
  d.ontouchstart = (e) => (start = e.touches[0].clientY);
  d.ontouchend = (e) => {
    let dy = start - e.changedTouches[0].clientY;
    if (Math.abs(dy) > 40) move(Math.sign(dy));
  };
  d.onkeydown = (e) => {
    if (["PageUp", "PageDown"].includes(e.key))
      move(e.key === "PageUp" ? -1 : 1);
  };
  draw();
  d.showModal();
}
export function ruler() {
  const r = $("#ruler"),
    m = $("#minutes");
  let x, v;
  const update = () => {
    r.setAttribute("aria-valuenow", m.value);
    r.firstChild.style.transform =
      "translateX(" + (10 - Number(m.value)) * 6 + "px)";
  };
  const set = (n) => {
    m.value = Math.max(10, Math.min(180, Math.round(n / 5) * 5));
    m.dispatchEvent(new Event("input", { bubbles: true }));
  };
  r.innerHTML =
    "<div>" +
    Array.from(
      { length: 35 },
      (_, i) => "<span>" + (i % 2 ? "" : 10 + 5 * i) + "</span>",
    ).join("") +
    "</div>";
  m.addEventListener("input", update);
  update();
  r.onpointerdown = (e) => {
    r.setPointerCapture(e.pointerId);
    x = e.clientX;
    v = Number(m.value);
  };
  r.onpointermove = (e) => {
    if (!r.hasPointerCapture(e.pointerId)) return;
    const raw = Math.min(180, Math.max(10, v + (x - e.clientX) / 6));
    if (Math.round(raw / 5) * 5 !== Number(m.value)) set(raw);
    r.firstChild.style.transform = "translate3d(" + (10 - raw) * 6 + "px,0,0)";
  };
  r.onlostpointercapture = update;
  r.onwheel = (e) => {
    e.preventDefault();
    set(+m.value + 5 * Math.sign(e.deltaY));
  };
  r.onkeydown = (e) => {
    if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      set(+m.value + (["ArrowUp", "ArrowRight"].includes(e.key) ? 5 : -5));
    }
  };
}
export function navigation() {
  const nav = $(".app-header nav"),
    chip = document.createElement("i");
  nav.prepend(chip);
  function paint() {
    const d = $("#community-dialog"),
      b = d.open ? $("#nav-" + d.dataset.mode) : nav.querySelector(".selected");
    if (!b) return;
    for (const n of nav.querySelectorAll("button"))
      n.classList.toggle("lit", n === b);
    Object.assign(chip.style, {
      left: b.offsetLeft + "px",
      width: b.offsetWidth + "px",
      top: b.offsetTop + "px",
      height: b.offsetHeight + "px",
    });
  }
  const obs = new MutationObserver(paint);
  obs.observe($("#community-dialog"), { attributes: true });
  for (const b of nav.querySelectorAll("button"))
    obs.observe(b, { attributes: true, attributeFilter: ["class", "hidden"] });
  new ResizeObserver(paint).observe(nav);
  paint();
}
export function weekBar(el, w, day, set, records) {
  el.innerHTML =
    '<header><button aria-label="上一周"></button><button>' +
    dateLabel(w)+" ~ "+dateLabel(shift(w,6),w.slice(0,4)!==shift(w,6).slice(0,4))+
    '</button><button aria-label="下一周"></button></header><section></section>';
  const [a, b, c] = el.querySelectorAll("button");
  a.onclick = () => set(shift(day, -7));
  b.onclick = () => calendar($("#forest-week"), true, records);
  c.disabled = w >= monday(dayOf(Date.now()));
  c.onclick = () => set(shift(day, 7));
  Array.from("一二三四五六日", (x, i) => {
    const d = shift(w, i),
      n = document.createElement("button");
    n.innerHTML = x + "<br>" + Number(d.slice(8));
    n.className =
      (d === day ? "chosen " : "") + (d === dayOf(Date.now()) ? "today" : "");
    n.onclick = () => set(d);
    el.lastChild.append(n);
  });
}
export function timeline(el, w, records, locate) {
  const old = el.dataset.week === w ? el.scrollTop : null;
  el.dataset.week = w;
  el.innerHTML =
    "<section>" +
    Array.from(
      { length: 24 },
      (_, i) => '<small style="top:' + i * 64 + 'px">' + i + ":00</small>",
    ).join("") +
    "</section>";
  let first = 1440;
  for (let i = 0; i < 7; i++) {
    const day = Date.parse(shift(w, i) + "T00:00:00+08:00"),
      items = records
        .filter(
          (r) =>
            r.week === w && r.startedAt < day + 864e5 &&
            (r.endedAt > day || r.startedAt === day),
        )
        .sort((a, b) => a.startedAt - b.startedAt);
    let lanes = [];
    for (const r of items) {
      const start = Math.max(0, (r.startedAt - day) / 60000),
        end = Math.min(1440, Math.max(start + 30, (r.endedAt - day) / 60000));
      first = Math.min(start, first);
      let lane = lanes.findIndex((l) => l <= start);
      if (lane < 0) lane = lanes.length;
      lanes[lane] = end;
      const b = document.createElement("button");
      b.textContent = r.title + " · " + r.minutes + " 分钟";
      b.title = b.textContent;
      b.onclick = () => locate(r);
      b.dataset.lane = lane;
      Object.assign(b.style, {
        top: (Math.min(start, 1410) * 64) / 60 + "px",
        height: Math.max(29, ((end - start) * 64) / 60) + "px",
      });
      el.firstChild.append(b);
    }
    for (const b of el.querySelectorAll("button:not([data-placed])")) {
      b.dataset.placed = "";
      b.style.left =
        "calc(44px + (100% - 44px) * " +
        (i + Number(b.dataset.lane) / lanes.length) / 7 +
        ")";
      b.style.width = "calc((100% - 44px) / " + 7 * lanes.length + " - 2px)";
    }
  }
  el.scrollTop =
    old ?? Math.max(0, (((first === 1440 ? 480 : first) - 60) * 64) / 60);
}
export function speciesPicker(select) {
  const trigger = document.createElement("button"),
    popup = document.createElement("div");
  trigger.id = "species-trigger";
  trigger.type = "button";
  trigger.ariaLabel = "选择树种";
  popup.id = "species-popup";
  popup.popover = "auto";
  trigger.popoverTargetElement = popup;
  select.hidden = true;
  select.after(trigger, popup);
  select.labels[0].htmlFor = trigger.id;
  function place() {
    if (!popup.matches(":popover-open")) return;
    const r = trigger.getBoundingClientRect();
    popup.style.width = r.width + "px";
    popup.style.left = r.left + "px";
    popup.style.top =
      (r.bottom + popup.offsetHeight + 5 < innerHeight
        ? r.bottom + 4
        : Math.max(5, r.top - popup.offsetHeight - 4)) + "px";
  }
  popup.addEventListener("toggle", () => {
    trigger.setAttribute(
      "aria-expanded",
      String(popup.matches(":popover-open")),
    );
    place();
  });
  window.addEventListener("resize", place);
  select.closest(".detail-scroll").addEventListener("scroll", place);
  return () => {
    trigger.textContent = select.selectedOptions[0]?.textContent || "";
    popup.replaceChildren();
    for (const o of select.options) {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.species = o.value;
      b.setAttribute("aria-pressed", String(o.selected));
      if (o.dataset.thumb) {
        const img = document.createElement("img");
        img.alt = "";
        img.src = o.dataset.thumb;
        b.append(img);
      }
      b.append(o.textContent);
      b.onclick = () => {
        select.value = o.value;
        popup.hidePopover();
        select.dispatchEvent(new Event("change", { bubbles: true }));
        trigger.focus({ preventScroll: true });
      };
      popup.append(b);
    }
    place();
  };
}

export function gallery(title, items) {
  return new Promise((resolve) => {
    const d = modal(title);
    d.classList.add("gallery");
    const h = document.createElement("h3");
    h.textContent = title;
    const grid = document.createElement("section");
    d.append(h, grid);
    for (const { id, map, label, disabled } of items) {
      const b = document.createElement("button");
      b.dataset.choice = id;
      b.disabled = !!disabled;
      if (map) {
        const img = document.createElement("img");
        img.src = "/cover-" + map + ".png";
        img.alt = "";
        b.append(img);
      } else b.className = "addPlot";
      const parts=label.match(/^([Ⅰ-Ⅹ]+) (.+?)( · 已满)?$/);
      if(parts||id==="new"){
        const line=document.createElement("span");line.className="plotCaption";
        const prefix=document.createElement("i");prefix.textContent=parts?.[1]||"+";
        line.append(prefix,parts?.[2]||"新建林地");b.append(line);
        if(disabled){const badge=document.createElement("small");badge.textContent="已满";b.append(badge)}
      }else b.append(label);
      b.onclick = () => d.close(id);
      grid.append(b);
    }
    const cancel = document.createElement("button");
    cancel.textContent = "取消";
    cancel.onclick = () => d.close();
    d.append(cancel);
    d.addEventListener("close", () => resolve(d.returnValue));
    d.showModal();
  });
}

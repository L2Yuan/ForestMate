import {dateLabel} from "./display-date.js";
import { calendar, gallery, shift } from "./controls.js";
import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";

export const maps = {
  meadow: ["林间空地", "橡树"],
  garden: ["溪谷林苑", "金叶白桦"],
  winter: ["雪境湖畔", "雪松"],
  violet: ["雾隐海岸", "紫叶榕"],
};
const $ = (s) => document.querySelector(s);
function Shop({ wallet }) {
  return (
    <div className="map-shelves">
      {Object.entries(maps).map(([k, [name, tree]]) => {
        const owned = wallet.owned.includes(k),
          earned = k === "garden",
          ready = earned ? wallet.minutes >= 3000 : wallet.balance >= 500;
        return (
          <article className={"map-product " + k} key={k}>
            <img src={"/cover-" + k + ".png"} alt="" />
            <h3>{name}</h3>
            <span>附带树种 · {tree}</span>
            <button
              className={owned ? "owned" : "primary"}
              data-buy={k}
              disabled={owned || !ready}
            >
              {owned ? (
                "已拥有"
              ) : earned ? (
                ready ? (
                  "解锁"
                ) : (
                  "专注时长累计 3000 分钟"
                )
              ) : (
                <span className="leaf-coin">500</span>
              )}
            </button>
          </article>
        );
      })}
    </div>
  );
}
export const numeral = (n) => Array.from("ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ")[n - 1] || String(n);
export function chooseMap(title, owned) {
  return gallery(
    title,
    Object.keys(maps).map((id) => ({
      id,
      map: id,
      label: maps[id][0],
      disabled: !owned.includes(id),
    })),
  );
}
function RoomMap({ items }) {
  const [map, set] = React.useState("");
  return (
    <div>

      <input type="hidden" name="map" value={map} />
      <button
        className={map?"roomMap":"roomMap placeholder"}
        type="button"
        onClick={async () => {
          const next = await chooseMap("选择地图", items);
          if (next) set(next);
        }}
      >
        {map ? maps[map][0] : "选择地图"}
      </button>
    </div>
  );
}
function Room({ state: s, boardId, selected, currentWeek, selectWeek }) {
  const [create, setCreate] = React.useState(false);
  const [memberMenu, setMemberMenu] = React.useState(null);
  React.useEffect(() => {
    if (!memberMenu) return;
    const outside = e => {
      if (e.target.closest?.(".member-row")?.dataset.member !== memberMenu) setMemberMenu(null);
    };
    const escape = e => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      document.getElementById("member-trigger-"+memberMenu)?.focus();
      setMemberMenu(null);
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside, true);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside, true);
      document.removeEventListener("keydown", escape, true);
    };
  }, [memberMenu]);
  const r = s.room;
  if (!r)
    return (
      <>
        <div className="roomTabs">
          <button aria-pressed={!create} onClick={() => setCreate(false)}>
            加入房间
          </button>
          <button aria-pressed={create} onClick={() => setCreate(true)}>
            创建房间
          </button>
        </div>
        <form hidden={create} id="join-room">
          <label>
            <input
              name="code"
              required
              inputMode="numeric"
              pattern="[0-9]{6}"
              minLength={6}
              maxLength={6}
              aria-label="房间码" placeholder="房间码（六位数字）"
            />
          </label>
          <button className="primary">加入</button>
        </form>
        <form hidden={!create} id="create-room">
          <label>
            <input aria-label="房间名称" name="name" required maxLength={40} placeholder="房间名称" />
          </label>
          <RoomMap items={s.shop.owned} />
          <button className="primary">创建并进入</button>
        </form>
        
      </>
    );
  const host = r.host === s.user.id,
    live = r.members.filter((m) => m.active),
    records = r.trees.filter((x) => x.endedAt && x.week === selected);
  const memberMinutes = new Map(), taskMinutes = new Map();
  let total = 0;
  for (const row of records) {
    total += row.minutes;
    memberMinutes.set(row.userId,(memberMinutes.get(row.userId)||0)+row.minutes);
    const key = row.taskId || row.title;
    const task = taskMinutes.get(key) || {id:key,title:row.title,minutes:0};
    task.minutes += row.minutes;
    taskMinutes.set(key,task);
  }
  const ranking = r.members.filter(m=>memberMinutes.has(m.id))
    .sort((a,b)=>memberMinutes.get(b.id)-memberMinutes.get(a.id));
  const distribution = [...taskMinutes.values()].sort((a,b)=>b.minutes-a.minutes);
  const end = shift(selected,6);
  const mine=host?"解散房间":"退出房间";
  return <>
    <div className="room-code">房间码 {r.code}
      <button onClick={async e=>{
        const b=e.currentTarget;
        try{await navigator.clipboard.writeText(r.code);b.textContent="已复制"}
        catch{b.textContent="请手动复制"}
      }}>复制</button>
    </div>
    <div className="room-columns">
      <section className="room-members"><h3>房间成员 <small>{live.length} / 5</small></h3><div className="member-list">
        {live.map(m=><div className="member-row" key={m.id} data-member={m.id}>
          <span className={"initial "+(m.online?"online":"")}>{Array.from(m.nickname)[0]}</span>
          <div>{m.nickname}{m.id===r.host?" · 房主":""}<small>{m.online?"在线":"离线"} · {m.status}</small></div>
          {host && m.id!==r.host && <>
            <button type="button" className="member-trigger" id={"member-trigger-"+m.id}
              aria-label={"管理成员"+m.nickname} aria-expanded={memberMenu===m.id}
              aria-controls={"remove-member-"+m.id}
              onClick={()=>setMemberMenu(memberMenu===m.id?null:m.id)} />
            <button type="button" id={"remove-member-"+m.id} data-remove={m.id}
              aria-label={"移出"+m.nickname} onClick={()=>setMemberMenu(null)}>移出</button>
          </>}
        </div>)}</div>
      </section>
      <section className="weekly-board">
        <header>
          <h3>专注概览</h3>
          <div className="board-week">
            <button aria-label="上一周" onClick={()=>selectWeek(shift(selected,-7))} />
            <button className="board-date" onClick={()=>calendar($("#board-week"),true,r.trees)}>
              {dateLabel(selected,false)} ~ {dateLabel(end,false)}
            </button>
            <button aria-label="下一周" disabled={selected>=currentWeek} onClick={()=>selectWeek(shift(selected,7))} />
          </div>
        </header>
        <input key={selected} id="board-week" type="date" hidden max={shift(currentWeek,6)} defaultValue={selected}/>
        <div className="board-body" key={selected}>
          {records.length ? <>
            <div className="board-total">
              <span>{selected===currentWeek?"本周":"该周"}共同专注</span>
              <strong>{total>=60 && <>{Math.floor(total/60)}<small>小时</small></>}{total>=60?String(total%60).padStart(2,"0"):total}<small>分钟</small></strong>
              <span>{memberMinutes.size} 位伙伴共同参与</span>
            </div>
            <h4>任务分布</h4>
            {distribution.map(t=><div key={t.id} className="board-task"><div>{t.title}<b>{t.minutes} 分钟</b></div><progress max={total} value={t.minutes} aria-label={t.title}/></div>)}
            <h4>成员排行 <small>专注时长</small></h4>
            <ol className="board-ranking">{ranking.map((m,i)=><li key={m.id} className={m.id===s.user.id?"my-rank":undefined}>
              <span>{String(i+1).padStart(2,"0")}</span><div>{m.nickname}{m.id===s.user.id?" · 我":""}{!m.active?"（已退出）":""}</div><b>{memberMinutes.get(m.id)} 分钟</b>
            </li>)}</ol>
          </> : <p className="board-empty">本周暂无专注记录</p>}
        </div>
      </section>
    </div>
    <footer><button className="room-danger" data-exit={host?"room-dissolve":"room-leave"}>{mine}</button></footer>
  </>;
}
export const mapOptions = (list) =>
  list
    .map((k) => '<option value="' + k + '">' + maps[k][0] + "</option>")
    .join("");
export function community({ state, command, enter, confirm, inform, week }) {
  const dialog = $("#community-dialog"),
    body = $("#community-body");
  let mode = "room",
    boardId = null;
  const current = () => state();
  function open(next,id=null) {
    mode = next;
    dateOverride = null;
    boardId = id;
    $("#community-status").textContent = "";
    render();
    if (!dialog.open) mode==="shop" ? dialog.show() : dialog.showModal();
  }
  const root = createRoot(body);
  dialog.addEventListener("close", () => {if(!dialog.open)root.render(null)});
  let dateOverride = null;
  const boardWeek = () => dateOverride || week();
  function render() {
    const s = current();
    if (!s.user) return;
    const target=(s.rooms||[s.room]).find(r=>r?.id===boardId);
    if(boardId&&!target){dialog.close();return;}
    dialog.classList.toggle("room-details",!!target);
    $("#community-title").textContent = target?.name || (mode === "shop" ? "商店" : "多人专注");
    dialog.dataset.mode = mode;
    $("#balance").hidden = mode !== "shop";
    $("#balance").textContent = s.shop.balance;
    flushSync(() =>
      root.render(
        mode === "shop" ? (
          <Shop wallet={s.shop} />
        ) : (
          <Room key={boardId || "new"} state={{...s,room:(s.rooms||[s.room]).find(r=>r?.id===boardId)}} boardId={boardId} selected={boardWeek()} currentWeek={week()} selectWeek={value=>{dateOverride=value;render()}} />
        ),
      ),
    );
  }

  document
    .querySelectorAll("[data-dismiss]")
    .forEach(
      (b) =>
        (b.onclick = () => document.getElementById(b.dataset.dismiss).close()),
    );
  body.onchange = (e) => {
    if (e.target.id === "board-week" && e.target.value) {
      const d = new Date(e.target.value + "T00:00:00Z");
      d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
      dateOverride = d.toISOString().slice(0, 10);
      render();
    }
  };
  body.onsubmit = async (e) => {
    e.preventDefault();
    const b = Object.fromEntries(new FormData(e.target));
    const joining=e.target.id==="join-room";
    if(!joining&&!b.map){$("#community-status").textContent="请选择地图。";return;}
    const result=await command(joining?"room-join":"room-create",b);
    if(result){dialog.close();enter(result.roomId||current().room?.id);}
  };
  body.onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.buy) {
      const map = b.dataset.buy,
        old = current().shop.balance;
      const buy = async () => {
        if (await command("buy", { map })) {
          $("#community-status").textContent = "";
          body.querySelector("." + map)?.classList.add("acquired");
          const end = current().shop.balance,
            t = performance.now();
          function count(now) {
            const f = Math.min(1, Math.max(0, (now - t) / 440));
            $("#balance").textContent = Math.round(old + (end - old) * f);
            if (f < 1) requestAnimationFrame(count);
          }
          if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
            requestAnimationFrame(count);
          $("#balance").classList.toggle("acquired", false);
          void dialog.offsetWidth;
          $("#balance").classList.add("acquired");
        }
      };
      if (map === "garden") await buy();
      else
        confirm(
          "购买" + maps[map][0] + "？",
          "花费 500 金币，同时获得" + maps[map][1] + "。",
          buy,
        );
    }
    const id=boardId,r=(current().rooms||[current().room]).find(x=>x?.id===id);
    if(!r)return;
    const busy=user=>r.trees.some(t=>!t.endedAt&&(!user||t.userId===user));
    if(b.dataset.remove){
      const member=b.dataset.remove;
      if(busy(member))return inform("暂时无法移出","该成员正在专注。");
      confirm("移出成员","将「"+r.members.find(m=>m.id===member).nickname+"」移出「"+r.name+"」？\n已有贡献会保留。",
        ()=>command("room-remove",{roomId:id,member}),"移出");
    }
    if(b.dataset.exit){
      const action=b.dataset.exit,closing=action==="room-dissolve";
      if(closing&&busy())return inform("暂时无法解散","本房间还有未结束专注。\n请等全部结束后再操作。");
      confirm((closing?"解散":"退出")+"「"+r.name+"」？",
        closing?"房间任务、共同森林和周榜将永久删除。\n每位成员的个人专注记录仍会保留。":"退出后无法继续查看房间。\n个人记录和已有贡献会保留。",
        async()=>{if(await command(action,{roomId:id}))dialog.close()},closing?"解散房间":"退出房间");
    }
  };
  return {
    open,
    refresh() {
      if (dialog.open) render();
    },
  };
}

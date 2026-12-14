package cn.forestmate;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.*;
import java.time.temporal.TemporalAdjusters;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static cn.forestmate.Inputs.*;

@Service
class Personal {
    private static final ZoneId ZONE=ZoneId.of("Asia/Shanghai");
    private final JdbcTemplate db;
    private final HistoryMapper history;
    private final Sites sites;
    private final Rooms rooms;
    private final MapShop shop;
    private final Plots plots;
    private final Changes changes;
    Personal(JdbcTemplate db,HistoryMapper history,Sites sites,Rooms rooms,MapShop shop,Plots plots,Changes changes){this.rooms=rooms;this.shop=shop;this.plots=plots;this.changes=changes;this.db=db;this.history=history;this.sites=sites;}

    private LocalDate week(long time){
        return Instant.ofEpochMilli(time).atZone(ZONE).toLocalDate().with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }
    private void lock(UUID owner){
        // One short database critical section for the local single-instance deployment.
        // A leave/settle operation can touch two owners and both forest scopes.
        db.execute("select pg_advisory_xact_lock(723051904)");
        db.queryForObject("select id from fm_account where id=? for update",UUID.class,owner);
    }
    private String weekMap(UUID owner,LocalDate week){
        var maps=db.queryForList("select map from fm_week where owner=? and week<=? order by week desc limit 1",String.class,owner,week);
        return maps.isEmpty()?"meadow":maps.getFirst();
    }
    private void saveWeek(UUID u,LocalDate w,String map){
        db.update("insert into fm_week values(?,?,?) on conflict(owner,week) do update set map=excluded.map",u,w,map);
    }
    static String plant(int m,String end){
        if("abandon".equals(end))return "枯树";
        if(m<10)return "最小灌木丛";
        if(m<30)return "灌木丛";
        if(m<60)return "小树";
        return m<120?"中树":"大树";
    }
    private Map<String,Object> focus(ResultSet rs,int index)throws SQLException{
        var row=new LinkedHashMap<String,Object>();
        row.put("id",rs.getObject("id"));row.put("taskId",rs.getObject("task_id"));
        row.put("title",rs.getString("title"));row.put("type",rs.getString("type"));row.put("map",rs.getString("map"));
        row.put("site",new Sites.Site(rs.getDouble("x"),rs.getDouble("z"),rs.getInt("turn")));
        row.put("roomId",rs.getObject("room"));row.put("species",rs.getString("species"));
        row.put("startedAt",rs.getLong("started_at"));
        if(rs.getObject("ended_at")==null){
            row.put("minutes",rs.getInt("planned"));row.put("resumedAt",rs.getLong("resumed_at"));
            row.put("elapsed",rs.getLong("elapsed"));row.put("running",rs.getBoolean("running"));
        }else{
            long ended=rs.getLong("ended_at");int minutes=rs.getInt("minutes");
            row.put("minutes",minutes);row.put("endedAt",ended);row.put("week",week(rs.getLong("started_at")).toString());
            row.put("endType",rs.getString("end_type"));row.put("plant",rs.getString("plant"));
            row.put("points",rs.getInt("points"));row.put("saved",minutes>=5);
        }
        return row;
    }
    private Map<String,Object> active(UUID owner){
        return db.query("select * from fm_focus where owner=? and ended_at is null",this::focus,owner).stream().findFirst().orElse(null);
    }
    private List<Map<String,Object>> records(UUID owner){
        return db.query("select * from fm_focus where owner=? and minutes>=5 order by ended_at,id",this::focus,owner);
    }
    private long spent(Map<String,Object> s,long now){
        long extra=(boolean)s.get("running")?Math.max(0,now-(long)s.get("resumedAt")):0;
        return Math.min((int)s.get("minutes")*60000L,(long)s.get("elapsed")+extra);
    }
    private Map<String,Object> end(UUID u,Map<String,Object>s,String type,long now){
        int planned=(int)s.get("minutes"), minutes=(int)(spent(s,now)/60000);
        long ended=now;
        if(minutes>=planned){
            type="complete";ended=(long)s.get("resumedAt")+planned*60000L-(long)s.get("elapsed");
        }else if(type.equals("complete"))throw conflict("计时尚未到时，请同步后再试。");
        int points=type.equals("abandon")?0:minutes/5;
        db.update("update fm_focus set ended_at=?,minutes=?,end_type=?,points=?,plant=? where owner=? and id=? and ended_at is null",
            ended,minutes,type,points,plant(minutes,type),u,s.get("id"));
        if(minutes<5)db.update("delete from fm_place where owner=? and record=?",u,s.get("id"));

        changes.afterCommit(u,(UUID)s.get("roomId"));
        return find(u,(UUID)s.get("id"));
    }
    private Map<String,Object> find(UUID u,UUID id){
        return db.query("select * from fm_focus where owner=? and id=?",this::focus,u,id).stream().findFirst().orElse(null);
    }
    private Map<String,Object> recover(UUID owner,long now){
        var s=active(owner);
        if(s!=null&&!(boolean)s.get("running")&&now-(long)s.get("resumedAt")>=3600000L){
            end(owner,s,"abandon",(long)s.get("resumedAt")+3600000L);return null;
        }
        if(s!=null&&(boolean)s.get("running")&&spent(s,now)>=(int)s.get("minutes")*60000L){end(owner,s,"complete",now);return null;}
        return s;
    }
    @Transactional public void settleDue(UUID owner){
        lock(owner);recover(owner,System.currentTimeMillis());
    }
    @Transactional public Map<String,Object> state(UUID owner){
        lock(owner);long now=System.currentTimeMillis();
        var s=recover(owner,now);
        var result=new LinkedHashMap<String,Object>();
        result.put("user",db.queryForMap("select id,account,nickname from fm_account where id=?",owner));
        result.put("serverTime",now);result.put("currentWeek",week(now).toString());
        result.put("currentMap",s==null?weekMap(owner,week(now)):s.get("map"));result.put("weeks",history.weeks(owner));
        db.update("update fm_account set seen_at=now() where id=? and (seen_at is null or seen_at<now()-interval '5 seconds')",owner);

        var ids=rooms.memberships(owner);
        for(UUID room:ids)plots.ensure(room,true,week(now),rooms.defaultMap(room));
        var previous=plots.list(owner,false);
        String last=previous.isEmpty()?"meadow":previous.stream().filter(p->p.week().equals(previous.getFirst().week())).toList().getLast().map();
        plots.ensure(owner,false,week(now),shop.owned(owner).contains(last)?last:"meadow");
        result.put("plots",plots.list(owner,false));result.put("trees",plots.trees(owner,false));
        var joined=ids.stream().map(r->rooms.view(r,false)).toList();
        result.put("rooms",joined);result.put("room",joined.isEmpty()?null:joined.getFirst());
        result.put("shop",shop.view(owner));
        result.put("tasks",history.tasks(owner));result.put("records",records(owner));result.put("session",s);
        return result;
    }
    @Transactional public Object act(UUID u,String action,Map<String,Object>b){
        lock(u);long now=System.currentTimeMillis();var s=recover(u,now);
        UUID room=b.get("roomId")==null?null:rooms.require(u,b);
        if(action.startsWith("task-")){
            if(room!=null)rooms.owner(u,room);
            UUID tid=id(b,"id");
            boolean rename=action.equals("task-edit")||(action.equals("task-field")&&"title".equals(b.get("field")));
            if((rename||action.equals("task-delete")||action.equals("task-done"))&&
                db.queryForObject("select exists(select 1 from fm_focus where task_owner=? and task_id=? and ended_at is null)",Boolean.class,u,tid))
                throw conflict("有人正在专注，暂时不能改名、完成或删除任务。");
            var existing=db.queryForList("select room from fm_task where owner=? and id=?",u,tid);
            if(!existing.isEmpty()&&!Objects.equals(existing.getFirst().get("room"),room))throw conflict("任务归属不符。");
        }
        if(action.equals("capacity")){
            String species=sites.map(text(b,"species",1,12));
            shop.check(u,species);
            String stage=plant(number(b,"minutes"),"complete");
            var statuses=new LinkedHashMap<String,String>();
            var list=new ArrayList<>(plots.current(u,false,week(now)));
            if(room!=null)list.addAll(plots.current(room,true,week(now)));
            for(var p:list)statuses.put(p.id().toString(),plots.capacity(p.id(),p.map(),species,stage));
            return statuses;
        }
        if(action.equals("plot-sites")){
            String species=sites.map(text(b,"species",1,12));
            int minutes=number(b,"minutes");
            var plot=plots.selected(plots.current(room==null?u:room,room!=null,week(now)),b.get("plotId"));
            return plots.available(plot,species,plant(minutes,"complete"));
        }
        changes.afterCommit(u,room!=null?room:s==null?null:(UUID)s.get("roomId"));
        switch(action){
            case "buy" -> shop.buy(u,text(b,"map",1,12));
            case "room-create" -> {return Map.of("ok",true,"roomId",rooms.create(u,b,week(now)));}
            case "room-join" -> {UUID joined=rooms.join(u,b);changes.afterCommit(u,joined);return Map.of("ok",true,"roomId",joined);}
            case "room-dissolve" -> rooms.dissolve(u,rooms.require(u,b));
            case "room-leave","room-remove" -> {
                UUID r=rooms.require(u,b),target=u;
                if(action.equals("room-remove")){rooms.owner(u,r);target=id(b,"member");}
                if(rooms.host(r).equals(target)||!rooms.memberships(target).contains(r))throw conflict("该成员不在房间中，或为房主。");
                var timer=active(target);if(timer!=null&&r.equals(timer.get("roomId")))throw conflict(target.equals(u)?"请先结束本房间的专注。":"该成员正在专注。");
                db.update("update fm_member set active=false where room=? and member=?",r,target);
                changes.afterCommit(target,r);
            }
            case "plot-add" -> {
                if(room!=null)rooms.owner(u,room);
                String map=text(b,"map",1,12);shop.check(u,map);
                var current=plots.current(room==null?u:room,room!=null,week(now));
                if(current.size()>=10)throw conflict("每周最多十块林地。");
                var source=plots.selected(current,b.get("plotId"));
                String species=sites.map((String)b.getOrDefault("species","meadow"));
                shop.check(u,species);
                String stage=plant(b.containsKey("minutes")?number(b,"minutes"):10,"complete");
                var last=current.getLast();
                if(!last.locked() && !last.id().equals(source.id()))throw conflict("请先使用刚新增的林地。");
                if(plots.capacity(source.id(),source.map(),species,stage).equals("open"))
                    throw conflict("当前林地还有充足空间。");
                var created=plots.create(room==null?u:room,room!=null,week(now),map);
                db.update("update fm_plot set confirmed=true where id=?",created.id());
                if(room!=null)db.update("update fm_room set default_map=? where id=?",map,room);
            }
            case "profile" -> db.update("update fm_account set nickname=? where id=?",text(b,"nickname",1,24),u);
            case "task-create","task-edit" -> {
                UUID task=id(b,"id");String title=text(b,"title",1,80),note=text(b,"note",0,200);
                String date=text(b,"due",0,10);LocalDate due;
                try{due=date.isEmpty()?null:LocalDate.parse(date);}catch(DateTimeException ex){throw bad("截止日期无效。");}
                if(action.equals("task-create"))db.update("insert into fm_task(owner,id,title,note,due,room,sort_index) values(?,?,?,?,?,?,(select coalesce(min(sort_index),1)-1 from fm_task where owner=? and room is not distinct from ? and not done and not deleted)) on conflict do nothing",u,task,title,note,due,room,u,room);
                else if(db.update("update fm_task set title=?,note=?,due=? where owner=? and id=? and not deleted",title,note,due,u,task)==0)throw conflict("任务不存在。");
            }
            case "task-field" -> {
                UUID task=id(b,"id");
                int changed=switch(text(b,"field",1,5)){
                    case "title" -> db.update("update fm_task set title=? where owner=? and id=? and not deleted",text(b,"value",1,80),u,task);
                    case "note" -> db.update("update fm_task set note=? where owner=? and id=? and not deleted",text(b,"value",0,200),u,task);
                    case "due" -> {
                        String date=text(b,"value",0,10);
                        try { yield db.update("update fm_task set due=? where owner=? and id=? and not deleted",date.isEmpty()?null:LocalDate.parse(date),u,task); }
                        catch(DateTimeException ex){throw bad("截止日期无效。");}
                    }
                    default -> throw bad("未知任务字段。");
                };
                if(changed==0)throw conflict("任务不存在。");
            }
            case "task-reorder" -> {
                UUID task=id(b,"id"), target=id(b,"target");
                boolean done=Boolean.TRUE.equals(b.get("done"));
                var list=new ArrayList<>(db.queryForList("select id from fm_task where owner=? and room is not distinct from ? and done=? and not deleted order by sort_index nulls last,created_at,id for update",UUID.class,u,room,done));
                if(task.equals(target)||!list.remove(task)||!list.contains(target))throw conflict("任务列表已更新，请重新排序。");
                list.add(list.indexOf(target)+(Boolean.TRUE.equals(b.get("after"))?1:0),task);
                for(int i=0;i<list.size();i++)db.update("update fm_task set sort_index=? where owner=? and id=?",i,u,list.get(i));
            }
            case "task-done","task-delete" -> {
                UUID task=id(b,"id");if(action.equals("task-delete")&&db.queryForObject("select count(*) from fm_focus where task_owner=? and task_id=? and ended_at is null",Integer.class,u,task)>0)throw conflict("请先结束这项任务上的专注。");
                if(action.equals("task-delete"))db.update("update fm_task set deleted=true where owner=? and id=?",u,task);
                else if(b.get("done") instanceof Boolean done){
                    if(db.update("update fm_task set done=? where owner=? and id=? and not deleted",done,u,task)==0)
                        throw conflict("任务不存在。");
                }
                else throw bad("任务状态无效。");
            }
            case "map" -> {
                String map=sites.map(text(b,"map",1,12));shop.check(u,map);
                if(room!=null)rooms.owner(u,room);
                var plot=plots.selected(plots.current(room==null?u:room,room!=null,week(now)),b.get("plotId"));
                if(plot.locked())throw conflict("已经开始过专注，这块林地的地图已固定。");
                db.update("update fm_plot set map=?,confirmed=true where id=?",map,plot.id());
                if(room!=null)db.update("update fm_room set default_map=? where id=?",map,room);
            }
            case "start" -> {
                UUID key=id(b,"id"),task=id(b,"taskId"),taskOwner=room==null?u:rooms.host(room);
                var existing=find(u,key);if(existing!=null)return existing;
                if(s!=null)throw conflict("账号已有一段专注，请继续当前计时。");
                var titles=db.queryForList("select title from fm_task where owner=? and id=? and room is not distinct from ? and not deleted and not done",String.class,taskOwner,task,room);
                if(titles.isEmpty())throw conflict("请选择未完成的任务。");
                int minutes=number(b,"minutes");if(minutes<10||minutes>180||minutes%5!=0)throw bad("时长必须在 10～180 分钟内且为 5 的倍数。");
                String type=text(b,"type",1,48),species=(String)b.getOrDefault("species","meadow");shop.check(u,species);
                LocalDate w=week(now);
                if(plots.current(u,false,w).isEmpty())plots.create(u,false,w,"meadow");
                var available=plots.current(u,false,w);
                String stage=plant(minutes,"complete");
                var personal=room==null?plots.selected(available,b.get("plotId")):
                    available.stream().filter(p->!plots.available(p,species,stage).isEmpty()).findFirst()
                    .orElseThrow(()->conflict("个人林地已满，请新增林地。"));
                if(room==null && b.containsKey("map")&&!personal.map().equals(b.get("map")))throw conflict("林地地图已变更，请重新选址。");
                var pos=plots.spot(plots.available(personal,species,stage),room==null?b.get("site"):null);
                db.update("insert into fm_focus(owner,id,task_id,task_owner,room,species,title,type,map,x,z,turn,planned,started_at,resumed_at) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    u,key,task,taskOwner,room,species,titles.getFirst(),type,personal.map(),pos.x(),pos.z(),pos.turn(),minutes,now,now);
                plots.reserve(personal,pos,u,key);
                if(room!=null){
                    var shared=plots.selected(plots.current(room,true,w),b.get("plotId"));
                    if(b.containsKey("map")&&!shared.map().equals(b.get("map")))throw conflict("房间地图已变更，请重新选址。");
                    if(b.get("site")==null)throw bad("请选择房间种植位置。");
                    plots.reserve(shared,plots.spot(plots.available(shared,species,stage),b.get("site")),u,key);
                }
            }
            case "pause","resume","finish" -> {
                UUID key=id(b,"id");var row=find(u,key);
                if(row==null)throw conflict("计时不存在，请刷新后再试。");
                if(row.containsKey("endedAt"))return row;
                if(action.equals("finish")){
                    String type=text(b,"endType",1,12);
                    if(!Set.of("complete","early","abandon").contains(type))throw bad("结束方式无效。");
                    return end(u,row,type,now);
                }
                boolean run=action.equals("resume");
                if(run!=(boolean)row.get("running")){
                    if(!(b.get("resumedAt") instanceof Number version)||version.longValue()!=(long)row.get("resumedAt"))throw conflict("计时状态已更新，请重新操作。");
                    db.update("update fm_focus set running=?,elapsed=?,resumed_at=? where owner=? and id=?",run,spent(row,now),now,u,key);
                }
            }
            default -> throw bad("未知操作。");
        }
        return Map.of("ok",true);
    }
}

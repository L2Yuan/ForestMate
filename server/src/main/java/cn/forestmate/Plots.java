package cn.forestmate;

import java.time.LocalDate;
import java.util.*;
import java.io.*;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import static cn.forestmate.Inputs.*;

@Service
class Plots {
    record Spot(int slot,double x,double z,int turn){}
    record Plot(UUID id,String map,String week,int ordinal,boolean locked,boolean full,boolean confirmed,boolean crowded){}
    final JdbcTemplate db;
    final Sites sites;
    Plots(JdbcTemplate db,Sites sites){this.db=db;this.sites=sites;}
    private List<Sites.Occupied> occupied(UUID plot,String map){
        return db.query("""
            select l.x,l.z,f.plant,f.planned,coalesce(f.species,p.map) species from fm_place l
            join fm_focus f on f.owner=l.owner and f.id=l.record join fm_plot p on p.id=l.plot where l.plot=?
            """,(r,n)->{
                String plant=r.getString("plant");
                if(plant==null)plant=Personal.plant(r.getInt("planned"),"complete");
                double radius=sites.stage(map,r.getString("species"),plant).radius();
                return new Sites.Occupied(r.getDouble("x"),r.getDouble("z"),radius);
            },plot);
    }
    List<Plot> list(UUID scope,boolean shared){
        return db.query("select * from fm_plot where scope=? and shared=? order by week desc,ordinal",(r,n)->{
            UUID id=r.getObject("id",UUID.class);String map=r.getString("map");
            // Ten minutes is the shortest plan and previews the shared shrub on every map.
            String status=capacity(id,map,map,"灌木丛");
            return new Plot(id,map,r.getString("week"),r.getInt("ordinal"),r.getBoolean("locked"),status.equals("full"),r.getBoolean("confirmed")||r.getBoolean("locked"),status.equals("limited"));
        },scope,shared);
    }
    String capacity(UUID id,String map,String species,String plant){
        var used=occupied(id,map);
        var stage=sites.stage(map,species,plant);
        var free=sites.available(map,species,plant,used).toList();
        if(free.isEmpty())return "full";
        if(used.isEmpty())return "open";
        if(free.size()*10<=stage.cells().size())return "limited";
        // Adjacent free cells may only fit a single crown. Stop after finding three independent placements.
        var spaced=new ArrayList<Spot>();
        for(var p:free){
            if(spaced.stream().noneMatch(q->Math.hypot(p.x-q.x,p.z-q.z)<1.5*stage.radius()))spaced.add(p);
            if(spaced.size()==3)return "open";
        }
        return "limited";
    }
    Plot create(UUID scope,boolean shared,LocalDate week,String map){
        var now=current(scope,shared,week);

        UUID id=UUID.randomUUID();
        db.update("insert into fm_plot(id,scope,shared,week,ordinal,map) values(?,?,?,?,?,?)",id,scope,shared,week,now.size()+1,map);
        return current(scope,shared,week).getLast();
    }
    List<Plot> current(UUID scope,boolean shared,LocalDate w){return list(scope,shared).stream().filter(p->p.week.equals(w.toString())).toList();}
    Plot ensure(UUID scope,boolean shared,LocalDate w,String map){
        var all=current(scope,shared,w);return all.isEmpty()?create(scope,shared,w,map):all.getFirst();
    }
    Plot selected(List<Plot> all,Object id){
        return all.stream().filter(p->id==null||p.id.toString().equals(id)).findFirst().orElseThrow(()->conflict("请重新选择本周林地。"));
    }
    List<Spot> available(Plot plot,String species,String plant){
        return sites.available(plot.map,species,plant,occupied(plot.id,plot.map)).toList();
    }
    Spot spot(List<Spot> free,Object raw){
        if(free.isEmpty())throw conflict("当前林地已满，请切换或新增林地。");
        if(raw==null)return free.get(java.util.concurrent.ThreadLocalRandom.current().nextInt(free.size()));
        if(!(raw instanceof Map<?,?> s)||!(s.get("x") instanceof Number x)||!(s.get("z") instanceof Number z))throw bad("请选择种植位置。");
        return free.stream().filter(p->Math.abs(p.x-x.doubleValue())<0.0001&&Math.abs(p.z-z.doubleValue())<0.0001)
            .findFirst().orElseThrow(()->conflict("该位置已被占用或不适合种植，请重新选择。"));
    }
    void reserve(Plot p,Spot s,UUID u,UUID record){
        db.update("insert into fm_place values(?,?,?,?,?,?,?)",p.id,s.slot,u,record,s.x,s.z,s.turn);
        db.update("update fm_plot set locked=true where id=?",p.id);
    }
    List<Map<String,Object>> trees(UUID scope,boolean shared){
        return db.queryForList("""
            select p.id as "plotId",f.id,f.task_id as "taskId", f.owner as "userId",a.nickname,f.title,f.type,f.room as "roomId",p.map,p.week::text week,f.species,
              l.x,l.z,l.turn,f.started_at as "startedAt",f.ended_at as "endedAt",f.end_type as "endType",
              coalesce(f.minutes,f.planned) minutes,f.points,f.plant
            from fm_plot p join fm_place l on p.id=l.plot join fm_focus f on f.id=l.record and f.owner=l.owner
            join fm_account a on a.id=f.owner where p.scope=? and p.shared=? order by f.started_at
            """,scope,shared).stream().map(row->{row.put("site",Map.of("x",row.remove("x"),"z",row.remove("z"),"turn",row.remove("turn")));return row;}).toList();
    }
}

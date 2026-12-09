package cn.forestmate;

import java.security.SecureRandom;
import java.util.*;
import java.time.LocalDate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import static cn.forestmate.Inputs.*;

@Service
class JoinLimit {
    final JdbcTemplate db;
    JoinLimit(JdbcTemplate db){this.db=db;}
    @Transactional(propagation=Propagation.REQUIRES_NEW) public void count(UUID u){
        db.update("delete from fm_join_attempt where attempted<now()-interval '1 minute'");
        if(db.queryForObject("select count(*) from fm_join_attempt where owner=?",Integer.class,u)>=10)
            throw conflict("加入尝试过多，请一分钟后重试。");
        db.update("insert into fm_join_attempt(owner) values(?)",u);
    }
}
@Service
class Rooms {
    final JdbcTemplate db;final MapShop shop;final Plots plots;final JoinLimit limit;
    final SecureRandom random=new SecureRandom();
    Rooms(JdbcTemplate db,MapShop shop,Plots plots,JoinLimit limit){this.db=db;this.shop=shop;this.plots=plots;this.limit=limit;}
    List<UUID> memberships(UUID u){
        return db.queryForList("select room from fm_member where member=? and active and room in (select id from fm_room where not archived) order by room",UUID.class,u);
    }
    UUID require(UUID u,Map<String,Object>b){
        UUID room=id(b,"roomId");if(!memberships(u).contains(room))throw conflict("你已不在这个活动房间。");return room;
    }
    UUID host(UUID r){return db.queryForObject("select host from fm_room where id=?",UUID.class,r);}
    void owner(UUID u,UUID r){if(!host(r).equals(u))throw conflict("只有房主可以操作。");}
    String defaultMap(UUID r){return db.queryForObject("select default_map from fm_room where id=?",String.class,r);}
    UUID create(UUID u,Map<String,Object>b,LocalDate w){

        String map=text(b,"map",1,12),name=text(b,"name",1,40);shop.check(u,map);
        UUID r=UUID.randomUUID();
        while(true){
            String code=String.format(Locale.ROOT,"%06d",random.nextInt(1000000));
            if(db.update("insert into fm_room(id,host,code,name,default_map) values(?,?,?,?,?) on conflict(code) do nothing",r,u,code,name,map)>0)break;
        }
        db.update("insert into fm_member(room,member,active) values(?,?,true)",r,u);plots.ensure(r,true,w,map);return r;
    }
    UUID join(UUID u,Map<String,Object>b){
        limit.count(u);String code=text(b,"code",6,6);if(!code.matches("[0-9]{6}"))throw bad("房间码为六位数字。");
        UUID r=db.queryForList("select id from fm_room where code=? and not archived",UUID.class,code).stream().findFirst().orElseThrow(()->bad("房间码无效或房间已解散。"));
        if(memberships(u).contains(r))return r;
        if(db.queryForObject("select count(*) from fm_member where room=? and active",Integer.class,r)>=5)throw conflict("房间已满（5 人）。");
        db.update("insert into fm_member(room,member,active) values(?,?,true) on conflict(room,member) do update set active=true",r,u);return r;
    }
    // Called within the same transaction and advisory lock as starting a timer.
    void dissolve(UUID u,UUID r){
        owner(u,r);
        if(db.queryForObject("select exists(select 1 from fm_focus where room=? and ended_at is null)",Boolean.class,r))
            throw conflict("本房间还有未结束专注。\n请等全部结束后再操作。");
        // Keep personal placements, title snapshots, rewards and grouping keys intact.
        db.update("update fm_focus set room=null,task_owner=null,detached=true where room=?",r);
        db.update("delete from fm_place where plot in (select id from fm_plot where shared and scope=?)",r);
        db.update("delete from fm_plot where shared and scope=?",r);
        db.update("delete from fm_task where room=?",r);
        db.update("delete from fm_member where room=?",r);
        db.update("delete from fm_room where id=? and not archived",r);
    }
    Map<String,Object> view(UUID r,boolean archived){
        var data=db.queryForMap("select id,host,name,code,default_map as map,archived from fm_room where id=?",r);
        data.put("tasks",db.queryForList("select id,title,note,coalesce(due::text,'') due,done,room as \"roomId\" from fm_task where room=? and not deleted order by sort_index nulls last,created_at,id",r));
        data.put("plots",plots.list(r,true));data.put("trees",plots.trees(r,true));
        data.put("members",db.queryForList("""
          select a.id,a.nickname,m.active,m.archive_access as "archiveAccess",
          (not ? and m.active and a.seen_at>now()-interval '15 seconds') as online,
          case when ? or not m.active or f.id is null then '休息中'
               when f.room=? then case when f.running then '专注中 · ' else '已暂停 · ' end || f.type
               when f.room is not null then '休息中' when f.running then '个人专注中' else '个人专注已暂停' end as status
          from fm_member m join fm_account a on a.id=m.member left join fm_focus f on f.owner=m.member and f.ended_at is null
          where m.room=? order by a.nickname,a.id
          """,archived,archived,r,r));
        return data;
    }
}

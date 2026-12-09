package cn.forestmate;

import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import static cn.forestmate.Inputs.*;

@Service
class MapShop {
    final JdbcTemplate db;
    MapShop(JdbcTemplate db){this.db=db;}
    long minutes(UUID u){return db.queryForObject("select coalesce(sum(minutes),0) from fm_focus where owner=? and minutes>=5 and end_type<>'abandon'",Long.class,u);}
    long balance(UUID u){return db.queryForObject("select (select coalesce(sum(points),0) from fm_focus where owner=?)-(select coalesce(sum(cost),0) from fm_resource where owner=?)",Long.class,u,u);}
    Set<String> owned(UUID u){
        var list=new LinkedHashSet<String>();list.add("meadow");
        list.addAll(db.queryForList("select map from fm_resource where owner=? order by map",String.class,u));
        return list;
    }

    private void grant(UUID u,String map,int cost){db.update("insert into fm_resource values(?,?,?) on conflict do nothing",u,map,cost);}
    void check(UUID u,String map){if(!owned(u).contains(map))throw conflict("尚未解锁这张地图及其树种。");}
    void buy(UUID u,String map){
        if(owned(u).contains(map))return;
        if(map.equals("garden")){
            if(minutes(u)<3000)throw conflict("累计有效专注满 3000 分钟后可解锁。");
            grant(u,map,0);
            return;
        }
        if(!Set.of("winter","violet").contains(map))throw bad("溪谷林苑需累计专注 50 小时后解锁。");
        if(balance(u)<500)throw conflict("金币不足，需要 500 金币。");
        grant(u,map,500);
    }
    Map<String,Object> view(UUID u){return Map.of("owned",owned(u),"balance",balance(u),"minutes",minutes(u));}
}

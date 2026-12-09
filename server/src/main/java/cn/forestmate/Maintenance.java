package cn.forestmate;

import java.util.*;
import org.slf4j.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
class Maintenance {
    final JdbcTemplate db; final Personal personal;
    final Logger log=LoggerFactory.getLogger(Maintenance.class);
    Maintenance(JdbcTemplate db,Personal personal){this.db=db;this.personal=personal;}
    @Scheduled(fixedDelay=1000)
    void settleDue(){
        var users=db.queryForList("select owner from fm_focus where ended_at is null and resumed_at + case when running then planned::bigint*60000-elapsed else 3600000 end <= ? order by resumed_at limit 100",UUID.class,System.currentTimeMillis());
        for(UUID u:users)try{personal.settleDue(u);}catch(RuntimeException e){log.error("到时结算将在下一轮重试",e);}
    }
    @Scheduled(fixedDelay=3600000)
    void expire(){
        db.update("delete from fm_login where expires_at<=now()");
        db.update("delete from fm_login_failure where failed_at<now()-interval '5 minutes'");
        db.update("delete from fm_focus where minutes<5 and ended_at<?",System.currentTimeMillis()-86400000L);
    }
}

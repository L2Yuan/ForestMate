package cn.forestmate;

import org.apache.ibatis.annotations.*;
import java.util.*;

@Mapper
interface HistoryMapper {
    @Select("select id,title,note,coalesce(due::text,'') due,done,deleted from fm_task where owner=#{owner} and room is null and not deleted order by sort_index nulls last,created_at,id")
    List<Map<String,Object>> tasks(@Param("owner") UUID owner);

    @Select("select week::text week,map from fm_week where owner=#{owner} order by week desc")
    List<Map<String,Object>> weeks(@Param("owner") UUID owner);
}

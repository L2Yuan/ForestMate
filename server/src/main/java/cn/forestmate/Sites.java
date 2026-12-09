package cn.forestmate;

import java.io.*;
import java.util.*;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;
import static cn.forestmate.Inputs.*;

@Component
class Sites {
    record Stage(double radius, List<Integer> cells) {}
    record Site(double x,double z,int turn) {}
    final Map<String,Map<String,Map<String,Stage>>> catalog;
    Sites(ObjectMapper json) throws IOException {
        try(var in=Sites.class.getResourceAsStream("/plant-sites.json")){
            catalog=json.readValue(in,new TypeReference<>(){});
        }
    }
    String map(String name){
        if(!catalog.containsKey(name))throw bad("未知地图。");
        return name;
    }
    record Occupied(double x,double z,double radius){}
    Stage stage(String map,String species,String plant){
        return catalog.get(map).get(species).get(plant);
    }
    java.util.stream.Stream<Plots.Spot> available(String map,String species,String plant,List<Occupied> occupied){
        Stage stage=stage(map,species,plant);
        return stage.cells.stream().map(cell -> new Plots.Spot(10000+cell,(cell/51-25)*0.4,(cell%51-25)*0.4,0))
            .filter(p -> occupied.stream().noneMatch(q -> Math.hypot(p.x()-q.x,p.z()-q.z)<0.75*(stage.radius+q.radius)));
    }
}

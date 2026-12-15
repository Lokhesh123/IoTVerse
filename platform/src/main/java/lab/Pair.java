package lab;

import java.security.Principal;
import java.util.*;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.web.bind.annotation.*;
import static lab.School.*;

@RestController
@RequestMapping("/api/school/pair")
public class Pair {
  private static class Room {
    long owner,seen;
    JsonNode state;
    Map<String,Integer> controls=new HashMap<>();
    Room(long owner){this.owner=owner; seen=System.currentTimeMillis();}
  }
  private final Map<UUID,Room> rooms=new HashMap<>();
  private void expire(){
    rooms.values().removeIf(r->System.currentTimeMillis()-r.seen>20000);
  }
  private Room get(UUID id){
    expire();
    Room r=rooms.get(id);
    allow(r!=null);
    return r;
  }
  @PostMapping public synchronized Object start(Principal p){
    expire();
    rooms.values().removeIf(r->r.owner==uid(p));
    check(rooms.size()<100);
    UUID id=UUID.randomUUID();
    rooms.put(id,new Room(uid(p)));
    return Map.of("id",id);
  }
  @PostMapping("/{id}/sync") public synchronized Object sync(@PathVariable UUID id,Principal p,@RequestBody JsonNode data){
    Room r=get(id);allow(r.owner==uid(p));
    check(data.toString().length()<32000);
    r.state=data;r.seen=System.currentTimeMillis();
    var changes=r.controls;
    r.controls=new HashMap<>();
    return changes;
  }
  @PostMapping("/{id}/end") public synchronized void end(@PathVariable UUID id,Principal p){
    allow(get(id).owner==uid(p));rooms.remove(id);
  }
  @GetMapping("/{id}") public synchronized Object read(@PathVariable UUID id){
    Room r=get(id);return r.state==null?Map.of():r.state;
  }
  @PostMapping("/{id}/input") public synchronized void input(@PathVariable UUID id,@RequestBody JsonNode data){
    Room r=get(id);
    String part=text(data,"part",120);
    int value=data.path("value").asInt(-1);
    check(value>=0&&value<=100&&r.state!=null);
    for(JsonNode node:r.state.path("inputs")){
      if(part.equals(node.path("id").asText())){r.controls.put(part,value);return;}
    }
    check(false);
  }
}

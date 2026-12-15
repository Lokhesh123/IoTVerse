package lab;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.security.Principal;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import static lab.School.*;

// The cloud console behind the Cloud page. A device owns one dashboard document
// (datastreams, widgets, automations). Every write to a datastream is stored,
// then the device's automations are evaluated on the edge: a rule fires when its
// condition becomes true, not on every sample while it stays true. Rules that
// set another datastream are returned to the caller so the browser can forward
// them to the board over MQTT, and they may chain up to three levels deep.
@RestController
@RequestMapping("/api/school/cloud")
public class Console {
  private final JdbcTemplate db;
  private final ObjectMapper json;
  Console(JdbcTemplate db,ObjectMapper json){this.db=db;this.json=json;}

  static final String PIN="[A-Za-z0-9_-]{1,16}";
  static final Set<String> OPS=Set.of(">","<",">=","<=","==","!=");

  void owns(long u,long id){
    allow(db.queryForObject("select count(*) from virtual_devices where id=? and owner=?",Integer.class,id,u)==1);
  }

  @GetMapping("/{id}") Object state(Principal p,@PathVariable long id){
    owns(uid(p),id);
    var out=new LinkedHashMap<String,Object>();
    out.put("dashboard",db.queryForObject("select cast(dashboard as char) from virtual_devices where id=?",String.class,id));
    out.put("latest",db.queryForList("select pin,value,source,timestampdiff(second,created_at,now(3)) as age from datastream_values where id in (select max(id) from datastream_values where device=? group by pin)",id));
    out.put("seen",db.queryForObject("select timestampdiff(second,max(created_at),now(3)) from datastream_values where device=? and source='d'",Long.class,id));
    out.put("events",db.queryForList("select id,title,level,created_at from device_events where device=? order by id desc limit 40",id));
    return out;
  }

  @PostMapping("/{id}") @Transactional void save(Principal p,@PathVariable long id,@RequestBody JsonNode j){
    owns(uid(p),id);
    JsonNode d=j.path("dashboard");
    check(d.isObject());
    check(d.path("datastreams").isArray()&&d.path("datastreams").size()<=32);
    check(d.path("widgets").isArray()&&d.path("widgets").size()<=48);
    check(d.path("automations").isArray()&&d.path("automations").size()<=24);
    for(JsonNode s:d.path("datastreams"))check(s.path("pin").asText("").matches(PIN));
    for(JsonNode r:d.path("automations"))check(OPS.contains(r.path("op").asText()));
    String text=d.toString();
    check(text.length()<=65536);
    db.update("update virtual_devices set dashboard=? where id=?",text,id);
  }

  @PostMapping("/{id}/write") @Transactional Object write(Principal p,@PathVariable long id,@RequestBody JsonNode j){
    owns(uid(p),id);
    return write(id,j,j.path("device").asBoolean()?"d":"u");
  }

  @GetMapping("/{id}/history") Object history(Principal p,@PathVariable long id,@RequestParam String pin,@RequestParam(defaultValue="300") int limit){
    owns(uid(p),id);
    check(pin.matches(PIN));
    return db.queryForList("select value,created_at from datastream_values where device=? and pin=? order by id desc limit ?",id,pin,Math.max(1,Math.min(limit,1000)));
  }

  @PostMapping("/{id}/remove") void remove(Principal p,@PathVariable long id){
    owns(uid(p),id);
    db.update("delete from virtual_devices where id=?",id);
  }

  @PostMapping("/{id}/clear") void clear(Principal p,@PathVariable long id){
    owns(uid(p),id);
    db.update("delete from device_events where device=?",id);
  }

  // Shared with the device-key route in Workspace.
  Map<String,Object> write(long id,JsonNode j,String source){
    String pin=j.path("pin").asText(""),value=j.path("value").asText("").strip();
    check(pin.matches(PIN)&&!value.isEmpty()&&value.length()<=64);
    var actions=new ArrayList<Map<String,String>>();
    var events=new ArrayList<String>();
    apply(id,pin,value,source,dashboard(id),actions,events,0);
    return Map.of("actions",actions,"events",events);
  }

  private JsonNode dashboard(long id){
    String s=db.queryForObject("select cast(dashboard as char) from virtual_devices where id=?",String.class,id);
    try{return s==null?null:json.readTree(s);}catch(Exception e){return null;}
  }

  private void apply(long id,String pin,String value,String source,JsonNode d,List<Map<String,String>> actions,List<String> events,int depth){
    List<String> prior=db.queryForList("select value from datastream_values where device=? and pin=? order by id desc limit 1",String.class,id,pin);
    String before=prior.isEmpty()?null:prior.get(0);
    db.update("insert into datastream_values(device,pin,value,source) values(?,?,?,?)",id,pin,value,source);
    long row=db.queryForObject("select last_insert_id()",Long.class);
    if(row%50==0)
      db.update("delete from datastream_values where device=? and pin=? and id<=(select id from (select id from datastream_values where device=? and pin=? order by id desc limit 1 offset 2000) t)",id,pin,id,pin);
    if(d==null)return;
    for(JsonNode r:d.path("automations")){
      if(!r.path("enabled").asBoolean(true)||!pin.equals(r.path("pin").asText()))continue;
      boolean now=match(r,value),was=before!=null&&match(r,before);
      if(!now||was)continue;
      String name=r.path("name").asText("Rule");
      String target=r.path("target").asText(""),set=r.path("set").asText(""),note=r.path("notify").asText("").strip();
      if(target.matches(PIN)&&!set.isEmpty()&&set.length()<=64&&depth<3){
        event(id,clip(name+": "+pin+" "+r.path("op").asText()+" "+r.path("value").asText()+" → "+target+" = "+set),"auto");
        actions.add(Map.of("pin",target,"value",set));
        apply(id,target,set,"a",d,actions,events,depth+1);
      }
      if(!note.isEmpty()){
        String text=clip(note.replace("{value}",value));
        event(id,text,"alert");
        events.add(text);
      }
    }
  }

  private void event(long id,String title,String level){
    db.update("insert into device_events(device,title,level) values(?,?,?)",id,title,level);
  }
  private static String clip(String s){return s.length()>160?s.substring(0,160):s;}

  static boolean match(JsonNode r,String value){
    String op=r.path("op").asText(),want=r.path("value").asText();
    try{
      double a=Double.parseDouble(value),b=Double.parseDouble(want);
      return switch(op){
        case ">"->a>b; case "<"->a<b; case ">="->a>=b; case "<="->a<=b;
        case "=="->a==b; case "!="->a!=b; default->false;
      };
    }catch(NumberFormatException e){
      return switch(op){case "=="->value.equals(want); case "!="->!value.equals(want); default->false;};
    }
  }
}

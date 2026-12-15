package lab;

import com.fasterxml.jackson.databind.JsonNode;
import java.security.Principal;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import static lab.School.*;

@RestController
@RequestMapping("/api/school")
public class Workspace {
  private final School school;
  private final JdbcTemplate db;
  private final Console console;
  Workspace(School school,JdbcTemplate db,Console console){this.school=school;this.db=db;this.console=console;}

  @PostMapping("/projects") @Transactional
  Object save(Principal p,@RequestBody JsonNode j){
    long u=uid(p),id=j.path("id").asLong();
    String title=text(j.path("circuit"),"name",120);
    if(id==0){
      db.update("insert into projects(owner,title) values(?,?)",u,title);
      id=db.queryForObject("select last_insert_id()",Long.class);
    }else{
      allow(db.queryForObject("select owner=? or (shared and collaborative) from projects where id=? for update",Boolean.class,u,id));
      if(db.queryForObject("select max(id) from project_versions where project=?",Long.class,id)!=j.path("revision").asLong())
        throw new ResponseStatusException(HttpStatus.CONFLICT);
      db.update("update projects set title=? where id=?",title,id);
    }
    db.update("insert into project_versions(project,circuit,author) values(?,?,?)",id,school.circuit(j),u);
    return Map.of("id",id);
  }
  @PostMapping("/share") void share(Principal p,@RequestBody JsonNode j){
    int mode=j.path("mode").asInt();check(mode>=0&&mode<=2);
    allow(db.update("update projects set shared=?,collaborative=? where id=? and owner=?",mode>0,mode==2,j.path("id").asLong(),uid(p))==1);
  }
  @GetMapping("/projects/{id}") Object versions(Principal p,@PathVariable long id){
    return db.queryForList("select v.id,v.created_at,u.display_name,cast(v.circuit as char) as snapshot from projects pr join project_versions v on v.project=pr.id join users u on v.author=u.id where pr.id=? and (pr.owner=? or (pr.shared and v.id=(select max(id) from project_versions where project=pr.id))) order by v.id desc limit 20",id,uid(p));
  }

  @PostMapping("/devices") Object device(Principal p,@RequestBody JsonNode j){
    String key=UUID.randomUUID().toString()+UUID.randomUUID();
    db.update("insert into virtual_devices(owner,title,token_hash,widgets) values(?,?,sha2(?,256),json_array('Temperature','Chart','Fan','Alerts'))",uid(p),text(j,"title",60),key);
    return Map.of("key",key);
  }
  @PostMapping("/settings") void settings(Principal p,@RequestBody JsonNode j){
    var widgets=j.path("widgets");check(widgets.isArray()&&widgets.size()<=4);
    allow(db.update("update virtual_devices set threshold=?,automation=?,manual_fan=?,widgets=? where id=? and owner=?",j.path("threshold").asDouble(35),j.path("automation").asBoolean(),j.path("manual").asBoolean(),widgets.toString(),j.path("id").asLong(),uid(p))==1);
  }
  @PostMapping("/send") Object ingest(@RequestHeader("X-Device-Key") String key,@RequestBody JsonNode j){
    List<Long> ids=db.queryForList("select id from virtual_devices where token_hash=sha2(?,256) and owner in (select id from users where suspended=0)",Long.class,key);
    if(ids.isEmpty())throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
    // {pin,value} writes a datastream and runs automations; {value} is the
    // original temperature rule and stays for older sketches and lessons.
    return j.has("pin")?console.write(ids.get(0),j,"d"):sample(ids.get(0),j);
  }
  @PostMapping("/readings/{id}") Object record(Principal p,@PathVariable long id,@RequestBody JsonNode j){
    owns(uid(p),id);return sample(id,j);
  }
  private Object sample(long id,JsonNode j){
    double v=j.path("value").asDouble(Double.NaN);check(Double.isFinite(v)&&Math.abs(v)<1000);
    db.update("insert into sensor_data(device,reading,alarm,fan) select id,?,?>threshold,if(automation,?>threshold,manual_fan) from virtual_devices where id=?",v,v,v,id);
    return db.queryForMap("select reading,alarm,fan from sensor_data where device=? order by id desc limit 1",id);
  }
  void owns(long u,long id){
    allow(db.queryForObject("select count(*) from virtual_devices where id=? and owner=?",Integer.class,id,u)==1);
  }
  @GetMapping("/readings/{id}") Object series(Principal p,@PathVariable long id){
    owns(uid(p),id);
    return db.queryForList("select id,reading,fan,alarm,created_at,timestampdiff(second,created_at,now()) as age from sensor_data where device=? order by id desc limit 500",id);
  }
}

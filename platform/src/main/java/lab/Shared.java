package lab;

import static lab.School.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.InputStream;
import java.net.http.HttpRequest;
import java.security.Principal;
import java.util.*;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

// Any signed-in user may share an Arduino library with the classroom. Shared
// libraries are public: everyone can #include them and read their code. The
// upload must state that the user accepted this, each user may share a few,
// only the owner or an administrator may remove one, and every share is
// written to the administrators' activity log.
@RestController
@RequestMapping("/api/school/libraries")
public class Shared {
  static final int LIMIT=5;
  private final School school;
  private final JdbcTemplate db;
  private final ObjectMapper json=new ObjectMapper();
  Shared(School school,JdbcTemplate db){this.school=school;this.db=db;}

  @GetMapping Object list(Principal p){
    long me=uid(p);
    return Map.of("limit",LIMIT,"libraries",db.queryForList("""
      select s.name,s.size_kb,s.created_at,u.display_name owner,s.owner=? mine
      from shared_libraries s join users u on u.id=s.owner order by s.created_at desc""",me));
  }

  @PostMapping(value="/upload",consumes="application/octet-stream")
  ResponseEntity<String> upload(Principal p,@RequestParam String agree,InputStream body)throws Exception{
    long me=uid(p);
    // The notice in the upload dialog: the library becomes public for study.
    check("public".equals(agree));
    if(!school.admin(me)&&db.queryForObject("select count(*) from shared_libraries where owner=?",Integer.class,me)>=LIMIT)
      return ResponseEntity.status(409).body("{\"message\":\"You can share up to "+LIMIT+" libraries. Remove one first.\"}");
    byte[] zip=body.readNBytes((8<<20)+1);
    check(zip.length<=8<<20);
    var r=Admin.forward("/share",HttpRequest.BodyPublishers.ofByteArray(zip),"application/octet-stream",90);
    if(r.getStatusCode().is2xxSuccessful()){
      JsonNode out=json.readTree(r.getBody());
      db.update("insert into shared_libraries(name,folder,owner,size_kb) values(?,?,?,?)",out.path("name").asText(),out.path("folder").asText(),me,(zip.length+1023)/1024);
      db.update("insert into admin_events(actor,action_name,detail) values(?,?,?)",me,"Shared library",out.path("name").asText()+" · "+(zip.length+1023)/1024+" KiB");
    }
    return r;
  }

  @PostMapping("/remove") ResponseEntity<String> remove(Principal p,@RequestBody JsonNode j)throws Exception{
    long me=uid(p);
    String name=j.path("name").asText("");
    var owner=db.queryForList("select owner from shared_libraries where name=?",Long.class,name);
    check(owner.size()==1);
    allow(owner.get(0)==me||school.admin(me));
    var r=Admin.forward("/remove",HttpRequest.BodyPublishers.ofString(json.createObjectNode().put("name",name).toString()),"application/json",60);
    if(r.getStatusCode().is2xxSuccessful()){
      db.update("delete from shared_libraries where name=?",name);
      db.update("insert into admin_events(actor,action_name,detail) values(?,?,?)",me,"Removed shared library",name);
    }
    return r;
  }
}

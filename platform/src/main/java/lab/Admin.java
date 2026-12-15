package lab;

import static lab.School.*;
import com.fasterxml.jackson.databind.JsonNode;
import java.security.Principal;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.ResponseEntity;
import org.springframework.http.MediaType;
import java.net.URI;
import java.net.http.*;
import java.io.InputStream;

@RestController
@RequestMapping("/api/school/admin")
public class Admin {
  private final School school;
  private final JdbcTemplate db;
  Admin(School school, JdbcTemplate db) { this.school=school; this.db=db; }

  private long authorize(Principal p) {
    long actor=uid(p);
    allow(school.admin(actor));
    return actor;
  }
  private static boolean flag(JsonNode data,String key) {
    check(data.path(key).isBoolean());
    return data.path(key).asBoolean();
  }
  private static String optional(JsonNode data,String key,int max) {
    String value=data.path(key).asText("").strip();
    check(value.length()<=max);
    return value;
  }
  private void event(long actor,String action,String detail) {
    db.update("insert into admin_events(actor,action_name,detail) values(?,?,?)",actor,action,detail);
  }
  @GetMapping("/reports/{report}")
  Object report(Principal p, @PathVariable String report,
                @RequestParam(defaultValue="") String search,
                @RequestParam(defaultValue="0") int page) {
    authorize(p);
    check(search.length()<=120 && page>=0 && page<=1000000);
    // All query fragments are fixed here. Only the search text and offset are parameters.
    String query = switch(report) {
      case "progress" -> """
        select u.id, u.display_name learner, u.email, count(s.lesson) completed,
          (select count(*) from certificates t where t.student=u.id) certificates,
          max(s.completed_at) last_completion
        from users u left join student_progress s on s.student=u.id
        where u.authority='STUDENT'
        group by u.id
        """;
      case "quizzes" -> """
        select l.id,c.title course,l.title lesson,count(distinct q.student) learners,
          count(q.id) attempts, count(case when q.passed=1 then 1 end) passed,
          round(100*avg(q.passed),1) pass_percent
        from lessons l join courses c on c.id=l.course left join quiz_attempts q on q.lesson=l.id
        group by l.id,c.title
        """;
      case "certificates" -> """
        select u.id learner_id,u.display_name learner,u.email,c.title course,t.issued,t.course course_id
        from certificates t join users u on u.id=t.student join courses c on c.id=t.course
        """;
      case "devices" -> """
        select d.id,d.title device,u.display_name owner_name,u.email,d.threshold,
          if(d.automation,'Enabled','Disabled') automation,
          (select s.created_at from sensor_data s where s.device=d.id order by s.id desc limit 1) last_sample
        from virtual_devices d join users u on u.id=d.owner
        """;
      case "audit" -> """
        select e.id,u.display_name actor,u.email,e.action_name,e.detail,e.happened
        from admin_events e join users u on u.id=e.actor
        """;
      default -> throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST);
    };
    String fields = switch(report) {
      case "progress" -> "learner,email";
      case "quizzes" -> "course,lesson";
      case "certificates" -> "learner,email,course";
      case "devices" -> "device,owner_name,email";
      default -> "actor,email,action_name,detail";
    };
    String order = switch(report) {
      case "progress" -> "last_completion desc,id";
      case "quizzes" -> "attempts desc,id";
      case "certificates" -> "issued desc,learner_id,course_id";
      default -> "id desc";
    };
    String sql = "select * from (" + query +
      ") r where locate(lower(?),lower(concat_ws(' ', " + fields + ")))>0 order by " +
      order + " limit 51 offset ?";
    var rows = db.queryForList(sql,search.strip(),page*50);
    return Map.of("rows",rows.subList(0,Math.min(50,rows.size())),"more",rows.size()>50);
  }

  @GetMapping Object dashboard(Principal p) {
    authorize(p);
    return Map.of(
      "courses",db.queryForList("""
        select c.id,c.title,c.teacher,c.archived,
        (select count(*) from lessons l where l.course=c.id) lessons,
        (select count(distinct s.student) from student_progress s join lessons l on l.id=s.lesson where l.course=c.id) learners,
        (select count(*) from certificates where course=c.id) certificates
        from courses c order by c.id desc"""),
      "assignments",db.queryForList("""
        select a.id,a.course,a.instructions,a.archived,count(s.id) submitted,count(s.score) graded,round(avg(s.score),1) average
        from assignments a left join assignment_submissions s on s.assignment=a.id group by a.id order by a.id desc"""),
      "templates",db.queryForList("select id,title,published,updated_at from lab_templates order by id desc"),
      "metrics",db.queryForMap("""
        select (select count(*) from projects) projects,(select count(*) from virtual_devices) devices,
        (select count(*) from certificates) certificates,(select count(*) from student_progress) completions,
        (select count(*) from quiz_attempts) attempts,(select count(*) from quiz_attempts where passed=1) passed,
        (select count(*) from users where created_at>=now()-interval 7 day) signups,
        (select count(*) from assignment_submissions s join assignments a on a.id=s.assignment join courses c on c.id=a.course where s.score is null and a.archived=0 and c.archived=0) pending"""),
      "events",db.queryForList("select u.display_name,e.action_name,e.detail,e.happened from admin_events e join users u on e.actor=u.id order by e.id desc limit 30")
    );
  }
  @PostMapping("/user") @Transactional
  void user(Principal p,@RequestBody JsonNode j) {
    long actor=authorize(p), id=j.path("id").asLong();
    school.lockAdmin(actor,id);
    String role=text(j,"role",15);
    check(Set.of("ADMIN","INSTRUCTOR","STUDENT").contains(role));
    boolean suspended=flag(j,"suspended");
    String name=text(j,"name",60);
    if(id==0){
      db.update("insert into users(display_name,email,password_hash,authority,suspended) values(?,?,?,?,?)",name,email(j),school.passwordHash(j),role,suspended);
      event(actor,"Created account",name+" · "+role);
      return;
    }
    db.queryForObject("select id from users where id=? for update",Long.class,id);
    db.update("update users set display_name=?,authority=?,session_version=session_version+if(suspended<>?,1,0),suspended=? where id=?",name,role,suspended,suspended,id);
    event(actor,"Updated account",name+" · "+role+(suspended?" · suspended":" · active"));
  }
  @PostMapping("/course") @Transactional
  void course(Principal p,@RequestBody JsonNode j) {
    long actor=authorize(p),id=j.path("id").asLong();
    String title=text(j,"title",120);
    Long teacher=j.path("teacher").asLong()>0?j.path("teacher").asLong():null;
    if(teacher!=null)check(db.queryForObject("select count(*) from users where id=? and authority in ('ADMIN','INSTRUCTOR') and suspended=0",Integer.class,teacher)==1);
    boolean archived=flag(j,"archived");
    if(id==0)db.update("insert into courses(title,teacher,archived) values(?,?,?)",title,teacher,archived);
    else check(db.update("update courses set title=?,teacher=?,archived=? where id=?",title,teacher,archived,id)==1);
    event(actor,archived?"Archived course":id==0?"Created course":"Updated course",title);
  }
  @PostMapping("/assignment") @Transactional
  void assignment(Principal p,@RequestBody JsonNode j) {
    long actor=authorize(p),id=j.path("id").asLong(),course=j.path("course").asLong();
    String instructions=text(j,"instructions",4000);
    boolean archived=flag(j,"archived");
    if(id==0) {
      school.teach(actor,course);
      db.update("insert into assignments(course,instructions,archived) values(?,?,?)",course,instructions,archived);
    } else check(db.update("update assignments set instructions=?,archived=? where id=? and course=?",instructions,archived,id,course)==1);
    event(actor,archived?"Archived assignment":id==0?"Created assignment":"Updated assignment",instructions.substring(0,Math.min(120,instructions.length())));
  }
  @PostMapping("/component") @Transactional
  void component(Principal p,@RequestBody JsonNode j) {
    long actor=authorize(p);
    String kind=text(j,"kind",120);
    check(kind.matches("[A-Za-z0-9_-]+"));
    String label=optional(j,"label",100),description=optional(j,"description",1000);
    boolean hidden=flag(j,"hidden");
    if(label.isEmpty()&&description.isEmpty()&&!hidden)db.update("delete from part_config where kind=?",kind);
    else db.update("insert into part_config values(?,?,?,?) on duplicate key update label=values(label),description=values(description),hidden=values(hidden)",kind,label,description,hidden);
    event(actor,hidden?"Hid component":"Updated component",kind);
  }
  @PostMapping("/template") @Transactional
  void template(Principal p,@RequestBody JsonNode j) {
    long actor=authorize(p),id=j.path("id").asLong();
    String title=text(j,"title",120);
    boolean published=flag(j,"published");
    if(id==0)db.update("insert into lab_templates(title,circuit,published) values(?,?,?)",title,school.circuit(j),published);
    else if(j.has("circuit"))check(db.update("update lab_templates set title=?,published=?,circuit=? where id=?",title,published,school.circuit(j),id)==1);
    else check(db.update("update lab_templates set title=?,published=? where id=?",title,published,id)==1);
    event(actor,published?"Published template":"Saved draft template",title);
  }
  @PostMapping("/settings") @Transactional
  void settings(Principal p,@RequestBody JsonNode j) {
    long actor=authorize(p);
    String name=text(j,"school_name",80);
    db.update("update school_settings set school_name=?,announcement=?,registration=?,submissions=? where id=1",name,optional(j,"announcement",500),flag(j,"registration"),flag(j,"submissions"));
    event(actor,"Updated settings",name);
  }

  // ---- libraries: forwarded to the compiler API, which owns Docker ----
  private static final HttpClient http=HttpClient.newHttpClient();
  static ResponseEntity<String> forward(String path,HttpRequest.BodyPublisher body,String type,int seconds)throws Exception{
    var req=HttpRequest.newBuilder(URI.create("http://api:8080/internal/libraries"+path))
      .timeout(java.time.Duration.ofSeconds(seconds))
      .header("X-Internal-Key",System.getenv().getOrDefault("INTERNAL_KEY",""));
    if(body!=null)req.header("Content-Type",type).POST(body);
    var r=http.send(req.build(),HttpResponse.BodyHandlers.ofString());
    return ResponseEntity.status(r.statusCode()).contentType(MediaType.APPLICATION_JSON).body(r.body());
  }
  @GetMapping("/libraries") ResponseEntity<String> libraries(Principal p)throws Exception{
    authorize(p);
    return forward("",null,null,60);
  }
  @PostMapping("/libraries/search") ResponseEntity<String> search(Principal p,@RequestBody JsonNode j)throws Exception{
    authorize(p);
    return forward("/search",HttpRequest.BodyPublishers.ofString(j.toString()),"application/json",120);
  }
  @PostMapping("/libraries/install") ResponseEntity<String> install(Principal p,@RequestBody JsonNode j)throws Exception{
    long actor=authorize(p);
    var r=forward("/install",HttpRequest.BodyPublishers.ofString(j.toString()),"application/json",170);
    if(r.getStatusCode().is2xxSuccessful())event(actor,"Installed library",(j.path("name").asText()+" "+j.path("version").asText()).strip());
    return r;
  }
  @PostMapping(value="/libraries/upload",consumes="application/octet-stream") ResponseEntity<String> upload(Principal p,InputStream body)throws Exception{
    long actor=authorize(p);
    byte[] zip=body.readNBytes((8<<20)+1);
    check(zip.length<=8<<20);
    var r=forward("/upload",HttpRequest.BodyPublishers.ofByteArray(zip),"application/octet-stream",90);
    if(r.getStatusCode().is2xxSuccessful())event(actor,"Uploaded library",zip.length/1024+" KiB zip");
    return r;
  }
  @PostMapping("/libraries/remove") ResponseEntity<String> uninstall(Principal p,@RequestBody JsonNode j)throws Exception{
    long actor=authorize(p);
    var r=forward("/remove",HttpRequest.BodyPublishers.ofString(j.toString()),"application/json",60);
    if(r.getStatusCode().is2xxSuccessful()){
      db.update("delete from shared_libraries where name=?",j.path("name").asText());
      event(actor,"Removed library",j.path("name").asText());
    }
    return r;
  }

  // ---- flashing policy ----
  @PostMapping("/flash") @Transactional
  void flash(Principal p,@RequestBody JsonNode j){
    long actor=authorize(p);
    var out=new LinkedHashMap<String,Object>();
    for(String board:List.of("uno","nano","esp32","r4"))out.put(board,flag(j,board));
    String nano=j.path("nanoBootloader").asText(),burn=j.path("burn").asText();
    check(Set.of("auto","new","old").contains(nano)&&Set.of("admins","everyone","nobody").contains(burn));
    int baud=j.path("espBaud").asInt();
    check(Set.of(115200,230400,460800,921600).contains(baud));
    out.put("nanoBootloader",nano);out.put("burn",burn);out.put("espBaud",baud);out.put("espErase",flag(j,"espErase"));
    db.update("update school_settings set flash=? where id=1",new com.fasterxml.jackson.databind.ObjectMapper().valueToTree(out).toString());
    event(actor,"Updated flashing","bootloader burn: "+burn);
  }

  @PostMapping("/template/delete") @Transactional
  void deleteTemplate(Principal p,@RequestBody JsonNode j){
    long actor=authorize(p);
    String title=db.queryForObject("select title from lab_templates where id=?",String.class,j.path("id").asLong());
    db.update("delete from lab_templates where id=?",j.path("id").asLong());
    event(actor,"Deleted template",title);
  }
}

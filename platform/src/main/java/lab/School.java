package lab;
import com.nimbusds.jose.*;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jwt.*;
import java.util.*;
import java.time.Instant;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.dao.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import java.security.Principal;
import com.fasterxml.jackson.databind.JsonNode;

@SpringBootApplication
@RestController
@RequestMapping("/api/school")
public class School {
  public static void main(String[] args){SpringApplication.run(School.class,args);}
  private final byte[] secret=System.getenv("JWT_SECRET").getBytes();
  private final BCryptPasswordEncoder encoder=new BCryptPasswordEncoder(12);
  final JdbcTemplate db;
  School(JdbcTemplate db){this.db=db;}

  @Bean SecurityFilterChain chain(HttpSecurity http)throws Exception {
    var decoder=NimbusJwtDecoder.withSecretKey(new SecretKeySpec(secret,"HmacSHA256")).build();
    return http.csrf(c->c.disable()).sessionManagement(s->s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
      .authorizeHttpRequests(a->a.requestMatchers("/api/school/login","/api/school/register","/api/school/catalog","/api/school/templates/*","/api/school/send","/error").permitAll().anyRequest().authenticated())
      .oauth2ResourceServer(o->o.jwt(j->j.decoder(token->{
        var jwt=decoder.decode(token);
        Number version=jwt.getClaim("version");
        if(db.queryForObject("select count(*) from users where id=? and suspended=0 and session_version=?",Integer.class,jwt.getSubject(),version==null?0:version.intValue())!=1)
          throw new org.springframework.security.oauth2.jwt.BadJwtException("Account inactive");
        return jwt;
      }))).build();
  }
  static void check(boolean ok){if(!ok)throw new ResponseStatusException(HttpStatus.BAD_REQUEST);}
  static void allow(boolean ok){if(!ok)throw new ResponseStatusException(HttpStatus.FORBIDDEN);}
  static String text(JsonNode j,String key,int limit){
    String s=j.path(key).asText("").strip();
    check(!s.isEmpty()&&s.length()<=limit);return s;
  }
  static long uid(Principal p){return Long.parseLong(p.getName());}
  String role(long u){return db.queryForObject("select authority from users where id=?",String.class,u);}
  boolean admin(long u){return role(u).equals("ADMIN");}
  void lockAdmin(long actor,long target){
    allow(actor!=target&&admin(actor));
    var rows=db.queryForList("select id,authority,suspended from users where id in (?,?) order by id for update",actor,target);
    allow(rows.stream().anyMatch(row->((Number)row.get("id")).longValue()==actor&&"ADMIN".equals(row.get("authority"))&&Boolean.FALSE.equals(row.get("suspended"))));
  }
  void teach(long u,long course){
    check(db.queryForObject("select count(*) from courses where id=? and archived=0",Integer.class,course)==1);
    allow(admin(u)||role(u).equals("INSTRUCTOR")&&db.queryForObject("select count(*) from courses where id=? and teacher=?",Integer.class,course,u)==1);
  }
  @RestControllerAdvice static class Errors{
    @ExceptionHandler(DuplicateKeyException.class) @ResponseStatus(HttpStatus.CONFLICT) void duplicate(){}
    @ExceptionHandler(EmptyResultDataAccessException.class) @ResponseStatus(HttpStatus.NOT_FOUND) void missing(){}
  }
  static String email(JsonNode j){
    String s=text(j,"email",160).toLowerCase(Locale.ROOT);
    check(s.matches("[^@\\s]+@[^@\\s]+\\.[^@\\s]+"));return s;
  }
  static String password(JsonNode j){
    String s=j.path("password").asText("");
    check(s.length()>=10&&s.getBytes(java.nio.charset.StandardCharsets.UTF_8).length<=72);return s;
  }
  String passwordHash(JsonNode j){return encoder.encode(password(j));}
  @PostMapping("/register") Object register(@RequestBody JsonNode j)throws Exception{
    String code=j.path("adminCode").asText("");
    allow(code.isBlank()||code.equals(System.getenv("ADMIN_CODE")));
    allow(!code.isBlank()||db.queryForObject("select registration from school_settings where id=1",Boolean.class));
    db.update("insert into users(display_name,email,password_hash,authority) values(?,?,?,?)",text(j,"name",60),email(j),passwordHash(j),code.isBlank()?"STUDENT":"ADMIN");
    return login(j);
  }
  @PostMapping("/login") Object login(@RequestBody JsonNode j)throws Exception{
    var rows=db.queryForList("select id,password_hash,session_version from users where email=? and suspended=0",email(j));
    if(rows.isEmpty()||!encoder.matches(password(j),rows.get(0).get("password_hash").toString()))
      throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
    var claims=new JWTClaimsSet.Builder().claim("version",rows.get(0).get("session_version")).subject(rows.get(0).get("id").toString()).expirationTime(Date.from(Instant.now().plusSeconds(28800))).build();
    var jwt=new SignedJWT(new JWSHeader(JWSAlgorithm.HS256),claims);
    jwt.sign(new MACSigner(secret));
    return Map.of("token",jwt.serialize());
  }
  @GetMapping("/templates/{id}") Object template(Principal p,@PathVariable long id) {
    return db.queryForMap("select title,cast(circuit as char) snapshot from lab_templates where id=? and (published=1 or ?)",id,p!=null&&admin(uid(p)));
  }
  @GetMapping("/catalog") Object catalog(){
    return Map.of("settings",db.queryForMap("select * from school_settings where id=1"),
      "components",db.queryForList("select * from part_config"),
      "templates",db.queryForList("select id,title from lab_templates where published=1 order by title"),
      "courses",db.queryForList("select * from courses where archived=0 order by id"),
      "lessons",db.queryForList("select id,course,beginner_step,title,body,lab,question,cast(choices as char) as options_json from lessons where course in(select id from courses where archived=0) order by id"),
      "assignments",db.queryForList("select * from assignments where archived=0 and course in(select id from courses where archived=0) order by id"));
  }
  @GetMapping("/me") Object me(Principal p){
    long u=uid(p);boolean root=admin(u);
    var data=new HashMap<String,Object>();
    data.put("user",db.queryForMap("select id,display_name,authority from users where id=?",u));
    data.put("progress",db.queryForList("select lesson,completed_at from student_progress where student=?",u));
    data.put("certificates",db.queryForList("select t.course,t.issued,c.title from certificates t join courses c on c.id=t.course where t.student=?",u));
    data.put("attempts",db.queryForList("select passed,created_at from quiz_attempts where student=? order by id desc limit 100",u));
    data.put("ranking",db.queryForList("select u.display_name,count(*)*100 as xp from student_progress s join users u on u.id=s.student group by u.id order by xp desc limit 10"));
    data.put("projects",db.queryForList("select p.id,p.owner,p.title,p.shared,p.collaborative,u.display_name,max(v.id) as revision from projects p join users u on u.id=p.owner join project_versions v on v.project=p.id where p.owner=? or p.shared=1 group by p.id order by revision desc",u));
    data.put("submissions",db.queryForList("select s.id,s.assignment,s.student,s.score,s.feedback,u.display_name,cast(s.circuit as char) as snapshot from assignment_submissions s join users u on u.id=s.student join assignments a on a.id=s.assignment join courses c on c.id=a.course where s.student=? or ? or (c.teacher=? and ?)",u,root,u,role(u).equals("INSTRUCTOR")));
    data.put("devices",db.queryForList("select id,title,threshold,automation,manual_fan,cast(widgets as char) as layout from virtual_devices where owner=?",u));
    if(root)data.put("users",db.queryForList("select u.id,u.display_name,u.email,u.authority,u.suspended,count(s.lesson) as completed from users u left join student_progress s on s.student=u.id group by u.id"));
    if(!role(u).equals("STUDENT"))data.put("roster",db.queryForList("select u.display_name,l.course,count(*) as completed from student_progress s join users u on u.id=s.student join lessons l on l.id=s.lesson join courses c on c.id=l.course where ? or c.teacher=? group by u.id,l.course",root,u));
    return data;
  }
  @PostMapping("/role") @org.springframework.transaction.annotation.Transactional void roleChange(Principal p,@RequestBody JsonNode j){
    long id=j.path("id").asLong();
    lockAdmin(uid(p),id);
    String r=text(j,"role",15);check(Set.of("STUDENT","INSTRUCTOR","ADMIN").contains(r));
    check(db.update("update users set authority=? where id=?",r,id)==1);
    db.update("insert into admin_events(actor,action_name,detail) values(?,?,?)",uid(p),"Changed role",id+" · "+r);
  }
  @PostMapping("/courses") void course(Principal p,@RequestBody JsonNode j){
    allow(!role(uid(p)).equals("STUDENT"));
    db.update("insert into courses(teacher,title) values(?,?)",uid(p),text(j,"title",120));
  }
  @PostMapping("/lessons") void lesson(Principal p,@RequestBody JsonNode j){
    long c=j.path("course").asLong();teach(uid(p),c);
    int lab=j.path("lab").asInt(-1),answer=j.path("answer").asInt(-1);
    var options=j.path("choices");check(options.isArray()&&options.size()==3&&answer>=0&&answer<3&&lab>=0&&lab<=6);
    for(var choice:options)check(choice.isTextual()&&!choice.asText().isBlank());
    db.update("insert into lessons(course,title,body,lab,question,choices,answer) values(?,?,?,?,?,?,?)",c,text(j,"title",120),text(j,"body",8000),lab,text(j,"question",500),options.toString(),answer);
    db.update("delete from certificates where course=?",c);
  }
  @PostMapping("/assignments") void assign(Principal p,@RequestBody JsonNode j){
    long c=j.path("course").asLong();teach(uid(p),c);
    db.update("insert into assignments(course,instructions) values(?,?)",c,text(j,"instructions",4000));
  }
  @PostMapping("/quiz") @org.springframework.transaction.annotation.Transactional
  Object attempt(Principal p,@RequestBody JsonNode j){
    long u=uid(p),id=j.path("id").asLong();
    int choice=j.path("choice").asInt(-1);check(choice>=0&&choice<3);
    boolean ok=db.queryForObject("select answer from lessons where id=? and course in (select id from courses where archived=0)",Integer.class,id)==choice;
    db.update("insert into quiz_attempts(student,lesson,choice,passed) values(?,?,?,?)",u,id,choice,ok);
    if(ok){
      db.update("insert ignore into student_progress(student,lesson) values(?,?)",u,id);
      db.update("insert ignore into certificates(student,course) select ?,course from lessons where id=? and not exists(select 1 from lessons l where l.course=lessons.course and not exists(select 1 from student_progress s where s.student=? and s.lesson=l.id))",u,id,u);
    }
    return Map.of("passed",ok);
  }
  String circuit(JsonNode j){
    var data=j.path("circuit");check(data.path("nodes").isArray()&&data.path("edges").isArray()&&data.path("code").isTextual());return data.toString();
  }
  @PostMapping("/submit") void submit(Principal p,@RequestBody JsonNode j){
    long a=j.path("id").asLong();
    allow(db.queryForObject("select submissions from school_settings where id=1",Boolean.class));
    check(db.queryForObject("select count(*) from assignments a join courses c on a.course=c.id where a.id=? and a.archived=0 and c.archived=0",Integer.class,a)==1);
    db.update("insert into assignment_submissions(assignment,student,circuit) values(?,?,?) on duplicate key update circuit=values(circuit),score=null,feedback=null",a,uid(p),circuit(j));
  }
  @PostMapping("/grade") void grade(Principal p,@RequestBody JsonNode j){
    long id=j.path("id").asLong();
    teach(uid(p),db.queryForObject("select a.course from assignments a join assignment_submissions s on s.assignment=a.id where s.id=? and s.student<>?",Long.class,id,uid(p)));
    int score=j.path("score").asInt(-1);check(score>=0&&score<=100);
    db.update("update assignment_submissions set score=?,feedback=? where id=?",score,text(j,"feedback",3000),id);
  }
}

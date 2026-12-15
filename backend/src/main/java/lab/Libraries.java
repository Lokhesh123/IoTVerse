package lab;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

// Libraries an administrator adds live in one Docker volume. Installs run in a
// throwaway worker container with network access; every compile mounts the
// volume read-only as arduino-cli's built-in library directory, so new
// libraries are available without rebuilding an image.
//
// /internal/* is reachable only on the Compose network (nginx never routes it)
// and also requires the shared key the platform sends after checking that the
// caller is an administrator.
@RestController
public class Libraries {
  static final String VOLUME="iotverse-libraries";
  static final String MOUNT="/opt/extra";
  // Passed to every compile container.
  static List<String> mount(){
    return List.of("-v",VOLUME+":"+MOUNT+":ro","-e","ARDUINO_DIRECTORIES_BUILTIN_LIBRARIES="+MOUNT+"/libraries");
  }
  private static final String NAME="[A-Za-z0-9][A-Za-z0-9 _.+\\-]{0,79}",VERSION="[0-9A-Za-z.+\\-]{1,30}";
  private final ObjectMapper json=new ObjectMapper();
  private final String key=System.getenv().getOrDefault("INTERNAL_KEY","");
  private final Map<String,String> loaders=new ConcurrentHashMap<>();

  private void guard(String given){
    if(key.isBlank()||!MessageDigestEquals.same(key,given))throw new ResponseStatusException(HttpStatus.FORBIDDEN);
  }
  private static void check(boolean ok,String why){
    if(!ok)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,why);
  }

  record Run(int code,String out,String err){}
  // One installer at a time: arduino-cli does not lock the library directory.
  private synchronized Run run(boolean network,boolean write,byte[] input,int seconds,String... command)throws Exception{
    return run(network,write,write,input,seconds,command);
  }
  // root: may refresh the index inside the image; write: may change the volume.
  private synchronized Run run(boolean network,boolean root,boolean write,byte[] input,int seconds,String... command)throws Exception{
    var args=new ArrayList<>(List.of("docker","run","--pull=never","--rm","-i",
      network?"--network=bridge":"--network=none","--cap-drop=ALL","--security-opt=no-new-privileges",
      "--memory=768m","--pids-limit=128","--log-driver=none",
      "--user",root?"0":"65534:65534",
      "-e","ARDUINO_DIRECTORIES_USER="+MOUNT,"-e","ARDUINO_LIBRARY_ENABLE_UNSAFE_INSTALL=true",
      "-v",VOLUME+":"+MOUNT+(write?"":":ro"),"--entrypoint","sh","iotverse-worker","-c"));
    args.addAll(Arrays.asList(command));
    Process p=new ProcessBuilder(args).start();
    var out=CompletableFuture.supplyAsync(()->drain(p.getInputStream(),4<<20));
    var err=CompletableFuture.supplyAsync(()->drain(p.getErrorStream(),32768));
    try(var in=p.getOutputStream()){if(input!=null)in.write(input);}
    if(!p.waitFor(seconds,TimeUnit.SECONDS)){p.destroyForcibly();throw new ResponseStatusException(HttpStatus.GATEWAY_TIMEOUT,"Library manager timed out.");}
    return new Run(p.exitValue(),out.get(2,TimeUnit.SECONDS),err.get(2,TimeUnit.SECONDS));
  }
  private static String drain(InputStream s,int limit){
    try(s){byte[] b=s.readNBytes(limit);s.transferTo(OutputStream.nullOutputStream());return new String(b,StandardCharsets.UTF_8);}
    catch(IOException e){return "";}
  }
  private Object result(Run r){
    cache=null;
    if(r.code()!=0){
      String why=(r.err()+r.out()).strip();
      throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,why.length()>600?why.substring(why.length()-600):why);
    }
    return Map.of("ok",true,"log",(r.out()+r.err()).strip());
  }

  @GetMapping("/internal/libraries") Object list(@RequestHeader("X-Internal-Key") String k)throws Exception{
    guard(k);
    return installed();
  }

  // Public and read-only: the sketch editor's Libraries menu lists these.
  // Cached because each read starts a container; changes clear the cache.
  private volatile List<Map<String,Object>> cache;
  private volatile long cachedAt;
  @GetMapping("/api/libraries") Object catalog()throws Exception{
    var out=new ArrayList<Map<String,Object>>();
    for(var l:installed())out.add(Map.of("name",l.get("name"),"version",l.get("version"),"includes",l.get("includes")));
    return out;
  }
  private List<Map<String,Object>> installed()throws Exception{
    var c=cache;
    if(c!=null&&System.currentTimeMillis()-cachedAt<60000)return c;
    Run r=run(false,false,null,40,"arduino-cli lib list --format json");
    var out=new ArrayList<Map<String,Object>>();
    if(r.code()!=0||r.out().isBlank())return out;
    for(JsonNode item:json.readTree(r.out()).path("installed_libraries")){
      JsonNode l=item.path("library");
      if(!l.path("install_dir").asText().startsWith(MOUNT))continue;
      out.add(Map.of("name",l.path("name").asText(),"version",l.path("version").asText(),
        "author",l.path("author").asText(),"sentence",l.path("sentence").asText(),
        "includes",l.path("provides_includes").isArray()?l.path("provides_includes"):json.createArrayNode()));
    }
    cache=out;cachedAt=System.currentTimeMillis();
    return out;
  }

  @PostMapping("/internal/libraries/search") Object search(@RequestHeader("X-Internal-Key") String k,@RequestBody JsonNode j)throws Exception{
    guard(k);
    String q=j.path("query").asText("").strip();
    check(q.matches("[A-Za-z0-9 _.+\\-]{2,60}"),"Search with 2 to 60 letters, digits or spaces.");
    Run r=run(true,true,false,null,90,"arduino-cli lib update-index >/dev/null && arduino-cli lib search --omit-releases-details --format json \"$0\"",q);
    if(r.code()!=0)return result(r);
    var out=new ArrayList<Map<String,Object>>();
    for(JsonNode l:json.readTree(r.out()).path("libraries")){
      JsonNode v=l.path("latest");
      out.add(Map.of("name",l.path("name").asText(),"version",v.path("version").asText(),"author",v.path("author").asText(),
        "sentence",v.path("sentence").asText(),"architectures",v.path("architectures")));
      if(out.size()==25)break;
    }
    return out;
  }

  @PostMapping("/internal/libraries/install") Object install(@RequestHeader("X-Internal-Key") String k,@RequestBody JsonNode j)throws Exception{
    guard(k);
    String name=j.path("name").asText("").strip(),version=j.path("version").asText("").strip();
    check(name.matches(NAME),"Library names use letters, digits, spaces and . _ + -");
    check(version.isEmpty()||version.matches(VERSION),"Check the version.");
    return result(run(true,true,null,150,"arduino-cli lib update-index >/dev/null && arduino-cli lib install \"$0\"",version.isEmpty()?name:name+"@"+version));
  }

  @PostMapping(value="/internal/libraries/upload",consumes="application/octet-stream") Object upload(@RequestHeader("X-Internal-Key") String k,InputStream body)throws Exception{
    guard(k);
    byte[] zip=body.readNBytes((8<<20)+1);
    check(zip.length>4&&zip.length<=8<<20&&zip[0]=='P'&&zip[1]=='K',"Upload a .zip library of at most 8 MiB.");
    return result(run(false,true,zip,60,"cat > /tmp/library.zip && arduino-cli lib install --zip-path /tmp/library.zip"));
  }

  // A library a user shares. It is unpacked into a scratch directory first and
  // copied into the shared volume only if it is a single library whose folder
  // and name are new, so a user can never replace a library someone else
  // added, nor one built into the image.
  private static final String SHARE="""
    set -e
    cat > /tmp/l.zip
    mkdir -p /tmp/u
    ARDUINO_DIRECTORIES_USER=/tmp/u arduino-cli lib install --zip-path /tmp/l.zip >&2
    cd /tmp/u/libraries
    set -- */
    [ "$#" = 1 ] && [ -d "$1" ] || { echo "The zip must contain exactly one library." >&2; exit 3; }
    d=${1%/}
    n=$(sed -n 's/^name=//p' "$d/library.properties" 2>/dev/null | head -1 | tr -d '\r')
    [ -n "$n" ] || n=$d
    printf %s "$n" | grep -Eq '^[A-Za-z0-9][A-Za-z0-9 _.+-]{0,79}$' || { echo "Use letters, digits, spaces, _ . + or - in the library name." >&2; exit 3; }
    for root in /opt/extra/libraries /opt/user/libraries; do
      if [ -e "$root/$d" ] || cat "$root"/*/library.properties 2>/dev/null | tr -d '\r' | grep -Fqx "name=$n"; then
        echo "A library called $n already exists. Rename it in library.properties and its folder, then upload again." >&2; exit 3
      fi
    done
    mkdir -p /opt/extra/libraries
    cp -r "$d" /opt/extra/libraries/
    printf '%s\t%s\n' "$n" "$d"
    """;
  @PostMapping(value="/internal/libraries/share",consumes="application/octet-stream") Object share(@RequestHeader("X-Internal-Key") String k,InputStream body)throws Exception{
    guard(k);
    byte[] zip=body.readNBytes((8<<20)+1);
    check(zip.length>4&&zip.length<=8<<20&&zip[0]=='P'&&zip[1]=='K',"Upload a .zip library of at most 8 MiB.");
    Run r=run(false,true,zip,60,SHARE);
    // Show the user only the reason, not arduino-cli's install chatter.
    if(r.code()!=0)throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
      r.err().strip().lines().filter(l->!l.isBlank()).reduce((x,y)->y).orElse("The library could not be installed."));
    cache=null;
    String[] last=r.out().strip().lines().reduce((x,y)->y).orElse("").split("\t");
    check(last.length==2,"The library could not be read.");
    return Map.of("ok",true,"name",last[0],"folder",last[1]);
  }

  @PostMapping("/internal/libraries/remove") Object remove(@RequestHeader("X-Internal-Key") String k,@RequestBody JsonNode j)throws Exception{
    guard(k);
    String name=j.path("name").asText("").strip();
    check(name.matches(NAME),"Unknown library.");
    return result(run(false,true,null,40,"arduino-cli lib uninstall \"$0\"",name));
  }

  // Stock AVR bootloaders, read from the arduino:avr core in the worker image,
  // for burning with an Arduino-as-ISP programmer. Public: they are the
  // open-source files every Arduino IDE ships.
  @GetMapping("/api/bootloader") Object bootloader(@RequestParam String board)throws Exception{
    String file=switch(board){
      case "uno","nano"->"optiboot/optiboot_atmega328.hex";
      case "nanoold"->"atmega/ATmegaBOOT_168_atmega328.hex";
      default->throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Unknown board.");
    };
    String hex=loaders.get(file);
    if(hex==null){
      Process p=new ProcessBuilder("docker","run","--pull=never","--rm","--network=none","--entrypoint","cat","iotverse-worker",
        "/opt/data/packages/arduino/hardware/avr/1.8.6/bootloaders/"+file).start();
      hex=drain(p.getInputStream(),65536);
      if(!p.waitFor(30,TimeUnit.SECONDS)||p.exitValue()!=0||!hex.startsWith(":"))
        throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Check the iotverse-worker image.");
      loaders.put(file,hex);
    }
    // Fuses from boards.txt of arduino:avr 1.8.6.
    return Map.of("hex",hex,"low",0xFF,"high",board.equals("uno")?0xDE:0xDA,"extended",0xFD,"unlock",0x3F,"lock",0x0F);
  }
}

final class MessageDigestEquals{
  static boolean same(String a,String b){
    return b!=null&&java.security.MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8),b.getBytes(StandardCharsets.UTF_8));
  }
}

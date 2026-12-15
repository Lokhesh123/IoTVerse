package lab;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.*;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.*;

@SpringBootApplication
@RestController
public class Lab {
  public static void main(String[] args) { SpringApplication.run(Lab.class,args); }
  private final Semaphore slots = new Semaphore(2);
  record Result(String hex,String diagnostics) {}

  private static CompletableFuture<String> read(InputStream stream,int limit) {
    return CompletableFuture.supplyAsync(() -> {
      try(stream) {
        byte[] bytes=stream.readNBytes(limit);
        stream.transferTo(OutputStream.nullOutputStream());
        return new String(bytes,StandardCharsets.UTF_8);
      } catch(IOException e) { throw new UncheckedIOException(e); }
    });
  }

  @PostMapping(value="/api/compile", consumes="application/octet-stream")
  ResponseEntity<Result> compile(InputStream request, @RequestParam(defaultValue="uno") String board, @RequestParam(defaultValue="false") boolean preview) throws IOException {
    boolean behavior=board.equals("behavior");
    boolean r4=board.matches("arduino:renesas_uno:(minima|unor4wifi|nanor4)");
    boolean esp=board.matches("esp32:esp32:[A-Za-z0-9_-]{1,90}");
    boolean nativeBuild=r4 || esp;
    if(preview && !board.matches("esp32:esp32:(esp32|esp32s3|esp32c3)"))
      return ResponseEntity.badRequest().body(new Result("","No emulator for this target."));
    String image=r4?"iotverse-native-r4":esp?"iotverse-native-esp":behavior?"iotverse-behavior":"iotverse-worker";
    if (!nativeBuild && !behavior && !board.equals("uno") && !board.equals("nano"))
      return ResponseEntity.badRequest().body(new Result("", "Unsupported board."));
    byte[] source=request.readNBytes(32769);
    if(source.length==0 || source.length>32768)
      return ResponseEntity.badRequest().body(new Result("", "Provide 1–32768 bytes of Arduino source."));
    if(!slots.tryAcquire()) return ResponseEntity.status(429).body(new Result("", "Compiler busy. Retry shortly."));
    try {
      var result=job(source,image,preview?board+":FlashMode=dio":board,nativeBuild);
      if (!preview || !result.getStatusCode().is2xxSuccessful()) return result;
      var archive=java.util.Base64.getDecoder().decode(result.getBody().hex());
      try(var zip=new java.util.zip.ZipInputStream(new ByteArrayInputStream(archive))){
        for(var entry=zip.getNextEntry();entry!=null;entry=zip.getNextEntry()){
          if(entry.getName().equals("sketch.ino.merged.bin")){
            byte[] flash=zip.readNBytes(16777217);
            if(flash.length==0 || flash.length>16777216)break;
            return job(flash,"iotverse-qemu",board.substring(board.lastIndexOf(':')+1),false);
          }
        }
      }
      return ResponseEntity.unprocessableEntity().body(new Result("","No supported merged flash image."));
    } finally { slots.release(); }
  }

  private ResponseEntity<Result> job(byte[] source,String image,String board,boolean nativeBuild) throws IOException {
    String name="iotverse-"+UUID.randomUUID();
    Process process=null;
    try {
      var args=new java.util.ArrayList<>(java.util.List.of("docker","run","--pull=never","--rm","-i","--name",name,
          "--network=none","--read-only","--tmpfs",image.equals("iotverse-native-esp")?"/tmp:rw,exec,nosuid,nodev,size=1536m,mode=1777":nativeBuild?"/tmp:rw,size=1536m,mode=1777":"/tmp:rw,size=192m,mode=1777",
          "--cap-drop=ALL","--security-opt=no-new-privileges","--user=65534:65534",
          nativeBuild?"--memory=2560m":"--memory=512m",nativeBuild?"--memory-swap=2560m":"--memory-swap=512m",nativeBuild?"--cpus=2":"--cpus=1","--pids-limit=64","--log-driver=none"));
      // Administrator-installed libraries, read-only, for real Arduino builds.
      if(image.equals("iotverse-worker")||nativeBuild)args.addAll(Libraries.mount());
      args.add(image);args.add(board);
      process=new ProcessBuilder(args).start();
      var hex=read(process.getInputStream(),nativeBuild?16777217:131072);
      var log=read(process.getErrorStream(),16384);
      try(var stdin=process.getOutputStream()){stdin.write(source);}
      if(!process.waitFor(nativeBuild?255:35,TimeUnit.SECONDS))
        return ResponseEntity.status(504).body(new Result("", "Compilation timed out."));
      String encoded=hex.get(2,TimeUnit.SECONDS);
      if(nativeBuild && encoded.length()>16777216)return ResponseEntity.status(413).body(new Result("","Firmware archive exceeds 12 MiB."));
      return ResponseEntity.status(process.exitValue()==0?200:422)
          .body(new Result(encoded,log.get(2,TimeUnit.SECONDS)));
    } catch(Exception e) {
      return ResponseEntity.status(503).body(new Result("", "Check Docker and the "+image+" image."));
    } finally {
      if(process!=null && process.isAlive()){
        process.destroyForcibly();
        new ProcessBuilder("docker","rm","-f",name).start();
      }
    }
  }
}

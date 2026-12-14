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
  ResponseEntity<Result> compile(InputStream request) throws IOException {
    byte[] source=request.readNBytes(32769);
    if(source.length==0 || source.length>32768)
      return ResponseEntity.badRequest().body(new Result("", "Provide 1–32768 bytes of Arduino source."));
    if(!slots.tryAcquire()) return ResponseEntity.status(429).body(new Result("", "Compiler busy. Retry shortly."));
    String name="uno-"+UUID.randomUUID();
    Process process=null;
    try {
      process=new ProcessBuilder("docker","run","--pull=never","--rm","-i","--name",name,
          "--network=none","--read-only","--tmpfs","/tmp:rw,size=192m,mode=1777",
          "--cap-drop=ALL","--security-opt=no-new-privileges","--user=65534:65534",
          "--memory=512m","--memory-swap=512m","--cpus=1","--pids-limit=64","--log-driver=none",
          "iotverse-worker").start();
      var hex=read(process.getInputStream(),131072);
      var log=read(process.getErrorStream(),16384);
      try(var stdin=process.getOutputStream()){stdin.write(source);}
      if(!process.waitFor(35,TimeUnit.SECONDS))
        return ResponseEntity.status(504).body(new Result("", "Compilation timed out."));
      return ResponseEntity.status(process.exitValue()==0?200:422)
          .body(new Result(hex.get(2,TimeUnit.SECONDS),log.get(2,TimeUnit.SECONDS)));
    } catch(Exception e) {
      return ResponseEntity.status(503).body(new Result("", "Check Docker and the iotverse-worker image."));
    } finally {
      slots.release();
      if(process!=null && process.isAlive()){
        process.destroyForcibly();
        new ProcessBuilder("docker","rm","-f",name).start();
      }
    }
  }
}

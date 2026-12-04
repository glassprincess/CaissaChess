import com.fisher.chess.ReviewStore;
import android.content.Context;
import org.json.*;
import java.io.*;
import java.nio.file.*;
public class NativeReviewStoreTest {
 static void check(boolean value,String reason) {if(!value)throw new AssertionError(reason);}
 public static void main(String[] args) throws Exception {
  ReviewStore store=ReviewStore.INSTANCE;
  File directory=args.length>0?new File(args[0]):Files.createTempDirectory("caissa-review-test").toFile();
  store.initialize(new Context(directory));
  if(args.length>0){
   JSONObject result=store.result();
   check(result!=null&&!result.getBoolean("ok"),"interrupted job must fail explicitly");
   check(result.getJSONArray("results").length()==1,"completed query must survive process death");
   check(result.getJSONArray("results").getJSONObject(0).getString("bestmove").equals("a8b8"),"wrong recovered move");
   check(store.state().getString("status").equals("failed"),"wrong recovered state");
   store.acknowledge("wrong-id");check(store.result()!=null,"wrong acknowledgement erased results");
   store.acknowledge("job");check(store.state().getString("status").equals("idle"),"ack did not release results");
   JSONObject q=new JSONObject().put("fen","k7/8/1K6/8/8/8/8/R7 b - - 0 1");
   store.prepare(new JSONObject().put("id","cancel").put("queries",new JSONArray().put(q).put(q)));
   store.append("cancel",0,new JSONObject().put("ok",true).put("bestmove","a8b8"));
   store.finish(false,"Analysis canceled","cancel");
   check(store.result().getJSONArray("results").length()==1,"cancel erased completed results");
   check(!store.result().getBoolean("ok"),"canceled job falsely succeeded");
   store.prepare(new JSONObject().put("id","next").put("queries",new JSONArray().put(q)));
   store.finish(false,"late cancellation","cancel");
   check(store.state().getString("status").equals("running"),"old service stopped a new batch");
   store.append("next",0,new JSONObject().put("ok",true).put("bestmove","a8b8"));
   store.finish(true,null,"next");
   check(store.result().getBoolean("ok"),"complete batch failed");
   try {
    store.prepare(new JSONObject().put("id","bad").put("queries",new JSONArray().put(new JSONObject().put("fen","fen\nquit"))));
    throw new AssertionError("UCI command injection accepted");
   } catch(IllegalArgumentException expected){}
   check(store.result().getString("id").equals("next"),"invalid request erased prior results");
   return;
  }
  JSONObject request=new JSONObject().put("id","job").put("queries",new JSONArray()
   .put(new JSONObject().put("fen","k7/8/1K6/8/8/8/8/R7 b - - 0 1"))
   .put(new JSONObject().put("fen","k7/8/1K6/8/8/8/8/R7 b - - 0 1")));
  store.prepare(request);
  check(store.state().getString("status").equals("running"),"not running");
  store.append("job",0,new JSONObject().put("ok",true).put("bestmove","a8b8"));
  check(store.state().getInt("completed")==1,"missing progress");
  check(store.state().getJSONObject("result").getString("bestmove").equals("a8b8"),"missing progressive result");
  try {store.append("obsolete-job",1,new JSONObject());throw new AssertionError("obsolete worker overwrote active review");}
  catch(IllegalStateException expected){}
  // Simulate process death after the query result commits, before progress commits.
  Path statePath=directory.toPath().resolve("engine-review/state.json");
  JSONObject interruptedState=new JSONObject(Files.readString(statePath)).put("completed",0);
  Files.writeString(statePath,interruptedState.toString());
  Process recovery=new ProcessBuilder(new File(System.getProperty("java.home"),"bin/java.exe").toString(),"-cp",System.getProperty("java.class.path"),"NativeReviewStoreTest",directory.toString()).inheritIO().start();
  check(recovery.waitFor()==0,"recovery subprocess failed");
  System.out.println("ok   native review persists without JS; process-death recovery, stale worker guard, progress, acknowledgement");
 }
}

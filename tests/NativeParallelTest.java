import com.fisher.chess.StockfishProcess;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;
import kotlin.Unit;
public class NativeParallelTest {
 public static void main(String[] args) throws Exception {
  StockfishProcess analysis=new StockfishProcess(args[0]),game=new StockfishProcess(args[0]);
  CountDownLatch analyzed=new CountDownLatch(1),played=new CountDownLatch(1);
  AtomicReference<StockfishProcess.Result> move=new AtomicReference<>();
  try {
   analysis.search("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",3,0,5000,-1,null,2,32,r->{analyzed.countDown();return Unit.INSTANCE;});
   long start=System.nanoTime();
   game.search("k7/8/1K6/8/8/8/8/R7 b - - 0 1",1,8,200,-1,null,1,16,r->{move.set(r);played.countDown();return Unit.INSTANCE;});
   if(!played.await(3,TimeUnit.SECONDS))throw new AssertionError("game request waited for analysis process");
   if(move.get()==null||!move.get().getBestmove().equals("a8b8"))throw new AssertionError("wrong game move");
   if(analyzed.getCount()==0)throw new AssertionError("fixture analysis already finished; contention was not tested");
   System.out.println("ok   independent game engine answered in "+TimeUnit.NANOSECONDS.toMillis(System.nanoTime()-start)+"ms while analysis remained active");
  } finally {analysis.shutdown();game.shutdown();}
 }
}

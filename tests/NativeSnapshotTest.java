import com.fisher.chess.StockfishProcess;
import java.util.*;
public class NativeSnapshotTest {
 public static void main(String[] args) throws Exception {
  Class<?> c;try {c=Class.forName("com.fisher.chess.UciSnapshot");}catch(ClassNotFoundException e){throw new AssertionError("coherent depth snapshot is missing",e);}
  Object s=c.getConstructor(int.class).newInstance(2);
  var add=c.getMethod("add",StockfishProcess.Line.class);
  add.invoke(s,new StockfishProcess.Line(1,10,"cp",25,List.of("e2e4")));
  add.invoke(s,new StockfishProcess.Line(2,10,"cp",10,List.of("d2d4")));
  add.invoke(s,new StockfishProcess.Line(1,11,"cp",35,List.of("e2e4")));
  List<?> result=(List<?>)c.getMethod("lines").invoke(s);
  if(result.size()!=2)throw new AssertionError("lost complete multipv");
  for(Object line:result)if(((StockfishProcess.Line)line).getDepth()!=10)throw new AssertionError("mixed depths");
  StockfishProcess engine=new StockfishProcess("unused");
  try {
   var parse=StockfishProcess.class.getDeclaredMethod("parseInfo",String.class);parse.setAccessible(true);
   if(parse.invoke(engine,"info depth 15 score cp 100 lowerbound pv e2e4")!=null)
    throw new AssertionError("aspiration-search bound was treated as exact score");
  } finally {engine.shutdown();}
  System.out.println("ok   native MultiPV returns last complete depth");
 }
}

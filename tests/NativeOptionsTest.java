import java.lang.reflect.*;
public class NativeOptionsTest {
  static Object resolve(int cpu,long ram,int threads,int hash) throws Exception {
    try { return Class.forName("com.fisher.chess.EngineSettings").getMethod("resolve",int.class,long.class,int.class,int.class).invoke(null,cpu,ram,threads,hash); }
    catch (ClassNotFoundException e) { throw new AssertionError("device-bounded engine settings are missing",e); }
  }
  static int get(Object v,String name) throws Exception {return (int)v.getClass().getMethod(name).invoke(v);}
  static void eq(int actual,int expected) {if(actual!=expected)throw new AssertionError(actual+" != "+expected);}
  public static void main(String[] args) throws Exception {
    Object low=resolve(2,512L*1024*1024,99,99999);
    eq(get(low,"getThreads"),2);eq(get(low,"getHash"),32);
    Object high=resolve(16,12L*1024*1024*1024,0,0);
    eq(get(high,"getThreads"),4);eq(get(high,"getHash"),128);
    eq(get(high,"getMaxThreads"),8);eq(get(high,"getMaxHash"),512);
    Object bad=resolve(0,0,-10,-20);
    eq(get(bad,"getThreads"),1);eq(get(bad,"getHash"),16);
    System.out.println("ok   native Threads/Hash defaults and hardware bounds");
  }
}

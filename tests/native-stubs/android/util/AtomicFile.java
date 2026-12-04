package android.util;
import java.io.*;
import java.nio.file.*;
// Host-only substitute: production uses Android's AtomicFile implementation.
public class AtomicFile {
  private final File target;
  public AtomicFile(File target) {this.target=target;}
  public FileInputStream openRead() throws IOException {return new FileInputStream(target);}
  public FileOutputStream startWrite() throws IOException {return new FileOutputStream(new File(target+".new"));}
  public void finishWrite(FileOutputStream stream) throws IOException {
    stream.getFD().sync();stream.close();
    Files.move(new File(target+".new").toPath(),target.toPath(),StandardCopyOption.REPLACE_EXISTING);
  }
  public void failWrite(FileOutputStream stream) throws IOException {stream.close();Files.deleteIfExists(new File(target+".new").toPath());}
}

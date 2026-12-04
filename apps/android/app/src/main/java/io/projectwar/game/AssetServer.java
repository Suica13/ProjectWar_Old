package io.projectwar.game;
import android.content.res.AssetManager;import java.io.*;import java.net.*;import java.nio.charset.StandardCharsets;import java.util.concurrent.*;
final class AssetServer implements Closeable {
 static final String HOST="127.0.0.1:"+BuildConfig.ASSET_PORT;
 static final String ORIGIN="http://"+HOST;private final ServerSocket listener;private final AssetManager assets;private final ExecutorService workers=Executors.newFixedThreadPool(6);
 AssetServer(AssetManager a)throws IOException{assets=a;listener=new ServerSocket();listener.setReuseAddress(true);listener.bind(new InetSocketAddress("127.0.0.1",BuildConfig.ASSET_PORT));Thread t=new Thread(()->{while(!listener.isClosed())try{Socket s=listener.accept();workers.execute(()->serve(s));}catch(Exception e){break;}},"assets");t.setDaemon(true);t.start();}
 private void serve(Socket s){try(Socket socket=s){socket.setSoTimeout(5000);BufferedReader in=new BufferedReader(new InputStreamReader(socket.getInputStream(),StandardCharsets.US_ASCII));String line=in.readLine();if(line==null)return;String[] req=line.split(" ");boolean host=false;for(int n=0;n<64;n++){String h=in.readLine();if(h==null||h.isEmpty())break;if(h.equalsIgnoreCase("Host: "+HOST))host=true;}
 OutputStream out=socket.getOutputStream();if(!host||req.length!=3||!req[0].equals("GET")){out.write("HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".getBytes());return;}
 String p=new URI(req[1]).getPath();if(p.equals("/"))p="/index.html";if(!p.startsWith("/")||p.contains("..")||p.contains("\\"))throw new IOException("path");
 try(InputStream data=assets.open(p.substring(1))){String type=p.endsWith(".js")?"text/javascript":p.endsWith(".html")?"text/html":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":p.endsWith(".png")?"image/png":p.endsWith(".ogg")?"audio/ogg":p.endsWith(".mp3")?"audio/mpeg":p.endsWith(".wav")?"audio/wav":"application/octet-stream";out.write(("HTTP/1.1 200 OK\r\nContent-Type: "+type+"\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.US_ASCII));byte[] b=new byte[32768];int n;while((n=data.read(b))!=-1)out.write(b,0,n);}catch(FileNotFoundException e){out.write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".getBytes());}
 }catch(Exception ignored){}}
 public void close(){try{listener.close();}catch(IOException ignored){}workers.shutdownNow();}
}

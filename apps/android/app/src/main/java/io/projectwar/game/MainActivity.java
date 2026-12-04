package io.projectwar.game;
import android.app.*;import android.os.Bundle;import android.view.*;import org.mozilla.geckoview.*;
public class MainActivity extends Activity {
 private static GeckoRuntime runtime; private GeckoSession session; private AssetServer server;
 @Override public void onCreate(Bundle state){super.onCreate(state);getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);try{
 server=new AssetServer(getAssets());
 if(runtime==null)runtime=GeckoRuntime.create(getApplicationContext(),new GeckoRuntimeSettings.Builder().javaScriptEnabled(true).build());
 session=new GeckoSession();session.setNavigationDelegate(new GeckoSession.NavigationDelegate(){
 @Override public GeckoResult<AllowOrDeny> onLoadRequest(GeckoSession s,LoadRequest r){return GeckoResult.fromValue(r.uri.startsWith(AssetServer.ORIGIN+"/")?AllowOrDeny.ALLOW:AllowOrDeny.DENY);}
 @Override public GeckoResult<GeckoSession> onNewSession(GeckoSession s,String uri){return GeckoResult.fromValue(null);}
 });
 session.setPermissionDelegate(new GeckoSession.PermissionDelegate(){@Override public GeckoResult<Integer> onContentPermissionRequest(GeckoSession s,ContentPermission p){boolean media=p.permission==PERMISSION_AUTOPLAY_AUDIBLE||p.permission==PERMISSION_AUTOPLAY_INAUDIBLE;return GeckoResult.fromValue(media&&p.uri.startsWith(AssetServer.ORIGIN)?ContentPermission.VALUE_ALLOW:ContentPermission.VALUE_DENY);}});
 session.setPromptDelegate(new ChoiceDialogs(this));
 session.open(runtime);GeckoView view=new GeckoView(this);view.setSession(session);setContentView(view);applyImmersiveMode();session.loadUri(AssetServer.ORIGIN+"/");
 }catch(Exception e){new AlertDialog.Builder(this).setTitle("ProjectWar").setMessage(e.toString()).setPositiveButton("OK",(d,w)->finish()).show();}}
 @Override protected void onPause(){if(session!=null)session.setActive(false);super.onPause();}
 @Override protected void onResume(){super.onResume();if(session!=null)session.setActive(true);applyImmersiveMode();}
 private void applyImmersiveMode(){
  if(android.os.Build.VERSION.SDK_INT>=30){
   getWindow().setDecorFitsSystemWindows(false);
   WindowInsetsController controller=getWindow().getInsetsController();
   if(controller!=null){controller.hide(WindowInsets.Type.systemBars());controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);}
  }else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN|View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY|View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN|View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
 }
 @Override public void onWindowFocusChanged(boolean focused){super.onWindowFocusChanged(focused);if(focused)applyImmersiveMode();}
 @Override protected void onDestroy(){if(session!=null)session.close();if(server!=null)server.close();super.onDestroy();}
 @Override public void onBackPressed(){new AlertDialog.Builder(this).setMessage("Exit ProjectWar?").setPositiveButton("Exit",(d,w)->finish()).setNegativeButton("Cancel",null).show();}
}

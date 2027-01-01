package io.github.kettlerunner.tinydancer;

import android.app.Activity;
import android.content.*;
import android.graphics.*;
import android.media.*;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

public class Main extends Activity {
    static final String ORIGIN="https://appassets.androidplatform.net/";
    static final String BOARD="https://github.com/kettlerunner/Tiny-Dancer/issues";
    protected WebView screen;
    protected Library lib;
    private final ExecutorService work=Executors.newSingleThreadExecutor();
    private int picking=-1;

    public void onCreate(Bundle saved){
        super.onCreate(saved);
        lib=Library.get(this);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        FrameLayout area=new FrameLayout(this);
        area.setBackgroundColor(0xff132c26);
        if(Build.VERSION.SDK_INT>=30){
            getWindow().setDecorFitsSystemWindows(false);
            area.setOnApplyWindowInsetsListener((v,w)->{
                android.graphics.Insets i=w.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(i.left,i.top,i.right,i.bottom);return WindowInsets.CONSUMED;
            });
        }
        screen=new WebView(this);
        screen.setBackgroundColor(0xff132c26);
        area.addView(screen);
        setContentView(area);
        WebSettings settings=screen.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setDomStorageEnabled(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        screen.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                String url=r.getUrl().toString();
                if(url.startsWith(ORIGIN) && "GET".equals(r.getMethod())){
                    String path=url.substring(ORIGIN.length());
                    try {
                        if(path.matches("art/[0-9]+"))return art(Integer.parseInt(path.substring(4)));
                        if(path.matches("[a-z0-9-]+\\.(html|css|js|svg)"))return asset(path);
                    }catch(Exception ignored){}
                }
                // No other WebView navigation, frames, or remote content.
                return new WebResourceResponse("text/plain","utf-8",404,"Missing",null,new ByteArrayInputStream(new byte[0]));
            }
        });
        screen.addJavascriptInterface(new Bridge(),"TinyAndroid");
        screen.loadUrl(ORIGIN+"index.html");
        if(Build.VERSION.SDK_INT>=33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::onBackPressed);
    }
    private WebResourceResponse asset(String path) throws Exception {
        String type=path.endsWith(".js")?"text/javascript":path.endsWith(".svg")?"image/svg+xml":
                path.endsWith(".css")?"text/css":"text/html";
        Map<String,String> headers=new HashMap<>();
        headers.put("Content-Security-Policy","default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; frame-src 'none'; base-uri 'none'; form-action 'none'");
        headers.put("Cache-Control","no-store");
        return new WebResourceResponse(type,"UTF-8",200,"OK",headers,getAssets().open(path));
    }
    private final android.util.LruCache<Integer,byte[]> covers=new android.util.LruCache<Integer,byte[]>(6*1024*1024){
        protected int sizeOf(Integer id,byte[] image){return image.length;}
    };
    private WebResourceResponse art(int id) throws Exception {
        byte[] cached=covers.get(id);
        if(cached==null){
            MediaMetadataRetriever r=new MediaMetadataRetriever();
            try {
                r.setDataSource(this,lib.uri(id));
                byte[] data=r.getEmbeddedPicture();
                if(data!=null && data.length<16000000){
                    BitmapFactory.Options opt=new BitmapFactory.Options();
                    opt.inJustDecodeBounds=true;BitmapFactory.decodeByteArray(data,0,data.length,opt);
                    opt.inJustDecodeBounds=false;opt.inSampleSize=1;
                    while(Math.max(opt.outHeight,opt.outWidth)/opt.inSampleSize>850)opt.inSampleSize*=2;
                    Bitmap bmp=BitmapFactory.decodeByteArray(data,0,data.length,opt);
                    if(bmp!=null){
                        ByteArrayOutputStream bytes=new ByteArrayOutputStream();
                        bmp.compress(Bitmap.CompressFormat.JPEG,88,bytes);bmp.recycle();cached=bytes.toByteArray();
                        covers.put(id,cached);
                    }
                }
            }catch(Exception ignored){}finally{try{r.release();}catch(Exception ignored){}}
        }
        if(cached==null)return asset("sleeve.svg");
        return new WebResourceResponse("image/jpeg",null,new ByteArrayInputStream(cached));
    }
    private void select(int token,boolean folder){
        if(picking!=-1){respond(token,null,"Finish selecting music first.");return;}
        picking=token;
        Intent i=new Intent(folder?Intent.ACTION_OPEN_DOCUMENT_TREE:Intent.ACTION_OPEN_DOCUMENT);
        if(!folder)i.addCategory(Intent.CATEGORY_OPENABLE).setType("audio/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        try{startActivityForResult(i,folder?91:90);}
        catch(ActivityNotFoundException e){picking=-1;respond(token,null,"No system file picker is available.");}
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request!=90 && request!=91)return;
        int token=picking;picking=-1;
        ArrayList<Uri> selected=new ArrayList<>();
        if(result==RESULT_OK && data!=null){
            ClipData clips=data.getClipData();
            if(clips!=null){for(int j=0;j<clips.getItemCount();j++)selected.add(clips.getItemAt(j).getUri());}
            else if(data.getData()!=null)selected.add(data.getData());
        }
        if(!selected.isEmpty()){
            for(Uri u:selected)try{
                getContentResolver().takePersistableUriPermission(u,Intent.FLAG_GRANT_READ_URI_PERMISSION);
            }catch(SecurityException e){Toast.makeText(this,"Temporary access. Choose the file again if needed.",Toast.LENGTH_LONG).show();}
            lib.scan(selected,request==91);
        }
        respond(token,new JSONObject(),null);
    }
    private void respond(int token,Object reply,String problem){
        String json=reply==null?"null":reply.toString();
        runOnUiThread(()->{
            if(!isDestroyed())screen.evaluateJavascript("window.tinyReply("+token+","+JSONObject.quote(json)+","+
                    (problem==null?"null":JSONObject.quote(problem))+")",null);
        });
    }
    private Object board() throws Exception {
        java.net.URL endpoint=new java.net.URL("https://api.github.com/repos/kettlerunner/Tiny-Dancer/issues?state=open&per_page=100");
        java.net.HttpURLConnection h=(java.net.HttpURLConnection)endpoint.openConnection();
        h.setRequestProperty("User-Agent","TinyDancer-Android");
        h.setConnectTimeout(8000);h.setReadTimeout(10000);h.setInstanceFollowRedirects(false);
        try(InputStream stream=h.getInputStream()){
            ByteArrayOutputStream out=new ByteArrayOutputStream();
            byte[] buf=new byte[8192];
            for(int n;(n=stream.read(buf))!=-1;){
                if(out.size()+n>3000000)throw new IOException();
                out.write(buf,0,n);
            }
            return new JSONArray(out.toString("UTF-8"));
        }finally{h.disconnect();}
    }
    private Object request(String path,JSONObject data) throws Exception {
        switch(path){
            case "boot":{
                JSONObject prefs=new JSONObject();
                for(Map.Entry<String,?> pair:lib.prefs.getAll().entrySet())
                    prefs.put(pair.getKey(),new JSONTokener((String)pair.getValue()).nextValue());
                return new JSONObject().put("prefs",prefs).put("picker",true).put("model",false);
            }
            case "songs":return new JSONObject().put("songs",lib.tracks()).put("status",lib.status());
            case "status":return lib.status();
            case "scan":lib.scan(Collections.emptyList(),false);covers.evictAll();break;
            case "save":{
                String key=data.getString("key");
                if(!key.matches("player|moves|stage|following|coach"))throw new IllegalArgumentException();
                lib.prefs.edit().putString(key,data.get("value").toString()).apply();break;
            }
            case "rate":lib.rate(data.getInt("id"),data.getString("action"));break;
            case "rehearse":return lib.rehearse(data.getInt("id"));
            case "community":return board();
            case "thread":case "share":{
                String target=BOARD;
                if(path.equals("thread")){
                    int number=data.optInt("number");
                    if(number>0)target+="/"+number;
                }else target+="/new?title="+Uri.encode(data.getString("title"))+"&body="+Uri.encode(data.getString("body"));
                Intent open=new Intent(Intent.ACTION_VIEW,Uri.parse(target));
                runOnUiThread(()->{
                    try {startActivity(open);} catch(ActivityNotFoundException e){Toast.makeText(this,"No browser installed.",Toast.LENGTH_SHORT).show();}
                });
                break;
            }
            default:throw new IllegalArgumentException();
        }
        return new JSONObject();
    }
    public final class Bridge {
        @JavascriptInterface public void send(int token,String path,String json){
            if(path.equals("open")||path.equals("folder")) {runOnUiThread(()->select(token,path.equals("folder")));return;}
            work.execute(()->{
                try{respond(token,request(path,new JSONObject(json)),null);}
                catch(Exception e){respond(token,null,path.equals("community")?"Cannot load GitHub. Try again later.":
                        path.equals("rehearse")?"Finish indexing and try a local track under 20 minutes.":"Could not complete that request.");}
            });
        }
        @JavascriptInterface public String state(){return Player.state();}
        @JavascriptInterface public String bins(){
            Player player=Player.current;return player==null?"":player.bins();
        }
        @JavascriptInterface public void control(String action,int id,int ms,float volume){
            runOnUiThread(()->{
                Player p=Player.current;
                if("play".equals(action) && id>0) {
                    try{
                        startForegroundService(new Intent(Main.this,Player.class).setAction("play")
                                .putExtra("id",id).putExtra("ms",ms).putExtra("volume",volume));
                    }catch(IllegalStateException e){Toast.makeText(Main.this,"Reopen the player to start music.",Toast.LENGTH_LONG).show();}
                } else if(p!=null && p.hasSource(id)){
                    switch(action){
                        case "pause":p.pause(false);break;
                        case "seek":p.seek(ms);break;
                        case "volume":p.gain(volume);break;
                    }
                }
            });
        }
    }
    @Override public void onBackPressed(){
        screen.evaluateJavascript("window.tinyBack && window.tinyBack()",result->{
            if(!"true".equals(result))moveTaskToBack(true);
        });
    }
    @Override protected void onDestroy(){
        screen.removeJavascriptInterface("TinyAndroid");
        screen.destroy();work.shutdownNow();
        super.onDestroy();
    }
}

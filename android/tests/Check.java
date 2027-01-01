package io.github.kettlerunner.tinydancer;

import android.content.*;
import android.media.session.*;
import android.app.Notification;
import android.app.NotificationManager;
import android.os.*;
import android.net.Uri;
import android.provider.MediaStore;
import android.util.Log;
import android.webkit.*;
import java.nio.*;
import java.io.*;
import java.util.*;
import org.json.*;

// This activity only exists in the disposable .check build. Run on an empty emulator.
public final class Check extends Main {
    private int step, tries;
    private MediaController.TransportControls controls;
    private int originalId;
    private final List<Uri> scratch=new ArrayList<>();
    public void onCreate(Bundle state){
        super.onCreate(state);
        screen.setWebChromeClient(new WebChromeClient(){
            public boolean onConsoleMessage(ConsoleMessage m){
                Log.i("TinyCheck",m.message()+" "+m.sourceId()+":"+m.lineNumber());return true;
            }
        });
        screen.postDelayed(this::check,350);
    }
    private Uri fixture(String name) throws Exception {
        int rate=44100,n=rate*24;
        ByteBuffer b=ByteBuffer.allocate(n*2+44).order(ByteOrder.LITTLE_ENDIAN);
        b.put("RIFF".getBytes()).putInt(36+2*n).put("WAVEfmt ".getBytes()).putInt(16)
            .putShort((short)1).putShort((short)1).putInt(rate).putInt(rate*2).putShort((short)2)
            .putShort((short)16).put("data".getBytes()).putInt(2*n);
        Random r=new Random(404);
        for(int i=0;i<n;i++)b.putShort((short)(r.nextInt(256)-128));
        ContentValues v=new ContentValues();
        v.put("_display_name",name+".wav");v.put("mime_type","audio/wav");
        v.put("is_pending",1);
        ContentResolver resolver=getContentResolver();
        Uri uri=resolver.insert(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,v);
        scratch.add(uri);
        try(OutputStream stream=resolver.openOutputStream(uri)){stream.write(b.array());}
        v.clear();v.put("is_pending",0);resolver.update(uri,v,null,null);
        return uri;
    }
    private void check(){
        try{
            JSONObject s=new JSONObject(Player.state());
            if(++tries>100) throw new Exception("Timeout "+step+" "+s+" "+lib.status()+" "+lib.tracks().length());
            String js;
            switch(step){
                case 0:
                    js="!!document.querySelector('#begin') && document.body.dataset.panel==='player'";break;
                case 1:
                    fixture("Teenage Dirtbag");fixture("Second test");
                    lib.scan(scratch,false);
                    step++;again();return;
                case 2:
                    if(lib.status().getBoolean("busy")){again();return;}
                    JSONArray tracks=lib.tracks();
                    if(tracks.length()!=2 || !tracks.getJSONObject(0).has("vec"))
                        throw new Exception("Indexing failed "+tracks+" "+lib.status());
                    js="document.querySelector('[data-tab=library]').click();document.getElementById('rescan').click();true";break;
                case 3:
                    js="(()=>{const row=[...document.querySelectorAll('.song .track')].find(b=>b.title.includes('Teenage Dirtbag'));if(!row)return false;row.click();return true})()";break;
                case 4:
                    if(!s.optBoolean("playing")||s.optInt("ms")<500 || Player.current.bins().length()<1000){again();return;}
                    js="document.body.classList.contains('playing') && document.querySelector('#stage').dataset.venue==='gym' && +document.querySelector('#seek').value>0";break;
                case 5:
                    js="document.getElementById('play').click();true";break;
                case 6:
                    if(s.optBoolean("playing")){again();return;}
                    js="const seek=document.getElementById('seek');seek.value=10;seek.dispatchEvent(new Event('input'));document.getElementById('play').click();true";break;
                case 7:
                    if(s.optInt("ms")<10100 || !s.optBoolean("playing")){again();return;}
                    js="document.querySelector('[data-tab=discover]').click();!!document.querySelector('#dock')";break;
                case 8:
                    js="!!document.querySelector('#choices .track') && window.tinyBack()";break;
                case 9:
                    for(android.service.notification.StatusBarNotification entry:
                            getSystemService(NotificationManager.class).getActiveNotifications()){
                        MediaSession.Token token=entry.getNotification().extras.getParcelable(
                                Notification.EXTRA_MEDIA_SESSION, MediaSession.Token.class);
                        if(token!=null)controls=new MediaController(this,token).getTransportControls();
                    }
                    if(controls==null){again();return;}
                    originalId=s.getInt("id");
                    controls.pause();
                    step++;again();return;
                case 10:
                    if(s.optBoolean("playing")){again();return;}
                    controls.skipToNext();
                    step++;again();return;
                case 11:
                    if(!s.optBoolean("playing") || s.optInt("id")==originalId){again();return;}
                    js="document.querySelector('#title').textContent.includes('Second test')";break;
                case 12:
                    controls.skipToPrevious();
                    step++;again();return;
                case 13:
                    if(!s.optBoolean("playing") || s.optInt("id")!=originalId){again();return;}
                    js="document.querySelector('#stage').dataset.venue==='gym' && document.querySelector('#title').textContent.includes('Teenage Dirtbag')";break;
                default:
                    Log.i("TinyCheck","PASS local content URIs, PCM analysis, track list, stage, audio clock, pause, seek, resume, discovery, back and media session controls");
                    return;
            }
            screen.evaluateJavascript(js, result->{
                if("true".equals(result)){Log.i("TinyCheck","step "+step);step++;tries=0;}
                again();
            });
        }catch(Exception e){Log.e("TinyCheck","FAIL",e);}
    }
    private void again(){screen.postDelayed(this::check,300);}
    protected void onDestroy(){
        for(Uri u:scratch) getContentResolver().delete(u,null,null);
        super.onDestroy();
    }
}

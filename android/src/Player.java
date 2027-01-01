package io.github.kettlerunner.tinydancer;

import android.app.*;
import android.content.*;
import android.media.*;
import android.media.session.*;
import android.os.*;
import android.util.Base64;
import org.json.*;
import java.util.*;
import java.util.concurrent.*;

/** Native output owns the playhead, audio focus, lock screen and advance while the UI sleeps. */
public final class Player extends Service {
    static final String CHANNEL="music";
    static volatile Player current;
    private static long sequence;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final ExecutorService decoding=Executors.newSingleThreadExecutor();
    private Future<?> work;
    private volatile Spectrum spectrum, ahead;
    private int requested=-1;
    private MediaSession session;
    private MediaPlayer output;
    private AudioManager manager;
    private AudioFocusRequest focus;
    private Library lib;
    private JSONObject info;
    private int id, length;
    private volatile int position;
    private float volume=.65f;
    private boolean running,ready,wanted,resume,foreground;
    private long generation;
    private String problem="";
    private volatile String snapshot="{}";
    private final AudioAttributes audio=new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build();
    private final BroadcastReceiver unplug=new BroadcastReceiver(){
        public void onReceive(Context c,Intent i){pause(false);}
    };
    public IBinder onBind(Intent i){return null;}
    public void onCreate(){
        super.onCreate();
        lib=Library.get(this);
        getSystemService(NotificationManager.class).createNotificationChannel(
                new NotificationChannel(CHANNEL,"Music",NotificationManager.IMPORTANCE_LOW));
        manager=getSystemService(AudioManager.class);
        focus=new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(audio)
                .setOnAudioFocusChangeListener(change->{
                    if(change==AudioManager.AUDIOFOCUS_GAIN){if(resume)play();}
                    else if(change<0)pause(change!=AudioManager.AUDIOFOCUS_LOSS);
                },handler).build();
        session=new MediaSession(this,"Tiny Dancer");
        session.setCallback(new MediaSession.Callback(){
            public void onPlay(){play();}
            public void onPause(){pause(false);}
            public void onStop(){stop();}
            public void onSkipToNext(){advance(false);}
            public void onSkipToPrevious(){if(position>4000)seek(0);else load(lib.neighbour(id,false),0);}
            public void onSeekTo(long ms){seek((int)ms);}
        });
        IntentFilter f=new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        if(Build.VERSION.SDK_INT>=33) registerReceiver(unplug,f,Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(unplug,f);
        current=this;
        handler.post(tick);
    }
    public int onStartCommand(Intent i,int flags,int startId) {
        if(i==null){stop();return START_NOT_STICKY;}
        String action=i.getAction();
        if("play".equals(action)){
            volume=i.getFloatExtra("volume",.65f);
            int source=i.getIntExtra("id",0);
            int offset=i.getIntExtra("ms",0);
            if(source!=id||output==null) load(source,offset);
            else {if(Math.abs(position-offset)>700)seek(offset);play();}
        }else if("toggle".equals(action)){if(wanted)pause(false);else play();}
        else if("next".equals(action))advance(false);
        else if("prev".equals(action)){if(position>4000)seek(0);else load(lib.neighbour(id,false),0);}
        else if("stop".equals(action))stop();
        return START_NOT_STICKY;
    }
    private PendingIntent action(String a) {
        return PendingIntent.getService(this,0,new Intent(this,Player.class).setAction(a),
                PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
    }
    private void publish(){
        if(info==null)return;
        long actions=PlaybackState.ACTION_PLAY|PlaybackState.ACTION_PAUSE|PlaybackState.ACTION_PLAY_PAUSE|
                PlaybackState.ACTION_STOP|PlaybackState.ACTION_SEEK_TO|PlaybackState.ACTION_SKIP_TO_NEXT|PlaybackState.ACTION_SKIP_TO_PREVIOUS;
        session.setPlaybackState(new PlaybackState.Builder().setActions(actions)
                .setState(running?PlaybackState.STATE_PLAYING:wanted?PlaybackState.STATE_BUFFERING:PlaybackState.STATE_PAUSED,
                        position,running?1f:0f).build());
        Notification n=new Notification.Builder(this,CHANNEL)
                .setContentTitle(info.optString("title")).setContentText(info.optString("artist"))
                .setSmallIcon(android.R.drawable.ic_media_play).setOnlyAlertOnce(true)
                .setContentIntent(PendingIntent.getActivity(this,0,new Intent(this,Main.class)
                        .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP),PendingIntent.FLAG_IMMUTABLE))
                .setDeleteIntent(action("stop")).setOngoing(wanted)
                .addAction(android.R.drawable.ic_media_previous,"Previous",action("prev"))
                .addAction(wanted?android.R.drawable.ic_media_pause:android.R.drawable.ic_media_play,wanted?"Pause":"Play",action("toggle"))
                .addAction(android.R.drawable.ic_media_next,"Next",action("next"))
                .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0,1,2))
                .build();
        if(wanted && !foreground){startForeground(404,n);foreground=true;}
        else getSystemService(NotificationManager.class).notify(404,n);
        if(!wanted && foreground){stopForeground(STOP_FOREGROUND_DETACH);foreground=false;}
        snapshot();
    }
    private void load(int source,int offset){
        clear();
        id=source;position=Math.max(0,offset);generation=++sequence;
        wanted=true;resume=false;problem="";
        try{
            info=new JSONObject(lib.field(id,"info"));
            length=(int)(info.optDouble("duration")*1000);
            session.setMetadata(new MediaMetadata.Builder()
                    .putString(MediaMetadata.METADATA_KEY_TITLE,info.optString("title"))
                    .putString(MediaMetadata.METADATA_KEY_ARTIST,info.optString("artist"))
                    .putString(MediaMetadata.METADATA_KEY_ALBUM,info.optString("album"))
                    .putLong(MediaMetadata.METADATA_KEY_DURATION,length).build());
            session.setActive(true);publish();
            output=new MediaPlayer();
            output.setAudioAttributes(audio);
            output.setWakeMode(this,PowerManager.PARTIAL_WAKE_LOCK);
            output.setOnErrorListener((p,x,y)->{if(p==output)fail();return true;});
            output.setOnCompletionListener(p->{if(p==output)advance(true);});
            output.setOnPreparedListener(p->{
                if(p!=output)return;
                ready=true;length=p.getDuration();
                if(position>0 && position<length)p.seekTo(position,MediaPlayer.SEEK_CLOSEST);
                if(wanted)play();
            });
            output.setDataSource(this,lib.uri(id));
            output.prepareAsync();
            request(position,false);
        }catch(Exception e){fail();}
    }
    private void request(int ms,boolean next){
        int start=Math.max(0,ms-200);
        if(work!=null && !work.isDone())work.cancel(true);
        final int track=id;
        final long serial=generation;
        requested=ms;
        work=decoding.submit(()->{
            try {
                Spectrum s=Spectrum.decode(this,lib.uri(track),start,16000,true);
                if(Thread.currentThread().isInterrupted())return;
                handler.post(()->{
                    if(serial!=generation||current!=this||requested!=ms||output==null)return;
                    if(next)ahead=s;else spectrum=s;
                });
            } catch(Exception ignored) { /* Native playback is still useful without a visualizer. */ }
        });
    }
    String bins(){
        Spectrum s=spectrum;
        if(s==null)return "";
        byte[] row=s.frame(position);
        return row==null?"":s.rate+":"+Base64.encodeToString(row,Base64.NO_WRAP);
    }
    boolean hasSource(int source){return id==source;}
    private void play(){
        if(output==null){if(id>0)load(id,position);else stop();return;}
        wanted=true;resume=false;problem="";
        try{
            publish();
            if(!ready)return;
            if(manager.requestAudioFocus(focus)!=AudioManager.AUDIOFOCUS_REQUEST_GRANTED){
                problem="Audio is busy. Tap play to try again.";pause(false);return;
            }
            output.setVolume(volume,volume);output.start();running=true;publish();
        }catch(Exception e){fail();}
    }
    void pause(boolean transientLoss){
        resume=transientLoss && (resume||wanted);
        if(running && ready)output.pause();
        wanted=running=false;
        if(!transientLoss)manager.abandonAudioFocusRequest(focus);
        remember();publish();
    }
    void seek(int ms){
        position=Math.max(0,Math.min(ms,length));
        if(ready)output.seekTo(position,MediaPlayer.SEEK_CLOSEST);
        if(spectrum==null||position<spectrum.from||position>=spectrum.from+15800){
            spectrum=ahead=null;request(position,false);
        }
        publish();
    }
    void gain(float v){
        volume=Math.max(0,Math.min(1,v));
        if(ready)output.setVolume(volume,volume);
    }
    private void advance(boolean ended){
        try{
            JSONObject state=new JSONObject(lib.prefs.getString("player","{}"));
            int target=ended && state.optBoolean("repeat")?id:0;
            JSONArray q=state.optJSONArray("queue");
            while(target==0 && q!=null && q.length()>0){
                int candidate=q.optInt(0);q.remove(0);
                if(lib.field(candidate,"uri")!=null)target=candidate;
            }
            if(target==0)target=lib.next(id,state.optBoolean("shuffle"));
            if(target==0&&!ended)target=lib.neighbour(id,true);
            state.put("position",0).put("id",target==0?id:target);
            lib.prefs.edit().putString("player",state.toString()).apply();
            if(target==0){position=0;pause(false);clear();stop();return;}
            load(target,0);
        }catch(Exception e){fail();}
    }
    private void remember(){
        if(id<1)return;
        try{
            JSONObject old=new JSONObject(lib.prefs.getString("player","{}"));
            if(old.optInt("id",id)==id)
                lib.prefs.edit().putString("player",old.put("id",id).put("position",position/1000.).toString()).apply();
        }catch(Exception ignored){}
    }
    private void snapshot(){
        try{
            snapshot=new JSONObject().put("serial",generation).put("id",id).put("ms",position)
                    .put("playing",running).put("waiting",wanted&&!running).put("error",problem).toString();
        }catch(Exception ignored){}
    }
    static String state(){Player p=current;return p==null?"{}":p.snapshot;}
    private int ticks;
    private final Runnable tick=new Runnable(){
        public void run(){
            if(running && ready){
                try{
                    position=output.getCurrentPosition();
                    if(ahead!=null && position>=ahead.from+120){spectrum=ahead;ahead=null;}
                    if(spectrum!=null && ahead==null && position>spectrum.from+12000 &&
                            spectrum.from+15700<length && requested<spectrum.from+10000)
                        request(spectrum.from+15800,true);
                    if(++ticks%160==0)remember();
                    snapshot();
                }catch(IllegalStateException ignored){}
            }
            handler.postDelayed(this,running?32:240);
        }
    };
    private void fail(){
        problem="Cannot play this track. Re-select the file or try another format.";
        clear();wanted=false;resume=false;manager.abandonAudioFocusRequest(focus);
        snapshot();if(foreground){stopForeground(STOP_FOREGROUND_REMOVE);foreground=false;}
        session.setActive(false);
        if(info==null)stopSelf();
    }
    private void clear(){
        if(work!=null)work.cancel(true);
        spectrum=ahead=null;requested=-1;
        if(output!=null){output.release();output=null;}
        ready=running=false;
    }
    private void stop(){
        remember();clear();wanted=false;
        stopForeground(STOP_FOREGROUND_REMOVE);
        getSystemService(NotificationManager.class).cancel(404);
        stopSelf();
    }
    public void onTaskRemoved(Intent intent){if(!wanted)stop();}
    public void onDestroy(){
        if(current==this)current=null;
        remember();clear();handler.removeCallbacksAndMessages(null);
        decoding.shutdownNow();unregisterReceiver(unplug);
        manager.abandonAudioFocusRequest(focus);
        session.release();getSystemService(NotificationManager.class).cancel(404);
        super.onDestroy();
    }
}

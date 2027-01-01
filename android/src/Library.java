package io.github.kettlerunner.tinydancer;

import android.content.*;
import android.database.Cursor;
import android.database.sqlite.*;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import android.provider.OpenableColumns;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;
import org.json.*;

/** One device-local index. Only persistable, explicitly picked documents are roots. */
final class Library extends SQLiteOpenHelper {
    private static Library instance;
    static synchronized Library get(Context c) {
        if (instance == null) instance = new Library(c.getApplicationContext());
        return instance;
    }
    final Context app;
    final SharedPreferences prefs;
    private final ExecutorService scanner = Executors.newSingleThreadExecutor();
    private final AtomicInteger pending = new AtomicInteger();
    private final AtomicInteger revision = new AtomicInteger();
    private volatile int skipped;
    private volatile String error = "";

    private Library(Context c) {
        super(c,"records.db",null,1);
        app=c;
        prefs=c.getSharedPreferences("stage",0);
        setWriteAheadLoggingEnabled(true);
    }
    public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE roots(uri TEXT PRIMARY KEY,tree INTEGER)");
        db.execSQL("CREATE TABLE tracks(id INTEGER PRIMARY KEY AUTOINCREMENT,uri TEXT UNIQUE,root TEXT,stamp TEXT,info TEXT,liked INTEGER DEFAULT 0,passed INTEGER DEFAULT 0,plays INTEGER DEFAULT 0,available INTEGER DEFAULT 1)");
    }
    public void onUpgrade(SQLiteDatabase db,int from,int to) { throw new IllegalStateException(); }

    JSONObject status() throws Exception {
        return new JSONObject().put("busy", pending.get()>0).put("revision",revision.get())
                .put("skipped",skipped).put("missing",0).put("error",error);
    }
    JSONArray tracks() throws Exception {
        JSONArray all = new JSONArray();
        try (Cursor c = getReadableDatabase().rawQuery("SELECT id,info,liked,passed,plays FROM tracks WHERE available=1 ORDER BY id",null)) {
            while (c.moveToNext()) all.put(new JSONObject(c.getString(1)).put("id",c.getInt(0))
                    .put("liked",c.getInt(2)).put("passed",c.getInt(3)).put("plays",c.getInt(4)));
        }
        return all;
    }
    String field(int id,String column) {
        try (Cursor c = getReadableDatabase().rawQuery("SELECT "+column+" FROM tracks WHERE available=1 AND id=?",new String[]{""+id})) {
            return c.moveToFirst()?c.getString(0):null;
        }
    }
    Uri uri(int id) {
        String u=field(id,"uri");
        if(u==null) throw new IllegalArgumentException();
        return Uri.parse(u);
    }
    void rate(int id,String action) {
        String set;
        switch(action) {
            case "like": set="liked=1,passed=0";break;
            case "unlike": set="liked=0";break;
            case "pass": set="passed=1,liked=0";break;
            case "undo": set="passed=0";break;
            case "play": set="plays=plays+1";break;
            default: throw new IllegalArgumentException();
        }
        getWritableDatabase().execSQL("UPDATE tracks SET "+set+" WHERE id=?",new Object[]{id});
    }
    int next(int id,boolean shuffle) {
        String query = shuffle ? "SELECT id FROM tracks WHERE available=1 AND passed=0 AND id<>? ORDER BY RANDOM() LIMIT 1"
                               : "SELECT id FROM tracks WHERE available=1 AND id>? ORDER BY id LIMIT 1";
        try(Cursor c=getReadableDatabase().rawQuery(query,new String[]{""+id})) {return c.moveToFirst()?c.getInt(0):0;}
    }
    int neighbour(int id,boolean forward) {
        String query="SELECT id FROM tracks WHERE available=1 ORDER BY (id"+(forward?">":"<")+"?) DESC,id "+(forward?"ASC":"DESC")+" LIMIT 1";
        try(Cursor c=getReadableDatabase().rawQuery(query,new String[]{""+id})){return c.moveToFirst()?c.getInt(0):0;}
    }
    void scan(List<Uri> selected, boolean tree) {
        pending.incrementAndGet();
        scanner.execute(()->{
            skipped=0;error="";
            try {
                SQLiteDatabase db=getWritableDatabase();
                Map<String,Boolean> roots=new LinkedHashMap<>();
                if(selected.isEmpty()) {
                    try(Cursor c=db.rawQuery("SELECT uri,tree FROM roots",null)){
                        while(c.moveToNext()) roots.put(c.getString(0),c.getInt(1)!=0);
                    }
                } else for(Uri u:selected) {
                    if(!"content".equals(u.getScheme())) continue;
                    roots.put(u.toString(),tree);
                    db.execSQL("INSERT OR IGNORE INTO roots VALUES(?,?)",new Object[]{u.toString(),tree?1:0});
                }
                ArrayList<Integer> analysis=new ArrayList<>();
                for(Map.Entry<String,Boolean> entry:roots.entrySet()) {
                    String root=entry.getKey();
                    Uri u=Uri.parse(root);
                    Set<String> seen=new HashSet<>();
                    try {
                        if(entry.getValue()) walk(u,seen,analysis);
                        else {
                            try(Cursor c=app.getContentResolver().query(u,new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE},null,null,null)) {
                                if(c==null||!c.moveToFirst()) throw new IllegalStateException();
                                index(u,root,c.getString(0),""+c.getLong(1),seen,analysis);
                            }
                        }
                        ArrayList<Integer> missing=new ArrayList<>();
                        try(Cursor c=db.rawQuery("SELECT id,uri FROM tracks WHERE root=?",new String[]{root})){
                            while(c.moveToNext()) if(!seen.contains(c.getString(1))) missing.add(c.getInt(0));
                        }
                        for(int id:missing) db.execSQL("UPDATE tracks SET available=0 WHERE id=?",new Object[]{id});
                    } catch(Exception e) {
                        skipped++;
                        error="Some music is unavailable. Reconnect the folder or select it again.";
                    }
                }
                revision.incrementAndGet();
                for(int id:analysis) {
                    if(pending.get()>1) break;
                    try {
                        JSONObject info=new JSONObject(field(id,"info"));
                        int at=(int)Math.min(30000,info.optDouble("duration")*230);
                        Spectrum s=Spectrum.decode(app,uri(id),at,15000,false);
                        s.describe(info);
                        db.execSQL("UPDATE tracks SET info=? WHERE id=?",new Object[]{info.toString(),id});
                        revision.incrementAndGet();
                    }catch(Exception ignored) { /* unsupported decoder leaves the file playable by metadata */ }
                }
            }catch(Exception e){error="Indexing stopped. Try Rescan.";}
            finally {revision.incrementAndGet();pending.decrementAndGet();}
        });
    }
    private void walk(Uri tree,Set<String> seen,List<Integer> analysis) {
        ArrayDeque<String> dirs=new ArrayDeque<>();
        Set<String> visited=new HashSet<>();
        dirs.add(DocumentsContract.getTreeDocumentId(tree));
        while(!dirs.isEmpty()) {
            String dir=dirs.remove();
            if(!visited.add(dir)) continue;
            Uri children=DocumentsContract.buildChildDocumentsUriUsingTree(tree,dir);
            String[] cols={Document.COLUMN_DOCUMENT_ID,Document.COLUMN_MIME_TYPE,Document.COLUMN_DISPLAY_NAME,Document.COLUMN_SIZE,Document.COLUMN_LAST_MODIFIED};
            try(Cursor c=app.getContentResolver().query(children,cols,null,null,null)){
                if(c==null) throw new IllegalStateException();
                while(c.moveToNext()) {
                    String id=c.getString(0), type=c.getString(1), name=c.getString(2);
                    if(Document.MIME_TYPE_DIR.equals(type)) dirs.add(id);
                    else if((type!=null && type.startsWith("audio/")) ||
                            (name!=null && name.matches("(?i).*\\.(flac|wav|mp3|m4a|aac|opus|ogg)$"))) {
                        Uri uri=DocumentsContract.buildDocumentUriUsingTree(tree,id);
                        index(uri,tree.toString(),name,c.getLong(3)+":"+c.getLong(4),seen,analysis);
                    }
                }
            }
        }
    }
    private void index(Uri uri,String root,String name,String stamp,Set<String> seen,List<Integer> analysis) {
        String key=uri.toString();
        if(!seen.add(key)) return;
        SQLiteDatabase db=getWritableDatabase();
        try(Cursor c=db.rawQuery("SELECT id,stamp,info FROM tracks WHERE uri=?",new String[]{key})){
            if(c.moveToFirst() && stamp.equals(c.getString(1))) {
                db.execSQL("UPDATE tracks SET available=1 WHERE uri=?",new Object[]{key});
                if(!c.getString(2).contains("\"vec\"")) analysis.add(c.getInt(0));
                return;
            }
        }
        MediaMetadataRetriever reader=new MediaMetadataRetriever();
        try {
            reader.setDataSource(app,uri);
            long duration=Long.parseLong(reader.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION));
            String fallback=name==null?"Untitled":name.replaceFirst("\\.[^.]+$","");
            JSONObject info=new JSONObject().put("title",tag(reader,MediaMetadataRetriever.METADATA_KEY_TITLE,fallback))
                    .put("artist",tag(reader,MediaMetadataRetriever.METADATA_KEY_ARTIST,"Unknown artist"))
                    .put("album",tag(reader,MediaMetadataRetriever.METADATA_KEY_ALBUM,"Unknown album"))
                    .put("genre",tag(reader,MediaMetadataRetriever.METADATA_KEY_GENRE,"Untagged"))
                    .put("duration",duration/1000.);
            ContentValues v=new ContentValues();
            v.put("uri",key);v.put("root",root);v.put("info",info.toString());v.put("stamp",stamp);v.put("available",1);
            if(db.update("tracks",v,"uri=?",new String[]{key})==0) db.insertOrThrow("tracks",null,v);
            try(Cursor cur=db.rawQuery("SELECT id FROM tracks WHERE uri=?",new String[]{key})){
                if(cur.moveToFirst()) analysis.add(cur.getInt(0));
            }
            revision.incrementAndGet();
        }catch(Exception e){skipped++;}
        finally{ try{reader.release();}catch(Exception ignored){} }
    }
    private static String tag(MediaMetadataRetriever r,int key,String other) {
        String v=r.extractMetadata(key);
        return v==null||v.trim().isEmpty()?other:v.substring(0,Math.min(300,v.length())).trim();
    }
    JSONObject rehearse(int id) throws Exception {
        if(pending.get()>0) throw new IllegalStateException();
        String stamp=field(id,"stamp");
        JSONObject info=new JSONObject(field(id,"info"));
        if(info.getDouble("duration")>1200) throw new IllegalArgumentException();
        JSONArray sections=Spectrum.decode(app,uri(id),0,1200000,false).sections();
        info.put("sections",sections);
        ContentValues v=new ContentValues();v.put("info",info.toString());
        if(getWritableDatabase().update("tracks",v,"id=? AND stamp=?",new String[]{""+id,stamp})!=1) throw new IllegalStateException();
        return new JSONObject().put("sections",sections);
    }
}

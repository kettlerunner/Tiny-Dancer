package io.github.kettlerunner.tinydancer;

import android.content.Context;
import android.media.*;
import android.net.Uri;
import java.nio.*;
import java.util.*;
import org.json.*;

/** Decode local audio separately from the output device. No microphone or output capture. */
final class Spectrum {
    static final int N=2048, HOP=40;
    private static final double[] window=new double[N], cs=new double[N/2], sn=new double[N/2];
    static {
        for(int i=0;i<N;i++) {
            double a=2*Math.PI*i/N;
            window[i]=.42-.5*Math.cos(a)+.08*Math.cos(2*a);
            if(i<N/2){cs[i]=Math.cos(a);sn[i]=-Math.sin(a);}
        }
    }
    final int from;
    int rate=44100;
    final byte[][] frames;
    final double[] envelope;
    private final double[] signal=new double[N], re=new double[N], im=new double[N], bands=new double[7];
    private int at, n, last=-1;
    private double brightness,level,level2;

    Spectrum(int start,int length,boolean live) {
        from=start;
        int size=length/HOP+2;
        frames=live?new byte[size][]:null;
        envelope=new double[size];
    }
    static Spectrum decode(Context app,Uri uri,int start,int length,boolean live) throws Exception {
        Spectrum s=new Spectrum(start,length,live);
        MediaExtractor input=new MediaExtractor();
        MediaCodec codec=null;
        try {
            input.setDataSource(app,uri,null);
            int audio=-1;
            for(int i=0;i<input.getTrackCount();i++){
                String mime=input.getTrackFormat(i).getString(MediaFormat.KEY_MIME);
                if(mime!=null && mime.startsWith("audio/")){audio=i;break;}
            }
            if(audio<0) throw new IllegalArgumentException();
            input.selectTrack(audio);
            MediaFormat fmt=input.getTrackFormat(audio);
            s.rate=fmt.getInteger(MediaFormat.KEY_SAMPLE_RATE);
            int channels=fmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
            if(start>0) input.seekTo(Math.max(0,start-120)*1000L,MediaExtractor.SEEK_TO_PREVIOUS_SYNC);
            if("audio/raw".equals(fmt.getString(MediaFormat.KEY_MIME))){
                ByteBuffer b=ByteBuffer.allocateDirect(262144).order(ByteOrder.nativeOrder());
                boolean floats=fmt.containsKey(MediaFormat.KEY_PCM_ENCODING) &&
                    fmt.getInteger(MediaFormat.KEY_PCM_ENCODING)==AudioFormat.ENCODING_PCM_FLOAT;
                while(!Thread.currentThread().isInterrupted()){
                    b.clear();
                    int size=input.readSampleData(b,0);
                    if(size<=0)break;
                    b.position(0);b.limit(size);
                    if(s.samples(b,channels,floats,input.getSampleTime(),length)||!input.advance())break;
                }
                return s;
            }
            codec=MediaCodec.createDecoderByType(fmt.getString(MediaFormat.KEY_MIME));
            codec.configure(fmt,null,null,0);codec.start();
            MediaCodec.BufferInfo info=new MediaCodec.BufferInfo();
            boolean end=false,floats=false;
            int idle=0;
            while(!Thread.currentThread().isInterrupted() && idle<300) {
                if(!end){
                    int i=codec.dequeueInputBuffer(4000);
                    if(i>=0){
                        ByteBuffer buf=codec.getInputBuffer(i);buf.clear();
                        int size=input.readSampleData(buf,0);
                        if(size<0 || input.getSampleTime()>(start+length+200)*1000L){
                            codec.queueInputBuffer(i,0,0,0,MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                            end=true;
                        } else {
                            codec.queueInputBuffer(i,0,size,input.getSampleTime(),0);
                            input.advance();
                        }
                    }
                }
                int out=codec.dequeueOutputBuffer(info,4000);
                if(out==MediaCodec.INFO_OUTPUT_FORMAT_CHANGED){
                    fmt=codec.getOutputFormat();s.rate=fmt.getInteger(MediaFormat.KEY_SAMPLE_RATE);
                    channels=fmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
                    floats=fmt.containsKey(MediaFormat.KEY_PCM_ENCODING) &&
                            fmt.getInteger(MediaFormat.KEY_PCM_ENCODING)==AudioFormat.ENCODING_PCM_FLOAT;
                }
                if(out<0){ idle++;continue; }
                idle=0;
                if(info.size>0 && channels>0 && s.rate>0){
                    ByteBuffer b=codec.getOutputBuffer(out).order(ByteOrder.nativeOrder());
                    b.position(info.offset);b.limit(info.offset+info.size);
                    if(s.samples(b,channels,floats,info.presentationTimeUs,length))return s;
                }
                codec.releaseOutputBuffer(out,false);
                if((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM)!=0) break;
            }
        } finally {
            if(codec!=null) codec.release();
            input.release();
        }
        return s;
    }
    private boolean samples(ByteBuffer b,int channels,boolean floats,long time,int length){
        if(channels<1 || rate<1)throw new IllegalArgumentException();
        int stride=channels*(floats?4:2);
        for(int sample=0;b.remaining()>=stride;sample++){
            double v=0;
            for(int ch=0;ch<channels;ch++) v+=floats?b.getFloat():b.getShort()/32768.;
            signal[at++ & (N-1)]=v/channels;
            int ms=(int)(time/1000)+sample*1000/rate-from;
            if(ms>=length)return true;
            if(ms>=0 && ms/HOP>last && at>=N)transform(ms/HOP);
        }
        return false;
    }
    private void transform(int index) {
        last=index;
        double sum=0;
        for(int i=0;i<N;i++){
            double x=signal[(at+i)&(N-1)];
            sum+=x*x;
            re[Integer.reverse(i)>>>21]=x*window[i];
        }
        Arrays.fill(im,0);
        for(int len=2;len<=N;len*=2){
            int half=len/2;
            for(int i=0;i<N;i+=len) for(int j=i,k=0;j<i+half;j++,k+=N/len){
                int x=j+half;
                double a=re[x]*cs[k]-im[x]*sn[k], b=re[x]*sn[k]+im[x]*cs[k];
                re[x]=re[j]-a;im[x]=im[j]-b;re[j]+=a;im[j]+=b;
            }
        }
        byte[] bins=frames==null?null:new byte[N/2];
        double total=0, weighted=0;
        for(int i=1;i<N/2;i++) {
            double p=(re[i]*re[i]+im[i]*im[i])/(N*N);
            int hz=i*rate/N;
            if(bins!=null) bins[i]=(byte)Math.max(0,Math.min(255,(100+10*Math.log10(p+1e-12))*255/70));
            bands[hz<110?0:hz<250?1:hz<500?2:hz<1000?3:hz<2000?4:hz<5000?5:6]+=p;
            weighted+=p*hz;total+=p;
        }
        if(frames!=null)frames[index]=bins;
        brightness+=weighted/(total+1e-10);
        double rms=Math.sqrt(sum/N);
        envelope[index]=Math.log1p(rms*60);
        level+=rms;level2+=rms*rms;n++;
    }
    byte[] frame(int ms) {
        int i=(ms-from)/HOP;
        return i>=0 && i<frames.length ? frames[i] : null;
    }
    void describe(JSONObject t) throws Exception {
        if(n<2) return;
        double light=Math.min(1,brightness/n/2200), mean=level/n;
        double spread=Math.min(1,Math.sqrt(Math.max(0,level2/n-mean*mean))/(mean+1e-6));
        double best=0;
        int bpm=0;
        for(int lag=8;lag<=24;lag++){
            double cross=0,power=0;
            for(int i=lag+1;i<=last;i++){
                double x=Math.max(0,envelope[i]-envelope[i-1]);
                double y=Math.max(0,envelope[i-lag]-envelope[i-lag-1]);
                cross+=x*y;power+=(x*x+y*y)*.5;
            }
            double score=cross/(power+1e-9);
            if(score>best){best=score;bpm=(int)Math.round(1500./lag);}
        }
        if(best<.16) bpm=0;
        double drive=Math.min(1,.65*Math.min(mean,.35)+.30*best+.45*light+.17*Math.min(1,bpm/145.));
        double total=1e-10;for(double v:bands)total+=v;
        JSONArray vec=new JSONArray();
        for(double v:bands)vec.put(Math.sqrt(v/total));
        vec.put(light).put(spread).put(drive).put(best).put(bpm/200.);
        String group=light<.38&&drive<.56?"Warm & open":drive>.61?"Bright & driving":
                best>.26?"Lift & swing":(bands[3]+bands[4])/total>.35?"Midrange grit":"Warm & open";
        t.put("sound",group).put("bpm",bpm).put("energy",drive).put("vec",vec);
    }
    JSONArray sections() throws JSONException {
        JSONArray out=new JSONArray();
        if(n<25) return out;
        double[] ordered=Arrays.copyOf(envelope,last+1);
        Arrays.sort(ordered);
        double lo=ordered[(int)(last*.12)],hi=ordered[(int)(last*.88)];
        if(hi-lo<.32) return out;
        for(int k=0;k<8;k++){
            double a=0,b=0,threshold=(lo+hi)/2;
            int ca=0,cb=0;
            for(double value:ordered) if(value>threshold){b+=value;cb++;}else{a+=value;ca++;}
            if(ca==0||cb==0) break;
            lo=a/ca;hi=b/cb;
        }
        int start=-1,end=-1;
        for(int i=0;i<=last+14 && out.length()<256;i++){
            if(i<=last && envelope[i]>(lo+hi)/2){if(start<0)start=i;end=i;}
            if(start>=0 && i-end>12){
                if(end-start>=17)out.put(new JSONArray().put(start*.04).put((end+1)*.04));
                start=-1;
            }
        }
        return out;
    }
}

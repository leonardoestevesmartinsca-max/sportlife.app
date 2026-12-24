"""Render the original silent SportLife exercise illustrations (Pillow + FFmpeg)."""
import math
from pathlib import Path
import subprocess

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1] / "public" / "assets" / "exercises"
WIDTH, HEIGHT, FPS = 480, 270, 20
FLOOR = 239
REST = [(240,55),(240,107),(240,148),(222,106),(213,132),(214,158),
        (258,106),(267,132),(266,158),(230,150),(226,190),(225,233),
        (250,150),(254,190),(255,233)]

def pose(key,t):
    p=REST.copy()
    wave=(1-math.cos(2*math.pi*t))/2
    side=math.sin(2*math.pi*t)
    wall=False
    if key=="st1-1":
        # Shoulder circles in three-quarter view, hands loosely following.
        offset=math.sin(2*math.pi*t)*4
        lift=math.cos(2*math.pi*t)*7
        for i in (3,4,5,6,7,8):
            x,y=p[i];p[i]=(x+offset,y+lift*(1 if i in (3,6) else .6))
    elif key=="st1-2":
        for k,a in [(9,max(0,side)),(12,max(0,-side))]:
            x=p[k][0];p[k+1]=(x+(-13 if k==9 else 13)*a,190-31*a)
            p[k+2]=(x+(-12 if k==9 else 12)*a,233-20*a)
        p[5]=(212,158+12*side);p[8]=(268,158-12*side)
    elif key=="st1-3":
        wall=True;p[8]=(304,115);p[7]=(277,111)
        p[13]=(270,181);p[14]=(272+9*side,209+9*math.cos(2*math.pi*t))
    elif key=="st2-1":
        wall=True
        p[:3]=[(248+8*wave,57),(248+7*wave,110),(235,151)]
        p[6]=(263+6*wave,108);p[7]=(284+5*wave,118);p[8]=(307,112)
        p[9:]=[(226,151),(206,192),(186,233),(244,151),(263+7*wave,190),(274,233)]
    elif key=="st2-2":
        wall=True;p[7]=(282,101);p[8]=(306,104)
        p[10]=(221,190);p[11]=(218+33*wave,233-58*wave);p[5]=(214+29*wave,158+17*wave)
    elif key=="st3-1":
        p[4]=(213-26*wave,130-22*wave);p[5]=(226-54*wave,138-25*wave)
        p[7]=(267+26*wave,130-22*wave);p[8]=(254+54*wave,138-25*wave)
    elif key=="st3-2":
        x=19*side
        for i in range(9):
            a,b=p[i];p[i]=(a+x*(1 if i==0 else .72),b+abs(x)*.16)
    elif key=="st3-3":
        p[4]=(202,133);p[7]=(278,133)
        p[5]=(185,133+13*side);p[8]=(295,133+13*side)
    elif key=="st4-1":
        wall=True
        for i in range(len(p)):
            x,y=p[i];p[i]=(x,y-wave*(7 if i<6 or i>=9 else 6))
        p[7]=(280,116);p[8]=(307,114)
    elif key=="st4-2":
        shift=27*side
        for i in range(9):
            x,y=p[i];p[i]=(x+shift,y)
        p[9]=(230+shift,150);p[12]=(250+shift,150)
        p[10]=(226+15*side,190);p[13]=(254+15*side,190)
        p[11]=(225+max(0,side)*13+min(0,side)*37,233)
        p[14]=(255+max(0,side)*37+min(0,side)*13,233)
    elif key=="st4-3":
        p[13]=(269,189);p[14]=(255+32*wave,233-2*wave)
        p[10]=(219,190);p[11]=(225-15*(1-wave),233)
    return p,wall

def draw_frame(key,t):
    p,wall=pose(key,t)
    im=Image.new("RGB",(WIDTH,HEIGHT),"#111418")
    d=ImageDraw.Draw(im)
    d.rounded_rectangle((130,16,350,254),radius=20,fill="#191e23",outline="#313943")
    d.ellipse((151,225,330,252),fill="#222a32")
    d.line((153,FLOOR,328,FLOOR),fill="#53606a",width=2)
    if wall:
        d.rounded_rectangle((308,89,315,FLOOR),radius=3,fill="#727e83")
    skin="#c89278"
    for nodes in ((9,10,11),(12,13,14)):
        d.line([p[i] for i in nodes],fill="#606e92",width=20,joint="curve")
        x,y=p[nodes[-1]]
        d.rounded_rectangle((x-8,y-4,x+15,y+6),radius=5,fill="#e7ecec")
    for nodes in ((3,4,5),(6,7,8)):
        d.line([p[i] for i in nodes],fill=skin,width=13,joint="curve")
        x,y=p[nodes[-1]];d.ellipse((x-6,y-6,x+6,y+6),fill=skin)
    tx,ty=p[1];hx,hy=p[2]
    d.polygon([(tx-22,ty-6),(tx+22,ty-6),(tx+14,ty+18),(hx+20,hy+4),(hx-20,hy+4),(tx-14,ty+18)],fill="#c6f432")
    d.line((tx,ty-3,p[0][0],p[0][1]+12),fill=skin,width=13)
    x,y=p[0]
    d.ellipse((x-18,y-21,x+18,y+13),fill="#382a28")
    d.ellipse((x+9,y-27,x+23,y-12),fill="#382a28")
    d.ellipse((x-14,y-15,x+14,y+15),fill=skin)
    return im

if __name__=="__main__":
    ROOT.mkdir(parents=True,exist_ok=True)
    counts=(3,2,3,3)
    for number,count in enumerate(counts,1):
        for move in range(1,count+1):
            key=f"st{number}-{move}"
            path=ROOT/f"{key}-feminine.mp4"
            with subprocess.Popen(["ffmpeg","-y","-loglevel","error","-f","rawvideo","-pix_fmt","rgb24","-s",
                f"{WIDTH}x{HEIGHT}","-r",str(FPS),"-i","-","-an","-c:v","libx264","-crf","29","-pix_fmt","yuv420p",
                "-movflags","+faststart",str(path)],stdin=subprocess.PIPE) as ff:
                for frame in range(FPS*8):
                    ff.stdin.write(draw_frame(key,(frame%80)/80).tobytes())
                ff.stdin.close()
                if ff.wait()!=0:raise RuntimeError(f"Failed to encode {key}")

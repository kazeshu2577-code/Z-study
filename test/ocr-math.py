"""Offline local OCR regression using synthetic typeset glyphs, no personal documents."""
import os,sys,subprocess,json,pathlib
from PIL import Image,ImageDraw,ImageFont
root=pathlib.Path(__file__).resolve().parent.parent
fixtures=root/'build'/'test-profile'/'ocr-fixtures'
fixtures.mkdir(parents=True,exist_ok=True)
font=ImageFont.truetype(os.environ['WINDIR']+'/Fonts/timesi.ttf',70)
worker=fixtures/'math_ocr_worker.py'
worker.write_bytes((root/'electron'/'math_ocr_worker.py').read_bytes())
env=dict(os.environ,HF_HUB_OFFLINE="1",PYTHONUTF8="1",PYTHONDONTWRITEBYTECODE="1")
p=subprocess.Popen([sys.executable,str(worker)],env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,encoding='utf-8',text=True)
try:
 print(p.stdout.readline().strip(),flush=True)
 for i,s in enumerate(['α','β','π','θ','α + β','∑','English text']):
  box=font.getbbox(s)
  im=Image.new('RGB',(box[2]-box[0]+38,box[3]-box[1]+32),'white')
  ImageDraw.Draw(im).text((19-box[0],16-box[1]),s,fill='black',font=font)
  f=fixtures/(str(i)+'.png')
  im.save(f)
  p.stdin.write(json.dumps(dict(id=str(i),mode='formula' if i<6 else 'area',image=str(f)))+'\n')
  p.stdin.flush()
  print(s, p.stdout.readline().strip(),flush=True)
finally:
 p.stdin.close()
 p.wait(timeout=20)

import sys
from PIL import Image,ImageDraw,ImageFont
names=sys.argv[1].split(',');labels=sys.argv[2].split(',');out=sys.argv[3]
ims=[Image.open(f'{n}.png') for n in names]
W,H=ims[0].size;pad=80;top=150
board=Image.new('RGB',(pad+len(ims)*(W+pad),H+top+pad),'#0b1320')
d=ImageDraw.Draw(board);f=ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-SemiBold.otf',44)
for i,(im,l) in enumerate(zip(ims,labels)):
  x=pad+i*(W+pad)
  m=Image.new('L',im.size,0);ImageDraw.Draw(m).rounded_rectangle([0,0,W-1,H-1],radius=96,fill=255)
  board.paste(im,(x,top),m);d.text((x+8,60),l,fill='#dfe8f2',font=f)
board.save(out)

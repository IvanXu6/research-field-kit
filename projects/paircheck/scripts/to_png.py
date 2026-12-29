"""Optional photo preparation. Install Pillow separately. Existing files are never replaced."""
from argparse import ArgumentParser
from pathlib import Path
import math
try:
    from PIL import Image, ImageOps
except ImportError as exc:
    raise SystemExit('Pillow is optional. Install requirements-photos.txt or open index.html instead.') from exc

def convert(src, dst):
    if dst.suffix.lower()!='.png':
        raise ValueError('Output must be a new .png file')
    if dst.exists():
        raise ValueError('Output already exists; use a different name')
    with Image.open(src,formats=['PNG','JPEG','WEBP','BMP']) as raw:
        if raw.width*raw.height>50000000 or min(raw.size)<36:
            raise ValueError('Image must be at most 50 megapixels and at least 36 px on both sides')
        if getattr(raw,'is_animated',False):
            raise ValueError('Use a single photograph')
        image=ImageOps.exif_transpose(raw).convert('RGBA')
    ratio=min(1,4096/max(image.size),math.sqrt(9400000/(image.width*image.height)))
    if ratio<1:
        image=image.resize((int(image.width*ratio),int(image.height*ratio)),Image.Resampling.LANCZOS)
    if min(image.size)<36:raise ValueError('Crop the image to a less extreme aspect ratio')
    rgb=Image.new('RGB',image.size,'white')
    rgb.paste(image,mask=image.getchannel('A'))
    with dst.open('xb') as stream:rgb.save(stream,format='PNG')
    print(f'{dst.name}  {rgb.width} x {rgb.height}  RGB')

if __name__=='__main__':
    a=ArgumentParser(description=__doc__)
    a.add_argument('image',type=Path)
    a.add_argument('out',type=Path)
    args=a.parse_args()
    try:convert(args.image,args.out)
    except (ValueError,OSError) as error:a.error(str(error))

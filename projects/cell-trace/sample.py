"""Write two original fictional tables on one PDF page, using the PDF base fonts."""
from pathlib import Path
def sample():
    lines=[]
    def text(x,y,s,sz=13,bold=False,color='.09 .21 .24'):
        t=s.replace('\\','\\\\').replace('(','\\(').replace(')','\\)')
        lines.append(f"{color} rg BT /{'B' if bold else 'T'} {sz} Tf {x} {780-y} Td ({t}) Tj ET")
    def line(y,w=1):lines.append(f'.28 .41 .42 RG {w} w 45 {780-y} m 566 {780-y} l S')
    text(45,45,'FIELD NOTE    /    04',11,True)
    text(450,45,'SYNTHETIC DATA',10)
    line(58)
    text(45,110,'Reading room trials',31,True)
    text(45,140,'We compared two ways of labelling library shelves across three shifts.',14)
    text(45,160,'The same readers took part in both buildings. Entries are percentages.',14)
    for j,rows in enumerate([[['North','50.00','50.00','50.00'],['South','44.10','61.90','74.30']],
                           [['North','58.25','46.50','50.00'],['South','36.70','60.10','74.10']]]):
        y=220+j*226
        text(45,y,('West library','East library')[j],19,True)
        line(y+15)
        for x,s in zip([58,212,350,481],['Shelf','Morning','Noon','Evening']):text(x,y+40,s,13,True)
        line(y+49,.5)
        for n,row in enumerate(rows):
            for x,s in zip([58,220,352,485],row):text(x,y+75+n*30,s,14)
        line(y+120)
        text(45,y+144,f'Table {j+1}. Percentage of readers finding a title on their first attempt at the '+('west' if j==0 else 'east')+' library.',12)
    line(720)
    text(45,741,'Example for manual source verification. All names and measurements are fictional.',11)
    raw=('\n'.join(lines)+'\n').encode('ascii')
    objects=[
        b'<< /Type /Catalog /Pages 2 0 R >>',
        b'<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
        b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 780] /Resources << /Font << /T 4 0 R /B 5 0 R >> >> /Contents 6 0 R >>',
        b'<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman >>',
        b'<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold >>',
        b'<< /Length '+str(len(raw)).encode()+b' >>\nstream\n'+raw+b'endstream']
    buf=bytearray(b'%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');offset=[]
    for i,data in enumerate(objects,1):
        offset.append(len(buf));buf+=str(i).encode()+b' 0 obj\n'+data+b'\nendobj\n'
    start=len(buf);buf+=b'xref\n0 7\n0000000000 65535 f \n'
    for off in offset:buf+=f'{off:010} 00000 n \n'.encode()
    buf+=f'trailer\n<< /Root 1 0 R /Size 7 >>\nstartxref\n{start}\n%%EOF\n'.encode()
    return bytes(buf)
if __name__=='__main__':
    p=Path(__file__).with_name('practice.pdf')
    if not p.exists():p.write_bytes(sample())
    elif p.read_bytes()!=sample():raise SystemExit('Keep your edited practice.pdf')

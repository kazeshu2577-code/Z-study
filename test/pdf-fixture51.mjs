import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const root=path.dirname(fileURLToPath(import.meta.url))
const n=66,refs=[''],objects=['','<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
const kids=[]
for(let j=1;j<=n;j++){
 const i=objects.length
 kids.push(i+' 0 R')
 objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 540 800] /Resources << /Font << /F1 3 0 R >> >> /Contents '+(i+1)+' 0 R >>')
 const words=j===26?'q=3 + 4 + {':'One die has six faces. Even numbers are two, four, and six.'
 let stream='BT /F1 16 Tf 38 740 Td (Chapter '+j+'   Probability and chance) Tj /F1 12 Tf 0 -46 Td (Page '+j+' contains unique material: learning51unit'+j+'.) Tj 0 -24 Td ('+words+') Tj 0 -24 Td (We use examples to compare different outcomes and practice recalling the rules.) Tj ET\n'
 stream+='% local range probes '+'x'.repeat(21900)+'\n'
 objects.push('<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream')
}
objects[2]='<< /Type /Pages /Count '+n+' /Kids ['+kids.join(' ')+'] >>'
let data='%PDF-1.5\n'
for(let i=1;i<objects.length;i++){
 refs.push(data.length.toString().padStart(10,'0')+' 00000 n \n')
 data+=i+' 0 obj\n'+objects[i]+'\nendobj\n'
}
const at=data.length
data+='xref\n0 '+objects.length+'\n0000000000 65535 f \n'+refs.join('')+'trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+at+'\n%%EOF\n'
fs.mkdirSync(path.join(root,'../build'),{recursive:true})
fs.writeFileSync(path.join(root,'../build/probability51.pdf'),data)

if(fs.existsSync(path.join(root,'../build/scan51.jpg'))){
 const scan=fs.readFileSync(path.join(root,'../build/scan51.jpg')).toString('latin1')
 const pieces=['',objects[1],'<< /Type /Pages /Count 3 /Kids [4 0 R 6 0 R 8 0 R] >>',objects[3]]
 for(let p=0;p<3;p++){
  const code=p===1?'q 540 0 0 800 0 0 cm /Im0 Do Q\n':'BT /F1 14 Tf 34 740 Td (Chapter '+(p+1)+' Logic) Tj 0 -65 Td (The third side of a fair die is as likely as the first.) Tj 0 -32 Td (Read this example and consider the chance of getting an even number.) Tj ET\n'
  pieces.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 540 800] /Resources << /Font << /F1 3 0 R >> /XObject << /Im0 10 0 R >> >> /Contents '+(p*2+5)+' 0 R >>')
  pieces.push('<< /Length '+code.length+' >>\nstream\n'+code+'endstream')
 }
 pieces.push('<< /Type /XObject /Subtype /Image /Width 1080 /Height 1600 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+scan.length+' >>\nstream\n'+scan+'\nendstream')
 let pdf='%PDF-1.5\n',table='0000000000 65535 f \n'
 for(let j=1;j<pieces.length;j++){table+=pdf.length.toString().padStart(10,'0')+' 00000 n \n';pdf+=j+' 0 obj\n'+pieces[j]+'\nendobj\n'}
 pdf+='xref\n0 '+pieces.length+'\n'+table+'trailer\n<< /Size '+pieces.length+' /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF\n'
 fs.writeFileSync(path.join(root,'../build/mixed51.pdf'),Buffer.from(pdf,'latin1'))
}

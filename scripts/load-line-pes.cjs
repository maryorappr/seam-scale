module.exports = `document.querySelector('dialog.embroidery').previousElementSibling.click()
 const fileInput=document.querySelector('.embroidery input[type=file]')
 const bytes=new Uint8Array(22+528+9+456)
 bytes.set(new TextEncoder().encode('#PES0001'))
 bytes[8]=22
 bytes.set([76,65,58],22)
 bytes.set([6,38],22+34)
 bytes[22+49]=5
 bytes.set([25,0,0,49,255,240],22+514)
 bytes.set([20,0,20,0,20,0,20,0,255],22+528)
 const transfer=new DataTransfer()
 transfer.items.add(new File([bytes],'line.pes'))
 fileInput.files=transfer.files
 fileInput.dispatchEvent(new Event('change',{bubbles:true}))
`

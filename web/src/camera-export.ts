import { fitOverlayText, photoOverlayColors, type OcrRegion } from './camera-overlay'
export type ExportRegion = OcrRegion & { translation?: {text: string} }
export async function renderTranslatedPhoto(image: string, size: {width:number;height:number}, regions: readonly ExportRegion[], palette: {panel:string;ink:string;accent:string;highlight:string;font:string;direction?:'ltr'|'rtl'}) {
  const original=await new Promise<HTMLImageElement>((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('Could not prepare the image.'));img.src=image})
  const canvas=document.createElement('canvas');canvas.width=size.width;canvas.height=size.height
  const context=canvas.getContext('2d');if(!context)throw new Error('Could not prepare the image.')
  context.drawImage(original,0,0,size.width,size.height)
  const colors=await photoOverlayColors(image,regions)
  for(const region of regions){
    const box=region.box
    if(region.translation){
      context.fillStyle=colors[region.id]?.background??palette.panel;context.fillRect(box.x0,box.y0,box.x1-box.x0,box.y1-box.y0)
      const fit=fitOverlayText(region.translation.text,box,(text,size)=>{context.font=`${size}px ${palette.font}`;return context.measureText(text).width},region.lines)
      context.save();context.beginPath();context.rect(box.x0,box.y0,box.x1-box.x0,box.y1-box.y0);context.clip()
      context.direction=palette.direction??'ltr';context.textAlign=palette.direction==='rtl'?'right':'left'
      context.fillStyle=colors[region.id]?.foreground??palette.ink;context.font=`${fit.size}px ${palette.font}`;context.textBaseline='alphabetic'
      fit.lines.forEach((line,index)=>context.fillText(line,palette.direction==='rtl'?box.x1-4:box.x0+4,box.y0+fit.paddingY+fit.size+index*fit.lineHeight));context.restore()
    }else{
      // Retain an explicit recognition highlight on untranslated areas in partial exports.
      for(const line of region.lines.length?region.lines:[box]){context.fillStyle=palette.highlight;context.globalAlpha=0.2;context.fillRect(line.x0,line.y0,line.x1-line.x0,line.y1-line.y0);context.globalAlpha=1;context.strokeStyle=palette.highlight;context.lineWidth=2;context.strokeRect(line.x0,line.y0,line.x1-line.x0,line.y1-line.y0)}
    }
  }
  return new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Could not prepare the image.')),'image/png'))
}

import type { ImageBox } from './camera-overlay'
export type PhotoSize = { width: number; height: number }
export function cropBox(start: {x:number;y:number}, end: {x:number;y:number}, size: PhotoSize): ImageBox | undefined {
  const clamp=(v:number,max:number)=>Math.min(max,Math.max(0,v))
  const box={x0:Math.floor(clamp(Math.min(start.x,end.x),size.width)),y0:Math.floor(clamp(Math.min(start.y,end.y),size.height)),x1:Math.ceil(clamp(Math.max(start.x,end.x),size.width)),y1:Math.ceil(clamp(Math.max(start.y,end.y),size.height))}
  if(!Object.values(box).every(Number.isFinite)||box.x1-box.x0<16||box.y1-box.y0<16)return undefined
  return box
}
export async function transformPhoto(source: string, size: PhotoSize, crop?: ImageBox) {
  const img=await new Promise<HTMLImageElement>((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('Could not prepare the image.'));image.src=source})
  const canvas=document.createElement('canvas')
  canvas.width=crop?crop.x1-crop.x0:size.height;canvas.height=crop?crop.y1-crop.y0:size.width
  const context=canvas.getContext('2d');if(!context)throw new Error('Could not prepare the image.')
  if(crop)context.drawImage(img,crop.x0,crop.y0,canvas.width,canvas.height,0,0,canvas.width,canvas.height)
  else {context.translate(canvas.width,0);context.rotate(Math.PI/2);context.drawImage(img,0,0,size.width,size.height)}
  return {image:canvas.toDataURL('image/png'),size:{width:canvas.width,height:canvas.height}}
}

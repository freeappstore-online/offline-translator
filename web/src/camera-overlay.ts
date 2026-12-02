export type ImageBox = { x0: number; y0: number; x1: number; y1: number }
export type OcrRegion = { id: string; text: string; confidence: number; box: ImageBox; lines: ImageBox[] }
type Line = { bbox: ImageBox; text?: string }
type Paragraph = { text: string; confidence: number; bbox: ImageBox; lines?: Line[] }
export function validBox(box?: ImageBox): box is ImageBox { return !!box && [box.x0,box.y0,box.x1,box.y1].every(Number.isFinite) && box.x1>box.x0 && box.y1>box.y0 && box.x0>=0 && box.y0>=0 }
export function extractOcrRegions(blocks: { paragraphs: Paragraph[] }[] | null): OcrRegion[] {
  const result: OcrRegion[]=[]
  for(const paragraph of (blocks??[]).flatMap(block=>block.paragraphs??[])) {
    if(!paragraph.text.trim()||!validBox(paragraph.bbox))continue
    const lines=(paragraph.lines??[]).filter(line=>validBox(line.bbox)), groups: Line[][]=[]
    for(const line of lines){const group=groups.at(-1),previous=group?.at(-1);if(!previous||line.bbox.y0-previous.bbox.y1>Math.max(line.bbox.y1-line.bbox.y0,previous.bbox.y1-previous.bbox.y0)*1.5)groups.push([line]);else group!.push(line)}
    // OCR sometimes combines separate poster/menu entries into one paragraph.
    // Split only when line geometry and text both support a large gap.
    if(groups.length>1 && lines.every(line=>line.text?.trim())) {
      for(const group of groups)result.push({id:'region-'+result.length,text:group.map(line=>line.text!.trim()).join(' '),confidence:paragraph.confidence,box:{x0:Math.min(...group.map(line=>line.bbox.x0)),y0:Math.min(...group.map(line=>line.bbox.y0)),x1:Math.max(...group.map(line=>line.bbox.x1)),y1:Math.max(...group.map(line=>line.bbox.y1))},lines:group.map(line=>line.bbox)})
    } else result.push({id:'region-'+result.length,text:paragraph.text.trim(),confidence:paragraph.confidence,box:paragraph.bbox,lines:lines.map(line=>line.bbox)})
  }
  return result
}
// Geometry uses the resized OCR image coordinates, never viewport coordinates.
export function fitOverlayText(text: string, box: ImageBox, measure: (text: string, size: number) => number) {
  const width=Math.max(1,box.x1-box.x0-8), height=Math.max(1,box.y1-box.y0-6)
  function wrap(size: number) {
    const lines: string[]=[];let line=''
    for (const word of text.trim().split(/\s+/u)) {
      if (line && measure(line+' '+word,size)>width) {lines.push(line);line=''}
      if (measure(word,size)>width) {
        for (const character of [...word]) {if(line && measure(line+character,size)>width){lines.push(line);line=''};line+=character}
      } else line+=(line?' ':'')+word
    }
    if(line)lines.push(line)
    return lines
  }
  let size=Math.min(120,Math.max(6,height/1.2)),lines=wrap(size)
  for(let i=0;i<24 && lines.length*size*1.2>height;i++){size*=0.85;lines=wrap(size)}
  return {size,lines,lineHeight:size*1.2}
}

import {useEffect,type RefObject} from 'react'
/** Leave room for the platform header and follow browser/keyboard viewport changes. */
export function useWorkspaceHeight(ref:RefObject<HTMLDivElement|null>,route:string){
 useEffect(()=>{
  const frame=ref.current;if(!frame)return
  const header=document.querySelector('#root > div > header')
  const update=()=>{
   const height=Math.max(0,(window.visualViewport?.height??innerHeight)-(header?.getBoundingClientRect().height??0))
   frame.style.setProperty('--workspace-height',`${height}px`)
   frame.dataset.short=String(height<540)
  }
  update()
  const observer=new ResizeObserver(update);if(header)observer.observe(header)
  window.addEventListener('resize',update);window.visualViewport?.addEventListener('resize',update)
  return()=>{observer.disconnect();window.removeEventListener('resize',update);window.visualViewport?.removeEventListener('resize',update)}
 },[ref,route])
}

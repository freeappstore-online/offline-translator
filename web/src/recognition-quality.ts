/** Reference-based recognition error, not translation meaning accuracy.
 * Keep accents and script differences; never turn unreviewed references into gold. */
export function recognitionScore(reference:string,hypothesis:string){
 const normalize=(text:string)=>text.normalize('NFC').replace(/\s+/gu,' ').trim()
 const expected=normalize(reference),actual=normalize(hypothesis)
 if(!expected)throw new Error('A corrected reference transcript is required.')
 if(expected.length>10000||actual.length>10000)throw new Error('Use samples under 10,000 characters.')
 function edits(a:string[],b:string[]){let previous=Array.from({length:b.length+1},(_,i)=>i);for(let i=0;i<a.length;i++){const next=[i+1];for(let j=0;j<b.length;j++)next.push(Math.min(next[j]+1,previous[j+1]+1,previous[j]+Number(a[i]!==b[j])));previous=next}return previous[b.length]}
 const chars=[...expected],characterErrors=edits(chars,[...actual])
 const words=expected.split(' '),wordErrors=edits(words,actual?actual.split(' '):[])
 return {characterErrors,referenceCharacters:chars.length,characterErrorRate:characterErrors/chars.length,wordErrors,referenceWords:words.length,wordErrorRate:wordErrors/words.length,exact:expected===actual}
}

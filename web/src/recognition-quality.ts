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

/** A conservative final-transcript guard, not language detection. Short foreign
 * names/identifiers remain allowed; a sentence in the wrong script needs retry. */
export function recognitionScriptIssue(language:string,text:string){
 const scripts:Record<string,RegExp>={en:/\p{Script=Latin}/u,vi:/\p{Script=Latin}/u,es:/\p{Script=Latin}/u,fr:/\p{Script=Latin}/u,de:/\p{Script=Latin}/u,it:/\p{Script=Latin}/u,pt:/\p{Script=Latin}/u,zh:/\p{Script=Han}/u,ja:/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u,ko:/\p{Script=Hangul}/u,ar:/\p{Script=Arabic}/u,hi:/\p{Script=Devanagari}/u}
 const letters=text.match(/\p{L}/gu)??[]
 const words=text.match(/\p{L}+/gu)??[]
 const sentenceLike=words.length>=3||(!/\p{Script=Latin}/u.test(text)&&letters.length>=12)
 return sentenceLike&&letters.length>=12&&scripts[language]&&!scripts[language].test(text)?'Speech recognition returned a different writing system. Check the selected language and try again.':undefined
}

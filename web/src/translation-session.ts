export type TranslationResult={original?:string;text:string;source:string;personal?:boolean;reviewWarning?:boolean}
/** A result belongs to the exact submitted wording, across model/tab changes. */
export function resultForDraft(result:TranslationResult|undefined,draft:string){
 return result?.original===draft.trim()?result:undefined
}

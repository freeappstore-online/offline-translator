export const speechModels = {
 compact: {id:'Xenova/whisper-tiny',revision:'5332fcc35e32a33b86612b9a57a89be7906102b1',bytes:43622127},
 enhanced: {id:'Xenova/whisper-base',revision:'64da57285918e20ea79ea5c88eed7197933abaa8',bytes:79677901},
} as const
export type SpeechProfile=keyof typeof speechModels
export const speechProfileKey='translator-speech-profile'
export function getSpeechProfile():SpeechProfile{try{return JSON.parse(localStorage.getItem(speechProfileKey)??'null')==='enhanced'?'enhanced':'compact'}catch{return 'compact'}}
export const speechModel=speechModels.enhanced
export const speechCache = 'offline-translator-speech-v1'

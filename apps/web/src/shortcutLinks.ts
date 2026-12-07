const shortcutUrl=(value:string|undefined)=>value?.startsWith('https://www.icloud.com/shortcuts/')?value:'';
export const atajoCartera=shortcutUrl(import.meta.env.VITE_ATAJO_CARTERA_URL);
export const atajoAvisos=shortcutUrl(import.meta.env.VITE_ATAJO_AVISOS_URL);

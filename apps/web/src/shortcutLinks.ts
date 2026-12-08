const shortcutUrl=(value:string|undefined)=>value?.startsWith('https://www.icloud.com/shortcuts/')?value:'';
export const atajo=shortcutUrl(import.meta.env.VITE_ATAJO_URL);

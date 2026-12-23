/** True only in the store app's bundle (npm run build:app); the website is unaffected. */
export const IS_APP = import.meta.env.VITE_APP === '1';

/** The app's pages live on the phone, so its content calls need the server's full address. */
export const API_BASE: string = import.meta.env.VITE_API_BASE ?? '';

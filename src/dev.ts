/** True only under `next dev`. Every dev-only tool checks this one function, the page and the route alike. */
export const devToolsOn = () => process.env.NODE_ENV === 'development';

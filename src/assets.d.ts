// Bun embeds the site assets as text in the local site package.
declare module "*.css" {
  const css: string;
  export default css;
}

declare module "*.svg" {
  const svg: string;
  export default svg;
}

declare module "*.worker.js" {
  const script: string;
  export default script;
}

declare module "*.boot.js" {
  const script: string;
  export default script;
}

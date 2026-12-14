/**
 * Module declarations for asset imports the Bun bundler handles in the web
 * interface: importing an image returns its served URL.
 */
declare module "*.svg" {
  const url: string;
  export default url;
}
declare module "*.png" {
  const url: string;
  export default url;
}

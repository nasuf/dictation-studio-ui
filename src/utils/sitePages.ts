// The pages the server writes itself (server/articles.mjs) exist in English and Chinese. They are no app
// routes, so open them with a plain link.
export const sitePage = (path: string, language: string) =>
  language.startsWith("zh") ? `/zh${path}` : path;

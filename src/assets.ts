/** Resolve public files under the same base path as the deployed app. */
export function publicAsset(path: string, base = import.meta.env?.BASE_URL ?? '/') {
  return `${base.replace(/\/?$/, '/')}${path.replace(/^\/+/, '')}`;
}

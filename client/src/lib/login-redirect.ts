/** Accept only a same-site, root-relative return URL from the login query. */
export function safeLoginRedirect(value?: string): string {
  const fallback = "/dashboard";
  if (
    !value?.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    [...value].some((character) => character < " " || character === "\u007f")
  ) {
    return fallback;
  }

  try {
    const base = "https://local.invalid";
    const url = new URL(value, base);
    if (
      url.origin !== base ||
      url.pathname.startsWith("//") ||
      /^\/(login|signup)\/*$/i.test(decodeURI(url.pathname))
    ) {
      return fallback;
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

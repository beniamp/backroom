export function getSiteUrl() {
  const message = "Set NEXT_PUBLIC_SITE_URL to the site's HTTPS origin in production.";
  let url;
  try {
    url = new URL(process.env.NEXT_PUBLIC_SITE_URL);
  } catch {
    throw new Error(message);
  }

  if (
    !["http:", "https:"].includes(url.protocol) || url.username || url.password ||
    url.pathname !== "/" || url.search || url.hash ||
    (process.env.NODE_ENV === "production" && url.protocol !== "https:")
  ) {
    throw new Error(message);
  }
  return url.origin;
}

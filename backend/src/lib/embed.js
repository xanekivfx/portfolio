const RESERVED_IG = new Set(["p", "reel", "reels", "tv", "explore", "accounts", "stories", "direct", "about", "legal", "developer"]);

// Turns a pasted URL into something we can safely render.
// Returns { provider, externalId, embedUrl, originalUrl } or null when the URL is not usable.
function parseEmbed(input) {
  let u;
  try {
    u = new URL(String(input || "").trim());
  } catch {
    return null;
  }
  if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.hostname.toLowerCase().replace(/^(www|m)\./, "");

  let ytId = null;
  if (host === "youtu.be") ytId = u.pathname.split("/")[1];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.pathname === "/watch") ytId = u.searchParams.get("v");
    else {
      const m = u.pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]{11})/);
      if (m) ytId = m[1];
    }
  }
  if (ytId && /^[\w-]{11}$/.test(ytId)) {
    return {
      provider: "youtube",
      externalId: ytId,
      embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}`,
      originalUrl: `https://www.youtube.com/watch?v=${ytId}`,
    };
  }

  if (host === "instagram.com") {
    const post = u.pathname.match(/^\/(?:[\w.]+\/)?(p|reels?|tv)\/([\w-]+)/);
    if (post) {
      const type = post[1] === "p" ? "p" : "reel";
      const code = post[2];
      return {
        provider: "instagram",
        externalId: code,
        embedUrl: `https://www.instagram.com/${type}/${code}/embed`,
        originalUrl: `https://www.instagram.com/${type}/${code}/`,
      };
    }
    const profile = u.pathname.match(/^\/([\w.]+)\/?$/);
    if (profile && !RESERVED_IG.has(profile[1].toLowerCase())) {
      return {
        provider: "instagram",
        externalId: profile[1],
        embedUrl: `https://www.instagram.com/${profile[1]}/embed`,
        originalUrl: `https://www.instagram.com/${profile[1]}/`,
      };
    }
    return null;
  }

  // Any other http(s) page is stored as a plain link card (no iframe).
  return { provider: "link", externalId: null, embedUrl: null, originalUrl: u.toString() };
}

module.exports = { parseEmbed };

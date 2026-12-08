const mediaUrl = (id) => `/api/media/${id}`;

function mapMedia(r) {
  const isEmbed = r.kind === "EMBED";
  return {
    id: r.id,
    kind: r.kind,
    caption: r.caption,
    position: r.position,
    filename: r.filename,
    mimeType: r.mime_type,
    size: r.size,
    provider: r.provider,
    url: isEmbed ? r.original_url : mediaUrl(r.id),
    embedUrl: r.embed_url,
    thumbnail: r.provider === "youtube" ? `https://i.ytimg.com/vi/${r.external_id}/hqdefault.jpg` : null,
  };
}

function mapProject(r) {
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    summary: r.summary,
    description: r.description,
    techStack: r.tech_stack,
    githubUrl: r.github_url || "",
    liveUrl: r.live_url || "",
    featured: r.featured,
    published: r.published,
    category: r.category || null,
    categorySlug: r.category_slug || null,
    cover: r.cover_id ? mediaUrl(r.cover_id) : r.cover_thumb || null,
    mediaCount: r.media_count === undefined ? undefined : Number(r.media_count),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapProfile(r) {
  return {
    name: r.name,
    headline: r.headline,
    bio: r.bio,
    location: r.location,
    email: r.email,
    github: r.github,
    linkedin: r.linkedin,
    instagram: r.instagram,
    youtube: r.youtube,
    skills: r.skills,
    avatar: r.avatar_id ? mediaUrl(r.avatar_id) : null,
  };
}

function mapMessage(r) {
  return { id: r.id, name: r.name, email: r.email, subject: r.subject, body: r.body, read: r.read, createdAt: r.created_at };
}

module.exports = { mapMedia, mapProject, mapProfile, mapMessage, mediaUrl };

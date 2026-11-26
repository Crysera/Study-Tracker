"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseYouTubeUrl = parseYouTubeUrl;
const YOUTUBE_VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const SUPPORTED_HOSTS = new Set([
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "music.youtube.com",
    "youtu.be",
    "youtube-nocookie.com",
    "www.youtube-nocookie.com",
]);
function normalizeCandidateUrl(raw) {
    const trimmed = raw.trim();
    if (/^https?:\/\//i.test(trimmed)) {
        return trimmed;
    }
    return `https://${trimmed}`;
}
function extractVideoId(url) {
    const host = url.hostname.toLowerCase();
    if (!SUPPORTED_HOSTS.has(host)) {
        return null;
    }
    const pathParts = url.pathname.split("/").filter(Boolean);
    if (host === "youtu.be") {
        return pathParts[0] ?? null;
    }
    if (pathParts.length === 0 || pathParts[0] === "watch") {
        return url.searchParams.get("v");
    }
    const prefix = pathParts[0].toLowerCase();
    if (prefix === "shorts" ||
        prefix === "embed" ||
        prefix === "live" ||
        prefix === "v") {
        return pathParts[1] ?? null;
    }
    return url.searchParams.get("v");
}
/**
 * Validates a pasted YouTube URL and extracts its 11-character video ID.
 * Supports standard watch URLs, shortened youtu.be links, Shorts, Embed, and Live URLs.
 */
function parseYouTubeUrl(rawUrl) {
    const trimmed = rawUrl.trim();
    if (!trimmed) {
        return {
            ok: false,
            error: "Paste a YouTube video URL before loading.",
        };
    }
    let parsed;
    try {
        parsed = new URL(normalizeCandidateUrl(trimmed));
    }
    catch {
        return {
            ok: false,
            error: "That does not look like a valid URL. Try a youtube.com/watch?v=... or youtu.be/... link.",
        };
    }
    const host = parsed.hostname.toLowerCase();
    if (!SUPPORTED_HOSTS.has(host)) {
        return {
            ok: false,
            error: "Please enter a YouTube link (youtube.com, youtu.be, or youtube.com/shorts/...).",
        };
    }
    const videoId = extractVideoId(parsed);
    if (!videoId || !YOUTUBE_VIDEO_ID_PATTERN.test(videoId)) {
        return {
            ok: false,
            error: "Could not find a valid YouTube video ID in that URL. Check the link and try again.",
        };
    }
    return {
        ok: true,
        value: {
            videoId,
            normalizedUrl: `https://www.youtube.com/watch?v=${videoId}`,
            originalUrl: trimmed,
        },
    };
}

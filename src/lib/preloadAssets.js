"use client";

import { afficheVideo, urlVideoJouable } from "@/lib/media";

const imagesPrefetched = new Set();
const videosPrefetched = new Map();
const IMAGE_ASSET = /(?:\.(?:avif|gif|jpe?g|png|webp)(?:$|[?#"'\\s])|\/image\/upload\/)/i;
const VIDEO_ASSET = /(?:\.(?:3gp|avi|m4v|mkv|mov|mp4|mpeg|mpg|ogv|webm|wmv|m3u8)(?:$|[?#"'\\s])|\/video\/upload\/)/i;

function prefetchImage(source, isHero = false) {
  if (!source || imagesPrefetched.has(source)) return;
  imagesPrefetched.add(source);
  try {
    const image = new window.Image();
    image.decoding = "async";
    image.fetchPriority = isHero ? "high" : "low";
    image.src = source;
  } catch {
    // Une prélecture ne doit jamais bloquer le chargement de la page.
  }
}

function prefetchVideo(source, isHero = false) {
  if (!source) return;
  const url = urlVideoJouable(source);
  if (videosPrefetched.has(url)) return;
  // Prépare d'abord l'affiche, puis amorce la vidéo.
  prefetchImage(afficheVideo(source), isHero);
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;
  video.src = url;
  video.load();
  videosPrefetched.set(url, video);
  prefetchImage(afficheVideo(source));
}

function collectAssets(value, assets, hero = false) {
  if (!value) return;
  if (Array.isArray(value)) {
    value.forEach((item) => collectAssets(item, assets, hero));
    return;
  }
  if (typeof value === "object") {
    const isHero = hero || ((value.type === "image" || value.type === "video") && ("title" in value || "href" in value));
    Object.values(value).forEach((item) => collectAssets(item, assets, isHero));
    return;
  }
  if (typeof value !== "string") return;

  const text = value.trim();
  if (text.startsWith("[") || text.startsWith("{")) {
    try {
      collectAssets(JSON.parse(text), assets, hero);
      return;
    } catch {
      // Continue with the source as a plain string.
    }
  }
  if (VIDEO_ASSET.test(text)) assets.videos.set(text, hero || assets.videos.get(text) === true);
  else if (IMAGE_ASSET.test(text)) assets.images.set(text, hero);
}

export function preloadMediaInBackground(records) {
  if (typeof window === "undefined") return;
  const assets = { images: new Map(), videos: new Map() };
  collectAssets(records, assets);
  const start = () => {
    assets.images.forEach((isHero, source) => prefetchImage(source, isHero));
    assets.videos.forEach((isHero, source) => prefetchVideo(source, isHero));
  };
  // Laisse le navigateur peindre la page avant de lancer les requêtes média.
  window.setTimeout(start, 0);
}

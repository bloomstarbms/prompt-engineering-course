// Only here so next.config.js can name a custom image loader, which stops
// Vercel serving its image optimiser at /_next/image. Nothing calls it.
export default function imageLoader({ src }) {
  return src;
}

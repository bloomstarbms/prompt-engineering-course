import Link from 'next/link';
import { T } from '@/lib/theme';
import { lessonHref, publicLessons } from '@/lib/courseRoutes';

/**
 * Next and previous free lesson, for signed-out readers.
 *
 * Real links in the server HTML: the free lessons used to link to nothing on
 * the site, so a crawler could reach lessons 2 and 3 only through the sitemap,
 * and a reader only through the course menu. Works from the public lesson list,
 * so it can never point at a gated lesson. Signed-in learners don't get it:
 * they move through quizzes and the unlock rule.
 */
export default function FreeLessonNav({ mi, li, color }) {
  const free = publicLessons();
  const at = free.findIndex(p => p.mi === mi && p.li === li);
  if (at === -1) return null;
  const prev = free[at - 1];
  const next = free[at + 1];
  if (!prev && !next) return null;

  return (
    <nav aria-label="Free lessons" style={{ marginBottom: 12 }}>
      {next && (
        <Link href={lessonHref(next.mi, next.li)} style={{
          display: 'flex', alignItems: 'center', gap: 16,
          padding: '18px 20px', borderRadius: 14, textDecoration: 'none',
          background: `${color}14`, border: `1.5px solid ${color}50`,
        }}>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{
              display: 'block', fontFamily: T.font, fontWeight: 600,
              fontSize: 12.5, color: T.muted, marginBottom: 4,
            }}>Next free lesson</span>
            <span style={{
              display: 'block', fontFamily: T.display, fontWeight: 700,
              fontSize: 'clamp(16px,2.4vw,19px)', color: T.text,
              letterSpacing: '-0.02em', lineHeight: 1.3,
            }}>{next.lesson.title}</span>
          </span>
          <span aria-hidden="true" style={{ color: T.text, fontSize: 20, flexShrink: 0 }}>→</span>
        </Link>
      )}
      {prev && (
        <Link href={lessonHref(prev.mi, prev.li)} style={{
          display: 'inline-block', padding: '12px 4px', marginTop: next ? 4 : 0,
          fontFamily: T.font, fontSize: 13.5, color: T.muted,
          textDecoration: 'underline', textUnderlineOffset: 3,
        }}>
          <span aria-hidden="true">← </span>Previous: {prev.lesson.title}
        </Link>
      )}
    </nav>
  );
}

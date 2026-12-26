'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuthCtx } from '@/providers/AuthProvider';
import { T, getGrade } from '@/lib/theme';
import { MODULES, QUIZZES, TOTAL_LESSONS, PASS_THRESHOLD, isCourseComplete } from '@/data/courseData';
import { isLessonUnlocked } from '@/lib/lessonUnlock';
import AuthPage        from '@/components/auth/AuthPage';
import Landing         from '@/components/course/Landing';
import Sidebar         from '@/components/course/Sidebar';
import LessonArt       from '@/components/course/LessonArt';
import DiagramLightbox from '@/components/course/DiagramLightbox';
import { IconModules, IconBook, IconCheckCircle, IconSprout } from '@/components/ui/icons';
import QuizView        from '@/components/quiz/QuizView';
import CertificatePage from '@/components/cert/CertificatePage';
import ProfilePage     from '@/components/profile/ProfilePage';
import { getUserCert } from '@/lib/db';
import { lessonHref, quizHref, isPublicLesson, APP_PAGES } from '@/lib/courseRoutes';
import { CONSENT_PROMPT_ENABLED } from '@/lib/docs';
import ConsentGate from '@/components/auth/ConsentGate';
import LockedPanel from '@/components/course/LockedPanel';
import FreeLessonNav from '@/components/course/FreeLessonNav';
import { loadLessonBody, prefetchModuleBodies } from '@/data/lessonContent';
import { LessonBody, ModPill } from '@/components/ui';

/* ─── Pendulum Splash Screen ──────────────────────────────────────────── */
function SplashScreen() {
  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9999,
      background: T.bg,
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      fontFamily: T.font,
    }}>
      <style>{`
        @keyframes pmSwing {
          from { transform: rotate(-30deg); }
          to   { transform: rotate(30deg); }
        }
        @keyframes pmShadow {
          from { transform: translateX(-50%) scaleX(0.55) scaleY(0.7); opacity: 0.28; }
          to   { transform: translateX(-50%) scaleX(1.3)  scaleY(1.0); opacity: 0.07; }
        }
        @keyframes pmFadeUp {
          from { opacity: 0; transform: translateY(12px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes pmBlink {
          0%, 80%, 100% { opacity: 0.45; }
          40%            { opacity: 1; }
        }
      `}</style>

      {/* Pendulum assembly */}
      <div style={{ position: 'relative', width: 80, height: 210, marginBottom: 44 }}>

        {/* Ceiling mount bar */}
        <div style={{
          position: 'absolute', top: 0, left: '50%',
          transform: 'translateX(-50%)',
          width: 38, height: 4, borderRadius: 2,
          background: `linear-gradient(90deg, transparent, rgba(129,140,248,0.25), transparent)`,
        }}/>

        {/* Pivot bearing */}
        <div style={{
          position: 'absolute', top: 2, left: '50%',
          transform: 'translateX(-50%)',
          width: 11, height: 11, borderRadius: '50%',
          background: T.bg3,
          border: '1.8px solid rgba(129,140,248,0.50)',
          boxShadow: '0 0 8px rgba(129,140,248,0.2)',
          zIndex: 2,
        }}/>

        {/* Swinging arm */}
        <div style={{
          position: 'absolute', top: 7, left: '50%',
          marginLeft: -1,
          transformOrigin: 'top center',
          animation: 'pmSwing 1.3s ease-in-out infinite alternate',
          display: 'flex', flexDirection: 'column', alignItems: 'center',
        }}>
          {/* Rod */}
          <div style={{
            width: 2, height: 136,
            background: 'linear-gradient(to bottom, rgba(129,140,248,0.55) 0%, rgba(99,102,241,0.12) 100%)',
            borderRadius: 2,
          }}/>
          {/* Bob */}
          <div style={{
            width: 32, height: 32, borderRadius: '50%', marginTop: -1,
            background: 'radial-gradient(circle at 33% 30%, #c7d2fe 0%, #818cf8 42%, #3730a3 100%)',
            boxShadow: '0 0 20px rgba(99,102,241,0.70), 0 0 42px rgba(99,102,241,0.28)',
            border: '1.5px solid rgba(129,140,248,0.65)',
          }}/>
        </div>

        {/* Floor shadow */}
        <div style={{
          position: 'absolute', bottom: -4, left: '50%',
          width: 48, height: 7, borderRadius: '50%',
          background: 'rgba(99,102,241,0.22)',
          filter: 'blur(4px)',
          animation: 'pmShadow 1.3s ease-in-out infinite alternate',
        }}/>
      </div>

      {/* Brand lock-up */}
      <div style={{ animation: 'pmFadeUp 0.65s 0.15s ease both', textAlign: 'center' }}>
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: 8, marginBottom: 10,
        }}>
          <div style={{
            width: 26, height: 26, borderRadius: 7,
            background: T.accentLight, border: `1px solid ${T.accentBorder}`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontFamily: T.mono, fontSize: 10, color: T.accent, fontWeight: 700,
          }}>PE</div>
          <span style={{
            fontFamily: T.font, fontWeight: 800, fontSize: 19,
            color: T.text, letterSpacing: '-0.03em',
          }}>Prompten</span>
        </div>
        <div style={{
          fontFamily: T.mono, fontSize: 10, color: T.dim, letterSpacing: '0.16em',
          animation: 'pmBlink 2s ease-in-out infinite',
        }}>
          LOADING…
        </div>
      </div>
    </div>
  );
}

export default function CourseApp({ initialM = null, initialL = null, serverBody = null, reviews = [] }) {
  // reviews: the approved set, read by app/page.js on the server and baked
  // into the static home page. Only the landing view uses it; every other
  // mount of CourseApp leaves the default.
  // initialM/initialL arrive from /course/[moduleSlug]/[lessonSlug], already
  // resolved from slugs by the server component. They are plain indices — the
  // same indices that key progress — so nothing downstream changes shape.
  // ── Auth state comes from the shared context (lives in layout.js).
  // On client-side navigation, ready/user/progress are already populated
  // because the context never unmounts — no re-auth, no splash on nav.
  const { user, userId, progress, ready, login, register, logout, updateProgress, acceptTerms, updateProfile, updatePassword, issueCertificate, callAuthed } = useAuthCtx();

  // ── URL-based routing — each section has its own path ──────────────
  const router   = useRouter();
  const pathname = usePathname();

  const page = useMemo(() => {
    // '/quiz' is deliberately absent: the quiz now lives under its lesson, at
    // /course/<m>/<l>/quiz, so that it reads its position from the URL instead
    // of inferring one. A stale bookmark of the old path is 301'd to /course
    // by vercel.json and never reaches this component.
    //
    // Built from APP_PAGES, the same list src/app/[page]/page.js validates
    // against, so a path that route serves always has a view here.
    const map = Object.fromEntries(APP_PAGES.map(p => [`/${p}`, p]));
    if (pathname?.startsWith('/course/')) {
      return pathname.endsWith('/quiz') ? 'quiz' : 'course';
    }
    return map[pathname] || 'landing';
  }, [pathname]);

  // Navigate by updating the URL (adds to browser history — back button works).
  // Use router.replace for auth redirects so they don't pollute history.
  const setPage = useCallback((p) => {
    router.push(p === 'landing' ? '/' : `/${p}`);
  }, [router]);

  // ── Splash screen ────────────────────────────────────────────────────
  // On the very first page load, auth hasn't resolved yet → show the
  // pendulum for at least 1.3 s.  On client-side navigation, ready is
  // already true (auth context persists) → skip the splash entirely.
  const [splashDone, setSplashDone] = useState(ready); // instant if pre-loaded

  useEffect(() => {
    if (splashDone) return; // already done — client-side navigation case
    const t = setTimeout(() => setSplashDone(true), 1300);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Also clear splash immediately if auth resolves before the timer fires
  useEffect(() => {
    if (ready && !splashDone) setSplashDone(true);
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Failsafe: force splash off after 10 s ────────────────────────────
  // If auth hydration hangs (e.g. a Supabase network error or a Web Locks
  // edge case that isn't caught), `ready` may never become true.  Without
  // this timeout the user is permanently stuck on the loading screen.
  // After 10 s we set forceReady=true which bypasses the ready guard, letting
  // the app render — the !user branch redirects to /auth so the user can log
  // in again and always make progress.
  const [forceReady, setForceReady] = useState(false);
  useEffect(() => {
    if (ready) return; // already resolved — no need for the failsafe
    const t = setTimeout(() => {
      setSplashDone(true);
      setForceReady(true);
    }, 10000);
    return () => clearTimeout(t);
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Course position ──────────────────────────────────────────────────
  // Initialise directly from progress so navigating back to /course after
  // visiting /profile shows the correct lesson without an extra render.
  // URL wins when we are on a lesson route; otherwise resume where they left
  // off. `atLessonUrl` also stops the resume effect from yanking a deep-linked
  // reader back to their last position.
  const atLessonUrl = initialM !== null && initialL !== null;
  const [activeM, setActiveM] = useState(() => (atLessonUrl ? initialM : progress?.lastLesson?.m ?? 0));
  const [activeL, setActiveL] = useState(() => (atLessonUrl ? initialL : progress?.lastLesson?.l ?? 0));

  // Keep state in step when navigating between lesson URLs (client-side nav
  // remounts nothing, so the props change without a fresh mount).
  useEffect(() => {
    if (!atLessonUrl) return;
    setActiveM(initialM);
    setActiveL(initialL);
  }, [initialM, initialL, atLessonUrl]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile,    setIsMobile]    = useState(false);
  const contentRef       = useRef(null);
  const progressRestored = useRef(false);

  /* Auto-redirect ─────────────────────────────────────────────────────
     Logged-in user on landing/auth → push to /course.
     Logged-out user on a protected page → push to /auth, EXCEPT on a public
     lesson, which is readable without an account. Without this exemption the
     ungating in 3b would be undone by the redirect: the page would render for
     a frame and then bounce to /auth.

     A signed-in user deep-linking to a lesson is left where they are rather
     than being pushed to /course — the URL is an explicit request. */
  // Reading Module 01 is free; its quizzes are not. The exemption is scoped to
  // the lesson view, so /course/<m01>/<lesson>/quiz still bounces to /auth —
  // the gate exists to capture an email, and the quiz is what it trades for.
  const onPublicLesson = atLessonUrl && page === 'course' && isPublicLesson(activeM, activeL);

  /* ── Where to go after signing in: one answer, shared ─────────────────
     Two things navigate when a sign-in completes: the redirect effect below
     (a signed-in user on /auth is moved on) and AuthPage's onAuth callback.
     They used to disagree. The callback read pe_return_to and pushed the
     saved path; the effect, firing when `user` arrived, replaced it with
     /course. On the local stub the effect won every time, so neither the
     lesson return-to nor the /admin one landed (found 4 Oct 2026). Which one
     wins depends on timing, so production may have behaved differently.

     Now both ask this function. The first caller reads and clears the saved
     path (allow-listed: lesson paths, and exactly '/admin'); the second gets
     the same answer from the ref. Reset whenever we leave /auth, so a later,
     unrelated visit can't inherit it. */
  const postAuthDest = useRef(null);
  const resolvePostAuthDest = useCallback(() => {
    if (postAuthDest.current) return postAuthDest.current;
    let dest = '/course';
    try {
      const saved = sessionStorage.getItem('pe_return_to');
      if (saved && (saved.startsWith('/course/') || saved === '/admin')) dest = saved;
      sessionStorage.removeItem('pe_return_to');
    } catch { /* private mode — fall back to /course */ }
    postAuthDest.current = dest;
    return dest;
  }, []);
  useEffect(() => { if (page !== 'auth') postAuthDest.current = null; }, [page]);

  useEffect(() => {
    if (!ready) return;
    if (user && page === 'auth') {
      router.replace(resolvePostAuthDest());
    } else if (user && page === 'landing') {
      router.replace('/course');
    } else if (!user && !['landing', 'auth'].includes(page) && !onPublicLesson) {
      // Remember where they were headed so login can return them here (3a).
      if (typeof window !== 'undefined' && atLessonUrl) {
        try { sessionStorage.setItem('pe_return_to', pathname); } catch { /* private mode */ }
      }
      router.replace('/auth');
    }
  }, [ready, user, page, onPublicLesson]); // eslint-disable-line react-hooks/exhaustive-deps

  /* responsive */
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  /* Reads the width itself: isMobile is still false on the first run, and each
     lesson change remounts this component, so trusting it reopened the menu
     over the lesson on every phone navigation. */
  useEffect(() => { if (window.innerWidth >= 768) setSidebarOpen(true); }, [isMobile]);

  /* Escape closes the mobile sidebar overlay */
  useEffect(() => {
    if (!isMobile || !sidebarOpen) return;
    const onKey = (e) => { if (e.key === 'Escape') setSidebarOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isMobile, sidebarOpen]);

  /* restore last position after login (first-load path) or if the user
     lands directly on /course after a fresh page load.  The effect re-runs
     whenever user or progress changes so it catches the post-hydration batch
     where both become available at the same time. */
  //  LOAD-BEARING: the progressRestored latch below is one of two brakes that
  //  stop this effect and the arrival effect from driving each other. This one
  //  writes position from lastLesson; the arrival effect writes lastLesson from
  //  position. Without the latch, every write here would re-trigger that effect
  //  and vice versa — a write loop that the 800ms debounce would hide locally
  //  while still hammering the database for every signed-in user. Do not remove
  //  it, or the equality check in the arrival effect, without replacing the
  //  cycle protection.
  useEffect(() => {
    if (!user) { progressRestored.current = false; return; }
    if (progressRestored.current) return;
    progressRestored.current = true;
    // A deep link is an explicit request for a specific lesson — never
    // overwrite it with the stored resume position.
    if (atLessonUrl) return;
    setActiveM(progress.lastLesson?.m ?? 0);
    setActiveL(progress.lastLesson?.l ?? 0);
  }, [user, progress]); // eslint-disable-line react-hooks/exhaustive-deps

  const mod    = MODULES[activeM];
  const lesson = mod.lessons[activeL];
  const lKey   = `${activeM}-${activeL}`;
  const quiz   = QUIZZES[lKey];
  const isLastLesson = activeM === MODULES.length - 1 && activeL === mod.lessons.length - 1;

  const { completed, quizScores } = progress;

  /* ── THE one lock predicate ───────────────────────────────────────────
     Who may open lesson (mi, li). Signed-in learners follow the sequential
     unlock rule; signed-out readers get whatever is marked public.

     One function, passed to everyone who asks the question. It used to be
     written out three times — here, in the sidebar's own isOpen, and inline
     in the sidebar's click handler — and the third copy checked only
     isLessonUnlocked, with no signed-out branch. Signed out, `completed` is
     empty, so that copy admitted lesson 1 and silently rejected lessons 2 and
     3: the sidebar drew them as open, the handler dropped the click, and the
     reader got a dead control with no explanation.

     The bug was the duplication, not the branch. Do not re-inline this. */
  const canOpen = useCallback(
    (mi, li, completedOverride) => (user
      ? isLessonUnlocked(mi, li, completedOverride ?? completed, quizScores)
      : isPublicLesson(mi, li)),
    [user, completed, quizScores],
  );

  /* ── Unlock enforcement on the URL path ────────────────────────────────
     Until lessons had URLs, isLessonUnlocked() was consulted only by the
     sidebar, so the sequential rule held because the sidebar was the only way
     in. Real URLs made every lesson directly addressable and that implicit
     gate disappeared — a learner on lesson 3 could simply type the URL of
     lesson 26.

     Enforced here rather than by redirecting to the furthest unlocked lesson:
     a redirect makes the URL lie, so a shared link silently shows something
     else and the reader is bounced with no explanation. Rendering a locked
     state at the lesson's own address keeps the URL honest and says why. */
  const lessonUnlocked = canOpen(activeM, activeL);

  /* Giving the quiz its own URL made it directly addressable, and the quiz
     branch returns before the lesson view's locked state is ever reached — so
     without this a reader could type the quiz URL of lesson 26 and take it.
     The old /quiz could not be abused this way only because it had no address
     of its own, which is the same accident that made the unlock rule hold
     before lessons had URLs.

     Redirected to the lesson rather than shown a locked quiz: the lesson's own
     address already renders a locked state that explains what is missing, so
     this sends the reader to the explanation instead of duplicating it. */
  useEffect(() => {
    if (page !== 'quiz' || !ready || !user) return;
    if (!lessonUnlocked) router.replace(lessonHref(activeM, activeL));
  }, [page, ready, user, lessonUnlocked, activeM, activeL]); // eslint-disable-line react-hooks/exhaustive-deps

  // Furthest lesson they can actually open, for the "continue" action.
  const furthestOpen = useMemo(() => {
    if (!user) return { m: 0, l: 0 };
    let best = { m: 0, l: 0 };
    MODULES.forEach((mm, mi) => mm.lessons.forEach((_, li) => {
      if (isLessonUnlocked(mi, li, completed, quizScores)) best = { m: mi, l: li };
    }));
    return best;
  }, [user, completed, quizScores]);
  // The same predicate /api/certificates/issue uses — see isCourseComplete()
  // in courseData.js. Was `Object.keys(completed).length === TOTAL_LESSONS`,
  // a second definition that counted keys rather than completions.
  const allDone = isCourseComplete(completed);

  /* Also unlock cert access for students who already have an issued cert
     (covers: course updated with new lessons after they graduated, or any
     edge-case where completedCount doesn't equal TOTAL_LESSONS exactly) */
  const [hasCert, setHasCert] = useState(null);
  useEffect(() => {
    if (userId) {
      getUserCert(userId).then(cert => setHasCert(!!cert)).catch(() => setHasCert(false));
    }
  }, [userId]);

  const canSeeCert    = allDone || hasCert === true;
  const certResolved  = allDone || hasCert !== null;

  useEffect(() => {
    if (page === 'cert' && ready && user && certResolved && !canSeeCert) {
      router.replace('/course');
    }
  }, [page, ready, user, certResolved, canSeeCert]); // eslint-disable-line react-hooks/exhaustive-deps

  /* quiz score helpers */
  const quizScore  = quizScores[lKey];
  const quizPct    = quizScore ? Math.round(quizScore.score / quizScore.total * 100) : 0;
  const quizPassed = quizScore ? quizPct >= PASS_THRESHOLD : false;

  /* can the "Next →" button fire? */
  const canAdvance = !quiz || quizPassed;

  /* ── The single arrival path ──────────────────────────────────────────
     Everything that must happen when a reader lands on a lesson lives here,
     however they arrived: sidebar click, next/prev, a shared link, or the
     back button.

     navigate() previously did four things inline — set position, record the
     resume point, reset scroll, close the mobile drawer. Three of those were
     incidental to navigation and invisible until a second entry point
     existed; when real URLs arrived, URL entry silently skipped all three.
     Consolidating means a future entry point cannot miss them either. */
  useEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
    if (isMobile) setSidebarOpen(false);

    // Resume point. updateProgress debounces at 800ms and clears its pending
    // timer on each call, so paging quickly through lessons collapses to one
    // write rather than one per lesson. Skipped when the position already
    // matches, so an ordinary page load writes nothing, and skipped entirely
    // when signed out (updateProgress also no-ops without a userId).
    // `userId` and `ready` are in the deps and must stay there. On a cold load
    // of a lesson URL auth has not resolved when this first runs, so without a
    // dep that actually changes the effect returns here and never runs again —
    // the position does not change, so nothing retriggers it. The resume point
    // was then never recorded for anyone arriving by URL, which lesson URLs
    // made the common case.
    //
    // It must be `userId`, not `user?.id`. The user object is
    // { email, name, bio, avatarUrl, nameIsDefault } and carries no id at all,
    // so `user?.id` is undefined both before and after sign-in: a dep that
    // never changes, and a fix that reads correctly while doing nothing. The
    // UUID lives in its own state. This was shipped once as `user?.id` and had
    // to be corrected after the deployed behaviour was checked; the build was
    // green either way.
    //
    // `ready` also gates the write so it cannot fire before progress has
    // loaded. updateProgress builds the row from current state, so writing
    // against a not-yet-hydrated progress would persist an empty `completed`.
    if (!ready || !user || !userId) return;
    // LOAD-BEARING: second of the two cycle brakes (see the resume effect).
    // The resume effect sets position FROM lastLesson, so without this equality
    // check that write would bounce straight back as a new write. It is also
    // what makes user?.id safe to depend on: re-running after auth resolves
    // writes at most once, then the equality check stops it.
    const stored = progress?.lastLesson;
    if (stored?.m === activeM && stored?.l === activeL) return;
    updateProgress(prev => ({ ...prev, lastLesson: { m: activeM, l: activeL } }));
  }, [activeM, activeL, userId, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── Lesson prose, loaded on demand ───────────────────────────────────
     Bodies were 74% of courseData.js and are now per-module chunks. This
     fetches the one body being read.

     Task 4 note: this is a CLIENT effect, so the body arrives after hydration
     and is not in the HTML source. That is correct for gated lessons, whose
     content must stay out of the HTML — but the three PUBLIC lessons need
     their body server-rendered to satisfy "full lesson text with JavaScript
     disabled". Task 4 moves the public path to a server component; this
     effect stays for the gated path. */
  /* True when `serverBody` describes the lesson currently on screen.
     initialM/initialL identify the ROUTE's lesson; activeM/activeL identify
     what the reader is looking at. navigate() moves the second before the
     first — it sets position, then pushes the URL — so between those two there
     is a render where the server body belongs to the previous lesson. Using it
     then would show one lesson's prose under another's heading, at that
     lesson's URL. Same failure the quiz had. */
  const serverBodyApplies = serverBody != null && activeM === initialM && activeL === initialL;

  // Seeded, not empty: this is what puts the prose in the server-rendered HTML.
  const [lessonBody, setLessonBody] = useState(serverBodyApplies ? serverBody : '');
  const [bodyError,  setBodyError]  = useState(false);
  const [bodyTick,   setBodyTick]   = useState(0);   // bumped by the retry button
  const bodyReqRef = useRef('');

  useEffect(() => {
    const want = `${activeM}-${activeL}`;
    bodyReqRef.current = want;

    // Already have it from the server — don't clear and refetch. Without this
    // the effect would blank the prose on mount and reload it over the network,
    // which both flickers and throws away the point of rendering it on the
    // server in the first place.
    if (serverBodyApplies) {
      setLessonBody(serverBody);
      setBodyError(false);
      return;
    }

    let cancelled = false;
    setLessonBody('');
    setBodyError(false);

    loadLessonBody(activeM, activeL)
      .then(b => {
        // Two guards, deliberately. `cancelled` is set by this effect's cleanup,
        // which React runs before the next effect — that alone discards a stale
        // response. The ref comparison restates it in terms a reader can check
        // without reasoning about cleanup ordering: if the reader has moved on,
        // this body belongs to a lesson they are no longer looking at, and
        // rendering it would show the wrong prose under the right heading and
        // the right URL.
        if (cancelled || bodyReqRef.current !== want) return;
        setLessonBody(b);
      })
      .catch(() => {
        // A dynamic import rejects when the chunk cannot be fetched. The common
        // cause is a deploy: a client mid-session asks for hashed filenames that
        // no longer exist. Without this branch the lesson renders with no body
        // and no explanation — the same silent partial render fixed on /cert.
        if (cancelled || bodyReqRef.current !== want) return;
        setBodyError(true);
      });

    return () => { cancelled = true; };
  }, [activeM, activeL, bodyTick, serverBodyApplies, serverBody]);

  /* Warm the next lesson's chunk on arrival. Without this, every next/prev
     click waits on a network fetch that used to be instant, which shows as a
     flicker on each navigation. Prefetching on arrival means the chunk is
     usually already cached by the time the reader clicks. */
  useEffect(() => {
    const m = MODULES[activeM];
    if (!m) return;
    const nextM = activeL < m.lessons.length - 1 ? activeM : activeM + 1;
    const target = MODULES[nextM];
    if (target) prefetchModuleBodies(target.slug);
  }, [activeM, activeL]);

  const navigate = useCallback((mi, li) => {
    setActiveM(mi);
    setActiveL(li);
    // Push the canonical lesson URL so every lesson is linkable and the back
    // button steps through lessons. lessonHref is presentation only — the
    // indices above remain what progress is keyed by. Side effects are handled
    // by the arrival effect above, not here.
    router.push(lessonHref(mi, li));
  }, [router]);

  function markComplete() {
    // immediate=true: lesson completion is critical — don't risk losing it
    // if the user closes the tab before the 800ms debounce fires.
    updateProgress(prev => ({
      ...prev,
      completed: { ...prev.completed, [lKey]: true },
    }), true);
    // Auto-advance after a brief delay so the save registers.
    // On the last lesson, go straight to the certificate page.
    setTimeout(() => {
      if (activeM === MODULES.length - 1 && activeL === mod.lessons.length - 1) {
        router.push('/cert');
      } else {
        goNext();
      }
    }, 250);
  }

  function goNext() {
    /* auto-complete no-quiz lessons when user advances */
    const autoCompleting = !quiz && !completed[lKey];
    if (autoCompleting) {
      updateProgress(prev => ({
        ...prev,
        completed: { ...prev.completed, [lKey]: true },
      }));
    }

    let nm, nl;
    if (activeL < mod.lessons.length - 1)   { nm = activeM;     nl = activeL + 1; }
    else if (activeM < MODULES.length - 1)  { nm = activeM + 1; nl = 0; }
    else return; // last lesson of the last module — nowhere to go

    /* Ask, rather than rely on the callers. Until now goNext had no unlock
       check of its own and was safe only because every control that reaches it
       renders under a condition that happens to imply the next lesson is
       unlocked. That is the same shape as the four bugs this codebase has
       already produced: a rule that holds because of what is true elsewhere
       instead of because someone checked.

       The override matters. updateProgress is a setState, so `completed` in
       this closure still lacks the lesson we are completing on this very call.
       Checking against it would read the next lesson as locked and silently
       refuse to advance — turning a safety guard into the exact dead control
       it exists to prevent. Currently unreachable (all 26 lessons have
       quizzes), which is precisely why it would have gone unnoticed. */
    const effectiveCompleted = autoCompleting ? { ...completed, [lKey]: true } : completed;
    if (!canOpen(nm, nl, effectiveCompleted)) return;

    navigate(nm, nl);
  }

  function goPrev() {
    if (activeL > 0) {
      navigate(activeM, activeL - 1);
    } else if (activeM > 0) {
      navigate(activeM - 1, MODULES[activeM - 1].lessons.length - 1);
    }
  }

  /* Every deliberate "create an account" CTA routes through here.

     The redirect effect also writes pe_return_to, but only when a signed-out
     visitor is bounced off a protected page. A reader who finishes the free
     preview and *chooses* to sign up never trips that branch, so before this
     existed all eight signup CTAs dropped them on /course afterwards rather
     than back at the lesson that convinced them. Same key, same one-shot read
     in handleAuth, so the two paths cannot both fire and disagree. */
  const goSignUp = useCallback(() => {
    try {
      if (pathname?.startsWith('/course/')) sessionStorage.setItem('pe_return_to', pathname);
    } catch { /* private mode — fall back to /course */ }
    router.push('/auth');
  }, [pathname, router]);

  function onQuizDone(result) {
    /* Only mark lesson complete when quiz is PASSED; never un-complete a prior pass */
    // immediate=true: quiz scores are critical data — save right away.
    const isNewCompletion = result.passed && !progress.completed[lKey];
    updateProgress(prev => ({
      ...prev,
      quizScores: { ...prev.quizScores, [lKey]: result },
      completed:  (result.passed || prev.completed[lKey])
        ? { ...prev.completed, [lKey]: true }
        : prev.completed,
    }), true);
    // If the user just passed the very last quiz, go straight to the certificate.
    if (isNewCompletion && activeM === MODULES.length - 1 && activeL === mod.lessons.length - 1) {
      router.push('/cert');
    } else {
      // Back to the lesson's own URL. setPage('course') sent them to /course,
      // which then had to re-derive which lesson that was from lastLesson —
      // the same inference this route exists to remove.
      router.push(lessonHref(activeM, activeL));
    }
  }

  async function handleAuth(mode, name, email, password) {
    return mode === 'register' ? register(name, email, password) : login(email, password);
  }

  /* ── Splash ─────────────────────────────────────────────────────────
     Show until auth resolves AND the 1.3s minimum has elapsed.
     On client-side navigation splashDone starts as true so this is skipped. */
  /* The splash is skipped when this route can render meaningfully without
     knowing who the reader is — a public lesson whose body arrived from the
     server.

     This is the line that actually decided the site had no crawlable content.
     `splashDone` initialises to `ready`, and `ready` is false on the server, so
     every route server-rendered <SplashScreen /> and nothing else: all three
     page types shipped byte-identical HTML whose only visible text was this
     component's keyframes. Passing a body in without this change would have
     produced a green build, a passing route, and still-empty HTML.

     The landing page qualifies for the same reason and needs no body: it is
     marketing copy that reads identically to everyone, so there is nothing to
     wait for. It is also the single most valuable URL on the site to have in
     the index, and it was shipping 489 characters of CSS.

     Server and client agree on the condition, so hydration matches. The cost
     is that a signed-in reader cold-loading a public lesson or the landing
     page briefly sees the signed-out rendering before auth resolves. On the
     landing page they are then redirected to /course as before; previously
     that wait happened behind the splash. Client-side navigation is
     unaffected.

     THAT FLASH IS NOT A CONSEQUENCE OF HOW THIS WAS BUILT. It is inherent to
     server-rendering anything while the session lives in localStorage, which
     the server cannot read. Restructuring / as a server page with client
     islands would flash identically, for the same reason. The only fix is
     moving auth to cookies, which is a substantially larger change. Do not
     read this paragraph as a reason to redo the work a different way. */
  const canRenderWithoutAuth = serverBody != null || page === 'landing';
  if (!canRenderWithoutAuth && ((!ready && !forceReady) || !splashDone)) return <SplashScreen />;

  /* ── URL-driven routing ─────────────────────────────────────────────
     Each section has its own path.

     The `!user` term below is the real auth guard, not the redirect effect.
     router.replace() is asynchronous, so a signed-out visitor to a protected
     path renders at least one frame before it fires; without this term that
     frame would run the course branch with user === null. Keep it.

     It must carry the same public-lesson exemption as the redirect, or the two
     disagree and the redirect's exemption is dead code — which is exactly the
     bug this fixes: 3b exempted public lessons from the redirect but not from
     this branch, so signed-out readers of Module 01 got the login page and the
     ungating never actually reached anyone. */
  if (page === 'landing') return (
    <Landing
      startHref={user ? '/course' : '/auth'}
      loginHref={user ? '/course' : '/auth'}
      reviews={reviews}
    />
  );

  if (page === 'auth' || (!user && !onPublicLesson)) return (
    <AuthPage onAuth={async (mode, name, email, password) => {
      const result = await handleAuth(mode, name, email, password);
      if (result.ok && !result.needsConfirm) {
        // Deep-link-then-login: return them where they asked to go, not a
        // generic dashboard. Same answer the redirect effect uses; see
        // resolvePostAuthDest above.
        router.push(resolvePostAuthDest());
      }
      return result;
    }} />
  );

  // The redirect above is an effect, so it fires after this render. Without
  // this the locked quiz would paint for a frame before it vanished.
  /* One-time acceptance for accounts predating the documents.
     Placed after the landing and auth branches so it never interrupts a
     signed-out reader, and before every signed-in surface so it cannot be
     stepped around by going straight to a URL. /privacy and /terms are their
     own routes outside CourseApp, so the documents stay readable from here.

     Gated on CONSENT_PROMPT_ENABLED, which is separate from DOCS_PUBLISHED on
     purpose. Publishing the documents is invisible to existing users; putting
     a blocking screen in front of all 763 accounts is not. Those decisions
     should not share an edit. It is also a one-shot prompt — whoever sees it
     is never asked again — so it should never fire as a side effect of
     something else. consented_at IS NULL finds the same people whenever it
     runs. */
  if (CONSENT_PROMPT_ENABLED && user && user.consentedAt == null) {
    return (
      <ConsentGate
        userName={user.nameIsDefault ? '' : user.name}
        onAccept={acceptTerms}
        onSignOut={() => { logout(); router.replace('/'); }}
      />
    );
  }

  if (page === 'quiz' && !lessonUnlocked) return <SplashScreen />;

  if (page === 'quiz') return (
    <QuizView
      mod={mod} lKey={lKey}
      prevScore={quizScores[lKey]}
      onDone={onQuizDone}
      onBack={() => router.push(lessonHref(activeM, activeL))}
    />
  );

  // Guard: only let users who have earned the cert access /cert.
  // Without this, anyone could navigate to /cert directly and issue themselves
  // a certificate with partial/zero quiz scores.
  if (page === 'cert') {
    if (!certResolved) return <SplashScreen />;
    if (!canSeeCert) return null;
    return (
      <CertificatePage
        user={user}
        userId={userId}
        quizScores={quizScores}
        updateProfile={updateProfile}
        issueCertificate={issueCertificate}
        callAuthed={callAuthed}
        onBack={() => { setHasCert(true); router.push('/course'); }}
      />
    );
  }

  if (page === 'profile') return (
    <ProfilePage
      user={user}
      userId={userId}
      progress={progress}
      canSeeCert={canSeeCert}
      updateProfile={updateProfile}
      updatePassword={updatePassword}
      callAuthed={callAuthed}
      onBack={() => router.push('/course')}
      onLogout={() => { logout(); router.replace('/'); }}
      onCert={() => router.push('/cert')}
    />
  );

  /* ── COURSE VIEW ────────────────────────────────────────────────────── */
  return (
    <div style={{ display: 'flex', height: '100dvh', background: T.bg, overflow: 'hidden', position: 'relative' }}>

      {/* mobile overlay */}
      {isMobile && sidebarOpen && (
        <div onClick={() => setSidebarOpen(false)} style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)',
          zIndex: 40, backdropFilter: 'blur(2px)',
        }} />
      )}

      {/* sidebar */}
      <div style={{
        position: isMobile ? 'fixed' : 'relative',
        top: 0, left: 0, bottom: 0,
        zIndex: isMobile ? 50 : 'auto',
        transform: sidebarOpen ? 'translateX(0)' : 'translateX(-272px)',
        transition: 'transform 0.25s ease',
        height: '100%', flexShrink: 0,
        boxShadow: (isMobile && sidebarOpen) ? '4px 0 24px rgba(0,0,0,0.08)' : 'none',
      }}>
        <Sidebar
          user={user}
          activeM={activeM}
          activeL={activeL}
          progress={progress}
          quizScores={quizScores}
          onNavigate={(mi, li) => { if (canOpen(mi, li)) navigate(mi, li); }}
          isOpen={canOpen}
          canSeeCert={canSeeCert}
          onCert={() => router.push('/cert')}
          onProfile={() => router.push('/profile')}
          onLogout={() => { logout(); router.replace('/'); }}
          isMobile={isMobile}
          completed={completed}
          onSignUp={goSignUp}
        />
      </div>

      {/* main */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0 }}>

        {/* top bar */}
        <header style={{
          height: 54, padding: '0 clamp(12px,3vw,20px)',
          borderBottom: `1px solid ${T.border}`,
          display: 'flex', alignItems: 'center', gap: 10,
          background: T.bg, flexShrink: 0,
        }}>
          <button
            onClick={() => setSidebarOpen(s => !s)}
            aria-label={sidebarOpen ? 'Hide course menu' : 'Show course menu'}
            aria-expanded={sidebarOpen}
            style={{
              background: 'none', border: `1px solid ${T.border}`,
              color: T.muted, cursor: 'pointer', padding: '6px 9px',
              borderRadius: 6, fontSize: 14, lineHeight: 1, flexShrink: 0,
              transition: 'all 0.15s',
            }}
            onMouseEnter={e => e.currentTarget.style.borderColor = T.border2}
            onMouseLeave={e => e.currentTarget.style.borderColor = T.border}
          >☰</button>

          {/* breadcrumb */}
          <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              onClick={() => router.push('/')}
              style={{
                background: 'none', border: 'none', fontFamily: T.mono,
                fontSize: 9, color: T.dim, cursor: 'pointer', padding: 0,
                letterSpacing: '0.08em', flexShrink: 0, transition: 'color 0.15s',
              }}
              onMouseEnter={e => e.currentTarget.style.color = T.accent}
              onMouseLeave={e => e.currentTarget.style.color = T.dim}
            >HOME</button>
            <span style={{ color: T.faint, fontSize: 10 }}>›</span>
            <span style={{ fontFamily: T.mono, fontSize: 9, color: mod.color, letterSpacing: '0.08em', flexShrink: 0 }}>
              {mod.tag}
            </span>
            <span style={{ color: T.faint, fontSize: 10 }}>›</span>
            <span style={{
              fontFamily: T.font, fontWeight: 600, fontSize: 13, color: T.text,
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
            }}>{lesson.title}</span>
          </div>

          {/* right actions */}
          <div style={{ display: 'flex', gap: 6, flexShrink: 0, alignItems: 'center' }}>
            {canSeeCert && !isMobile && (
              <button
                onClick={() => router.push('/cert')}
                style={{
                  background: T.accentLight, border: `1px solid ${T.accentBorder}`,
                  color: T.accent, cursor: 'pointer', padding: '6px 12px',
                  borderRadius: 6, fontSize: 11, fontWeight: 700, fontFamily: T.font,
                  transition: 'all 0.15s',
                }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(129,140,248,0.18)'}
                onMouseLeave={e => e.currentTarget.style.background = T.accentLight}
              >🎓 Certificate</button>
            )}
            <button
              onClick={goPrev}
              disabled={activeM === 0 && activeL === 0}
              aria-label="Previous lesson"
              style={{
                background: T.bg2, border: 'none', color: T.muted,
                cursor: (activeM === 0 && activeL === 0) ? 'default' : 'pointer',
                padding: '7px 12px', borderRadius: 6, fontSize: 13,
                fontFamily: T.font, fontWeight: 700,
                opacity: (activeM === 0 && activeL === 0) ? 0.35 : 1,
                transition: 'all 0.15s',
              }}
            >‹</button>

            {/* Signup CTA (signed out) OR Quiz OR Next OR Certificate */}
            {!user ? (
              /* canAdvance is `!quiz || quizPassed`, and every lesson has a
                 quiz a signed-out reader cannot take — so without this branch
                 the pager showed "Quiz →" on all three preview lessons and
                 every click dead-ended on the login page. The locked card
                 below already explains the quiz; this asks for the account. */
              <button
                onClick={goSignUp}
                style={{
                  background: mod.color, border: 'none', color: '#fff',
                  cursor: 'pointer', padding: '7px 14px', borderRadius: 6,
                  fontSize: 12, fontWeight: 700, fontFamily: T.font,
                  transition: 'all 0.15s', whiteSpace: 'nowrap',
                }}
                onMouseEnter={e => e.currentTarget.style.opacity = '0.88'}
                onMouseLeave={e => e.currentTarget.style.opacity = '1'}
              >{isMobile ? 'Sign up →' : 'Create free account →'}</button>
            ) : !canAdvance ? (
              <button
                onClick={() => router.push(quizHref(activeM, activeL))}
                style={{
                  background: mod.color, border: 'none', color: '#fff',
                  cursor: 'pointer', padding: '7px 14px', borderRadius: 6,
                  fontSize: 12, fontWeight: 700, fontFamily: T.font,
                  transition: 'all 0.15s', whiteSpace: 'nowrap',
                }}
                onMouseEnter={e => e.currentTarget.style.opacity = '0.88'}
                onMouseLeave={e => e.currentTarget.style.opacity = '1'}
              >Quiz →</button>
            ) : isLastLesson && canSeeCert ? (
              /* Course is done — jump to the certificate */
              <button
                onClick={() => router.push('/cert')}
                style={{
                  background: T.success, border: 'none', color: '#fff',
                  cursor: 'pointer', padding: '7px 14px', borderRadius: 6,
                  fontSize: 12, fontWeight: 700, fontFamily: T.font,
                  transition: 'all 0.15s', whiteSpace: 'nowrap',
                  boxShadow: '0 4px 14px rgba(52,211,153,0.40)',
                }}
                onMouseEnter={e => e.currentTarget.style.opacity = '0.88'}
                onMouseLeave={e => e.currentTarget.style.opacity = '1'}
              >🎓 Certificate</button>
            ) : (
              <button
                onClick={goNext}
                disabled={isLastLesson}
                style={{
                  background: mod.color, border: 'none', color: '#fff',
                  cursor: isLastLesson ? 'default' : 'pointer',
                  padding: '7px 14px', borderRadius: 6,
                  fontSize: 12, fontWeight: 700, fontFamily: T.font,
                  transition: 'all 0.15s', whiteSpace: 'nowrap',
                  opacity: isLastLesson ? 0.4 : 1,
                }}
                onMouseEnter={e => { if (e.currentTarget.style.opacity !== '0.4') e.currentTarget.style.opacity = '0.88'; }}
                onMouseLeave={e => { if (e.currentTarget.style.opacity !== '0.4') e.currentTarget.style.opacity = '1'; }}
              >Next →</button>
            )}
          </div>
        </header>

        {/* scrollable content — video + notes in one view */}
        <main ref={contentRef} style={{ flex: 1, overflowY: 'auto' }}>
          {!lessonUnlocked ? (
            <div style={{ padding: 'clamp(24px,5vw,48px) clamp(16px,4vw,32px)', maxWidth: 640, margin: '0 auto' }}>
              <ModPill icon={mod.icon} title={mod.title} color={mod.color} />
              <h1 style={{
                fontFamily: T.display, fontWeight: 700,
                fontSize: 'clamp(18px,3vw,24px)', color: T.text,
                letterSpacing: '-0.03em', margin: '10px 0 20px', lineHeight: 1.2,
              }}>{lesson.title}</h1>
              <LockedPanel
                variant="locked"
                title="Not unlocked yet"
                body={`Lessons open in order, so the ones before this need finishing first — including passing their quizzes. This link will work as soon as you get here.`}
                primaryLabel="Go to my next lesson"
                onPrimary={() => navigate(furthestOpen.m, furthestOpen.l)}
              />
            </div>
          ) : (
          <LessonView
            lesson={lesson}
            mod={mod}
            lKey={lKey}
            lessonBody={lessonBody}
            bodyError={bodyError}
            onRetryBody={() => setBodyTick(t => t + 1)}
            completed={completed}
            quiz={quiz}
            quizScore={quizScore}
            quizPassed={quizPassed}
            quizPct={quizPct}
            activeL={activeL}
            onQuiz={() => router.push(quizHref(activeM, activeL))}
            onMarkComplete={markComplete}
            goNext={goNext}
            isLastLesson={isLastLesson}
            canSeeCert={canSeeCert}
            onCert={() => router.push('/cert')}
            signedOut={!user}
            onSignUp={goSignUp}
            isLastPublicLesson={!user && isPublicLesson(activeM, activeL)
              && !isPublicLesson(activeM, activeL + 1)}
          />
          )}
        </main>
      </div>
    </div>
  );
}

/* ── Combined Lesson View: video + notes in single scroll ──────────────── */
function LessonView({ lesson, mod, lKey, lessonBody, bodyError, onRetryBody, completed, quiz, quizScore, quizPassed, quizPct, activeL, onQuiz, onMarkComplete, goNext, isLastLesson, canSeeCert, onCert, signedOut = false, onSignUp, isLastPublicLesson = false }) {
  const isComplete = completed[lKey];
  const [mi, li] = lKey.split('-').map(Number);
  const isCourseStart = mi === 0 && li === 0;

  return (
    <div>
      {/* ── Course welcome banner (first lesson only) ── */}
      {isCourseStart && (
        <div style={{
          background: `linear-gradient(135deg, ${mod.color}12, ${mod.color}06)`,
          borderBottom: `1px solid ${mod.color}20`,
          padding: 'clamp(20px,4vw,32px) clamp(16px,4vw,32px) clamp(16px,3vw,24px)',
        }}>
          <div style={{ maxWidth: 860, margin: '0 auto' }}>
            <div style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              background: `${mod.color}18`, border: `1px solid ${mod.color}30`,
              borderRadius: 20, padding: '4px 12px', marginBottom: 14,
            }}>
              <span style={{ fontSize: 12 }}>🎓</span>
              <span style={{ fontFamily: T.mono, fontSize: 10, color: mod.color, letterSpacing: '0.1em', fontWeight: 600 }}>
                COURSE INTRODUCTION
              </span>
            </div>
            <h2 style={{
              fontFamily: T.display, fontWeight: 800, fontSize: 'clamp(20px,3vw,28px)',
              color: T.text, margin: '0 0 12px', letterSpacing: '-0.03em', lineHeight: 1.2,
            }}>
              Welcome to Prompten
            </h2>
            <p style={{
              fontFamily: T.font, fontSize: 'clamp(13px,1.8vw,15px)', color: T.muted,
              lineHeight: 1.7, margin: '0 0 16px', maxWidth: 680,
            }}>
              This course takes you from zero to confident — no AI background required. You'll learn how to communicate with AI models so they produce exactly what you need, every time. By the end, you'll have a practical, hands-on toolkit of prompting techniques used by professionals building real AI-powered workflows.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {[
                { Icon: IconModules,     label: `${MODULES.length} Modules` },
                { Icon: IconBook,        label: `${TOTAL_LESSONS} Lessons` },
                { Icon: IconCheckCircle, label: 'Quizzes & Certificate' },
                { Icon: IconSprout,      label: 'Beginner Friendly' },
              ].map(({ Icon, label }) => (
                <div key={label} style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  background: T.bg2, border: `1px solid ${T.border}`,
                  borderRadius: 8, padding: '6px 12px',
                }}>
                  <Icon color={mod.color} size={13} />
                  <span style={{ fontFamily: T.mono, fontSize: 10, color: T.dim, letterSpacing: '0.05em' }}>{label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Lesson intro (shown for every lesson) ── */}
      {lesson.intro && (
        <div style={{
          padding: 'clamp(14px,3vw,20px) clamp(16px,4vw,32px)',
          borderBottom: `1px solid ${T.border}`,
          background: T.bg1,
        }}>
          <div style={{ maxWidth: 860, margin: '0 auto', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <div style={{
              width: 32, height: 32, borderRadius: 8, flexShrink: 0, marginTop: 1,
              background: `${mod.color}14`, border: `1px solid ${mod.color}28`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 14,
            }}>▶</div>
            <p style={{
              fontFamily: T.font, fontSize: 'clamp(15px,1.8vw,16px)', color: T.muted,
              lineHeight: 1.7, margin: 0,
            }}>
              {lesson.intro}
            </p>
          </div>
        </div>
      )}

      {/* ── Concept illustration ── */}
      {/* Every lesson opens with a hand-sketched SVG diagram (LessonArt)
          that visually explains the core idea — replaces the old videos. */}
      <div style={{ background: T.bg1, borderBottom: `1px solid ${T.border}` }}>
        <div style={{ maxWidth: 1000, margin: '0 auto', padding: 'clamp(10px,2.5vw,24px)' }}>
          {/* Tap/click (or Enter on the button) opens the diagram full screen —
              at phone width the inline size is unreadable. See DiagramLightbox. */}
          <DiagramLightbox
            title={lesson.title}
            renderDiagram={(idPrefix) => (
              <LessonArt mi={mi} li={li} color={mod.color} tag={mod.tag} title={lesson.title} idPrefix={idPrefix} />
            )}
          />
        </div>
      </div>

      <div style={{ padding: 'clamp(20px,4vw,28px) clamp(16px,4vw,32px)', maxWidth: 924, margin: '0 auto' }}>

        {/* ── Lesson header ── */}
        <ModPill icon={mod.icon} title={mod.title} color={mod.color} />

        <h1 style={{
          fontFamily: T.display, fontWeight: 700,
          fontSize: 'clamp(18px,3vw,24px)', color: T.text,
          letterSpacing: '-0.03em', margin: '10px 0 8px', lineHeight: 1.2,
        }}>
          {lesson.title}
        </h1>

        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center', marginBottom: 24 }}>
          <span style={{ fontFamily: T.mono, fontSize: 11, color: T.dim }}>⏱ {lesson.dur} read</span>
          {isComplete && !quizScore && (
            <span style={{ fontFamily: T.mono, fontSize: 11, color: T.success }}>✓ COMPLETED</span>
          )}
          {quizScore && (
            <span style={{
              fontFamily: T.mono, fontSize: 11,
              color: getGrade(quizPct).color,
            }}>
              Quiz: {quizScore.score}/{quizScore.total} · {quizPct}% · {getGrade(quizPct).letter}
              {quizPassed ? ' ✓' : ' ✗'}
            </span>
          )}
        </div>

        {/* ── Notes section header ── */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16,
          paddingBottom: 10, borderBottom: `1px solid ${T.border}`,
        }}>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            background: `${mod.color}0e`, border: `1px solid ${mod.color}25`,
            borderRadius: 6, padding: '4px 10px',
          }}>
            <span style={{ fontSize: 11 }}>📄</span>
            <span style={{ fontFamily: T.mono, fontSize: 10, color: mod.color, letterSpacing: '0.08em' }}>
              LESSON NOTES
            </span>
          </div>
          <span style={{ fontFamily: T.mono, fontSize: 9, color: T.faint }}>
            Start with the diagram, then read the notes
          </span>
        </div>

        {/* ── Lesson body (notes) ── */}
        {bodyError ? (
          <div style={{
            background: 'rgba(248,113,113,0.06)',
            border: '1.5px solid rgba(248,113,113,0.30)',
            borderRadius: 12, padding: 'clamp(18px,3vw,24px)',
          }}>
            <div style={{
              fontFamily: T.display, fontWeight: 700, fontSize: 15,
              color: T.text, marginBottom: 6,
            }}>
              This lesson&apos;s text didn&apos;t load
            </div>
            <p style={{
              fontFamily: T.font, fontSize: 13.5, color: T.muted,
              lineHeight: 1.65, margin: '0 0 16px',
            }}>
              This usually means the site updated while your tab was open, so
              reloading fixes it. Your progress is safe either way.
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button onClick={() => window.location.reload()} style={{
                background: T.accent, border: 'none', color: '#fff',
                padding: '10px 20px', borderRadius: 9, cursor: 'pointer',
                fontFamily: T.font, fontWeight: 700, fontSize: 13,
              }}>Reload the page</button>
              <button onClick={onRetryBody} style={{
                background: 'none', border: `1px solid ${T.border2}`, color: T.muted,
                padding: '10px 18px', borderRadius: 9, cursor: 'pointer',
                fontFamily: T.font, fontWeight: 600, fontSize: 13,
              }}>Try again</button>
            </div>
          </div>
        ) : (
          <LessonBody text={lessonBody || ''} color={mod.color} />
        )}

        {/* ── Quiz card OR completion / mark-complete actions ── */}
        <div style={{ marginTop: 40, paddingTop: 24, borderTop: `1px solid ${T.border}` }}>
          {signedOut ? (
            /* ── Reading is free; the interactive layer needs an account ──
               Shown rather than hidden, so the value of signing up is legible
               from inside the lesson rather than only at a wall. */
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <FreeLessonNav mi={mi} li={li} color={mod.color} />
              <LockedPanel
                compact icon="📝"
                title={quiz ? `Quiz — ${quiz.questions.length} questions` : 'Lesson quiz'}
                body="Check what you picked up, graded instantly."
                primaryLabel="Create free account"
                onPrimary={onSignUp}
              />
              <LockedPanel
                compact icon="📊"
                title="Save your progress"
                body="Pick up where you left off, on any device."
                primaryLabel="Create free account"
                onPrimary={onSignUp}
              />
              <LockedPanel
                compact icon="🎓"
                title="Certificate of completion"
                body="Finish the course and earn a shareable certificate."
                primaryLabel="Create free account"
                onPrimary={onSignUp}
              />

              {isLastPublicLesson && (
                <div style={{
                  marginTop: 10, padding: 'clamp(20px,4vw,28px)',
                  borderRadius: 14, textAlign: 'center',
                  background: `linear-gradient(135deg, ${T.accentLight}, rgba(192,132,252,0.06))`,
                  border: `1.5px solid ${T.accentBorder}`,
                }}>
                  <div style={{
                    fontFamily: T.display, fontWeight: 800,
                    fontSize: 'clamp(17px,2.6vw,21px)', color: T.text,
                    letterSpacing: '-0.03em', marginBottom: 8,
                  }}>
                    That&apos;s the end of the free preview
                  </div>
                  <p style={{
                    fontFamily: T.font, fontSize: 13.5, color: T.muted,
                    lineHeight: 1.7, margin: '0 auto 18px', maxWidth: 420,
                  }}>
                    You&apos;ve finished Module 01. The remaining 23 lessons cover
                    the techniques the rest of the course is built on — chain-of-thought,
                    prompt chaining, RAG, evaluation and agentic patterns.
                    Free, no card needed.
                  </p>
                  <button onClick={onSignUp} style={{
                    background: T.accent, border: 'none', color: '#fff',
                    padding: '13px 30px', borderRadius: 10, cursor: 'pointer',
                    fontFamily: T.font, fontWeight: 700, fontSize: 14.5,
                    boxShadow: '0 4px 16px rgba(99,102,241,0.35)',
                  }}>Continue the course — free →</button>
                </div>
              )}
            </div>
          ) : quiz ? (
            <QuizCard
              quiz={quiz}
              mod={mod}
              onQuiz={onQuiz}
              quizPassed={quizPassed}
              quizScore={quizScore}
              quizPct={quizPct}
            />
          ) : isComplete ? (
            /* ── Lesson already done ── */
            isLastLesson && canSeeCert ? (
              /* Course complete! */
              <div style={{
                background: `linear-gradient(135deg, rgba(52,211,153,0.08) 0%, rgba(129,140,248,0.06) 100%)`,
                border: '1.5px solid rgba(52,211,153,0.30)',
                borderRadius: 14, padding: '28px 24px', textAlign: 'center',
              }}>
                <div style={{ fontSize: 36, marginBottom: 10 }}>🎉</div>
                <div style={{
                  fontFamily: T.display, fontWeight: 800,
                  fontSize: 'clamp(18px,3vw,22px)', color: T.text,
                  letterSpacing: '-0.03em', marginBottom: 6,
                }}>
                  Course Complete!
                </div>
                <p style={{
                  fontFamily: T.font, fontSize: 13, color: T.muted,
                  lineHeight: 1.7, margin: '0 auto 20px', maxWidth: 400,
                }}>
                  You&apos;ve finished every lesson in Prompt Engineering.
                  Your certificate is ready to download and share.
                </p>
                <button
                  onClick={onCert}
                  style={{
                    background: `linear-gradient(135deg, #059669 0%, #34d399 100%)`,
                    border: 'none', color: '#fff',
                    cursor: 'pointer', padding: '13px 28px', borderRadius: 10,
                    fontSize: 14, fontWeight: 700, fontFamily: T.font,
                    transition: 'all 0.15s', whiteSpace: 'nowrap',
                    boxShadow: '0 6px 20px rgba(52,211,153,0.40)',
                  }}
                  onMouseEnter={e => { e.currentTarget.style.opacity = '0.88'; e.currentTarget.style.transform = 'translateY(-1px)'; }}
                  onMouseLeave={e => { e.currentTarget.style.opacity = '1'; e.currentTarget.style.transform = 'none'; }}
                >
                  🎓 View Your Certificate →
                </button>
              </div>
            ) : (
              /* Mid-course completed lesson */
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 16, color: T.success }}>✓</span>
                  <span style={{ fontFamily: T.mono, fontSize: 11, color: T.success, letterSpacing: '0.06em' }}>LESSON COMPLETED</span>
                </div>
                <button
                  onClick={goNext}
                  style={{
                    background: `${mod.color}0e`, border: `1px solid ${mod.color}28`,
                    color: mod.color, cursor: 'pointer', padding: '10px 20px', borderRadius: 8,
                    fontSize: 12, fontWeight: 700, fontFamily: T.mono, letterSpacing: '0.06em',
                    transition: 'all 0.15s',
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = `${mod.color}1a`}
                  onMouseLeave={e => e.currentTarget.style.background = `${mod.color}0e`}
                >NEXT LESSON →</button>
              </div>
            )
          ) : (
            /* ── Not yet complete (no quiz) ── */
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <div style={{ fontFamily: T.mono, fontSize: 10, color: T.dim, letterSpacing: '0.08em', marginBottom: 4 }}>
                  LESSON {activeL + 1} · NO QUIZ
                </div>
                <div style={{ fontFamily: T.font, fontSize: 13, color: T.muted }}>
                  Studied the diagram and read the notes? Mark this lesson done.
                </div>
              </div>
              <button
                onClick={onMarkComplete}
                style={{
                  background: mod.color, border: 'none', color: '#fff',
                  cursor: 'pointer', padding: '11px 22px', borderRadius: 8,
                  fontSize: 13, fontWeight: 700, fontFamily: T.font,
                  transition: 'all 0.15s', whiteSpace: 'nowrap',
                  boxShadow: `0 4px 16px ${mod.color}40`,
                }}
                onMouseEnter={e => e.currentTarget.style.opacity = '0.88'}
                onMouseLeave={e => e.currentTarget.style.opacity = '1'}
              >
                {isLastLesson ? '✓ Complete & Get Certificate →' : '✓ Mark Complete →'}
              </button>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}

/* ── Quiz Card (inside lesson view) ────────────────────────────────────── */
function QuizCard({ quiz, mod, onQuiz, quizPassed, quizScore, quizPct }) {
  return (
    <div style={{
      background: T.bg1, border: `1.5px solid ${quizPassed ? T.success + '30' : mod.color + '22'}`,
      borderRadius: 12, padding: 'clamp(16px,3vw,22px) clamp(16px,3vw,22px)',
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      gap: 16, flexWrap: 'wrap',
    }}>
      <div style={{ flex: 1, minWidth: 200 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <div style={{ fontFamily: T.mono, fontSize: 10, color: mod.color, letterSpacing: '0.1em' }}>
            LESSON QUIZ
          </div>
          {quizPassed && (
            <span style={{
              background: 'rgba(52,211,153,0.12)', border: '1px solid rgba(52,211,153,0.35)',
              color: T.success, fontFamily: T.mono, fontSize: 9, letterSpacing: '0.08em',
              padding: '2px 8px', borderRadius: 100,
            }}>✓ PASSED</span>
          )}
        </div>
        <div style={{ fontFamily: T.font, fontSize: 13, color: T.muted }}>
          {quiz.questions.length} questions
          {quizScore
            ? ` · Last score: ${quizScore.score}/${quizScore.total} (${quizPct}%)`
            : ' · Must score ≥' + PASS_THRESHOLD + '% to unlock the next lesson'}
        </div>
        {!quizPassed && (
          <div style={{ fontFamily: T.mono, fontSize: 9, color: T.faint, marginTop: 4 }}>
            ⚠ Complete this quiz with a passing grade to continue
          </div>
        )}
      </div>
      <button
        onClick={onQuiz}
        style={{
          background: quizPassed ? 'transparent' : mod.color,
          border: quizPassed ? `1px solid ${mod.color}40` : 'none',
          color: quizPassed ? mod.color : '#fff',
          cursor: 'pointer', padding: '10px 22px', borderRadius: 8,
          fontSize: 13, fontWeight: 700, fontFamily: T.font,
          flexShrink: 0, transition: 'all 0.15s',
          boxShadow: quizPassed ? 'none' : `0 4px 12px ${mod.color}40`,
        }}
        onMouseEnter={e => e.currentTarget.style.opacity = '0.88'}
        onMouseLeave={e => e.currentTarget.style.opacity = '1'}
      >
        {quizPassed ? 'Retake Quiz' : 'Start Quiz →'}
      </button>
    </div>
  );
}

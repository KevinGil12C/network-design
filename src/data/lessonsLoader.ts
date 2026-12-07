import type { LessonDefinition, LessonSubject } from '../engine/lessonEngine';

type LessonModule = { default: LessonDefinition };

const LESSON_MODULES = import.meta.glob<LessonModule>('../../content/*/*/lesson.json');

const subjectCache = new Map<LessonSubject, LessonDefinition[]>();

function parseSubjectAndId(path: string): { subject: string; id: string } | null {
  const match = path.match(/content\/([A-E])\/([^/]+)\/lesson\.json$/);
  if (!match) return null;
  return { subject: match[1], id: match[2] };
}

export function listAvailableLessonIds(subject?: LessonSubject): { subject: LessonSubject; id: string }[] {
  const entries: { subject: LessonSubject; id: string }[] = [];
  for (const path of Object.keys(LESSON_MODULES)) {
    const parsed = parseSubjectAndId(path);
    if (!parsed) continue;
    const subj = parsed.subject as LessonSubject;
    if (subject && subj !== subject) continue;
    entries.push({ subject: subj, id: parsed.id });
  }
  return entries.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
}

export async function loadLessonsBySubject(subject: LessonSubject): Promise<LessonDefinition[]> {
  const cached = subjectCache.get(subject);
  if (cached) return cached;

  const matchingPaths = Object.entries(LESSON_MODULES)
    .filter(([path]) => parseSubjectAndId(path)?.subject === subject)
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));

  const loaded = await Promise.all(
    matchingPaths.map(async ([, loader]) => {
      const mod = await loader();
      return mod.default;
    }),
  );

  subjectCache.set(subject, loaded);
  return loaded;
}

export async function loadLessonById(
  subject: LessonSubject,
  id: string,
): Promise<LessonDefinition | null> {
  const lessons = await loadLessonsBySubject(subject);
  return lessons.find((lesson) => lesson.id === id) ?? null;
}

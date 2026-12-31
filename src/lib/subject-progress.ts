import "server-only";
import type { User } from "@prisma/client";
import { hasSubscription } from "./access";
import { db } from "./db";
import {
  computeTopicProgress,
  isTopicInPlan,
  overallPercent,
  routeScope,
  type Route,
  type TopicProgress,
} from "./progress";

/** Most recent marked score per part (answers awaiting self-marking are ignored). */
export async function latestAwardedByPart(userId: string, partIds: string[]): Promise<Map<string, number>> {
  const answers = await db.answer.findMany({
    where: { userId, partId: { in: partIds }, pendingReview: false },
    orderBy: { createdAt: "desc" },
    select: { partId: true, awardedMarks: true },
  });
  const latest = new Map<string, number>();
  for (const answer of answers) {
    if (!latest.has(answer.partId)) latest.set(answer.partId, answer.awardedMarks);
  }
  return latest;
}

export interface TopicView {
  id: string;
  ref: string;
  title: string;
  summary: string;
  section: string;
  progress: TopicProgress;
  inPlan: boolean;
}

export async function loadSubjectProgress(subjectId: string, user: User) {
  const subject = await db.subject.findUnique({
    where: { id: subjectId },
    include: {
      topics: { orderBy: { position: "asc" } },
      components: {
        orderBy: { ref: "asc" },
        // Question banks feed practice and randomised tests but are not listed as full papers.
        include: { papers: { where: { questionBank: false }, orderBy: [{ series: "asc" }, { variant: "asc" }] } },
      },
    },
  });
  if (!subject) return null;

  // Subjects with routes only show the papers in the student's chosen combination.
  const routes = (subject.routes ?? []) as unknown as Route[];
  const enrolment = await db.enrolment.findUnique({
    where: { userId_subjectId: { userId: user.id, subjectId } },
  });
  const route = routes.find((r) => r.id === enrolment?.routeId) ?? null;
  const needsRoute = routes.length > 0 && !route;
  const scope = routeScope(route, subject.components);
  const scopedTopics = needsRoute ? [] : subject.topics.filter((t) => scope.includesSection(t.section));
  const scopedTopicIds = scopedTopics.map((t) => t.id);
  // Only questions from the student's papers count, e.g. Core students practise Core papers.
  const componentIds = (needsRoute ? [] : scope.components).map((c) => c.id);

  const parts = await db.questionPart.findMany({
    where: { topicId: { in: scopedTopicIds }, question: { paper: { componentId: { in: componentIds } } } },
    select: {
      id: true,
      topicId: true,
      marks: true,
      question: { select: { paperId: true, paper: { select: { componentId: true, questionBank: true } } } },
    },
  });
  const latest = await latestAwardedByPart(
    user.id,
    parts.map((p) => p.id),
  );
  const progress = computeTopicProgress(scopedTopicIds, parts, latest);
  const subscribed = hasSubscription(user);

  const sectionCounts = new Map<string, number>();
  const topics: TopicView[] = scopedTopics.map((topic) => {
    const indexInSection = sectionCounts.get(topic.section) ?? 0;
    sectionCounts.set(topic.section, indexInSection + 1);
    return {
      id: topic.id,
      ref: topic.ref,
      title: topic.title,
      summary: topic.summary,
      section: topic.section,
      progress: progress.get(topic.id)!,
      inPlan: isTopicInPlan(indexInSection, subscribed),
    };
  });

  // Subscribers can sit any full paper, and a practice test for any paper with questions.
  const unlockedPapers = new Set(
    subscribed ? parts.filter((p) => !p.question.paper.questionBank).map((p) => p.question.paperId) : [],
  );
  const unlockedComponents = new Set(subscribed ? parts.map((p) => p.question.paper.componentId) : []);

  return {
    subject,
    routes,
    route,
    needsRoute,
    components: needsRoute ? [] : scope.components,
    componentIds,
    enrolled: !!enrolment,
    topics,
    subscribed,
    overallPercent: overallPercent(progress),
    unlockedPapers,
    unlockedComponents,
  };
}

/**
 * Each part's most recent marked score as a fraction of its marks, counting only
 * answers given before a moment (e.g. when a practice set was dealt).
 */
export async function latestScoresBefore(
  userId: string,
  parts: { id: string; marks: number }[],
  before: Date,
): Promise<Map<string, number>> {
  const marks = new Map(parts.map((p) => [p.id, p.marks]));
  const answers = await db.answer.findMany({
    where: { userId, partId: { in: [...marks.keys()] }, pendingReview: false, createdAt: { lt: before } },
    orderBy: { createdAt: "desc" },
    select: { partId: true, awardedMarks: true },
  });
  const scores = new Map<string, number>();
  for (const answer of answers) {
    if (!scores.has(answer.partId))
      scores.set(answer.partId, answer.awardedMarks / Math.max(1, marks.get(answer.partId)!));
  }
  return scores;
}

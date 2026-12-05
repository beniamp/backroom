export const graphPageSize = 48;

/** @template {{ id: string }} T @param {T[]} topics @param {number} page */
export function graphPageFor(topics, page) {
  const pageCount = Math.max(1, Math.ceil(topics.length / graphPageSize));
  const currentPage = Math.max(0, Math.min(page, pageCount - 1));
  const start = currentPage * graphPageSize;
  const visibleTopics = topics.slice(start, start + graphPageSize);
  const points = new Map(visibleTopics.map((topic, index) => [topic.id, {
    x: 75 + (index % 6) * 150,
    y: 55 + Math.floor(index / 6) * 120,
  }]));
  const pages = new Map(topics.map((topic, index) => [topic.id, Math.floor(index / graphPageSize)]));

  return {
    pageCount,
    page: currentPage,
    start,
    topics: visibleTopics,
    points,
    pages,
    height: Math.max(180, Math.ceil(visibleTopics.length / 6) * 120 + 20),
  };
}

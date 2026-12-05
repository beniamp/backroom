import assert from "node:assert/strict";
import test from "node:test";
import { graphPageFor, graphPageSize } from "./graph-layout.mjs";

test("graph pagination keeps nodes addressable and inside the page layout", () => {
  const topics = Array.from({ length: graphPageSize + 1 }, (_, index) => ({ id: `topic-${index}` }));
  const lastPage = graphPageFor(topics, 1);

  assert.equal(lastPage.pageCount, 2);
  assert.equal(lastPage.topics.length, 1);
  assert.equal(lastPage.topics[0].id, "topic-48");
  assert.equal(lastPage.pages.get("topic-48"), 1);
  assert.deepEqual(lastPage.points.get("topic-48"), { x: 75, y: 55 });
  assert.equal(graphPageFor(topics, 99).page, 1);
});

test("empty graphs still have a valid page and canvas", () => {
  const layout = graphPageFor([], 0);
  assert.equal(layout.pageCount, 1);
  assert.equal(layout.topics.length, 0);
  assert.equal(layout.height, 180);
});

import assert from "node:assert/strict";
import test from "node:test";
import { getSiteUrl } from "./site-url.mjs";

test("site URL must be a clean HTTPS origin in production", () => {
  const previous = { nodeEnv: process.env.NODE_ENV, siteUrl: process.env.NEXT_PUBLIC_SITE_URL };
  try {
    process.env.NODE_ENV = "production";
    process.env.NEXT_PUBLIC_SITE_URL = "https://backroom.example";
    assert.equal(getSiteUrl(), "https://backroom.example");
    process.env.NEXT_PUBLIC_SITE_URL = "http://backroom.example";
    assert.throws(getSiteUrl, /HTTPS origin/);
    process.env.NEXT_PUBLIC_SITE_URL = "https://backroom.example/path";
    assert.throws(getSiteUrl, /HTTPS origin/);
  } finally {
    if (previous.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous.nodeEnv;
    if (previous.siteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = previous.siteUrl;
  }
});

test("local development may use an HTTP origin", () => {
  const previous = { nodeEnv: process.env.NODE_ENV, siteUrl: process.env.NEXT_PUBLIC_SITE_URL };
  try {
    process.env.NODE_ENV = "development";
    process.env.NEXT_PUBLIC_SITE_URL = "http://127.0.0.1:3000";
    assert.equal(getSiteUrl(), "http://127.0.0.1:3000");
  } finally {
    if (previous.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous.nodeEnv;
    if (previous.siteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = previous.siteUrl;
  }
});

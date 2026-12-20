// Jest safety setup: guarantee tests never inherit or load a remote MongoDB/Redis URI.
process.env.NODE_ENV = 'test';
process.env.MONGOMS_LAUNCH_TIMEOUT = process.env.MONGOMS_LAUNCH_TIMEOUT || '40000';

const LOCAL_URI_RE = /^mongodb:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|\?|$)/i;
const SAFE_TEST_FALLBACK_URI = 'mongodb://127.0.0.1:27017/secondbrain-test-guard';

if (!process.env.MONGODB_URI || !LOCAL_URI_RE.test(process.env.MONGODB_URI)) {
  process.env.MONGODB_URI = SAFE_TEST_FALLBACK_URI;
}

if (
  process.env.REDIS_URL &&
  !/^rediss?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|\?|$)/i.test(process.env.REDIS_URL)
) {
  delete process.env.REDIS_URL;
}

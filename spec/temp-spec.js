const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { finished } = require("node:stream/promises");
const { afterEach, describe, it } = require("node:test");
const { promisify } = require("node:util");
const temp = require("../lib/temp");

temp.track();

describe("temp", () => {
  // Keep the shared tracking lists independent of test ordering and failures.
  afterEach(() => temp.cleanupSync());

  it("mkdir", async () => {
    const directory = await promisify(temp.mkdir)("foo");
    assert.equal(path.basename(directory).slice(0, 3), "foo");
    assert.equal(fs.existsSync(directory), true);

    fs.writeFileSync(path.join(directory, "a file"), "a content");
    temp.cleanupSync();
    assert.equal(fs.existsSync(directory), false);
  });

  it("open", async () => {
    const info = await promisify(temp.open)("bar");
    assert.equal(typeof info, "object");
    assert.equal(typeof info.fd, "number");
    try {
      fs.writeSync(info.fd, "foo");
    } finally {
      fs.closeSync(info.fd);
    }
    assert.equal(typeof info.path, "string");
    assert.equal(fs.existsSync(info.path), true);

    temp.cleanupSync();
    assert.equal(fs.existsSync(info.path), false);
  });

  it("stream", async () => {
    const stream = temp.createWriteStream("baz");
    assert.ok(stream instanceof fs.WriteStream);
    const closed = finished(stream);
    stream.write("foo");
    stream.end("More text here\nand more...");
    await closed;
    assert.equal(fs.existsSync(stream.path), true);

    const directory = temp.mkdirSync("foobar");
    assert.equal(fs.existsSync(directory), true);

    temp.cleanupSync();
    assert.equal(fs.existsSync(stream.path), false);
    assert.equal(fs.existsSync(directory), false);
  });

  it("cleanup", async () => {
    // Make a temp file just to clean up.
    const tempFile = temp.openSync();
    try {
      fs.writeSync(tempFile.fd, "foo");
    } finally {
      fs.closeSync(tempFile.fd);
    }
    assert.equal(fs.existsSync(tempFile.path), true);

    const counts = await promisify(temp.cleanup)();
    assert.equal(fs.existsSync(tempFile.path), false);
    assert.equal(counts.files, 1);
  });

  it("path", () => {
    let tempPath = temp.path();
    assert.equal(path.dirname(tempPath), temp.dir);

    tempPath = temp.path({ dir: process.cwd() });
    assert.equal(path.dirname(tempPath), process.cwd());
  });

  it("attaches at most one exit listener no matter how many temp files are created", () => {
    const before = process.listenerCount("exit");
    fs.closeSync(temp.openSync().fd);
    const afterFirstPath = process.listenerCount("exit");
    assert.ok(afterFirstPath <= before + 1);

    for (let i = 0; i < 10; i++) {
      fs.closeSync(temp.openSync().fd);
    }
    assert.equal(process.listenerCount("exit"), afterFirstPath);
  });
});

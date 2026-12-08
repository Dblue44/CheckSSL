import assert from "node:assert/strict";
import { test } from "node:test";
import { parseTargetInput, parseUrlList } from "../src/lib/url-parser.ts";

const IDN_HOST = "xn--h1ahfkg.xn--p1ai";

for (const input of [
  "томир.рф",
  "https://томир.рф",
  "http://томир.рф/проверка?запрос=1#сертификат",
  "ТОМИР.РФ",
  IDN_HOST,
]) {
  test(`accepts an internationalized domain: ${input}`, () => {
    const target = parseTargetInput(input);
    assert.ok(target);
    assert.equal(target.host, IDN_HOST);
    assert.equal(target.id, `${IDN_HOST}:443`);
    assert.equal(target.port, 443);
    assert.equal(target.displayHost, "томир.рф");
    assert.equal(target.input, input);
  });
}

test("supports IDN subdomains and non-default ports", () => {
  const target = parseTargetInput("https://поддомен.томир.рф:8443/health");
  assert.ok(target);
  assert.equal(target.host, `xn--d1aad1agbce.${IDN_HOST}`);
  assert.equal(target.port, 8443);
  assert.equal(target.displayHost, "поддомен.томир.рф:8443");
});

test("deduplicates Unicode, uppercase and Punycode forms of the same domain", () => {
  const result = parseUrlList(`томир.рф\nhttps://${IDN_HOST}\nТОМИР.РФ\nтомир.рф:8443`);
  assert.equal(result.targets.length, 2);
  assert.equal(result.duplicatesRemoved, 2);
  assert.deepEqual(result.invalidLines, []);
});

test("accepts Unicode names with an ASCII top-level domain", () => {
  assert.equal(parseTargetInput("пример.com")?.host, "xn--e1afmkfd.com");
  assert.equal(parseTargetInput("пример.com")?.displayHost, "пример.com");
});

for (const input of ["томир174.рф", "https://томир174.рф", "xn--174-2ddtlqm.xn--p1ai"]) {
  test(`shows the readable domain while keeping the ASCII network host: ${input}`, () => {
    const target = parseTargetInput(input);
    assert.ok(target);
    assert.equal(target.displayHost, "томир174.рф");
    assert.equal(target.host, "xn--174-2ddtlqm.xn--p1ai");
    assert.equal(target.id, "xn--174-2ddtlqm.xn--p1ai:443");
  });
}

test("display names preserve the network target when submitted for a recheck", () => {
  for (const input of ["томир174.рф", "томир174.рф:8443", "поддомен.томир.рф:8443", "example.com"]) {
    const target = parseTargetInput(input);
    assert.ok(target);
    const rechecked = parseTargetInput(target.displayHost);
    assert.ok(rechecked);
    assert.equal(rechecked.host, target.host);
    assert.equal(rechecked.port, target.port);
    assert.equal(rechecked.id, target.id);
    assert.equal(new URL(`https://${target.displayHost}`).hostname, target.host);
  }
});

test("preserves support for ASCII domains, IP addresses and ports", () => {
  assert.equal(parseTargetInput("https://EXAMPLE.COM/path")?.host, "example.com");
  assert.equal(parseTargetInput("api.example.com:8443")?.port, 8443);
  assert.equal(parseTargetInput("192.0.2.1")?.host, "192.0.2.1");
  assert.equal(parseTargetInput("https://[2001:db8::1]:8443")?.host, "2001:db8::1");
});

for (const input of [
  "ftp://томир.рф",
  "https://xn--.xn--p1ai",
  "https://-example.рф",
  "https://example-.рф",
  "https://example.xn--",
  "https://томир..рф",
  "https://томир.рф:65536",
  "https://example.c0m",
  "https://example.c",
  `https://${"a".repeat(64)}.рф`,
  "",
]) {
  test(`rejects invalid input: ${input || "(empty)"}`, () => {
    assert.equal(parseTargetInput(input), null);
  });
}

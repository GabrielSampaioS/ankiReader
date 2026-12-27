import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { findTunnelUrl } = createRequire(import.meta.url)("../../server/share.js");

test("findTunnelUrl acha o endereço público e ignora o da API", () => {
  assert.equal(
    findTunnelUrl("INF |  https://two-red-foxes.trycloudflare.com   |"),
    "https://two-red-foxes.trycloudflare.com"
  );
  assert.equal(
    findTunnelUrl('failed: Post "https://api.trycloudflare.com/tunnel": timeout'),
    null
  );
  assert.equal(findTunnelUrl("INF Requesting new quick Tunnel"), null);
});

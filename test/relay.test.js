import test from "node:test";
import assert from "node:assert/strict";
import { relays, rtcConfig } from "../src/ice.js";
import worker from "../relay/worker.js";

const answer = {
  iceServers: [
    { urls: ["stun:stun.cloudflare.com:3478", "stun:stun.cloudflare.com:53"] },
    {
      urls: [
        "turn:turn.cloudflare.com:3478?transport=udp",
        "turn:turn.cloudflare.com:53?transport=udp",
        "turns:turn.cloudflare.com:443?transport=tcp",
      ],
      username: "u",
      credential: "c",
    },
  ],
};
const swap = async (fake, run) => {
  const real = globalThis.fetch;
  globalThis.fetch = fake;
  try {
    return await run();
  } finally {
    globalThis.fetch = real;
  }
};
const env = (success = true) => ({
  ALLOWED_ORIGINS: "https://game.example",
  TURN_KEY_ID: "id",
  TURN_KEY_TOKEN: "secret",
  LIMIT: { limit: async () => ({ success }) },
});
const ask = (Origin = "https://game.example") =>
  new Request("https://relay.example/", { headers: { Origin } });

test("Relay answers keep TURN entries, also when mixed with STUN in one object", () => {
  assert.equal(relays(answer).length, 1);
  const mixed = { urls: ["stun:a", "turn:b"], username: "u", credential: "c" };
  assert.deepEqual(relays({ iceServers: mixed })[0].urls, ["turn:b"]);
  assert.deepEqual(relays(null), []);
});
test("The shared relay is used only when the game's own one is missing", async () => {
  const names = (config) => config.iceServers.map((s) => s.username);
  assert.deepEqual(names(await rtcConfig()), [undefined, "peerjs"]);
  await swap(async () => Response.json(answer), async () =>
    assert.deepEqual(names(await rtcConfig("https://r.example")), [undefined, "u"]));
  await swap(async () => new Response("", { status: 502 }), async () =>
    assert.deepEqual(names(await rtcConfig("https://r.example")), [undefined, "peerjs"]));
});
test("The credential server serves the game only, without leaking its key", async () => {
  await swap(async () => Response.json(answer), async () => {
    const good = await worker.fetch(ask(), env());
    assert.equal(good.headers.get("Access-Control-Allow-Origin"), "https://game.example");
    const text = await good.text();
    assert.ok(!text.includes("secret") && !text.includes(":53"));
    assert.equal(relays(JSON.parse(text))[0].urls.length, 2);
    assert.equal((await worker.fetch(ask("https://other.example"), env())).status, 403);
    assert.equal((await worker.fetch(ask(), env(false))).status, 429);
  });
  await swap(async () => new Response("", { status: 401 }), async () =>
    assert.equal((await worker.fetch(ask(), env())).status, 502));
});

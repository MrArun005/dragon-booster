// How two riders find each other. STUN finds a direct route. When a mobile
// carrier blocks that, a TURN relay carries the encrypted traffic instead.
const STUN = {
  urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"],
};
// PeerJS's own shared relays, in Europe and the US: best effort, and only used
// when the game has no relay of its own. These credentials are public defaults.
const SHARED = {
  urls: ["turn:eu-0.turn.peerjs.com:3478", "turn:us-0.turn.peerjs.com:3478"],
  username: "peerjs",
  credential: "peerjsp",
};
/** Keep only usable TURN entries from a credential server's answer. */
export function relays(data) {
  return [data?.iceServers ?? data ?? []]
    .flat()
    .filter((server) => server?.username && server.credential)
    .map((server) => ({
      username: server.username,
      credential: server.credential,
      urls: [server.urls ?? []].flat().filter((url) => /^turns?:/.test(url)),
    }))
    .filter((server) => server.urls.length);
}
/** The permanent relay key stays on the credential server, never in Pages. */
export async function rtcConfig(endpoint) {
  let own = [];
  if (endpoint?.startsWith("https://")) {
    try {
      const response = await fetch(endpoint, {
        cache: "no-store",
        signal: AbortSignal.timeout(4500),
      });
      if (!response.ok) throw Error("Relay unavailable");
      own = relays(await response.json());
    } catch {
      console.warn("Own relay unavailable, using the shared one");
    }
  }
  return {
    iceServers: [STUN, ...(own.length ? own : [SHARED])],
    sdpSemantics: "unified-plan",
  };
}

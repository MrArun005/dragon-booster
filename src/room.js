import Peer from "peerjs";
import "./room.css";

const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function randomCode() {
  return Array.from(
    crypto.getRandomValues(new Uint8Array(8)),
    (n) => letters[n % 32],
  ).join("");
}
const neutral = () => ({
  gas: 0,
  brake: 0,
  steer: 0,
  rush: false,
  kick: false,
  punch: false,
});
function controls(value, prev = {}) {
  const axis = (n) => (Number.isFinite(n) ? Math.max(-1, Math.min(1, n)) : 0);
  return {
    gas: Math.max(0, axis(value.gas)),
    brake: Math.max(0, axis(value.brake)),
    steer: axis(value.steer),
    rush: !!value.rush,
    kick: !!(prev.kick || value.kick),
    punch: !!(prev.punch || value.punch),
  };
}
// A public HTTPS endpoint can issue short-lived TURN credentials.
// The permanent relay key stays on the credential server, never in Pages.
async function rtcConfig() {
  const iceServers = [
    { urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] },
  ];
  const endpoint = import.meta.env.VITE_ICE_ENDPOINT;
  if (endpoint?.startsWith("https://")) {
    try {
      const response = await fetch(endpoint, {
        cache: "no-store",
        signal: AbortSignal.timeout(4500),
      });
      if (!response.ok) throw Error("Relay unavailable");
      const data = await response.json();
      const servers = data.iceServers ?? data;
      const extra = servers.filter(
        (server) =>
          server?.username &&
          server.credential &&
          [server.urls].flat().every((url) => /^turns?:/.test(url)),
      );
      if (extra.length) iceServers.push(...extra);
    } catch {
      console.warn("Relay unavailable, trying a direct connection");
    }
  }
  return { iceServers, sdpSemantics: "unified-plan" };
}
export function openRoom(game) {
  const originalTitle = document.title;
  const panel = document.createElement("section");
  panel.id = "duel";
  panel.innerHTML = `<article>
 <header>DRAGON BOOSTER &nbsp; / &nbsp; 1 VS 1</header>
 <h2>Ocean Drive</h2>
 <p>Miami · 1.6 km · Bolt 350</p>
 <div id="entry"><button id="create">Create room</button>
 <form><input aria-label="Room code" placeholder="Room code" maxlength="8" autocomplete="off" spellcheck="false"><button>Join</button></form></div>
 <div id="ticket" hidden><button id="code"></button><p id="copy">Tap the code to copy</p></div>
 <p id="notice" role="status">Open this game on both devices and share a room code.</p>
 <button id="start" hidden>Start race</button>
 </article>
 <footer><button id="mic" hidden>Join voice</button><span id="voice"></span><button id="listen" hidden>Hear rider</button><button id="exit">Back</button></footer>
 <audio autoplay playsinline></audio>`;
  document.body.append(panel);
  const el = (s) => panel.querySelector(s),
    mic = el("#mic"),
    voice = el("#voice"),
    remote = el("audio"),
    start = el("#start"),
    notice = el("#notice");
  let peer,
    link,
    host,
    stream,
    outgoing,
    incoming,
    timeout,
    done = false,
    racing = false,
    ready = false,
    other = neutral(),
    resolve,
    code;
  const closed = new Promise((ok) => (resolve = ok));
  const send = (msg) => {
    if (link?.open) link.send(msg);
  };
  function stop() {
    racing = false;
    ready = false;
    other = neutral();
    panel.classList.remove("riding");
    game.stop();
  }
  function close(message) {
    if (done) return;
    done = true;
    game.voice(false);
    document.title = originalTitle;
    clearTimeout(timeout);
    stop();
    stream?.getTracks().forEach((t) => t.stop());
    remote.srcObject = null;
    peer?.destroy();
    window.removeEventListener("pagehide", leave);
    if (message) {
      el("#entry").hidden =
        el("#ticket").hidden =
        start.hidden =
        mic.hidden =
        el("#listen").hidden =
          true;
      voice.textContent = "";
      notice.textContent = message;
      el("#exit").textContent = "Back to menu";
    } else leave();
  }
  function leave() {
    if (!done) return close();
    panel.remove();
    resolve();
  }
  window.addEventListener("pagehide", leave);
  el("#exit").onclick = leave;
  const lost = () =>
    close("Connection closed. Create a new room to race again.");
  function broadcast() {
    if (!stream || !link?.open || outgoing || done) return;
    const call = (outgoing = peer.call(link.peer, stream));
    const failed = () => {
      if (!done && outgoing === call) {
        outgoing = null;
        stream.getTracks().forEach((t) => t.stop());
        stream = null;
        mic.textContent = "Retry voice";
        voice.textContent = "Voice disconnected";
      }
    };
    call.on("error", failed);
    call.on("close", failed);
  }
  mic.onclick = async () => {
    if (stream) {
      const track = stream.getAudioTracks()[0];
      track.enabled = !track.enabled;
      mic.textContent = track.enabled ? "Mute mic" : "Unmute mic";
      voice.textContent = track.enabled ? "Mic on" : "Muted";
      return;
    }
    mic.disabled = true;
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: { ideal: 1 },
          sampleRate: { ideal: 48000 },
        },
        video: false,
      });
      if (done) {
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = s;
      const track = s.getAudioTracks()[0];
      if ("contentHint" in track) track.contentHint = "speech";
      track.onended = () => {
        if (done || stream !== s) return;
        stream = null;
        outgoing?.close();
        outgoing = null;
        voice.textContent = "Mic disconnected";
        mic.textContent = "Retry voice";
      };
      mic.textContent = "Mute mic";
      voice.textContent = "Mic on";
      broadcast();
    } catch {
      voice.textContent = "Allow microphone access and retry.";
    } finally {
      mic.disabled = false;
    }
  };
  remote.onplaying = () => {
    if (!done) game.voice(true);
  };
  remote.onpause = () => game.voice(false);
  function listen() {
    remote
      .play()
      .then(() => (el("#listen").hidden = true))
      .catch(() => (el("#listen").hidden = false));
  }
  el("#listen").onclick = listen;
  function receive(call) {
    if (!link?.open || call.peer !== link.peer || incoming) {
      call.close();
      return;
    }
    incoming = call;
    call.on("stream", (s) => {
      remote.srcObject = s;
      listen();
    });
    call.on("close", () => {
      incoming = null;
      game.voice(false);
      remote.srcObject = null;
    });
    call.answer();
  }
  function begin() {
    ready = false;
    racing = true;
    other = neutral();
    panel.classList.add("riding");
    game.start();
  }
  function result(red, time) {
    stop();
    notice.textContent =
      (red === host ? "You won! " : "You finished second. ") +
      (red ? "Red" : "Blue") +
      " won in " +
      time.toFixed(2) +
      " s.";
    start.textContent = "Race again";
    start.hidden = !host;
    start.disabled = false;
  }
  // One ordered channel carries the exact time steps and both sets of controls.
  // Only the host decides when the finish line was crossed.
  let current;
  function advance(race, dt, red, blue) {
    race.blueInput = { ...blue };
    race.step(dt, red);
  }
  function read(m) {
    if (!m || done) return;
    if (host) {
      if (m.type === "ready" && ready) {
        send({ type: "go" });
        begin();
      }
      if (m.type === "input" && racing) other = controls(m, other);
    } else {
      if (m.type === "prepare" && !racing && !ready) {
        ready = true;
        game.prepare(true);
        send({ type: "ready" });
      }
      if (m.type === "go" && ready) begin();
      if (
        m.type === "step" &&
        racing &&
        m.red &&
        m.blue &&
        Number.isFinite(m.dt)
      )
        advance(
          current,
          Math.max(0, Math.min(0.1, m.dt)),
          controls(m.red),
          controls(m.blue),
        );
      if (m.type === "result" && racing && Number.isFinite(m.time))
        result(m.red, m.time);
    }
  }
  function tick(race, dt, input) {
    if (!racing) return;
    if (!host) {
      send({ type: "input", ...input });
      return;
    }
    send({ type: "step", dt, red: input, blue: other });
    advance(race, dt, input, other);
    other.kick = other.punch = false;
    if (race.over) {
      const red = race.order[0] === race.player,
        time = race.over.time;
      send({ type: "result", red, time });
      result(red, time);
    }
  }
  start.onclick = () => {
    if (!host || !link?.open || ready || racing) return;
    start.disabled = true;
    ready = true;
    notice.textContent = "Getting both bikes ready…";
    game.prepare(false);
    send({ type: "prepare" });
  };
  function connect(c) {
    if (link || done) {
      c.on("open", () => c.close());
      return;
    }
    link = c;
    c.on("error", lost);
    c.on("close", lost);
    c.on("data", read);
    c.on("open", () => {
      clearTimeout(timeout);
      mic.hidden = false;
      notice.textContent = host
        ? "2 / 2 · You ride red. Blue is ready."
        : "2 / 2 · You ride blue. Waiting for red to start.";
      start.hidden = !host;
    });
  }
  async function open(create) {
    host = create;
    code = host
      ? location.hash.match(/^#host-([A-HJ-NP-Z2-9]{8})$/)?.[1] || randomCode()
      : el("input").value.trim().toUpperCase();
    if (code.length !== 8 || [...code].some((x) => !letters.includes(x))) {
      notice.textContent = "Enter the 8-character room code.";
      return;
    }
    el("#entry").hidden = true;
    notice.textContent = "Connecting…";
    el("#exit").textContent = "Leave room";
    timeout = setTimeout(
      () =>
        close(
          "Connection timed out. Check the code or try a different network.",
        ),
      20000,
    );
    const config = await rtcConfig();
    if (done) return;
    peer = new Peer("db6-" + (host ? code : "guest-" + randomCode()), {
      secure: true,
      config,
    });
    peer.on("error", (e) =>
      close(
        e.type === "peer-unavailable"
          ? "Room unavailable. Check the code and ask the host to keep the room open."
          : "Could not connect. Check your internet connection and try again.",
      ),
    );
    peer.on("call", receive);
    peer.on("connection", (c) => {
      if (host) connect(c);
      else c.close();
    });
    peer.on("open", () => {
      if (!host)
        return connect(
          peer.connect("db6-" + code, {
            reliable: true,
            serialization: "json",
          }),
        );
      clearTimeout(timeout);
      el("#ticket").hidden = false;
      el("#code").textContent = code;
      document.title = "Dragon Booster · Room " + code;
      notice.textContent = "1 / 2 · Waiting for your friend to join…";
    });
  }
  el("#code").onclick = async () => {
    try {
      await navigator.clipboard.writeText(code);
      el("#copy").textContent = "Copied";
    } catch {
      el("#copy").textContent = "Share the code above";
    }
  };
  el("#create").onclick = () => open(true);
  el("form").onsubmit = (e) => {
    e.preventDefault();
    open(false);
  };
  el("input").onkeydown = (e) => e.stopPropagation();
  return {
    closed,
    tick,
    setRace(r) {
      current = r;
    },
  };
}

import Peer from "peerjs";
import { rtcConfig } from "./ice.js";
import { Playback, glide } from "./playback.js";
import "./room.css";

// Hands out short-lived relay credentials; its source is in relay/.
const RELAY = "https://dragon-booster-relay.arunmallikarjun005.workers.dev";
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
// Riders on different versions of the game cannot follow each other.
const VERSION = 2;
const OUTDATED = "One of you has an older version. Both refresh the page and make a new room.";
// Both sides must compute with exactly the numbers that were sent.
const short = (n) => Math.round(n * 1e4) / 1e4;
function controls(value, prev = {}) {
  const axis = (n) => (Number.isFinite(n) ? Math.max(-1, Math.min(1, n)) : 0);
  return {
    gas: Math.max(0, axis(value.gas)),
    brake: Math.max(0, axis(value.brake)),
    steer: short(axis(value.steer)),
    rush: !!value.rush,
    kick: !!(prev.kick || value.kick),
    punch: !!(prev.punch || value.punch),
  };
}
export function openRoom(game) {
  const originalTitle = document.title;
  const panel = document.createElement("section");
  panel.id = "duel";
  panel.innerHTML = `<article>
 <header>DRAGON BOOSTER &nbsp; / &nbsp; TWO RIDERS</header>
 <h2>Ride together</h2>
 <p>Race each other, or play the story as a team.</p>
 <div id="entry"><button id="create">Create room</button>
 <form><input aria-label="Room code" placeholder="Room code" maxlength="8" autocomplete="off" spellcheck="false"><button>Join</button></form></div>
 <div id="ticket" hidden><button id="code"></button><p id="copy">Tap the code to send an invite link</p></div>
 <p id="notice" role="status">Open this game on both devices and share a room code. Voice chat turns on when you are both in. You can mute at any time.</p>
 <button id="retry" hidden>Retry join</button> 
 <div id="choices" hidden><button id="story">Story together</button><button id="start">Race 1 vs 1</button>
 <label id="pick">Chapter <select></select></label></div>
 </article>
 <footer><button id="mic" hidden>Join voice</button><span id="voice"></span><button id="listen" hidden>Hear rider</button><button id="exit">Back</button></footer>
 <audio autoplay playsinline></audio>`;
  document.body.append(panel);
  const el = (s) => panel.querySelector(s),
    mic = el("#mic"),
    voice = el("#voice"),
    remote = el("audio"),
    start = el("#start"),
    story = el("#story"),
    choices = el("#choices"),
    pick = el("#pick"),
    notice = el("#notice");
  let peer,
    link,
    host,
    stream,
    outgoing,
    incoming,
    timeout,
    retryTimer,
    signalTimer,
    graceTimer,
    voiceTimer,
    redials = 0,
    muted = false,
    retries = 0,
    registered = false,
    done = false,
    racing = false,
    ready = false,
    plan = null,
    turn = 0,
    here = false,
    there = false,
    showing = Promise.resolve(),
    since = 0,
    lap = 0,
    asked = false,
    other = neutral(),
    mine = neutral(),
    outbox = [],
    unsent = 0,
    play = new Playback(),
    resolve,
    code;
  const closed = new Promise((ok) => (resolve = ok));
  const send = (msg) => {
    if (link?.open) link.send(msg);
  };
  function stop() {
    racing = false;
    ready = here = there = false;
    turn++;
    other = neutral();
    panel.classList.remove("riding");
    game.stop();
  }
  function close(message) {
    if (done) return;
    done = true;
    clearTimeout(retryTimer);
    clearTimeout(signalTimer);
    clearTimeout(graceTimer);
    clearTimeout(voiceTimer);
    el("#retry").hidden = true;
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
        choices.hidden =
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
  // A room owns its signaling identity independently of the current guest.
  function release() {
    clearTimeout(timeout);
    clearTimeout(graceTimer);
    clearTimeout(voiceTimer);
    redials = 0;
    const previous = link;
    link = null;
    previous?.close();
    stop();
    game.voice(false);
    const calls = [incoming, outgoing];
    incoming = outgoing = null;
    calls.forEach((call) => call?.close());
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    remote.srcObject = null;
    mic.hidden = choices.hidden = el("#listen").hidden = true;
    panel.classList.remove("paired");
    mic.textContent = "Join voice";
    voice.textContent = "";
    start.disabled = story.disabled = false;
    start.textContent = "Race 1 vs 1";
    if (host && code) el("#ticket").hidden = false;
  }
  function lost(c, reason) {
    if (done || c !== link) return;
    const joined = c.open || !mic.hidden;
    release();
    if (host) {
      notice.textContent = joined
        ? "Rider disconnected. They can rejoin with this code."
        : "Join failed. Keep this room open while your friend retries.";
      return;
    }
    if (reason !== "busy" && retries < 2) {
      retries++;
      notice.textContent =
        "Reconnecting to " + code + " · Attempt " + retries + " of 2";
      retryTimer = setTimeout(join, 1200 * retries);
    } else {
      notice.textContent =
        reason === "busy"
          ? "Room full. Wait for the other rider to leave."
          : reason === "missing"
            ? "Room unavailable. Check the host’s code."
            : "Couldn’t connect. Check both internet connections, then retry.";
      el("#retry").hidden = false;
    }
  }
  function join() {
    if (done || link || host) return;
    clearTimeout(retryTimer);
    el("#retry").hidden = true;
    if (!peer.open) {
      notice.textContent = "Waiting for the room service…";
      reconnect();
      return;
    }
    connect(
      peer.connect("db6-" + code, { reliable: true, serialization: "json" }),
    );
  }
  el("#retry").onclick = () => {
    retries = 0;
    notice.textContent = "Connecting…";
    join();
  };
  function reconnect() {
    clearTimeout(signalTimer);
    if (done || !registered || peer.open) return;
    signalTimer = setTimeout(() => {
      if (done || peer.open) return;
      if (peer.destroyed) return close("Room service unavailable. Try again.");
      if (peer.disconnected) peer.reconnect();
      reconnect();
    }, 2500);
  }
  window.addEventListener("online", reconnect);
  closed.then(() => window.removeEventListener("online", reconnect));
  // A call can drop while the race goes on, for example when a phone changes
  // network. Keep the microphone and ring again before asking the rider to.
  function redial() {
    if (done || !stream || !link?.open) return;
    if (redials < 4) {
      redials++;
      voice.textContent = "Reconnecting voice…";
      clearTimeout(voiceTimer);
      voiceTimer = setTimeout(broadcast, 1500 * redials);
      return;
    }
    redials = 0;
    stream.getTracks().forEach((t) => t.stop());
    stream = null;
    mic.textContent = "Retry voice";
    voice.textContent = "Voice disconnected";
  }
  function broadcast() {
    if (!stream || !link?.open || outgoing || done) return;
    // Ringing goes through the room service, which may itself be reconnecting.
    if (!peer.open) {
      reconnect();
      return redial();
    }
    const call = (outgoing = peer.call(link.peer, stream));
    if (!call) return redial();
    const failed = () => {
      if (done || outgoing !== call) return;
      outgoing = null;
      call.close();
      redial();
    };
    call.on("error", failed);
    call.on("close", failed);
    // The other side cannot say that it never answered.
    clearTimeout(voiceTimer);
    voiceTimer = setTimeout(failed, 20000);
    call.on("iceStateChanged", (state) => {
      if (done || outgoing !== call || !stream) return;
      if (state !== "connected" && state !== "completed") return;
      clearTimeout(voiceTimer);
      redials = 0;
      voice.textContent = stream.getAudioTracks()[0].enabled
        ? "Mic on"
        : "Muted";
    });
  }
  // Voice starts by itself once both riders are in; the browser asks first.
  mic.onclick = async () => {
    if (stream) {
      const track = stream.getAudioTracks()[0];
      muted = track.enabled;
      track.enabled = !muted;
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
      if (done || !link?.open) {
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = s;
      const track = s.getAudioTracks()[0];
      track.enabled = !muted;
      if ("contentHint" in track) track.contentHint = "speech";
      track.onended = () => {
        if (done || stream !== s) return;
        stream = null;
        clearTimeout(voiceTimer);
        const call = outgoing;
        outgoing = null;
        call?.close();
        voice.textContent = "Mic disconnected";
        mic.textContent = "Retry voice";
      };
      mic.textContent = muted ? "Unmute mic" : "Mute mic";
      voice.textContent = "Connecting voice…";
      redials = 0;
      broadcast();
    } catch {
      voice.textContent = "No microphone. Allow access, then tap Join voice.";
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
    // The friend's side can be ready a moment before this one.
    if (link && !link.open && call.peer === link.peer) {
      link.once("open", () => receive(call));
      return;
    }
    if (!link?.open || call.peer !== link.peer) {
      call.close();
      return;
    }
    // A new call replaces one that this side has not yet noticed is dead.
    const stale = incoming;
    incoming = call;
    stale?.close();
    call.on("stream", (s) => {
      if (done || incoming !== call) return;
      remote.srcObject = s;
      if (!stream) voice.textContent = "Your friend is on voice";
      listen();
    });
    call.on("close", () => {
      if (incoming !== call) return;
      incoming = null;
      game.voice(false);
      remote.srcObject = null;
      if (!stream) voice.textContent = "";
    });
    call.answer();
  }
  function begin() {
    ready = false;
    racing = true;
    other = neutral();
    mine = neutral();
    outbox = [];
    unsent = 0;
    play = new Playback();
    since = lap = 0;
    asked = false;
    panel.classList.add("riding");
    game.start(plan);
  }
  /** The race is over: say so, and let either rider start the next one. */
  function result(m) {
    const last = plan;
    stop();
    if (last.mode === "duel") {
      const { red, time } = m;
      offer(
        (red === host ? "You won! " : "You finished second. ") +
          (red ? "Red" : "Blue") +
          " won in " +
          time.toFixed(2) +
          " s.",
      );
      start.textContent = "Race again";
      return;
    }
    // The story goes on: what people say afterwards, and each rider's own save.
    panel.classList.add("riding");
    const now = turn;
    showing = game.finish(last, m.over).then((text) => {
      if (done || turn !== now) return;
      panel.classList.remove("riding");
      offer(text);
    });
  }
  /** What both riders see between races. */
  function offer(text) {
    if (!link?.open) return;
    notice.textContent = text;
    panel.classList.add("paired");
    el("#ticket").hidden = true;
    choices.hidden = false;
    start.disabled = story.disabled = false;
    pick.hidden = !host;
    const next = game.chapters();
    story.textContent =
      host && next.at < next.titles.length && next.at > 0
        ? "Story together · Chapter " + (next.at + 1)
        : "Story together";
    pick.querySelector("select").replaceChildren(
      ...next.titles
        .slice(0, next.at + 1)
        .map((title, n) => new Option(n + 1 + ". " + title, n)),
    );
    pick.querySelector("select").value = Math.min(
      next.at,
      next.titles.length - 1,
    );
    panel.scrollTop = 0;
  }
  // One ordered channel carries the exact time steps and both sets of controls.
  // Only the host decides when the finish line was crossed.
  function advance(race, dt, red, blue) {
    race.blueInput = { ...blue };
    race.step(dt, red);
  }
  function read(m) {
    if (!m || done) return;
    if (host) {
      if (m.type === "want" && (m.mode === "duel" || m.mode === "story"))
        launch(m.mode);
      if (m.type === "ready" && ready) {
        if (m.version !== VERSION) {
          stop();
          offer(OUTDATED);
          return;
        }
        there = true;
        go();
      }
      if (m.type === "input" && racing) other = controls(m, other);
      if (m.type === "resync" && racing) asked = true;
    } else {
      if (m.type === "prepare" && !racing) {
        if (m.version !== VERSION) {
          notice.textContent = OUTDATED;
          return;
        }
        prepare(m.plan);
      }
      if (m.type === "wait" && !racing && !ready) offer("Your friend is still reading. Try again in a moment.");
      if (m.type === "go" && ready) begin();
      if (m.type === "steps" && racing && Array.isArray(m.steps))
        for (const step of m.steps)
          if (step?.red && step.blue && step.dt > 0 && step.dt <= 0.1)
            play.push({
              dt: step.dt,
              red: controls(step.red),
              blue: controls(step.blue),
              check: step.check,
              state: step.state,
            });
      if (m.type === "result" && racing && (m.over || Number.isFinite(m.time)))
        result(m);
    }
  }
  // Thirty messages a second are enough, and a phone's network copes better.
  const PACE = 0.03;
  /** One frame. Returns how much race time it showed. */
  function tick(race, real, input) {
    if (!racing) return real;
    unsent += real;
    if (!host) {
      mine = controls(input, mine);
      if (unsent >= PACE || mine.punch || mine.kick) {
        send({ type: "input", ...mine });
        mine = neutral();
        unsent = 0;
      }
      return play.advance(real, (step) => {
        advance(race, step.dt, step.red, step.blue);
        // Two kinds of browser can round differently. Notice, and ask for repair.
        if (step.state) {
          race.restore(step.state);
          asked = false;
        } else if (step.check && !asked && !race.agrees(step.check)) {
          asked = true;
          send({ type: "resync" });
        }
      });
    }
    const dt = short(real),
      red = controls(input);
    if (!dt) return 0;
    const step = { dt, red, blue: { ...other } };
    outbox.push(step);
    advance(race, dt, red, other);
    other.kick = other.punch = false;
    lap += dt;
    if (asked) {
      step.state = race.snapshot();
      asked = false;
      lap = 0;
    } else if (lap > 1) {
      step.check = race.check();
      lap = 0;
    }
    // Leave a moment to see the finish before the race is put away.
    if (race.over) since += dt;
    if (unsent >= PACE || since > 2.5) {
      send({ type: "steps", steps: outbox });
      outbox = [];
      unsent = 0;
    }
    if (since > 2.5) {
      const m = { type: "result" };
      if (plan.mode === "duel") {
        m.red = race.order[0] === race.player;
        m.time = race.over.time;
      } else {
        const { goals, ...over } = race.over;
        m.over = over;
      }
      send(m);
      result(m);
    }
    return dt;
  }
  /** Either rider may ask. The host decides what is raced and both get ready. */
  async function launch(mode) {
    if (!link?.open || ready || racing) return;
    start.disabled = story.disabled = true;
    if (!host) {
      notice.textContent = "Asking your friend…";
      send({ type: "want", mode });
      setTimeout(() => {
        if (!done && !ready && !racing) start.disabled = story.disabled = false;
      }, 4000);
      return;
    }
    if (panel.classList.contains("riding")) return send({ type: "wait" });
    const next = game.plan(mode, Number(pick.querySelector("select").value));
    send({ type: "prepare", version: VERSION, plan: next });
    prepare(next);
  }
  async function prepare(next) {
    ready = true;
    here = there = false;
    const now = ++turn;
    // The last chapter's closing words come first.
    await showing;
    if (done || now !== turn) return;
    plan = next;
    notice.textContent = "Getting both bikes ready…";
    choices.hidden = true;
    if (plan.mode === "story") panel.classList.add("riding");
    await game.prepare(plan, !host);
    if (done || now !== turn) return;
    panel.classList.remove("riding");
    notice.textContent = "Waiting for your friend to be ready…";
    here = true;
    if (host) go();
    else send({ type: "ready", version: VERSION });
  }
  function go() {
    if (!here || !there) return;
    send({ type: "go" });
    begin();
  }
  start.onclick = () => launch("duel");
  story.onclick = () => launch("story");
  function connect(c) {
    if (!c || done) return;
    if (link && !link.open && link.peer === c.peer) release();
    if (link) {
      c.on("open", () => {
        c.send({ type: "busy" });
        setTimeout(() => c.close(), 800);
      });
      return;
    }
    clearTimeout(timeout);
    link = c;
    if (host) notice.textContent = "A rider is connecting…";
    timeout = setTimeout(() => lost(c), 16000);
    c.on("error", () => lost(c));
    c.on("close", () => lost(c));
    c.on("iceStateChanged", (state) => {
      if (done || c !== link) return;
      if (state === "disconnected") {
        clearTimeout(graceTimer);
        graceTimer = setTimeout(() => lost(c), 10000);
      } else if (state === "connected" || state === "completed")
        clearTimeout(graceTimer);
    });
    c.on("data", (msg) => {
      if (done || c !== link) return;
      if (!host && msg?.type === "busy") return lost(c, "busy");
      read(msg);
    });
    c.on("open", () => {
      if (done || c !== link) return c.close();
      retries = 0;
      clearTimeout(timeout);
      mic.hidden = false;
      offer(
        host
          ? "2 / 2 · You ride red. Blue is ready."
          : "2 / 2 · You ride blue. Red is ready.",
      );
      if (!stream && !mic.disabled) mic.click();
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
    const config = await rtcConfig(import.meta.env.VITE_ICE_ENDPOINT || RELAY);
    if (done) return;
    peer = new Peer("db6-" + (host ? code : "guest-" + randomCode()), {
      secure: true,
      config,
    });
    peer.on("error", (e) => {
      if (done) return;
      if (!registered || e.type === "unavailable-id")
        return close("Could not register this room. Try again.");
      // PeerJS also reports errors from individual media and rejected connections.
      // Never destroy a healthy race because a separate connection failed.
      if (e.type === "peer-unavailable" && !host && link && !link.open)
        return lost(link, "missing");
      if (
        ["network", "socket-error", "socket-closed", "disconnected"].includes(
          e.type,
        )
      ) {
        if (!link?.open)
          notice.textContent = "Reconnecting to the room service…";
        setTimeout(reconnect, 100);
      }
    });
    peer.on("disconnected", reconnect);
    peer.on("call", receive);
    peer.on("connection", (c) => {
      if (host) connect(c);
      else c.close();
    });
    peer.on("open", () => {
      if (done) return;
      registered = true;
      clearTimeout(signalTimer);
      if (link) return;
      clearTimeout(timeout);
      if (!host) return join();
      el("#ticket").hidden = false;
      el("#code").textContent = code;
      document.title = "Dragon Booster · Room " + code;
      notice.textContent = "1 / 2 · Waiting for your friend to join…";
    });
  }
  el("#code").onclick = async () => {
    // A local file has no address that a friend could open.
    const web = location.protocol.startsWith("http");
    const text = web ? location.href.split(/[?#]/)[0] + "#" + code : code;
    try {
      if (web && navigator.share && matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ url: text });
        return;
      }
      await navigator.clipboard.writeText(text);
      el("#copy").textContent = web ? "Invite link copied" : "Copied";
    } catch (error) {
      if (error?.name !== "AbortError")
        el("#copy").textContent = "Share the code above";
    }
  };
  el("#create").onclick = () => open(true);
  el("form").onsubmit = (e) => {
    e.preventDefault();
    open(false);
  };
  el("input").onkeydown = (e) => e.stopPropagation();
  pick.querySelector("select").onkeydown = (e) => e.stopPropagation();
  pick.onchange = () => {
    story.textContent =
      "Story together · Chapter " +
      (Number(pick.querySelector("select").value) + 1);
  };
  return {
    closed,
    tick,
    /** Smooths the guest's picture. Call the answer once it is drawn. */
    glide: (race) => glide(race, racing && !host ? play.left : 0),
    // The friend still taps Join: phones allow sound only after a tap.
    invite(value) {
      el("input").value = value;
      notice.textContent = "Your friend invited you. Tap Join, then allow the microphone to talk.";
    },
  };
}

# Dragon Booster

![The start line on Ocean Drive](docs/miami.jpg)

A street race where you punch, kick and club the other riders off their bikes,
dodge the traffic, outrun the police and run back to your bike when you fall.
It starts on Ocean Drive in Miami. Twenty-four chapters tell one story: Ari's brother Dev rode the Night Mile and never
came home. His bike did.

Everything in it (models, sounds, music, story) is made by the code in this
folder. The game loads no image, sound or model files.

    npm install
    npm run dev        # play while developing
    npm run build      # a folder of plain files in dist/
    npm test

## What is on the road

- Yellow ramps: hit one fast and you fly over the traffic.
- Gold coins are money, red bottles fill the Dragon Boost, white boxes mend you.
- Style: hits, knockouts, close passes, jumps and rams in a row make a chain. It
  multiplies, pays when it ends, and is lost if you fall.
- On Dragon Boost you can ride straight through somebody.
- Losing a chapter makes the next go a little easier.

## Garage and free rides

Choose Garage on the title screen. Inspect eight bikes and use Test rides to race on any of twelve routes for free.
The Workshop offers paint, free cosmetic repairs and performance upgrades for owned bikes. White pickups restore up to 45 health in a race.
Campaign includes the Open Road Relay from chapter 13. Preview locked relay chapters without affecting your save.
Endless Ride offers a choice of two routes per leg. Reach a crowd gate at 150 km/h or more to earn 18 boost.
This build reads the previous save once and writes to a separate slot.

## Controls

| | |
|---|---|
| W S or up, down | throttle, brake |
| A D or left, right | steer |
| J or Space | punch, or swing what you hold |
| K or X | kick |
| Shift | Dragon Boost |
| C | toggle close camera |
| P or Esc, M | pause, sound |

A gamepad works. On a phone, or with `?touch`, buttons appear on the glass.

## Where things are

- `src/sim/`: the rules, with no drawing in them. `race.js` can run in Node.
- `src/room.js`: rooms, voice and what is sent between two riders.
- `src/story/`: the chapters, the cast, and how a chapter becomes a race.
- `src/render/sculpt.js`: shapes as distance functions, and the mesh over them.
  `figure.js` riders, `bikes3d.js` motorcycles, `vehicles.js` traffic,
  `folk.js` the people beside the road, `nature.js` leaves, grass, surf and
  birds, `miami.js` the hotels and the beach, `people.js` skeleton, ragdoll and riding poses,
  `world.js` places, `view.js` the camera and what is on the road.
- `src/audio.js`: engine, wind, hits and music, all synthesised.

## Tools

- `node tools/balance.mjs 8`: the computer rides every chapter eight times.
- `/look.html?bike=1&who=vex&turn=0.8`: one model by itself (dev server only).
- `?chapter=3` starts a chapter straight away and saves nothing; `&bot` lets
  the computer ride.

## The film look and the phone

- `src/render/post.js` turns the raw picture into the film: glow, light shafts, motion blur, focus, contact shadows (dry roads) or reflections (wet ones), and colour per place (`grade` in `themes.js`). It has three quality steps; `main.js` lowers them, then the resolution, if the machine cannot hold 48 frames a second.
- Phones: the left thumb slides to steer, the right one fights, the throttle is always open. `?touch` shows the same controls on a computer.
- `npm run onefile` builds the whole game as one page, `dist/dragon-booster.html`.

### V4 local playtest

Open Garage → Bikes and select **Rev engine** to compare the eight synthesized engines. Try Chapter 15 for facial animation and hand gestures. Ride the coast for kites, the canyon for balloons or a clear night stage for fireworks. V4 starts from existing V3 progress when available and saves separately under `bike-rush.4`.

### V5

Each bike has a dedicated [field recording](public/recordings.md), pitched with engine speed and layered with synthesized mechanical effects. Open Sound mix on the title screen, in the garage or during pause. V5 saves to `bike-rush.5`, importing older progress on first use. Play in landscape on a WebGL 2 phone.

## Multiplayer and voice

Open the standalone HTML in Chrome on each computer. Choose Multiplayer and create or join with the eight-character code. Tap the code to send an invite link, which is the game's address with `#` and the code. Share it only with the other rider. Red hosts and Blue joins. Keep both tabs active during play. After every race both riders stay in the room, and either can start the next one.

- **Race 1 vs 1:** stock Bolts with 60 boost on a 1.6 km Ocean Drive sprint. First across wins. It leaves campaign progress alone.
- **Story together:** the chapters of the story as a team, on the host's bike. The host picks the chapter. Knockouts, parcels and style add up, the better place counts, and friends cannot hurt each other. Each rider's own save gets the reward.

The host's machine runs the race. The guest plays the same steps a moment later at an even pace (`src/playback.js`). Once a second the guest compares notes, and asks for a full copy if the two have drifted apart.

Voice chat starts by itself when both riders are in the room, after the browser asks for microphone access. Each rider can mute independently, and a mute survives reconnecting. A dropped call rings again by itself. Leave room ends both the race and voice. For hosted builds, use HTTPS or localhost for microphone access.

PeerJS Cloud handles discovery. Game inputs and voice travel over WebRTC. Internet is required and restrictive networks may prevent a direct connection. Open the standalone file with #host appended to its URL to immediately create a fresh room.

### Connecting across networks

The published game uses PeerJS Cloud for room discovery, STUN to find a direct route, and WebRTC for voice and game traffic. A direct connection can work across countries. Some mobile, campus and corporate networks require a TURN relay. Voice is independent of distance between bikes. When the other rider's audio plays, the game lowers its own volume.

The published game uses its own relay, described below. If that is unavailable, it falls back on the shared relays that PeerJS offers in Europe and the US, which are best effort.

### Voice relay

`relay/` is a small Cloudflare Worker that issues six-hour TURN credentials, so that the permanent key never reaches the browser. Cloudflare routes each player to a nearby location. The address of the deployed one is `RELAY` in `src/room.js`. To set up another:

1. In the Cloudflare dashboard, open Realtime, then TURN, and create a TURN key. Keep its ID and token.
2. In `relay/`, run `npx wrangler deploy`, then `npx wrangler secret put TURN_KEY_ID` and `npx wrangler secret put TURN_KEY_TOKEN`.
3. In the GitHub repository, open Settings, Secrets and variables, Actions, Variables. Add `VITE_ICE_ENDPOINT` with the Worker's https address.
4. Run the "Publish the game" workflow again.

The Worker answers only the origins in `ALLOWED_ORIGINS` and limits requests per address. The origin check keeps other sites out, not scripts, so watch the usage in the dashboard. The standalone HTML file has no web origin and uses the shared relays.

If a join fails, the guest retries twice automatically. The host keeps the same code. A lost game connection returns both riders to the lobby and releases the microphones. Voice comes back when the riders reconnect.

To check recovery, interrupt the first guest connection during negotiation, restore connectivity and verify that both browsers show 2 / 2 with the original code. Start a race, leave as guest, then rejoin with that code. Neither a failed voice call nor a third rider should displace the connected pair.

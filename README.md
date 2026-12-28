# Dragon Booster

![The start line on Ocean Drive](docs/miami.jpg)

A street race where you punch, kick and club the other riders off their bikes,
dodge the traffic, outrun the police and run back to your bike when you fall.
It starts on Ocean Drive in Miami. Twelve chapters tell one story: Ari's brother Dev rode the Night Mile and never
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

## Controls

| | |
|---|---|
| W S or up, down | throttle, brake |
| A D or left, right | steer |
| J or Space | punch, or swing what you hold |
| K or X | kick |
| Shift | Dragon Boost |
| P or Esc, M | pause, sound |

A gamepad works. On a phone, or with `?touch`, buttons appear on the glass.

## Where things are

- `src/sim/`: the rules, with no drawing in them. `race.js` can run in Node.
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

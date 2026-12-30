# Out of Office

**Walk. Drive. Explore.** A small open world set in a tech park in Bengaluru, in the browser. You start under Banyan, the glass offices on slanted columns, and can walk, or drive any vehicle you find (a super bike, a sports coupe and a desert buggy are waiting nearby), around the campus and out along the Outer Ring Road. There is no violence: people step aside, vehicles never break, and a failed errand can always be tried again.

**Open it:** https://himanshu13ps.github.io/bagmane-constellation-3d/

![Cover: an orange electric SUV in front of offices on slanted columns at sunset](textures/share.jpg)

| | Computer | Phone |
|---|---|---|
| Walk | W A S D or arrow keys | Left thumb |
| Sprint | Hold Shift, or double-tap W | Push the stick further |
| Look | Mouse (click the view first) | Drag on the right |
| First person | V | Eye view button |
| Map, jump to a building | M | Tap the small map |
| Get in, get out, talk | E | Yellow button |
| Drive | W A S D, Space for handbrake, H to honk | Stick and pedals |
| Phone: errands, radio, camera, drone, rain | P | Phone button |
| Next radio station | R | In the phone |
| Photo mode | C | In the phone |
| Drone, once rented | G | In the phone |
| Skip to golden hour, night or day | L | Time button |

## Things to do

- **Auto shift:** pick up colleagues and drop them before stand-up.
- **Chai run:** carry three cups across campus without spilling.
- **Beat the Ring Road:** a timed lap through seven checkpoints.
- **Last parking spot:** slot a car into the only free bay.
- **Lost ID cards:** ten are hidden around the campus.

Coins, cards and best times are saved in your browser only.

## Run it on your computer

There is no build step. Serve the folder with any web server and open the address it prints:

    python -m http.server 8000

Opening `index.html` directly as a file will not work, because browsers block module scripts there.

Useful address options: `?q=low` or `?q=high` sets the detail level, `?dusk` starts at night, `?t=17` starts at that hour, `?rain` starts in the rain.

## How it is put together

- `tools/vehicles.py`, `tools/rocketbox.py` and `tools/people.py` turn the downloaded models and recorded walks into the small files in `data/v/` and `data/motion.bin`.
- `tools/debadge.py` takes makers' logos and lettering off the vehicles, and `tools/stamp.py` gives each release its own version.
- `tools/01_prep_map.py` turns OpenStreetMap data into roads, plots, trees and building outlines.
- `tools/heroes.py`, `city.py` and `props.py` model the buildings, neighbourhood and vehicles. The same scripts built the Blender scene.
- `tools/export_web.py` packs the result into `data/`: quantised, gzipped geometry, the lane network, and a distance field used for collision.
- `src/day.js` runs the clock and the weather, `vehicle.js` the driving, `cars.js` the vehicle models, `person.js` and `people.js` the walker and the crowd, `play.js` the errands, `sound.js` every sound and the radio (all synthesised in the browser), and `post.js` the optional film look.
- `src/` is the page itself: [three.js](https://threejs.org), with shaders that recreate the facade materials.

To rebuild `data/` you need Python with `bpy`, `shapely`, `scipy` and `opencv-python`:

    python tools/export_web.py world.json osm.json data

## What is accurate and what is not

Building outlines and roads come from OpenStreetMap. The campus facades were modelled from photographs, and sides with no photographs are estimated. Heights and facades of most neighbouring buildings are guesses. The ground is flat, although the real site slopes.

This is an unofficial fan project. The layout is based on a real tech park, but the building names and signs are made up, and it is not connected to any developer, employer or vehicle maker.

## Credits and licences

- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The files in `data/` are derived from it and are available under the [ODbL](https://opendatacommons.org/licenses/odbl/).
- Trees, textures and sky: [Poly Haven](https://polyhaven.com), CC0.
- Vehicles: Sketchfab artists under CC BY 4.0. People and their movement: Microsoft Rocketbox, MIT licence. Full list in [data/CREDITS.md](data/CREDITS.md).
- three.js: MIT. Anek Latin typeface by Ek Type: SIL Open Font License. Both licences are in `vendor/`.

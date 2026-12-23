# Sanjeevani interactive features

## Walkthrough

1. Open `/` in a fresh browser profile. Skip the opening or let it finish. Choose a time of day or weather effect in the valley. Local time uses the device clock. Rain and snow are artistic presets. Audio starts only on request.
2. Choose **Take a 60s tour**. The eight scenes follow a fictional patient. Try selecting a region or comparing clinic hours. These choices pause playback. The demo makes no consultation, callback or dispatch requests. Speech uses a locally installed voice when available.
3. Sign in as a patient. Open **Start voice consult**, then enter the live room to switch between the orb, illustrated companion and simple view. **Inside Sanjeevani** shows events reported during the latest turn. Times are measured since submission on this device. A reference search event alone does not mean a source was used.
4. In `/care/body`, switch to **3D body**, rotate and select areas, then review the draft before sending. The figure is an illustrative selection aid. Voice selection requires a browser with on-device recognition and a matching language pack.
5. In `/care/garden`, open the 3D garden. Select a plant to see its name, description and [Kew reference](https://powo.science.kew.org/). The models are stylized. Discoveries, practice, journal entries and check-ins contribute to growth. The garden has no medication targets.
6. Open `/care/nearby` and expand **Uttarakhand in 3D**. Choose a marker or list entry to see the published details and matching local road notices. The map only plots directory facilities and events inside its extent with coordinates. It provides no live vehicle or route tracking.
7. Open `/mitra` to explore the weekly and monthly activity chart. Select a day for details. The optional share action includes the period and active-day count. Open `/care/passport` to select individual fields, preview them and create a QR code. The code contains readable plain text. Anyone with a copy can read those details. Clearing the selection or hiding the page removes the displayed code.
8. In `/mitra/wellness/pranayama`, switch between Sunrise, Forest, River, Snowfall and Starlight. Begin a practice to see the landscape follow the breathing phases. Fullscreen depends on browser support.
9. Open `/care/settings` to change palettes or replay the opening. Reduced motion, high contrast and data-saving settings limit effects. With WebGL unavailable, the body, plant and facility choices remain accessible by name.

## Elevation data

`frontend/public/uttarakhand-elevation.bin` is a local 129 × 109 grid of signed 16-bit little-endian heights in metres. Rows run north to south from 31.7° to 28.4° N, columns west to east from 77.25° to 81.35° E. The renderer exaggerates the relief and uses a linear latitude/longitude projection for the surface and markers. It does not request remote map tiles at runtime.

The grid was sampled from [Mapzen Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) using Terrarium tiles at zoom 7, columns 91–92 and rows 52–53. See the [Tilezen documentation and source attribution](https://github.com/tilezen/joerd/blob/master/docs/use-service.md) for the encoding and underlying elevation datasets, including SRTM.

## Local checks

From `frontend`, run `npm test`, `npm run typecheck`, `npm run build` and `npm run test:browser -- chrome`. The browser suite runs a local preview and uses fixture data. For individual screenshots with a preview already running, use `node tests/sanctuary.mjs http://127.0.0.1:4173 chrome <output-directory>`.

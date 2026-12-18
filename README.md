# Tierlist stream

Ruvvi Ch.’s street-food tier-list desk. Website made by ken kaneki and Bunny agent by dots.

## Run the source

Install Node.js 24 LTS. Unzip the project, open a terminal in its directory, and run:

    npm start

Open http://localhost:8787. There are no npm dependencies, Google API keys, or build accounts to configure. The local server binds only to the loopback address. Run `npm test` for the parser and Drive route tests.

## Deploy to Vercel

Import this repository and use the **Other** framework preset. The checked-in
`vercel.json` uses `npm run build:vercel` and publishes `public-build`.
If your Vercel project already overrides its build settings, set the output
directory to **public-build** and remove the old override or use the same build
command. Redeploy the latest commit, not an old failed deployment.

The build publishes only the page and its assets. The Vercel function handles
the same `/api/clips`, `/api/cover/:id`, and `/api/media/:id` URLs used by the
page, including video Range requests. A public Drive folder is still required;
no API key or `.openai/hosting.json` is needed. For the separate ChatGPT Sites
checkout, `npm run build:sites` still uses its private hosting manifest.

## On stream

1. Click **Draw random clip**, or press **N**. The deck avoids repeats until you reset its draw history.
2. Open **Bunny gallery** to search filenames and filter videos or images. Open any result in the custom fullscreen viewer, or use **Fullscreen viewer** from the clip deck. Hover, tap, or pause to reveal the controls. **Add to tier list** opens the board inside fullscreen. Drag the captured cover onto a tier with a mouse or finger, or tap the tier directly. Play or pause the clip. **Like** toggles a saved like. **Add to tier list** captures the visible video frame once it has loaded. If Drive Preview is needed, the page tries a Drive thumbnail, then falls back to a labeled title card.
The credits are not part of the deck or gallery. In the fullscreen viewer, use **Reveal credits** to show the separate 1920 × 1080 card. Use **Back to media** to return.
3. Pick S–F in the dialog, or close it to leave the cover in Unranked. Tap an existing cover to re-rank it, or drag it to a different row on desktop.
4. **Save** keeps your work in this browser. **Export tier list** downloads a PNG. **Clear** removes covers and ranks only, not your likes or draw history. Export a copy before clearing or changing devices.

The site reads video, WebP, PNG, and JPG/JPEG entries live from a **publicly accessible** Google Drive folder. It defaults to the Bunny Food review stream folder. Paste a different Google Drive folder link into **Public Google Drive folder** and choose **Fetch clips** to switch. **Use default folder** switches back. It does not change sharing, rename files, include the Google Sheet, or bundle the uploaded videos. **Fetch clips** also refreshes the currently selected folder. If the folder becomes private, or Google changes its public folder view, the site cannot list it using this setup. You can still import locally downloaded media from **Stream options**. There is no sign-in inside the app.

## Source layout

- `src/index.html`, `src/style.css`, `src/app.js`: board, player and browser-side state.
- `src/worker.mjs`: read-only public Drive catalog, thumbnails and Range streaming fallback. To change the built-in default for a new deployment, update the folder ID here and the default link in `src/index.html`. The parser checks the embedding response, excludes unsupported assets, and doesn't write to Google Drive.
- `scripts/bundle.mjs`: embeds the UI and approved assets into the Worker.
- `scripts/local.mjs`: zero-dependency preview server.
- `scripts/test.mjs`: automated tests.

The ranking state, likes, and draw history live in local storage on the device; nothing is shared between browsers. The source bundle contains no Google credentials or access tokens.

The opening splash uses the supplied Ruvvi logo animation. It closes automatically in about three seconds, can be skipped with the button or Escape, and does not play when reduced motion is enabled.

# Penhop

[![Test and publish](https://github.com/jigar48/penhop/actions/workflows/site.yml/badge.svg)](https://github.com/jigar48/penhop/actions/workflows/site.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-1d2b7a)](LICENSE)

Built by **Jigar Prajapati** | [Portfolio](https://jigar48.github.io/automatewithjigar) | [LinkedIn](https://www.linkedin.com/in/buildaiwith-jigar-prajapati/)

**Draw a level on paper. Then play it.** Take a photo of your drawing and the face you drew becomes the hero of a jumping game. The AI runs on your own device, so the photo never leaves it.

### [Play it: jigar48.github.io/penhop](https://jigar48.github.io/penhop/)

[![A drawn page is read, every drawing gets a label, and the drawn face hops home](docs/demo.gif)](docs/penhop-demo.mp4)

**[Watch the demo (77 seconds, with music)](docs/penhop-demo.mp4).** The app is recorded at real speed; the preview above is sped up.

## How it works

| You draw | In the game |
|---|---|
| A face | Your hero |
| A house | The goal |
| A star | Collect it |
| A zigzag | Spikes |
| A mushroom | Bounces you up |
| Any other line | Ground to stand on |

1. **It reads the page.** AI tells drawings from ground lines, on lined paper, in shadow or at an angle.
2. **It plays the level first.** Plain code tries walks, jumps and drops to see if home can be reached. If not, it looks for a few short ledges that fix it.
3. **You stay in charge.** Tap a label to change it, mark a drawing it missed, add a ledge or rub something out.
4. **You send it to a friend.** The whole level is packed into the link itself. There is no server and no account.

No paper? Draw on the screen.

## Measured results

**It read 2,387 of 2,458 drawn shapes right (97%)** on 280 test pages it had never seen. It missed 48, mixed up 23 and **invented 62**. This is the first and only run on this set ([full report](reports/sealed.md), [rules](bench/RULES.md)).

| What | Result |
|---|---|
| Pages with every shape right and nothing invented | 206 of 280 (74%) |
| Ground ink found | 98.4% |
| Same answer as a perfect reading to "can home be reached?" | 241 of 260 (93%) |
| Time to read a page, on a 4-core computer | about half a second |

**Read this before you trust the numbers.** The sketches are by real people, but the pages and the photos of them were made by a computer script. The same script made the teaching pages. **Real phone photos of real paper have not been measured yet, and can be harder.** At least one page in four needs a small fix by hand. Small drawings are the weakest: 9 of 20 such pages were fully right.

## Honest limits

- Tested in Chromium only, including a phone-sized screen. Not tested on a real phone, in Safari or in Firefox.
- It knows five drawings. Anything else becomes ground, or is sometimes taken for one of the five.
- Lines are ledges: you can jump up through them, and there are no walls.
- The level check is thorough but not perfect. "Can be won" is always backed by a real way through; "can't be reached" means it found none.
- Apps that turn drawings into games already exist, such as Draw Your Game Infinite and DoodleMatic. Penhop's own points are that it runs in the browser, keeps the photo on the device, and checks and repairs the level.

## Privacy

The page's own rules block every request to other sites. A [browser test](e2e/run.mjs) records everything the browser sends while pages are read, played and shared, and fails if anything goes elsewhere. A shared level sits after the `#` in the link, a part browsers do not send to servers. After the first visit it works without internet.

## The AI

One small network (1.4 million numbers, 5.8 MB), taught from nothing on 6,000 computer-made pages with human sketches. How to repeat it: [train](train/README.md).

## Run it yourself

```bash
npm install
npm run dev
```

`npm test` runs the rule tests. `npm run build && npm run test:browser` runs the browser tests.

## Credits

Sketches: [The Quick, Draw! Dataset](https://github.com/googlecreativelab/quickdraw-dataset) by Google, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), changed. Engine: ONNX Runtime Web (MIT). Lettering: Shantell Sans (SIL OFL 1.1). The music is made by [code in this project](video/music.py). [All licenses](public/licenses/README.md).

Penhop is free under the [MIT license](LICENSE).

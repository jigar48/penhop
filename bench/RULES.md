# Test rules, written before the sealed run

**What is tested.** The finished site in a real browser. Each test photo goes in through the normal "Choose a photo" button. The result is read from the app's own share link, so the test sees exactly what a player gets.

**The pages.** Shapes are sketches by real people from Quick, Draw! (Google, CC BY 4.0). A script puts them on paper as a level, adds hand-like ground lines, and turns the page into a "phone photo" with shadows, tilt, blur, lined or squared paper and so on (14 kinds of page, the same number of each). **So the sketches are human, but the pages and photos are made by a computer.** A score here does not prove the same score on real photos.

**Keeping parts apart.** Every sketch belongs to one part for good, decided by its id: `teach` (the AI learned from these), `build` (used while making choices), `check` (looked at rarely) and `sealed`. No sketch is in two parts. All parts use the same page-making script, so the *style* of page is not new to the AI, only the drawings are.

**Sealed.** 280 pages, more than build and check together (196). They are made from sealed sketches after the app is frozen, and run once. Whatever comes out is published.

**Scoring.**
- A shape is *found* when the app marks the same kind and the boxes overlap by half (IoU 0.5). A right box with the wrong kind counts as *mixed up*. An app mark on nothing counts as *invented*.
- *Page fully right*: every shape found, none mixed up, none invented.
- Ground lines: the share of true ground ink the app marks as ground, and the share of the app's ground that is true ground, both within 3 pixels on a 640 pixel page.
- *Same verdict*: the app and a perfect reading agree on whether home can be reached. Only for pages that have both a face and a house.

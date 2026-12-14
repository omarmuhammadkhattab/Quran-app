# أكمل الكلمة — Quran fill-in-the-missing-word practice

A simple static web page that shows one page of the Madinah Mushaf (604 pages, 15 lines, Hafs).
Choose a surah or page number; a few random words on it are hidden. Tap a blank and pick the right word
from four choices. The wrong choices are look-alikes prepared for each spot: words spelled almost the same,
words used in the same place elsewhere in the Quran, or the same word with a different ending.
The app reopens on the last page you chose.

A second mode, "رتّب الصفحة" (rebuild the page), starts the page blank. You rebuild it ayah by ayah: under the page
are that ayah's words, shuffled, with two or three look-alike extras mixed in. An ayah longer than 16 words comes in
parts, split at a stop sign where possible. Tap the words in order; a right word
takes its place in the line, a wrong one shakes. Words you missed or revealed stay red so you can see weak spots.
Switch modes with the buttons above the page; the app remembers your choice.

No build step: plain HTML, CSS and JavaScript. Serve the folder as is (for example with GitHub Pages).

## Sources and licences

- Quran text, page and line layout: King Fahd Glorious Quran Printing Complex (KFGQPC), Uthmanic Hafs v3,
  as published by the quran-text project (https://quran.ws, npm package `@quran.ws/text` 0.1.0),
  licensed CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).
  The words and signs in `data/` are copied exactly as published; nothing was changed. The data was
  checked to match every word and sign of the source file, and its letters were cross-checked against
  the Tanzil Uthmani text (tanzil.net) for all 6,236 ayahs.
- Font `fonts/UthmanicHafs-v-3.0.ttf`: KFGQPC HAFS Uthmanic Script, (c) King Fahd Glorious Quran Printing
  Complex, distributed unmodified and free of charge under its own licence, which is embedded in the font file.
- `data/alike-words.json` and the look-alike lists in `data/pages-*.json` are made from the same words.
- The basmalah line printed above each surah uses the words of al-Fatihah 1:1 from the same data.

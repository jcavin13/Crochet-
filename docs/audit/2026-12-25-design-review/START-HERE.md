# Design and layout audit: Crochet Tools

You are asked for an independent opinion on the design and layout of a finished web app. Two reviewers get this same package and work without
seeing each other's answer. The owner likes the app as it is and wants to know one thing: **is the layout optimal, and if not, what would you
change?** "Leave this alone, it works" is a useful answer wherever it is true.

## The app in short

A free web app for crochet. It designs patterns (doilies, lace ornaments, hats, shawls, stuffed animals, blankets, pixel pictures and more), writes
them out in words, draws the chart, shows the piece in 3D, and counts along while one works. It also reads patterns pasted from elsewhere.

* **Who uses it:** people who crochet, from second-week beginners to people who read lace charts. Often on a phone, propped up beside the work, with
  yarn in both hands. Many are not technical. Some need larger type.
* **What they come for:** to find something to make and get a pattern; to follow a pattern without losing their place; to check a pattern they have.
* It is a static site: no accounts, no server, no tracking. Everything stays on the device, and it works offline.

## What is in the package

| | |
|---|---|
| `app/` | The app itself, exactly as it is live. **Please use it**, do not judge from pictures alone. |
| `serve.py` | Starts it: `python3 serve.py`, then open `http://localhost:8080`. No installation, no network needed. |
| `pictures/` | Every page on a phone (390 x 844), a tablet (820 x 1180) and a computer (1440 x 900): the first screen, and for phone and computer the whole page cut into screens side by side. Also dark mode, menus, search, dialogs, and a person who has saved patterns. `pictures/overview-*.jpg` show all first screens at once: start there. |
| `PAGES.md` | Every page: its address, what it is for, and its pictures. |
| `MEASURES.md` | Plain measurements of every page: length, controls on the first screen, small targets, text sizes. No opinions. |
| `PROMPT.md` | What the owner pasted to start you. |
| `ANSWER.md` | The form of the answer. Please keep to it, so that two reports can be laid side by side. |
| `source/` | The interface code (React, TypeScript, CSS), for reading. It does not build by itself. |
| `earlier/` | An earlier audit, and what the maker suspects. **Read these only after you have written down your own findings.** Then say in your answer whether they changed anything. |

## How to go about it

1. Use the app as a person would, before reading any code. Do the tasks below on a phone-sized window first, then on a computer. Note every place where
   you hesitated, scrolled back, or guessed.
2. Go through the pages one by one and compare them **with each other**: same thing, same place, same word?
3. Then judge the whole: is this the right set of places, in the right order, under the right names?
4. Look at the evidence again before you write a finding down. Reproduce it in the running app.

If you cannot run a browser, say so at the top of your answer and mark every finding "from pictures only".

**Tasks**

1. You want to make something small for a friend by the weekend, and you have no idea what. Find something and get its pattern.
2. A hat for a baby of six months.
3. A blanket of granny squares, 120 by 150 cm, in three colours of your choice.
4. Your friend is called Robin. Make a snowflake for them, and print what you need to make it.
5. You were counting rounds yesterday. Go on where you stopped.
6. You found a pattern on a web page. Get it into the app and check that its numbers add up.
7. You are in the middle of a round with the phone beside you. Find out which stitch comes next and what it is worked into.
8. Somebody tells you the app can "breed" animals and make "maths" things. Find both. Would you have found them by yourself?
9. Change everything to UK terms.
10. You do not know what "blocked" means. Find out.

## Questions the owner cares about

* **Finding things.** Fifteen ways to design something, in one menu and one page of pictures. Is that still easy? Would you group, name, order or hide
  anything differently?
* **The first screen.** For each page: is what matters most on it, on a phone and on a computer?
* **One family.** Do the designer pages feel like one app? Where do they differ for no good reason?
* **Space.** On a computer, is the width used well? On a phone, is anything too long, too dense, or out of the thumb's reach?
* **Words.** Which names, labels or explanations would a crocheter stumble over?
* **Look.** Type, colour, spacing, pictures, dark mode. What gives it its character, and what weakens it?
* **Everyone.** Contrast, text size, target size, keyboard, reduced motion, colour as the only sign.
* **The counter.** It is the page people look at for hours. Is it as good as it can be?

## What is given, and what is open

**Given**

* No accounts, no server, nothing sent anywhere, no advertising. Fonts must come with the device or with the app.
* The words and stitches of a pattern do not change. A layout may present them differently.
* Parts marked "New" have been checked by the app but not yet made in real yarn. The mark stays until they have been.
* Safety notes (small parts, cords, LED lights only) may be placed better, but not left out or made hard to find.
* The page "Amigurumi" keeps its name: the owner has decided that.

**Open:** everything else. Navigation, grouping, order, names, page structure, type, colour, density. Bold ideas are welcome, as long as you say what they
cost and what they would lose.

**Not asked:** whether the patterns, the mathematics or the physics are right. If something looks plainly wrong, mention it in one line at the end.

## Please do not

* change, publish or upload anything; the package is for reading and trying,
* pad the report. Ten findings that matter are worth more than sixty that do not,
* soften your view, or invent problems to seem thorough.

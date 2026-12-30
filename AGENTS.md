# SailSim

A sailing simulator for a Sunfish or a Laser that runs in a browser and builds to one offline HTML file. `README.md` explains how it works, how to build it and what it can't do yet.

This is a small project in Project Hub: all planned and finished work is tracked there, not in this repository.

## Checks

- `npm ci` once, then `npm test` after every change to the sailing. Run it again with `BOAT=laser` in front.
- `npm run build` writes `dist/sailsim.html`. Commit it together with the source it was built from.
- The page tests (`test:page*`, `test:phone*`) use the built page and need Playwright. The README says what each test covers.
- Say what you couldn't check, such as a real phone or a real graphics card.

## Never

- Draw or tune something by hand so that one case looks right. Correct the model, and keep the README's list of misses true.
- Edit `dist/sailsim.html` by hand.
- Put motorboats on Waynewood Lake.
- Write "place" on screen. Say "location", or name it.
- Add private photos or anything personal. This repository is public.

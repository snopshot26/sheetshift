# SheetShift

**Can two millimetres save five sheets?** Change the width of one sign in a mixed order and watch 120 pieces rearrange. SheetShift finds the smallest permitted adjustment that saves at least one whole sheet.

[**Open the interactive planner**](https://snopshot26.github.io/sheetshift/) · [Download the offline page](https://github.com/snopshot26/sheetshift/raw/refs/heads/main/docs/index.html) · [Try the sample CSV](examples/signs.csv)

[![In a simulated order of 120 signs, reducing South from 603 to 601 mm lets each row hold one North and one South. The sheet count drops from 15 to 10.](assets/sheetshift.gif)](https://snopshot26.github.io/sheetshift/)

## Try the two-millimetre experiment

Open the demo and click **Original**. Move the slider one step at a time. The usable area is 1,210 × 2,430 mm, with a 4 mm gap between neighbours. All 120 signs are 400 mm high. Six rows fit per sheet.

| South width | North + gap + South | Layout | Sheets |
| ---: | ---: | --- | ---: |
| 603 mm | 1,212 mm | 60 single North rows and 30 South pairs | 15 |
| 602 mm | 1,211 mm | Still one millimetre too wide | 15 |
| **601 mm** | **1,210 mm** | **60 mixed pairs** | **10** |

The North signs stay at 605 mm throughout. A third piece cannot fit across a row, so ten sheets is the best possible result at 601 mm. This example uses **33.3% fewer sheets**. Actual savings depend on material prices, usable offcuts and the work involved in changing the artwork.

## Use your own order

1. Set the **usable** sheet dimensions after edge margins. Enter a common part height and the full gap between neighbouring pieces. Account for bleed, cutting clearance and production tolerances.
2. Enter up to eight part types, or paste a comma-separated file into **Import CSV**. Use whole millimetres. Each type has a unique name, an original width, a quantity and its maximum permitted width reduction. Zero locks that width.
3. **Minimum trim** selects the smallest change across all types that saves a sheet. Explore other choices with the dropdown and slider. Edits to the order recalculate the recommendation.
4. Select any sheet for its coordinates. **Export layout** saves the order and proposed positions as JSON, with the origin at the top left of each usable sheet. **Print proposal** includes the original and proposed row patterns for approval.
5. Optionally enter a sheet price and the total one-time change cost in the same currency. The estimate subtracts the change cost from the value of sheets saved.

```csv
name,width,quantity,allowance
North,605,60,0
South,603,60,3
```

Everything runs locally, with no sign-in, data upload or external scripts. Export before reloading. Always confirm size changes with the customer and check the layout against your production process before cutting.

## How it works

The [solver](src/solver.mjs) packs rectangles in horizontal rows with **one common height, fixed orientation, one material and no rotation**. One adjustment changes every copy of one part type. The objective is the fewest millimetres removed, with fewer sheets breaking ties, then input order.

- If no three pieces fit side by side, pair the widest with the narrowest whenever possible. If they cannot share a row, the widest must go alone. This gives the maximum number of pairs after a single sort.
- For narrower pieces, first-fit decreasing gives an upper bound. Width and piece-count limits give lower bounds. When the bounds disagree, an exact search tries increasing row counts and skips equivalent empty spaces.
- For each editable type, binary search finds the first width reduction that saves a sheet. Narrowing a piece cannot invalidate a previously feasible placement.

Orders can contain **1–1,200 pieces**. If the bounds disagree and a general search would involve more than 180 pieces or exceed 150,000 search nodes per calculation, the planner reports a limit. It never presents an unverified packing as optimal. Mixed heights, curved profiles, cutter toolpaths and splitting a job across different stock sizes are outside this model.

## Verify and build

Open [docs/index.html](docs/index.html) directly, or use Node.js 22+ to run the tests and rebuild the single-file app. No package installation is required.

```sh
node --test
node build.mjs
```

The [solver tests](test/solver.test.mjs) compare 250 seeded small orders with an independent exhaustive partition search, including every permitted single-type trim. [CSV tests](test/csv.test.mjs) cover the downloadable example, quoted fields and rejected inputs. CI checks that the committed page matches the source.

The optional [animation generator](tools/animate.py) reads the sample order and renders the loop with Python and Pillow 11+.

Built by [SnopShot](https://github.com/snopshot26).

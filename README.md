# Double Integrals over General Regions

A practice page for multivariable calculus students: set up an iterated
integral $\iint_R f(x,y)\,dA$ over a nonrectangular region $R$.

Both activities share one page. The **Choose a problem type** panel at the top has a row of
buttons for each activity, and a label above the problem shows which kind it is.

**Activity 1: Set up the integral.** Students see a region, given by its boundary curves or by its vertices, and enter the limits of integration.
Five buttons generate a new problem:

| Button | The region… | The student… |
| --- | --- | --- |
| Practice $dy\,dx$ | can be done $dy\,dx$ | sets it up $dy\,dx$ |
| Practice $dx\,dy$ | can be done $dx\,dy$ | sets it up $dx\,dy$ |
| Set up in both orders | can be done either way | sets up both integrals |
| Find the order that works | works in exactly one order | decides which order, then sets it up |
| Random region | can be any type of region | decides which order to use, then sets it up |

The first four modes never ask for an order whose strips start and end on the same curve.
An example is $dx\,dy$ for $y = x^2$ and $y = 4$, with $x$ from $-\sqrt{y}$ to $\sqrt{y}$.
In "Random region", such an answer is accepted.
A note explains that it works only because the curve can be solved for $x$ on each side.
(Circles are not treated this way: $x^2 + y^2 = r^2$ is symmetric in $x$ and $y$.)

- Answers are checked numerically, so any equivalent form is accepted (`sqrt(y)`, `y^(1/2)`, …).
- Feedback points out specific mistakes: limits upside down, outer limits that aren't constants, inner limits that use the wrong variable, outer limits that give the wrong variable's range, an expression undefined inside $R$.
- If the chosen order would need $R$ split into several integrals, or would need a curve solved with no nice formula, students are told why and asked to try the other order.
- The graph of $R$ is hidden at first, so students sketch the region themselves.
  A **Show region** button in the middle of the hidden graph reveals it; it stays shown until the next problem.
  The graph's toolbar has **Show strips** and **Show intersection points**, disabled until the region is shown,
  and **Show strips** also until an order is chosen.
- The first click on **Show answer** suggests a smaller hint instead (**Show a limit**, **Show region** or **Show strips**,
  whichever is available). Clicking it again (now **Yes, show the answer**) shows the answer. Doing anything else withdraws the question,
  and it is skipped once the problem is solved or the answer has been seen.
- Limits are typed as plain text (`sqrt(4 - x^2)`). A **Math keyboard** switch above the limit boxes turns them into
  typeset math fields ([MathLive](https://mathlive.io)) with an on-screen keyboard of the keys needed for limits,
  including **Next** (next box) and **Check**. The keyboard opens when a box is focused, and the setting is remembered in the browser.
  MathLive (about 1 MB) loads only when the switch is first turned on.
- **Show strips** sweeps a strip across $R$: vertical for $dy\,dx$, horizontal for $dx\,dy$. Only when setting up
  both orders, or reversing the order, can students switch between vertical and horizontal strips. The colored dots show which boundary curve the strip enters and leaves through.
- **Show a limit** lets students click the one limit they want to see. It and **Check** are disabled until an order is chosen.
- **Show answer** is set apart with an amber outline as a last resort.

**Activity 2: Reverse the order.** Students see an iterated integral and rewrite it in the other order.
The region isn't described, and its graph is hidden until they ask for it.
Three buttons: *Change $dy\,dx$ to $dx\,dy$*, *Change $dx\,dy$ to $dy\,dx$*, and *Random*.
Only regions where both orders are single, natural integrals are used.
The hints and the checking work as in Activity 1.
One extra message catches the most common mistake: keeping the original limits and only swapping $dy\,dx$ for $dx\,dy$.

Each problem has a code such as `dydx-3-4821` (mode, template number, seed), which appears in the URL.
A link like `…/index.html#dydx-3-4821` always opens the same problem in the same mode, so you can assign or discuss specific problems.

## Running it

It is a static site with no build step. KaTeX, math.js and MathLive are included in `vendor/`.

- **GitHub Pages:** push to GitHub, then go to *Settings → Pages* and deploy from the `main` branch, root folder.
- **Locally:** run `python3 -m http.server` in this folder and open <http://localhost:8000>.
  Opening `index.html` directly as a file does not work, because browsers block JavaScript modules on `file://` pages.

## Files

| File | Purpose |
| --- | --- |
| `js/templates.js` | The bank of region templates (edit this to add problems) |
| `js/check.js` | Checks a student's answer and writes the feedback |
| `js/region.js` | Geometry: region outline, strips, nearest boundary curve |
| `js/plot.js` | SVG drawing |
| `js/mathenv.js` | Parsing student input (math.js), e.g. turning `ln` into `log` and `arcsin` into `asin` |
| `js/mathinput.js` | The optional Math keyboard: swaps the boxes for MathLive fields and converts their LaTeX to plain text |
| `js/app.js` | Page logic |

## Adding a template

Add an object `{ id, name, generate(r) }` to `TEMPLATES` in `js/templates.js`.
`generate` receives a seeded random generator (`r.int(lo, hi)`, `r.pick(array)`, `r.sign()`).
It returns a problem that gives both descriptions of the region.
Set an order to `null` if that order would need a split.
For example:

```js
problem({
  statement: 'the region bounded by $y = \\sqrt{x}$, the $x$-axis, and $x = 4$',
  curves: [yc('sqrt(x)', 'y = \\sqrt{x}'), yc('0', 'y = 0'), xc('4', 'x = 4')],
  points: [pt(0, 0), pt(4, 0), pt(4, 2)],
  dydx: { a: N(0), b: N(4), lo: N(0), hi: L('sqrt(x)', '\\sqrt{x}') },
  dxdy: { a: N(0), b: N(2), lo: L('y^2', 'y^2'), hi: N(4) },
})
```

An order set to `null` is treated as needing a split.
If the order fails because a curve can't be solved for the other variable, say so with `why: { dxdy: inverse('y = x^3 + x') }`.
The feedback will then explain that instead.
`transposeProblem(p)` swaps the roles of x and y, so any template can also be used sideways.

Each limit is `L(mathjs_expression, latex)`. Use `log` for the natural log and `exp(x)` for $e^x$ in math.js expressions.
For polygons, `polygonProblem(vertices, 'triangle')` works out both orders automatically.

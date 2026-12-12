# Double Integrals over General Regions

A practice page for multivariable calculus students: set up an iterated
integral $\iint_R f(x,y)\,dA$ over a nonrectangular region $R$.

**Activity 1: Set up the integral.** Students see a region (given by its boundary curves or by its vertices),
choose an order of integration ($dy\,dx$ or $dx\,dy$), and enter the four limits.

- Answers are checked numerically, so any equivalent form is accepted (`sqrt(y)`, `y^(1/2)`, …).
- Feedback points out specific mistakes: limits upside down, outer limits that aren't constants, inner limits that use the wrong variable, outer limits that give the wrong variable's range, an expression undefined inside $R$.
- If the chosen order would need $R$ split into several integrals, students are told to try the other order.
- **Show strips** sweeps a vertical or horizontal strip across $R$. The colored dots show which boundary curve the strip enters and leaves through.
- **Show intersection points** and **Show answer** are available as hints.

Each problem has a code such as `3-4821` (template number and seed), which appears in the URL.
A link like `…/index.html#3-4821` always opens the same problem, so you can assign or discuss specific problems.

## Running it

It is a static site with no build step. KaTeX and math.js are included in `vendor/`.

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

# QUALITY

## app/index.html, app/app.js, app/style.css
- `#hint` / `.hint` is never filled and always `display: none`. Fix: delete the element, the
  `$('hint')` line in show() and its CSS. (PR #3 review.)

## app/style.css
- `#stepInput`'s base `margin-top`, `font-size`, `padding` never apply: the box only shows in
  `#overlay.typing`, whose rule overrides them. Fix: move the typing values into the base rule. (PR #3 review.)

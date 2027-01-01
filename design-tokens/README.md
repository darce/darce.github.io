# Portfolio design tokens

`portfolio.tokens.json` defines shared spacing, breakpoints, rail sizing and article typography. It follows the [Design Tokens Format Module 2025.10](https://www.designtokens.org/tr/2025.10/format/) and uses typed tokens, inherited group types and curly-brace aliases.

Run `npm run tokens` after editing the file. Development, checks, tests and builds also generate `styles/generated/_portfolio-tokens.scss`. Commit the JSON and generated Sass together. Use the existing Sass names in `spacing.scss`, `typography.scss` and `breakpoints.module.scss`. Browser checks read the same JSON.

Dimensions use `px` or `rem`. The rail’s viewport share and line heights use numbers. Styles multiply the rail share by `100vw` and define responsive conditions.

The exporter checks dimensions, numbers, inherited types, alias targets, type agreement, cycles and Sass name collisions. Sass defines the palette and motion settings.

## Articles

Set `articleLayout` to `steps` for a walkthrough or `study` for a case study. Both layouts use the available article width.

- Use `Row` for a heading and text. Put related content in a `Side` inside the row.
- Use `Band` to place items in two equal columns. Narrow articles stack both rows and bands into one column.
- Use `Figure` for photographs and screenshots. Supply `width` and `height` if the image manifest lacks the image.
- Use `Drawing` for light and dark SVG files. In `steps`, a single uncaptioned square or landscape drawing can stay in view as the text scrolls beside it.
- Use `MoreCode` to let readers expand a code block. Set `label` to describe the code.

Select a figure or drawing to open the viewer. The image fits the window. A photograph never exceeds its original size. The `article.viewer` tokens set edge spacing, padding and minimum control size. Press Escape or select Close to return focus to the image button.

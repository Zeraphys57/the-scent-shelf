# The Scent Shelf

A sample perfume shop page with five bottles you can turn by hand: https://the-scent-shelf.vercel.app

Plain HTML, CSS and JavaScript, no build step. To open it on your computer you need Node: `node alat/server.mjs`, then http://127.0.0.1:4173

- The bottles are rendered pictures with optical-flow in-betweens (`situs/botol.js`, `situs/alir.js`). The mist between perfumes is a WebGL2 shader (`situs/kabut.js`).
- The typeface, [Switzer](https://www.fontshare.com/fonts/switzer), is not in this repository because its licence does not allow sharing the files. Without it the page uses a system font. To add it, download it from Fontshare and put `switzer-400.woff2`, `switzer-500.woff2` and `switzer-600.woff2` in `situs/aset/huruf/`.

Sample site by Bryan Jacquellino. Not affiliated with the brands shown. The shop name, prices, opening hours, order details and answers to the questions are examples.

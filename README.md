# Happy Birthday, Areeba

A birthday surprise in eight chapters, hosted by a real-time 3D teddy bear.

The chapters: an envelope with a wax seal, a crown of stars, seven reasons, birthday wishes, falling candles, a cake to blow out, a present that opens in Teddy's paws to reveal a letter, and a finale with fireworks and a music-box song.

## The teddy

`teddy.js` renders the bear with Three.js (WebGL):

- **Fur:** shell-rendered, with clumped strands, gravity, a soft breeze and directional sheen.
- **Face:** glass eyes with environment reflections, a glossy nose and an embroidered mouth.
- **Props:** a satin bow, a plush heart cushion, a wrapped present and glossy balloons.

GSAP animates breathing, blinking, ear twitches, head tracking towards the visitor, waving, hugging the heart, holding and opening the present, and a happy hop when you tap him.

If WebGL is unavailable, the site still works without the bear.

## Files

| File | What it is |
|---|---|
| `index.html` | Page structure |
| `style.css` | Base layout |
| `teddy.css` | Cream, chocolate and pink theme, plus the teddy's stage |
| `script.js` | Chapters, interactions, sound and effects |
| `teddy.js` | The 3D teddy bear |

To change the name, the letter or the reasons, edit `CONFIG` at the top of `script.js`.

## Preview locally

The teddy is an ES module, so open the site through a local server rather than by double-clicking the file:

```
python3 -m http.server 8765
```

Then visit http://localhost:8765

# Hidden Leaf Live

A live theme for the Claude Code desktop app: a ninja village at sunset under a great rock cliff, with a training ground that takes a thrown star every time you press.

![A ninja village at sunset under a tall rock cliff with wooden scaffolding: three rope-bound training posts and a round straw target with a throwing star stuck in it at the left, and at the right tiled roofs leading down to a ramen stall with a red paper lantern and a steaming bowl, with green leaves blowing across](assets/preview.gif)

> **Unofficial fan theme.** This is fan art after the mood of Naruto. It is not made by, endorsed by, or affiliated with Shueisha, Pierrot, or Viz Media, and nothing from the series is in it: no characters, no emblems, no logo, no lettering, no sound. Every shape is drawn from scratch.

## What it does

- **The training ground.** Left of the chat, at the forest's edge: three wooden posts bound in rope, a round straw target with two throwing knives in it, and tall trees round a low sun.
- **The village.** Right of the chat it climbs to the foot of a plain rock cliff: tiled roofs and round ones, water tanks, power lines, wooden scaffolding up the rock, and a ramen stall with its paper lantern lit and a bowl steaming on the counter.
- **The leaves.** Green leaves ride the wind across all of it in loose spirals. Move the pointer and they bend round it, and a ring of them circles it.
- **Press to throw.** A star spins in and sticks in the nearest post or the target, and where you pressed a puff of white smoke clears to show a short log dropping to the ground.
- **The stars** stay a while, then fade. Now and then the village throws one of its own.
- **Sound** is off until you turn it on: evening wind in the leaves, a few plucked notes, and a soft knock when you press.
- **Where things sit.** The scene is dimmed behind your chat and behind the sidebar, so text stays easy to read.

Use dark mode.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install hidden-leaf-live --marketplace claudefoliothemes/hidden-leaf-live
```

From a shell:

```
claude plugin install hidden-leaf-live --marketplace claudefoliothemes/hidden-leaf-live
```

In the desktop app, click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `claudefoliothemes/hidden-leaf-live`, then **Add plugin**. Restart the app if the theme does not show straight away.

To remove it:

```
claude plugin uninstall hidden-leaf-live
```

## What is in it

| File | What it does |
| --- | --- |
| `hooks/shader.ts` | The whole moving scene, drawn by your graphics card |
| `hooks/scene.js` | A simpler picture of it, for machines where shaders do not play |
| `hooks/register.tsx` | Sets the colors, the backdrop, and the sound |
| `hooks/make-colors.js` | Builds the full color set from a few base colors |

The theme runs no commands and makes no network calls.

## More themes

This one stands on its own. The ClaudeFolio collection of original themes is at [claudefolio.com/themes](https://claudefolio.com/themes).

## License

The code is MIT licensed. The license covers the code and the drawing; it grants nothing in the series, its name, or its brands, which belong to their owners.

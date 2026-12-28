# Sigma Mono

**A monospaced font for code, with a signature hidden in the curves.**

[Download the fonts](https://github.com/copyleftdev/sigma-mono/releases/download/v0.2.0/SigmaMono-Desktop-v0.2.zip) · [Try the studio](https://copyleftdev.github.io/sigma-mono/studio.html) · [Watch the 72-second story](https://copyleftdev.github.io/sigma-mono/) · [All release files](https://github.com/copyleftdev/sigma-mono/releases/tag/v0.2.0)

Start with the lowercase `g`. You can draw its outer loop from several different points and end up with exactly the same letter. Sigma Mono uses that choice to store four bits. The inner loop adds three more.

Across the family, those tiny decisions carry a signed record. If a font lands in your project without its credits, you have a way to check where it came from.

[![The silver lowercase g on the Sigma Mono opening page](docs/preview/story.png)](https://copyleftdev.github.io/sigma-mono/)

## Put it in your editor

1. Unzip the [desktop download](https://github.com/copyleftdev/sigma-mono/releases/download/v0.2.0/SigmaMono-Desktop-v0.2.zip). Select the ten `.ttf` files and install them with your system’s font manager.
2. Restart your editor if it was open. Choose **Sigma Mono** as the font.
3. Try `0O`, `1lI` and `!=` at your usual size. The zero has a dot by default. You can switch to a slash or a plain zero in apps that expose OpenType features.

For VS Code, start with these settings in `settings.json`.

```json
{
  "editor.fontFamily": "'Sigma Mono', monospace",
  "editor.fontSize": 15,
  "editor.fontLigatures": true,
  "terminal.integrated.fontFamily": "Sigma Mono"
}
```

Light, Regular, Medium, SemiBold and Bold each have an italic. All ten styles share a 600-unit advance. Even when `=>` looks like one arrow, the two characters still occupy two cells.

<details>
<summary>Web fonts, character coverage and OpenType switches</summary>

Copy [SigmaMono.css](dist/SigmaMono.css) and the [woff2 directory](dist/woff2) together. The paths in the stylesheet are relative to that directory’s parent.

```css
@import url("./SigmaMono.css");

pre, code, textarea {
  font-family: "Sigma Mono", monospace;
  font-feature-settings: "calt" 1, "zero" 1;
}
```

| Switch | What changes |
| --- | --- |
| `calt` | Joins 25 operator sequences. Turn it off for separate symbols. |
| `zero` | Slashed zero |
| `ss01` | Alternate lowercase a |
| `ss02` | Full foot on lowercase l |
| `ss03` | Simplified lowercase i |
| `ss04` | Plain zero when `zero` is off |

```text
->  <-  <->  -->  <--  =>  <=>  ==>  <==
==  ===  !=  !==  /=  <=  >=  :=  ::
...  <<  >>  |>  <|  ++  --
```

Each style has 1,019 glyphs covering 954 Unicode characters. Coverage includes Basic Latin, Latin-1 graphics, Latin Extended-A, selected Greek letters, math symbols, box drawing, blocks, Braille and seven Powerline characters. Keep a fallback for other scripts, combining marks and larger icon sets.

The outlines are unhinted. Rendering at small sizes varies by platform. Extra terminal line spacing can leave gaps between vertical strokes.

</details>

## See what the letter carries

Open the [studio](https://copyleftdev.github.io/sigma-mono/studio.html) and select the `g` in `font.get("g")`. Switch the inspector to **Outline**. The two green points mark where the loops start. In the published Regular face you’ll see `0111` and `011`.

[![Sigma Mono Studio showing TypeScript beside the lowercase g and its two contour starts](docs/preview/studio.png)](https://copyleftdev.github.io/sigma-mono/studio.html)

For a second experiment, [change one byte of the signed record](https://copyleftdev.github.io/sigma-mono/#attribution). Your browser checks the signature again. Restore the byte and watch the result change back.

The distinction matters in an AI-assisted project. A tool might bring a font into a build and leave its credits behind. Given the file and a public key you trust, you can check whether the font matches the signed release. A screenshot or a pasted line of code can’t tell you who wrote it.

## Sign a personal copy

Use a trusted copy of the [offline studio](https://github.com/copyleftdev/sigma-mono/releases/download/v0.2.0/SigmaMono-Studio.html) in a browser that supports Ed25519. Open **Signature** and enter a public handle. If you already have a key, restore it **before** typing the handle.

Choose **Save signing key** and store the encrypted backup separately from your fonts. The key lives in the current tab until you save it. Your handle alone can’t recreate it.

**Download family** exports ten signed TTFs, the public key and a signed file list. Share your public key separately so someone else can check the files. Leave the handle blank to get the project fonts. Personal copies share the same family name, so install one set at a time.

## Check a release

From a trusted checkout with [the Python dependencies installed](DEVELOPMENT.md#setup), run the following checks. Replace `trusted.pub` with the public key you obtained independently from the signer.

```sh
python3 -m sigma.verify --archive --public-key trusted.pub docs/SigmaMono-v0.2.zip
python3 -m sigma.verify --public-key trusted.pub --mark sigma-font dist/ttf/SigmaMono-Regular.ttf
```

Latin, symbols and Braille each carry a copy of the record. A surviving copy can help identify a historical release after subsetting. **Recovery alone does not establish that the current file is intact.** A signature also can’t settle identity or ownership by itself. The implementation has automated tests and has not undergone an independent cryptographic audit.

[How the record works](PROVENANCE.md) · [Build and test locally](DEVELOPMENT.md) · [Report a rendering issue](https://github.com/copyleftdev/sigma-mono/issues/new)

If a character looks wrong, include the smallest line that reproduces it, your editor, OS, font size and weight. A screenshot of that line is especially helpful.

## License

This release has no open-source or open-font license attached.

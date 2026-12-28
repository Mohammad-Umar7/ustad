# Dabba

**Tell Dabba what you're shipping, and it shows you exactly how to pack it for less.**

Couriers charge for the size of a parcel or its weight, whichever is more. A small seller who ships two gift boxes in a carton that is too tall pays for the air on top. Dabba finds the cheapest way to pack an order in the boxes the seller *already has*, shows where to cut the carton down, and talks them through it while their hands are full.

**Live: [dabba-pack.vercel.app](https://dabba-pack.vercel.app)** · [15-second clip](https://youtu.be/8HC3ahkd0Rk)

Built for the **Save More Money** track of the Sarvam Year-End Hackathon, December 2026.

![The same order shipped as it is and packed with Dabba](docs/dabba.png)

## Try it

Say or type any of these, in any of eleven languages, mixed with English as people really speak:

- "दो gift box हैं, एक के ऊपर एक मत रखना, एक किलो के अंदर भेजना है"
- "Can I add a free sample without increasing my shipping cost?"
- "What if I add another gift box?"
- "medium box khatam ho gaya"
- "रोज़ के 40 ऑर्डर हैं, कितना बचेगा?"
- "चलो पैक करते हैं", then just say "हो गया" after each step

Or drag the orange handle to raise and lower the lid and watch the price jump.

## How it knows what you have

| | |
|---|---|
| **Say or type it** | "a brass bell, 12 by 10 by 9 centimetres, 450 grams" |
| **Tap it in** | pick a saved product, or enter the size |
| **Show it a photo** | put a ₹500 note beside the item or the empty box |

The photo does not ask a model to guess a size. The model only names the thing and points at corners. A ₹500 note is always 66 × 150 mm, so geometry works out where the camera was and how big the item is. Then it checks that the outline follows the real edges in the picture, that the note is marked right to its paper edge, and that note and box agree on one camera. If any of these fail, Dabba takes a closer look, and if it is still not sure it says so and asks you to drag the corners. Weight always comes from you, because a photo cannot show it.

![Measuring a box from a photo](docs/photo.png)

## What is Sarvam and what is not

| Job | Done by |
|---|---|
| Hearing, live, with mixed languages | **Saaras** v4 realtime |
| Turning a sentence into moves, and facts into a friendly reply | **Sarvam-105B** |
| Ignoring side talk ("Mummy, close the door") | **Prism** decisions |
| Speaking in eleven languages | **Bulbul** v4 flash |
| Pointing at corners in a photo | Qwen 3.8 27B, on Sarvam's Token Factory |
| Checking those corners again | Claude Opus 5.6, from Anthropic |
| **Every size, weight, price and packing decision** | plain code in [`src/engine`](src/engine), no AI |

The language model never decides a number. It can only choose from a short list of moves ([`moves.ts`](src/shared/moves.ts)); the solver does the rest and hands back facts. Each reply is checked before it is spoken: if it contains a number that is not in the facts, or slips into the wrong script, it is thrown away.

## Does it work?

- [Ten ordinary orders](docs/TEN_ORDERS.md), including the ones where it saves nothing. `npm run report`
- 300 random orders go through the tests, and a separate set of rules re-checks every packing: inside the box, nothing overlapping, nothing on fragile items, everything supported. `npm test`
- 42 real sentences in eleven languages through the real model. `npm run eval`
- Replies and packing instructions in all eleven languages, checked for script and made-up numbers. `npm run eval:speak`, `npm run eval:guide`
- Ten photos of things with known sizes. `npm run eval:see`, or `READER=sarvam npm run eval:see` for Sarvam's reader alone

**What to know before trusting it**

- Courier rates are examples. Tap "Example rates" and enter your own.
- The test photos are 3D renders, not photographs, so real ones may do worse. Check with a tape before you cut. Two runs of ten photos each way:

  | | Sure of its answer | Typical miss when sure | Worst miss when sure |
  |---|---|---|---|
  | Sarvam's reader alone | 4 and 6 of 10 | 0.2 cm | 0.7 cm |
  | With the Opus check | 9 and 9 of 10 | 0.1 cm | 0.8 cm |

  When it is not sure it can be far off, which is why it asks.
- Things that aren't boxes are packed as the box that would fit around them.
- The wording in languages other than Hindi and English has not been checked by native speakers yet.

## Privacy

Your boxes and products are saved in your own browser. Speech, text and photos are sent to Sarvam to be understood; Dabba's server does not store them. For the Opus check, photos also go to Anthropic, which keeps API data for up to 30 days.

## Run it

Needs Node 22 and a [Sarvam API key](https://indus.sarvam.ai).

```bash
npm install
cp .env.example .env.local   # then paste your key into .env.local
npm run dev                  # http://localhost:5187
```

To put it on Vercel, link the folder to a project, send the keys, and deploy:

```bash
vercel link                  # this can rewrite .env.local, so keep a copy of your keys
node scripts/send-keys.mjs   # copies the keys from .env.local, prints only their names
vercel deploy --prod
```

Keys stay on the server.

Set `ANTHROPIC_API_KEY` as well for the Opus check on photos. Without it, or if Opus fails, Sarvam's reader does the whole job. `PHOTO_READER=sarvam` turns Opus off. Each server allows 25 Opus checks a day for one person and 150 in all; after that Sarvam's reader takes over until the next day.

## How it is built

React, Three.js and GSAP in the browser. One WebSocket per person ([`server/talk.ts`](server/talk.ts)) carries microphone audio up, and moves and speech down. The packing film is a single timeline, so it can be scrubbed, replayed, or walked through one step at a time.

Claude Code (Anthropic) was used to write the code. In the app, everything runs on Sarvam's platform except the photo check above.

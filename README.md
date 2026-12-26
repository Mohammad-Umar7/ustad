# Dabba

**Tell Dabba what you're shipping, and it shows you exactly how to pack it for less.**

Couriers charge for the size of a parcel or its weight, whichever is more. A small seller who ships two gift boxes in a carton that is too tall pays for the air on top. Dabba finds the cheapest way to pack an order in the boxes the seller *already has*, shows where to cut the carton down, and talks them through it while their hands are full.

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

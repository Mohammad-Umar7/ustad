import type { Lang } from '../shared/wire'

/** Three things worth trying, in each language Dabba understands. */
export const PHRASES: Record<Lang, [string, string, string]> = {
  hi: ['दो gift box हैं, एक के ऊपर एक मत रखना', 'बिना पैसे बढ़ाए एक free sample डाल सकते हैं?', 'एक और gift box डाल दें तो?'],
  en: ['Two gift boxes, don’t stack them', 'Can I add a free sample without paying more?', 'What if I add another gift box?'],
  ta: ['இரண்டு gift box அனுப்பணும்', 'காசு கூடாம ஒரு free sample வைக்கலாமா?', 'இன்னொரு gift box சேர்த்தா என்ன ஆகும்?'],
  te: ['రెండు gift box పంపాలి', 'ఖర్చు పెరగకుండా free sample పెట్టొచ్చా?', 'ఇంకో gift box పెడితే ఏమవుతుంది?'],
  bn: ['দুটো gift box পাঠাতে হবে', 'খরচ না বাড়িয়ে একটা free sample দেওয়া যাবে?', 'আর একটা gift box দিলে কী হবে?'],
  mr: ['दोन gift box पाठवायचे आहेत', 'खर्च न वाढवता free sample टाकता येईल का?', 'अजून एक gift box टाकला तर?'],
  gu: ['બે gift box મોકલવાના છે', 'ખર્ચ વધાર્યા વગર free sample મૂકી શકાય?', 'હજી એક gift box મૂકીએ તો?'],
  kn: ['ಎರಡು gift box ಕಳಿಸಬೇಕು', 'ಖರ್ಚು ಹೆಚ್ಚಾಗದೆ free sample ಹಾಕಬಹುದಾ?', 'ಇನ್ನೊಂದು gift box ಹಾಕಿದರೆ?'],
  ml: ['രണ്ട് gift box അയക്കണം', 'ചെലവ് കൂടാതെ ഒരു free sample വെക്കാമോ?', 'ഒരു gift box കൂടി വെച്ചാലോ?'],
  pa: ['ਦੋ gift box ਭੇਜਣੇ ਨੇ', 'ਖਰਚਾ ਵਧਾਏ ਬਿਨਾਂ free sample ਪਾ ਸਕਦੇ ਹਾਂ?', 'ਇੱਕ ਹੋਰ gift box ਪਾਈਏ ਤਾਂ?'],
  or: ['ଦୁଇଟି gift box ପଠାଇବାକୁ ଅଛି', 'ଖର୍ଚ୍ଚ ନ ବଢ଼ାଇ free sample ଦେଇ ହେବ କି?', 'ଆଉ ଗୋଟିଏ gift box ଦେଲେ?'],
}

/** Asked out loud after a photo, because no photo shows how heavy a thing is. */
export const WEIGH: Record<Lang, string> = {
  hi: 'साइज़ मिल गया। इसका वज़न कितने ग्राम है?', en: 'Got the size. How many grams does it weigh?', ta: 'சைஸ் கிடைச்சாச்சு. இதோட எடை எத்தனை கிராம்?', te: 'సైజు తెలిసింది. దీని బరువు ఎన్ని గ్రాములు?',
  bn: 'সাইজ পেয়ে গেছি। এর ওজন কত গ্রাম?', mr: 'साइज मिळाला. याचं वजन किती ग्राम आहे?', gu: 'સાઇઝ મળી ગઈ. આનું વજન કેટલા ગ્રામ છે?', kn: 'ಸೈಜ್ ಸಿಕ್ಕಿತು. ಇದರ ತೂಕ ಎಷ್ಟು ಗ್ರಾಂ?',
  ml: 'സൈസ് കിട്ടി. ഇതിന്റെ ഭാരം എത്ര ഗ്രാം?', pa: 'ਸਾਈਜ਼ ਮਿਲ ਗਿਆ। ਇਸਦਾ ਭਾਰ ਕਿੰਨੇ ਗ੍ਰਾਮ ਹੈ?', or: 'ସାଇଜ୍ ମିଳିଗଲା। ଏହାର ଓଜନ କେତେ ଗ୍ରାମ୍?',
}

// word | tamil | category  — picture vocabulary the app can recognise (add more any time, then re-run the tools)
const raw = `
fruit: apple|ஆப்பிள்; banana|வாழைப்பழம்; mango|மாம்பழம்; orange|ஆரஞ்சு; grapes|திராட்சை; strawberry|ஸ்ட்ராபெர்ரி; watermelon|தர்பூசணி; pineapple|அன்னாசிப்பழம்; papaya|பப்பாளி; guava|கொய்யாப்பழம்; pomegranate|மாதுளை; lemon|எலுமிச்சை; coconut|தேங்காய்; cherry|செர்ரி; pear|பேரிக்காய்; peach|பீச்; jackfruit|பலாப்பழம்; kiwi|கிவி
vegetable: carrot|கேரட்; tomato|தக்காளி; potato|உருளைக்கிழங்கு; onion|வெங்காயம்; brinjal|கத்திரிக்காய்; corn|சோளம்; cabbage|முட்டைகோஸ்; cauliflower|காலிஃபிளவர்; cucumber|வெள்ளரிக்காய்; pumpkin|பூசணிக்காய்; chilli|மிளகாய்; beans|பீன்ஸ்; peas|பட்டாணி; radish|முள்ளங்கி; mushroom|காளான்; broccoli|ப்ரோக்கோலி; garlic|பூண்டு; ginger|இஞ்சி
animal: dog|நாய்; cat|பூனை; cow|பசு; horse|குதிரை; rabbit|முயல்; lion|சிங்கம்; tiger|புலி; elephant|யானை; monkey|குரங்கு; bear|கரடி; goat|ஆடு; sheep|செம்மறி ஆடு; pig|பன்றி; deer|மான்; zebra|வரிக்குதிரை; giraffe|ஒட்டகச்சிவிங்கி; camel|ஒட்டகம்; fox|நரி; squirrel|அணில்; mouse|எலி; frog|தவளை; snake|பாம்பு; turtle|ஆமை; fish|மீன்; crab|நண்டு; whale|திமிங்கலம்; dolphin|டால்பின்; octopus|ஆக்டோபஸ்; kangaroo|கங்காரு; panda|பாண்டா; donkey|கழுதை; wolf|ஓநாய்; crocodile|முதலை; hippo|நீர்யானை; rhino|காண்டாமிருகம்; bull|காளை; buffalo|எருமை; dinosaur|டைனோசர்
bird: parrot|கிளி; crow|காகம்; peacock|மயில்; duck|வாத்து; hen|கோழி; rooster|சேவல்; owl|ஆந்தை; eagle|கழுகு; sparrow|சிட்டுக்குருவி; swan|அன்னம்; penguin|பென்குயின்; pigeon|புறா; chick|கோழிக்குஞ்சு
insect: butterfly|பட்டாம்பூச்சி; bee|தேனீ; ant|எறும்பு; ladybug|பொறிவண்டு; fly|ஈ; mosquito|கொசு; spider|சிலந்தி; snail|நத்தை; dragonfly|தட்டான்; caterpillar|கம்பளிப்புழு
vehicle: bus|பேருந்து; car|கார்; bicycle|சைக்கிள்; motorbike|மோட்டார் சைக்கிள்; train|ரயில்; aeroplane|விமானம்; helicopter|ஹெலிகாப்டர்; boat|படகு; ship|கப்பல்; truck|லாரி; ambulance|ஆம்புலன்ஸ்; auto rickshaw|ஆட்டோ; tractor|டிராக்டர்; rocket|ராக்கெட்; van|வேன்; fire engine|தீயணைப்பு வண்டி; scooter|ஸ்கூட்டர்; sailboat|ஓடம்
flower: rose|ரோஜா; sunflower|சூரியகாந்தி; lotus|தாமரை; jasmine|மல்லிகை; marigold|செண்டுமல்லி; flower|பூ
nature: tree|மரம்; leaf|இலை; sun|சூரியன்; moon|நிலா; star|நட்சத்திரம்; cloud|மேகம்; rainbow|வானவில்; mountain|மலை; fire|நெருப்பு; cactus|கள்ளிச்செடி; seashell|சிப்பி
kitchen: spoon|கரண்டி; fork|முள்கரண்டி; plate|தட்டு; cup|கோப்பை; glass|டம்ளர்; bottle|பாட்டில்; pot|பானை; bucket|வாளி; knife|கத்தி; basket|கூடை
home: chair|நாற்காலி; table|மேசை; bed|படுக்கை; fan|மின்விசிறி; lamp|விளக்கு; clock|கடிகாரம்; key|சாவி; door|கதவு; window|ஜன்னல்; umbrella|குடை; broom|துடைப்பம்; comb|சீப்பு; toothbrush|பல் துலக்கி; soap|சோப்பு; mirror|கண்ணாடி; telephone|தொலைபேசி; television|தொலைக்காட்சி; candle|மெழுகுவர்த்தி; scissors|கத்திரிக்கோல்; ladder|ஏணி; mortar|உரல்; swing|ஊஞ்சல்; wheel|சக்கரம்; house|வீடு
clothes: hat|தொப்பி; shoe|காலணி; socks|காலுறை; shirt|சட்டை; watch|கைக்கடிகாரம்; ring|மோதிரம்; crown|கிரீடம்; gloves|கையுறை; spectacles|மூக்குக்கண்ணாடி
school: bag|பை; pen|பேனா; pencil|பென்சில்; book|புத்தகம்; eraser|அழிப்பான்; ruler|அளவுகோல்; crayons|வண்ணக்கட்டிகள்; paint brush|தூரிகை; globe|உலக உருண்டை; bell|மணி
toy: ball|பந்து; kite|பட்டம்; balloon|பலூன்; doll|பொம்மை; teddy bear|டெட்டி பியர்; drum|மேளம்; guitar|கிட்டார்; violin|வயலின்; flute|புல்லாங்குழல்; piano|பியானோ; bat|மட்டை; top|பம்பரம்; gift|பரிசு
food: cake|கேக்; ice cream|ஐஸ்கிரீம்; candy|மிட்டாய்; cookie|பிஸ்கட்; bread|ரொட்டி; egg|முட்டை; milk|பால்; pizza|பீட்சா; burger|பர்கர்; idli|இட்லி; dosa|தோசை; honey|தேன்; chocolate|சாக்லேட்; juice|பழச்சாறு; popcorn|பாப்கார்ன்
body: hand|கை; eye|கண்; ear|காது; nose|மூக்கு; mouth|வாய்; foot|கால்; tooth|பல்; heart|இதயம்; finger|விரல்; five|ஐந்து
person: boy|சிறுவன்; girl|சிறுமி; baby|குழந்தை; teacher|ஆசிரியர்; doctor|மருத்துவர்
shape: circle|வட்டம்; square|சதுரம்; triangle|முக்கோணம்; rectangle|செவ்வகம்; hexagon|அறுகோணம்; diamond|வைரம்
`;
const words = [];
for (const line of raw.trim().split('\n')) {
  const [cat, rest] = line.split(': ');
  for (const w of rest.split('; ')) { const [en, ta] = w.split('|'); words.push({ en: en.trim(), ta: ta.trim(), cat }); }
}
module.exports = words;
if (require.main === module) console.log(words.length, 'words');

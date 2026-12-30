// explore-data.js — what the Explore section shows. Add or change cards here; explore.js only draws them.
const I = (k) => `art/3di/${k}.png`;
const M = (k) => `art/models/${k}.glb`;

// one card: [key, English, Tamil, English fact, Tamil fact, extra]
const pack = (rows, base = () => ({})) => rows.map(([k, en, ta, fe, ft, more]) => ({ k, en, ta, fe, ft, img: I(k), ...base(k), ...more }));

// models stand a little closer than the viewer's own framing, so they fill the picture
const animals = pack([
  ['elephant', 'Elephant', 'யானை', 'Elephants are the largest animals on land. They are very clever and strong.', 'நிலத்தில் வாழும் மிகப் பெரிய விலங்கு யானை. அது மிகவும் புத்திசாலி, வலிமையானது.', { model: M('elephant'), orbit: '40deg 80deg 68%', anim: ['Stand_00', 'Loco_WalkSlow', 'Roar'], credit: 'planeta-elefante, CC BY 4.0', say: ['Pawoo!', 'பிளிறும்!'] }],
  ['lion', 'Lion', 'சிங்கம்', 'The lion is called the king of the jungle. Its roar is very loud.', 'சிங்கம் காட்டின் அரசன். அதன் கர்ஜனை மிகவும் சத்தமானது.', { say: ['Roar!', 'கர்ர்!'] }],
  ['tiger', 'Tiger', 'புலி', 'Every tiger has its own pattern of stripes.', 'ஒவ்வொரு புலிக்கும் தனித்தனி கோடுகள் உண்டு.', { say: ['Grrr!', 'உறுமும்!'] }],
  ['giraffe', 'Giraffe', 'ஒட்டகச்சிவிங்கி', 'The giraffe is the tallest animal. It has a very long neck.', 'ஒட்டகச்சிவிங்கி மிக உயரமான விலங்கு. அதன் கழுத்து மிக நீளம்.'],
  ['zebra', 'Zebra', 'வரிக்குதிரை', 'A zebra has black and white stripes.', 'வரிக்குதிரைக்கு கருப்பு வெள்ளைக் கோடுகள் உள்ளன.'],
  ['panda', 'Panda', 'பாண்டா', 'Pandas love to eat bamboo.', 'பாண்டாவுக்கு மூங்கில் சாப்பிடப் பிடிக்கும்.'],
  ['monkey', 'Monkey', 'குரங்கு', 'Monkeys climb trees and love fruit.', 'குரங்குகள் மரம் ஏறும்; பழங்கள் விரும்பும்.', { model: M('monkey'), orbit: '200deg 78deg 85%', credit: 'trth, CC BY 4.0', say: ['Oo oo aa aa!', 'கீச் கீச்!'] }],
  ['hippo', 'Hippo', 'நீர்யானை', 'A hippo stays in water to keep cool.', 'நீர்யானை குளிர்ச்சியாக இருக்க தண்ணீரில் இருக்கும்.'],
  ['dog', 'Dog', 'நாய்', 'Dogs are friendly and faithful helpers.', 'நாய் அன்பான, நன்றியுள்ள நண்பன்.', { model: M('dog'), orbit: '35deg 78deg 72%', say: ['Woof woof!', 'லொள் லொள்!'] }],
  ['cat', 'Cat', 'பூனை', 'Cats can see well in dim light.', 'பூனைக்கு மங்கிய ஒளியிலும் நன்றாகத் தெரியும்.', { say: ['Meow!', 'மியாவ்!'] }],
  ['horse', 'Horse', 'குதிரை', 'Horses can run very fast and can sleep standing up.', 'குதிரை வேகமாக ஓடும்; நின்றுகொண்டே தூங்கும்.', { model: 'art/3d/Horse.glb', orbit: '50deg 78deg 72%', credit: 'mirada.com, CC BY 3.0', say: ['Neigh!', 'கனைக்கும்!'] }],
  ['cow', 'Cow', 'பசு', 'Cows give us milk.', 'பசு நமக்குப் பால் தருகிறது.', { say: ['Moo!', 'அம்மா!'] }],
  ['sheep', 'Sheep', 'செம்மறி ஆடு', 'Sheep give us wool to make warm clothes.', 'செம்மறி ஆடு கம்பளி தருகிறது.', { say: ['Baa!', 'மே மே!'] }],
  ['rabbit', 'Rabbit', 'முயல்', 'Rabbits have long ears and hop fast.', 'முயலுக்கு நீண்ட காதுகள்; அது தாவித் தாவி ஓடும்.'],
  ['deer', 'Deer', 'மான்', 'Deer are gentle and run very fast.', 'மான் சாதுவானது; வேகமாக ஓடும்.'],
  ['fox', 'Fox', 'நரி', 'A fox has a bushy tail and sharp ears.', 'நரிக்கு அடர்ந்த வாலும் கூர்மையான காதுகளும் உண்டு.', { model: 'art/3d/Fox.glb', orbit: '55deg 75deg 72%', credit: 'PixelMannen / tomkranis, CC BY 4.0' }],
  ['kangaroo', 'Kangaroo', 'கங்காரு', 'A kangaroo carries its baby in a pouch.', 'கங்காரு தன் குட்டியைப் பையில் சுமக்கும்.'],
  ['dolphin', 'Dolphin', 'டால்பின்', 'Dolphins are smart and jump out of the sea.', 'டால்பின் புத்திசாலி; கடலில் துள்ளிக் குதிக்கும்.'],
  ['hedgehog', 'Hedgehog', 'முள்ளெலி', 'A hedgehog rolls into a ball to stay safe.', 'ஆபத்தில் முள்ளெலி பந்து போல சுருண்டுகொள்ளும்.'],
  ['mouse', 'Mouse', 'எலி', 'A mouse is small and very quick.', 'எலி சிறியது; மிக வேகமானது.', { say: ['Squeak!', 'கீச்!'] }],
  ['frog', 'Frog', 'தவளை', 'Frogs can live on land and in water.', 'தவளை நிலத்திலும் நீரிலும் வாழும்.', { say: ['Ribbit!', 'கொர் கொர்!'] }],
  ['turtle', 'Turtle', 'ஆமை', 'A turtle carries its home on its back.', 'ஆமை தன் ஓட்டை வீடாகச் சுமக்கும்.'],
  ['fish', 'Fish', 'மீன்', 'Fish breathe under water using gills.', 'மீன் செவுள்கள் மூலம் நீருக்குள் சுவாசிக்கும்.'],
  ['duck', 'Duck', 'வாத்து', 'Ducks swim with their webbed feet.', 'வாத்து சவ்வுக் கால்களால் நீந்தும்.', { say: ['Quack quack!', 'க்வாக் க்வாக்!'] }],
  ['parrot', 'Parrot', 'கிளி', 'Parrots can copy the words we say.', 'கிளி நாம் பேசுவதைப் போலப் பேசும்.', { model: 'art/3d/Parrot.glb', credit: 'mirada.com, CC BY 3.0', say: ['Hello!', 'கீ கீ!'] }],
  ['peacock', 'Peacock', 'மயில்', 'The peacock is the national bird of India.', 'மயில் இந்தியாவின் தேசியப் பறவை.'],
  ['eagle', 'Eagle', 'கழுகு', 'Eagles can see very far from high in the sky.', 'கழுகு வானத்திலிருந்து வெகு தூரம் பார்க்கும்.'],
  ['crow', 'Crow', 'காகம்', 'Crows are very clever birds.', 'காகம் மிகவும் புத்திசாலிப் பறவை.', { say: ['Caw caw!', 'கா கா!'] }],
  ['penguin', 'Penguin', 'பென்குயின்', 'Penguins cannot fly, but they swim very well.', 'பென்குயினால் பறக்க முடியாது; நன்றாக நீந்தும்.'],
  ['robin', 'Robin', 'ராபின் குருவி', 'A robin is a small bird with an orange chest.', 'ராபின் ஆரஞ்சு நிற மார்புள்ள சிறிய பறவை.', { img: I('robin3d'), model: M('robin'), orbit: '25deg 78deg 70%', anim: ['Bird|land_idle_A0', 'Bird|land_hop_1', 'Bird|air_fly_A0'], credit: 'Nestaeric, CC BY 4.0', say: ['Tweet tweet!', 'கீச் கீச்!'] }],
  ['orangebird', 'Orange Bird', 'ஆரஞ்சுப் பறவை', 'Birds have feathers, wings and a beak.', 'பறவைகளுக்கு இறகு, சிறகு, அலகு உண்டு.', { img: I('orangebird'), model: M('bird-orange'), credit: 'Wen Yeh, CC BY-NC-SA 4.0', say: ['Chirp!', 'கீச்!'] }],
]);

const planets = pack([
  ['sun', 'Sun', 'சூரியன்', 'The Sun is a star. It gives us light and heat.', 'சூரியன் ஒரு நட்சத்திரம். அது ஒளியும் வெப்பமும் தருகிறது.'],
  ['mercury', 'Mercury', 'புதன்', 'Mercury is the smallest planet and the nearest to the Sun.', 'புதன் மிகச் சிறிய கோள்; சூரியனுக்கு மிக அருகில் உள்ளது.'],
  ['venus', 'Venus', 'வெள்ளி', 'Venus is the hottest planet.', 'வெள்ளி மிகவும் சூடான கோள்.'],
  ['earth', 'Earth', 'பூமி', 'Earth is our home. It has water and air.', 'பூமி நம் வீடு. இங்கு நீரும் காற்றும் உள்ளன.'],
  ['moon', 'Moon', 'நிலா', 'The Moon goes around the Earth.', 'நிலா பூமியைச் சுற்றி வருகிறது.', { model: M('moon-spin'), credit: 'Nestaeric, CC BY 4.0' }],
  ['mars', 'Mars', 'செவ்வாய்', 'Mars is called the red planet.', 'செவ்வாய் சிவப்புக் கோள் எனப்படுகிறது.'],
  ['jupiter', 'Jupiter', 'வியாழன்', 'Jupiter is the biggest planet.', 'வியாழன் மிகப் பெரிய கோள்.'],
  ['saturn', 'Saturn', 'சனி', 'Saturn has beautiful rings around it.', 'சனியைச் சுற்றி அழகிய வளையங்கள் உள்ளன.'],
  ['uranus', 'Uranus', 'யுரேனஸ்', 'Uranus spins lying on its side.', 'யுரேனஸ் பக்கவாட்டில் சாய்ந்து சுழல்கிறது.'],
  ['neptune', 'Neptune', 'நெப்டியூன்', 'Neptune is the farthest planet and very windy.', 'நெப்டியூன் மிகத் தொலைவில் உள்ள கோள்; அங்கு பலத்த காற்று வீசும்.'],
], (k) => ({ model: M(k) }));

const fruits = pack([
  ['apple', 'Apple', 'ஆப்பிள்', 'Apples are crunchy and good for our teeth.', 'ஆப்பிள் மொறுமொறுப்பானது; உடலுக்கு நல்லது.'],
  ['banana', 'Banana', 'வாழைப்பழம்', 'Bananas give us quick energy.', 'வாழைப்பழம் உடனே சக்தி தரும்.'],
  ['mango', 'Mango', 'மாம்பழம்', 'Mango is called the king of fruits.', 'மாம்பழம் பழங்களின் அரசன்.'],
  ['orange', 'Orange', 'ஆரஞ்சு', 'Oranges are full of vitamin C.', 'ஆரஞ்சில் வைட்டமின் சி அதிகம்.'],
  ['grapes', 'Grapes', 'திராட்சை', 'Grapes grow in bunches.', 'திராட்சை கொத்துக் கொத்தாக வளரும்.'],
  ['watermelon', 'Watermelon', 'தர்பூசணி', 'Watermelon is juicy and cool in summer.', 'கோடையில் தர்பூசணி குளிர்ச்சி தரும்.'],
  ['pineapple', 'Pineapple', 'அன்னாசி', 'A pineapple has a spiky skin and a leafy crown.', 'அன்னாசிக்கு முள் தோலும் இலைக் கிரீடமும் உண்டு.'],
  ['strawberry', 'Strawberry', 'ஸ்ட்ராபெர்ரி', 'A strawberry has tiny seeds on the outside.', 'ஸ்ட்ராபெர்ரியின் விதைகள் வெளியே இருக்கும்.'],
  ['cherries', 'Cherry', 'செர்ரி', 'Cherries are small, round and red.', 'செர்ரி சிறியது, உருண்டை, சிவப்பு.'],
  ['pear', 'Pear', 'பேரிக்காய்', 'A pear is sweet and soft inside.', 'பேரிக்காய் இனிப்பானது.'],
  ['peach', 'Peach', 'பீச் பழம்', 'A peach has a soft fuzzy skin.', 'பீச் பழத்தின் தோல் மென்மையானது.'],
  ['kiwi', 'Kiwi', 'கிவி', 'A kiwi is green inside with black seeds.', 'கிவியின் உள்ளே பச்சை; கருப்பு விதைகள்.'],
]);

const vegetables = pack([
  ['carrot', 'Carrot', 'கேரட்', 'Carrots are good for our eyes.', 'கேரட் கண்களுக்கு நல்லது.'],
  ['tomato', 'Tomato', 'தக்காளி', 'Tomatoes are red and juicy.', 'தக்காளி சிவப்பாகவும் சாறாகவும் இருக்கும்.'],
  ['potato', 'Potato', 'உருளைக்கிழங்கு', 'Potatoes grow under the ground.', 'உருளைக்கிழங்கு மண்ணுக்குள் வளரும்.'],
  ['onion', 'Onion', 'வெங்காயம்', 'An onion has many layers.', 'வெங்காயத்தில் பல அடுக்குகள் உள்ளன.'],
  ['broccoli', 'Broccoli', 'ப்ரோக்கோலி', 'Broccoli looks like a little tree.', 'ப்ரோக்கோலி குட்டி மரம் போல இருக்கும்.'],
  ['corn', 'Corn', 'மக்காச்சோளம்', 'Corn has rows of yellow seeds.', 'சோளத்தில் மஞ்சள் மணிகள் வரிசையாக இருக்கும்.'],
  ['brinjal', 'Brinjal', 'கத்தரிக்காய்', 'Brinjal is purple and shiny.', 'கத்தரிக்காய் ஊதா நிறத்தில் பளபளக்கும்.'],
  ['cucumber', 'Cucumber', 'வெள்ளரி', 'Cucumber is full of water.', 'வெள்ளரியில் நீர்ச்சத்து அதிகம்.'],
  ['chilli', 'Chilli', 'மிளகாய்', 'Chillies taste very hot.', 'மிளகாய் மிகவும் காரம்.'],
  ['greens', 'Greens', 'கீரை', 'Green leaves make us strong.', 'கீரை நம்மை வலிமையாக்கும்.'],
]);

const flags = pack([
  ['in', 'India', 'இந்தியா', 'The capital of India is New Delhi.', 'இந்தியாவின் தலைநகரம் புது தில்லி.'],
  ['us', 'USA', 'அமெரிக்கா', 'The capital of the USA is Washington, D.C.', 'அமெரிக்காவின் தலைநகரம் வாஷிங்டன் டி.சி.'],
  ['jp', 'Japan', 'ஜப்பான்', 'The capital of Japan is Tokyo.', 'ஜப்பானின் தலைநகரம் டோக்கியோ.'],
  ['gb', 'UK', 'இங்கிலாந்து', 'The capital of the United Kingdom is London.', 'ஐக்கிய இராச்சியத்தின் தலைநகரம் லண்டன்.'],
  ['ca', 'Canada', 'கனடா', 'The capital of Canada is Ottawa.', 'கனடாவின் தலைநகரம் ஒட்டாவா.'],
  ['au', 'Australia', 'ஆஸ்திரேலியா', 'The capital of Australia is Canberra.', 'ஆஸ்திரேலியாவின் தலைநகரம் கான்பெரா.'],
  ['de', 'Germany', 'ஜெர்மனி', 'The capital of Germany is Berlin.', 'ஜெர்மனியின் தலைநகரம் பெர்லின்.'],
  ['fr', 'France', 'பிரான்ஸ்', 'The capital of France is Paris.', 'பிரான்சின் தலைநகரம் பாரிஸ்.'],
  ['it', 'Italy', 'இத்தாலி', 'The capital of Italy is Rome.', 'இத்தாலியின் தலைநகரம் ரோம்.'],
  ['br', 'Brazil', 'பிரேசில்', 'The capital of Brazil is Brasília.', 'பிரேசிலின் தலைநகரம் பிரேசிலியா.'],
  ['cn', 'China', 'சீனா', 'The capital of China is Beijing.', 'சீனாவின் தலைநகரம் பெய்ஜிங்.'],
  ['lk', 'Sri Lanka', 'இலங்கை', 'Sri Lanka is an island near India.', 'இலங்கை இந்தியாவுக்கு அருகில் உள்ள தீவு.'],
], (k) => ({ img: `art/flags/${k}.svg` }));

const LETTERS = [['A', 'apple', 'Apple', 'ஆப்பிள்'], ['B', 'ball', 'Ball', 'பந்து'], ['C', 'cat', 'Cat', 'பூனை'], ['D', 'dog', 'Dog', 'நாய்'], ['E', 'elephant', 'Elephant', 'யானை'], ['F', 'fish', 'Fish', 'மீன்'], ['G', 'grapes', 'Grapes', 'திராட்சை'], ['H', 'horse', 'Horse', 'குதிரை'], ['I', 'icecream', 'Ice cream', 'ஐஸ்கிரீம்'], ['J', 'jug', 'Jug', 'குடுவை'], ['K', 'kite', 'Kite', 'பட்டம்'], ['L', 'lion', 'Lion', 'சிங்கம்'], ['M', 'monkey', 'Monkey', 'குரங்கு'], ['N', 'nest', 'Nest', 'கூடு'], ['O', 'orange', 'Orange', 'ஆரஞ்சு'], ['P', 'parrot', 'Parrot', 'கிளி'], ['Q', 'queen', 'Queen', 'ராணி'], ['R', 'rabbit', 'Rabbit', 'முயல்'], ['S', 'sun', 'Sun', 'சூரியன்'], ['T', 'tiger', 'Tiger', 'புலி'], ['U', 'umbrella', 'Umbrella', 'குடை'], ['V', 'violin', 'Violin', 'வயலின்'], ['W', 'watermelon', 'Watermelon', 'தர்பூசணி'], ['X', 'xray', 'X-ray', 'எக்ஸ்ரே'], ['Y', 'yoyo', 'Yo-yo', 'யோ-யோ'], ['Z', 'zebra', 'Zebra', 'வரிக்குதிரை']];
const alphabet = LETTERS.map(([ch, k, en, ta]) => ({ k: ch, en, ta, letter: ch, img: I(k), fe: `${ch} is for ${en}.`, ft: `${ch} - ${en} என்றால் ${ta}.` }));

const NUM = [['one', 'ஒன்று'], ['two', 'இரண்டு'], ['three', 'மூன்று'], ['four', 'நான்கு'], ['five', 'ஐந்து'], ['six', 'ஆறு'], ['seven', 'ஏழு'], ['eight', 'எட்டு'], ['nine', 'ஒன்பது'], ['ten', 'பத்து']];
const THING = ['apple', 'banana', 'star', 'balloon', 'strawberry', 'carrot', 'fish', 'duck', 'cherries', 'rocket'];
const numbers = NUM.map(([w, ta], i) => ({ k: 'n' + (i + 1), en: w[0].toUpperCase() + w.slice(1), ta, num: i + 1, thing: I(THING[i]), img: I(THING[i]), fe: `This is the number ${w}. Count them with me!`, ft: `இது ${ta}. என்னுடன் சேர்ந்து எண்ணு!` }));

const shapes = pack([
  ['circle', 'Circle', 'வட்டம்', 'A circle is round. It has no corners.', 'வட்டம் உருண்டையானது; மூலைகள் இல்லை.'],
  ['square', 'Square', 'சதுரம்', 'A square has four equal sides.', 'சதுரத்தின் நான்கு பக்கங்களும் சமம்.'],
  ['triangle', 'Triangle', 'முக்கோணம்', 'A triangle has three sides.', 'முக்கோணத்துக்கு மூன்று பக்கங்கள்.'],
  ['rectangle', 'Rectangle', 'செவ்வகம்', 'A rectangle has two long sides and two short sides.', 'செவ்வகத்துக்கு இரண்டு நீண்ட, இரண்டு குட்டைப் பக்கங்கள்.'],
  ['star', 'Star', 'நட்சத்திரம்', 'This star has five points.', 'இந்த நட்சத்திரத்துக்கு ஐந்து முனைகள்.'],
  ['heart', 'Heart', 'இதயம்', 'A heart shape means love.', 'இதய வடிவம் அன்பைக் குறிக்கும்.'],
  ['oval', 'Oval', 'நீள்வட்டம்', 'An oval looks like an egg.', 'நீள்வட்டம் முட்டை போல இருக்கும்.'],
  ['diamond', 'Diamond', 'சாய்சதுரம்', 'A diamond has four slanting sides.', 'சாய்சதுரத்துக்கு நான்கு சாய்ந்த பக்கங்கள்.'],
], (k) => ({ img: null, shape: k, model: M('shape-' + k), orbit: '28deg 70deg auto' }));

const colors = [['red', 'Red', 'சிவப்பு', '#ef3b3b', 'apple'], ['orange', 'Orange', 'ஆரஞ்சு', '#ff8a1f', 'orange'], ['yellow', 'Yellow', 'மஞ்சள்', '#ffd21f', 'banana'], ['green', 'Green', 'பச்சை', '#35b84a', 'broccoli'], ['blue', 'Blue', 'நீலம்', '#2f7ff0', 'globe'], ['purple', 'Purple', 'ஊதா', '#8d4fe0', 'grapes'], ['pink', 'Pink', 'இளஞ்சிவப்பு', '#ff6fae', 'peach'], ['brown', 'Brown', 'பழுப்பு', '#9a5b2e', 'potato'], ['black', 'Black', 'கருப்பு', '#2b2b35', 'crow'], ['white', 'White', 'வெள்ளை', '#f4f4f8', 'sheep']]
  .map(([k, en, ta, hex, thing]) => ({ k, en, ta, hex, thing: I(thing), img: I(thing), model: M('color-' + k), fe: `This colour is ${en.toLowerCase()}.`, ft: `இது ${ta} நிறம்.` }));

const W = (k) => ({ img: `art/wonders/${k}.jpg`, photo: true });
const wonders = pack([
  ['tajmahal', 'Taj Mahal', 'தாஜ் மகால்', 'The Taj Mahal is a white marble monument in Agra, India.', 'தாஜ் மகால் ஆக்ராவில் உள்ள வெண் பளிங்கு மாளிகை.', { credit: 'Yann; edited by Jim Carter, CC BY-SA 4.0' }],
  ['eiffel', 'Eiffel Tower', 'ஈபிள் கோபுரம்', 'The Eiffel Tower is a tall iron tower in Paris.', 'ஈபிள் கோபுரம் பாரிசில் உள்ள உயரமான இரும்புக் கோபுரம்.', { credit: 'Benh LIEU SONG, public domain' }],
  ['pyramids', 'Pyramids', 'பிரமிடுகள்', 'The pyramids of Egypt were built thousands of years ago.', 'எகிப்தின் பிரமிடுகள் ஆயிரக்கணக்கான ஆண்டுகளுக்கு முன் கட்டப்பட்டவை.', { credit: 'KennyOMG, CC BY-SA 4.0' }],
  ['greatwall', 'Great Wall', 'சீனப் பெருஞ்சுவர்', 'The Great Wall of China is thousands of kilometres long.', 'சீனப் பெருஞ்சுவர் ஆயிரக்கணக்கான கிலோமீட்டர் நீளம்.', { credit: 'Severin.stalder, CC BY-SA 3.0' }],
  ['redeemer', 'Christ the Redeemer', 'மீட்பர் கிறிஸ்து சிலை', 'This giant statue stands on a mountain in Brazil.', 'இந்தப் பெரிய சிலை பிரேசிலில் ஒரு மலைமேல் உள்ளது.', { credit: 'Arne Müseler, CC BY-SA 3.0 de' }],
  ['machu', 'Machu Picchu', 'மச்சு பிச்சு', 'Machu Picchu is an old city high in the mountains of Peru.', 'மச்சு பிச்சு பெரு நாட்டு மலை உச்சியில் உள்ள பழைய நகரம்.', { credit: 'Draceane, CC BY-SA 4.0' }],
  ['colosseum', 'Colosseum', 'கொலோசியம்', 'The Colosseum is a huge old stadium in Rome.', 'கொலோசியம் ரோமில் உள்ள பழங்கால அரங்கம்.', { credit: 'FeaturedPics, CC BY-SA 4.0' }],
  ['liberty', 'Statue of Liberty', 'சுதந்திர தேவி சிலை', 'The Statue of Liberty holds a torch in New York.', 'நியூயார்க்கில் சுதந்திர தேவி சிலை தீப்பந்தம் ஏந்தி நிற்கிறது.', { credit: 'AskALotl, CC0' }],
], W);

// [key, English, Tamil, icon, header colour, card colour, items]
export const EXPLORE = [
  ['animals', 'Animals', 'விலங்குகள்', I('elephant'), '#6cc04a', '#8b83e8', animals],
  ['planets', 'Planets', 'கோள்கள்', I('saturn'), '#6a5acd', '#5a63c9', planets],
  ['fruits', 'Fruits', 'பழங்கள்', I('apple'), '#ffab1f', '#59c9cf', fruits],
  ['flags', 'Flags', 'கொடிகள்', I('flag'), '#3fa9f5', '#c79bef', flags],
  ['alphabet', 'Alphabet', 'எழுத்துகள்', I('abc'), '#f2609e', '#f9a8c4', alphabet],
  ['numbers', 'Numbers', 'எண்கள்', I('numbers'), '#22b5a8', '#8fdcc7', numbers],
  ['shapes', 'Shapes', 'வடிவங்கள்', I('gem'), '#ff8c42', '#b9e28c', shapes],
  ['vegetables', 'Vegetables', 'காய்கறிகள்', I('broccoli'), '#54b948', '#ffd35c', vegetables],
  ['colors', 'Colors', 'நிறங்கள்', I('palette'), '#e8649b', '#9cc9ff', colors],
  ['wonders', 'World Wonders', 'உலக அதிசயங்கள்', I('temple'), '#17a2ad', '#a9b4f5', wonders],
].map(([id, en, ta, icon, head, card, items]) => ({ id, en, ta, icon, head, card, items }));
